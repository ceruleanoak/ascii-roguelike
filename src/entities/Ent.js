import { Enemy } from './Enemy.js';
import { GRID, PHYSICS } from '../game/GameConfig.js';

// ─── Tuning ─────────────────────────────────────────────────────────────────
// Real seconds and cells. Enemies are ticked on the enemy clock
// (dt × ENEMY_TIMER_RATE); update() converts once at its boundary.

// Standing still after a step, before it picks the next one.
const REST_TIME = 0.55;
// The leg comes up and the landing spot shows. Nothing stops it from here.
const LIFT_TIME = 0.75;
// The step itself.
const STEP_TIME = 0.45;
// The longest step it takes.
const STRIDE = GRID.CELL_SIZE * 6;
// How high the body rises mid-step.
const STEP_LIFT = GRID.CELL_SIZE * 0.9;
// It shrugs at most this often, so a stream of hits doesn't bury it in zeros.
const SHRUG_INTERVAL = 0.4;

const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2);

/**
 * The Ent: the Forest's answer to an Axe or a fire (ForestSystem). It walks at
 * the player in large, delayed steps, and the ground shakes where each one
 * lands. No hit, status or push interrupts a step, and only fire hurts it.
 *
 * A bespoke Enemy subclass on the room's roster, like the Chained: its own
 * update() replaces the Enemy AI, and its steps move it, never its velocity.
 * The landing (damage and shockwave) is the shared Leap Attack landing in
 * EnemyUpdateSystem, and the landing spot is the shared leap telegraph.
 */
export class Ent extends Enemy {
  constructor(x, y, depth) {
    super('2', x, y, depth);
    this.companionsLeaveAlone = true;
    this.staysInRoom = true;    // no exit despawn when a step lands by a door
    // Burn is the one status that takes. Per instance: the registry's entry
    // stays as authored.
    this.elementalAffinity = {
      ...this.elementalAffinity,
      statusImmunity: Object.keys(this.statusEffects).filter(effect => effect !== 'burn'),
    };
    this.uncounted = true;      // never holds the exits: walking out is an answer
    this.stride = 'rest';       // rest | lift | step
    this.strideTime = 0;        // real seconds into it
    this.stepFrom = null;       // body corner, world px
    this.stepTo = null;
    this.shrugTimer = 0;
  }

  /** World px of the middle of its body. */
  bodyCenter(corner = this.position) {
    const half = (this.data.bodyCells * GRID.CELL_SIZE) / 2;
    return { x: corner.x + half, y: corner.y + half };
  }

  // ── Steps ─────────────────────────────────────────────────────────────────

  /** Where the next step puts the body's corner: at the target, a stride at most. */
  _chooseStep() {
    const C = GRID.CELL_SIZE;
    const from = { x: this.position.x, y: this.position.y };
    const center = this.bodyCenter();
    const goal = this.target?.position
      ? { x: this.target.position.x + C / 2, y: this.target.position.y + C / 2 }
      : center;
    const dx = goal.x - center.x;
    const dy = goal.y - center.y;
    const dist = Math.hypot(dx, dy);
    const k = dist > STRIDE ? STRIDE / dist : 1;
    const span = this.data.bodyCells;
    const clamp = (v, cells) => Math.max(C, Math.min((cells - 1 - span) * C, v));
    this.stepFrom = from;
    this.stepTo = {
      x: clamp(from.x + dx * k, GRID.COLS),
      y: clamp(from.y + dy * k, GRID.ROWS),
    };
  }

  _enter(stride) {
    this.stride = stride;
    this.strideTime = 0;
  }

  /** Advances the walk by `dt` real seconds. True on the tick a step lands. */
  _walk(dt) {
    this.strideTime += dt;
    if (this.stride === 'rest') {
      if (this.strideTime >= REST_TIME) {
        this._chooseStep();
        this._enter('lift');
        const aim = this.bodyCenter(this.stepTo);
        // The shared leap telegraph reads these (LungeTelegraphDraw.js), as the
        // corner of the cell the step is centred on.
        this.leapTargetX = aim.x - GRID.CELL_SIZE / 2;
        this.leapTargetY = aim.y - GRID.CELL_SIZE / 2;
        this.leapWindupDuration = LIFT_TIME;
        this.leapWindupTimer = LIFT_TIME;
        this.leapWindupActive = true;
      }
      return false;
    }
    if (this.stride === 'lift') {
      this.leapWindupTimer = Math.max(0, LIFT_TIME - this.strideTime);
      if (this.strideTime >= LIFT_TIME) {
        this.leapWindupActive = false;
        this._enter('step');
      }
      return false;
    }
    const t = Math.min(1, this.strideTime / STEP_TIME);
    const k = ease(t);
    this.position.x = this.stepFrom.x + (this.stepTo.x - this.stepFrom.x) * k;
    this.position.y = this.stepFrom.y + (this.stepTo.y - this.stepFrom.y) * k;
    this.jumpArcLift = Math.sin(Math.PI * t) * STEP_LIFT;
    if (t < 1) return false;
    this.jumpArcLift = 0;
    this._enter('rest');
    return true;
  }

  // ── Core update (replaces the Enemy AI) ───────────────────────────────────
  update(deltaTime) {
    if (this.invulnerabilityTimer > 0) {
      this.invulnerabilityTimer = Math.max(0, this.invulnerabilityTimer - deltaTime);
    }
    this.dotBlinkTimer += deltaTime;
    const dotDamage = this.updateStatusEffects(deltaTime);
    const dt = deltaTime / PHYSICS.ENEMY_TIMER_RATE;

    // Only its own steps move it.
    this.targetVelocity.vx = 0;
    this.targetVelocity.vy = 0;
    this.velocity.vx = 0;
    this.velocity.vy = 0;

    this.shrugTimer = Math.max(0, this.shrugTimer - dt);
    if (this.hp <= 0 || !this._walk(dt)) return { dotDamage };

    const at = this.bodyCenter();
    return {
      dotDamage,
      shouldLeapLand: true,
      leapLandData: { x: at.x, y: at.y, cfg: this.data.leapAttack, plane: this.plane ?? 0, pool: null },
    };
  }

  /** Its steps are its only attack. */
  canAttack() { return false; }

  /** Every hit lands for 0 unless it is fire (`opts.fire`, CombatSystem). */
  takeDamage(amount, attackId = null, opts = {}) {
    if (opts?.fire) return super.takeDamage(amount, attackId, opts);
    if (this.shrugTimer > 0) return false;
    this.shrugTimer = SHRUG_INTERVAL;
    return { damaged: true, actualDamage: 0 };
  }
}
