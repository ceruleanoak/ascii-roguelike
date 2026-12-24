/**
 * BottlesSystem.js
 *
 * The operations on Bottles — the player's uncapped store of every carried
 * Bottle (`data.bottle`) not equipped in a consumable slot. The array itself
 * lives on InventorySystem (`inventorySystem.bottles`) beside the other
 * carried piles, and dies with them in handleGameOver(); this file owns what
 * is done to a Bottle in it:
 *
 *   - drinking or throwing one straight from Bottles (trigger) — the same
 *     windup throw as a slot, with no slot: `slotIndex: null` on the windup,
 *     so ConsumableWindupEffects skips its per-slot writes;
 *   - turning one Bottle into another in place (replace) — filling an Empty
 *     Bottle at a trough, liquid tile, pool, or bottling a fairy;
 *   - finding an Empty Bottle to fill.
 *
 * Bottles never auto-fire. Equipping a Bottle into a slot is the only way to
 * get the emergency triggers (heal threshold, ⚱ revive, ♔ heal-on-hit) — the
 * slot keeps its full machinery in InventorySystem/ConsumableTriggerSystem.
 * A Bottle that comes to hand, or is chosen in the Bottles column, takes a
 * free slot when there is one (stow / equipIntoFreeSlot). A filled Bottle
 * picked up, bought or crafted with no slot to take it asks where it goes
 * (asksForSlot → the SlotReplacementSystem prompt: a slot, or STORE into
 * Bottles). A picked-up Empty Bottle comes to hand armed (pickUp).
 *
 * A Bottle Ref names one Bottle wherever it sits, so the fill helpers can
 * write back without caring which store holds it:
 *   { source: 'bottles', item }       — an Item in inventorySystem.bottles
 *   { source: 'slot', index }         — equippedConsumables[index]
 * ConsumableTriggerSystem.armed() returns one for the Armed Consumable.
 */

import { Item } from '../entities/Item.js';

export const EMPTY_BOTTLE_CHAR = 'B';

export class BottlesSystem {
  constructor(game) {
    this.game = game;
  }

  get bottles() {
    return this.game.inventorySystem.bottles;
  }

  // A Bottle that comes to hand (pickup, craft, bake) joins Bottles and, when
  // a consumable slot is free, is equipped into it — a free slot is never
  // left empty beside a Bottle. Full slots: it stays in Bottles, no prompt
  // (Bottles are uncapped). Returns the slot index it took, or -1.
  stow(item, player) {
    this.bottles.push(item);
    return this.equipIntoFreeSlot(item, player);
  }

  // Whether a Bottle coming to hand should open the slot-choice prompt rather
  // than drop silently into Bottles: no free slot can take it (or its twin /
  // Exclusive Group holds one). A Health Potion the player can't equip never
  // fires, so where it goes is theirs to choose (bug-inbox 2026-12-23). An
  // Empty Bottle never asks — it comes to hand armed instead (pickUp).
  asksForSlot(item, player) {
    if (item.char === EMPTY_BOTTLE_CHAR) return false;
    const inv = this.game.inventorySystem;
    return inv.firstFreeConsumableSlot(player) === -1 || inv.conflictingConsumableSlot(item) !== -1;
  }

  // A world pickup: stow it, and an Empty Bottle comes to hand armed, as if
  // its slot key were pressed — pick one up in the lab, walk to the trough,
  // SPACE fills it.
  pickUp(item, player) {
    const slot = this.stow(item, player);
    if (item.char !== EMPTY_BOTTLE_CHAR || player.polymorphed) return;
    const triggers = this.game.consumableTriggerSystem;
    if (slot !== -1) triggers.selectSlot(slot);
    else triggers.armBottle(item);
  }

  // Moves `item` from Bottles into the first free consumable slot (not one
  // reserved by the magic meter, not one whose Exclusive Group is taken).
  // Returns the slot index, or -1 when no slot can take it.
  equipIntoFreeSlot(item, player) {
    const inv = this.game.inventorySystem;
    if (!this.bottles.includes(item)) return -1;
    const emptySlot = inv.firstFreeConsumableSlot(player);
    if (emptySlot === -1 || inv.conflictingConsumableSlot(item) !== -1) return -1;
    if (player?.armedBottle === item) player.armedBottle = null;
    inv.equipConsumable(emptySlot, item);
    inv.applyEquipmentEffectsToPlayer(player);
    return emptySlot;
  }

  /** The Item a Bottle Ref points at, or null when it's gone. */
  itemAt(ref) {
    if (!ref) return null;
    if (ref.source === 'slot') return this.game.player?.equippedConsumables?.[ref.index] ?? null;
    return this.bottles.includes(ref.item) ? ref.item : null;
  }

  /**
   * Turn the Bottle at `ref` into a fresh `newChar` Item where it sits, and
   * return the new Item (callers set per-item state on it, e.g. Hot Water's
   * hotWaterRoomsLeft). A Bottles ref is updated to point at the new Item.
   */
  replaceAt(ref, newChar) {
    const inv = this.game.inventorySystem;
    if (ref?.source === 'slot') {
      if (!inv.replaceConsumableSlot(ref.index, newChar)) return null;
      return inv.equippedConsumables[ref.index];
    }
    return this.putAt(ref, new Item(newChar, 0, 0));
  }

  /**
   * Put an already-built `item` where the Bottle at `ref` sits (a brewed
   * potion carrying its ingredient data), and return it. A Bottles ref is
   * updated to point at the new Item.
   */
  putAt(ref, item) {
    const inv = this.game.inventorySystem;
    if (ref?.source === 'slot') {
      if (ref.index < 0 || ref.index >= inv.equippedConsumables.length) return null;
      inv.equippedConsumables[ref.index] = item;
      if (this.game.player?.equippedConsumables) this.game.player.equippedConsumables[ref.index] = item;
      if (inv.spentConsumableSlots) inv.spentConsumableSlots[ref.index] = false;
      return item;
    }
    const idx = this.bottles.indexOf(ref?.item);
    if (idx === -1) return null;
    this.bottles[idx] = item;
    // The armed Bottle follows its contents — a filled bottle stays in hand.
    if (this.game.player?.armedBottle === ref.item) this.game.player.armedBottle = item;
    ref.item = item;
    return item;
  }

  /**
   * Take the Bottle at `ref` out of the player's hands entirely (an NPC
   * takes it) and return it, or null when it's gone. An armed Bottle
   * disarms itself (ConsumableTriggerSystem.armed reads an empty source).
   */
  takeAt(ref) {
    const item = this.itemAt(ref);
    if (!item) return null;
    if (ref.source === 'slot') this.putAt(ref, null);
    else this.game.inventorySystem.removeUnequipped(item);
    return item;
  }

  /** A Ref to every Bottle carried — Bottles first, then equipped slot Bottles. */
  allRefs() {
    const inv = this.game.inventorySystem;
    const refs = this.bottles.map(item => ({ source: 'bottles', item }));
    this.game.player?.equippedConsumables?.forEach((item, index) => {
      if (item && inv.isBottle(item)) refs.push({ source: 'slot', index });
    });
    return refs;
  }

  /** The Ref for `item` if it is a carried Bottle (in Bottles or a slot), else null. */
  refOf(item) {
    if (!item) return null;
    if (this.bottles.includes(item)) return { source: 'bottles', item };
    const index = this.game.player?.equippedConsumables?.indexOf(item) ?? -1;
    return index === -1 ? null : { source: 'slot', index };
  }

  /**
   * A Ref to a carried `char` Bottle, or null. Bottles first — changing one
   * shouldn't strip the copy a player chose to equip.
   */
  findRef(char) {
    const item = this.bottles.find(b => b.char === char);
    if (item) return { source: 'bottles', item };
    const index = this.game.player?.equippedConsumables?.findIndex(s => s?.char === char) ?? -1;
    return index === -1 ? null : { source: 'slot', index };
  }

  /** A Ref to an Empty Bottle to fill, or null. */
  emptyBottleRef() {
    return this.findRef(EMPTY_BOTTLE_CHAR);
  }

  /**
   * One room exit for every Bottle of Hot Water carried: after 3 it reverts to
   * a regular Bottle of Water (caldera / Fireplace fill sets
   * hotWaterRoomsLeft — AlchemySystem.fillHotWaterBottle). Slots and Bottles
   * alike.
   */
  coolHotWater() {
    for (const ref of this.allRefs()) {
      const item = this.itemAt(ref);
      if (!item || item.hotWaterRoomsLeft === undefined) continue;
      item.hotWaterRoomsLeft -= 1;
      if (item.hotWaterRoomsLeft <= 0) this.replaceAt(ref, '🜉');
    }
  }

  /**
   * Drink/throw `item` straight from Bottles: start the same windup a slot
   * would, then spend it (one-shot) or put it on its own cooldown (reusable).
   * Checks the readiness gates a slot has — cooldown and an in-flight throw.
   * Returns whether it fired.
   */
  trigger(item, triggerData, player) {
    const inv = this.game.inventorySystem;
    if (!this.bottles.includes(item)) return false;
    if (item.bottleCooldown > 0) return false;
    if (inv.consumableWindups.some(w => w.consumable === item)) return false;

    inv.startConsumableWindup(null, item, triggerData, player);
    if (item.data.oneShot === true) this._spend(item);
    else item.bottleCooldown = item.data.cooldown || 10;
    return true;
  }

  // One-shot use from Bottles: a stack loses one unit; otherwise the Bottle
  // leaves the store and, for a leavesBottle potion, its Empty Bottle takes
  // its place.
  _spend(item) {
    if (item.data.stackable && (item.count || 1) > 1) {
      item.count -= 1;
      return;
    }
    const idx = this.bottles.indexOf(item);
    if (idx === -1) return;
    if (item.data.leavesBottle === true) this.bottles[idx] = new Item(EMPTY_BOTTLE_CHAR, 0, 0);
    else this.bottles.splice(idx, 1);
  }
}
