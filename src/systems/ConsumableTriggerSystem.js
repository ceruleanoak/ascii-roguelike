import { getPotionEffectParams } from '../data/alchemy.js';
import { GAME_STATES, GRID } from '../game/GameConfig.js';
import { clearStatusEffect } from './StatusEffects.js';
import { FAIRY_HEAL } from '../entities/Fairy.js';
import { entityCenter } from '../game/Telegraph.js';
import { enemyDistance, enemyInRadius, enemyNearestPoint } from './enemyHitTest.js';
import { Item } from '../entities/Item.js';
import { EMPTY_BOTTLE_CHAR } from './BottlesSystem.js';
import { isBirdLure } from './feed.js';

// Every consumable use is a throw: the item arcs up and lands before its
// effect resolves (checkTriggerCondition only gates whether it CAN fire;
// applyEffect() does the actual mutation once the throw animation lands).
// A uniform windup duration doubles as the flight time for self-targeted
// items (heal, buffs, etc) — the offensive items below keep their own
// tuned windup/flight times.
const THROW_DURATION = 0.45;

// How loud a use sounds, where it isn't the usual 0.7 (_playUse).
const USE_VOLUME = { bandage: 0.4 };

// How far a manual Jolt Jar or Poison Jar flies along the player's facing
// when there is no enemy to aim at (px).
const JAR_FACING_THROW_DISTANCE = 100;

// How far a thrown liquid Bottle (a Liquid Splash) flies along the player's
// facing (px) — far enough that the plus it lands as clears the player's cell.
const LIQUID_SPLASH_THROW_DISTANCE = GRID.CELL_SIZE * 4;

// The point `distance` px along the player's facing, from their true center
// (a Liquid Splash lands on cells, so the legacy +20 offset would skew it).
// A heal with an `overheal` cap (the Sandwich): whatever would spill over max
// HP is kept as Overheal, up to `cap` above max (player.overhealHp). Overheal
// already standing still counts toward the cap.
function overheal(player, amount, cap) {
  player.hp = Math.min(player.hp + Math.round(amount), player.maxHp + Math.max(cap, player.overhealHp));
  player.overhealHp = Math.max(player.overhealHp, player.hp - player.maxHp);
}

function facingThrowTarget(player, distance) {
  const c = entityCenter(player);
  let fx = player.facing?.x ?? 0;
  let fy = player.facing?.y ?? 1;
  if (fx === 0 && fy === 0) fy = 1;
  const len = Math.sqrt(fx * fx + fy * fy);
  return {
    targetX: c.x + (fx / len) * distance,
    targetY: c.y + (fy / len) * distance,
  };
}

// Where a thrown jar (Jolt Jar, Poison Jar) lands: the nearest point of the
// nearest live enemy (enemyHitTest — an ordinary enemy's historic +20, a
// Great Hand's art rather than its frame), or a fixed distance along the
// player's facing when there is none to aim at.
function jarThrowTarget(player, liveEnemies) {
  const px = player.position.x + 20;
  const py = player.position.y + 20;
  let nearest = null;
  for (const enemy of liveEnemies) {
    const p = enemyNearestPoint(enemy, px, py, 20);
    if (p.dist < (nearest?.dist ?? Infinity)) nearest = p;
  }
  if (nearest) return { targetX: nearest.x, targetY: nearest.y };
  return facingThrowTarget(player, JAR_FACING_THROW_DISTANCE);
}

// Effect types with no AoE landing zone — the windup renderer skips the
// pulsing radius ring for these (they always resolve on the player).
const SELF_ONLY_EFFECTS = new Set([
  'heal', 'fairyHeal', 'manaSlot', 'speed', 'block', 'cleanse', 'invuln',
  'stoneskin', 'regen',
  'damageBuff',
]);

// Evaluates and dispatches consumable trigger conditions (auto and manual),
// and owns the keys-4-8-select / SPACE-fires manual consumable flow.
// Auto-trigger = emergency gate; manual (SPACE) trigger = tactics, bypasses
// HP/proximity/count gates but not physical preconditions.
export class ConsumableTriggerSystem {
  constructor(game) {
    this.game = game;
  }

  // ── The Armed Consumable ────────────────────────────────────────────────
  // What SPACE uses next: a consumable slot (keys 4-8, player.selected-
  // ConsumableIndex) or a Bottle armed from the Bottles column
  // (player.armedBottle). Arming one disarms the other. Every SPACE consumer
  // reads it through armed(), which returns a Bottle Ref (BottlesSystem)
  // plus the Item — { item, source: 'slot'|'bottles', index } — or null.
  armed() {
    const player = this.game.player;
    if (!player) return null;
    const bottle = player.armedBottle;
    if (bottle) {
      const index = this.game.inventorySystem.bottles.indexOf(bottle);
      if (index !== -1) return { item: bottle, source: 'bottles', index };
      player.armedBottle = null; // it left Bottles (equipped, sold, spent)
    }
    const slot = player.selectedConsumableIndex ?? -1;
    const item = slot >= 0 ? player.equippedConsumables?.[slot] : null;
    return item ? { item, source: 'slot', index: slot } : null;
  }

  // Turn the Armed Consumable into `newChar` where it sits (filling an armed
  // Empty Bottle). Returns the new Item, or null when nothing is armed.
  replaceArmed(newChar) {
    const ref = this.armed();
    return ref ? this.game.bottlesSystem.replaceAt(ref, newChar) : null;
  }

  disarm() {
    const player = this.game.player;
    if (!player) return;
    player.selectedConsumableIndex = -1;
    player.armedBottle = null;
  }

  // Arm a consumable slot for the next SPACE press (keys 4-8).
  selectSlot(index) {
    const game = this.game;
    const state = game.stateMachine.getCurrentState();
    if (state !== GAME_STATES.EXPLORE && state !== GAME_STATES.REST) return;
    if (index >= game.inventorySystem.maxConsumableSlots) return; // locked slot — no-op
    if (!game.player.equippedConsumables?.[index]) return; // nothing to select
    game.player.armedBottle = null;
    game.player.selectedConsumableIndex = index;
    game.updateUI();
  }

  // Arm a Bottle from Bottles for the next SPACE press (the Bottles column).
  armBottle(item) {
    const game = this.game;
    if (!game.player || !game.inventorySystem.bottles.includes(item)) return;
    game.player.selectedConsumableIndex = -1;
    game.player.armedBottle = item;
    game.updateUI();
  }

  // Fires the Armed Consumable (if any) and hands SPACE control back to the
  // weapon slot. Returns true if something was armed (whether or not the
  // consumable actually triggered), so the caller knows SPACE was consumed.
  fireSelected(state) {
    const game = this.game;
    const validState = state === GAME_STATES.EXPLORE || state === GAME_STATES.REST || state === GAME_STATES.ARCADE_DEMO;
    const ref = validState ? this.armed() : null;
    if (!ref) return false;

    // REST: a ground item in reach wins over the armed slot. The REST crafting
    // workflow leaves a potion armed whenever a SHIFT-place into a slot fails,
    // so SPACE on a dropped item beside the slots drank the potion (slot →
    // Empty Bottle) instead of picking the item up. Declining here lets SPACE
    // fall through to the REST pickup; the slot stays armed.
    if (state === GAME_STATES.REST &&
        game.inventorySystem.hasNearbyGroundItem(game.items, game.player, game.physicsSystem)) {
      return false;
    }

    // Alchemy Lab: an armed potion is not drunk here. Declining lets SPACE
    // reach the stations, the Condenser reading the armed potion first.
    if (game.alchemySystem?.armedPotionInLab()) return false;

    // Gold Breath curse: the slots are coins now — SPACE flips one instead of
    // firing the remedy behind it (consumable use suspended, ratified). The
    // curse owner performs the discharge; an empty wallet spends nothing but
    // still consumes the press, same as a consumable that refuses to fire.
    if (game.goldBreathCurseActive) {
      game.dungeonBossSystem?.dischargeCoin();
      this.disarm();
      game.updateUI();
      return true;
    }

    // A Snipe Charm is used by putting it down, so SPACE tosses it exactly as
    // SHIFT does: hold to throw farther, release lets go (and disarms).
    if (isBirdLure(ref.item)) return game.tossSystem.startToss('space');

    if (ref.source === 'slot') this.manualTrigger(ref.index, game.player, game.currentRoom);
    else this.manualTriggerBottle(ref.item, game.player, game.currentRoom);
    this.disarm();
    game.updateUI();
    return true;
  }

  /**
   * The trigger data for using `item` the moment it comes to hand (the
   * slot-choice prompt's USE), or null when it can't be. Only a one-shot
   * consumable whose benefit lands on the player at once (a self-only effect:
   * a heal, a draught, a buff) qualifies, and only when it would fire right
   * now on a manual press. A heal at full HP has nothing to give unless it is
   * food (eating always speeds the player up) or holds Overheal, a reusable
   * one has no slot to keep its cooldown, and the Gold Breath curse suspends
   * consumable use.
   */
  useNowTrigger(item, player) {
    const cd = item?.data;
    if (!cd || cd.oneShot !== true || cd.oilEffect) return null;
    if (!SELF_ONLY_EFFECTS.has(cd.effect) || this.game.goldBreathCurseActive) return null;
    const onlyHeals = cd.effect === 'heal' && !cd.eatSpeedSeconds && !cd.overheal;
    if (onlyHeals && player.hp >= player.maxHp) return null;
    return this.checkTriggerCondition(cd, player, this.game.currentRoom, item, true) || null;
  }

  /**
   * Use `item` straight from hand, held by no slot or store: the same windup
   * a slot starts (slotIndex null, so the per-slot writes are skipped), then
   * spent — a stack keeps the rest on its pile, a leavesBottle potion leaves
   * its Empty Bottle in Bottles. Returns whether it fired.
   */
  useNow(item, player) {
    const triggerData = this.useNowTrigger(item, player);
    if (!triggerData) return false;
    const inv = this.game.inventorySystem;
    inv.startConsumableWindup(null, item, triggerData, player);
    if (item.data.stackable && (item.count || 1) > 1) {
      item.count -= 1;
      inv.stashUnequipped(item);
    } else if (item.data.leavesBottle === true) {
      inv.bottles.push(new Item(EMPTY_BOTTLE_CHAR, 0, 0));
    }
    return true;
  }

  // SPACE on a Bottle armed from Bottles — manualTrigger's gates without the
  // slot. An oil (the Venom Vial) only works equipped, where it coats the
  // weapon; the Bomb Bag is not a Bottle.
  manualTriggerBottle(item, player, currentRoom) {
    if (item.data.oilEffect) return false;
    const result = this.checkTriggerCondition(item.data, player, currentRoom, item, true);
    if (!result) return false;
    return this.game.bottlesSystem.trigger(item, result, player);
  }

  manualTrigger(slotIndex, player, currentRoom) {
    const inv = this.game.inventorySystem;
    const consumable = player.equippedConsumables?.[slotIndex];
    if (!consumable) return false;
    if (inv.spentConsumableSlots[slotIndex]) return false;
    if (inv.consumableCooldowns[slotIndex] > 0) return false;
    if (inv.consumableWindups.some(w => w.slotIndex === slotIndex)) return false;

    const cd = consumable.data;
    if (cd.oilEffect) return false;
    // The Bomb Bag throws a Bomb without spending itself — BombBagSystem.
    if (cd.bombBag) return this.game.bombBagSystem.throwFrom(slotIndex, consumable, player);

    const result = this.checkTriggerCondition(cd, player, currentRoom, consumable, true);
    if (!result) return false;

    const triggerData = result.windup ? result : null;
    inv._triggerConsumable(slotIndex, consumable, triggerData, player);
    return true;
  }

  // Auto-trigger scan over the equipped slots — the emergency gate. Only a
  // slot auto-fires: a Bottle in Bottles never does, which is what equipping
  // one buys. Moved here from InventorySystem (checkConsumableActivation),
  // which still owns the per-slot arrays it reads.
  checkAutoTriggers(inv, player, currentRoom) {
    if (!player.equippedConsumables) return;

    for (let i = 0; i < player.equippedConsumables.length; i++) {
      const consumable = player.equippedConsumables[i];
      if (!consumable) continue;
      if (inv.spentConsumableSlots[i]) continue; // One-shot consumables already used

      // Skip if on cooldown (reusable consumables)
      if (inv.consumableCooldowns[i] > 0) continue;

      // Skip if already winding up
      if (inv.consumableWindups.some(w => w.slotIndex === i)) continue;

      let shouldTrigger = false;
      let triggerData = null; // Store trigger conditions for offensive items
      const cd = consumable.data;

      // Oils are passive augments — they apply to bow/dagger attacks via Item.js
      // and never auto-trigger on their own.
      if (cd.oilEffect) continue;

      // Tactical items (proximity/count-gated) auto-trigger is for emergencies
      // only; manualOnly items only fire via manualTrigger (SPACE).
      if (cd.manualOnly) continue;

      // Check trigger condition based on effect type
      shouldTrigger = this.checkTriggerCondition(cd, player, currentRoom, consumable);
      if (shouldTrigger && shouldTrigger.windup) {
        triggerData = shouldTrigger;
        shouldTrigger = true;
      }

      if (shouldTrigger) {
        inv._triggerConsumable(i, consumable, triggerData, player);
      }
    }
  }

  // `manual` bypasses HP/proximity/count emergency gates (manual trigger =
  // tactics), but NOT physical preconditions — those stay absolute.
  checkTriggerCondition(cd, player, currentRoom, consumable, manual = false) {
    const enemies = this.game._activeEnemies();

    switch (cd.effect) {
      case 'heal': {
        // Fairy King in a Bottle: fires on a survived hit, not an HP threshold
        if (cd.healOnHit) {
          return (manual || player.hurtPending) ? { windup: THROW_DURATION, effectType: 'heal' } : false;
        }
        const threshold = cd.autoTriggerHP !== undefined ? cd.autoTriggerHP : (cd.amount >= 10 ? 0.25 : 0.5);
        if (manual || player.hp < player.maxHp * threshold) {
          return { windup: THROW_DURATION, effectType: 'heal' };
        }
        return false;
      }
      case 'manaSlot': {
        // Once this character's potion slot is granted, a potion only fills
        // the meter — nothing to give while it is full or not lit.
        const meter = player?.magicMeter;
        if (meter?.potionSlotGranted && (!meter.active || meter.current >= meter.max)) return false;
        return { windup: THROW_DURATION, effectType: 'manaSlot' };
      }
      case 'speed': {
        const threshold = cd.autoTriggerHP !== undefined ? cd.autoTriggerHP : 0.4;
        if (manual || player.hp < player.maxHp * threshold) {
          return { windup: THROW_DURATION, effectType: 'speed' };
        }
        return false;
      }
      case 'explode': {
        // Bomb: nearest enemy within 60px — START WINDUP
        let nearestDist = Infinity;
        for (const enemy of enemies) {
          nearestDist = Math.min(nearestDist, enemyDistance(enemy, player.position.x + 20, player.position.y + 20, 20));
        }
        if (manual || nearestDist <= 60) {
          return { windup: 1.5, effectType: 'explode' };
        }
        return false;
      }
      case 'curse': {
        // Cursed Skull: 3+ enemies within 80px — START WINDUP
        const px = player.position.x + 20;
        const py = player.position.y + 20;
        let nearbyCount = 0;
        for (const enemy of enemies) {
          if (enemyDistance(enemy, px, py, 20) <= 80) nearbyCount++;
        }
        if (manual || nearbyCount >= 3) {
          return { windup: 1.2, effectType: 'curse' };
        }
        return false;
      }
      case 'luck': {
        // Lucky Coin is now a pure passive — bonuses are applied via
        // applyEquipmentEffectsToPlayer when the slot is equipped. Never
        // auto-fires, never oneShots.
        return false;
      }
      case 'block': {
        // Metal Block: HP < threshold (emergency); manual bypasses
        const blockThreshold = cd.autoTriggerHP ?? 0.30;
        if (manual || player.hp < player.maxHp * blockThreshold) {
          return { windup: THROW_DURATION, effectType: 'block' };
        }
        return false;
      }
      case 'slow': {
        // Slime Ball: nearest enemy within 50px — START WINDUP
        const px = player.position.x + 20;
        const py = player.position.y + 20;
        let nearestDist = Infinity;
        for (const enemy of enemies) {
          nearestDist = Math.min(nearestDist, enemyDistance(enemy, px, py, 20));
        }
        if (manual || nearestDist <= 50) {
          return { windup: 0.8, effectType: 'slow' };
        }
        return false;
      }
      case 'poison': {
        // Poison Jar: SPACE only (manualOnly). Thrown like the Jolt Jar — at
        // the nearest live enemy, or along the player's facing.
        if (!manual) return false;
        const live = enemies.filter(e => !e.isDying && e.hp > 0);
        return { windup: 0.7, effectType: 'poison', ...jarThrowTarget(player, live) };
      }
      case 'cleanse': {
        // Tonic: player has burn or wet; manual force-cleanses regardless
        if (manual || player.isBurning() || player.isWet()) {
          return { windup: THROW_DURATION, effectType: 'cleanse' };
        }
        return false;
      }
      case 'invuln': {
        // Smoke Bomb: HP < 25%
        if (manual || player.hp < player.maxHp * 0.25) {
          return { windup: THROW_DURATION, effectType: 'invuln' };
        }
        return false;
      }
      case 'jolt': {
        // Jolt Jar: auto-fires only with 2+ enemies in the room. A manual
        // throw always fires, like every other thrown consumable: it lands on
        // the nearest live enemy, or a fixed distance along the player's
        // facing when there is none to aim at.
        const live = enemies.filter(e => !e.isDying && e.hp > 0);
        if (!manual && live.length < 2) return false;
        return { windup: 0.7, effectType: 'jolt', ...jarThrowTarget(player, live) };
      }
      case 'urchinShock':
        // Sea Urchin: goes off on the next hit the player survives (the same
        // hurtPending the Fairy King reads), or on SPACE.
        return (manual || player.hurtPending) ? { windup: 0.15, effectType: 'urchinShock' } : false;
      case 'throwSteam': {
        // Steam Vial: creates a steam cloud — START WINDUP
        return { windup: 0.6, effectType: 'throwSteam' };
      }
      case 'releaseSticks':
        // Stick Bundle: manual-only; the Sticks spill out where you stand.
        return manual ? { windup: 0.4, effectType: 'releaseSticks' } : false;
      case 'waterBalloon':
        // Water Balloon: manual-only throw, lands where the Bomb's would
        return manual ? { windup: THROW_DURATION, effectType: 'waterBalloon' } : false;
      case 'cauldronInput':
        // A liquid Bottle (`splash`): manual-only throw along the facing,
        // landing as a Liquid Splash. Fountain waters have no splash.
        if (!manual || !cd.splash) return false;
        return { windup: 0.7, effectType: 'liquidSplash', ...facingThrowTarget(player, LIQUID_SPLASH_THROW_DISTANCE) };
      case 'firecracker': {
        const px = player.position.x + 20, py = player.position.y + 20;
        if (manual) return { windup: 0.5, effectType: 'firecracker' };
        for (const enemy of enemies) {
          if (enemyDistance(enemy, px, py, 20) <= 50) return { windup: 0.5, effectType: 'firecracker' };
        }
        return false;
      }
      case 'stoneskin': {
        const threshold = cd.autoTrigger?.criticalHP ?? 0.20;
        if (manual || player.hp < player.maxHp * threshold) {
          return { windup: THROW_DURATION, effectType: 'stoneskin' };
        }
        return false;
      }
      case 'regen': {
        const threshold = cd.autoTriggerHP ?? 0.50;
        if (manual || player.hp < player.maxHp * threshold) {
          return { windup: THROW_DURATION, effectType: 'regen' };
        }
        return false;
      }
      case 'damageBuff': {
        // A permanentUntilRoomExit buff (Battle Elixir) has no duration, so the
        // old duration gate refused even a manual drink (inbox 2026-12-14).
        if (manual) return { windup: THROW_DURATION, effectType: 'damageBuff' };
        if (cd.duration && !cd.passive) {
          const px = player.position.x + 20, py = player.position.y + 20;
          for (const enemy of enemies) {
            if (enemyDistance(enemy, px, py, 20) <= (cd.autoTrigger?.range ?? 80)) {
              return { windup: THROW_DURATION, effectType: 'damageBuff' };
            }
          }
        }
        return false;
      }
      case 'panic_blind': {
        // Bone Dust: blinds nearby enemies at critical HP (emergency); the
        // nearbyEnemies auto-trigger branch was stripped (tactical, not
        // emergency) — the radius scan below is execution, not gating.
        const px = player.position.x + 20;
        const py = player.position.y + 20;
        const blindRadius = cd.radius ?? 96;
        const critThreshold = cd.autoTrigger?.criticalHP ?? 0.12;
        if (manual || player.hp < player.maxHp * critThreshold) {
          for (const enemy of enemies) {
            if (enemyDistance(enemy, px, py, 20) <= blindRadius) return { windup: THROW_DURATION, effectType: 'panic_blind' };
          }
          // No enemies in radius — still let the throw land (bone dust puffs
          // harmlessly) so a manual trigger doesn't silently no-op.
          if (manual) return { windup: THROW_DURATION, effectType: 'panic_blind' };
        }
        return false;
      }
      case 'revive_on_death': {
        // Fairy in a Bottle: its auto-trigger is the death intercept in
        // main.js's game-over path, not an HP gate here. A manual use drinks
        // the fairy now for the same FAIRY_HEAL.
        if (!manual) return false;
        return { windup: THROW_DURATION, effectType: 'fairyHeal' };
      }
      default:
        return false;
    }
  }

  // Food, a healing drink and a buff each have one sound.
  _playUse(name) {
    this.game.audioSystem?.playSFX?.(name, USE_VOLUME[name] ?? 0.7);
  }

  // Applies a self/AoE-around-player consumable's effect once its throw
  // animation lands. The eight offensive items with their own fixed AoE
  // landing spot (explode, curse, slow, poison, jolt,
  // throwSteam, firecracker) resolve in ConsumableWindupEffects.execute —
  // this covers everything else, resolved against the player's CURRENT
  // position/state at landing time rather than at throw time.
  applyEffect(windup, player, enemies, steamClouds) {
    const consumable = windup.consumable;
    const cd = consumable.data;
    const modifier = consumable?.potionModifier ?? cd.potionModifier;
    const params = () => getPotionEffectParams(consumable?.char || cd.char, modifier);

    switch (windup.effectType) {
      case 'releaseSticks':
        // Three Sticks fan out around the player, as a bundle's melee break does.
        for (let i = 0; i < 3; i++) {
          const angle = (i / 3) * Math.PI * 2 + Math.random() * 0.5;
          this.game.lootSystem.spawnIngredientDrop('|', player.position.x, player.position.y, angle, player);
        }
        break;
      case 'heal': {
        const p = params();
        // An Unstable roll is whole HP: 0+ heals that much, below 0 hurts by
        // that much (POTION_MODIFIERS.H.unstable — "heal 0-7 or damage 2").
        // The potion names itself as the cause, so a death by it gets a
        // tombstone like any other killer.
        const amount = p?.amount ?? cd.amount;
        if (amount < 0) {
          player.takeDamage?.(-amount, { cause: consumable });
          break;
        }
        if (cd.overheal) overheal(player, amount, cd.overheal);
        else player.heal(amount);
        this.game.combatSystem.showHeal(amount, player.position.x, player.position.y, player);
        this._playUse(cd.bottle ? 'drink_heal' : 'eat');
        // Food also quickens the step for a moment: any hero's way to win a
        // Hero Cache's race without the Ranger's slide.
        if (cd.eatSpeedSeconds) player.applySpeedBoost(cd.eatSpeedSeconds);
        // Charged Potion: the charge wards the drinker for a while; the
        // translucent avatar (Player.getVisibilityAlpha) shows it lasting.
        if (cd.invulnSeconds) {
          player.invulnerabilityTimer = Math.max(player.invulnerabilityTimer, cd.invulnSeconds);
        }
        break;
      }
      case 'fairyHeal':
        player.heal(FAIRY_HEAL);
        this.game.combatSystem.showHeal(FAIRY_HEAL, player.position.x, player.position.y, player);
        break;
      case 'manaSlot':
        this.game.magicSystem.drinkManaPotion(player, windup?.slotIndex);
        break;
      case 'speed':
        player.applySpeedBoost(cd.duration || 8);
        this._playUse('drink_buff');
        break;
      case 'block':
        player.applyBlockBoost(8, 5);
        this._playUse('drink_buff');
        break;
      case 'cleanse':
        clearStatusEffect(player, 'burn');
        clearStatusEffect(player, 'wet');
        break;
      case 'invuln': {
        const duration = cd.duration || 3.5;
        player.invulnerabilityTimer = Math.max(player.invulnerabilityTimer, duration);
        if (steamClouds) {
          steamClouds.push({
            x: player.position.x + 20,
            y: player.position.y + 20,
            radius: 20 * 3.5, // GRID.CELL_SIZE * 3.5
            timer: duration
          });
        }
        break;
      }
      case 'stoneskin': {
        const p = params();
        player.applyStoneSkin(p?.duration ?? cd.duration ?? 10);
        this._playUse('drink_buff');
        break;
      }
      case 'regen': {
        const p = params();
        player.applyRegen(cd.duration || 5, p?.regenAmount ?? cd.regenAmount ?? 1, cd.regenInterval || 1.0);
        this._playUse(cd.bottle ? 'drink_buff' : 'bandage');
        break;
      }
      case 'damageBuff': {
        const p = params();
        // Until room exit: an endless timer the room Reset Scope clears
        // (player.damageBonusTimer in RESET_REGISTRY).
        const duration = cd.duration ?? (cd.permanentUntilRoomExit ? Infinity : 8);
        player.applyDamageBuff(duration, p?.damageBonus ?? cd.damageBonus ?? 2);
        this._playUse('drink_buff');
        // Attribute words, not per-item ones: the raised stat's name with '+',
        // the way an Armor Flavor floats 'SPEED+'.
        const cs = this.game.combatSystem;
        cs.createDamageNumber('ATTACK+', player.position.x, player.position.y - GRID.CELL_SIZE, cd.color, 1, 1.2);
        // Battle Elixir also quickens the step, timed like a Haste potion: the
        // speed timer is shared with the Shadow Robe's bat form, so it can't
        // be endless.
        if (cd.speedSeconds) {
          player.applySpeedBoost(cd.speedSeconds);
          cs.createDamageNumber('SPEED+', player.position.x, player.position.y - GRID.CELL_SIZE * 2, cd.color, 1, 1.2);
        }
        break;
      }
      case 'panic_blind': {
        const px = player.position.x + 20;
        const py = player.position.y + 20;
        const blindRadius = cd.radius ?? 96;
        for (const enemy of enemies) {
          if (enemyInRadius(enemy, px, py, blindRadius, 20)) enemy.applyStatusEffect('blind', cd.duration || 4.0);
        }
        break;
      }
    }
  }

  // Effect types that have no AoE landing zone (always resolve on the
  // player) — the windup renderer skips the pulsing radius ring for these.
  static isSelfOnlyEffect(effectType) {
    return SELF_ONLY_EFFECTS.has(effectType);
  }

  // Actual AoE radius for a windup's effectType — single source of truth for the
  // damage-radius numbers so the windup-ring renderer doesn't keep its own copy.
  getWindupAoeRadius(windup) {
    const cd = windup.consumable.data;
    switch (windup.effectType) {
      case 'explode':     return cd.radius * 2; // Bomb uses 2x radius
      case 'waterBalloon': return cd.radius * 2; // same burst as the Bomb
      case 'curse':       return cd.radius;     // Cursed Skull
      case 'slow':        return 50;            // Slime Ball
      case 'poison':      return cd.radius || 64; // Poison Jar, drawn at target position
      case 'jolt':        return cd.radius || 80; // Drawn at target position
      case 'urchinShock': return cd.radius;     // Sea Urchin, round the player
      case 'throwSteam':  return cd.radius;     // Steam Vial
      case 'panic_blind': return cd.radius ?? 96; // Bone Dust
      case 'liquidSplash': return GRID.CELL_SIZE * 1.5; // the plus of tiles
      default:            return 40;
    }
  }
}
