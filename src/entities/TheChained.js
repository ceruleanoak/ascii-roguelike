import { Enemy } from './Enemy.js';
import { GRID, PHYSICS } from '../game/GameConfig.js';

// ─── Tuning ─────────────────────────────────────────────────────────────────
// Every constant below is authored in REAL seconds and in cells. The Chained
// rides floor.enemies like the Hoardmaw, so DungeonSystem's interior loop
// drives it on the enemy clock (dt × ENEMY_TIMER_RATE); update() converts once
// at its boundary ([clock-mismatch], known-bugs.md).
//
// Proposed values (claudedocs/dungeon-boss-red.md, build plan): the harp alone
// kills it in about 60 seconds. The harp does 1 damage a phrase, a phrase
// every 3 seconds, so 20 HP.
export const CHAINED_MAX_HP = 20;

// The face, in cells. Its hitbox is the face alone: the arms aren't struck.
export const FACE_COLS = 9;
export const FACE_ROWS = 5;

// Where each shoulder sits from the face's middle, in cells (x is for the
// right arm; the left mirrors it).
const SHOULDER = { x: 5, y: -1 };
// Where a fist hangs when it isn't swinging, from its shoulder.
const FIST_REST = { x: 1.5, y: 2.5 };
// Where it hangs once its chain is broken: straight down, still.
const FIST_LIMP = { x: 0.6, y: 3.4 };
// How far a fist can get from its shoulder.
export const ARM_REACH = 6.5;
// How far a fist can get from the staple its chain is driven into: just far
// enough to cross the face, so there is no safe spot beside it.
export const CHAIN_LENGTH = 12;

// How far the body can strain from where it is bound, in cells. Barely north:
// with the arms' reach that keeps the Vault's top five rows out of every
// swing, so a player who stands back by the way in can watch it die.
const STRAIN = { left: 1.25, right: 1.25, up: 0.5, down: 0.5 };

// Slow, weighted steps (ratified).
const STEP_INTERVAL = 1.6;  // seconds between steps
const STEP_TIME     = 0.45; // seconds a step takes to land
const STEP_LENGTH   = 0.6;  // cells

// The swings. Each arm winds up, sweeps and recovers; the arms take turns.
const SWING_INTERVAL = 1.5;  // seconds from one swing's start to the next
const WINDUP_TIME    = 0.55; // the fist hauled up and back: the tell
const SWEEP_TIME     = 0.22;
const RECOVER_TIME   = 0.6;
const WINDUP_LIFT    = 2.2;  // cells up and back from the shoulder
// Wild: the strike lands within this of what it aimed at, and the sweep bows
// out to either side by up to this.
const AIM_SCATTER    = 0.8;  // cells
const SWEEP_BOW      = 2.2;  // cells
// A sweeping fist hurts the player within this of its middle.
export const FIST_HIT_RADIUS = GRID.CELL_SIZE * 1.1;
export const SWING_DAMAGE    = 2;

const HIT_FLASH_TIME = 0.12;

// ── The pure ending (every chain broken) ────────────────────────────────────
// It sinks and waits while the Attuned plays at the player, then rises, takes
// the harp overhead in both arms and holds it until it breaks apart (user,
// 2026-12-27). Proposed values: the Turned window is 20 seconds.
export const TURNED_TIME = 20;
const SINK_TIME   = 1.2;
const SINK_DEPTH  = 1.0;  // cells the whole body settles
const RISE_TIME   = 1.0;
const SEIZE_TIME  = 0.7;  // the arms go up and take the harp
export const HOLD_TIME = 2.4; // held overhead, until it breaks
const HOLD_ABOVE  = 1.8;  // cells above the face's top edge
const HOLD_GRIP   = { from: 1.0, to: 0.45 }; // cells each fist is from the harp, closing
const HOLD_SHAKE  = 0.1;  // cells the fists tremble as they crush
const ARMS_RAISED = { x: 1.2, y: -2.5 }; // from each shoulder, reaching up

const CHAINED_DATA = {
  char: '₪', // internal placeholder only: TheChainedRenderer draws the body
  name: 'The Chained',
  hp: CHAINED_MAX_HP,
  speed: 0,
  damage: SWING_DAMAGE,
  attackRange: Infinity,
  aggroRange: Infinity,
  attackCooldown: 999,
  attackWindup: 0,
  attackType: 'melee',
  decisionInterval: 0.1,
  color: '#c25a3c',
  drops: [],
  sfx: { hit: 'boss_hit', death: 'boss_defeat' },
};

const easeInOut = t => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** `p` pulled back to within `r` of `c`. */
function withinOf(p, c, r) {
  const dx = p.x - c.x, dy = p.y - c.y;
  const d = Math.hypot(dx, dy);
  return d <= r ? p : { x: c.x + (dx / d) * r, y: c.y + (dy / d) * r };
}

/**
 * The Chained: Red's Dungeon Boss (GLOSSARY.md; claudedocs/dungeon-boss-red.md).
 *
 * It looks like the boss, and it is bound: a grotesque face and two massive
 * arms, each chained to the Vault's wall. It strains toward the Attuned with
 * slow, weighted steps and swings wildly at it. Every swing is aimed at the
 * harp, never the player. On the player's shoulder that looks the same, and
 * a player standing in the way is hurt; when the harp flies off to play, the
 * swings follow it.
 *
 * One phase. The harp's music and the player's hits both hurt it, and nothing
 * about it changes shape as its HP falls: the fight reads as heading for the
 * bad ending.
 *
 * Shape follows the Hoardmaw: a bespoke Enemy subclass on the floor roster,
 * position is the face's middle, the renderer only reads. TheChainedSystem
 * sets `quarry` each tick and resolves the swings against the player.
 */
export class TheChained extends Enemy {
  constructor(x, y, staples) {
    super('?', x, y, 0);

    // Per-instance clone: nothing is written back into a shared registry.
    this.data = { ...CHAINED_DATA, sfx: { ...CHAINED_DATA.sfx } };
    this.char = CHAINED_DATA.char;
    this.hp = CHAINED_MAX_HP;
    this.maxHp = CHAINED_MAX_HP;
    this.color = CHAINED_DATA.color;
    this.baseColor = CHAINED_DATA.color;
    this.isBossEntity = true;
    this.state = 'boss';
    // The player's real companions don't attack it (companionTargets.js).
    this.companionsLeaveAlone = true;

    // Where it is bound: the strain box is measured from here.
    this.boundAt = { x, y };
    // Cells the whole body has settled (the pure ending's sink). Read by
    // offsetPx, so it is set before anything below asks where a fist is.
    this.sink = 0;
    // The point it swings at: the harp, or the player when no harp came
    // (TheChainedSystem). World px.
    this.quarry = { x, y: y - GRID.CELL_SIZE * 6 };

    // ── Steps ───────────────────────────────────────────────────────────────
    this.stepTimer = STEP_INTERVAL;
    this.step = null;             // { from, to, t } while a step is under way
    this.straining = false;       // the last step hit the end of the chains
    this.stepLanded = false;      // signal: a foot came down this tick

    // ── Arms ────────────────────────────────────────────────────────────────
    // side -1 is the left arm, 1 the right. Each is chained to a staple in the
    // wall on its own side (world px, fixed at spawn).
    this.arms = [-1, 1].map(side => ({
      side,
      staple: side < 0 ? staples.left : staples.right,
      fist: null,                 // world px, set below
      state: 'rest',              // rest | windup | sweep | recover | limp
      broken: false,              // its chain is broken: it hangs still
      t: 0,                       // seconds into the state
      from: null, to: null, bow: null, // the current move's path
      landed: false,              // this sweep already hurt the player
    }));
    for (const arm of this.arms) arm.fist = this.restFist(arm);
    this.swingTimer = SWING_INTERVAL;
    this.nextArm = 0;
    this.swungAt = null;          // signal: { x, y } a sweep began this tick

    // ── Ending ──────────────────────────────────────────────────────────────
    // null while it fights; then sinking | waiting | rising | seizing |
    // holding | done once every chain is broken.
    this.ending = null;
    this.endingTimer = 0;
    this.endingBeat = null;       // signal: 'turned' | 'seize' | 'broke', one tick

    this.hitFlash = 0;
    this.hasTakenDamage = false;  // gates the HP bar (Turtle precedent)
    this.defeated = false;
  }

  // ── Geometry ──────────────────────────────────────────────────────────────

  /** World px of a point `dx, dy` cells from the face's middle. */
  offsetPx(dx, dy) {
    const C = GRID.CELL_SIZE;
    return { x: this.position.x + dx * C, y: this.position.y + (dy + this.sink) * C };
  }

  /** Where it holds the Attuned: overhead, above the middle of the face. */
  holdPoint() {
    return this.offsetPx(0, -(FACE_ROWS / 2 + HOLD_ABOVE));
  }

  /** True from the moment the last chain breaks: it no longer fights. */
  isEnding() {
    return this.ending !== null;
  }

  /** Middle of face cell (row, col), indexed from the face's top-left. */
  glyphAt(row, col) {
    return this.offsetPx(col - (FACE_COLS - 1) / 2, row - (FACE_ROWS - 1) / 2);
  }

  shoulder(arm) { return this.offsetPx(arm.side * SHOULDER.x, SHOULDER.y); }

  restFist(arm) {
    const s = this.shoulder(arm);
    const C = GRID.CELL_SIZE;
    return { x: s.x + arm.side * FIST_REST.x * C, y: s.y + FIST_REST.y * C };
  }

  limpFist(arm) {
    const s = this.shoulder(arm);
    const C = GRID.CELL_SIZE;
    return { x: s.x + arm.side * FIST_LIMP.x * C, y: s.y + FIST_LIMP.y * C };
  }

  /**
   * The Cinder Hammer broke this arm's chain at its staple: the arm drops and
   * hangs still from now on, mid-swing or not. What breaking both chains
   * leads to is slice 4 (claudedocs/dungeon-boss-red.md).
   */
  breakChain(arm) {
    if (arm.broken) return;
    arm.broken = true;
    this._move(arm, 'limp', this.limpFist(arm));
  }

  /** True once every chain is broken. */
  unchained() {
    return this.arms.every(arm => arm.broken);
  }

  /** Where a fist can actually get: within its arm's reach and its chain's. */
  reachable(arm, p) {
    const C = GRID.CELL_SIZE;
    let q = p;
    for (let i = 0; i < 3; i++) {
      q = withinOf(q, this.shoulder(arm), ARM_REACH * C);
      if (!arm.broken) q = withinOf(q, arm.staple, CHAIN_LENGTH * C);
    }
    return q;
  }

  /** True while the chain runs straight from staple to wrist. */
  chainTaut(arm) {
    if (arm.broken) return false;
    const d = Math.hypot(arm.fist.x - arm.staple.x, arm.fist.y - arm.staple.y);
    return d >= CHAIN_LENGTH * GRID.CELL_SIZE * 0.97;
  }

  /**
   * The face's rect. Enemy.getHitbox() takes position as a top-left corner
   * and returns one cell; this body's position is its middle, so it publishes
   * its real extent, as the Hoardmaw and LakeBoss do.
   */
  getHitbox() {
    const C = GRID.CELL_SIZE;
    const top = this.offsetPx(0, -FACE_ROWS / 2);
    return {
      x: this.position.x - (FACE_COLS * C) / 2,
      y: top.y,
      width: FACE_COLS * C,
      height: FACE_ROWS * C,
    };
  }

  /** The fists mid-sweep that haven't hurt the player yet. */
  sweepingFists() {
    return this.arms.filter(arm => arm.state === 'sweep' && !arm.landed);
  }

  // ── Core update (replaces Enemy AI) ───────────────────────────────────────
  update(deltaTime) {
    // Clock boundary: base bookkeeping keeps the enemy clock, everything
    // bespoke reads real seconds (`dt`). One conversion, one place.
    if (this.invulnerabilityTimer > 0) {
      this.invulnerabilityTimer = Math.max(0, this.invulnerabilityTimer - deltaTime);
    }
    this.dotBlinkTimer += deltaTime;
    const dotDamageEvents = this.updateStatusEffects(deltaTime);
    const dt = deltaTime / PHYSICS.ENEMY_TIMER_RATE;

    // It moves only by its own steps: PhysicsSystem must never drift it.
    this.targetVelocity.vx = 0;
    this.targetVelocity.vy = 0;
    this.velocity.vx = 0;
    this.velocity.vy = 0;

    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.stepLanded = false;
    this.swungAt = null;
    this.endingBeat = null;
    if (this.defeated) return { dotDamage: dotDamageEvents };

    if (!this.ending && this.unchained()) this._beginEnding();
    if (this.ending) {
      this._tickEnding(dt);
      return { dotDamage: dotDamageEvents };
    }
    this._tickStep(dt);
    this._tickArms(dt);
    return { dotDamage: dotDamageEvents };
  }

  /** A slow step toward the quarry, as far as the chains allow. */
  _tickStep(dt) {
    const C = GRID.CELL_SIZE;
    if (this.step) {
      this.step.t = Math.min(1, this.step.t + dt / STEP_TIME);
      const p = lerp(this.step.from, this.step.to, easeInOut(this.step.t));
      this.position.x = p.x;
      this.position.y = p.y;
      if (this.step.t >= 1) {
        this.step = null;
        this.stepLanded = true;
      }
      return;
    }
    this.stepTimer -= dt;
    if (this.stepTimer > 0) return;
    this.stepTimer = STEP_INTERVAL;

    const dx = this.quarry.x - this.position.x;
    const dy = this.quarry.y - this.position.y;
    const d = Math.hypot(dx, dy) || 1;
    const want = {
      x: this.position.x + (dx / d) * STEP_LENGTH * C,
      y: this.position.y + (dy / d) * STEP_LENGTH * C,
    };
    const b = this.boundAt;
    const to = {
      x: Math.max(b.x - STRAIN.left * C, Math.min(b.x + STRAIN.right * C, want.x)),
      y: Math.max(b.y - STRAIN.up * C, Math.min(b.y + STRAIN.down * C, want.y)),
    };
    this.straining = Math.hypot(to.x - want.x, to.y - want.y) > 0.5;
    if (Math.hypot(to.x - this.position.x, to.y - this.position.y) < 0.5) return;
    this.step = { from: { x: this.position.x, y: this.position.y }, to, t: 0 };
  }

  /** The arms take turns: wind up, sweep at the quarry, recover. */
  _tickArms(dt) {
    this.swingTimer -= dt;
    if (this.swingTimer <= 0) {
      // The arm nearer the quarry swings, unless it is still busy; then the
      // other one does. Wild, but never with both at once.
      const near = this.arms.slice().sort((a, b) => this._toQuarry(a) - this._toQuarry(b));
      const arm = near.find(a => a.state === 'rest' && !a.broken);
      if (arm) {
        this._move(arm, 'windup', this._windupPoint(arm));
        this.swingTimer = SWING_INTERVAL;
      }
    }

    for (const arm of this.arms) {
      arm.t += dt;
      switch (arm.state) {
        case 'rest':
          // Hanging, but moving with the body as it steps.
          arm.fist = this.restFist(arm);
          break;
        case 'windup':
          arm.fist = lerp(arm.from, arm.to, easeInOut(Math.min(1, arm.t / WINDUP_TIME)));
          if (arm.t >= WINDUP_TIME) this._sweep(arm);
          break;
        case 'sweep': {
          // A bowed path: the strike comes round, not straight in.
          const t = Math.min(1, arm.t / SWEEP_TIME);
          const a = lerp(arm.from, arm.bow, t);
          const b = lerp(arm.bow, arm.to, t);
          arm.fist = this.reachable(arm, lerp(a, b, t));
          if (arm.t >= SWEEP_TIME) this._move(arm, 'recover', this.restFist(arm));
          break;
        }
        case 'limp':
          // Dropping, then hanging still under the shoulder as the body steps.
          arm.to = this.limpFist(arm);
          arm.fist = lerp(arm.from, arm.to, easeInOut(Math.min(1, arm.t / RECOVER_TIME)));
          break;
        case 'recover':
          arm.to = this.restFist(arm);
          arm.fist = lerp(arm.from, arm.to, easeInOut(Math.min(1, arm.t / RECOVER_TIME)));
          if (arm.t >= RECOVER_TIME) arm.state = 'rest';
          break;
      }
    }
  }

  // ── The pure ending ───────────────────────────────────────────────────────

  _beginEnding() {
    this.ending = 'sinking';
    this.endingTimer = 0;
    this.step = null;
    for (const arm of this.arms) this._move(arm, 'limp', this.limpFist(arm));
  }

  _tickEnding(dt) {
    this.endingTimer += dt;
    const t = this.endingTimer;
    const C = GRID.CELL_SIZE;
    for (const arm of this.arms) arm.t += dt;
    switch (this.ending) {
      case 'sinking':
        this.sink = SINK_DEPTH * easeInOut(Math.min(1, t / SINK_TIME));
        this._hangArms();
        if (t >= SINK_TIME) this._endingTo('waiting', 'turned');
        break;
      case 'waiting':
        this._hangArms();
        if (t >= TURNED_TIME) {
          this._endingTo('rising');
          for (const arm of this.arms) this._move(arm, 'raise', this._raisedFist(arm));
        }
        break;
      case 'rising': {
        const k = easeInOut(Math.min(1, t / RISE_TIME));
        this.sink = SINK_DEPTH * (1 - k);
        for (const arm of this.arms) {
          arm.to = this._raisedFist(arm);
          arm.fist = lerp(arm.from, arm.to, k);
        }
        if (t >= RISE_TIME) {
          this._endingTo('seizing', 'seize');
          for (const arm of this.arms) this._move(arm, 'grip', this._gripFist(arm, HOLD_GRIP.from));
        }
        break;
      }
      case 'seizing': {
        const k = easeInOut(Math.min(1, t / SEIZE_TIME));
        for (const arm of this.arms) arm.fist = lerp(arm.from, this._gripFist(arm, HOLD_GRIP.from), k);
        if (t >= SEIZE_TIME) this._endingTo('holding');
        break;
      }
      case 'holding': {
        // Closing on it, harder and harder, until it breaks apart.
        const k = Math.min(1, t / HOLD_TIME);
        const grip = HOLD_GRIP.from + (HOLD_GRIP.to - HOLD_GRIP.from) * k;
        for (const arm of this.arms) {
          const f = this._gripFist(arm, grip);
          const shake = Math.sin(t * 47 + arm.side) * HOLD_SHAKE * C * k;
          arm.fist = { x: f.x + shake, y: f.y - shake * 0.5 };
        }
        if (t >= HOLD_TIME) {
          this._endingTo('done', 'broke');
          for (const arm of this.arms) this._move(arm, 'limp', this.limpFist(arm));
        }
        break;
      }
      case 'done':
        this._hangArms();
        break;
    }
  }

  _endingTo(state, beat = null) {
    this.ending = state;
    this.endingTimer = 0;
    if (beat) this.endingBeat = beat;
  }

  /** Both arms dropping to, then hanging at, their limp pose. */
  _hangArms() {
    for (const arm of this.arms) {
      arm.to = this.limpFist(arm);
      arm.fist = lerp(arm.from, arm.to, easeInOut(Math.min(1, arm.t / RECOVER_TIME)));
    }
  }

  _raisedFist(arm) {
    const s = this.shoulder(arm);
    const C = GRID.CELL_SIZE;
    return { x: s.x + arm.side * ARMS_RAISED.x * C, y: s.y + ARMS_RAISED.y * C };
  }

  /** Each fist at the harp's side, `gap` cells off it. */
  _gripFist(arm, gap) {
    const h = this.holdPoint();
    const C = GRID.CELL_SIZE;
    return { x: h.x + arm.side * gap * C, y: h.y + C * 0.9 };
  }

  _toQuarry(arm) {
    const s = this.shoulder(arm);
    return Math.hypot(this.quarry.x - s.x, this.quarry.y - s.y);
  }

  _move(arm, state, to) {
    arm.state = state;
    arm.t = 0;
    arm.from = { x: arm.fist.x, y: arm.fist.y };
    arm.to = to;
  }

  /** Hauled up and back, away from the quarry: the tell before every swing. */
  _windupPoint(arm) {
    const C = GRID.CELL_SIZE;
    const s = this.shoulder(arm);
    const dx = this.quarry.x - s.x, dy = this.quarry.y - s.y;
    const d = Math.hypot(dx, dy) || 1;
    return this.reachable(arm, {
      x: s.x - (dx / d) * WINDUP_LIFT * C * 0.6 + arm.side * C,
      y: s.y - WINDUP_LIFT * C,
    });
  }

  _sweep(arm) {
    const C = GRID.CELL_SIZE;
    const scatter = () => (Math.random() * 2 - 1) * AIM_SCATTER * C;
    const aim = { x: this.quarry.x + scatter(), y: this.quarry.y + scatter() };
    this._move(arm, 'sweep', this.reachable(arm, aim));
    arm.landed = false;
    // The bow: off the straight line, to one side or the other.
    const mid = lerp(arm.from, arm.to, 0.5);
    const dx = arm.to.x - arm.from.x, dy = arm.to.y - arm.from.y;
    const d = Math.hypot(dx, dy) || 1;
    const bow = (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.5) * SWEEP_BOW * C;
    arm.bow = { x: mid.x - (dy / d) * bow, y: mid.y + (dx / d) * bow };
    this.swungAt = { x: arm.to.x, y: arm.to.y };
  }

  // ── Damage ────────────────────────────────────────────────────────────────
  //
  // Signature matches Enemy.takeDamage(amount, attackId, opts). Every hit on
  // the face counts, located or not: the harp's music carries no hit point,
  // and the player's sword and the harp hurt it alike. One phase, no armor.
  takeDamage(amount, attackId = null, opts = {}) {
    // Unchained, it sinks and waits, and nothing touches it (Proposed).
    if (this.defeated || this.ending) return false;
    if (this.invulnerabilityTimer > 0) {
      const sameBurst = attackId !== null && attackId === this.lastHitAttackId;
      if (!sameBurst) return false;
    }
    if (!(amount > 0)) return false;
    this.lastHitAttackId = attackId;
    this.hp = Math.max(0, this.hp - amount);
    this.invulnerabilityTimer = 0.15;
    this.hasTakenDamage = true;
    this.hitFlash = HIT_FLASH_TIME;
    if (this.hp <= 0) this.markDefeated();
    return true;
  }

  markDefeated() {
    this.defeated = true;
  }
}
