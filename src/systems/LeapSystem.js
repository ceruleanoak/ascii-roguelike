import { GRID } from '../game/GameConfig.js';
import { canBeConsumed } from '../entities/bossTest.js';
import { isInputCaptured } from '../game/inputCapture.js';
import { inSamePlane } from './PlaneSystem.js';
import { enemyOverlapsBox, enemyVisualAnchor } from './enemyHitTest.js';
import { createBurstParticles } from './WorldEffectsSystem.js';
import { continueBurst } from './hitBurst.js';
import { reportHit } from './mirroredWeapon.js';
import { isRollReady } from './PlayerDodgeRollSystem.js';
import { freshLeap, isLeaping } from './leap.js';

const CELL = GRID.CELL_SIZE;

const CHARGE_TIME = 0.6; // seconds held for a full charge
// Two arrows let go a frame or two apart still leap along their diagonal: for
// this long, half of a diagonal counts as the diagonal it came from.
const DIAGONAL_GRACE = 0.08;

const GRAPPLE_HITS = 3;
const GRAPPLE_DAMAGE = 1;
const GRAPPLE_INTERVAL = 0.1; // seconds between hits
const GRAPPLE_PIN = 2.0;      // the Trident's pin (TrapSystem)

/**
 * LeapSystem — Feral Gray's leap, in place of a dodge roll. Holding the roll
 * direction charges it, letting go launches it, and an uncharged one still
 * flies (leap.js, the floor). Nothing stops it in the air, and it has no
 * i-frames. The first enemy it touches is pinned like a Trident's and struck
 * three times; a Boss is struck but not pinned. In that grapple any damage
 * taken breaks the hold.
 *
 * Runs for every body: the player's and, in the Mist Battle, each of the
 * Trine's. Only the player charges; the rest leap at the floor.
 */
export class LeapSystem {
  constructor(game) {
    this.game = game;
    this._hitCount = 0; // makes each hit's attackId its own
  }

  /**
   * The held roll direction this frame ({0,0} when let go), from
   * CharacterSystem.updateDodge. `blocked` is a state that allows no roll at
   * all: it drops the charge rather than launching it.
   * @returns {{x:number,y:number}|null} the direction to launch in, when it is time
   */
  charge(player, held, blocked, deltaTime) {
    const leap = player.leap;
    if (isLeaping(player)) return null;
    if (blocked || player.isGooey() || isInputCaptured(this.game)) {
      if (leap.phase === 'charging') player.leap = freshLeap();
      return null;
    }

    const holding = held.x !== 0 || held.y !== 0;
    if (leap.phase !== 'charging') {
      if (!holding || !isRollReady(player) || this.game.keys.space) return null;
      leap.phase = 'charging';
      leap.charge = 0;
      leap.turnTimer = 0;
      leap.direction = { x: held.x, y: held.y };
      return null;
    }
    if (!holding) return leap.direction;

    this._aim(leap, held, deltaTime);
    const before = leap.charge;
    leap.charge = Math.min(1, before + deltaTime / CHARGE_TIME);
    if (before < 1 && leap.charge === 1) {
      createBurstParticles(this.game, this.game.particles,
        player.position.x + CELL / 2, player.position.y + CELL / 2, 6, player.color);
    }
    return null;
  }

  _aim(leap, held, deltaTime) {
    const d = leap.direction;
    const halfOfDiagonal = d.x !== 0 && d.y !== 0 && (held.x === 0 || held.y === 0)
      && held.x * d.x + held.y * d.y > 0;
    leap.turnTimer = halfOfDiagonal ? leap.turnTimer + deltaTime : 0;
    if (halfOfDiagonal && leap.turnTimer < DIAGONAL_GRACE) return;
    leap.direction = { x: held.x, y: held.y };
    leap.turnTimer = 0;
  }

  update(deltaTime) {
    for (const body of this._bodies()) {
      if (body.leap.phase === 'charging' && body.isLocked()) body.leap = freshLeap();
      if (!isLeaping(body)) continue;
      if (body.hp <= 0 || this._isCarried(body)) {
        this._end(body, true);
        continue;
      }
      if (body.leap.phase === 'flying') this._fly(body, deltaTime);
      else this._grapple(body, deltaTime);
    }
  }

  /** Drop every leap where it is (Reset Registry, room scope). */
  reset() {
    for (const body of this._bodies()) body.leap = freshLeap();
  }

  _bodies() {
    const { player, mistBattleSystem } = this.game;
    const bodies = new Set((mistBattleSystem?.members ?? []).map(m => m.body));
    if (player) bodies.add(player);
    return bodies;
  }

  // Something else moves this body now: a scripted move, a Great Hand, a whip,
  // a bumper, or a hex that left it a frog.
  _isCarried(body) {
    return this.game.animationSystem.isAnimating(body) || body.grabbed
      || body.hookedByWhip || body.hookedByTongue || body.bumpFlightTimer > 0 || body.polymorphed;
  }

  _fly(body, deltaTime) {
    const leap = body.leap;
    const target = this._touching(body);
    if (target) {
      this._seize(body, target);
      return;
    }
    leap.timer -= deltaTime;
    if (leap.timer <= 0) {
      this._end(body, false);
      return;
    }
    this._drive(body, leap.direction.x * leap.speed, leap.direction.y * leap.speed);
  }

  _drive(body, vx, vy) {
    body.velocity.vx = vx;
    body.velocity.vy = vy;
    body.acceleration.ax = 0;
    body.acceleration.ay = 0;
  }

  // The first enemy the body overlaps, or in Act 2 of the Mist Battle the
  // first rival.
  _touching(body) {
    const box = body.getHitbox();
    const enemy = this.game._activeEnemies().find(e =>
      e.hp > 0 && inSamePlane(body, e) && enemyOverlapsBox(e, box));
    return enemy ?? this._rivalsOf(body).find(rival => {
      const r = rival.getHitbox();
      return box.x < r.x + r.width && box.x + box.width > r.x
        && box.y < r.y + r.height && box.y + box.height > r.y;
    }) ?? null;
  }

  _rivalsOf(body) {
    const mist = this.game.mistBattleSystem;
    if (mist?.act !== 2) return [];
    return mist.members.map(m => m.body).filter(other => other !== body && other.hp > 0);
  }

  _seize(body, target) {
    const leap = body.leap;
    leap.phase = 'grapple';
    leap.target = target;
    leap.timer = 0;
    leap.hits = 0;
    leap.lastHp = body.hp;
    this._drive(body, 0, 0);
    if (this._canPin(target)) {
      // Still first: a pin breaks on a fast body (PhysicsSystem).
      target.velocity.vx = 0;
      target.velocity.vy = 0;
      target.pinnedDuration = Math.max(target.pinnedDuration || 0, GRAPPLE_PIN);
    }
    this._grapple(body, 0);
  }

  // A rival in Act 2 is a hero, struck like a Boss and not pinned.
  _canPin(target) {
    return !this._isHero(target) && canBeConsumed(target);
  }

  _isHero(target) {
    return (this.game.mistBattleSystem?.members ?? []).some(m => m.body === target);
  }

  _grapple(body, deltaTime) {
    const leap = body.leap;
    if (body.hp < leap.lastHp || body.isLocked()) {
      this._end(body, true);
      return;
    }
    leap.lastHp = body.hp; // healing in the hold is not damage taken later
    this._drive(body, 0, 0);
    leap.timer -= deltaTime;
    if (leap.timer > 0) return;
    if (leap.hits >= GRAPPLE_HITS || leap.target.hp <= 0) {
      this._end(body, false);
      return;
    }
    this._strike(body, leap);
    leap.hits++;
    leap.timer = GRAPPLE_INTERVAL;
  }

  _strike(body, leap) {
    const target = leap.target;
    if (this._isHero(target)) {
      this._strikeRival(body, leap, target);
      return;
    }
    const combat = this.game.combatSystem;
    const at = enemyVisualAnchor(target);
    if (target.getElementalModifier?.('physical') === 0) {
      combat.createDamageNumber('IMMUNE', at.x, at.y, '#cccccc');
      return;
    }
    const id = `leap:${++this._hitCount}`;
    continueBurst([target], leap.attackId, id);
    leap.attackId = id;
    const box = body.getHitbox();
    const result = target.takeDamage(GRAPPLE_DAMAGE, id, {
      px: box.x + box.width / 2,
      py: box.y + box.height / 2,
      kind: 'melee',
    });
    if (result === false) return;
    combat.createDamageNumber(result?.dodged ? 'DODGE' : GRAPPLE_DAMAGE, at.x, at.y,
      result?.dodged ? '#ffffff' : target.color);
  }

  // The three hits are one burst on a rival too: its i-frames from this
  // grapple's own last hit don't shut out the next, those of a roll do.
  _strikeRival(body, leap, rival) {
    if (leap.landed && !rival.dodgeRoll.active) rival.invulnerabilityTimer = 0;
    const result = rival.takeDamage(GRAPPLE_DAMAGE, { isBullet: false, attacker: body });
    leap.landed = result !== false;
    if (leap.landed) reportHit(this.game, rival, result, GRAPPLE_DAMAGE, body.position, 0);
  }

  // A broken hold lets the enemy go; a finished one leaves it pinned.
  _end(body, broken) {
    const { phase, target } = body.leap;
    if (broken && phase === 'grapple' && this._canPin(target) && target.pinnedDuration !== Infinity) {
      target.pinnedDuration = 0;
    }
    if (!broken) this._drive(body, 0, 0);
    body.leap = freshLeap();
  }
}
