/**
 * SandstormSystem — yellow-zone environmental wind effect.
 *
 * Per room: picks one of 8 wind directions and a mild wind speed. Applies a
 * gentle additive nudge to player + enemy velocities every frame (much weaker
 * than knockback or conveyor) and renders drifting sand motes in the wind
 * direction. Optionally schedules periodic lightning strikes through the
 * existing LightningStrikeSystem.
 *
 * Lifecycle: `bindToRoom(room)` re-rolls per room. `deactivate()` clears
 * particles when leaving yellow zone or entering an interior.
 */

import { GRID, ROOM_TYPES } from '../game/GameConfig.js';
import { isInteriorActive } from './PlaneSystem.js';
import { hazardStep } from './ZoneSystem.js';

const DIRECTIONS = [
  { dx:  0, dy: -1 }, // N
  { dx:  1, dy: -1 }, // NE
  { dx:  1, dy:  0 }, // E
  { dx:  1, dy:  1 }, // SE
  { dx:  0, dy:  1 }, // S
  { dx: -1, dy:  1 }, // SW
  { dx: -1, dy:  0 }, // W
  { dx: -1, dy: -1 }, // NW
];

const PARTICLE_CHARS = ['·', '.', '`', "'"];
const PARTICLE_COLORS = ['#d9c98a', '#c9b870', '#b8a565', '#e0d8a8'];

// Mild push range — well below normal movement speed so it reads as drift, not shove.
const MIN_PUSH = 14;   // px/s² nudge at the low end
const MAX_PUSH = 38;   // px/s² nudge at the high end

// Lightning cadence (seconds between strikes when enabled)
const LIGHTNING_MIN = 5;
const LIGHTNING_MAX = 10;

// 25% of yellow rooms also storm with lightning at depths 0-2; each hazard
// step (every 3 depths) adds 15% and shortens the gap between strikes by 20%.
const LIGHTNING_ROOM_CHANCE = 0.25;
const LIGHTNING_CHANCE_PER_STEP = 0.15;
const LIGHTNING_GAP_SCALE_PER_STEP = 0.2;
// lightningRamp rooms: the gap divides by (1 + stormTime / RAMP_SECONDS),
// so after a minute strikes come three times as often, never under the floor.
const RAMP_SECONDS = 30;
const RAMP_MIN_GAP = 0.9;

export class SandstormSystem {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.activeRoom = null;
    this.dirX = 0;
    this.dirY = 0;
    this.pushForce = 0;        // additive vel/sec applied to entities
    this.particles = [];
    this.particleCount = 70;
    this.lightningEnabled = false;
    this.lightningTimer = 0;
    this.stormTime = 0;        // seconds of storm in this room (lightningRamp)
  }

  // Re-roll storm state for a freshly entered room. Idempotent per room ref.
  // `windThemed` lets a neutral room (e.g. Oasis, the river-follow secret)
  // opt into the same wind as its home zone without actually being 'yellow'
  // zone (neutral rooms carry zone: 'neutral' for unrelated systems).
  bindToRoom(room) {
    // `calmWind` (the Storm Eye's arena) is checked ahead of the idempotency
    // guard: the boss can claim a room after it was first bound, and from then
    // on the boss's Wind Fields own all the wind there.
    if (room?.calmWind) {
      this.activeRoom = room;
      this.deactivate();
      return;
    }
    if (this.activeRoom === room) return;
    this.activeRoom = room;
    if (!room || (room.zone !== 'yellow' && !room.windThemed)) {
      this.deactivate();
      return;
    }
    // The Fairy Fountain is sheltered: no wind, and so no storm.
    if (room.type === ROOM_TYPES.FOUNTAIN) {
      this.deactivate();
      return;
    }
    this._roll();
  }

  _roll() {
    const dir = DIRECTIONS[Math.floor(Math.random() * DIRECTIONS.length)];
    this.dirX = dir.dx;
    this.dirY = dir.dy;
    const m = Math.sqrt(this.dirX * this.dirX + this.dirY * this.dirY) || 1;
    this.dirX /= m;
    this.dirY /= m;
    this.pushForce = MIN_PUSH + Math.random() * (MAX_PUSH - MIN_PUSH);
    this.active = true;
    // Lightning is a combat hazard — withhold it from windThemed-only rooms
    // (e.g. Oasis) so the neutral "no enemies" contract holds; true yellow
    // EXPLORE rooms still get the full storm.
    // A room can force the storm on (the Giant Slime's Imbue Pool room is
    // always a thunderstorm — roomFeatures.seedImbuePools).
    this.lightningEnabled = !!this.activeRoom?.forceLightning
      || (this.activeRoom?.zone === 'yellow'
        && Math.random() < LIGHTNING_ROOM_CHANCE + LIGHTNING_CHANCE_PER_STEP * this._hazardStep());
    this.stormTime = 0;
    this.lightningTimer = this.lightningEnabled ? this._nextStrikeGap() : 0;
    this._seedParticles();
  }

  deactivate() {
    this.active = false;
    this.particles = [];
    this.lightningEnabled = false;
    this.lightningTimer = 0;
  }

  reset() {
    this.activeRoom = null;
    this.deactivate();
  }

  _seedParticles() {
    this.particles = [];
    for (let i = 0; i < this.particleCount; i++) {
      this.particles.push(this._makeParticle(true));
    }
  }

  _makeParticle(initial) {
    const speed = this._particleSpeed();
    return {
      x: Math.random() * GRID.WIDTH,
      y: Math.random() * GRID.HEIGHT,
      vx: this.dirX * speed,
      vy: this.dirY * speed,
      char: PARTICLE_CHARS[Math.floor(Math.random() * PARTICLE_CHARS.length)],
      color: PARTICLE_COLORS[Math.floor(Math.random() * PARTICLE_COLORS.length)],
      life: 2.0 + Math.random() * 3.5
    };
  }

  _particleSpeed() {
    return this.pushForce * 4 + 22 + Math.random() * 30;
  }

  // Per-frame logic. Caller must `bindToRoom` first.
  update(deltaTime) {
    if (!this.active) return;

    const game = this.game;
    // Interior (hut/dungeon/maze) OR the Aquifer underground tunnel (separate
    // plane system, see PlaneSystem.js) both mean wind shouldn't act on the player.
    const playerInside = isInteriorActive(game) || game.player?.plane === 1;

    if (!playerInside) {
      const p = game.player;
      // Skip player push when:
      //  - dodge/iframes: dodge owns the velocity vector outright
      //  - in liquid: river current (PhysicsSystem) already drives water motion;
      //    stacking wind on top fights the current and has caused visual desync
      const playerLocked = p?.dodgeRoll?.active || p?.invulnerabilityTimer > 0 || p?.inLiquid;
      if (p?.velocity && !playerLocked) {
        this._pushEntity(p, deltaTime);
      }
      if (game.currentRoom?.enemies) {
        for (const e of game._activeEnemies()) {
          if (!e?.velocity || e.isDying) continue;
          // Same exclusion for enemies — anything riding the river current
          // (jumpers swimming, ground enemies wading) is owned by water physics.
          if (e._isOnWater?.() || e.inLiquid) continue;
          this._pushEntity(e, deltaTime);
        }
      }
    }

    for (const p of this.particles) {
      p.x += p.vx * deltaTime;
      p.y += p.vy * deltaTime;
      p.life -= deltaTime;
      if (p.life <= 0 ||
          p.x < -16 || p.x > GRID.WIDTH + 16 ||
          p.y < -16 || p.y > GRID.HEIGHT + 16) {
        this._respawn(p);
      }
    }

    if (this.lightningEnabled && !playerInside) {
      this.stormTime += deltaTime;
      this.lightningTimer -= deltaTime;
      if (this.lightningTimer <= 0) {
        this._strikeRandom();
        this.lightningTimer = this._nextStrikeGap();
      }
    }
  }

  // Hazard step of the room's zone depth (see ZoneSystem.hazardStep).
  _hazardStep() {
    return hazardStep(this.game.zoneDepths?.[this.activeRoom?.zone]);
  }

  // Seconds until the next strike — deeper yellow rooms strike more often.
  _nextStrikeGap() {
    const gap = LIGHTNING_MIN + Math.random() * (LIGHTNING_MAX - LIGHTNING_MIN);
    const scaled = gap / (1 + LIGHTNING_GAP_SCALE_PER_STEP * this._hazardStep());
    // A ramping storm (the yellow Ocean — OceanSystem.seedOceanStorm) strikes
    // ever faster the longer the player stays, down to a floor.
    if (!this.activeRoom?.lightningRamp) return scaled;
    return Math.max(RAMP_MIN_GAP, scaled / (1 + this.stormTime / RAMP_SECONDS));
  }

  _pushEntity(entity, dt) {
    // Lighter mass → drifts more; heavier mass → shrugs it off.
    const mass = entity.mass ?? entity.data?.mass ?? 1;
    const massScale = 1 / Math.max(0.4, mass);
    entity.velocity.vx += this.dirX * this.pushForce * massScale * dt;
    entity.velocity.vy += this.dirY * this.pushForce * massScale * dt;
  }

  _respawn(p) {
    // Random screen position with extra bias toward the upwind edge.
    // Uniform-random respawn prevents clustering when many particles die in the
    // same frame (e.g. after a long update batch during a dodge roll).
    const speed = this._particleSpeed();
    const edgeBias = Math.random() < 0.45;
    if (edgeBias && this.dirX !== 0) {
      p.x = this.dirX > 0 ? -8 + Math.random() * 24 : GRID.WIDTH + 8 - Math.random() * 24;
      p.y = Math.random() * GRID.HEIGHT;
    } else if (edgeBias && this.dirY !== 0) {
      p.x = Math.random() * GRID.WIDTH;
      p.y = this.dirY > 0 ? -8 + Math.random() * 24 : GRID.HEIGHT + 8 - Math.random() * 24;
    } else {
      p.x = Math.random() * GRID.WIDTH;
      p.y = Math.random() * GRID.HEIGHT;
    }
    p.vx = this.dirX * speed;
    p.vy = this.dirY * speed;
    p.char = PARTICLE_CHARS[Math.floor(Math.random() * PARTICLE_CHARS.length)];
    p.color = PARTICLE_COLORS[Math.floor(Math.random() * PARTICLE_COLORS.length)];
    p.life = 2.0 + Math.random() * 3.5;
  }

  _strikeRandom() {
    const lss = this.game.lightningStrikeSystem;
    if (!lss) return;
    let x, y;

    // A Lightning Spire in the room catches the strike wherever it aims
    // (LightningStrikeSystem → LightningSpire.findStrikeSpire).
    // Half the storm strikes aim at water when the room has any — rivers are
    // the show: a strike on the channel sends a visible electric cascade
    // downstream (ElectricitySystem). The rest stay fully random.
    const waterTiles = (this.game.currentRoom?.backgroundObjects ?? [])
      .filter(o => !o.destroyed && o.isWater?.());
    if (waterTiles.length > 0 && Math.random() < 0.5) {
      const t = waterTiles[Math.floor(Math.random() * waterTiles.length)];
      x = t.position.x + GRID.CELL_SIZE / 2;
      y = t.position.y + GRID.CELL_SIZE / 2;
    } else {
      const margin = GRID.CELL_SIZE * 2;
      x = margin + Math.random() * (GRID.WIDTH  - margin * 2);
      y = margin + Math.random() * (GRID.HEIGHT - margin * 2);
    }
    lss.scheduleStrike({ x, y, delay: 0.7, hitsPlayer: true, plane: 0,
      onResolve: (strike) => this.game.oceanSystem?.strikeLanded(strike) });
  }

  render(ctx) {
    if (!this.active || this.particles.length === 0) return;
    ctx.save();
    ctx.font = `${Math.round(GRID.CELL_SIZE * 0.7)}px 'Unifont', monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = 0.4;
    for (const p of this.particles) {
      ctx.fillStyle = p.color;
      ctx.fillText(p.char, p.x, p.y);
    }
    ctx.restore();
  }
}
