import { GRID } from '../game/GameConfig.js';
import { GooBlob } from '../entities/GooBlob.js';
import { Puddle } from '../entities/Puddle.js';
import { createDebris } from '../entities/Debris.js';
import { Particle, createFootstep, createWetDrop, createSteamPuff, createChaff, WET_DROP_COLOR } from '../entities/Particle.js';
import { statusEffectColor } from './StatusEffectVisuals.js';
import { inSamePlane, tagInteriorPlane } from './PlaneSystem.js';
import { freezeExpiredTrailTile } from './IceTrail.js';
import { enemyDistance, enemyInRadius, enemyVisualAnchor } from './enemyHitTest.js';

const MAX_GOO_BLOBS = 20;
// Each piece is a full physics entity, so the oldest leave when a floor piles up past this (#607).
const MAX_DEBRIS = 150;
const IDLE_ECHO_DURATION = 0.5; // seconds — must match the radius/alpha envelope in RestRenderer

// A melee swing bats a settled goo blob along. GOO_BLOB_MAX_SPEED is a ceiling,
// not a target: a blob already travelling faster than it (a death blob still
// carrying the killing blow's momentum) is slowed to it, never sped up to it.
const GOO_BLOB_PUSH_FORCE = 50;   // px/s added per swing
const GOO_BLOB_MAX_SPEED = 300;   // px/s — 480px room, so ~1.6s corner to corner
// Wet footprints (data.wetFootprints): one print per interval, each lasting
// long enough to read a path from — longer than a sprint footstep's 0.55s.
const WET_FOOTPRINT_INTERVAL = 0.14;
const WET_FOOTPRINT_LIFETIME = 1.6;

// Rapidly interpolate `entity._concealmentAlpha` toward 1 (visible) or 0
// (hidden). Smooths the transition when a player or enemy steps in or out
// of grass cover so visibility doesn't pop. ~0.125s for a full transition.
// Pure per-entity timer, not tied to a game instance — exported standalone
// so renderers can call it without routing through the system instance.
export function stepConcealmentAlpha(entity, targetVisible) {
  const now = performance.now() / 1000;
  const FADE_SPEED = 8;
  if (entity._concealmentAlpha === undefined) {
    entity._concealmentAlpha = targetVisible ? 1 : 0;
    entity._concealmentLastT = now;
    return entity._concealmentAlpha;
  }
  const dt = Math.max(0, Math.min(0.1, now - entity._concealmentLastT));
  entity._concealmentLastT = now;
  const target = targetVisible ? 1 : 0;
  const diff = target - entity._concealmentAlpha;
  const maxStep = FADE_SPEED * dt;
  if (Math.abs(diff) <= maxStep) entity._concealmentAlpha = target;
  else entity._concealmentAlpha += Math.sign(diff) * maxStep;
  return entity._concealmentAlpha;
}

// Elemental robe aura particle factory — one ambient/blast particle for the
// given aura type (frost/flame/shock/nature/blood/shadow), centered on
// (cx, cy) with a small random offset. Pure per-call factory, not tied to a
// game instance — exported standalone so InventorySystem's robe-aura tick
// can call it without routing through the system instance, same convention
// as stepConcealmentAlpha above.
export function makeAuraParticle(cx, cy, type) {
  const CELL = 16;
  const ox = (Math.random() - 0.5) * CELL * 1.6;
  const oy = (Math.random() - 0.5) * CELL * 1.6;

  if (type === 'frost') {
    const chars = ['*', '+', '.', '*'];
    const colors = ['#aaddff', '#88ccff', '#cceeff', '#ffffff'];
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.4;
    const speed = 10 + Math.random() * 22;
    return {
      x: cx + ox, y: cy + oy,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      life: 0.55 + Math.random() * 0.35, maxLife: 0.9,
      char: chars[Math.floor(Math.random() * chars.length)],
      color: colors[Math.floor(Math.random() * colors.length)],
      decayRate: 0.87
    };
  }
  if (type === 'flame') {
    const chars = ['!', '.', "'", '!'];
    const colors = ['#ff4400', '#ff8800', '#ffcc00', '#ff6600'];
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.9;
    const speed = 20 + Math.random() * 35;
    return {
      x: cx + ox * 0.75, y: cy + oy * 0.5,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      life: 0.3 + Math.random() * 0.25, maxLife: 0.55,
      char: chars[Math.floor(Math.random() * chars.length)],
      color: colors[Math.floor(Math.random() * colors.length)],
      decayRate: 0.90
    };
  }
  if (type === 'shock') {
    const chars = ['|', '-', '+', '.'];
    const colors = ['#00ffff', '#88ffff', '#aaffff', '#ffffff'];
    const angle = Math.random() * Math.PI * 2;
    const speed = 35 + Math.random() * 55;
    return {
      x: cx + ox, y: cy + oy,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      life: 0.15 + Math.random() * 0.2, maxLife: 0.35,
      char: chars[Math.floor(Math.random() * chars.length)],
      color: colors[Math.floor(Math.random() * colors.length)],
      decayRate: 0.78
    };
  }
  if (type === 'nature') {
    const chars = ["'", '.', ',', "'"];
    const colors = ['#44cc44', '#33aa33', '#88dd44', '#66bb44'];
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.6;
    const speed = 8 + Math.random() * 18;
    return {
      x: cx + ox, y: cy + oy,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      life: 0.7 + Math.random() * 0.5, maxLife: 1.2,
      char: chars[Math.floor(Math.random() * chars.length)],
      color: colors[Math.floor(Math.random() * colors.length)],
      decayRate: 0.91
    };
  }
  if (type === 'blood') {
    const chars = ['.', "'", '.', ','];
    const colors = ['#cc2222', '#aa1111', '#dd3333', '#881111'];
    const angle = Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.8; // mostly downward
    const speed = 12 + Math.random() * 22;
    return {
      x: cx + ox * 0.8, y: cy + oy * 0.5,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      life: 0.45 + Math.random() * 0.35, maxLife: 0.8,
      char: chars[Math.floor(Math.random() * chars.length)],
      color: colors[Math.floor(Math.random() * colors.length)],
      decayRate: 0.88
    };
  }
  if (type === 'shadow') {
    const chars = ['.', '·', '.', '-'];
    const colors = ['#444466', '#333355', '#555577', '#222244'];
    const angle = Math.random() * Math.PI * 2;
    const speed = 5 + Math.random() * 15;
    return {
      x: cx + ox, y: cy + oy,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      life: 0.4 + Math.random() * 0.4, maxLife: 0.8,
      char: chars[Math.floor(Math.random() * chars.length)],
      color: colors[Math.floor(Math.random() * colors.length)],
      decayRate: 0.92
    };
  }
  return null;
}

// Generic scatter-burst helpers (plain-object particles, hutPlane-tagged so
// they render on the correct interior/exterior plane) — moved out of
// InventorySystem.js, which used them only for consumable windup effects
// (explosions, spark bursts) and the oil-destroyed-by-water splash, per
// main.js's "transient world effects → WorldEffectsSystem.js" placement rule.
// Distinct from Particle.js's own createExplosion(), which returns Particle
// class instances and doesn't tag hutPlane — not a drop-in replacement here.
export function createBurstParticles(game, particles, x, y, count, color) {
  const chars = ['*', '+', 'x', '.', 'o'];
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 50 + Math.random() * 50;
    particles.push(tagInteriorPlane(game, {
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.5 + Math.random() * 0.5,
      maxLife: 1.0,
      char: chars[Math.floor(Math.random() * chars.length)],
      color
    }));
  }
}

// Explosion aftermath — screen shake plus a slow-rising smoke plume, for an
// explosive going off (Bomb, Firecracker, Remote Bomb, explosive weapon hits
// via ExplosionEffects.createExplosion, the Bomb enemy's detonation). Purely
// visual: unlike a steam cloud or Smoke Bomb, this smoke never blocks sight.
// Slime Bomb is deliberately not an explosive and doesn't call this.
const SMOKE_CHARS = ['o', 'O', '~', '.', 'o'];
export function createExplosionAftermath(game, x, y, { shake = 8, shakeDuration = 0.4, smoke = 12, spread = GRID.CELL_SIZE * 1.5 } = {}) {
  if (shake > 0) game.renderController?.screenShake.trigger(shake, shakeDuration);
  for (let i = 0; i < smoke; i++) {
    const angle = Math.random() * Math.PI * 2;
    const r = Math.random() * spread;
    const gray = Math.floor(90 + Math.random() * 80); // #5a5a5a – #aaaaaa
    const life = 1.0 + Math.random() * 0.9;
    game.particles.push(tagInteriorPlane(game, {
      x: x + Math.cos(angle) * r,
      y: y + Math.sin(angle) * r,
      vx: Math.cos(angle) * (6 + Math.random() * 10),
      vy: -(18 + Math.random() * 22),  // rises…
      gravity: 14,                       // …and slows as it drifts
      life,
      maxLife: life,
      char: SMOKE_CHARS[Math.floor(Math.random() * SMOKE_CHARS.length)],
      color: `rgb(${gray},${gray},${gray})`
    }));
  }
}

// Dust cloud — a low ring kicked outward from something heavy hitting the
// ground (a cage slamming down). Unlike the Explosion aftermath's plume it
// hugs the floor: squashed vertically, barely rising, gone quickly.
const DUST_CHARS = ['.', ':', "'", '~', 'o'];
export function createDustCloud(game, x, y, { count = 20, spread = GRID.CELL_SIZE * 2 } = {}) {
  const VERTICAL_SQUASH = 0.5;
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 30 + Math.random() * 50;
    const shade = Math.floor(150 + Math.random() * 50);
    const life = 0.5 + Math.random() * 0.4;
    game.particles.push(tagInteriorPlane(game, {
      x: x + Math.cos(angle) * spread,
      y: y + Math.sin(angle) * spread * VERTICAL_SQUASH,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed * VERTICAL_SQUASH - 8,
      life,
      maxLife: life,
      char: DUST_CHARS[Math.floor(Math.random() * DUST_CHARS.length)],
      color: `rgb(${shade},${shade - 15},${shade - 45})`
    }));
  }
}

// Goo burst — `count` goo blobs launched at even angles from (x, y), each
// sliding to a stop and laying slime trail as it goes (GooBlob + the blob
// ticker below). Slime Bomb's blast: 8 blobs, one per compass direction.
// `reach` is roughly how far each slides — drag makes a blob travel speed/decel.
export function createGooBurst(game, x, y, { count = 8, reach = GRID.CELL_SIZE * 3, decel = 2.0, plane = 0 } = {}) {
  const speed = reach * decel;
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count;
    const blob = new GooBlob(x, y, performance.now(), false, Math.cos(angle) * speed, Math.sin(angle) * speed, decel);
    blob.plane = plane;
    tagInteriorPlane(game, blob);
    game.gooBlobs.push(blob);
  }
  while (game.gooBlobs.length > MAX_GOO_BLOBS) game.gooBlobs.shift();
}

// Cell key for a world-space point, shared by liquidWaterCells and its readers.
function cellKey(x, y) {
  return `${Math.floor(x / GRID.CELL_SIZE)},${Math.floor(y / GRID.CELL_SIZE)}`;
}

// Cells of the active layer holding liquid water — shallow or deep, frozen
// excluded (ice isn't water to an ember).
function liquidWaterCells(game) {
  const cells = new Set();
  for (const obj of game._activeBackgroundObjects()) {
    if (!obj.isWater?.() || obj.getWaterState?.() === 'frozen') continue;
    cells.add(cellKey(obj.position.x + GRID.CELL_SIZE / 2, obj.position.y + GRID.CELL_SIZE / 2));
  }
  return cells;
}

export function createSparkBurst(game, particles, x, y) {
  for (let i = 0; i < 12; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 80 + Math.random() * 120;
    particles.push(tagInteriorPlane(game, {
      x: x + (Math.random() - 0.5) * 8,
      y: y + (Math.random() - 0.5) * 8,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.2 + Math.random() * 0.2,
      maxLife: 0.4,
      char: Math.random() < 0.5 ? '*' : '.',
      color: Math.random() < 0.6 ? '#ff8800' : '#ffff00'
    }));
  }
}

// Shared transient world-effect ticker — runs in REST and EXPLORE alike.
// Owns the per-frame lifecycle of: ember stack decay + ember contact ignition,
// particles, timed puddles, enemy shockwave rings, goo blobs (incl. slime
// trail stamping + contact goo), and debris physics. The effect arrays
// themselves (game.particles, game.puddles, game.gooBlobs, game.debris,
// game.enemyShockwaves) stay on game — renderers and spawn sites read/write
// them directly, same documented compromise as trap/companion state.
// Spawn glitter particles off glittering objects every 3 seconds.
const GLITTER_SPAWN_INTERVAL = 3.0;

export class WorldEffectsSystem {
  constructor(game) {
    this.game = game;
    // Per-enemy wet footprint timer + alternating foot, for enemies whose data
    // sets `wetFootprints` (updateEntityTrails). Kept here, not on the enemy.
    this._wetFootprints = new WeakMap();
    // Secret event particle timer — glitter rises off glittering objects
    // every GLITTER_SPAWN_INTERVAL seconds (updateSecretEventEffects).
    this._glitterTimer = 0;
  }

  /**
   * Secret event visual effects: periodic glitter particles off every
   * `isGlittering` object on the active layer. EXPLORE-only (main.js
   * updateExploreState).
   */
  updateSecretEventEffects(deltaTime) {
    const game = this.game;
    if (!game.currentRoom) return;

    // Update glitter timer
    this._glitterTimer += deltaTime;

    // Spawn glitter particles periodically
    if (this._glitterTimer >= GLITTER_SPAWN_INTERVAL) {
      this._glitterTimer = 0;

      // Find all glittering objects on the layer the player occupies — the
      // particles are tagged to that layer below, so they must come from it.
      const glitteringObjects = game._activeBackgroundObjects().filter(obj => obj.isGlittering);

      for (const obj of glitteringObjects) {
        // Spawn 1-2 glitter particles around the object
        const particleCount = Math.random() < 0.5 ? 1 : 2;

        for (let i = 0; i < particleCount; i++) {
          // Random position around object (within 1 cell radius)
          const angle = Math.random() * Math.PI * 2;
          const distance = Math.random() * GRID.CELL_SIZE * 0.5;
          const offsetX = Math.cos(angle) * distance;
          const offsetY = Math.sin(angle) * distance;

          // Upward float with slight horizontal drift
          const vx = (Math.random() - 0.5) * 20; // Small horizontal drift
          const vy = -30 - Math.random() * 20;   // Upward float

          const glitter = new Particle(
            obj.position.x + offsetX,
            obj.position.y + offsetY,
            '*',                        // char
            obj.glitterColor || '#ffaa00', // color
            { vx, vy },                 // velocity object
            0.8 + Math.random() * 0.4   // lifetime
          );

          tagInteriorPlane(game, glitter);
          game.particles.push(glitter);
        }
      }
    }

    // TODO: Add other secret event effects here
    // - Shaking animation for leshy bushes
    // - Pulsing glow for treasure
    // - etc.
  }

  update(deltaTime) {
    const game = this.game;

    // Bloom Mantle: a landed hit this frame bursts a pollen smoke screen. Reuses the
    // steam-cloud system (which already blocks enemy sight lines in hasVision), tinted
    // yellow for pollen. Flag is set in Player.takeDamage and consumed here.
    if (game.player?.smokeBurstPending) {
      game.player.smokeBurstPending = false;
      game.steamClouds.push(tagInteriorPlane(game, {
        x: game.player.position.x + GRID.CELL_SIZE / 2,
        y: game.player.position.y + GRID.CELL_SIZE / 2,
        radius: GRID.CELL_SIZE * 3,
        timer: 4.0,
        color: '#ffe566'
      }));
    }

    // Caldera hot spring: occasional ambient steam puff off a random pool tile.
    // Minimal/rare by design — a decorative tell, not a hazard indicator.
    game._hotSpringSteamTimer = (game._hotSpringSteamTimer ?? 3) - deltaTime;
    if (game._hotSpringSteamTimer <= 0) {
      const hotWaterTiles = game._activeBackgroundObjects().filter(o => o.typeId === 'hot_water');
      // No pool, no roll: a draw here in a room without one would shift a
      // seeded fight (Mist Battle Act 2) by how long the run has been going.
      game._hotSpringSteamTimer = hotWaterTiles.length > 0 ? 3 + Math.random() * 4 : 3;
      if (hotWaterTiles.length > 0) {
        const tile = hotWaterTiles[Math.floor(Math.random() * hotWaterTiles.length)];
        game.particles.push(tagInteriorPlane(game, createSteamPuff(
          tile.position.x + GRID.CELL_SIZE / 2,
          tile.position.y + GRID.CELL_SIZE / 2
        )));
      }
    }

    // Decay ember stacks and cooldowns each frame
    if (game.player) {
      if (game.player.emberStackCooldown > 0) {
        game.player.emberStackCooldown -= deltaTime;
      }
      if (game.player.emberStackTimer > 0) {
        game.player.emberStackTimer -= deltaTime;
        if (game.player.emberStackTimer <= 0) {
          game.player.emberStacks = 0;
          game.player.emberStackTimer = 0;
        }
      }
    }
    if (game._activeEnemies().length) {
      for (const enemy of game._activeEnemies()) {
        if ((enemy.emberStackCooldown || 0) > 0) {
          enemy.emberStackCooldown -= deltaTime;
        }
        if ((enemy.emberStacks || 0) > 0) {
          enemy.emberStackTimer -= deltaTime;
          if (enemy.emberStackTimer <= 0) {
            enemy.emberStacks = 0;
            enemy.emberStackTimer = 0;
          }
        }
      }
    }

    // Update particles (dodge trails, explosions, embers, etc.)
    const emberHitEntities = new Set(); // cap to one ember contact per entity per frame
    let waterCells = null; // built on the first ember this frame — see emberOverWater
    for (let i = game.particles.length - 1; i >= 0; i--) {
      const particle = game.particles[i];

      if (particle.update) {
        particle.update(deltaTime);
        if (!particle.alive) {
          game.physicsSystem.removeEntity(particle);
          game.particles.splice(i, 1);
        }
      } else {
        // Simple particle objects
        particle.life -= deltaTime;
        if (particle.gravity) particle.vy += particle.gravity * deltaTime;
        particle.x += particle.vx * deltaTime;
        particle.y += particle.vy * deltaTime;

        // An ember that drifts over water (shallow or deep, not frozen) goes
        // out on the spot.
        if (particle.isEmber) {
          waterCells ??= liquidWaterCells(game);
          if (waterCells.has(cellKey(particle.x, particle.y))) particle.life = 0;
        }

        // Embers accumulate burn stacks — contact must be "successive" within a time window.
        // Grass/objects ignite instantly (handled via obj.ignite). Entities require 3 hits.
        // Immune enemies (fire-type etc.) are skipped entirely.
        if (particle.isEmber && game.player && particle.life > 0) {
          const alpha = Math.max(0, particle.life / particle.maxLife);

          if (alpha > 0.5) {
            const EMBER_RADIUS = GRID.CELL_SIZE;
            const EMBER_STACK_WINDOW = 2.0; // seconds before stack resets
            const EMBER_THRESHOLD = 5;      // hits needed to ignite

            const EMBER_STACK_COOLDOWN = 0.5; // min seconds between stack gains

            // Player — skipped if fire immune or on cooldown; burnResist does not block ember stacks
            if (!emberHitEntities.has(game.player) && !game.player.fireImmune &&
                game.player.emberStackCooldown <= 0) {
              const pdx = game.player.position.x + GRID.CELL_SIZE / 2 - particle.x;
              const pdy = game.player.position.y + GRID.CELL_SIZE / 2 - particle.y;
              if (Math.sqrt(pdx * pdx + pdy * pdy) < EMBER_RADIUS) {
                emberHitEntities.add(game.player);
                game.player.emberStacks++;
                game.player.emberStackTimer = EMBER_STACK_WINDOW;
                game.player.emberStackCooldown = EMBER_STACK_COOLDOWN;
                if (game.player.emberStacks >= EMBER_THRESHOLD) {
                  game.player.applyStatusEffect('burn', 2.0);
                  game.player.emberStacks = 0;
                  game.player.emberStackTimer = 0;
                }
              }
            }

            // Enemies — immune enemies silently skip; all others need 3 stacks with cooldown
            if (game._activeEnemies().length) {
              for (const enemy of game._activeEnemies()) {
                if (emberHitEntities.has(enemy)) continue;
                if (!enemy.shouldApplyStatusEffect('burn')) continue;
                if ((enemy.emberStackCooldown || 0) > 0) continue;
                if (enemyDistance(enemy, particle.x, particle.y, GRID.CELL_SIZE / 2) < EMBER_RADIUS) {
                  emberHitEntities.add(enemy);
                  enemy.emberStacks = (enemy.emberStacks || 0) + 1;
                  enemy.emberStackTimer = EMBER_STACK_WINDOW;
                  enemy.emberStackCooldown = EMBER_STACK_COOLDOWN;
                  if (enemy.emberStacks >= EMBER_THRESHOLD) {
                    enemy.applyStatusEffect('burn', 2.0);
                    enemy.emberStacks = 0;
                    enemy.emberStackTimer = 0;
                  }
                }
              }
            }
          }
        }

        if (particle.life <= 0) {
          game.particles.splice(i, 1);
        }
      }
    }

    // Update idle echoes (REST "nothing to interact with" feedback ring)
    for (let i = game.idleEchoes.length - 1; i >= 0; i--) {
      game.idleEchoes[i].age += deltaTime;
      if (game.idleEchoes[i].age >= IDLE_ECHO_DURATION) game.idleEchoes.splice(i, 1);
    }

    // Update puddles — age timed puddles and remove expired ones (persistent puddles tick no-op)
    for (let i = game.puddles.length - 1; i >= 0; i--) {
      const p = game.puddles[i];
      p.update?.(deltaTime);
      if (p.expired) {
        game.puddles.splice(i, 1);
        freezeExpiredTrailTile(game, p);
      }
    }

    // Update enemy shockwaves — expanding rings (Cyan-boss pattern). Visual
    // feedback is bg objects shaking as the ring sweeps and the floor lighting
    // under it (ShockwaveFloorDraw); damage/knockback applied once per entity.
    if (game.enemyShockwaves.length && game.currentRoom) {
      const C = GRID.CELL_SIZE;
      for (let i = game.enemyShockwaves.length - 1; i >= 0; i--) {
        const sw = game.enemyShockwaves[i];
        const prevRadius = sw.radius;
        sw.radius += sw.speed * deltaTime;

        // Shake background objects newly swept by the ring this frame (active layer).
        const bgObjs = game._activeBackgroundObjects() || [];
        for (const obj of bgObjs) {
          if (obj.destroyed) continue;
          const cx = obj.position.x + C / 2;
          const cy = obj.position.y + C / 2;
          const d = Math.hypot(cx - sw.x, cy - sw.y);
          if (d <= prevRadius || d > sw.radius) continue;
          obj._playAnimation?.('shake');
        }

        // Apply damage / knockback to entities inside the current ring radius (once each via hitEntities Set)
        const apply = (entity) => {
          if (!entity || entity.hp <= 0) return;
          if (sw.hitEntities.has(entity)) return;
          if ((entity.plane ?? 0) !== sw.plane) return;
          // The player (no shape) is measured from its cell's center; an
          // enemy through the shared hit test, so a shaped one is reached
          // only where it's drawn.
          if (!enemyInRadius(entity, sw.x, sw.y, sw.radius, C / 2)) return;
          sw.hitEntities.add(entity);
          const isSlime = entity.data?.affinities?.includes('goo');
          game.physicsSystem.applyKnockback(entity, sw.x, sw.y, sw.knockback, 0.12);
          if (!isSlime && sw.damage > 0) {
            if (entity === game.player) {
              // Credit the enemy whose landing/detonation threw the ring. The
              // shared path honours a staff block and prints DODGE/BLOCK or the
              // landed amount itself ([damage-number-desync]).
              game.combatSystem._applyBlockableEnemyDamage(entity, sw.owner, sw.damage, { attacker: sw.owner });
            } else {
              // A number only for a blow that landed: takeDamage returns false
              // under iframes/shell form and { dodged } on a dodge.
              const result = entity.takeDamage(sw.damage);
              if (result !== false) {
                const at = enemyVisualAnchor(entity);
                if (result?.dodged) game.combatSystem.createDamageNumber('DODGE', at.x, at.y, '#ffffff');
                else game.combatSystem.createDamageNumber(result?.actualDamage ?? sw.damage, at.x, at.y, '#ffffff');
              }
            }
          }
          // Optional ignite (e.g. Bomb's RipenMechanic detonation) — opt-in via
          // sw.burnDuration so unrelated shockwaves (Giant Slime's leap ring) stay unaffected.
          if (!isSlime && sw.burnDuration > 0) {
            entity.applyStatusEffect('burn', sw.burnDuration);
          }
        };
        apply(game.player);
        for (const enemy of game._activeEnemies()) apply(enemy);

        if (sw.radius >= sw.maxRadius) game.enemyShockwaves.splice(i, 1);
      }
    }

    // Sniper beam fade — instant-hit line render that ages out over its life window.
    if (game.sniperBeams && game.sniperBeams.length) {
      const now = Date.now();
      for (let i = game.sniperBeams.length - 1; i >= 0; i--) {
        if (now - game.sniperBeams[i].createdAt >= game.sniperBeams[i].life) {
          game.sniperBeams.splice(i, 1);
        }
      }
    }

    // Update goo blobs
    const SLIME_TRAIL_DROP_PX = 10;
    const SLIME_TRAIL_DROP_PX_SQ = SLIME_TRAIL_DROP_PX * SLIME_TRAIL_DROP_PX;
    for (const gooBlob of game.gooBlobs) {
      gooBlob.update(deltaTime);

      // Stamp a slime trail along the blob's path (distance-based — stationary blobs don't spam trails)
      const tdx = gooBlob.position.x - gooBlob.trailLastX;
      const tdy = gooBlob.position.y - gooBlob.trailLastY;
      if (tdx * tdx + tdy * tdy >= SLIME_TRAIL_DROP_PX_SQ) {
        this.dropSlimeTrail(gooBlob.position.x, gooBlob.position.y, gooBlob.plane ?? 0);
        gooBlob.trailLastX = gooBlob.position.x;
        gooBlob.trailLastY = gooBlob.position.y;
      }

      // Check collision with player (only if on the same plane)
      // Bat form (Shadow Robe) flies over a goo blob.
      if (game.player && !(game.player.batFormTimer > 0) && (gooBlob.plane ?? 0) === (game.player.plane ?? 0) && gooBlob.isNearEntity(game.player)) {
        game.player.applyStatusEffect('goo', 5.0, 1); // per-frame contact: holds pip 1
      }

      // Check collision with enemies (slimes are immune, must share plane).
      // Unified slime state: non-slime enemies also get the goo status (slow) — not freeze.
      if (game._activeEnemies().length) {
        for (const enemy of game._activeEnemies()) {
          if (enemy.data?.affinities?.includes('goo')) continue; // goo-affinity enemies are immune to goo
          if (gooBlob.owner === enemy) continue; // never slimes the enemy that dropped it
          if ((gooBlob.plane ?? 0) === (enemy.plane ?? 0) && gooBlob.isNearEntity(enemy)) {
            enemy.applyStatusEffect('goo', 5.0, 1); // per-frame contact: holds pip 1
          }
        }
      }
    }

    // Update debris physics
    if (game.debris.length > 0 && game.player) {
      const majorObjects = [game.player];
      if (game._activeEnemies().length) {
        majorObjects.push(...game._activeEnemies());
      }
      game.physicsSystem.updateDebris(game.debris.filter(d => d), majorObjects.filter(o => o));
    }
  }

  /**
   * Per-frame background object animation tick, plus tall-grass bending: grass
   * bends toward whichever entity (player, or nearest enemy if the player isn't
   * close) is passing through it, springs back after a beat, and imprints
   * permanently on a dodge roll.
   *
   * Grass is plane-0-only (see PlaneSystem) — the bend/imprint sources are each
   * gated on inSamePlane(entity, obj) so a Sinkhole dive (player on plane 1,
   * same room/grid as the surface grass) can't bend or imprint grass it isn't
   * actually standing in. Same layer separation as tunnel/underground.
   */
  updateBackgroundObjects(deltaTime) {
    const game = this.game;
    const activeBgObjects = game._activeBackgroundObjects();
    for (const obj of activeBgObjects) {
      if (obj.update) {
        obj.update(deltaTime);
      }

      // Grass bending: animate tall grass as player passes through; imprint on dodge roll.
      // Identity check uses cuttable+cutState so bent chars (/ \) don't break the gate.
      if (!(obj.data && obj.data.cuttable && obj.data.cutState === ',')) continue;
      // Leshy Grove grass is cut by SPACE and read by its '|' glyph; bending it
      // would hide a blade from the grove's own cut check.
      if (obj.leshyGrass) continue;

      // Lazy-init grass state
      if (obj.grassImprinted === undefined) {
        obj.grassImprinted = false;
        obj.grassResetTimer = 0;
        if (!obj.grassRenderOffset) obj.grassRenderOffset = { x: 0, y: 0 };
      }

      // Imprinted grass stays bent — dodge-roll footprint, never auto-resets
      if (obj.grassImprinted) continue; // char and offset remain as stamped

      // Player proximity (highest priority — controls imprint)
      const pdx = obj.position.x - game.player.position.x;
      const pdy = obj.position.y - game.player.position.y;
      const playerInRange = inSamePlane(game.player, obj) &&
        Math.sqrt(pdx * pdx + pdy * pdy) < GRID.CELL_SIZE * 0.7;

      // Find closest enemy in range if player isn't bending this blade
      let bendDx = pdx;
      let entityInRange = playerInRange;
      if (!playerInRange) {
        let closestDist = Infinity;
        for (const enemy of game._activeEnemies()) {
          if (!inSamePlane(enemy, obj)) continue;
          const edx = obj.position.x - enemy.position.x;
          const edy = obj.position.y - enemy.position.y;
          const eDist = Math.sqrt(edx * edx + edy * edy);
          if (eDist < GRID.CELL_SIZE * 0.7 && eDist < closestDist) {
            closestDist = eDist;
            bendDx = edx;
            entityInRange = true;
          }
        }
      }

      if (entityInRange) {
        // Determine bend direction based on whichever entity is bending this blade
        let newChar, newOffset;
        if (bendDx > GRID.CELL_SIZE * 0.25) {
          newChar = '/';
          newOffset = GRID.CELL_SIZE * 0.25;
        } else if (bendDx < -GRID.CELL_SIZE * 0.25) {
          newChar = '\\';
          newOffset = -GRID.CELL_SIZE * 0.25;
        } else {
          newChar = '|';
          newOffset = 0;
        }

        obj.char = newChar;
        obj.grassRenderOffset.x = newOffset;
        obj.grassResetTimer = 0.18; // brief spring-back delay

        // Stamp imprint only for player dodge roll
        if (playerInRange && game.player.dodgeRoll.active && newChar !== '|') {
          obj.grassImprinted = true;
        }
      } else if (obj.grassResetTimer > 0) {
        // Spring-back: hold the bent char a moment before snapping straight
        obj.grassResetTimer -= deltaTime;
        if (obj.grassResetTimer <= 0) {
          obj.char = '|';
          obj.grassRenderOffset.x = 0;
        }
      } else {
        obj.char = '|';
        obj.grassRenderOffset.x = 0;
      }
    }
  }

  /**
   * Melee interaction with loose goo blobs: a swing shoves a blob away from the
   * impact point, and a blade pops it. Both are gated on the blob's spawn
   * invulnerability — during that window a death blob is still flying on the
   * momentum it inherited from the killing blow, and the swing that produced it
   * is usually still alive and overlapping it. Shoving there overwrote the
   * inherited spray with a radial push away from the player's own weapon.
   */
  checkGooBlobHits() {
    const game = this.game;
    if (!game.gooBlobs.length) return;
    const meleeAttacks = game.combatSystem.meleeAttacks;
    for (let bi = game.gooBlobs.length - 1; bi >= 0; bi--) {
      const blob = game.gooBlobs[bi];
      if (blob.expired) { game.gooBlobs.splice(bi, 1); continue; }
      if (blob.isInvulnerable()) continue;

      let hit = false;
      for (const attack of meleeAttacks) {
        const atkR = (attack.radius || GRID.CELL_SIZE) + blob.radius;
        const dx = blob.position.x - attack.position.x;
        const dy = blob.position.y - attack.position.y;
        if (dx * dx + dy * dy < atkR * atkR) {
          if (attack.isBlade) hit = true;
          // One shove per swing, not one per frame the swing is alive.
          if (blob.lastPushAttack !== attack) {
            blob.lastPushAttack = attack;
            const dist = Math.sqrt(dx * dx + dy * dy) || 1;
            blob.velocity.vx += (dx / dist) * GOO_BLOB_PUSH_FORCE;
            blob.velocity.vy += (dy / dist) * GOO_BLOB_PUSH_FORCE;
            const speed = Math.sqrt(blob.velocity.vx ** 2 + blob.velocity.vy ** 2);
            if (speed > GOO_BLOB_MAX_SPEED) {
              blob.velocity.vx = (blob.velocity.vx / speed) * GOO_BLOB_MAX_SPEED;
              blob.velocity.vy = (blob.velocity.vy / speed) * GOO_BLOB_MAX_SPEED;
            }
            blob.stationary = false;
          }
          break;
        }
      }
      if (hit) {
        game.gooBlobs.splice(bi, 1);
        if (Math.random() < 0.05) {
          game.lootSystem.spawnIngredientDrop('g', blob.position.x, blob.position.y, null, null);
        }
      }
    }
  }

  updateEntityTrails(deltaTime) {
    const game = this.game;
    const player = game.player;
    if (!player) return;
    const enemies = game.currentRoom?.enemies ?? [];
    const steamClouds = game.steamClouds;
    const particles = game.particles;

    // Sprint footstep trail: dots while sprinting (unarmed, Boots, Diamond) and moving
    {
      const isSprinting = player.isSprinting() && !player.dodgeRoll.active;
      const speed = Math.sqrt(player.velocity.vx ** 2 + player.velocity.vy ** 2);
      if (isSprinting && speed > 30) {
        player.footstepTimer -= deltaTime;
        if (player.footstepTimer <= 0) {
          const f = player.facing;
          const cx = player.position.x, cy = player.position.y;
          const side = player.footstepSide === 0 ? 0.5 : -0.5;
          const ox = -f.y * GRID.CELL_SIZE * 0.3 * side;
          const oy =  f.x * GRID.CELL_SIZE * 0.3 * side;
          particles.push(tagInteriorPlane(game, createFootstep(cx + ox, cy + oy)));
          player.footstepSide = 1 - player.footstepSide;
          player.footstepTimer = 0.10;
        }
      } else {
        player.footstepTimer = 0;
      }
    }

    // Drip trails: wet (blue) and goo (green) — player and enemies alike
    for (const entity of [player, ...enemies]) {
      this._emitDripTrail(entity, 'wet', 'wetDropTimer', WET_DROP_COLOR, deltaTime);
      this._emitDripTrail(entity, 'goo', 'gooDropTimer', statusEffectColor('goo'), deltaTime);
    }

    // Wet footprints: an enemy with `data.wetFootprints` (the Sniper) leaves
    // a line of wet prints while it walks wet — the one trail that gives away
    // where it went while it can't be seen.
    for (const enemy of enemies) {
      if (enemy.data?.wetFootprints) this._emitWetFootprints(enemy, deltaTime);
    }

    // Steam trail: player
    {
      let playerInSteam = false;
      const px = player.position.x + GRID.CELL_SIZE / 2;
      const py = player.position.y + GRID.CELL_SIZE / 2;
      for (const cloud of steamClouds) {
        const dx = px - cloud.x, dy = py - cloud.y;
        if (dx * dx + dy * dy <= cloud.radius * cloud.radius) { playerInSteam = true; break; }
      }
      if (playerInSteam) {
        player.steamTrailTimer -= deltaTime;
        if (player.steamTrailTimer <= 0) {
          particles.push(tagInteriorPlane(game, createSteamPuff(player.position.x, player.position.y)));
          player.steamTrailTimer = 0.12 + Math.random() * 0.06;
        }
      } else {
        player.steamTrailTimer = 0;
      }
    }

    // Steam trail: enemies
    for (const enemy of enemies) {
      let enemyInSteam = false;
      const ex = enemy.position.x + GRID.CELL_SIZE / 2;
      const ey = enemy.position.y + GRID.CELL_SIZE / 2;
      for (const cloud of steamClouds) {
        const dx = ex - cloud.x, dy = ey - cloud.y;
        if (dx * dx + dy * dy <= cloud.radius * cloud.radius) { enemyInSteam = true; break; }
      }
      if (enemyInSteam) {
        enemy.steamTrailTimer = (enemy.steamTrailTimer || 0) - deltaTime;
        if (enemy.steamTrailTimer <= 0) {
          const at = enemyVisualAnchor(enemy);
          particles.push(tagInteriorPlane(game, createSteamPuff(at.x, at.y)));
          enemy.steamTrailTimer = 0.15 + Math.random() * 0.07;
        }
      } else {
        enemy.steamTrailTimer = 0;
      }
    }
  }

  _emitWetFootprints(enemy, deltaTime) {
    const speed = Math.hypot(enemy.velocity.vx, enemy.velocity.vy);
    if (!enemy.statusEffects?.wet?.active || speed < 20) {
      this._wetFootprints.delete(enemy);
      return;
    }
    const prints = this._wetFootprints.get(enemy) ?? { timer: 0, side: 0 };
    this._wetFootprints.set(enemy, prints);
    prints.timer -= deltaTime;
    if (prints.timer > 0) return;
    // Offset each print to one side of the walking direction, alternating.
    const nx = enemy.velocity.vx / speed, ny = enemy.velocity.vy / speed;
    const side = prints.side === 0 ? 0.5 : -0.5;
    const ox = -ny * GRID.CELL_SIZE * 0.3 * side;
    const oy =  nx * GRID.CELL_SIZE * 0.3 * side;
    this.game.particles.push(tagInteriorPlane(this.game,
      createFootstep(enemy.position.x + ox, enemy.position.y + oy, WET_DROP_COLOR, WET_FOOTPRINT_LIFETIME)));
    prints.side = 1 - prints.side;
    prints.timer = WET_FOOTPRINT_INTERVAL;
  }

  // Drip trail for a soaking status (wet, goo) on the player or an enemy: one
  // or two drops at the entity's feet, faster while the status is fresh.
  // `timerKey` names the entity's own emission timer for that status.
  _emitDripTrail(entity, effect, timerKey, color, deltaTime) {
    const status = entity.statusEffects?.[effect];
    if (!status?.active) {
      entity[timerKey] = 0;
      return;
    }
    entity[timerKey] -= deltaTime;
    if (entity[timerKey] > 0) return;
    const dropCount = Math.random() < 0.4 ? 2 : 1;
    const at = enemyVisualAnchor(entity); // the player has no anchor, so it drips from its position
    for (let d = 0; d < dropCount; d++) {
      this.game.particles.push(tagInteriorPlane(this.game, createWetDrop(at.x, at.y, color)));
    }
    const left = status.duration;
    entity[timerKey] = left > 4 ? 0.10 : left > 2 ? 0.14 : 0.20;
  }

  spawnImpactEffects(impactEffects) {
    if (!impactEffects || !impactEffects.length) return;
    const game = this.game;
    const particles = game.particles;
    const IMPACT_CHARS = {
      burn:   ['!', '+', '.'],
      stun:   ['+', '*', '.'],
      freeze: ['*', '+', '.'],
      poison: ['+', '.', 'o']
    };
    for (const fx of impactEffects) {
      if (fx.effect === 'chaff') {
        const chaffParticles = createChaff(fx.x + GRID.CELL_SIZE / 2, fx.y + GRID.CELL_SIZE / 2);
        for (const particle of chaffParticles) {
          particles.push(tagInteriorPlane(game, {
            x: particle.position.x,
            y: particle.position.y,
            vx: particle.velocity.vx,
            vy: particle.velocity.vy,
            life: particle.lifetime,
            maxLife: particle.maxLifetime,
            char: particle.char,
            color: particle.color,
            isImpact: true
          }));
        }
      } else {
        const chars = IMPACT_CHARS[fx.onHit] || ['+', '.'];
        for (let i = 0; i < 5; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 40 + Math.random() * 60;
          const life = 0.2 + Math.random() * 0.3;
          particles.push(tagInteriorPlane(game, {
            x: fx.x + GRID.CELL_SIZE / 2,
            y: fx.y + GRID.CELL_SIZE / 2,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life,
            maxLife: life,
            char: chars[Math.floor(Math.random() * chars.length)],
            color: fx.color || '#ffffff',
            isImpact: true
          }));
        }
      }
    }
  }

  /**
   * Enemy death detritus: gray debris pieces, or GooBlobs for goo-affinity
   * enemies (slimes). If the killing blow carried knockback, the enemy's
   * launch velocity is still on it (knockback status outlives the hit), so
   * the pieces inherit it and spray in the hit direction.
   * hutPlane: pass true from interior death loops (hut/dungeon) so overlays
   * render the pieces; surface deaths tag the enemy's plane instead.
   */
  spawnDeathDetritus(enemy, { hutPlane = false } = {}) {
    const game = this.game;
    const cx = enemy.position.x + GRID.CELL_SIZE / 2;
    const cy = enemy.position.y + GRID.CELL_SIZE / 2;
    // Half the launch velocity — full knockback speed reads as the pieces
    // outrunning the hit.
    const inheritVelocity =
      enemy.isKnockedBack?.() &&
      Number.isFinite(enemy.velocity?.vx) && Number.isFinite(enemy.velocity?.vy)
        ? { vx: enemy.velocity.vx * 0.5, vy: enemy.velocity.vy * 0.5 }
        : null;
    const count = 4 + Math.floor(Math.random() * 3); // 4-6 pieces

    if (enemy.data?.affinities?.includes('goo')) {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 1.0;
        const speed = 40 + Math.random() * 30;
        const vx = Math.cos(angle) * speed + (inheritVelocity?.vx ?? 0);
        const vy = Math.sin(angle) * speed + (inheritVelocity?.vy ?? 0);
        const blob = new GooBlob(cx, cy, performance.now(), false, vx, vy, 2.0);
        blob.plane = enemy.plane ?? 0;
        blob.hutPlane = hutPlane;
        game.gooBlobs.push(blob);
      }
      while (game.gooBlobs.length > MAX_GOO_BLOBS) game.gooBlobs.shift();
      return;
    }

    const pieces = createDebris(cx, cy, count, '#666666', inheritVelocity);
    for (const piece of pieces) {
      if (hutPlane) piece.hutPlane = true;
      else piece.plane = enemy.plane ?? 0;
      // Reuse the dying enemy's already-resolved collisionMap so pieces get
      // pushed out of border/interior walls in whatever room (surface or
      // interior) the enemy actually died in.
      piece.setCollisionMap(enemy.collisionMap);
      game.debris.push(piece);
      game.physicsSystem.addEntity(piece);
    }
    if (game.debris.length > MAX_DEBRIS) {
      game.physicsSystem.removeEntities(game.debris.splice(0, game.debris.length - MAX_DEBRIS));
    }
  }

  // ── Trail tiles ────────────────────────────────────────────────────────

  // Stamp a trail tile of `type` at (x, y). Overlapping nearby same-type tiles
  // bump their overlap counter and grow to maxR — moving entities leave a
  // thinning trail, lingering ones accumulate a thicker pool. Lifetime is the
  // per-tile decay; enemy fire/ice trails pass the enemy's configured trailDuration.
  dropTrailTile(x, y, type, plane = 0, lifetime = 7.0) {
    if (!this.game.puddles) return;
    const baseR = GRID.CELL_SIZE / 8;          // Quarter-cell side at spawn (thin trail)
    const maxR = GRID.CELL_SIZE / 4;           // Half-cell side at max growth (thick pool)

    // Count visual overlaps with existing same-type tiles on this plane, and
    // bump each touched tile's overlap counter. A tile rendered at half-width
    // snaps to full once its overlap count reaches 2 — so the middle of any
    // continuous trail thickens while the endpoints stay thin.
    let newCount = 0;
    for (const p of this.game.puddles) {
      if (p.type !== type) continue;
      if ((p.plane ?? 0) !== plane) continue;
      const dx = p.position.x - x;
      const dy = p.position.y - y;
      if (Math.abs(dx) < p.radius + maxR && Math.abs(dy) < p.radius + maxR) {
        p.overlapCount = (p.overlapCount ?? 0) + 1;
        if (p.overlapCount >= 2) p.radius = maxR;
        p.age = 0;
        newCount++;
      }
    }

    const newPuddle = new Puddle(x, y, newCount >= 2 ? maxR : baseR, type, plane, {
      shape: 'square', opaque: true, lifetime
    });
    newPuddle.overlapCount = newCount;
    // Tag with the active interior so the render path filters surface vs interior puddles.
    tagInteriorPlane(this.game, newPuddle);
    this.game.puddles.push(newPuddle);
    return newPuddle;
  }

  dropSlimeTrail(x, y, plane) {
    return this.dropTrailTile(x, y, 'slimeTrail', plane ?? 0, 7.0);
  }

  // Stamp a disk of trail tiles for an enemy's fire/ice trail.
  // `radius` controls the disk coverage of each drop event.
  // `duration` is the per-tile lifetime in seconds from the enemy's trailMechanic config.
  spawnEnemyTrailPuddle(x, y, type, radius, plane, duration) {
    if (!this.game.puddles) return;
    const p = plane ?? 0;
    const life = duration ?? 7.0;
    this.dropTrailTile(x, y, type, p, life);
    const RING_TILES = 6;
    const RING_RADIUS = radius * 0.6;
    for (let i = 0; i < RING_TILES; i++) {
      const a = (i / RING_TILES) * Math.PI * 2;
      this.dropTrailTile(x + Math.cos(a) * RING_RADIUS, y + Math.sin(a) * RING_RADIUS, type, p, life);
    }
  }
}
