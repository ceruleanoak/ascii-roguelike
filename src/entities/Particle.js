import { GRID, COLORS } from '../game/GameConfig.js';

export class Particle {
  constructor(x, y, char, color, velocity, lifetime = 2.0) {
    // Pixel-based position
    this.position = { x, y };
    this.velocity = velocity || { vx: 0, vy: 0 };
    this.acceleration = { ax: 0, ay: 0 };

    // Visual properties
    this.char = char;
    this.color = color;
    this.width = GRID.CELL_SIZE;
    this.height = GRID.CELL_SIZE;

    // Lifetime management
    this.lifetime = lifetime;
    this.maxLifetime = lifetime;
    this.alive = true;

    // Physics flags
    this.hasCollision = false; // Particles pass through everything
    this.boundToGrid = true;
    this.friction = true; // Apply friction for deceleration
    this.decelerationRate = 0.94; // Additional deceleration beyond friction
  }

  update(deltaTime) {
    // Decrease lifetime
    this.lifetime -= deltaTime;
    if (this.lifetime <= 0) {
      this.alive = false;
      return;
    }

    // Apply additional deceleration (particles slow down over time)
    this.velocity.vx *= this.decelerationRate;
    this.velocity.vy *= this.decelerationRate;
  }

  getAlpha() {
    // Fade out as lifetime decreases
    return Math.max(0, Math.min(1, this.lifetime / this.maxLifetime));
  }

  getHitbox() {
    return {
      x: this.position.x,
      y: this.position.y,
      width: this.width,
      height: this.height
    };
  }
}

// Factory function to create a single water drip trail particle
export const WET_DROP_COLOR = '#3399ff';

// `color` tints the drop for other soaking statuses (goo drips green).
export function createWetDrop(x, y, color = WET_DROP_COLOR) {
  // Slight random horizontal scatter, slow downward drift then evaporate
  const vx = (Math.random() - 0.5) * 18;
  const vy = 12 + Math.random() * 20; // drips downward
  const lifetime = 0.55 + Math.random() * 0.45;
  const chars = ['·', '▪', '·', '·']; // mostly small dots
  const char = chars[Math.floor(Math.random() * chars.length)];
  // Shift spawn to random pixel within the entity cell for scattered look
  const ox = (Math.random() - 0.5) * GRID.CELL_SIZE * 0.8;
  const oy = (Math.random() - 0.5) * GRID.CELL_SIZE * 0.4 + GRID.CELL_SIZE * 0.3;
  const p = new Particle(x + ox, y + oy, char, color, { vx, vy }, lifetime);
  p.decelerationRate = 0.88; // drips decelerate quickly
  p.boundToGrid = false; // don't clamp so they fall off entity feet naturally
  return p;
}

// Factory function to create one Secret Mote: a faint fleck of dust rising
// slowly off floor writing that is hidden until torch light reaches it (the
// solved Pyramid's floor word, DungeonPuzzleSystem._emitSecretMotes).
// (x, y) is the hidden cell's top-left; the mote starts anywhere on it.
export const SECRET_MOTE_COLOR = '#8a8070';
export function createSecretMote(x, y) {
  const vx = (Math.random() - 0.5) * 4;
  const vy = -(6 + Math.random() * 6); // a slow rise
  const lifetime = 1.6 + Math.random() * 1.0;
  const ox = Math.random() * GRID.CELL_SIZE;
  const oy = GRID.CELL_SIZE * (0.3 + Math.random() * 0.5);
  const p = new Particle(x + ox - GRID.CELL_SIZE / 2, y + oy - GRID.CELL_SIZE / 2, '·', SECRET_MOTE_COLOR, { vx, vy }, lifetime);
  p.decelerationRate = 0.995; // keeps drifting rather than stopping dead
  p.boundToGrid = false;
  return p;
}

// Factory function to create a single steam puff trail particle
// Emitted while an entity moves through/out of a steam cloud
export function createSteamPuff(x, y) {
  // Drifts upward with slight lateral wobble, then fades
  const vx = (Math.random() - 0.5) * 14;
  const vy = -(8 + Math.random() * 18); // rises upward
  const lifetime = 0.6 + Math.random() * 0.5;
  const chars = ['=', '~', '-', '=', '~'];
  const char = chars[Math.floor(Math.random() * chars.length)];
  // Scatter spawn across the entity cell
  const ox = (Math.random() - 0.5) * GRID.CELL_SIZE * 0.9;
  const oy = (Math.random() - 0.5) * GRID.CELL_SIZE * 0.5;
  const gray = Math.floor(120 + Math.random() * 60); // #787878 – #b4b4b4
  const color = `rgb(${gray},${gray},${gray})`;
  const p = new Particle(x + ox, y + oy, char, color, { vx, vy }, lifetime);
  p.decelerationRate = 0.91; // drifts and slows
  p.boundToGrid = false;
  return p;
}

// Factory function to create activation burst particles (consumable use)
export function createActivationBurst(x, y, color = COLORS.ITEM) {
  const particles = [];
  const chars = ['+', '*', 'o', '.'];
  const count = 7;

  for (let i = 0; i < count; i++) {
    // Upward arc: center angle -PI/2 (up), spread ±PI/2
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI;
    const speed = 60 + Math.random() * 80; // 60–140 px/s
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;
    const char = chars[Math.floor(Math.random() * chars.length)];
    const lifetime = 0.7 + Math.random() * 0.5; // 0.7–1.2 seconds
    const p = new Particle(x, y, char, color, { vx, vy }, lifetime);
    p.decelerationRate = 0.92;
    p.boundToGrid = false;
    particles.push(p);
  }

  return particles;
}

// Factory function to create a flame ember burst (fire trap / burn-effect trigger).
// Two layers: a fast radial flame blast and slower upward-drifting embers that linger.
export function createEmberBurst(x, y) {
  const particles = [];
  const flameColors = ['#ff2200', '#ff4400', '#ff6600', '#ffaa00', '#ffdd44'];
  const blastChars = ['*', '+', '.', '·'];
  const emberChars = ["'", '`', '.', '*'];

  // Radial flame blast — fast outward spread
  const blastCount = 18;
  for (let i = 0; i < blastCount; i++) {
    const angle = (Math.PI * 2 * i) / blastCount + (Math.random() - 0.5) * 0.4;
    const speed = 90 + Math.random() * 110;
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;
    const char = blastChars[Math.floor(Math.random() * blastChars.length)];
    const color = flameColors[Math.floor(Math.random() * flameColors.length)];
    const lifetime = 0.35 + Math.random() * 0.35;
    const p = new Particle(x, y, char, color, { vx, vy }, lifetime);
    p.decelerationRate = 0.90;
    p.boundToGrid = false;
    particles.push(p);
  }

  // Rising embers — slower, drift upward, longer-lived
  const emberCount = 10;
  for (let i = 0; i < emberCount; i++) {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.9;
    const speed = 30 + Math.random() * 50;
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;
    const ox = (Math.random() - 0.5) * GRID.CELL_SIZE * 0.8;
    const oy = (Math.random() - 0.5) * GRID.CELL_SIZE * 0.4;
    const char = emberChars[Math.floor(Math.random() * emberChars.length)];
    const color = flameColors[Math.floor(Math.random() * flameColors.length)];
    const lifetime = 0.7 + Math.random() * 0.6;
    const p = new Particle(x + ox, y + oy, char, color, { vx, vy }, lifetime);
    p.decelerationRate = 0.94;
    p.boundToGrid = false;
    particles.push(p);
  }

  return particles;
}

// Factory function to create an ice burst (freeze trap activation / cutting frozen grass).
// Radial crystalline shards with no upward drift — sharper, colder counterpart to ember.
export function createIceBurst(x, y) {
  const particles = [];
  const iceColors = ['#aaffff', '#ccffff', '#88ddff', '#e0f4ff'];
  const shardChars = ['*', '+', '·', '.', '❄'];

  const count = 14;
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
    const speed = 70 + Math.random() * 90;
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;
    const char = shardChars[Math.floor(Math.random() * shardChars.length)];
    const color = iceColors[Math.floor(Math.random() * iceColors.length)];
    const lifetime = 0.4 + Math.random() * 0.4;
    const p = new Particle(x, y, char, color, { vx, vy }, lifetime);
    p.decelerationRate = 0.88;
    p.boundToGrid = false;
    particles.push(p);
  }

  return particles;
}

// Factory function to create a shock burst (Stun Trap going off). Sparks are
// laid across the whole effect radius — a ring at its edge, a scatter inside —
// so the burst shows the area the stun reached, not just the trap's tile.
export function createShockBurst(x, y, radius) {
  const particles = [];
  const sparkColors = ['#ffff00', '#ffffaa', '#00ffff', '#ffffff'];
  const sparkChars = ['%', '!', '+', '·'];
  const spark = (px, py, angle) => {
    const speed = 10 + Math.random() * 20;
    const char = sparkChars[Math.floor(Math.random() * sparkChars.length)];
    const color = sparkColors[Math.floor(Math.random() * sparkColors.length)];
    const p = new Particle(px, py, char, color,
      { vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed }, 0.3 + Math.random() * 0.3);
    p.decelerationRate = 0.85;
    p.boundToGrid = false;
    particles.push(p);
  };

  // Edge ring — one spark per cell of circumference.
  const ringCount = Math.max(8, Math.round((Math.PI * 2 * radius) / GRID.CELL_SIZE));
  for (let i = 0; i < ringCount; i++) {
    const angle = (Math.PI * 2 * i) / ringCount + (Math.random() - 0.5) * 0.2;
    spark(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, angle);
  }

  // Interior scatter, spread evenly over the disc's area.
  const innerCount = Math.round(ringCount / 2);
  for (let i = 0; i < innerCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const r = radius * Math.sqrt(Math.random());
    spark(x + Math.cos(angle) * r, y + Math.sin(angle) * r, angle);
  }

  return particles;
}

// Factory function to create explosion particles
export function createExplosion(x, y, count = 20, color = COLORS.PLAYER) {
  const particles = [];
  const chars = ['·', '*', '+', 'x', '•', '○'];

  for (let i = 0; i < count; i++) {
    // Random angle for explosion spread
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;

    // Random velocity magnitude (150-300 pixels/second)
    const speed = 150 + Math.random() * 150;
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;

    // Random character
    const char = chars[Math.floor(Math.random() * chars.length)];

    // Random lifetime (1.5-2.5 seconds)
    const lifetime = 1.5 + Math.random() * 1.0;

    particles.push(new Particle(x, y, char, color, { vx, vy }, lifetime));
  }

  return particles;
}

// Factory function to create chaff particles (grass debris from bullet impacts)
export function createChaff(x, y, count = 4) {
  const particles = [];
  const chars = [',', '.', "'", '`', '-'];
  const color = '#667755'; // Muted grass color

  for (let i = 0; i < count; i++) {
    // Random spray pattern with upward bias
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.2;
    const speed = 40 + Math.random() * 50; // 40-90 px/s
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;

    // Random character
    const char = chars[Math.floor(Math.random() * chars.length)];

    // Quick lifetime (0.2-0.45 seconds)
    const lifetime = 0.2 + Math.random() * 0.25;

    const p = new Particle(x, y, char, color, { vx, vy }, lifetime);
    p.decelerationRate = 0.88; // Decelerate quickly
    p.boundToGrid = false;
    particles.push(p);
  }

  return particles;
}

// Factory function to create a sprint footstep dot particle
// Emitted alternating left/right of the player's path while sprinting unarmed.
// x, y: pixel-space center of where the foot landed
export function createFootstep(x, y, color = '#666666', lifetime = 0.55) {
  // Stationary dot that fades out quickly
  const p = new Particle(x, y, '.', color, { vx: 0, vy: 0 }, lifetime);
  p.decelerationRate = 1.0;
  p.boundToGrid = false;
  return p;
}

// ── Elemental robe aura particles ─────────────────────────────────────────────

// Frost aura: soft ice crystals that drift slowly upward and disperse
export function createFrostAuraParticle(x, y) {
  const chars = ['*', '+', '.', '*'];
  const char = chars[Math.floor(Math.random() * chars.length)];
  const colors = ['#aaddff', '#88ccff', '#cceeff', '#ffffff'];
  const color = colors[Math.floor(Math.random() * colors.length)];
  const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.4; // mostly upward spread
  const speed = 10 + Math.random() * 22;
  const vx = Math.cos(angle) * speed;
  const vy = Math.sin(angle) * speed;
  const ox = (Math.random() - 0.5) * GRID.CELL_SIZE * 1.6;
  const oy = (Math.random() - 0.5) * GRID.CELL_SIZE * 1.6;
  const p = new Particle(x + ox, y + oy, char, color, { vx, vy }, 0.55 + Math.random() * 0.35);
  p.decelerationRate = 0.87;
  p.boundToGrid = false;
  return p;
}

// Flame aura: embers that rise and dissipate quickly
export function createFlameAuraParticle(x, y) {
  const chars = ['!', '.', '\'', '!'];
  const char = chars[Math.floor(Math.random() * chars.length)];
  const colors = ['#ff4400', '#ff8800', '#ffcc00', '#ff6600'];
  const color = colors[Math.floor(Math.random() * colors.length)];
  const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.9; // tighter upward column
  const speed = 20 + Math.random() * 35;
  const vx = Math.cos(angle) * speed;
  const vy = Math.sin(angle) * speed;
  const ox = (Math.random() - 0.5) * GRID.CELL_SIZE * 1.2;
  const oy = (Math.random() - 0.5) * GRID.CELL_SIZE * 0.8;
  const p = new Particle(x + ox, y + oy, char, color, { vx, vy }, 0.3 + Math.random() * 0.25);
  p.decelerationRate = 0.90;
  p.boundToGrid = false;
  return p;
}

// Shock aura: erratic electric sparks that crackle outward and vanish
export function createShockAuraParticle(x, y) {
  const chars = ['|', '-', '+', '.'];
  const char = chars[Math.floor(Math.random() * chars.length)];
  const colors = ['#00ffff', '#88ffff', '#aaffff', '#ffffff'];
  const color = colors[Math.floor(Math.random() * colors.length)];
  const angle = Math.random() * Math.PI * 2; // fully random direction
  const speed = 35 + Math.random() * 55;
  const vx = Math.cos(angle) * speed;
  const vy = Math.sin(angle) * speed;
  const ox = (Math.random() - 0.5) * GRID.CELL_SIZE * 1.4;
  const oy = (Math.random() - 0.5) * GRID.CELL_SIZE * 1.4;
  const p = new Particle(x + ox, y + oy, char, color, { vx, vy }, 0.15 + Math.random() * 0.2);
  p.decelerationRate = 0.78; // sparks die fast
  p.boundToGrid = false;
  return p;
}

// Dispatcher — returns one aura particle for the given type
export function createAuraParticle(x, y, type) {
  if (type === 'frost') return createFrostAuraParticle(x, y);
  if (type === 'flame') return createFlameAuraParticle(x, y);
  if (type === 'shock') return createShockAuraParticle(x, y);
  return null;
}

// Factory function to create dodge roll trail particles
export function createDodgeTrail(x, y, color = COLORS.PLAYER) {
  const chars = ['-', '=', '~', '.'];
  const char = chars[Math.floor(Math.random() * chars.length)];

  // No velocity - stationary trail
  const vx = 0;
  const vy = 0;

  // Quick fade lifetime
  const lifetime = 0.3;

  // Random slight offset within cell for natural scatter
  const ox = (Math.random() - 0.5) * GRID.CELL_SIZE * 0.4;
  const oy = (Math.random() - 0.5) * GRID.CELL_SIZE * 0.4;

  const p = new Particle(x + ox, y + oy, char, color, { vx, vy }, lifetime);
  p.decelerationRate = 1.0; // No deceleration (already stationary)
  p.boundToGrid = false;

  return p;
}
