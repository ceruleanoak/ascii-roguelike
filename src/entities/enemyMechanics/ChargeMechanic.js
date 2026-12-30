// Boar charge: 4-state FSM (idle → windup → charging → stunned). Once the
// charge launches, direction is locked at windup completion. While in windup
// or charging, the standard melee state machine is forcibly held back to
// 'chase' so the boar isn't doing two attacks at once. No suspend signal —
// it overrides velocity/state in place.
//
// Goblin Chief bash also drives this state machine (tuned via data values),
// so all reads/writes go through `enemy.data.chargeMechanic`.

import { GRID } from '../../game/GameConfig.js';
import { planeOf, objectOnPlane } from '../../systems/PlaneSystem.js';
import { commitAttack } from '../enemyDecision.js';
import { playChargeWindupSound, playChargeWallSound } from './windupSound.js';

// Near-death threshold shared with Enemy.getNearDeathBlinkColor (≤30% HP) so
// an enemy's blink and its behavioral desperation start on the same hit —
// opt-in per enemy via `nearDeathCooldownMultiplier` on this mechanic's data.
const NEAR_DEATH_HP_FRACTION = 0.3;

// Cornered enemies charge more often — a landslide gains momentum as it's
// chipped away, it doesn't slow down. Applies at every cooldown site (abort,
// interrupt, natural completion) so every path out of a charge pays the same
// desperate-cycle price.
function cooldownFor(enemy, cfg) {
  const mult = cfg.nearDeathCooldownMultiplier
    && enemy.hp <= enemy.maxHp * NEAR_DEATH_HP_FRACTION
    ? cfg.nearDeathCooldownMultiplier : 1;
  return cfg.cooldown * mult;
}

// A living Tree is slowing terrain, not solid (petrified trees are solid and
// stop the charge through PhysicsSystem like a wall), so a charger would plow
// straight through one. Ramming its trunk stuns the charger the same as a
// wall. Floating chargers pass over the canopy.
function rammedTree(enemy) {
  if (enemy.data.float) return false;
  const objs = enemy.backgroundObjects; // layer-guard-ok: the enemy's own plane list
  if (!objs) return false;
  const plane = planeOf(enemy);
  const ex = enemy.position.x, ey = enemy.position.y;
  const ew = enemy.width ?? GRID.CELL_SIZE, eh = enemy.height ?? GRID.CELL_SIZE;
  for (const obj of objs) {
    if (obj.destroyed || obj.char !== 'Y' || obj.data.solid) continue;
    if (!objectOnPlane(obj, plane)) continue;
    const b = obj.getHitbox();
    if (ex < b.x + b.width && ex + ew > b.x && ey < b.y + b.height && ey + eh > b.y) return true;
  }
  return false;
}

// A charge never bends: once it launches it runs its line or it ends.
// Velocity is held on the line every frame, but movement can still leave it
// without the speed ever dropping, so EnemyUpdateSystem's speed-drop wall
// check never fires: a charge glancing a boulder or a wall at an angle slid
// along the obstacle at full speed, and LavaShyMechanic zeroing the axis that
// would step into lava skidded the charger along the shore (#569). Anything
// that moved the charger off its line since last frame is read as running
// into something, and the charge ends in the wall stun. A Deflector's turn is
// the one intended bend; it rewrites chargeDir itself, so the line it is
// measured against turns with it.
const MIN_LINE_STEP_PX = 0.5;         // shorter steps (hitstop, wading) carry no heading
const MAX_OFF_LINE_SIN = Math.sin(10 * Math.PI / 180);
function leftChargeLine(enemy) {
  const from = enemy.chargeLinePos;
  if (!from) return false;
  const dx = enemy.position.x - from.x;
  const dy = enemy.position.y - from.y;
  const step = Math.hypot(dx, dy);
  if (step < MIN_LINE_STEP_PX) return false;
  const along = dx * enemy.chargeDir.x + dy * enemy.chargeDir.y;
  const across = Math.abs(dx * enemy.chargeDir.y - dy * enemy.chargeDir.x);
  return along <= 0 || across / step > MAX_OFF_LINE_SIN;
}

// The charge and the melee swing never run at once, so a charge windup or
// dash cancels any Strike in progress. Zeroing windupTimer alone is not a
// cancel: Strike reads an expired windup as "swing now", so the swing landed
// the moment the charge ended, with no windup visual (the same shape
// Enemy.takeDamage's windup interrupt documents). Leaving Strike is what stops
// it, and Strike's exit charges no cooldown.
function cancelMeleeStrike(enemy) {
  if (enemy.stateMachine?.current === 'strike') {
    enemy.windupTimer = 0;
    enemy.stateMachine.transition(enemy, null, 'approach', 'charge took the turn');
  }
  if (enemy.state === 'windup' || enemy.state === 'attack') {
    enemy.state = 'chase';
    enemy.windupTimer = 0;
  }
}

export const ChargeMechanic = {
  isEnabled(enemy) {
    return enemy.data.chargeMechanic?.enabled === true;
  },

  init(enemy) {
    const cfg = enemy.data.chargeMechanic;
    enemy.chargeTimer = cfg.initialDelay ?? 0.6;
    enemy.chargeWindupTimer = 0;
    enemy.chargeDurationTimer = 0;
    enemy.chargeDir = { x: 0, y: 0 };
    enemy.chargeState = 'idle';
    enemy.chargeStunTimer = 0;
    enemy.chargeHasHit = false;
    enemy.chargeLastDeflector = null;
    enemy.chargeLinePos = null; // position last frame while charging — see leftChargeLine
  },

  update(enemy, ctx) {
    const cfg = enemy.data.chargeMechanic;
    if (!cfg?.enabled) return;
    const { deltaTime, distance, effectiveVisionLength, onScreen } = ctx;

    // Wet/goo block charging entirely — a soaked or slimed boar can't get
    // traction. Off-screen joins the same abort: charging is a continuous
    // dash, not a single precomputed landing point (unlike Leap), so it can
    // close the last stretch to the player between one off-screen frame and
    // the next — the windup was the player's only chance to see it coming,
    // so losing the frame mid-charge is just as unfair as losing it mid-windup.
    // Pinned (Trident/Snare) joins the same abort — critically, this must run
    // BEFORE the 'charging' branch below sets velocity directly to chargeSpeed;
    // PhysicsSystem's pin-break check (spd > 80) can't tell that speed apart
    // from a real incoming knockback, so a mid-charge boar was snapping its own
    // snare/pin every tick (bug: "boar breaks out of snare"). Abort first.
    // Abort an in-progress windup/charge and pay the full cooldown.
    if (enemy.isWet() || enemy.isGooey() || enemy.isPinned() || !onScreen) {
      this.interrupt(enemy);
    }

    if (enemy.chargeState === 'stunned') {
      enemy.chargeStunTimer -= deltaTime;
      enemy.targetVelocity.vx = 0;
      enemy.targetVelocity.vy = 0;
      enemy.velocity.vx = 0;
      enemy.velocity.vy = 0;
      if (enemy.chargeStunTimer <= 0) enemy.chargeState = 'idle';
    } else if (enemy.chargeState === 'windup') {
      enemy.chargeWindupTimer -= deltaTime;
      enemy.targetVelocity.vx = 0;
      enemy.targetVelocity.vy = 0;
      enemy.velocity.vx = 0;
      enemy.velocity.vy = 0;
      cancelMeleeStrike(enemy);
      if (enemy.chargeWindupTimer <= 0) {
        enemy.chargeState = 'charging';
        enemy.chargeDurationTimer = cfg.chargeDuration;
        enemy.chargeHasHit = false;
        const cdx = enemy.target.position.x - enemy.position.x;
        const cdy = enemy.target.position.y - enemy.position.y;
        // A dizzy charger veers off its line like every other dizzy attack
        // (_dizzyAngleOffset is 0 when not dizzy). Speed stays full: a slowed
        // charge would trip the wall-stun heuristic in EnemyUpdateSystem.
        const ca = Math.atan2(cdy, cdx) + enemy._dizzyAngleOffset();
        enemy.chargeDir = { x: Math.cos(ca), y: Math.sin(ca) };
        // Burst directly to top speed — bypass the acceleration ramp so the
        // 0.5s charge actually covers ground rather than spending most of it
        // accelerating.
        enemy.velocity.vx = enemy.chargeDir.x * cfg.chargeSpeed;
        enemy.velocity.vy = enemy.chargeDir.y * cfg.chargeSpeed;
        enemy.chargeLinePos = { x: enemy.position.x, y: enemy.position.y };
      }
    } else if (enemy.chargeState === 'charging') {
      enemy.chargeDurationTimer -= deltaTime;
      if (leftChargeLine(enemy)) {
        this.stun(enemy);
        enemy.targetVelocity.vx = 0;
        enemy.targetVelocity.vy = 0;
        return;
      }
      enemy.chargeLinePos = { x: enemy.position.x, y: enemy.position.y };
      // Reflector interaction (Tortoise): rolling through a BoulderSystem
      // deflector triangle bends the charge off its elbow, same as a rolling
      // boulder (BoulderSystem.js update(), the edge-triggered pattern this
      // mirrors). chargeDir is a unit vector and deflectVelocity preserves
      // input magnitude, so the result is already unit-length.
      if (cfg.deflectable && enemy.game?.boulderSystem) {
        const cx = enemy.position.x + (enemy.width ?? GRID.CELL_SIZE) / 2;
        const cy = enemy.position.y + (enemy.height ?? GRID.CELL_SIZE) / 2;
        const deflector = enemy.game.boulderSystem.findDeflectorAt(cx, cy);
        if (deflector) {
          if (enemy.chargeLastDeflector !== deflector) {
            enemy.chargeLastDeflector = deflector;
            const out = enemy.game.boulderSystem.deflectVelocity(
              deflector.data.deflectorElbow, enemy.chargeDir.x, enemy.chargeDir.y);
            if (out) enemy.chargeDir = { x: out.vx, y: out.vy };
          }
        } else {
          enemy.chargeLastDeflector = null;
        }
      }
      if (rammedTree(enemy)) {
        this.stun(enemy);
        enemy.targetVelocity.vx = 0;
        enemy.targetVelocity.vy = 0;
        return;
      }
      // Hold the dash at full speed for its whole duration, not just the
      // launch frame. Left to the acceleration blend, friction bled a heavy
      // charger (Goblin Brute, acceleration 70) from 130 to 55 px/s inside the
      // dash, so it covered a quarter of the line its telegraph drew. Walls
      // still end it: PhysicsSystem zeroes the blocked velocity after this,
      // and EnemyUpdateSystem's speed-drop check reads that as the wall stun.
      enemy.targetVelocity.vx = enemy.chargeDir.x * cfg.chargeSpeed;
      enemy.targetVelocity.vy = enemy.chargeDir.y * cfg.chargeSpeed;
      enemy.velocity.vx = enemy.targetVelocity.vx;
      enemy.velocity.vy = enemy.targetVelocity.vy;
      cancelMeleeStrike(enemy);
      if (enemy.chargeDurationTimer <= 0) {
        enemy.chargeState = 'idle';
        enemy.chargeTimer = cooldownFor(enemy, cfg);
      }
    } else {
      // idle — count down to next charge whenever a target is engaged
      const engaged = enemy.state !== 'idle' || enemy.aggroMemoryActive || enemy.enraged;
      if (engaged) enemy.chargeTimer -= deltaTime;
      // A shelled enemy is already mid-response (ShellFormMechanic owns that
      // window — for the Tortoise it ends in a shell launch). Starting an
      // autonomous windup from inside the shell would fight it.
      if (enemy.chargeTimer <= 0
          && distance < cfg.chargeRange
          && enemy.target
          && !enemy.isStunned()
          && !enemy.isFrozen()
          && !enemy.isWet()
          && !enemy.isGooey()
          && !enemy.isPinned()
          && !enemy.inShellForm
          // A chief holding back behind his pack (LeaderFollowerMechanic)
          // doesn't Bash until it has thinned.
          && !enemy.holdingBack
          // A parry winding up or open plays out first; the charge is what
          // follows it (ParryMechanic: parry, windup, jab).
          && !enemy.parryActive
          && !enemy.parryWindupActive
          && onScreen
          && enemy.hasVision(enemy.position, enemy.target.position, effectiveVisionLength, { ignoreCone: true })
          && commitAttack(enemy)) {
        enemy.chargeState = 'windup';
        enemy.chargeWindupTimer = cfg.chargeWindup;
        cancelMeleeStrike(enemy);
        playChargeWindupSound(enemy);
      }
    }
  },

  /**
   * End the charge in a wall stun: the charger stops dead, reels for
   * `wallStunDuration`, and pays its cooldown. Shared by every collision that
   * ends a charge against something immovable — walls (EnemyUpdateSystem's
   * speed-drop check), a Deflect guard, and tree trunks.
   */
  stun(enemy) {
    const cfg = enemy.data.chargeMechanic;
    enemy.chargeState = 'stunned';
    playChargeWallSound(enemy);
    enemy.chargeDurationTimer = 0;
    enemy.chargeStunTimer = cfg.wallStunDuration;
    enemy.velocity.vx = 0;
    enemy.velocity.vy = 0;
    enemy.chargeTimer = cfg.cooldown;
  },

  /**
   * Cancel an in-progress windup/charge and pay the full cooldown. Every
   * interruption — knockback, stun, freeze, zap, sleep, plus the traction
   * aborts above — goes through here, so the enemy moves on to its other
   * attack (melee) instead of resuming the frozen windup or re-arming the
   * same charge the moment it recovers. No-op when idle or wall-stunned.
   */
  interrupt(enemy) {
    const cfg = enemy.data?.chargeMechanic;
    if (!cfg?.enabled) return;
    if (enemy.chargeState !== 'windup' && enemy.chargeState !== 'charging') return;
    enemy.chargeState = 'idle';
    enemy.chargeWindupTimer = 0;
    enemy.chargeTimer = cooldownFor(enemy, cfg);
  },

  /**
   * The other half of the alternation: an interrupted melee swing hands the
   * next turn to the charge (it fires as soon as its own range/vision gates
   * pass) rather than letting the enemy re-swing straight away.
   */
  onMeleeInterrupted(enemy) {
    const cfg = enemy.data?.chargeMechanic;
    if (cfg?.enabled && enemy.chargeState === 'idle') enemy.chargeTimer = 0;
  }
};
