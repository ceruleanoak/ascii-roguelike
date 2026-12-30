/**
 * WeaponEffectsSystem — per-weapon extras that ride on an ordinary swing or
 * hit, driven by flags in the weapon's item data. main.js and CombatSystem
 * only dispatch here; each flag's behavior lives in this file.
 *
 * Swing-complete flags (onSwingComplete, from the held item's windup):
 *   placesLava     — lava tiles in a forward arc (CharacterSystem.spawnLavaSweep)
 *   callsLightning — delayed strike past the tip (CharacterSystem.callLightningStrike)
 *   swingBolt      — char of the weapon whose bolt the swing also throws
 *                    (Storm Staff → itself, Magic Sword → Storm Staff '⚚').
 *                    Read live from that weapon's bolt fields (boltDamage,
 *                    bulletChar/Speed/Range, manaCost), so the two stay in
 *                    parity — a dry meter throws the same fizzled spark.
 *   dustBurst      — { status, duration, color }: a sight-blocking cloud
 *                    that applies `status` to every enemy in it (Spore Mace
 *                    sleep). Lands at the weapon tip, or around the player
 *                    for hammerRing weapons (the ring hits there).
 *
 * Melee-hit flags (onMeleeHit, injected onto attacks by Item.createMeleeAttack):
 *   shattersFrozen    — hitting a Frozen enemy sprays one freeze pip onto
 *                       every enemy nearby (Ice Hammer)
 *   healOnKill        — HP restored to the wielder on a killing blow (no current weapon)
 *   pullsDisarmedGear — a whip disarm flings the gear toward the wielder
 *                       instead of scattering it (Vine Whip)
 *   rootDuration      — seconds the hit roots the enemy in place, reusing the
 *                       Trident's pinnedDuration (Rootstaff)
 *
 * Object-hit flags (onObjectHit, injected onto attacks by Item.createMeleeAttack;
 * onObjectHit also latches a whip onto a Tree or Stump, by weaponSubtype):
 *   fellsToDust — char of the consumable whose dust the felling throws up
 *                 (Cinder Hammer → Bone Dust 'ᐧ'). A hit on a burnable tree
 *                 or bush destroys it outright, and the first one each swing
 *                 bursts a cloud there with that consumable's blind, read
 *                 live from its radius/duration/color so the two stay the
 *                 same. A swing that fells nothing throws no dust.
 *
 * Projectile-hit flags (onProjectileHit):
 *   plagueBurst — the bullet bursts into a poison cloud where it stops (Plague Gun)
 *   ensnares    — the bolo snares the enemy it hits (Snare Trap semantics:
 *                 pinnedDuration = Infinity) unless that enemy is huge:
 *                 boss-tier, or mass ≥ HUGE_MASS (Troll and up) (Bolo Launcher)
 */

import { GRID } from '../game/GameConfig.js';
import { ITEMS } from '../data/items.js';
import { tagInteriorPlane, tagLootLayer } from './PlaneSystem.js';
import { fizzleToSpark } from './MagicSystem.js';
import { enemyVisualAnchor, enemyEffectSource } from './enemyHitTest.js';
import { countsAsBoss } from '../entities/bossTest.js';
import { playPassiveHeal, playPunchHit } from './combatSounds.js';

const C = GRID.CELL_SIZE;
const DUST_BURST_RADIUS = C * 2.5;
const DUST_CLOUD_SECONDS = 3.0;
// The trees and bushes a fellsToDust weapon destroys: Tree, Bush, Shrub,
// Ember Bush. A Tree is its 'Y' char everywhere (resolveSmashRefusal); a
// Petrified Tree shares it and stays standing, because it does not burn.
const FELLABLE_CHARS = new Set(['Y', '&', '%', 'e']);
const SHATTER_RADIUS = C * 2.5;
const SHATTER_FREEZE_SECONDS = 5.0;
const PLAGUE_BURST_RADIUS = C * 1.5;
const PLAGUE_CLOUD_COLOR = '#66cc44';
// Bolo cutoff: Troll (2.5) is the smallest body the bolo can't wrap — Ogre (2) and below are snared.
const HUGE_MASS = 2.5;
// Dropped items slide under PHYSICS.FRICTION (0.9/frame), covering about
// speed/6 px before stopping — so a fling at 6× the gap lands at the wielder.
const PULL_SPEED_PER_PX = 6;

export class WeaponEffectsSystem {
  constructor(game) {
    this.game = game;
  }

  // Called once when the held weapon's windup completes and its attack spawns.
  /**
   * A completed windup whose hits include a `triggerShockwave` hit (hammer-
   * type attacks) starts the player's expanding shockwave ring
   * (game.playerShockwave, advanced by InteractionSystem). The ring deals no
   * damage — the hit itself already struck its Impact Size — it only shakes
   * the background and knocks back what it sweeps past.
   */
  startShockwave(windupAttack) {
    const hits = Array.isArray(windupAttack) ? windupAttack : [windupAttack];
    const trigger = hits.find(a => a?.triggerShockwave);
    if (!trigger) return;
    this.game.playerShockwave = {
      x: trigger.shockwaveOrigin.x,
      y: trigger.shockwaveOrigin.y,
      radius: 0, prevRadius: 0,
      maxRadius: GRID.CELL_SIZE * 5,
      speed: GRID.CELL_SIZE * 8,
      color: trigger.shockwaveColor || trigger.color,
      knockback: trigger.shockwaveKnockback ?? 0,
    };
  }

  onSwingComplete(player) {
    const data = player.heldItem?.data;
    if (!data) return;
    const characterSystem = this.game.characterSystem;
    if (data.placesLava) characterSystem.spawnLavaSweep(player);
    if (data.callsLightning) characterSystem.callLightningStrike(player, data);
    if (data.swingBolt) this._throwBolt(player, ITEMS[data.swingBolt]);
    if (data.dustBurst) this._dustBurst(player, data);
  }

  // Whip strikes on a Stump or Tree grab hold and reel the player in — the
  // Whip Trial's hook-post pull, generalized to ordinary terrain once the
  // player has learned the trick. Runs ahead of the material gates
  // (CombatSystem) so a whip swing grabs on instead of thunking off (Tree) or
  // chopping/harvesting (Stump); PhysicsSystem.updateEntity's hookedByWhip
  // handling owns the actual traversal + i-frames, this only sets the target.
  // Safe ahead of the gates because it only ever fires on 'Y'/'ŋ', and no
  // object with either char is obsidian, a rock, a boulder or a Watcher Eye.
  _whipLatch(attack, obj) {
    if (attack.weaponSubtype !== 'whip' || (obj.char !== 'Y' && obj.char !== 'ŋ') || !attack.owner) return false;
    attack.owner.hookedByWhip = { targetX: obj.position.x, targetY: obj.position.y };
    // Flash the grabbed object in the whip's own color — the interaction cue
    // that this hit latched on rather than chopping/thunking (equipped whip
    // variants each carry a distinct color; see items.js).
    obj.flashColor(attack.color);
    return true;
  }

  // Called for each background object a melee attack touches, before the
  // smash gates (CombatSystem). True when the hit was handled here and the
  // ordinary object-hit path should skip it.
  onObjectHit(attack, obj) {
    if (this._whipLatch(attack, obj)) return true;
    if (!attack.fellsToDust || !FELLABLE_CHARS.has(obj.char) || !obj.isFlammable()) return false;
    const result = obj.takeDamage(obj.hp, false);
    if (!result.destroyed) return false;
    if (result.effect) this.game.combatSystem.objectDestroyEvents.push({ obj, effect: result.effect, attack });
    attack.hasHitObject = true;
    if (!attack._feltDust) {
      attack._feltDust = true;
      this._fellingDust(attack, obj);
    }
    return true;
  }

  // Called for every landed melee hit (after damage, knockback and onHit).
  // `wasFrozen` is the enemy's Frozen state before this hit landed.
  onMeleeHit(attack, enemy, wasFrozen) {
    if (attack.isPunch) playPunchHit(this.game.audioSystem);
    if (attack.shattersFrozen && wasFrozen) this._shatter(attack, enemy);
    if (attack.healOnKill && enemy.hp <= 0 && attack.owner) {
      playPassiveHeal(this.game.audioSystem, attack.owner);
      attack.owner.hp = Math.min(attack.owner.hp + attack.healOnKill, Math.max(attack.owner.hp, attack.owner.maxHp)); // never below standing Overheal
      this.game.combatSystem.createDamageNumber('+' + attack.healOnKill, attack.owner.position.x, attack.owner.position.y - 12, '#88ff88');
    }
    if (attack.pullsDisarmedGear && enemy._disarmed && attack.owner) this._pullGear(enemy, attack.owner);
    if (attack.rootDuration && enemy.hp > 0) {
      enemy.pinnedDuration = Math.max(enemy.pinnedDuration || 0, attack.rootDuration);
      enemy.velocity.vx = 0;
      enemy.velocity.vy = 0;
      const at = enemyVisualAnchor(enemy);
      this.game.combatSystem.createDamageNumber('ROOT', at.x, at.y - 14, '#77aa44');
    }
  }

  // Called for every landed projectile hit.
  onProjectileHit(proj, enemy, enemies) {
    if (proj.ensnares) this._ensnare(enemy);
    if (proj.plagueBurst) this._plagueBurst(proj, enemies);
  }

  _plagueBurst(proj, enemies) {
    const x = proj.position.x + C / 2;
    const y = proj.position.y + C / 2;
    this.game.combatSystem.applyAOEStatus({ x, y }, PLAGUE_BURST_RADIUS, 'poison', 3.0, enemies, proj.shooterPlane ?? 0);
    this._pushCloud(x, y, PLAGUE_BURST_RADIUS, 2.0, PLAGUE_CLOUD_COLOR);
  }

  // A huge enemy shrugs the bolo off; anything else is snared where it stands.
  _ensnare(enemy) {
    if (enemy.hp <= 0) return;
    const mass = enemy.mass ?? enemy.data?.mass ?? 1;
    const huge = countsAsBoss(enemy) || mass >= HUGE_MASS;
    if (huge) {
      const at = enemyVisualAnchor(enemy);
      this.game.combatSystem.createDamageNumber('SHRUG', at.x, at.y - 14, '#c8a060');
      return;
    }
    enemy.pinnedDuration = Infinity;
    enemy.velocity.vx = 0;
    enemy.velocity.vy = 0;
    const at = enemyVisualAnchor(enemy);
    this.game.combatSystem.createDamageNumber('SNARED', at.x, at.y - 14, '#c8a060');
  }

  // The source weapon's bolt, thrown along the swing's facing. Costs the
  // source's manaCost; with no mana it fizzles to a spark.
  _throwBolt(player, bolt) {
    if (!bolt) return;
    const unpaid = bolt.manaCost && !this.game.magicSystem.spendMana(player, bolt.manaCost);
    const angle = Math.atan2(player.facing.y, player.facing.x);
    const spawnOffset = 6;
    const speed = bolt.bulletSpeed || 300;
    const attack = {
      type: 'bullet',
      char: bolt.bulletChar || '·',
      drawAngle: angle,
      weaponChar: player.heldItem.char,
      position: {
        x: player.position.x + player.width / 2 + Math.cos(angle) * spawnOffset,
        y: player.position.y + player.height / 2 + Math.sin(angle) * spawnOffset
      },
      velocity: { vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed },
      damage: bolt.boltDamage,
      color: bolt.color,
      bulletRange: bolt.bulletRange,
      magic: true,
      owner: player,
      shooterPlane: player.plane
    };
    if (unpaid) fizzleToSpark(attack);
    this.game.combatSystem.createAttack(attack, this.game._activeEnemies());
  }

  _dustBurst(player, data) {
    const { status, duration = 3.0, color } = data.dustBurst;
    const px = player.position.x + C / 2;
    const py = player.position.y + C / 2;
    let x = px;
    let y = py;
    if (data.attackPattern !== 'hammerRing') {
      const reach = (data.range || 20) + C;
      const fx = player.facing?.x ?? 0;
      const fy = player.facing?.y ?? -1;
      const flen = Math.hypot(fx, fy) || 1;
      x += (fx / flen) * reach;
      y += (fy / flen) * reach;
    }
    const enemies = this.game._activeEnemies();
    const plane = player.plane ?? 0;
    this.game.combatSystem.applyAOEStatus({ x, y }, DUST_BURST_RADIUS, status, duration, enemies, plane);
    this._pushCloud(x, y, DUST_BURST_RADIUS, DUST_CLOUD_SECONDS, color);
  }

  // The felled object's cell bursts into the consumable's dust: its blind,
  // over its radius, for its duration (Bone Dust's panic_blind landing).
  _fellingDust(attack, obj) {
    const dust = ITEMS[attack.fellsToDust];
    const x = obj.position.x + C / 2;
    const y = obj.position.y + C / 2;
    const radius = dust.radius ?? 96;
    const duration = dust.duration ?? 4.0;
    const plane = attack.shooterPlane ?? 0;
    this.game.combatSystem.applyAOEStatus({ x, y }, radius, 'blind', duration, this.game._activeEnemies(), plane);
    this._pushCloud(x, y, radius, duration, dust.color);
  }

  _shatter(attack, enemy) {
    const { x, y } = enemyEffectSource(enemy, C / 2);
    const others = this.game._activeEnemies().filter(e => e !== enemy);
    this.game.combatSystem.applyAOEStatus({ x, y }, SHATTER_RADIUS, 'freeze', SHATTER_FREEZE_SECONDS, others, attack.shooterPlane ?? 0);
    const at = enemyVisualAnchor(enemy);
    this.game.combatSystem.createDamageNumber('SHATTER', at.x, at.y - 16, '#aaeeff');
  }

  // Runs right after CombatSystem's disarm branch flagged the enemy: drops the
  // gear now (the same drop EnemyUpdateSystem would do next tick) and aims
  // each piece at the wielder instead of a random scatter.
  _pullGear(enemy, owner) {
    const drops = enemy.getStunDroppedItems();
    for (const item of drops) {
      const dx = owner.position.x - item.position.x;
      const dy = owner.position.y - item.position.y;
      const dist = Math.hypot(dx, dy) || 1;
      const speed = Math.max(0, dist - C) * PULL_SPEED_PER_PX;
      item.velocity = { vx: (dx / dist) * speed, vy: (dy / dist) * speed };
      this.game.items.push(tagLootLayer(this.game, item));
      this.game.physicsSystem.addEntity(item);
    }
  }

  // Sight-blocking cloud on the steam-cloud list (see Bloom Mantle in WorldEffectsSystem).
  _pushCloud(x, y, radius, timer, color) {
    this.game.steamClouds.push(tagInteriorPlane(this.game, { x, y, radius, timer, color }));
  }
}
