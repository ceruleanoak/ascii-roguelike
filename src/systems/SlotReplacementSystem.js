import { GAME_STATES } from '../game/GameConfig.js';
import { menuIntent } from './MenuInput.js';
import { SlotReplacementOverlay } from '../rendering/ui/SlotReplacementOverlay.js';
import { findRecipeByResult } from '../data/recipes.js';

/**
 * SlotReplacementSystem — paused slot-choice prompt for full quick slots.
 *
 * When the player picks up a quick-slot item (weapon/trap) with all three
 * usable slots occupied, the old behavior silently displaced the active slot
 * — easy to do by accident on a no-combat item like Bread and lose a key
 * loadout piece. Instead, this system opens a PauseSystem modal: the world
 * freezes, a popup shows the three quick slots with a ▼ cursor, plus a
 * STORE IN CHEST option below.
 *
 * Below the slots sit STORE IN CHEST, DISMANTLE (a crafted item, no enemies
 * about) and USE (a consumable whose benefit is immediate — a heal, a
 * draught — used on the spot: ConsumableTriggerSystem.useNow).
 *
 * Controls (WASD and arrows both supported):
 *   A/D, ←/→        — move cursor between usable slots
 *   S, ↓            — down the options below the slots
 *   W, ↑            — back up them, then to the slot row
 *   SPACE / ENTER   — confirm selection
 *   SHIFT           — fast path: store in chest immediately and close
 *
 * Exclusive Groups: a consumable that conflicts with one already equipped
 * (InventorySystem.conflictingConsumableSlot — e.g. a second pair of boots)
 * opens this prompt even with a free slot, and only the conflicting slot is
 * selectable; the others show dimmed.
 *
 * The item stays on the ground (game is paused) until a choice is confirmed.
 * REST slot equip opens it for an item already in the consumable inventory
 * (openFromInventory); confirming then takes it from there instead.
 * Replacing a slot reuses Player.pickupItem so trap-charge affinity and the
 * displaced-item → chest routing match a normal pickup exactly.
 */
export class SlotReplacementSystem {
  constructor(game) {
    this.game = game;
    this.overlay = new SlotReplacementOverlay();
    this.pendingItem = null;
    this.slotType = 'weapon';   // 'weapon' | 'armor' | 'consumable'
    this.selection = 0;
    this.lastSlotSelection = 0;
    this.inputReadyAt = 0;
    // Consumable slot indices the cursor may not land on beyond the mana
    // slots — every slot but the conflicting one, while an Exclusive Group
    // conflict is being resolved. Empty otherwise.
    this.lockedSlots = [];
    // True when pendingItem sits in the consumable inventory, not the world.
    this.fromInventory = false;
    // True when pendingItem was picked up off the ground, not crafted, bought
    // or already owned: the overlay then says "You found [name]".
    this.found = false;
  }

  // The number key for the first option. Consumable slots answer to 4-8 in
  // play (main.js handleSelectConsumableSlot), so the pickup prompt uses the
  // same keys for them; weapon and armor slots start at 1. STORE IN CHEST and
  // DISMANTLE take the keys after the last slot.
  get firstShortcutKey() {
    return this.slotType === 'consumable' ? 4 : 1;
  }

  // The digit that picks option `optionIdx`, or null past 9 (no key reaches it).
  shortcutKeyFor(optionIdx) {
    const key = this.firstShortcutKey + optionIdx;
    return key <= 9 ? String(key) : null;
  }

  get storeIndex() {
    if (this.slotType === 'armor') return 1;
    if (this.slotType === 'consumable') return this.game.inventorySystem.equippedConsumables.length;
    return 3;
  }

  /**
   * Whether STORE IN CHEST (and by extension DISMANTLE) may be offered at all.
   * The dungeon's Puzzle Room (floor.kind === 'puzzleRoom' — see
   * DungeonPuzzleSystem._updatePuzzleRoom) hides both: a picked-up item there
   * (e.g. the Torch a torch trigger needs) must be slotted, not stashed or
   * broken down, so the player can't dodge the puzzle by discarding what they
   * just found. The one exception is the consumable mana-slot edge case: if
   * every real consumable slot is claimed by the magic meter, there is no slot
   * destination at all, and STORE has to stay the only way to resolve the prompt.
   */
  get storeAvailable() {
    if (this.game.activeFloor?.kind !== 'puzzleRoom') return true;
    if (this.slotType === 'consumable') {
      const blocked = this._blockedConsumableSlots();
      const equipped = this.game.inventorySystem.equippedConsumables;
      const hasRealSlot = equipped.some((_, i) => !blocked.includes(i));
      if (!hasRealSlot) return true;
    }
    return false;
  }

  /**
   * DISMANTLE option index — only present when STORE is available, the pending
   * item has a known recipe, AND no enemies are active in the current room/floor.
   * Dismantling mid-fight would let the player stall combat risk-free inside the
   * paused modal, so the option simply doesn't appear while enemies are around.
   */
  get dismantleIndex() {
    if (!this.pendingItem) return -1;
    if (!this.storeAvailable) return -1;
    if (!findRecipeByResult(this.pendingItem.char)) return -1;
    if (this.game._countedEnemies(this.game._activeEnemies()).length > 0) return -1;
    return this.storeIndex + 1;
  }

  /**
   * USE option index — a consumable the player can use on the spot instead of
   * keeping (ConsumableTriggerSystem.useNowTrigger: one-shot, self-only, would
   * fire now). Follows DISMANTLE, or STORE when DISMANTLE is absent; hidden
   * with STORE in a Puzzle Room, where the item must be slotted.
   */
  get useIndex() {
    if (!this.pendingItem || this.slotType !== 'consumable' || !this.storeAvailable) return -1;
    if (!this.game.consumableTriggerSystem.useNowTrigger(this.pendingItem, this.game.player)) return -1;
    return (this.dismantleIndex !== -1 ? this.dismantleIndex : this.storeIndex) + 1;
  }

  /** The options below the slot row, top to bottom: STORE, DISMANTLE, USE — those offered. */
  _optionsBelowSlots() {
    if (!this.storeAvailable) return [];
    return [this.storeIndex, this.dismantleIndex, this.useIndex].filter(i => i !== -1);
  }

  /** Indices in equippedConsumables currently claimed by the magic meter — not real consumable slots. */
  _reservedManaSlots() {
    const meter = this.game.player.magicMeter;
    return meter?.active ? (meter.slots || []) : [];
  }

  /** Consumable slots the cursor skips: the magic meter's, plus any locked by a conflict. */
  _blockedConsumableSlots() {
    return [...this._reservedManaSlots(), ...this.lockedSlots];
  }

  /** Open the prompt for an item already in the consumable inventory (REST slot equip). */
  openFromInventory(item) {
    this.fromInventory = true;
    this.open(item, 'consumable');
    if (!this.pendingItem) this.fromInventory = false; // resolved without the modal, or refused
  }

  /**
   * Opens the prompt when a pickup result asks for it. `found` marks a pickup
   * off the ground (main.js), as opposed to a purchase (purchaseDelivery.js).
   */
  maybeOpen(result, { found = false } = {}) {
    if (!result?.needsSlotChoice) return false;
    this.open(result.pendingItem, result.slotType || 'weapon');
    this.found = found && this.pendingItem !== null;
    return true;
  }

  /**
   * Open the prompt for a ground item. Item is NOT yet removed from the world.
   * A weapon or armor duplicate of something already slotted never prompts:
   * it replaces its twin straight away (a refill), exactly as if that slot
   * had been chosen. A heal always prompts: a second Health Potion is a
   * second heal to keep, slot or put away, not a refill of the first — heals
   * may share slots (InventorySystem.conflictingConsumableSlot), so every
   * slot is offered (bug-inbox 2026-12-23).
   */
  open(item, slotType = 'weapon') {
    this.slotType = slotType;
    this.lockedSlots = [];
    const healTwinsKept = slotType === 'consumable' && item.data?.effect === 'heal';
    const twin = healTwinsKept ? -1 : this._matchingSlot(item);
    if (twin !== -1) {
      this.pendingItem = item;
      this._confirmSlot(twin);
      return;
    }
    let start = 0;
    if (slotType === 'weapon') {
      const player = this.game.player;
      start = player.activeSlotIndex;
      if (player.destroyedSlots?.[start]) {
        start = player.quickSlots.findIndex((_, i) => !player.destroyedSlots?.[i]);
        if (start === -1) return;
      }
    } else if (slotType === 'consumable') {
      const equipped = this.game.inventorySystem.equippedConsumables;
      const conflict = this.game.inventorySystem.conflictingConsumableSlot(item);
      if (conflict !== -1) this.lockedSlots = equipped.map((_, i) => i).filter(i => i !== conflict);
      const blocked = this._blockedConsumableSlots();
      start = equipped.findIndex((_, i) => !blocked.includes(i));
      // Every real slot is a mana slot (e.g. Yellow Mage's single starting
      // slot) — land on STORE IN CHEST, the only real destination. (storeAvailable
      // stays true for this exact case even in a puzzle room — see its getter.)
      if (start === -1) start = this.storeIndex;
    }
    if (!this.game.pauseSystem.openModal(this)) return;
    this.pendingItem = item;
    this.selection = start;
    this.lastSlotSelection = start;
    // Ignore input for a beat so the pickup's own keypress (or any residual
    // held key) can't immediately confirm a slot and replace an item by accident.
    // The overlay fades the options in over this same window so the delay reads
    // as intentional rather than an unresponsive menu.
    this.openedAt = performance.now();
    this.inputReadyAt = this.openedAt + 1000;
  }

  // ── PauseSystem modal contract ───────────────────────────────────────────

  handleKey(key, event) {
    if (event?.repeat) return; // held SPACE/SHIFT from the pickup press must not auto-confirm
    if (performance.now() < this.inputReadyAt) return; // brief lockout guards against accidental replacement
    const intent = menuIntent(event);

    const below = this._optionsBelowSlots();

    // Number key shortcuts: slots, then STORE IN CHEST, DISMANTLE and USE (those offered)
    if (key >= '1' && key <= '9') {
      const optionIdx = parseInt(key) - this.firstShortcutKey;
      if (optionIdx < 0) return;
      const maxIdx = below.length ? below[below.length - 1] : this.storeIndex - 1;
      if (optionIdx > maxIdx) return;
      const blocked = this.slotType === 'consumable' ? this._blockedConsumableSlots() : [];
      if (optionIdx < this.storeIndex && blocked.includes(optionIdx)) return;
      this.selection = optionIdx;
      if (optionIdx < this.storeIndex) {
        this.lastSlotSelection = optionIdx;
      }
      // Confirm immediately on number press
      this._confirm(optionIdx);
      return;
    }

    if (intent === 'shift') {
      if (this.storeAvailable) this._confirmStore(); // fast path: straight to chest, no navigation
    } else if (intent === 'left') {
      this._moveSlot(-1);
    } else if (intent === 'right') {
      this._moveSlot(1);
    } else if (intent === 'down') {
      const at = below.indexOf(this.selection);
      if (at === -1 && below.length) {
        this.lastSlotSelection = this.selection;
        this.selection = below[0];
      } else if (at !== -1 && at < below.length - 1) {
        this.selection = below[at + 1];
      }
    } else if (intent === 'up') {
      const at = below.indexOf(this.selection);
      if (at > 0) this.selection = below[at - 1];
      else if (at === 0) this.selection = this.lastSlotSelection;
    } else if (intent === 'confirm') {
      this._confirm(this.selection);
    }
  }

  /** Carry out option `idx`: a slot, STORE IN CHEST, DISMANTLE or USE. */
  _confirm(idx) {
    if (idx === this.storeIndex) this._confirmStore();
    else if (idx === this.dismantleIndex) this._confirmDismantle();
    else if (idx === this.useIndex) this._confirmUse();
    else this._confirmSlot(idx);
  }

  render(renderer, game) {
    this.overlay.render(renderer, game, this);
  }

  onClose() {
    this.pendingItem = null;
    this.lockedSlots = [];
    this.fromInventory = false;
    this.found = false;
  }

  // ── Internals ────────────────────────────────────────────────────────────

  /** The usable slot already holding `item`'s char, or -1 (armor: its one slot is 0). */
  _matchingSlot(item) {
    if (this.slotType === 'armor') {
      return this.game.inventorySystem.equippedArmor?.char === item.char ? 0 : -1;
    }
    if (this.slotType === 'consumable') {
      const reserved = this._reservedManaSlots();
      return this.game.inventorySystem.equippedConsumables
        .findIndex((s, i) => s?.char === item.char && !reserved.includes(i));
    }
    const player = this.game.player;
    return player.quickSlots
      .findIndex((s, i) => s?.char === item.char && !player.destroyedSlots?.[i]);
  }

  _moveSlot(dir) {
    if (this.selection === this.storeIndex) return;
    const maxSlot = this.storeIndex - 1;
    if (this.slotType === 'weapon') {
      const destroyed = this.game.player.destroyedSlots || [];
      for (let idx = this.selection + dir; idx >= 0 && idx <= maxSlot; idx += dir) {
        if (!destroyed[idx]) { this.selection = idx; return; }
      }
    } else if (this.slotType === 'consumable') {
      const blocked = this._blockedConsumableSlots();
      for (let idx = this.selection + dir; idx >= 0 && idx <= maxSlot; idx += dir) {
        if (!blocked.includes(idx)) { this.selection = idx; return; }
      }
    } else {
      const next = this.selection + dir;
      if (next >= 0 && next <= maxSlot) this.selection = next;
    }
  }

  /** Remove the pending item from the world (it stayed on the ground while open). */
  _takeFromWorld() {
    const game = this.game;
    const item = this.pendingItem;
    if (this.fromInventory) {
      // Already the player's: lift it off its unequipped pile (consumable
      // inventory or Bottles), which every consumable confirm path then
      // pushes it back onto or equips from.
      game.inventorySystem.removeUnequipped(item);
      return item;
    }
    const idx = game.items.indexOf(item);
    if (idx > -1) game.items.splice(idx, 1);
    game.physicsSystem.removeEntity(item);
    // Every confirm path funnels through here, so this is the one place that
    // sees an item the player actually took via this prompt — the main.js
    // tryPickupItem wrapper never fires for these (the pickup returned
    // needsSlotChoice instead of success).
    game.threeSlotGlobeSystem.recordTouched(item.char);
    return item;
  }

  _routeToChest(item) {
    const game = this.game;
    if (game.stateMachine.getCurrentState() === GAME_STATES.EXPLORE) {
      game.inventorySystem.deferToChest(item);
    } else {
      game.inventorySystem.addToChest(item);
    }
  }

  _confirmSlot(slotIdx) {
    const game = this.game;
    const item = this._takeFromWorld();

    if (this.slotType === 'armor') {
      const inv = game.inventorySystem;
      // Grab old before equip; null it out so equipArmor won't push it to armorInventory
      const displaced = inv.equippedArmor;
      inv.equippedArmor = null;
      inv.armorInventory.push(item);
      inv.equipArmor(item);
      inv.applyEquipmentEffectsToPlayer(game.player);
      // Displaced armor returns to the armor inventory — NOT the chest, which is
      // weapon-only storage (openCraftingMenu reads it into the weapons column,
      // so a chest-routed armor/consumable would show up under weapons).
      if (displaced) {
        inv.armorInventory.push(displaced);
        game.audioSystem.playSFX('slot_swap');
      }
    } else if (this.slotType === 'consumable') {
      const inv = game.inventorySystem;
      // Grab old before equip; null it out so equipConsumable won't push it to its pile
      const displaced = inv.equippedConsumables[slotIdx];
      inv.equippedConsumables[slotIdx] = null;
      inv.stashUnequipped(item);
      inv.equipConsumable(slotIdx, item);
      inv.applyEquipmentEffectsToPlayer(game.player);
      // Displaced consumable returns to its pile (Bottles for a Bottle), not the chest.
      if (displaced) {
        inv.stashUnequipped(displaced);
        game.audioSystem.playSFX('slot_swap');
      }
    } else {
      // Weapon/trap: reuse Player.pickupItem
      game.player.activeSlotIndex = slotIdx;
      const displaced = game.player.pickupItem(item);
      if (displaced) {
        this._routeToChest(displaced);
        game.audioSystem.playSFX('slot_swap');
      }
      if (item.data.type === 'WEAPON' && game.stateMachine.getCurrentState() === GAME_STATES.EXPLORE) {
        game.audioSystem.playSFX('weapon_pickup');
      }
    }

    game.menuSystem.announceItem(item.char);
    game.updateUI();
    // REST equipment slots draw their glyphs to the background layer, which is
    // only cleared on a dirty mark. Without this, the displaced item's glyph
    // lingers under the newly-equipped one (both render). Mirrors the
    // markBackgroundDirty() every MenuSystem equip path already issues.
    game.renderer.markBackgroundDirty();
    // The duplicate auto-replace confirms without ever opening the modal —
    // only close it when it is ours, never another modal that happens to be up.
    if (game.pauseSystem.activeModal === this) game.pauseSystem.closeModal();
    else this.onClose();
  }

  _confirmStore() {
    // No pickup message — the popup interaction itself is the feedback
    // (non-instructive UI compliance: no "X → Y" text).
    const item = this._takeFromWorld();
    const inv = this.game.inventorySystem;
    if (this.slotType === 'armor') {
      // Armor inventory feeds the armor equipment slot — NOT itemChest (weapon-only).
      inv.armorInventory.push(item);
    } else if (this.slotType === 'consumable') {
      inv.stashUnequipped(item);
    } else {
      this._routeToChest(item);
    }
    this.game.updateUI();
    this.game.pauseSystem.closeModal();
  }

  /** Use the pending consumable on the spot instead of keeping it (ConsumableTriggerSystem.useNow). */
  _confirmUse() {
    const game = this.game;
    const item = this._takeFromWorld();
    // useIndex only offers USE when useNow will fire; the pile is the
    // fallback should anything have changed since, so the item is never lost.
    if (!game.consumableTriggerSystem.useNow(item, game.player)) game.inventorySystem.stashUnequipped(item);
    game.updateUI();
    game.pauseSystem.closeModal();
  }

  /** Break the pending item back down into its recipe ingredients instead of keeping it. */
  _confirmDismantle() {
    const item = this._takeFromWorld();
    const recipe = findRecipeByResult(item.char);
    if (recipe) {
      this.game.addIngredient(recipe.left);
      this.game.addIngredient(recipe.right);
    }
    this.game.updateUI();
    this.game.pauseSystem.closeModal();
  }
}
