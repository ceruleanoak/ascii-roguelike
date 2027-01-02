import { findRecipe, findDismantlePair } from '../data/recipes.js';
import { CRAFTING, EQUIPMENT, COLORS, GRID } from '../game/GameConfig.js';
import { Item, oilAppliesTo } from '../entities/Item.js';
import { isIngredient, isItem, getItemData } from '../data/items.js';
import { ZONES } from '../data/zones.js';
import { GOLEM_TYPES } from '../data/golems.js';
import { trapAlreadyEquipped } from './TrapSystem.js';


// The pickup box's line under a Bottle's name (announceItem).
const BOTTLE_PICKUP_HINT = 'Hold TAB to select bottles';
// The user's wording (2027-01-01).
const SATCHEL_HINT = 'Press TAB to view.';
// Below the other menu sounds: it is heard far more often than any of them.
const MENU_OPEN_VOLUME = 0.35;

export class MenuSystem {
  constructor(game) {
    this.game = game;

    // _fitStatusBar's last measured row text, and the ResizeObserver that
    // clears it when the row or the bar changes size.
    this._statusBarFitText = null;
    this._statusBarResizeWatch = null;

    // When true, any WASD key press signals a movement-exit (e.g. closes tombstone popup).
    // Set to true by popups that want to close on player movement; reset by checkMovementExit.
    this.closeOnMovement = false;
  }

  // ── Menu navigation (driven by menuIntent in main.js setupInput) ─────────

  // Column switching with wrapping, skipping disabled columns. dir = -1 | 1.
  moveColumn(dir) {
    const game = this.game;
    if (!game.menuColumns) return;
    const maxColumns = game.menuColumns.length;
    let newColumn = game.selectedColumn + dir;
    let attempts = 0;

    while (attempts < maxColumns) {
      if (newColumn < 0) newColumn = maxColumns - 1; // Wrap to end
      if (newColumn >= maxColumns) newColumn = 0;    // Wrap to start
      if (!game.disabledColumns[newColumn]) break;
      newColumn += dir;
      attempts++;
    }

    if (attempts < maxColumns) {
      if (newColumn !== game.selectedColumn) this._playMenuSound('menu_move');
      game.selectedColumn = newColumn;
      game.menuItems = game.menuColumns[game.selectedColumn];
      game.selectedMenuIndex = this.firstSelectableIndex();
      game.renderController.menuOverlay.render(game);
    }
  }

  // Move the selection within the current column, clamped. dir = -1 | 1.
  // Skips dimmed entries (isMenuEntryDisabled — e.g. the cauldron's
  // BREW/INFUSE, or a crafting pick that wouldn't craft); with nothing enabled
  // that way, stay put.
  moveSelection(dir) {
    const game = this.game;
    let next = game.selectedMenuIndex + dir;
    while (next >= 0 && next < game.menuItems.length && this.isMenuEntryDisabled(game.menuItems[next])) next += dir;
    if (next >= 0 && next < game.menuItems.length && next !== game.selectedMenuIndex) {
      game.selectedMenuIndex = next;
      this._playMenuSound('menu_move');
    }
    game.renderController.menuOverlay.render(game);
  }

  // Returns true (and resets the flag) if movement-exit is active and a movement key is held.
  checkMovementExit(keys) {
    if (!this.closeOnMovement) return false;
    if (keys.w || keys.a || keys.s || keys.d) {
      this.closeOnMovement = false;
      return true;
    }
    return false;
  }

  // Convert a slot's grid position to canvas pixel center.
  getSlotPixelPos(slot) {
    const C = GRID.CELL_SIZE;
    if (slot.type.startsWith('crafting-')) {
      return { x: (slot.x + 1) * C, y: slot.y * C + C / 2 };
    }
    return { x: slot.x * C + C / 2, y: slot.y * C + C / 2 };
  }

  // Start the animated popup before opening a slot's menu.
  // Returns true if a popup was triggered (caller should return/skip further handling).
  triggerSlotPopup(slot) {
    const game = this.game;
    const pos = this.getSlotPixelPos(slot);

    // Occupied crafting slots remove their item immediately — no animation needed.
    if (slot.type.startsWith('crafting-')) {
      const cs = game.craftingSystem;
      const occupied =
        (slot.type === 'crafting-left'   && cs.leftSlot)   ||
        (slot.type === 'crafting-right'  && cs.rightSlot)  ||
        (slot.type === 'crafting-center' && cs.hasCenterContent());
      if (occupied) {
        this.handleCraftingSlotClaim(slot.type);
        return true;
      }
    }

    // Consumable slot interaction. Slots occupied by the magic meter are
    // display-only and accept no interaction.
    const consumableAction = (idx) => () => {
      const meter = game.player?.magicMeter;
      if (meter?.active && meter.slots?.includes(idx)) return;
      this.openEquipmentMenu(`consumable${idx + 1}`);
    };

    const actions = {
      'equipment-armor':       () => this.openEquipmentMenu('armor'),
      'equipment-consumable1': consumableAction(0),
      'equipment-consumable2': consumableAction(1),
      'equipment-consumable3': consumableAction(2),
      'equipment-consumable4': consumableAction(3),
      'equipment-consumable5': consumableAction(4),
      'equipment-chest1':      () => this.openChestRetrievalMenu(0),
      'equipment-chest2':      () => this.openChestRetrievalMenu(1),
      'equipment-chest3':      () => this.openChestRetrievalMenu(2),
      'crafting-left':         () => this.handleCraftingSlotClaim('crafting-left'),
      'crafting-center':       () => this.handleCraftingSlotClaim('crafting-center'),
      'crafting-right':        () => this.handleCraftingSlotClaim('crafting-right'),
    };

    const open = actions[slot.type];
    if (!open) return false;

    this._playMenuSound('menu_open', MENU_OPEN_VOLUME);
    game.slotPopup = { phase: 0, timer: 0.125, pixelX: pos.x, pixelY: pos.y, open };
    return true;
  }

  // Trigger the tombstone popup animation when player interacts with the tombstone.
  triggerTombstonePopup() {
    this.game.tombstonePopup = { phase: 0, timer: 0.125 };
    this.closeOnMovement = true;
  }

  // Close the tombstone popup (on SPACE dismiss or state change).
  closeTombstonePopup() {
    this.game.tombstonePopup = null;
    this.closeOnMovement = false;
  }

  // Advance tombstone popup animation each frame.
  updateTombstonePopup(deltaTime) {
    const game = this.game;
    if (!game.tombstonePopup) return;
    if (this.checkMovementExit(game.keys)) {
      game.tombstonePopup = null;
      return;
    }
    if (game.tombstonePopup.phase < 2) {
      game.tombstonePopup.timer -= deltaTime;
      if (game.tombstonePopup.timer <= 0) {
        game.tombstonePopup.phase++;
        game.tombstonePopup.timer = 0.125;
      }
    }
  }

  // Advance the slot popup animation each frame and open the menu at phase 2.
  updateSlotPopup(deltaTime) {
    const game = this.game;
    if (!game.slotPopup) return;

    game.slotPopup.timer -= deltaTime;
    if (game.slotPopup.timer <= 0) {
      game.slotPopup.phase++;
      if (game.slotPopup.phase >= 2) {
        game.slotPopup.open();
        game.slotPopup = null;
      } else {
        game.slotPopup.timer = 0.125;
      }
    }
  }

  /**
   * The center crafting slot is interactive only when there's something to do
   * with it: a finished item to claim, or — with both ingredient slots empty —
   * at least one item or ingredient in inventory that Dismantles, to place
   * there. Otherwise it offers no action and should not highlight or show a hint.
   */
  isCenterCraftingSlotInteractive() {
    const game = this.game;
    const cs = game.craftingSystem;
    if (cs.hasCenterContent()) return true;
    if (!cs.showsCenterSlot() || cs.leftSlot || cs.rightSlot) return false;

    // The same sources the centre menu lists, under the same test, so the slot
    // never offers a menu with nothing in it.
    const inv = game.inventorySystem;
    const items = [
      ...game.player.quickSlots, ...inv.pendingChestDeposits, ...inv.itemChest,
      inv.equippedArmor, ...inv.armorInventory,
      ...inv.equippedConsumables, ...inv.allUnequippedConsumables()
    ];
    return items.some(item => item && findDismantlePair(item.char)) ||
      game.getIngredients().some(char => findDismantlePair(char));
  }

  getNearestInteractiveSlot() {
    const game = this.game;
    if (!game.player) return null;

    // Use the player's visual center (position is top-left of sprite) so the
    // nearest-slot test matches what the player actually sees on screen.
    const playerCenterX = (game.player.position.x + GRID.CELL_SIZE / 2) / GRID.CELL_SIZE;
    const playerCenterY = (game.player.position.y + GRID.CELL_SIZE / 2) / GRID.CELL_SIZE;
    const INTERACTION_DISTANCE = 1.5;

    const slots = [
      { type: 'crafting-left',   x: CRAFTING.LEFT_SLOT_X,   y: CRAFTING.STATION_Y },
      { type: 'crafting-center', x: CRAFTING.CENTER_SLOT_X, y: CRAFTING.STATION_Y },
      { type: 'crafting-right',  x: CRAFTING.RIGHT_SLOT_X,  y: CRAFTING.STATION_Y },
      { type: 'equipment-chest1', x: EQUIPMENT.CHEST_X, y: EQUIPMENT.CHEST1_Y },
      { type: 'equipment-chest2', x: EQUIPMENT.CHEST_X, y: EQUIPMENT.CHEST2_Y },
      { type: 'equipment-chest3', x: EQUIPMENT.CHEST_X, y: EQUIPMENT.CHEST3_Y },
      { type: 'equipment-armor',       x: EQUIPMENT.ARMOR_X,       y: EQUIPMENT.ARMOR_Y },
      { type: 'equipment-consumable1', x: EQUIPMENT.CONSUMABLE1_X, y: EQUIPMENT.CONSUMABLE1_Y }
    ];

    // Dynamically add unlocked consumable slots 2-5
    const maxSlots = game.inventorySystem?.maxConsumableSlots ?? 1;
    const extraSlotDefs = [
      { type: 'equipment-consumable2', x: EQUIPMENT.CONSUMABLE2_X, y: EQUIPMENT.CONSUMABLE2_Y },
      { type: 'equipment-consumable3', x: EQUIPMENT.CONSUMABLE3_X, y: EQUIPMENT.CONSUMABLE3_Y },
      { type: 'equipment-consumable4', x: EQUIPMENT.CONSUMABLE4_X, y: EQUIPMENT.CONSUMABLE4_Y },
      { type: 'equipment-consumable5', x: EQUIPMENT.CONSUMABLE5_X, y: EQUIPMENT.CONSUMABLE5_Y }
    ];
    for (let i = 0; i < maxSlots - 1; i++) {
      if (extraSlotDefs[i]) slots.push(extraSlotDefs[i]);
    }

    // Filter out consumable slots that are occupied by the magic meter — those
    // are display-only and must not accept SPACE / show the proximity highlight.
    const meter = game.player?.magicMeter;
    const meterSlots = (meter?.active && Array.isArray(meter.slots)) ? new Set(meter.slots) : null;
    const centerInteractive = this.isCenterCraftingSlotInteractive();
    const filteredSlots = slots.filter(s => {
      if (s.type === 'crafting-center' && !centerInteractive) return false;
      // A slot a wish broke takes nothing.
      const chest = s.type.match(/^equipment-chest(\d)$/);
      if (chest && game.player?.destroyedSlots?.[parseInt(chest[1], 10) - 1]) return false;
      if (meterSlots) {
        const m = s.type.match(/^equipment-consumable(\d)$/);
        if (m && meterSlots.has(parseInt(m[1], 10) - 1)) return false;
      }
      return true;
    });

    // Crafting slots highlight on any pixel overlap between the player's cell
    // and the slot's char cell (column x+1, not the bracket column x) — a
    // center-distance radius missed diagonal overlaps the eye reads as "on
    // the slot". With several overlapping, the largest overlap wins.
    let bestOverlap = 0;
    let overlapSlot = null;
    for (const slot of filteredSlots) {
      if (!slot.type.startsWith('crafting-')) continue;
      const ox = 1 - Math.abs(playerCenterX - (slot.x + 1.5));
      const oy = 1 - Math.abs(playerCenterY - (slot.y + 0.5));
      if (ox <= 0 || oy <= 0) continue;
      if (ox * oy > bestOverlap) {
        bestOverlap = ox * oy;
        overlapSlot = slot;
      }
    }
    if (overlapSlot) return overlapSlot;

    let nearestSlot = null;
    let minDistance = Infinity;

    for (const slot of filteredSlots) {
      if (slot.type.startsWith('crafting-')) continue;
      const range = slot.range ?? INTERACTION_DISTANCE;
      const dx = playerCenterX - slot.x;
      const dy = playerCenterY - slot.y;
      const distance = Math.sqrt(dx * dx + dy * dy);

      if (distance < range && distance < minDistance) {
        minDistance = distance;
        nearestSlot = slot;
      }
    }

    return nearestSlot;
  }

  /**
   * Show a plain notice in the pickup box (PickupBox, bottom of screen):
   * status lines like 'FIREPLACE LIT' or a boss defeat. Items go through
   * announceItem instead, so their name can retire after the first sighting.
   * Never center-screen: large center text is the THREE's voice alone.
   */
  showPickupMessage(text, color = null, duration = null) {
    this._showAlert({ glyph: null, text: text.toUpperCase(), color, duration });
  }

  /** Everything the Satchel held is in hand; the TAB line says where it went. */
  announceSatchel() {
    this._showAlert({ glyph: null, text: 'Ingredients collected.', hint: SATCHEL_HINT, color: null, duration: null });
  }

  /**
   * Show an item in the pickup box — its glyph and its name (`label`,
   * default the item's own name) — only the first time this run the item
   * comes to hand. After that no box shows at all: the item is already known.
   * A Bottle's box adds a smaller line under the name pointing at the TAB
   * Bottles column, where an unslotted Bottle is chosen (the user's call,
   * 2026-12-23: the one sanctioned key hint in the pickup box).
   */
  announceItem(char, label = null) {
    const game = this.game;
    if (game.announcedItemChars.has(char)) return;
    game.announcedItemChars.add(char);
    const data = getItemData(char);
    const text = (label ?? data?.name ?? char).toUpperCase();
    const hint = data?.bottle ? BOTTLE_PICKUP_HINT : null;
    this._showAlert({ glyph: char, text, hint, color: data?.color ?? null, duration: null });
  }

  /**
   * A stackable consumable joined an existing stack (mergeStackableConsumable):
   * the box always shows — glyph and the new count (×2) — because the count
   * is news even when the item is not. The name still shows only the first
   * time this run, same as announceItem.
   */
  announceStack(char, count) {
    const game = this.game;
    const data = getItemData(char);
    const named = !game.announcedItemChars.has(char);
    game.announcedItemChars.add(char);
    const text = named ? `${data?.name ?? char} ×${count}`.toUpperCase() : `×${count}`;
    this._showAlert({ glyph: char, text, count, color: data?.color ?? null, duration: null });
  }

  /**
   * Announce what a crafting motion (crafting station, Fireplace, Press,
   * cauldron) just made. Unlike a world pickup, crafted output always shows a
   * box: the player made it on purpose, so a bake or a brew with no visible
   * result reads as a failed craft. The name still shows only the first time
   * this run (announceItem); after that the box carries the glyph alone, or
   * glyph + ×N when `stack` (the return of mergeStackableConsumable) says it
   * joined one.
   */
  announceCrafted(char, stack = null) {
    if (stack) { this.announceStack(char, stack.count); return; }
    const game = this.game;
    if (!game.announcedItemChars.has(char)) { this.announceItem(char); return; }
    const data = getItemData(char);
    this._showAlert({ glyph: char, text: '', color: data?.color ?? null, duration: null });
  }

  /** Pickup-result dispatch shared by the world pickup (main.js) and the shop. */
  announcePickupResult(result) {
    if (!result.message) return;
    if (result.pickedUpChar && result.stackCount) this.announceStack(result.pickedUpChar, result.stackCount);
    else if (result.pickedUpChar) this.announceItem(result.pickedUpChar, result.message);
    else this.showPickupMessage(result.message);
  }

  // The newest alert always takes the box at once: whatever was showing is
  // replaced, and nothing waits its turn. An alert is about what the player
  // just did, so one shown late reads as an answer to the wrong action. The
  // Log keeps the ones that were replaced (LogSystem).
  _showAlert(entry) {
    const game = this.game;
    game.pickupMessage = entry;
    game.pickupMessageTimer = entry.duration ?? game.PICKUP_MESSAGE_DURATION;
    entry.shownFor = game.pickupMessageTimer;
    game.logSystem.record(entry);
  }

  // Clears the pickup box: when its alert has run its time (main.js), and on
  // full state resets — pickup feedback must never cross a run/session
  // boundary (bug #198: a demo-replay pickup left "SPEAR" showing on the first
  // REST screen of the next real run). Enforced by
  // tools/check-reset-parity.mjs on both reset paths.
  clearPickupFeedback() {
    this.game.pickupMessage = null;
    this.game.pickupMessageTimer = 0;
  }

  /**
   * A wish just broke quick slot `idx` (WishSystem.spend): its HUD slot
   * flashes and shakes so the loss is seen as it happens. Retriggered by
   * toggling the class, as the HP heal-blink is.
   */
  animateBrokenSlot(idx) {
    const el = [this.game.ui?.slot1, this.game.ui?.slot2, this.game.ui?.slot3][idx];
    if (!el) return;
    el.classList.remove('slot-breaking');
    void el.offsetWidth;
    el.classList.add('slot-breaking');
  }

  updateUI() {
    const game = this.game;
    if (!game.player) return;

    setText(game.ui.hp, game.player.hp);
    // Low-HP warning: blink dark red on the HP value (matches player char blink)
    if (game.player.hp > 0 && game.player.hp <= 3) {
      const blinkCycle = Math.floor(game.player.statusBlinkTimer / 0.25);
      game.ui.hp.style.color = blinkCycle % 2 === 0 ? '#660000' : '';
    } else if (game.ui.hp.style.color) {
      game.ui.hp.style.color = '';
    }
    const currentDepth = game.getCurrentZoneDepth();
    setText(game.ui.depth, currentDepth);

    // At max depth: color L# to match the zone, unless its boss is still
    // undefeated — then pulse like the north-exit 'B' letter (preBossGateActive).
    if (game.ui.depthDisplay) {
      const currentZone = game.zoneSystem.currentZone;
      const zoneData = ZONES[currentZone];
      const cap = zoneData?.bossDepth ?? zoneData?.maxDepth;
      const atMaxDepth = cap != null && currentDepth >= cap;
      const bossPending = atMaxDepth && zoneData?.bossDepth != null &&
        !game.zoneSystem.defeatedBosses?.has(currentZone);

      game.ui.depthDisplay.classList.toggle('boss-pending', bossPending);
      game.ui.depthDisplay.style.color = bossPending
        ? ''
        : (atMaxDepth ? zoneData.exitColor : '');
    }

    if (game.keys.tab) {
      if (!game.ui.inventory.firstElementChild) {
        game.ui.inventory.innerHTML = `<span style="color: ${COLORS.ITEM}">[TAB]</span>`;
      }
    } else if (game.ui.inventory.firstElementChild || game.ui.inventory.textContent !== '[TAB]') {
      game.ui.inventory.textContent = '[TAB]';
    }

    // Individual slot elements — each pinned to a static position in CSS
    const slotEls  = [game.ui.slot1, game.ui.slot2, game.ui.slot3];
    const charEls  = [game.ui.weaponChar1, game.ui.weaponChar2, game.ui.weaponChar3];
    const SUBSCRIPTS = ['₁', '₂', '₃'];
    const INACTIVE_WEAPON = '#aa3333'; // dim red, matches canvas inactive chest tone

    for (let i = 0; i < 3; i++) {
      const el     = slotEls[i];
      const charEl = charEls[i];
      if (!el || !charEl) continue;
      const isDestroyed = game.player.destroyedSlots?.[i];

      if (isDestroyed) {
        setText(charEl, 'X');
        charEl.style.color = '';
        el.style.color = INACTIVE_WEAPON;
        el.style.opacity = '1';
        continue;
      }

      const item = game.player.quickSlots[i];
      const consumableSelected = !!game.consumableTriggerSystem.armed();
      const isActive = i === game.player.activeSlotIndex && !consumableSelected;
      const color = isActive ? '#ffffff' : INACTIVE_WEAPON;

      setText(charEl, item ? item.char : SUBSCRIPTS[i]);
      charEl.style.color = item ? (item.color || '') : '';
      el.style.opacity = (item?.data?.type === 'TRAP' && item.charges === 0) ? '0.3' : '1';
      el.style.color = color;
    }

    // Armor display
    const armorChar = game.inventorySystem.equippedArmor ? game.inventorySystem.equippedArmor.char : ' ';
    const armorColor = game.inventorySystem.equippedArmor ? (game.inventorySystem.equippedArmor.color || '#aaaaff') : '#00cccc';
    setText(game.ui.armorChar, armorChar);
    game.ui.armorChar.style.color = armorColor;

    // Consumable display — slots 1-2 functional, slot 3 locked, slots 4-5 empty
    const consumables = (game.player && game.player.equippedConsumables)
      ? game.player.equippedConsumables
      : game.inventorySystem.equippedConsumables;
    const consumableEls = [
      game.ui.consumableChar1,
      game.ui.consumableChar2,
      game.ui.consumableChar3,
      game.ui.consumableChar4,
      game.ui.consumableChar5
    ];

    const maxConsumableSlots = game.inventorySystem?.maxConsumableSlots ?? 2;
    const cslotEls = [
      game.ui.cslot1, game.ui.cslot2, game.ui.cslot3,
      game.ui.cslot4, game.ui.cslot5
    ];
    const CONSUMABLE_SUBSCRIPTS = ['₄', '₅', '₆', '₇', '₈'];

    const meter = game.player?.magicMeter;
    for (let i = 0; i < 5; i++) {
      const el      = consumableEls[i];
      const cslotEl = cslotEls[i];
      if (!el) continue;

      // Gold Breath curse: the slots are coins — every functional slot
      // renders `c` wired to the coin tally (bright while the wallet holds
      // something, dry-dim when empty). Sits above the meter branch because
      // the curse owns the whole row; locked slots fall through to their
      // normal grey rendering below. The armed blink still runs: arming a
      // slot (keys 4-8) and pressing SPACE/SHIFT is exactly what flips a
      // coin now. Nothing explains this — the row simply became your hoard.
      if (game.goldBreathCurseActive && i < maxConsumableSlots) {
        const isSelected = i === (game.player?.selectedConsumableIndex ?? -1);
        const armedBlinkOn = (performance.now() % 800) < 400;
        if (cslotEl) cslotEl.style.color = (isSelected && armedBlinkOn) ? '#ffffff' : '';
        setText(el, 'c');
        el.style.color = (game.inventorySystem?.getCoinCount?.() ?? 0) > 0 ? '#ffd700' : '#665500';
        el.style.opacity = '1';
        continue;
      }

      // Magic-meter slot: render a mana fill block instead of a consumable
      // char. Fill is this slot's share of the cumulative pool (front slots
      // fill first, back slots drain first) — see MagicSystem.getSlotFill.
      if (meter?.active && meter.slots?.includes(i)) {
        const fill = game.magicSystem.getSlotFill(game.player, i);
        if (cslotEl) cslotEl.style.color = '#9966cc';
        setText(el, _manaFillChar(fill.current, fill.max));
        el.style.color = _manaFillColor(fill.current, fill.max);
        el.style.opacity = '1';
        continue;
      }

      // Slots beyond maxConsumableSlots are locked — grey brackets and char
      if (i >= maxConsumableSlots) {
        if (cslotEl) cslotEl.style.color = '#333333';
        setText(el, ' ');
        el.style.color = '#333333';
        el.style.opacity = '1';
        continue;
      }

      // Functional slot — blink bracket white when armed for SPACE (keys 4-8),
      // otherwise reset to CSS default (yellow). True on/off (not a color swap)
      // reads as "armed, one-time SPACE action" — same 800ms cadence as the
      // isEffectActive pulse below, for one consistent blink rhythm on this bar.
      const isSelected = i === (game.player?.selectedConsumableIndex ?? -1);
      const armedBlinkOn = (performance.now() % 800) < 400;
      if (cslotEl) cslotEl.style.color = (isSelected && armedBlinkOn) ? '#ffffff' : '';

      // Functional unlocked slots
      if (consumables[i]) {
        const isBlinking = game.inventorySystem.consumableBlinkSlot === i
          && game.inventorySystem.consumableBlinkTimer > 0;
        const isEffectActive = (game.inventorySystem.activeEffectTimers?.[i] ?? 0) > 0;

        // Oils only fire on bow/dagger/spear (oilAppliesTo). Dim the slot when an
        // oil is held but the active weapon can't use it.
        const isOilInert = (() => {
          const oilEffect = consumables[i].data?.oilEffect;
          if (!oilEffect) return false;
          const weapon = game.player?.quickSlots?.[game.player.activeSlotIndex];
          return !oilAppliesTo(oilEffect, weapon?.data);
        })();

        if (isBlinking && game.inventorySystem.consumableBlinkShowBlock) {
          setText(el, '\u2588'); // █ solid block
          el.style.color = consumables[i].color || COLORS.ITEM;
          el.style.opacity = '1';
        } else {
          setText(el, consumables[i].char);
          if (game.inventorySystem.consumableCooldowns[i] > 0) {
            el.style.color = '#666666';
            el.style.opacity = '1';
          } else if (isEffectActive) {
            // Slow pulse (800ms) while the consumable effect is running
            const blinkOn = (performance.now() % 800) < 400;
            el.style.color = consumables[i].color || COLORS.ITEM;
            el.style.opacity = blinkOn ? '1' : '0.25';
          } else {
            el.style.color = consumables[i].color || COLORS.ITEM;
            el.style.opacity = isOilInert ? '0.4' : '1';
          }
        }
      } else if (game.inventorySystem.spentConsumableSlots[i]) {
        setText(el, CONSUMABLE_SUBSCRIPTS[i]);
        el.style.color = '#333';
        el.style.opacity = '1';
      } else {
        setText(el, CONSUMABLE_SUBSCRIPTS[i]);
        el.style.color = '#555';
        el.style.opacity = '1';
      }
    }

    this._fitStatusBar();
  }

  // Status bar content (HP/depth/slots/equipment/inventory hint) is laid out
  // with a flexible, content-sized row rather than hand-picked pixel
  // offsets — arcade-font glyph widths aren't reliably knowable ahead of
  // time (see git history: two rounds of hand-tuned `left:` values both
  // produced wrong spacing or overflow). This measures the row's actual
  // rendered width and scales it down from the left edge
  // whenever it would exceed the bar, so content can never bleed past the
  // game's width no matter what font/string lengths end up on screen.
  // #ui-overlay also carries `overflow: hidden` as a hard backstop.
  //
  // Measuring forces a layout, so it runs only when the row's text changed or
  // either box was resized (a font arriving, the window); colours and opacity
  // don't change its width.
  _fitStatusBar() {
    const inner = this.game.ui.overlayInner;
    if (!inner) return;

    if (!this._statusBarResizeWatch && typeof ResizeObserver !== 'undefined') {
      this._statusBarResizeWatch = new ResizeObserver(() => { this._statusBarFitText = null; });
      this._statusBarResizeWatch.observe(inner);
      if (inner.parentElement) this._statusBarResizeWatch.observe(inner.parentElement);
    }
    const text = inner.textContent;
    if (this._statusBarResizeWatch && text === this._statusBarFitText) return;
    this._statusBarFitText = text;

    inner.style.transform = '';
    const available = inner.parentElement.clientWidth;
    const needed = inner.getBoundingClientRect().width;

    if (available > 0 && needed > available) {
      inner.style.transform = `scaleX(${available / needed})`;
    }
  }

  // Open a slot menu and flag it to close on any movement key press.
  // Used for all equipment and chest slot menus (not crafting).
  _openSlotMenu() {
    this.closeOnMovement = true;
  }

  openEquipmentMenu(slotType) {
    const game = this.game;
    this.markMenuOpen();
    game.currentMenuSlot = slotType;
    game.selectedMenuIndex = 0;

    game.menuItems = game.inventorySystem.openEquipmentMenu(slotType);
    game.renderController.menuOverlay.render(game);
    this._openSlotMenu();
  }

  // Mana conversion menu: opens when player presses SPACE next to the
  // magic-meter slot. Lists ingredients in inventory whose mana values are
  // exposed in this phase (Phase 1: Goo only). Each entry converts one unit.
  openManaConversionMenu(slotIdx) {
    const game = this.game;
    const player = game.player;
    if (!player) return;

    // Phase 1: only Goo ('g') is exposed. Phase 2 expands to scale, fire
    // essence, ash, eye, herb, root, venom, gems.
    const PHASE_1_INGREDIENTS = ['g'];

    const counts = new Map();
    for (const ch of game.getIngredients()) {
      counts.set(ch, (counts.get(ch) ?? 0) + 1);
    }

    const items = [];
    for (const ch of PHASE_1_INGREDIENTS) {
      const count = counts.get(ch) ?? 0;
      if (count === 0) continue;
      const data = game.getIngredientData(ch);
      const yieldAmount = 1; // Phase 1: 1 goo = 1 mana
      items.push({
        action: 'convert',
        char: ch,
        label: `${ch} - ${data?.name ?? ch} (x${count})  →  +${yieldAmount} mana`
      });
    }

    this.markMenuOpen();
    game.currentMenuSlot = 'mana-conversion';
    game.manaConversionSlot = slotIdx;
    game.selectedMenuIndex = 0;
    game.menuItems = items;
    game.renderController.menuOverlay.render(game);
    this._openSlotMenu();
  }

  openChestRetrievalMenu(slotIdx = null) {
    const game = this.game;
    this.markMenuOpen();
    game.currentMenuSlot = 'chest';
    game.chestTargetSlot = slotIdx;
    game.selectedMenuIndex = 0;
    if (slotIdx !== null) game.selectedWeaponSlotIndex = slotIdx;

    game.menuItems = game.inventorySystem.getChestContents();
    game.renderController.menuOverlay.render(game);
    this._openSlotMenu();
  }

  /**
   * Open the item picker for a crafting slot. `cs` is the station being
   * filled — the REST station by default, or the Dragon Forge's
   * (ForgeSystem). The forge passes `includeChest: false`: the REST Item
   * Chest is out of reach in the field, so only carried items are offered —
   * which includes weapons swapped out of a quick slot this trip
   * (pendingChestDeposits), as the Settlement PAWN list already does.
   */
  openCraftingMenu(slotType, cs = this.game.craftingSystem, { includeChest = true } = {}) {
    const game = this.game;
    this.markMenuOpen();
    game.currentMenuSlot = slotType;
    game.menuCraftingSystem = cs;
    game.selectedMenuIndex = 0;

    const weaponsList = [];
    const armorList = [];
    const consumableList = [];
    const equippedMenuItems = new Set();

    // Equipped weapons first (dedup priority), then chest
    for (const item of game.player.quickSlots) {
      if (item && !weaponsList.find(i => i.char === item.char)) {
        weaponsList.push(item);
        equippedMenuItems.add(item);
      }
    }
    for (const item of game.inventorySystem.pendingChestDeposits) {
      if (!weaponsList.find(i => i.char === item.char)) {
        weaponsList.push(item);
      }
    }
    if (includeChest) {
      for (const item of game.inventorySystem.itemChest) {
        if (!weaponsList.find(i => i.char === item.char)) {
          weaponsList.push(item);
        }
      }
    }

    // Equipped armor first, then armor inventory
    const equippedArmor = game.inventorySystem.equippedArmor;
    if (equippedArmor && !armorList.find(i => i.char === equippedArmor.char)) {
      armorList.push(equippedArmor);
      equippedMenuItems.add(equippedArmor);
    }
    for (const item of game.inventorySystem.armorInventory) {
      if (!armorList.find(i => i.char === item.char)) {
        armorList.push(item);
      }
    }

    // Equipped consumables first, then consumable inventory
    for (const item of game.inventorySystem.equippedConsumables) {
      if (item && !consumableList.find(i => i.char === item.char)) {
        consumableList.push(item);
        equippedMenuItems.add(item);
      }
    }
    for (const item of game.inventorySystem.allUnequippedConsumables()) {
      if (!consumableList.find(i => i.char === item.char)) {
        consumableList.push(item);
      }
    }

    game.equippedMenuItems = equippedMenuItems;

    const ingredientCounts = new Map();
    const ingredientList = [];
    for (const ingredientChar of game.getIngredients()) {
      ingredientCounts.set(ingredientChar, (ingredientCounts.get(ingredientChar) ?? 0) + 1);
      if (!ingredientList.includes(ingredientChar)) {
        ingredientList.push(ingredientChar);
      }
    }
    // Coins live in the passive wallet, not in any ingredient pool. Surface
    // them here so recipes that consume `c` are still selectable.
    const coinCount = game.inventorySystem?.getCoinCount?.() ?? 0;
    if (coinCount > 0) {
      ingredientList.push('c');
      ingredientCounts.set('c', coinCount);
    }
    // Meter mana is craftable as Mana (𝑚) too, CRAFT_MANA_COST per pick.
    const meterMana = game.magicSystem.craftableManaCount(game.player);
    if (meterMana > 0) {
      if (!ingredientList.includes('𝑚')) ingredientList.push('𝑚');
      ingredientCounts.set('𝑚', (ingredientCounts.get('𝑚') ?? 0) + meterMana);
    }
    game.ingredientCounts = ingredientCounts;

    // Sort identified partners to top when opposite slot is filled
    const otherSlot = slotType === 'left' ? cs.rightSlot : cs.leftSlot;
    if (otherSlot) {
      const partnerChars = cs.getIdentifiedPartners(otherSlot);
      const identifiedMap = new Map();
      for (const partnerChar of partnerChars) {
        const recipe = findRecipe(otherSlot, partnerChar);
        identifiedMap.set(partnerChar, recipe?.name ?? '');
      }
      game.identifiedMenuItems = identifiedMap;
      game.failedMenuItems = cs.getFailedPartners(otherSlot);
      ingredientList.sort((a, b) => {
        const rank = x => identifiedMap.has(x) ? 0 : game.failedMenuItems.has(x) ? 2 : 1;
        return rank(a) - rank(b);
      });
    } else {
      game.identifiedMenuItems = null;
      game.failedMenuItems = null;
    }

    if (slotType === 'center') {
      // The centre Dismantles: only what has a pair to break into is listed —
      // crafted items and ingredients, and raw ones with a Raw Dismantle. An
      // item no recipe makes (the Pickaxe) is left out.
      // Ingredients are read from the pile itself — meter Mana and wallet coins
      // listed above are not pile ingredients a Dismantle could take.
      const dismantles = (item) => !!findDismantlePair(item.char);
      const dismantlableIngredients = [...new Set(game.getIngredients())].filter(char => findDismantlePair(char));
      game.menuColumns = [
        weaponsList.filter(dismantles), armorList.filter(dismantles),
        dismantlableIngredients, consumableList.filter(dismantles)
      ];
      // Open on armor, or the first column holding something when there is none.
      const firstFilled = game.menuColumns.findIndex(list => list.length > 0);
      game.selectedColumn = game.menuColumns[1].length > 0 || firstFilled === -1 ? 1 : firstFilled;
    } else {
      game.menuColumns = [weaponsList, armorList, ingredientList, consumableList];
      game.selectedColumn = 2;
    }

    // Once one side holds something, every entry that wouldn't craft with it
    // is greyed and unselectable (isMenuEntryDisabled). Each column lists its
    // craftable entries first, keeping their order otherwise.
    game.uncraftableMenuItems = new Set();
    if (otherSlot && slotType !== 'center') {
      for (const list of game.menuColumns) {
        for (const entry of list) {
          const char = typeof entry === 'string' ? entry : entry.char;
          const crafts = slotType === 'left' ? cs.pairCrafts(char, otherSlot) : cs.pairCrafts(otherSlot, char);
          if (!crafts) game.uncraftableMenuItems.add(entry);
        }
        list.sort((a, b) => game.uncraftableMenuItems.has(a) - game.uncraftableMenuItems.has(b));
      }
      // Open on a column that has something to pick, the usual one first.
      const pickable = (list) => list.some(entry => !this.isMenuEntryDisabled(entry));
      if (!pickable(game.menuColumns[game.selectedColumn])) {
        const firstPickable = game.menuColumns.findIndex(pickable);
        if (firstPickable !== -1) game.selectedColumn = firstPickable;
      }
    }

    // Empty columns are non-navigable — moveColumn skips them and the overlay
    // hides their side arrows. If every column is empty, the overlay shows the
    // "need ingredients" message instead of a column.
    game.disabledColumns = game.menuColumns.map(list => list.length === 0);
    if (game.disabledColumns[game.selectedColumn]) {
      const firstEnabled = game.disabledColumns.findIndex(d => !d);
      if (firstEnabled !== -1) game.selectedColumn = firstEnabled;
    }

    game.menuItems = game.menuColumns[game.selectedColumn];
    game.selectedMenuIndex = this.firstSelectableIndex();
    game.renderController.menuOverlay.render(game);
  }

  /**
   * Dimmed menu entries can't be selected or landed on: action items marked
   * `disabled`, and crafting-menu entries that wouldn't craft with the item
   * already in the other slot (game.uncraftableMenuItems).
   */
  isMenuEntryDisabled(entry) {
    return !!entry?.disabled || !!this.game.uncraftableMenuItems?.has(entry);
  }

  /** Index of the current column's first selectable entry, or -1 when none is. */
  firstSelectableIndex() {
    return this.game.menuItems.findIndex(entry => !this.isMenuEntryDisabled(entry));
  }

  _playMenuSound(name, volume = 0.5) {
    this.game.audioSystem?.playSFX?.(name, volume);
  }

  /**
   * Every opener marks its menu open through here. The sound is skipped when
   * a menu is already up (a refresh in place), and when the slot popup's
   * animation, which sounded on the press, is what is opening it.
   */
  markMenuOpen() {
    const game = this.game;
    if (!game.menuOpen && !game.slotPopup) this._playMenuSound('menu_open', MENU_OPEN_VOLUME);
    game.menuOpen = true;
  }

  /** The player backs out of the open menu without choosing. */
  dismissMenu() {
    this._playMenuSound('menu_close');
    this.closeMenu();
  }

  closeMenu() {
    const game = this.game;
    // Handle alchemy cancellation (Shift key closes menu without selection)
    if (game.currentMenuSlot === 'alchemy') {
      game.alchemySystem?.cancelCauldron();
    }
    game.menuOpen = false;
    game.currentMenuSlot = null;
    game.menuCraftingSystem = null;
    game.menuColumns = null;
    game.disabledColumns = [];
    game.identifiedMenuItems = null;
    game.failedMenuItems = null;
    game.uncraftableMenuItems = null;
    game.ingredientCounts = null;
    game.equippedMenuItems = null;
    game.manaConversionSlot = null;
    game.alchemyMenuTitle = null;
    game.ui.menu.classList.add('hidden');
  }

  selectMenuItem() {
    const game = this.game;
    if (!game.menuOpen) return;
    if (game.menuItems.length === 0) {
      this.closeMenu();
      return;
    }

    const selectedItem = game.menuItems[game.selectedMenuIndex];
    // Dimmed options are unselectable; -1 means the column has none to pick.
    if (!selectedItem || this.isMenuEntryDisabled(selectedItem)) return;
    this._playMenuSound('menu_choose');

    // Handle mana conversion (ingredient → magic meter)
    if (game.currentMenuSlot === 'mana-conversion') {
      if (selectedItem.action === 'convert') {
        const added = game.magicSystem?.convertIngredientToMana(game.player, selectedItem.char) ?? 0;
        if (added > 0) {
          game.audioSystem?.playSFX?.('pickup', 0.6);
          // Refresh menu so updated counts (or removal of empty entries) show
          this.openManaConversionMenu(game.manaConversionSlot ?? 0);
          game.updateUI();
        } else {
          // Either inventory empty for this char or meter is full — close
          this.closeMenu();
          game.updateUI();
        }
      }
      return;
    }

    // Handle press operations (oil press inside huts)
    if (game.currentMenuSlot === 'press') {
      const rawChar = typeof selectedItem === 'string' ? selectedItem : selectedItem.char;
      game.pressSystem?.commitSelection(rawChar);
      return;
    }

    // Handle fireplace operations (fireplace inside huts)
    if (game.currentMenuSlot === 'fireplace') {
      const rawChar = typeof selectedItem === 'string' ? selectedItem : selectedItem.char;
      game.fireplaceSystem?.commitSelection(rawChar);
      return;
    }

    // Fireplace stoke-quantity submenu (how many sticks to feed at once)
    if (game.currentMenuSlot === 'fireplace-stoke-qty') {
      game.fireplaceSystem?.commitStickQuantity(selectedItem.value);
      return;
    }

    // Fireplace bake-quantity submenu (how many Grain to bake at once)
    if (game.currentMenuSlot === 'fireplace-bake-qty') {
      game.fireplaceSystem?.commitBakeQuantity(selectedItem.bakeChar, selectedItem.value);
      return;
    }

    // Fireplace ore-quantity submenu (how many ore to smelt at once)
    if (game.currentMenuSlot === 'fireplace-ore-qty') {
      game.fireplaceSystem?.commitOreQuantity(selectedItem.value);
      return;
    }

    // Handle alchemy cauldron operations (water → starter potion → true potion)
    if (game.currentMenuSlot === 'alchemy') {
      game.alchemySystem?.commitSelection(selectedItem);
      return;
    }

    // Handle Wizard Hut operations (Gather Materials / Summon Golem)
    if (game.currentMenuSlot === 'wizard') {
      game.wizardSystem?.commitSelection(selectedItem);
      return;
    }

    // Handle condenser potion selection menu (when multiple potions equipped)
    if (game.currentMenuSlot === 'condenser') {
      game.alchemySystem?.commitCondenserSelection(selectedItem);
      game.closeMenu();
      game.updateUI();
      return;
    }

    // Handle chest operations
    if (game.currentMenuSlot === 'chest') {
      if (selectedItem.action === 'retrieve') {
        const targetIdx = game.chestTargetSlot;

        const item = game.inventorySystem.retrieveFromChest(selectedItem.item);
        if (!item) return;

        if (targetIdx !== null && targetIdx !== undefined) {
          // Place into the specific slot this chest corresponds to
          const displaced = game.player.quickSlots[targetIdx];
          game.player.quickSlots[targetIdx] = item;
          game.player.activeSlotIndex = targetIdx;
          if (displaced) {
            game.inventorySystem.addToChest(displaced);
          }
          game.saveGameState();
          game.renderer.markBackgroundDirty();
          game.closeMenu();
          game.updateUI();
        } else {
          // Fallback: first empty slot or active slot swap
          const droppedItem = game.player.pickupItem(item);
          if (droppedItem) {
            game.inventorySystem.addToChest(droppedItem);
            game.saveGameState();
            game.renderer.markBackgroundDirty();
            game.updateUI();
            game.openChestRetrievalMenu(null);
          } else {
            game.saveGameState();
            game.renderer.markBackgroundDirty();
            game.closeMenu();
            game.updateUI();
          }
        }
      }
      return;
    }

    if (game.currentMenuSlot === 'armor') {
      game.inventorySystem.equipArmor(selectedItem);
      game.inventorySystem.applyEquipmentEffectsToPlayer(game.player);
      game.saveGameState();
      game.renderer.markBackgroundDirty();
      game.closeMenu();
      game.updateUI();
      return;
    }

    const consumableSlot = /^consumable([1-5])$/.exec(game.currentMenuSlot);
    if (consumableSlot) {
      const slotIdx = Number(consumableSlot[1]) - 1;
      // A second member of an Exclusive Group (another pair of boots) can't go
      // in beside the first — the slot-replace prompt resolves it, offering
      // only the conflicting slot.
      if (selectedItem && game.inventorySystem.conflictingConsumableSlot(selectedItem, slotIdx) !== -1) {
        game.closeMenu();
        game.slotReplacementSystem.openFromInventory(selectedItem);
        game.renderer.markBackgroundDirty();
        return;
      }
      game.inventorySystem.equipConsumable(slotIdx, selectedItem);
      game.player.equippedConsumables = [...game.inventorySystem.equippedConsumables];
      game.saveGameState();
      game.renderer.markBackgroundDirty();
      game.closeMenu();
      game.updateUI();
      return;
    }

    if (game.currentMenuSlot === 'center') {
      this.handleCenterSlotSelection(selectedItem);
      return;
    }

    if (game.currentMenuSlot === 'left' || game.currentMenuSlot === 'right') {
      const itemChar = typeof selectedItem === 'string' ? selectedItem : selectedItem.char;

      if (typeof selectedItem === 'string') {
        // Mana with none left in the pile comes out of the magic meter
        if (!game.removeIngredient(selectedItem) && selectedItem === '𝑚') {
          game.magicSystem.spendCraftMana(game.player);
        }
      } else {
        this.takeFromInventory(selectedItem);
      }

      // The station this menu was opened for (REST or the Dragon Forge).
      const cs = game.menuCraftingSystem ?? game.craftingSystem;
      if (game.currentMenuSlot === 'left') {
        cs.setLeftSlot(itemChar);
      } else if (game.currentMenuSlot === 'right') {
        cs.setRightSlot(itemChar);
      }

      if (cs.cycleState) {
        game.audioSystem.playStoppableSFX('craft_cycle', 0.6);
      }

      game.saveGameState();
      game.renderer.markBackgroundDirty();
      game.closeMenu();
      game.updateUI();
    }
  }

  handleCenterSlotSelection(selectedItem) {
    const game = this.game;
    const itemChar = typeof selectedItem === 'string' ? selectedItem : selectedItem.char;

    const recipe = findDismantlePair(itemChar);

    if (recipe) {
      game.craftingSystem.stageDismantle(selectedItem, recipe);

      if (typeof selectedItem === 'string') {
        game.removeIngredient(selectedItem);
      } else {
        this.takeFromInventory(selectedItem);
      }

      game.saveGameState();
      game.renderer.markBackgroundDirty();
      game.closeMenu();
      game.updateUI();
    } else {
      game.closeMenu();
    }
  }

  // ─── Crafting slot interactions (space press in REST) ───────────────────────

  handleCraftingSlotClaim(slotType) {
    const game = this.game;

    if (slotType === 'crafting-left') {
      if (!game.craftingSystem.leftSlot) {
        game.openCraftingMenu('left');
        return;
      }
      game.audioSystem.stopSFXByName('craft_cycle');
      const char = game.craftingSystem.clearLeftSlot();
      if (char) this._returnSlotItemToInventory(char);
      game.renderer.markBackgroundDirty();
      game.updateUI();
      return;
    }

    if (slotType === 'crafting-right') {
      if (!game.craftingSystem.rightSlot) {
        game.openCraftingMenu('right');
        return;
      }
      game.audioSystem.stopSFXByName('craft_cycle');
      const char = game.craftingSystem.clearRightSlot();
      if (char) this._returnSlotItemToInventory(char);
      game.renderer.markBackgroundDirty();
      game.updateUI();
      return;
    }

    if (slotType === 'crafting-center') {
      if (game.craftingSystem.hasCenterContent()) {
        this.claimCenter(game.craftingSystem);
        return;
      } else if (!game.craftingSystem.leftSlot && !game.craftingSystem.rightSlot) {
        game.openCraftingMenu('center');
      }
      // If ingredient slots occupied, block interaction silently
    }
  }

  /**
   * Claim a station's finished centre slot and route the result: golem
   * summons, ingredient results to the pile, armor/consumables/weapons to
   * their slots (prompting when full). Shared by the REST station and the
   * Dragon Forge (ForgeSystem) — `cs` is whichever station is being claimed.
   */
  /** Route one crafted ingredient char to the pile (or the magic meter, for Mana). */
  _collectCraftedIngredient(char) {
    const game = this.game;
    // Mirror LootSystem.collectIngredient: Mana tops up the meter when it has
    // room, and otherwise lands in the pile.
    if (char === '𝑚' && game.magicSystem.collectMana(game.player)) {
      // The meter took it.
    } else {
      game.addIngredient(char);
    }
  }

  claimCenter(cs) {
    const game = this.game;
    if (cs.hasCenterContent()) game.craftingSystem.hasCrafted = true;
    game.audioSystem.stopSFXByName('craft_cycle');

    // Golem-result recipes (e.g. Slag + Mana) summon a companion
    // immediately rather than yielding an inventory item — at the
    // combined GOLEM_CAP the claim is refused and the slots stay full
    // (see CraftingSystem.claimCraftedGolem).
    const golemType = cs.claimCraftedGolem(game.golems.length);
    if (golemType) {
      game.companionSystem.spawnGolem(golemType);
      game.audioSystem?.playSFX?.('craft');
      game.showPickupMessage(GOLEM_TYPES[golemType].name);
      game.renderer.markBackgroundDirty();
      game.updateUI();
      return;
    }

    // A tier-up cycle that rolled a fizzle: the weapon pair is spent, Mana is
    // all it leaves, and a red screen flash says the gamble lost.
    const fizzleMana = cs.claimFailedTierUp();
    if (fizzleMana > 0) {
      for (let i = 0; i < fizzleMana; i++) this._collectCraftedIngredient('𝑚');
      game.screenFlash = { startTime: performance.now(), duration: 500, color: '#ff2222' };
      this.announceCrafted('𝑚');
      game.renderer.markBackgroundDirty();
      game.updateUI();
      return;
    }

    // Ingredient-result recipes (e.g. Mana) land straight in the pile —
    // they're raw ingredients, not equippable items, and must never
    // occupy a weapon/consumable slot.
    const ingredientChar = cs.claimCraftedIngredient();
    if (ingredientChar) {
      this._collectCraftedIngredient(ingredientChar);
      game.audioSystem?.playSFX?.('craft');
      this.announceCrafted(ingredientChar);
      game.renderer.markBackgroundDirty();
      game.updateUI();
      return;
    }

    const item = cs.claimCraftedItem(
      game.player.position.x,
      game.player.position.y
    );
    if (item) {
      game.audioSystem?.playSFX?.('craft');
      // Crafted output counts as touched for the Three Room's globe — the
      // run put it in the player's hands just as surely as a floor pickup.
      game.threeSlotGlobeSystem.recordTouched(item.char);
      let stack = null;
      if (item.data.type === 'ARMOR') {
        // Mirror world-pickup behavior: auto-equip, or prompt when occupied
        if (game.inventorySystem.equippedArmor !== null) {
          game.slotReplacementSystem.open(item, 'armor');
          game.renderer.markBackgroundDirty();
          return;
        }
        game.inventorySystem.armorInventory.push(item);
        game.inventorySystem.equipArmor(item);
        game.inventorySystem.applyEquipmentEffectsToPlayer(game.player);
      } else if (item.data.type === 'CONSUMABLE' && game.inventorySystem.isBottle(item)) {
        // A crafted Bottle goes where a world pickup would: a free slot, else
        // the prompt asks (BottlesSystem.asksForSlot).
        if (game.bottlesSystem.asksForSlot(item, game.player)) {
          game.slotReplacementSystem.open(item, 'consumable');
          game.renderer.markBackgroundDirty();
          return;
        }
        game.bottlesSystem.stow(item, game.player);
      } else if (item.data.type === 'CONSUMABLE') {
        // A crafted stackable (Meat Jerky, Sandwich, ...) joins an existing
        // stack like a world pickup does, instead of contesting a slot.
        stack = game.inventorySystem.mergeStackableConsumable(item);
        if (!stack) {
          const emptySlot = game.inventorySystem.firstFreeConsumableSlot(game.player);
          if (emptySlot === -1 || game.inventorySystem.conflictingConsumableSlot(item) !== -1) {
            game.slotReplacementSystem.open(item, 'consumable');
            game.renderer.markBackgroundDirty();
            return;
          }
          game.inventorySystem.consumableInventory.push(item);
          game.inventorySystem.equipConsumable(emptySlot, item);
        }
      } else if (item.data.type === 'WEAPON' || item.data.type === 'TRAP') {
        if (trapAlreadyEquipped(game.player, item)) {
          game.inventorySystem.addToChest(item);
        } else if (game.player.quickSlotsFull()) {
          // Full quick slots: prompt for the destination like armor and
          // consumables above, rather than silently swapping the active slot.
          game.slotReplacementSystem.open(item, 'weapon');
          game.renderer.markBackgroundDirty();
          return;
        } else {
          const dropped = game.player.pickupItem(item);
          if (dropped) game.inventorySystem.addToChest(dropped);
        }
      } else if (item.data.type === 'INGREDIENT') {
        game.addIngredient(item.char);
      }
      this.announceCrafted(item.char, stack);
      game.renderer.markBackgroundDirty();
      game.updateUI();
    }
  }

  /** Route a character returned from a crafting slot back to the right inventory. */
  /**
   * REST tick: once the player walks away from the crafting station, whatever
   * sits in the left/right slots goes back to inventory (the center slot is
   * derived from them, so it empties too) — except a staged Dismantle, whose
   * centre item goes back instead of its recipe pair. Otherwise the table is
   * a hiding place — anything parked there is out of Charon's reach.
   */
  returnCraftingSlotsWhenAway() {
    const game = this.game;
    const cs = game.craftingSystem;
    if (!game.player || (!cs.leftSlot && !cs.rightSlot)) return;
    const C = GRID.CELL_SIZE;
    const px = (game.player.position.x + C / 2) / C;
    const py = (game.player.position.y + C / 2) / C;
    const AWAY_MARGIN = 2;  // cells beyond the station's bracket span
    const nearX = px >= CRAFTING.LEFT_SLOT_X - AWAY_MARGIN && px <= CRAFTING.RIGHT_SLOT_X + 3 + AWAY_MARGIN;
    const nearY = Math.abs(py - (CRAFTING.STATION_Y + 0.5)) <= AWAY_MARGIN + 0.5;
    if (nearX && nearY) return;

    game.audioSystem.stopSFXByName('craft_cycle');
    // A staged Dismantle hands back the item itself; anything else hands
    // back whatever the player put in the side slots.
    const dismantled = cs.cancelDismantle();
    if (dismantled) {
      this._returnSlotItemToInventory(dismantled);
    } else {
      const left = cs.clearLeftSlot();
      const right = cs.clearRightSlot();
      if (left) this._returnSlotItemToInventory(left);
      if (right) this._returnSlotItemToInventory(right);
    }
    game.renderer.markBackgroundDirty();
    game.updateUI();
  }

  /**
   * Take a live Item out of wherever the player holds it — a quick slot, the
   * armor or consumable slots, the Item Chest, or the armor/consumable
   * inventories — so it can go into a crafting slot. Shared by the crafting
   * menu, the centre-slot Dismantle, and the CRAFT Spell (CraftSpellSystem).
   */
  takeFromInventory(item) {
    const game = this.game;
    const inv = game.inventorySystem;
    const quickSlotIdx = game.player.quickSlots.indexOf(item);
    if (quickSlotIdx !== -1) {
      game.player.quickSlots[quickSlotIdx] = null;
    } else if (inv.equippedArmor === item) {
      inv.equippedArmor = null;
    } else {
      const consumableIdx = inv.equippedConsumables.indexOf(item);
      if (consumableIdx !== -1) {
        inv.equippedConsumables[consumableIdx] = null;
        game.player.equippedConsumables = [...inv.equippedConsumables];
      } else if (item.data.type === 'WEAPON' || item.data.type === 'TRAP') {
        inv.retrieveFromChest(item) ?? inv.retrieveFromPendingChest(item);
      } else if (item.data.type === 'ARMOR') {
        const armorIndex = inv.armorInventory.indexOf(item);
        if (armorIndex > -1) inv.armorInventory.splice(armorIndex, 1);
      } else if (item.data.type === 'CONSUMABLE') {
        inv.removeUnequipped(item);
      }
    }
  }

  // `slotContent` is a slot char, or a live Item (a cancelled Dismantle) that
  // goes back as-is instead of being rebuilt from its char.
  _returnSlotItemToInventory(slotContent) {
    const game = this.game;
    const char = typeof slotContent === 'string' ? slotContent : slotContent.char;
    if (char === '𝑚' && game.magicSystem.refundCraftMana(game.player)) return;
    if (isIngredient(char)) {
      game.addIngredient(char);
    } else if (isItem(char)) {
      const item = typeof slotContent === 'string'
        ? new Item(char, game.player.position.x, game.player.position.y)
        : slotContent;
      if (item.data.type === 'ARMOR') {
        game.inventorySystem.armorInventory.push(item);
      } else if (item.data.type === 'CONSUMABLE') {
        if (game.inventorySystem.isBottle(item) || !game.inventorySystem.mergeStackableConsumable(item)) game.inventorySystem.stashUnequipped(item);
      } else if (item.data.type === 'WEAPON' || item.data.type === 'TRAP') {
        if (trapAlreadyEquipped(game.player, item)) {
          game.inventorySystem.addToChest(item);
        } else {
          const dropped = game.player.pickupItem(item);
          if (dropped) game.inventorySystem.addToChest(dropped);
        }
      } else if (item.data.type === 'INGREDIENT') {
        game.addIngredient(char);
      }
    }
  }

  // ─── Shift-press slot interactions (REST) ────────────────────────────────────

  handleChestStore(slotIdx = null) {
    const game = this.game;
    const targetIdx = slotIdx !== null ? slotIdx : game.player.activeSlotIndex;
    const item = game.player.quickSlots[targetIdx];
    if (!item) return;

    game.inventorySystem.addToChest(item);
    game.player.quickSlots[targetIdx] = null;

    // If we stored from the active slot, switch to next filled slot
    if (targetIdx === game.player.activeSlotIndex) {
      const nextFilled = game.player.quickSlots.findIndex(
        (slot, idx) => idx !== targetIdx && slot !== null
      );
      if (nextFilled !== -1) game.player.activeSlotIndex = nextFilled;
    }
    game.saveGameState();
    game.renderer.markBackgroundDirty();
    game.updateUI();
  }

  /**
   * The equipped slot a SHIFT at a crafting slot takes from (same source as
   * handleCraftingSlotPlace): the armed consumable's slot, else the active
   * quick slot. Null when nothing is held, or the armed item is a Bottle from
   * Bottles (no equipped slot to point at).
   */
  craftingSourceSlotType() {
    const game = this.game;
    const armed = game.consumableTriggerSystem.armed();
    if (armed) return armed.source === 'slot' ? `equipment-consumable${armed.index + 1}` : null;
    return game.player?.heldItem ? `equipment-chest${game.player.activeSlotIndex + 1}` : null;
  }

  /** The item a SHIFT at a crafting slot would place: the armed consumable, else the held item. */
  craftingSourceItem() {
    const armed = this.game.consumableTriggerSystem.armed();
    return armed ? armed.item : (this.game.player?.heldItem ?? null);
  }

  handleCraftingSlotPlace(slotType) {
    const game = this.game;
    const armed = game.consumableTriggerSystem.armed();
    const item = this.craftingSourceItem();
    if (!item) return;

    const clearSource = () => {
      if (armed?.source === 'bottles') {
        game.inventorySystem.removeUnequipped(item);
        game.consumableTriggerSystem.disarm();
      } else if (armed) {
        game.inventorySystem.equippedConsumables[armed.index] = null;
        game.player.equippedConsumables[armed.index] = null;
        game.consumableTriggerSystem.disarm();
      } else {
        game.player.quickSlots[game.player.activeSlotIndex] = null;
      }
    };

    if (slotType === 'crafting-center' && !game.craftingSystem.centerSlot &&
        !game.craftingSystem.leftSlot && !game.craftingSystem.rightSlot) {
      const itemChar = item.char;
      const recipe = findDismantlePair(itemChar);
      if (recipe) {
        game.craftingSystem.stageDismantle(item, recipe);
        clearSource();
        game.saveGameState();
        game.renderer.markBackgroundDirty();
        game.updateUI();
      }
      return;
    }

    if (slotType === 'crafting-left' && !game.craftingSystem.leftSlot) {
      game.craftingSystem.setLeftSlot(item.char);
      clearSource();
      if (game.craftingSystem.cycleState) {
        game.audioSystem.playStoppableSFX('craft_cycle', 0.6);
      }
      game.renderer.markBackgroundDirty();
      game.updateUI();
      return;
    }

    if (slotType === 'crafting-right' && !game.craftingSystem.rightSlot) {
      game.craftingSystem.setRightSlot(item.char);
      clearSource();
      if (game.craftingSystem.cycleState) {
        game.audioSystem.playStoppableSFX('craft_cycle', 0.6);
      }
      game.renderer.markBackgroundDirty();
      game.updateUI();
    }
  }
}

// ─── Magic meter helpers ───────────────────────────────────────────────────

// Writes `text` into a status-bar element only when it differs: rewriting the
// same text still replaces the text node and makes the browser lay the bar out
// again, every frame.
function setText(el, text) {
  const value = String(text);
  if (el.textContent !== value) el.textContent = value;
}

const MANA_FILL_BLOCKS = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'];

function _manaFillChar(current, max) {
  if (max <= 0) return '▁';
  const ratio = Math.max(0, Math.min(1, current / max));
  const idx = Math.round(ratio * (MANA_FILL_BLOCKS.length - 1));
  return MANA_FILL_BLOCKS[idx];
}

function _manaFillColor(current, max) {
  if (current <= 0) return '#553377';
  if (current >= max) return '#ffaaff';
  return '#cc66ff';
}
