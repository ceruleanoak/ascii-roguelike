/**
 * EquipmentEffectsSystem.js
 *
 * Projects the player's currently-equipped armor and consumables onto their
 * live stat fields (defense, resists, immunities, movement/roll modifiers,
 * passive procs). Extracted from InventorySystem — which still owns the
 * equipment slots (equippedArmor / equippedConsumables) as the source data —
 * to keep that file under its architecture budget. This file owns only the
 * "equipment state → player stat fields" projection, nothing else.
 *
 * Sole entry point: InventorySystem.applyEquipmentEffectsToPlayer(player),
 * which delegates to apply() below. Callers should keep going through that
 * method rather than reaching in here directly, so InventorySystem stays the
 * one documented place that "recompute my stats" is triggered from.
 */
import { clearStatusEffect } from './StatusEffects.js';

export class EquipmentEffectsSystem {
  /**
   * Reset every armor/consumable-derived stat field on `player`, then
   * reapply from `inventorySystem`'s current equipment. Idempotent — safe to
   * call after any equip/unequip/dequip/blessing change; each call fully
   * recomputes from current equipment rather than accumulating deltas.
   */
  apply(player, inventorySystem) {
    // Reset all armor properties
    player.defense = 0;
    player.bulletResist = 0;
    player.meleeResist = 0;
    player.dodgeChance = 0;
    player.blockChance = 0;
    player.blockMelee = false;
    player.deflectCharge = false;
    player.parryMechanic = null;
    player.fireImmune = false;
    player.freezeImmune = false;
    player.freezeDamageCap = 0;
    player.poisonImmune = false;
    player.slimeImmune = false;
    player.reflectDamage = 0;
    player.smokeOnHit = false;
    player.splinterChance = 0;
    player.speedBoost = 0;
    player.speedPenalty = 0;
    player.slowEnemies = false;
    player.burnResist = 0;
    player.massBonus = 0;
    player.rollCooldownMult = 1.15;
    player.extraIframes = 0;
    player.gooConsume = false;
    player.bladeKillHeal = false;
    player.batTransform = false;
    player.whirlwindCape = false;
    player.deepWaterImmune = false;
    player.drownRateMult = 1;

    // Apply equipped armor properties
    if (inventorySystem.equippedArmor) {
      const a = inventorySystem.equippedArmor.data;
      player.defense = a.defense || 0;
      player.bulletResist = a.bulletResist || 0;
      player.meleeResist = a.meleeResist || 0;
      player.dodgeChance = a.dodgeChance || 0;
      player.blockChance = a.blockChance || 0;
      player.blockMelee = a.blockMelee || false;
      player.deflectCharge = a.deflectCharge || false;
      player.parryMechanic = a.parryMechanic || null;
      player.fireImmune = a.fireImmune || false;
      player.freezeImmune = a.freezeImmune || false;
      player.freezeDamageCap = a.freezeDamageCap || 0;
      player.poisonImmune = a.poisonImmune || false;
      player.slimeImmune = a.slimeImmune || false;
      player.reflectDamage = a.reflectDamage || 0;
      player.smokeOnHit = a.smokeOnHit || false;
      player.splinterChance = a.splinterChance || 0;
      player.speedBoost = a.speedBoost || 0;
      player.speedPenalty = a.speedPenalty || 0;
      player.slowEnemies = a.slowEnemies || false;
      player.burnResist = a.burnResist || 0;
      player.massBonus = a.massBonus || 0;
      player.rollCooldownMult = a.rollCooldownMult || 1.15;
      player.extraIframes = a.extraIframes || 0;
      player.gooConsume = a.gooConsume || false;
      player.bladeKillHeal = a.bladeKillHeal || false;
      player.batTransform = a.batTransform || false;
      player.whirlwindCape = a.whirlwindCape || false;
      player.deepWaterImmune = a.deepWaterImmune || false;
      player.drownRateMult = a.drownRateMult || 1;
    }

    // A Slime Suit sheds the goo already on the wearer the moment it goes on;
    // immunity alone only stops new goo from landing.
    if (player.slimeImmune) clearStatusEffect(player, 'goo');

    player.mass = 1 + player.massBonus; // base mass + massBonus, read by PhysicsSystem

    // Add temporary block boost from Metal Block consumable
    if (player.blockBoostTimer > 0) {
      player.defense += player.blockBoostAmount;
    }

    // Onyx offered to a fairy fountain. Folded in here rather than written once
    // at the pool, because this function zeroes defense on every equip — a bonus
    // set outside this function is erased the next time armor changes.
    player.defense += player.fountainArmorBonus;
    player.defense += player.cacheArmorBonus; // Gray Hero Cache Blessings, the same way

    // Apply passive consumable bonuses (Lucky Coin, Tooth Necklace, Gem Necklaces). luckBlessed (well ritual) is separate, untouched here.
    player.luckActive = false;
    player.critChance = 0;
    player.luckDodgeBonus = 0;
    player.fireBerryLit = false;
    player.bootsSprintMult = 1;
    player.wingsDodge = false;
    player.elementReduction = { burn: 0, freeze: 0, poison: 0, electric: 0 };
    player.poisonResist = 0;
    player.slimeResist = 0;
    player.waterImmune = false;
    player.electricImmune = false;
    let critBonus = 0;
    inventorySystem.equippedConsumables.forEach((slot, idx) => {
      const cd = slot?.data;
      if (!cd) return;
      if (cd.luckPassive) {
        player.luckActive = true;
        player.critChance = Math.max(player.critChance, cd.critChance || 0);
        player.luckDodgeBonus = Math.max(player.luckDodgeBonus, cd.dodgeBonus || 0);
      }
      // Tooth Necklace: a flat crit-chance bonus, added after the Lucky Coin's
      // max() so the two stack.
      if (cd.critBonus) critBonus += cd.critBonus;
      // Gem Necklaces: flat per-element damage cut; two of a kind stack.
      if (cd.elementReduction) {
        for (const [element, amount] of Object.entries(cd.elementReduction)) {
          player.elementReduction[element] += amount;
        }
      }
      // Emerald Necklace: shorter poison, gentler goo. Two don't stack past
      // the stronger one, so a pair can't zero either effect out.
      if (cd.poisonResist) player.poisonResist = Math.max(player.poisonResist, cd.poisonResist);
      if (cd.slimeResist) player.slimeResist = Math.max(player.slimeResist, cd.slimeResist);
      // Rubber Boots: water and electric immunity for as long as they're worn.
      if (cd.waterImmune) player.waterImmune = true;
      if (cd.electricImmune) player.electricImmune = true;
      // Boots: part of the unarmed sprint speed (and its footstep trail)
      // while armed — routed through Player.getSprintMultiplier().
      if (cd.passiveSprint) player.bootsSprintMult = Math.max(player.bootsSprintMult, cd.passiveSprint);
      // Wings: the room's one guaranteed dodge (PlayerDamageSystem spends it).
      if (cd.roomDodge) player.wingsDodge = true;
      // Fire Berry: passive torch-light while equipped and unspent. Consuming
      // it (SPACE) empties the slot, which naturally stops the light.
      if (cd.fireBerryLight && !inventorySystem.spentConsumableSlots[idx]) {
        player.fireBerryLit = true;
      }
    });
    player.critChance += critBonus;

    // Hearts (maxHpBonus). maxHp is a running total other sources add to
    // directly (fountain/fairy blessings), so it can't be zeroed and rebuilt
    // like the fields above — apply only the change since the last call,
    // tracked in player.passiveMaxHpBonus. A bonus raises max HP but never
    // current HP, or unequip/re-equip would refill 2–5 HP for free; losing
    // one clamps HP down to the new max.
    let maxHpBonus = 0;
    inventorySystem.equippedConsumables.forEach((slot, idx) => {
      if (slot?.data?.maxHpBonus && !inventorySystem.spentConsumableSlots[idx]) {
        maxHpBonus += slot.data.maxHpBonus;
      }
    });
    player.maxHp += maxHpBonus - player.passiveMaxHpBonus;
    player.passiveMaxHpBonus = maxHpBonus;

    // Zone Boss kills raise the max HP of the character who made them, and
    // only that one: the bonus lives in the active character's loadout
    // (bossMaxHp), applied by the same change-since-last-call shape as hearts,
    // so a character swap takes one bonus off and puts the other on.
    const bossMaxHp = inventorySystem.characterInventories[inventorySystem._activeCharacterType]?.bossMaxHp ?? 0;
    player.maxHp += bossMaxHp - player.bossMaxHpBonus;
    player.bossMaxHpBonus = bossMaxHp;

    // The Zenith Gathering raises the max HP of all five characters, each on
    // their own loadout (zenithMaxHp, ZenithSystem), applied the same way.
    const zenithMaxHp = inventorySystem.characterInventories[inventorySystem._activeCharacterType]?.zenithMaxHp ?? 0;
    player.maxHp += zenithMaxHp - player.zenithMaxHpBonus;
    player.zenithMaxHpBonus = zenithMaxHp;

    // Overheal is the HP still standing above max; a hit takes it first, and
    // what a hit took never comes back. A lost bonus can't turn into Overheal.
    player.overhealHp = Math.max(0, Math.min(player.overhealHp, player.hp - player.maxHp));
    if (player.hp > player.maxHp + player.overhealHp) player.hp = player.maxHp + player.overhealHp;

    // Store equipped consumables for condition checking during gameplay
    player.equippedConsumables = [...inventorySystem.equippedConsumables];
  }
}
