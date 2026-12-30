import { GRID } from '../game/GameConfig.js';
import { DEATH_CAUSES } from '../data/deathCauses.js';
import { MAX_PIPS } from './StatusEffects.js';

/**
 * SpikeBallSystem — the iron Spike Balls the Storm Eye spits at the end of
 * every Gale. They are never destroyed, so the arena fills up as the fight
 * goes on.
 *
 * A ball hops in a low arc, bounces once or twice and rolls to rest. Wind
 * Fields blow it about; lightning or live water charges it, and a bolt also
 * throws it once at the player. Any melee blow (a Punch included) knocks it a
 * few cells away from the striker, and a ball the player knocked breaks the
 * Storm Eye's windup or attack. A Black Hole can break itself the same way, by
 * sucking a ball in from far enough: unhurt, but it shows what the balls do.
 *
 * Owned by BossSystem (`bossSystem.spikeBallSystem`), like WindFieldSystem.
 * The balls live on their room (`room.spikeBalls`), so they stay in the arena
 * after the Storm Eye dies and leave with it: no reset of their own.
 */

const CS = GRID.CELL_SIZE;

// Flight (real seconds, px)
const GRAVITY          = 400;
const BOUNCE           = 0.45;   // share of the falling speed a bounce gives back
const BOUNCE_GRIP      = 0.6;    // share of the ground speed a bounce keeps
const SETTLE_FALL      = 40;     // px/s: a slower fall stays on the ground
const GROUND_FRICTION  = 160;    // px/s²
const WIND_DRAG        = 1.5;    // per second, so a steady wind has a top speed
const WALL_BOUNCE      = 0.5;
const ROCK_HEIGHT      = 6;     // px: a ball flying higher clears a Mana Rock
const ROCK_CLEARANCE   = CS * 0.6;

// What sends one flying: ground speed and upward speed, px/s
const SPIT_LAUNCH      = { speed: 230, lift: 90 };
const KNOCK_LAUNCH     = { speed: 130, lift: 90 };   // a few cells
const LIGHTNING_LAUNCH = { speed: 220, lift: 90 };

// Contact
const PLAYER_HIT_RADIUS = CS * 0.7;
const BOSS_HIT_RADIUS   = CS * 1.4;
const STRIKE_BOX        = CS;        // what a melee hitbox has to touch
const HIT_COOLDOWN      = 0.5;       // also the striker's grace after a knock
const PLAYER_DAMAGE     = 1;
const PLAYER_KNOCKBACK  = 160;
const SWALLOW_SPEED       = 140;    // px/s: a Black Hole reeling a ball in faster than this chokes on it
const SWALLOW_REBOUND     = 0.4;    // share of that speed it comes back out with
const BOSS_DAMAGE         = 3;
const BOSS_DAMAGE_CHARGED = 6;

// Charge
const CHARGE_DURATION   = 4;
const CHARGE_STUN       = 1.5;       // zap seconds on the player

// Sound: balls pile up, so a landing stays well under a knock
const LAND_VOLUME       = 0.35;
const LAND_LOUD_FALL    = 90;        // px/s: this fall or a faster one is at full LAND_VOLUME

const IRON_COLOR = '#c4c9d4';

export class SpikeBallSystem {
  constructor(game) {
    this.game = game;
  }

  get balls() {
    return this.game.currentRoom?.spikeBalls ?? [];
  }

  // ── What sets a ball moving ────────────────────────────────────────────────

  /** The Gale's last shot: a new ball from (x, y) along `angle`. */
  spit(room, x, y, angle) {
    const ball = {
      x, y,                 // where it touches the ground (cell centre, px)
      z: 0,                 // height above it
      vx: 0, vy: 0, vz: 0,
      knockedByPlayer: false,
      lastBlow: null,       // the melee attack that last knocked it: one hit per swing
      playerCooldown: 0,
      charge: 0,            // seconds of current left
      seedsWater: false,    // a fresh charge spreads to the first water it touches
    };
    room.spikeBalls.push(ball);
    this._launch(ball, Math.cos(angle), Math.sin(angle), SPIT_LAUNCH);
    this.game.audioSystem?.playSFX?.('spike_ball_spit', 0.6);
  }

  /** A bolt landed (LightningStrikeSystem): charge what it hit, and throw it at the player. */
  onLightning(strike) {
    if ((strike.plane ?? 0) !== 0 || strike.hutPlane) return;
    const target = this._playerCenter();
    for (const ball of this.balls) {
      if (Math.hypot(ball.x - strike.x, ball.y - strike.y) > strike.radius + CS / 2) continue;
      this._charge(ball, true);
      this._launch(ball, target.x - ball.x, target.y - ball.y, LIGHTNING_LAUNCH);
      ball.knockedByPlayer = false;
    }
  }

  _launch(ball, dirX, dirY, { speed, lift }) {
    const d = Math.hypot(dirX, dirY);
    ball.vx = d > 0 ? dirX / d * speed : 0;
    ball.vy = d > 0 ? dirY / d * speed : speed;
    ball.vz = lift;
  }

  _charge(ball, seedsWater) {
    if (ball.charge <= 0) this.game.audioSystem?.playSFX?.('spike_ball_charge', 0.5);
    ball.charge = CHARGE_DURATION;
    if (seedsWater) ball.seedsWater = true;
  }

  // ── Per-frame ──────────────────────────────────────────────────────────────

  update(dt) {
    // An interior freezes the surface room, and the balls with it.
    if (this.balls.length === 0 || this.game.activeRoom !== this.game.currentRoom) return;
    for (const ball of this.balls) {
      ball.playerCooldown = Math.max(0, ball.playerCooldown - dt);
      ball.charge = Math.max(0, ball.charge - dt);
      if (ball.charge === 0) ball.seedsWater = false;
      this._takeBlows(ball);
      this._move(ball, dt);
      this._conduct(ball);
      this._touchStormEye(ball);
      this._touchPlayer(ball);
    }
  }

  /** Any melee blow knocks the ball away from whoever swung it. */
  _takeBlows(ball) {
    const combat = this.game.combatSystem;
    const box = {
      getHitbox: () => ({ x: ball.x - STRIKE_BOX / 2, y: ball.y - STRIKE_BOX / 2, width: STRIKE_BOX, height: STRIKE_BOX }),
    };
    for (const attack of combat.getMeleeAttacks()) {
      if (attack === ball.lastBlow || (attack.shooterPlane ?? 0) !== 0) continue;
      if (!combat.checkMeleeCollisionWithObject(attack, box)) continue;
      const striker = attack.owner?.position ? attack.owner : this.game.player;
      this._launch(ball,
        ball.x - (striker.position.x + CS / 2),
        ball.y - (striker.position.y + CS / 2), KNOCK_LAUNCH);
      ball.lastBlow = attack;
      ball.knockedByPlayer = striker === this.game.player;
      if (ball.knockedByPlayer) ball.playerCooldown = HIT_COOLDOWN;
      if (attack.electric) this._charge(ball, true);
      this.game.audioSystem?.playSFX?.('spike_ball_knock', 0.8);
      return;
    }
  }

  _move(ball, dt) {
    const airborne = ball.z > 0 || ball.vz > 0;
    // In the air the player's knock beats the wind, so a ball sent into the
    // Gale still reaches the eye. Once it rolls, the wind has it again.
    if (!(airborne && ball.knockedByPlayer)) {
      const { fx, fy } = this.game.bossSystem.windFieldSystem.forceAt(ball.x, ball.y);
      ball.vx += fx * dt;
      ball.vy += fy * dt;
    }
    const drag = Math.max(0, 1 - WIND_DRAG * dt);
    ball.vx *= drag;
    ball.vy *= drag;

    if (airborne) {
      ball.vz -= GRAVITY * dt;
      ball.z += ball.vz * dt;
      if (ball.z <= 0) this._land(ball);
    } else {
      const speed = Math.hypot(ball.vx, ball.vy);
      const kept = speed > 0 ? Math.max(0, speed - GROUND_FRICTION * dt) / speed : 0;
      ball.vx *= kept;
      ball.vy *= kept;
      // At rest, the player's knock is spent.
      if (kept === 0) ball.knockedByPlayer = false;
    }

    // One axis at a time, so a wall turns back only the speed that ran into it.
    const nx = ball.x + ball.vx * dt;
    if (this._solidAt(nx, ball.y) || this._rockTurns(ball, nx, ball.y)) ball.vx *= -WALL_BOUNCE; else ball.x = nx;
    const ny = ball.y + ball.vy * dt;
    if (this._solidAt(ball.x, ny) || this._rockTurns(ball, ball.x, ny)) ball.vy *= -WALL_BOUNCE; else ball.y = ny;
  }

  _land(ball) {
    ball.z = 0;
    const fall = -ball.vz;
    if (fall > SETTLE_FALL) {
      ball.vz *= -BOUNCE;
      ball.vx *= BOUNCE_GRIP;
      ball.vy *= BOUNCE_GRIP;
      this.game.audioSystem?.playSFX?.('spike_ball_land', LAND_VOLUME * Math.min(1, fall / LAND_LOUD_FALL));
    } else {
      ball.vz = 0;
    }
  }

  /**
   * Whether a standing Mana Rock turns a low ball back from (x, y). One flying
   * higher clears it, and one that came down on it may always roll off.
   */
  _rockTurns(ball, x, y) {
    if (ball.z > ROCK_HEIGHT) return false;
    return this.game._activeBackgroundObjects().some(o => {
      if (!o.manaRock || o.destroyed) return false;
      const ox = o.position.x + CS / 2, oy = o.position.y + CS / 2;
      const next = Math.hypot(x - ox, y - oy);
      return next < ROCK_CLEARANCE && next < Math.hypot(ball.x - ox, ball.y - oy);
    });
  }

  _solidAt(x, y) {
    const { cols, rows, collisionMap } = this.game.activeGridBounds();
    const col = Math.floor(x / CS), row = Math.floor(y / CS);
    if (col < 0 || row < 0 || col >= cols || row >= rows) return true;
    return !!collisionMap?.[row]?.[col];
  }

  /**
   * Iron on the ground carries current both ways: a freshly struck ball
   * electrifies the first water it touches, and live water charges a ball
   * lying in it. Only the first kind spreads, or the two would feed each other
   * for ever.
   */
  _conduct(ball) {
    if (ball.z > 0) return;
    const electricity = this.game.electricitySystem;
    if (ball.seedsWater && this._onWater(ball)) {
      ball.seedsWater = false;
      electricity.seedNear(ball.x, ball.y, CS / 2);
    } else if (ball.charge === 0 && electricity.isLiveAt(ball.x, ball.y)) {
      this._charge(ball, false);
    }
  }

  _onWater(ball) {
    const col = Math.floor(ball.x / CS), row = Math.floor(ball.y / CS);
    return this.game._activeBackgroundObjects().some(o => !o.destroyed && o.isWater?.() &&
      Math.floor(o.position.x / CS) === col && Math.floor(o.position.y / CS) === row);
  }

  // ── Contact ────────────────────────────────────────────────────────────────

  /**
   * A ball the player knocked breaks the storm, the lifted Thundercloud
   * included (the ball is in the air too), and hurts the eye it opens.
   */
  _touchStormEye(ball) {
    const eye = this.game.bossSystem.stormEye;
    if (!eye || eye.hp <= 0) return;
    const dx = ball.x - eye.root.x, dy = ball.y - eye.root.y;
    const d = Math.hypot(dx, dy);
    if (d > BOSS_HIT_RADIUS) return;
    if (!ball.knockedByPlayer) {
      if (eye.form === 'blackHole' && d > 0) this._swallow(ball, eye, dx / d, dy / d);
      return;
    }
    ball.knockedByPlayer = false;
    this._launch(ball, dx, dy, KNOCK_LAUNCH);
    eye.interrupt();
    const damage = ball.charge > 0 ? BOSS_DAMAGE_CHARGED : BOSS_DAMAGE;
    if (eye.takeDamage(damage) !== false) {
      this.game.combatSystem.createDamageNumber(damage, eye.root.x, eye.root.y, ball.charge > 0 ? '#ffff88' : IRON_COLOR);
    }
    this.game.audioSystem?.playSFX?.('spike_ball_boss_hit');
  }

  /**
   * The Black Hole's own pull brought a ball in ((nx, ny) points out of the
   * eye). Fast enough, it breaks the storm without hurting the eye; slower, the
   * suction holds it against the eye, where a blow will knock it in.
   */
  _swallow(ball, eye, nx, ny) {
    const inward = -(ball.vx * nx + ball.vy * ny);
    if (inward <= 0) return;   // already on its way out
    if (eye.cycleStep === 'attack' && inward >= SWALLOW_SPEED) {
      ball.vx *= -SWALLOW_REBOUND;
      ball.vy *= -SWALLOW_REBOUND;
      eye.interrupt();
      this.game.audioSystem?.playSFX?.('spike_ball_boss_hit');
      return;
    }
    ball.x = eye.root.x + nx * BOSS_HIT_RADIUS;
    ball.y = eye.root.y + ny * BOSS_HIT_RADIUS;
    ball.vx = 0;
    ball.vy = 0;
  }

  _touchPlayer(ball) {
    const player = this.game.player;
    if (ball.playerCooldown > 0 || (player.plane ?? 0) !== 0) return;
    const c = this._playerCenter();
    const dx = c.x - ball.x, dy = c.y - ball.y;
    if (Math.hypot(dx, dy) > PLAYER_HIT_RADIUS) return;

    const result = player.takeDamage(PLAYER_DAMAGE, { ignoresArmor: true, cause: DEATH_CAUSES.spikeBall });
    if (result === false || result.roll) return;   // still flinching, or rolling through
    ball.playerCooldown = HIT_COOLDOWN;
    if (result !== true && !result.damaged) return;

    const { combatSystem, physicsSystem } = this.game;
    combatSystem.createDamageNumber(PLAYER_DAMAGE, player.position.x, player.position.y, player.color);
    physicsSystem.applyKnockbackDir(player, dx, dy, PLAYER_KNOCKBACK);
    if (ball.charge > 0 && !player.electricImmune) {
      player.applyStatusEffect('zap', CHARGE_STUN, MAX_PIPS);
    }
  }

  _playerCenter() {
    const { position } = this.game.player;
    return { x: position.x + CS / 2, y: position.y + CS / 2 };
  }
}
