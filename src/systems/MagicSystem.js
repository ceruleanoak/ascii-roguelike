/**
 * MagicSystem — owns the gem-wand cast lifecycle and the player's mana meter.
 *
 * Responsibilities:
 * - Drive auto-cast when a charging gem wand reaches its required chargeTime
 * - Validate mana before allowing a cast to begin or complete
 * - Mutate player.magicMeter (current/max), convert ingredients into mana
 * - Activate / deactivate the magic-meter slot (cauldron in Phase 3, cheat menu now)
 * - Dispatch spell effects per gem (fire AOE, blizzard, chain stun, blind cone,
 *   grass circle, charm AOE)
 */

import { BackgroundObject } from '../entities/BackgroundObject.js';
import { Particle } from '../entities/Particle.js';
import { GRID } from '../game/GameConfig.js';
import { playHealTick } from './combatSounds.js';
import { tagInteriorPlane, planeOf } from './PlaneSystem.js';
import { MAX_PIPS } from './StatusEffects.js';
import { objectsMagicStrikes } from './magicPassage.js';
import { enemyDistance, enemyNearestPoint, enemyVisualAnchor } from './enemyHitTest.js';
import { weakenWeaponHit } from './weaponWeakness.js';

// Mana yield per ingredient char. Phase 1 only Goo is exposed in the UI;
// remaining entries are reserved for the Phase 2 conversion menu expansion.
export const INGREDIENT_MANA_VALUES = {
  g: 1,   // Goo
  s: 2,   // Scale
  F: 3,   // Fire Essence
  d: 1,   // Dust / Ash
  e: 2,   // Eye
  h: 1,   // Herb
  r: 1,   // Root
  v: 2,   // Venom
  // Gems
  '◇': 4, // Topaz
  '⬥': 4, // Garnet
  '⬦': 5, // Emerald
  '◈': 5, // Ruby
  '⬨': 5, // Sapphire
  '⬧': 6, // Onyx
  '⧫': 8  // Diamond
};

// Capacity contributed by each converted mana slot. The pool is cumulative —
// two slots hold twice the mana of one — rather than a fixed total split
// across however many slots are active.
const PER_SLOT_MANA_MAX = 10;
const MANA_EMPTY_VOLUME = 0.45;
const CHARGED_IMPACT_VOLUME = 0.8;

// The ground each gem wand spell covers, centered on the caster at release.
// Read by the casts below and by the charge preview (WeaponPreviewDraw
// drawGemWandCharge), which dots this same ground while the wand charges.
//   circle — every point within `radius` px
//   cone   — within `radius` px and `halfAngle` of the caster's facing
//   cells  — grid cells within `radius` cells of the caster's cell, less
//            the caster's own (the Emerald Staff's grass disc)
// chain_stun has no entry: it seeks the nearest enemy, wherever it stands.
export const SPELL_AREAS = {
  fire_aoe:     { kind: 'circle', radius: 60 },
  blizzard:     { kind: 'circle', radius: 90 },
  charm_aoe:    { kind: 'circle', radius: 80 },
  grass_circle: { kind: 'cells', radius: 3 },
  blind_cone:   { kind: 'cone', radius: 120, halfAngle: Math.PI / 4 }, // 90° total
  force_blast:  { kind: 'cone', radius: 90, halfAngle: Math.PI / 3 },  // 120° total
};

// Meter mana spent per Mana (𝑚) picked from the crafting menu.
const CRAFT_MANA_COST = 3;

// Meter mana a collected Mana (𝑚) adds (collectMana).
const PICKUP_MANA_VALUE = 2;

// MANAFLOW's pace: one mana this many seconds (a full 10-mana slot in 30s).
const MANA_FLOW_SECONDS_PER_MANA = 3;

// Spend `cost` from the player's mana meter; false (nothing spent) when the
// meter is inactive or short.
export function spendMeterMana(player, cost) {
  const meter = player?.magicMeter;
  if (!meter?.active || meter.current < cost) return false;
  meter.current -= cost;
  return true;
}

// What a mana-fed bolt becomes when the meter can't pay: a tiny, harmless
// spark that dies barely past the muzzle. Used by every swingBolt throw
// (WeaponEffectsSystem: Storm Staff, Magic Sword).
const MANALESS_SPARK_RANGE = GRID.CELL_SIZE * 1.5;
export function fizzleToSpark(bolt) {
  bolt.char = '˙';
  bolt.color = '#8a7a44';
  bolt.drawScale = 0.5;
  bolt.damage = 0;
  bolt.chain = false;
  bolt.remainingDistance = MANALESS_SPARK_RANGE;
}

export class MagicSystem {
  constructor(game) {
    this.game = game;
  }

  // ─── Meter activation ────────────────────────────────────────────────────

  // Recompute meter.max from the current slot count and clamp current to it.
  // Call after any mutation of meter.slots — this is the single source of
  // truth for pool capacity (never set meter.max directly elsewhere).
  recalcMax(meter) {
    if (!meter) return;
    meter.max = PER_SLOT_MANA_MAX * Math.max(1, meter.slots?.length || 0);
    meter.current = Math.min(meter.current || 0, meter.max);
  }

  // Add a single consumable slot to the magic meter. Called by the well
  // ritual, cauldron hex, or cheat menu — the per-slot upgrade path.
  // If slotIndex is omitted, picks the first non-destroyed slot that isn't
  // already a mana slot. Returns true if a new slot was activated.
  activateMagicMeter(player, slotIndex = null) {
    if (!player) return false;
    const meter = player.magicMeter;
    if (!meter.slots) meter.slots = [];

    let target = slotIndex;
    if (target == null) {
      // Lowest consumable-slot index not already claimed as mana. This index
      // is unrelated to the weapon quick-slot array — consumable slots have
      // no "destroyed" concept of their own.
      target = 0;
      while (meter.slots.includes(target)) target++;
    }
    if (target == null || target < 0) return false;
    if (meter.slots.includes(target)) return false;

    const wasActive = this.effectiveManaSlotCount(player) > 0;
    meter.slots.push(target);
    meter.slots.sort((a, b) => a - b);
    meter.active = this.effectiveManaSlotCount(player) > 0;
    if (!wasActive && meter.active) meter.current = 0;
    this.recalcMax(meter);
    this.evictReservedConsumables(player);
    return true;
  }

  // Auto-unequip any consumable currently sitting in a slot the magic meter
  // has just claimed as a mana slot. Reserved mana slots are display-only
  // (see SlotReplacementSystem._reservedManaSlots / MenuSystem's
  // getNearestInteractiveSlot filter / InventorySystem.firstFreeConsumableSlot)
  // — every one of those already refuses to EQUIP into a reserved index, but
  // none of them can stop a slot that already held a real consumable from
  // becoming reserved out from under it. A character swap restores both the
  // incoming character's parked consumables and its own mana slots (see
  // CharacterSystem.applyCharacterType), and the two can disagree — the main
  // way this happens; activateMagicMeter
  // (well ritual / cauldron / Yellow Mage's free slot) is the other. Both
  // call this after finalizing meter.slots/meter.active — do not call it
  // speculatively, since it reads meter.active to decide what's reserved.
  evictReservedConsumables(player) {
    const meter = player?.magicMeter;
    if (!meter?.active || !meter.slots?.length) return;
    const inv = this.game.inventorySystem;
    if (!inv) return;
    for (const idx of meter.slots) {
      const equipped = inv.equippedConsumables[idx];
      if (!equipped) continue;
      inv.stashUnequipped(equipped);
      inv.equippedConsumables[idx] = null;
      if (player.equippedConsumables) player.equippedConsumables[idx] = null;
      if (inv.spentConsumableSlots) inv.spentConsumableSlots[idx] = false;
      if (inv.consumableCooldowns) inv.consumableCooldowns[idx] = 0;
    }
  }

  // Per-slot fill for rendering: slots fill front-to-back (lowest equipment
  // index first) and drain back-to-front, purely as a function of where each
  // slot sits in the sorted meter.slots array and the single current/max
  // scalar pool — no separate per-slot state to keep in sync.
  getSlotFill(player, slotIndex) {
    const meter = player?.magicMeter;
    if (!meter?.active || !meter.slots) return null;
    const position = meter.slots.indexOf(slotIndex);
    if (position === -1) return null;
    const perSlotMax = meter.max / meter.slots.length;
    const filledBefore = perSlotMax * position;
    const current = Math.max(0, Math.min(perSlotMax, meter.current - filledBefore));
    return { current, max: perSlotMax };
  }

  // Yellow Mage's one free mana slot — granted once, the moment they become
  // Yellow. Any further mana slots are earned the same way as every other
  // character (well ritual / infused coin) via activateMagicMeter above.
  grantYellowFreeManaSlot(player) {
    if (!player?.magicMeter) return false;
    if (player.magicMeter.freeSlotGranted) return false;
    const granted = this.activateMagicMeter(player);
    if (granted) player.magicMeter.freeSlotGranted = true;
    return granted;
  }

  // Boss-specific mana slot: temporarily grants a slot from a mana gem hit.
  // Reverts after 3s or when depleted, re-equipping the last consumable.
  grantBossManaSlot(player) {
    if (!player?.magicMeter) return false;
    if (player.magicMeter.bossSlotActive) return false;
    // Find a free consumable slot to convert
    const inv = player.inventory || [];
    let targetIdx = -1;
    for (let i = 0; i < inv.length; i++) {
      if (inv[i] && inv[i].type === 'CONSUMABLE' && !player.magicMeter.slots.includes(i)) {
        targetIdx = i;
        break;
      }
    }
    if (targetIdx < 0) return false;
    player.magicMeter.bossSlotActive = true;
    player.magicMeter.bossSlotIndex = targetIdx;
    player.magicMeter.bossSlotOriginal = inv[targetIdx];
    player.magicMeter.bossSlotTimer = 3.0;
    this.activateMagicMeter(player);
    return true;
  }

  revertBossManaSlot(player) {
    if (!player?.magicMeter?.bossSlotActive) return;
    const meter = player.magicMeter;
    const idx = meter.bossSlotIndex;
    // Remove the slot from meter
    const slotPos = meter.slots.indexOf(idx);
    if (slotPos >= 0) meter.slots.splice(slotPos, 1);
    // Restore original consumable
    if (meter.bossSlotOriginal && player.inventory) {
      player.inventory[idx] = meter.bossSlotOriginal;
    }
    meter.bossSlotActive = false;
    meter.bossSlotIndex = -1;
    meter.bossSlotOriginal = null;
    meter.bossSlotTimer = 0;
    this.recalcMax(meter);
  }

  // Character-specific modifier applied on top of earned mana-slot conversions.
  // Yellow's +1 is granted directly as a real converted slot (see
  // grantYellowFreeManaSlot) so it isn't double-counted here — only Red
  // Warrior's -1 penalty applies, delaying when the mana meter goes active.
  characterManaModifier(characterType) {
    return characterType === 'red' ? -1 : 0;
  }

  // `characterType` defaults to the player's own; CharacterSystem passes the
  // incoming type during a swap, before the body has been re-typed.
  effectiveManaSlotCount(player, characterType = player?.characterType) {
    const raw = player?.magicMeter?.slots?.length || 0;
    return Math.max(0, raw + this.characterManaModifier(characterType));
  }

  // ─── Mana mutation ───────────────────────────────────────────────────────

  hasMana(player, cost) {
    return !!player?.magicMeter?.active && player.magicMeter.current >= cost;
  }

  spendMana(player, cost) {
    return spendMeterMana(player, cost);
  }

  // Mana Potion: the first one a character drinks adds a mana slot for good —
  // the potion's own consumable slot becomes mana, the same conversion as a
  // well ritual (activateMagicMeter). Every potion after that only fills the
  // meter. One per character: `potionSlotGranted` rides in magicMeter, which
  // CharacterSystem saves and restores per character. A Red Warrior's -1 still
  // applies, so their potion slot counts toward the meter without lighting it.
  drinkManaPotion(player, slotIndex = null) {
    const meter = player?.magicMeter;
    if (!meter) return false;
    if (!meter.slots) meter.slots = [];
    if (!meter.potionSlotGranted) {
      const before = new Set(meter.slots);
      const target = meter.slots.includes(slotIndex) ? null : slotIndex;
      if (this.activateMagicMeter(player, target)) {
        meter.potionSlotGranted = true;
        // The drained potion marked its slot spent; the slot is mana now.
        const added = meter.slots.find(i => !before.has(i));
        const inv = this.game.inventorySystem;
        if (inv?.spentConsumableSlots && added != null) inv.spentConsumableSlots[added] = false;
      }
    }
    if (meter.active) meter.current = meter.max;
    return true;
  }

  // ─── Mana as a crafting ingredient ──────────────────────────────────────
  // While the meter is active, every CRAFT_MANA_COST of meter mana can be
  // picked as one Mana (𝑚) in the crafting menu, on top of any Mana sitting
  // in the ingredient pile (the pile is spent first — see MenuSystem).
  craftableManaCount(player) {
    const meter = player?.magicMeter;
    return meter?.active ? Math.floor(meter.current / CRAFT_MANA_COST) : 0;
  }

  spendCraftMana(player) {
    return this.spendMana(player, CRAFT_MANA_COST);
  }

  // A Mana taken back out of a crafting slot returns to the meter at its full
  // cost when the meter is active and has the room; otherwise it goes to the
  // pile (returns false so the caller does that).
  refundCraftMana(player) {
    const meter = player?.magicMeter;
    if (!meter?.active || meter.max - meter.current < CRAFT_MANA_COST) return false;
    this.addMana(player, CRAFT_MANA_COST);
    return true;
  }

  // A collected Mana (𝑚) — ground pickup or crafted output — fills the meter
  // when the meter is active and not full (true). Otherwise it is the
  // caller's to put in the pile (false), so a full meter never throws Mana
  // away: golems and the other Mana recipes still need it.
  collectMana(player) {
    const meter = player?.magicMeter;
    if (!meter?.active || meter.current >= meter.max) return false;
    this.addMana(player, PICKUP_MANA_VALUE);
    return true;
  }

  addMana(player, amount) {
    if (!player?.magicMeter?.active) return 0;
    const before = player.magicMeter.current;
    player.magicMeter.current = Math.min(player.magicMeter.max, before + amount);
    return player.magicMeter.current - before;
  }

  // Convert one unit of an ingredient from inventory into mana. Returns the
  // mana amount actually added (0 on failure).
  convertIngredientToMana(player, ingredientChar) {
    if (!player?.magicMeter?.active) return 0;
    const yieldAmount = INGREDIENT_MANA_VALUES[ingredientChar];
    if (!yieldAmount) return 0;
    if (!this.game.hasIngredient(ingredientChar)) return 0;
    if (player.magicMeter.current >= player.magicMeter.max) return 0;

    this.game.removeIngredient(ingredientChar);
    return this.addMana(player, yieldAmount);
  }

  // ─── Cast lifecycle ──────────────────────────────────────────────────────

  // Called from main.js handleSpacePress when held item is a gem wand.
  // Returns true if a charge was initiated.
  tryStartCharge(player) {
    const wand = player?.heldItem;
    if (!wand?.data?.gemWand) return false;
    if (wand.isCharging) return false;
    if (!this.hasMana(player, wand.data.manaCost)) {
      this._refuseCast();
      return false;
    }
    // Item.use() handles the isCharging state — caller invokes it.
    return true;
  }

  // A gem wand asked for without the mana to pay for it.
  _refuseCast() {
    this.game.audioSystem?.playSFX?.('mana_empty', MANA_EMPTY_VOLUME);
    this.game.menuSystem?.showPickupMessage?.('NOT ENOUGH MANA');
  }

  // Called when player releases the attack key. Cancels in-progress charges
  // that haven't completed yet. No mana cost.
  handleSpaceRelease(player) {
    const wand = player?.heldItem;
    if (!wand?.data?.gemWand) return;
    if (!wand.isCharging) return;
    // If the cast was about to fire this frame, MagicSystem.update handled it.
    if (wand.chargeTime >= wand.data.chargeTime) return;
    wand.cancelGemWandCharge();
    this.game.audioSystem?.stopSFXByName('wand_charge');
  }

  // Per-frame: complete any gem-wand cast whose charge has finished.
  update(dt) {
    this._updateGemWandAutoCast();
    this._updateChargeHammer();
    this._updateBossManaSlot(dt);
    this._updateStaffGrassEffects(dt);
    this._updateManaFlow(dt);
  }

  // MANAFLOW (Wish Spell): the meter fills itself by one mana every
  // MANA_FLOW_SECONDS_PER_MANA, in every state, for the rest of the run.
  _updateManaFlow(dt) {
    if (!this.game.manaFlow) return;
    const meter = this.game.player?.magicMeter;
    if (!meter?.active || meter.current >= meter.max) return;
    meter.current = Math.min(meter.max, meter.current + dt / MANA_FLOW_SECONDS_PER_MANA);
  }

  _updateBossManaSlot(dt) {
    const meter = this.game.player?.magicMeter;
    if (!meter?.bossSlotActive) return;
    meter.bossSlotTimer -= dt;
    if (meter.bossSlotTimer <= 0) {
      this.revertBossManaSlot(this.game.player);
    }
  }

  // Emerald Staff grass: standing inside a patch the player grew slowly heals
  // them and doubles their loot luck (LootSystem.spawnLoot reads inStaffGrass
  // directly) for as long as they stay on it. Recomputed fresh every frame —
  // grass patches are decorative BackgroundObjects with no despawn hook of
  // their own, so this is what notices the player has stepped off (or the
  // room/floor has changed under them).
  _updateStaffGrassEffects(dt) {
    const game = this.game;
    const player = game.player;
    if (!player) return;

    const objs = this._activeBackgroundObjects();
    const C = GRID.CELL_SIZE;
    const col = Math.floor((player.position.x + C / 2) / C);
    const row = Math.floor((player.position.y + C / 2) / C);
    const standing = !!objs && objs.some(o =>
      o.staffGrass &&
      Math.floor(o.position.x / C) === col &&
      Math.floor(o.position.y / C) === row
    );
    player.inStaffGrass = standing;

    if (!standing) return;

    // Persistent tick timer (mirrors PhysicsSystem's hot-spring
    // hotWaterHealTimer) — NOT player.applyRegen(), which resets its own
    // interval timer on every call and would never let a tick land if driven
    // from a per-frame "still standing here" check like this one.
    player.staffGrassHealTimer -= dt;
    if (player.staffGrassHealTimer <= 0) {
      if (player.hp < player.maxHp) {
        player.heal(1);
        game.combatSystem.showHeal(1, player.position.x, player.position.y, player);
        playHealTick(game.audioSystem);
      }
      player.staffGrassHealTimer = 3.0;
    }
  }

  _updateGemWandAutoCast() {
    const player = this.game.player;
    const wand = player?.heldItem;
    if (!wand?.data?.gemWand) return;
    if (!wand.isCharging) return;
    if (wand.chargeTime < wand.data.chargeTime) return;

    // Final mana check (could have been spent elsewhere mid-charge)
    if (!this.hasMana(player, wand.data.manaCost)) {
      wand.cancelGemWandCharge();
      this.game.audioSystem?.stopSFXByName('wand_charge');
      this._refuseCast();
      return;
    }

    const attack = wand.releaseGemWand();
    if (!attack) return;

    this.spendMana(player, wand.data.manaCost);
    this.game.audioSystem?.stopSFXByName('wand_charge');
    this.game.audioSystem?.playSFX('spell_cast', 0.7);
    this.runSpellEffect(attack);
  }

  // Crystal Maul charge-hammer auto-fire — same hold-to-threshold lifecycle as
  // gem wands, but releases a melee attack set (no mana cost).
  _updateChargeHammer() {
    const game = this.game;
    const weapon = game.player?.heldItem;
    if (!weapon?.data?.chargeHammer || !weapon.isCharging || weapon.chargeAttackUsed) return;
    if (weapon.chargeTime < weapon.data.chargeTime) return;

    const attacks = weapon.fireChargeHammerAttack();
    if (!attacks) return;

    game.combatSystem.createAttack(game.applyGreenDamageModifier(attacks), game._activeEnemies());
    game._emitSoundEvent();
    // Only the charged blow: a hammer's ordinary swing comes too often for this
    // much weight.
    game.audioSystem?.playSFX?.('hammer_impact', CHARGED_IMPACT_VOLUME);
    game.weaponEffectsSystem.startShockwave(attacks);
  }

  // Dispatches the cast to its concrete effect. attack.position is the player
  // center at release time; attack.facing is the player's facing vector.
  runSpellEffect(attack) {
    switch (attack.spellEffect) {
      case 'fire_aoe':     return this._castFireAOE(attack);
      case 'blizzard':     return this._castBlizzard(attack);
      case 'chain_stun':   return this._castChainStun(attack);
      case 'blind_cone':   return this._castBlindCone(attack);
      case 'grass_circle': return this._castGrassCircle(attack);
      case 'charm_aoe':    return this._castCharmAOE(attack);
      case 'force_blast':  return this._castForceBlast(attack);
    }
  }

  // ─── Visual helpers ─────────────────────────────────────────────────────

  // Outward AOE burst — particles emanate radially from the cast point.
  // Used by ring-shaped spells (fire, frost, charm).
  _spawnRingBurst(x, y, radius, count, chars, colors, lifetime = 0.7) {
    const particles = this.game.particles;
    if (!particles) return;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = (radius / lifetime) * (0.7 + Math.random() * 0.6);
      const char = chars[Math.floor(Math.random() * chars.length)];
      const color = colors[Math.floor(Math.random() * colors.length)];
      const p = new Particle(x, y, char, color,
        { vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed },
        lifetime * (0.7 + Math.random() * 0.5)
      );
      p.boundToGrid = false;
      p.decelerationRate = 0.94;
      particles.push(tagInteriorPlane(this.game, p));
    }
  }

  // Forward cone burst — particles fly from the cast point along facing.
  _spawnConeBurst(x, y, facing, reach, count, chars, colors, lifetime = 0.6) {
    const particles = this.game.particles;
    if (!particles) return;
    const baseAngle = Math.atan2(facing.y || -1, facing.x || 0);
    const halfAngle = Math.PI / 4;
    for (let i = 0; i < count; i++) {
      const angle = baseAngle + (Math.random() - 0.5) * halfAngle * 2;
      const speed = (reach / lifetime) * (0.6 + Math.random() * 0.6);
      const char = chars[Math.floor(Math.random() * chars.length)];
      const color = colors[Math.floor(Math.random() * colors.length)];
      const p = new Particle(x, y, char, color,
        { vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed },
        lifetime * (0.7 + Math.random() * 0.5)
      );
      p.boundToGrid = false;
      p.decelerationRate = 0.92;
      particles.push(tagInteriorPlane(this.game, p));
    }
  }

  // ─── Bare-staff missile ─────────────────────────────────────────────────

  // Plain Staff / Thick Staff (weaponSubtype 'staff', MELEE, not a gem wand,
  // not the Fishing Pole which shares the subtype, not the Storm Staff whose
  // swing throws its own bolt). Excludes gem staffs (WAND) — those already
  // spend mana on their own charge/cast.
  isBareStaff(weapon) {
    return !!weapon
      && weapon.data?.weaponType === 'MELEE'
      && weapon.data?.weaponSubtype === 'staff'
      && !weapon.data?.isFishingRod
      && !weapon.data?.swingBolt;
  }

  // Called every time a bare staff's swing completes. When the mana meter is
  // active and holds ≥1 point, spends 1 and fires a 1-damage bolt along the
  // player's facing — the un-gemmed staff's only taste of magic. No-ops (and
  // spends nothing) for every other weapon or an empty/inactive meter.
  fireStaffMissile(player) {
    const weapon = player?.heldItem;
    if (!this.isBareStaff(weapon)) return false;
    if (!this.spendMana(player, 1)) return false;

    const angle = Math.atan2(player.facing.y, player.facing.x);
    const spawnOffset = 6;
    this.game.combatSystem.createAttack({
      type: 'bullet',
      magic: true,
      char: '∘',
      drawAngle: angle,
      weaponChar: weapon.char,
      position: {
        x: player.position.x + player.width / 2 + Math.cos(angle) * spawnOffset,
        y: player.position.y + player.height / 2 + Math.sin(angle) * spawnOffset
      },
      velocity: { vx: Math.cos(angle) * 260, vy: Math.sin(angle) * 260 },
      damage: 1,
      color: '#cc66ff',
      bulletRange: 240,
      owner: player,
      shooterPlane: player.plane
    }, this._activeEnemies());
    return true;
  }

  // ─── Spell effects ──────────────────────────────────────────────────────

  // Layer routing delegates to the canonical game accessors (single source of truth).
  // These previously checked only inHut (missing inDungeon) and read the surface mirror,
  // so magic leaked to the surface when cast in a dungeon. Maze is suppressed by design.
  _activeEnemies() {
    return this.game._activeEnemies();
  }

  _activeBackgroundObjects() {
    return this.game._activeBackgroundObjects();
  }

  // Ruby Staff — fire blast at player location. Burn applied across radius.
  // Scenery in it is left alone, as by every Magic Attack (magicPassage.js).
  _castFireAOE(attack) {
    const enemies = this._activeEnemies();
    const objs = objectsMagicStrikes(this._activeBackgroundObjects());
    const { radius } = SPELL_AREAS.fire_aoe;
    const damage = weakenWeaponHit(this.game.player, 6);
    const burnDuration = 3.0;

    // The blast lands on the caster's Plane only (a cast from a U-room
    // tunnel must not reach the surface field above it, or vice versa).
    const plane = planeOf(attack.owner);
    this.game.combatSystem.createExplosion(
      attack.position.x, attack.position.y, radius, damage, enemies, objs, 0.4, plane
    );
    this.game.combatSystem.applyAOEStatus(
      attack.position, radius, 'burn', burnDuration, enemies, plane
    );
    this._spawnRingBurst(
      attack.position.x, attack.position.y, radius, 28,
      ['*', '!', '+', '\'', '·'],
      ['#ff2200', '#ff6600', '#ffaa00', '#ffdd44'],
      0.7
    );
  }

  // Sapphire Staff — blizzard, one freeze pip on every enemy in a wide ring
  // around the player (a discrete hit: repeat casts escalate toward Frozen).
  _castBlizzard(attack) {
    const enemies = this._activeEnemies();
    const { radius } = SPELL_AREAS.blizzard;
    const freezeDuration = 5.0;
    this.game.combatSystem.applyAOEStatus(
      attack.position, radius, 'freeze', freezeDuration, enemies, planeOf(attack.owner)
    );
    this._spawnRingBurst(
      attack.position.x, attack.position.y, radius, 32,
      ['*', '+', '·', '✻', '.'],
      ['#aaddff', '#88ccff', '#cceeff', '#ffffff'],
      0.9
    );
  }

  // Topaz Staff — chain lightning that originates on the nearest enemy and
  // hops outward, stunning each link.
  _castChainStun(attack) {
    const enemies = this._activeEnemies();
    if (enemies.length === 0) {
      this._spawnRingBurst(
        attack.position.x, attack.position.y, 50, 16,
        ['|', '-', '+', '·'],
        ['#ffff00', '#ffffaa', '#88ddff'],
        0.4
      );
      return;
    }

    let nearest = null;
    let nearestDist = Infinity;
    for (const enemy of enemies) {
      const dist = enemyDistance(enemy, attack.position.x, attack.position.y);
      if (dist < nearestDist) { nearest = enemy; nearestDist = dist; }
    }
    if (!nearest) return;

    const damage = weakenWeaponHit(this.game.player, 3);
    nearest.takeDamage(damage);
    // 'zap', not 'stun' — chain lightning is electric; zap carries the shake
    // visual and electric-affinity auto-immunity (EFFECT_AFFINITY). The seed
    // takes the full bolt (pip 3); each hop after it carries one pip less
    // (LightningStrikeSystem.createChainLightning).
    nearest.applyStatusEffect('zap', 2.0, MAX_PIPS);
    const at = enemyVisualAnchor(nearest);
    this.game.combatSystem.createDamageNumber?.(damage, at.x, at.y, '#88ddff');

    // Visual arc from caster to the seed enemy
    const end = enemyVisualAnchor(nearest, (nearest.width || GRID.CELL_SIZE) / 2);
    this.game.combatSystem.chainArcs?.push({
      x1: attack.position.x,
      y1: attack.position.y,
      x2: end.x,
      y2: end.y,
      color: '#ffff66',
      timer: 0.18,
      duration: 0.18
    });

    const source = { damage, chainCount: 4 };
    this.game.lightningStrikeSystem.createChainLightning(source, nearest, enemies);
  }

  // Onyx Staff — blinds enemies in a forward cone (90° spread, ~120px reach).
  _castBlindCone(attack) {
    const enemies = this._activeEnemies();
    const { radius: reach, halfAngle } = SPELL_AREAS.blind_cone;
    const fx = attack.facing.x || 0;
    const fy = attack.facing.y || -1;
    const facingAngle = Math.atan2(fy, fx);
    const blindDuration = 3.0;

    for (const enemy of enemies) {
      // Aimed at the point of the enemy nearest the caster (its shape, for a
      // shaped enemy), so the cone covers what's drawn.
      const at = enemyNearestPoint(enemy, attack.position.x, attack.position.y, 'corner', reach);
      const dist = at.dist;
      if (dist > reach || dist < 0.001) continue;
      const angle = Math.atan2(at.y - attack.position.y, at.x - attack.position.x);
      let delta = Math.abs(angle - facingAngle);
      if (delta > Math.PI) delta = 2 * Math.PI - delta;
      if (delta <= halfAngle) {
        enemy.applyStatusEffect('blind', blindDuration);
      }
    }

    this._spawnConeBurst(
      attack.position.x, attack.position.y,
      { x: Math.cos(facingAngle), y: Math.sin(facingAngle) },
      reach, 24,
      ['·', '°', '*', '.', '◌'],
      ['#222244', '#444466', '#665577', '#9988aa'],
      0.7
    );
  }

  // Emerald Staff — sprouts a filled disc of tall grass around the player.
  // Grass spawns on every walkable, unoccupied cell within radius (excluding
  // the player's own cell so the player isn't trapped in their own grass).
  _castGrassCircle(attack) {
    const game = this.game;
    const objs = this._activeBackgroundObjects();
    const collision = game.player?.collisionMap || game.currentRoom?.collisionMap;
    if (!objs || !collision) return;

    const C = GRID.CELL_SIZE;
    const centerCol = Math.floor(attack.position.x / C);
    const centerRow = Math.floor(attack.position.y / C);
    const { radius } = SPELL_AREAS.grass_circle;

    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx === 0 && dy === 0) continue; // leave the player's tile clear
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > radius + 0.5) continue;

        const col = centerCol + dx;
        const row = centerRow + dy;
        if (row < 1 || row >= GRID.ROWS - 1 || col < 1 || col >= GRID.COLS - 1) continue;
        if (collision[row]?.[col]) continue;

        const x = col * C;
        const y = row * C;
        const occupied = objs.some(o =>
          Math.abs(o.position.x - x) < 1 && Math.abs(o.position.y - y) < 1
        );
        if (occupied) continue;

        // Paired stalks (mirrors RoomGenerator.generateGrassSwaths) — a single
        // blade looks too thin; the second blade at +6px gives the dense visual.
        // staffGrass tags both blades so _updateStaffGrassEffects (below) can
        // tell this patch apart from ordinary decorative grass.
        const blade1 = new BackgroundObject('|', x, y);
        const blade2 = new BackgroundObject('|', x + 6, y);
        blade1.staffGrass = true;
        blade2.staffGrass = true;
        objs.push(blade1, blade2);
      }
    }
    game.renderer?.markBackgroundDirty?.();

    this._spawnRingBurst(
      attack.position.x, attack.position.y, radius * C, 24,
      [',', '.', '\'', '`', '*'],
      ['#88dd44', '#55aa33', '#aaff66', '#225511'],
      0.6
    );
  }

  // Garnet Staff — charms all enemies in radius (they fight one another).
  _castCharmAOE(attack) {
    const enemies = this._activeEnemies();
    const { radius } = SPELL_AREAS.charm_aoe;
    const charmDuration = 30.0; // dbl-sec (enemy status clock) = 15s real
    this.game.combatSystem.applyAOEStatus(
      attack.position, radius, 'charm', charmDuration, enemies, planeOf(attack.owner)
    );
    this._spawnRingBurst(
      attack.position.x, attack.position.y, radius, 24,
      ['♥', '♡', '*', '+', '·'],
      ['#ff66cc', '#ff99dd', '#ffccee', '#cc3399'],
      0.8
    );
  }

  // Force Wand — roots enemies in a forward arc, interrupting attacks, then
  // hurls them in the player's facing direction. Enemies pin to walls on impact.
  _castForceBlast(attack) {
    const enemies = this._activeEnemies();
    const { radius, halfAngle } = SPELL_AREAS.force_blast;
    const rootDuration = 0.9;
    const blastForce = 900;

    const fx = attack.facing?.x ?? 0;
    const fy = attack.facing?.y ?? -1;
    const flen = Math.sqrt(fx * fx + fy * fy) || 1;
    const ndx = fx / flen;
    const ndy = fy / flen;
    const facingAngle = Math.atan2(ndy, ndx);

    for (const enemy of enemies) {
      if (enemy.destroyed) continue;
      const at = enemyNearestPoint(enemy, attack.position.x, attack.position.y, 'corner', radius);
      const ex = at.x - attack.position.x;
      const ey = at.y - attack.position.y;
      const dist = at.dist;
      if (dist > radius) continue;

      // Cone check: enemy must be within the forward arc
      const enemyAngle = Math.atan2(ey, ex);
      let delta = Math.abs(enemyAngle - facingAngle);
      if (delta > Math.PI) delta = 2 * Math.PI - delta;
      if (delta > halfAngle) continue;

      enemy.applyStatusEffect('stun', rootDuration);
      enemy.forceRootTimer = rootDuration;
      enemy.forceBlastDir = { dx: ndx, dy: ndy };
      enemy.forceBlastForce = blastForce;
    }

    // AOE zone flash — cone sector rendered by ExploreRenderer
    this.game.combatSystem.aoeEffects.push({
      type: 'cone',
      x: attack.position.x + GRID.CELL_SIZE / 2,
      y: attack.position.y + GRID.CELL_SIZE / 2,
      angle: facingAngle,
      halfAngle,
      radius,
      timer: 0.4,
      maxTimer: 0.4,
      color: '#88ccff'
    });

    this._spawnConeBurst(
      attack.position.x, attack.position.y,
      { x: ndx, y: ndy },
      radius, 28,
      ['·', '°', '+', '~', '-'],
      ['#aaddff', '#88ccff', '#cceeff', '#ffffff'],
      0.5
    );
  }
}
