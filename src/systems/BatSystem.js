import { GRID } from '../game/GameConfig.js';
import { planeOf } from './PlaneSystem.js';
import { enemyNearestPoint, enemyEffectSource } from './enemyHitTest.js';
import { countsAsBoss } from '../entities/bossTest.js';

// Bat weapons (data.batCharge — Bat, Rubber Bat): hold-to-windup swing.
//
// Hold SPACE: the weapon's vertical swing glyph rotates slowly clockwise,
// starting 45° counter-clockwise of the facing direction at charge start
// (the player moves at half speed while winding up). At 270° it stops and
// blinks white — full charge. Release: a rapid counter-clockwise sweep back
// through the wound arc. Sweep segments carry batLaunch — CombatSystem launches
// non-heavy enemies along the contact angle (see the melee hit path there).
// Damage and launch force scale with the windup ratio at release. Every
// sweep leaves what it hits dizzy, for twice the usual on-hit duration.
//
// Launch steering: a direction the player is holding (WASD) at impact pulls
// the launch toward it, and a mild keen bends it toward the nearest other
// enemy ahead — bat-struck enemies tend to ricochet into the crowd.
//
// Charge state (isCharging / chargeTime) lives on the Item like every other
// hold-to-charge weapon; this system owns the visual and the release sweep.

const FULL_WINDUP = Math.PI * 1.5; // 270°
const BLINK_PERIOD = 0.09;         // full-charge white blink cadence (seconds)
const MIN_LAUNCH_RATIO = 0.3;      // a tap still launches a little
const DIZZY_DURATION_SCALE = 2;    // bat dizzy lasts twice the default on-hit duration
const HELD_DIRECTION_WEIGHT = 0.65; // how hard a held WASD direction pulls the launch
const KEEN_WEIGHT = 0.25;          // mild: a nudge toward the nearest enemy, not homing
const KEEN_RANGE = GRID.CELL_SIZE * 8;

export class BatSystem {
  constructor(game) {
    this.game = game;
    this.windupVisual = null;  // mutated in place each frame; lives in combatSystem.meleeAttacks
    this.chargingWeapon = null;
    this.startAngle = 0;       // facing angle locked at charge start
    this.blinkTimer = 0;
  }

  isBatWeapon(weapon) {
    return !!weapon?.data?.batCharge;
  }

  chargeRatio(weapon) {
    const full = weapon.data.chargeTime || 1;
    return Math.min(weapon.chargeTime / full, 1.0);
  }

  // Called every frame from updatePlayerMechanics (all states).
  update(deltaTime) {
    const player = this.game.player;
    const weapon = player?.heldItem;
    const charging = this.isBatWeapon(weapon) && weapon.isCharging;

    // Held weapon changed mid-windup (slot switch, throw): cancel the stale charge.
    if (this.chargingWeapon && this.chargingWeapon !== weapon) {
      this._resetCharge(this.chargingWeapon);
    }

    if (!charging) {
      this._removeVisual();
      return;
    }

    // Charge just started — lock the windup's start angle to 45° counter-
    // clockwise of the current facing (y-down screen coords: CCW = -angle),
    // so the swing winds across and past the facing direction.
    if (this.chargingWeapon !== weapon) {
      this.chargingWeapon = weapon;
      this.startAngle = Math.atan2(player.facing.y, player.facing.x) - Math.PI / 4;
      this.blinkTimer = 0;
    }

    this.blinkTimer += deltaTime;
    this._updateWindupVisual(player, weapon);
  }

  // SPACE released while winding up: fire the counter-clockwise release sweep.
  release(player) {
    const weapon = player?.heldItem;
    if (!this.isBatWeapon(weapon) || !weapon.isCharging) return;

    const ratio = this.chargeRatio(weapon);
    const startAngle = this.startAngle;
    const sweptAngle = ratio * FULL_WINDUP;

    this._resetCharge(weapon);
    this._removeVisual();
    weapon.cooldownTimer = weapon.data.recovery || 0.5;

    if (sweptAngle < 0.05) return; // released before any visible windup

    // Damage scales with windup and always rounds down — no forced minimum of
    // 1, since that floor is what let spamming SPACE with hardly any windup
    // guarantee full-tap damage on every swing. The Rubber Bat (damage 0)
    // never deals damage.
    const maxDamage = weapon.data.damage || 0;
    const damage = maxDamage > 0 ? Math.floor(maxDamage * ratio) : 0;
    const launchForce = (weapon.data.launchForce || 1100) * Math.max(ratio, MIN_LAUNCH_RATIO);

    // Sweep counter-clockwise from the wound-up angle back to the start angle:
    // one segment per ~22.5°, fired in rapid sequence (full arc in ~0.15s).
    const C = GRID.CELL_SIZE;
    const range = weapon.data.range || 20;
    const count = Math.max(2, Math.ceil(sweptAngle / (Math.PI / 8)) + 1);
    const delayPerStep = (0.04 + 0.11 * ratio) / count;
    const meleeChar = weapon.data.meleeChar || '|';

    for (let i = 0; i < count; i++) {
      const angle = startAngle + sweptAngle * (1 - i / (count - 1));
      const relX = Math.cos(angle) * range;
      const relY = Math.sin(angle) * range;
      this.game.combatSystem.addAttack({
        type: 'melee',
        char: meleeChar,
        drawAngle: angle + Math.PI / 2,
        position: { x: player.position.x + relX, y: player.position.y + relY },
        relX, relY,
        width: C,
        height: C,
        damage,
        duration: 0.07,
        delay: i * delayPerStep,
        color: weapon.color,
        // Every bat leaves its target dizzy. A bat with its own effect
        // (the Crystal Maul's poison) keeps it as the primary; dizzy rides along.
        onHit: weapon.data.onHit ?? 'dizzy',
        extraOnHit: weapon.data.onHit ? ['dizzy'] : undefined,
        statusDurationScale: { dizzy: DIZZY_DURATION_SCALE },
        knockback: 0,          // heavy enemies hold their ground; launch handles the rest
        batLaunch: true,
        launchAngle: angle,
        launchForce,
        weaponSubtype: 'bat',
        isBlunt: true,
        owner: player,
        shooterPlane: player.plane
      });
    }

    this.game.playWeaponAttackSFX(weapon);
  }

  // Called from CombatSystem's melee hit path for batLaunch sweep segments.
  // Heavy = mass ≥ 2 or boss — they take the hit but hold their ground
  // (consistent with the ≥50% mass-based knockback resistance at that mass).
  applyLaunch(enemy, attack) {
    // The Frosted Maw is no Enemy and has no `data`, so the read is guarded.
    const isHeavy = countsAsBoss(enemy) || (enemy.data?.mass ?? 1) >= 2;
    if (isHeavy) return;
    const dir = this._steerLaunch(enemy, Math.cos(attack.launchAngle), Math.sin(attack.launchAngle));
    this.game.physicsSystem.applyKnockbackDir(enemy, dir.x, dir.y, attack.launchForce, 0.45);
  }

  // Bend the contact-angle launch: first toward the WASD direction the player
  // is holding, then mildly toward the nearest other enemy in front of the
  // flight path (within 90° of it, so the keen never reverses a launch). The
  // search starts where the launched enemy is drawn (enemyEffectSource), like
  // every other effect that spreads from a struck enemy.
  _steerLaunch(enemy, x, y) {
    const keys = this.game.keys || {};
    const hx = (keys.d ? 1 : 0) - (keys.a ? 1 : 0);
    const hy = (keys.s ? 1 : 0) - (keys.w ? 1 : 0);
    if (hx || hy) ({ x, y } = blend(x, y, hx, hy, HELD_DIRECTION_WEIGHT));

    const { x: ex, y: ey } = enemyEffectSource(enemy);
    let target = null;
    let bestDist = KEEN_RANGE;
    for (const other of this.game._activeEnemies()) {
      if (other === enemy || !(other.hp > 0) || planeOf(other) !== planeOf(enemy)) continue;
      const p = enemyNearestPoint(other, ex, ey);
      const dx = p.x - ex;
      const dy = p.y - ey;
      const dist = p.dist;
      if (dist === 0 || dist > bestDist || dx * x + dy * y <= 0) continue;
      bestDist = dist;
      target = { x: dx / dist, y: dy / dist };
    }
    if (target) ({ x, y } = blend(x, y, target.x, target.y, KEEN_WEIGHT));
    return { x, y };
  }

  _resetCharge(weapon) {
    weapon.isCharging = false;
    weapon.chargeTime = 0;
    weapon.chargingPlayer = null;
    this.chargingWeapon = null;
  }

  // Single rotating glyph orbiting the player. Lives in combatSystem.meleeAttacks
  // for rendering only — hasHit/hasHitObject keep it out of every collision
  // check, and we refresh duration each frame so the expiry sweep never eats it.
  _updateWindupVisual(player, weapon) {
    const ratio = this.chargeRatio(weapon);
    const angle = this.startAngle + ratio * FULL_WINDUP; // y-down: +angle = clockwise on screen
    const C = GRID.CELL_SIZE;
    const range = weapon.data.range || 20;

    // Full charge: stop (ratio capped at 1) and blink white.
    const blinkWhite = ratio >= 1 && Math.floor(this.blinkTimer / BLINK_PERIOD) % 2 === 0;

    if (!this.windupVisual) {
      this.windupVisual = {
        type: 'melee',
        char: weapon.data.meleeChar || '|',
        damage: 0,
        width: C,
        height: C,
        duration: 1,
        hasHit: true,
        hasHitObject: true,
        position: { x: 0, y: 0 },
        owner: player,
        shooterPlane: player.plane
      };
    }

    const v = this.windupVisual;
    v.position.x = player.position.x + Math.cos(angle) * range;
    v.position.y = player.position.y + Math.sin(angle) * range;
    v.drawAngle = angle + Math.PI / 2;
    v.color = blinkWhite ? '#ffffff' : weapon.color;
    v.duration = 1; // refreshed every frame; removed explicitly on release/cancel
    v.shooterPlane = player.plane;

    // Room transitions clear combatSystem.meleeAttacks — re-add if we got swept.
    const list = this.game.combatSystem.getMeleeAttacks();
    if (!list.includes(v)) list.push(v);
  }

  _removeVisual() {
    if (!this.windupVisual) return;
    const list = this.game.combatSystem.getMeleeAttacks();
    const idx = list.indexOf(this.windupVisual);
    if (idx !== -1) list.splice(idx, 1);
    this.windupVisual = null;
  }
}

// Weighted blend of two directions, renormalized. If they cancel (held
// straight back against the swing), the original direction stands.
function blend(ax, ay, bx, by, weight) {
  const bl = Math.hypot(bx, by) || 1;
  const x = ax * (1 - weight) + (bx / bl) * weight;
  const y = ay * (1 - weight) + (by / bl) * weight;
  const len = Math.hypot(x, y);
  return len < 1e-3 ? { x: ax, y: ay } : { x: x / len, y: y / len };
}
