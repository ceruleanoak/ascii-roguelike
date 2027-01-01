import { isLeaping } from './leap.js';
import { DEATH_CAUSES } from '../data/deathCauses.js';
import { PHYSICS, GRID, BACKGROUND_OBJECT_VARIANTS, WATER_COLORS } from '../game/GameConfig.js';
import {
  PLANE_TUNNEL,
  planeOf,
  inSamePlane,
  objectOnPlane,
  lootOnActiveLayer,
} from './PlaneSystem.js';
import { clearStatusEffect } from './StatusEffects.js';
import { applyLavaContact } from './LavaContact.js';
import { isOnMetalPlatform, metalPlatformCovers } from './MetalPlatformSystem.js';
import { wetPipCount, wetPipSpeed } from './StatusEffectSystem.js';
import { destroyWetOils } from './ConsumableSlotBreaks.js';
import { isDousedByDeepWater, douseCarriedTorches } from './TorchDousing.js';
import { ChargeMechanic } from '../entities/enemyMechanics/ChargeMechanic.js';
import { interruptDashes } from '../entities/enemyMechanics/dashInterrupt.js';
import { cancelParry } from '../entities/enemyMechanics/ParryMechanic.js';
import { DEEP_LAVA_SPEED } from './DeepLava.js';
import { isMireTile } from './MireLake.js';
import { playHealTick } from './combatSounds.js';
import { BackgroundObjectIndex } from './backgroundObjectIndex.js';
import { noteSpikedWallContact, touchesSpikedWall } from './dungeonSpikedWalls.js';

// Re-exported so existing imports (e.g. Enemy.js) keep working.
// New code should import directly from PlaneSystem.
export { inSamePlane };

// Deflector triangles collide at 80% of the drawn cell, centered — a forgiving
// hitbox so the player isn't stopped by a hair's-width graze of the hypotenuse
// while still reading as "the same triangle" visually. Rendering (see
// ExploreRenderer._drawDeflectorTriangle) intentionally stays at full cell
// size; only the collision box is inset.
const DEFLECTOR_TRIANGLE_HITBOX_SCALE = 0.8;
// Soft contact (resolveEntityContacts / resolveBodyContacts): two entities
// closer than this are pushed apart, up to this much velocity at full overlap.
const SOFT_CONTACT_DIST = GRID.CELL_SIZE * 1.2;
const SOFT_CONTACT_FORCE = 120;
// A rolling player passes through what it would otherwise be pushed off. That
// includes the Red Warrior's ram, which throws what it hits straight along the
// roll (RollDamageMechanic): the push would throw it sideways as well. A leap
// closes on its prey and holds it, so it isn't pushed off either.
const rollsThrough = (body) => body.dodgeRoll?.active || isLeaping(body);
// Run `fn` with `entity` as game.player when it is a player body — game.player
// or a Mist Battle Act 2 body, each wearing its own gear (bug #534). Returns
// whether `fn` ran.
function asPlayerBody(game, entity, fn) {
  return game.mistBattleSystem?.asPlayerBody(entity, fn) ?? (entity === game.player && (fn(), true));
}

// entity.hookedByWhip traversal (px/sec) — a whip strike landing on a Stump,
// Tree, or the Whip Trial's hook posts grabs on and reels the player in.
// Originated as the Whip Trial's own WHIP_TRIAL_PULL_SPEED (DungeonPuzzleSystem);
// moved here once CombatSystem grew a second trigger source (ordinary Stump/
// Tree terrain) so every trigger shares one arrival/i-frame contract instead
// of each reimplementing the traversal.
const WHIP_PULL_SPEED = 280;
// Momentum carried into normal movement on arrival (a "dash" continuation) —
// half the pull speed, in the pull's final direction of travel; decays via
// ordinary PHYSICS.FRICTION once hookedByWhip clears below.
const WHIP_PULL_MOMENTUM_SPEED = WHIP_PULL_SPEED * 0.5;

// How far off the grid line (px) a blocked Maze turn still slips into the
// corridor. Just under half a cell, so every offset slides toward the
// nearer line; an exact half-cell straddle stays put.
const CORNER_SLIP_PX = GRID.CELL_SIZE * 0.45;

// Marks a high-speed wall/object slam in Enemy.takeDamage's opts.impact. The
// enemy records it as the source of the iframes that slam starts, which is how
// a ricocheting enemy takes one slam per iframe window rather than one per bounce.
const IMPACT_HIT_ID = 'impact';

// A slam that hurts also adds a dizzy pip.
const SLAM_DIZZY_SECONDS = 4.0;

// What a wall or solid object costs an enemy that slams into it. A Dungeon's
// walls are its hazard: an enemy knocked into one there takes DUNGEON_SLAM_DAMAGE,
// or SPIKED_SLAM_DAMAGE where the wall is spiked, so a hero with nothing but a
// Punch has a real weapon in the layout. An enemy's own dash into a wall is not
// a knock, and costs it 1 everywhere.
const SLAM_DAMAGE = 1;
const DUNGEON_SLAM_DAMAGE = 2;
const SPIKED_SLAM_DAMAGE = 3; // a Spiked Wall (dungeonSpikedWalls.js)

// (newX, newY) is where the blocked move was headed.
function slamDamage(entity, room, collision, newX, newY) {
  if (room?.type !== 'DUNGEON_FLOOR' || !entity.isKnockedBack?.()) return SLAM_DAMAGE;
  const { x, y } = entity.position;
  const width = entity.width || GRID.CELL_SIZE;
  const height = entity.height || GRID.CELL_SIZE;
  const spiked = (collision.x && touchesSpikedWall(room, newX, y, width, height))
    || (collision.y && touchesSpikedWall(room, x, newY, width, height));
  return spiked ? SPIKED_SLAM_DAMAGE : DUNGEON_SLAM_DAMAGE;
}

// True when an enemy is moving fast enough for a speed collision (wall
// ricochet or enemy-enemy bump) to hurt it. A jumper's own leap is excluded:
// a Frog's water jump (190) clears the threshold, so every swim into a rock
// cost it 1 HP. Its leap is aimed movement, not a launch — only knockback
// (a Bat swing, a shockwave) can slam a jumper.
function isSlamSpeed(entity, speedSq) {
  if (speedSq < PHYSICS.HIGH_SPEED_COLLISION_THRESHOLD ** 2) return false;
  if (entity.movementStyle === 'jumper' && !entity.isKnockedBack?.()) return false;
  return true;
}

export class PhysicsSystem {
  constructor() {
    this.entities = [];
    // Per-cell lookup of the Background Objects, rebuilt each update(), so an
    // entity's checks read only the objects near it (see backgroundObjectIndex.js).
    this.objectIndex = new BackgroundObjectIndex();
  }

  /** The objects of `backgroundObjects` near the rect (x, y, w, h), in list order. */
  _objectsNear(backgroundObjects, x, y, w, h, margin) {
    return this.objectIndex.near(backgroundObjects, x, y, w, h, margin);
  }

  addEntity(entity) {
    if (!this.entities.includes(entity)) {
      this.entities.push(entity);
    }
  }

  removeEntity(entity) {
    const index = this.entities.indexOf(entity);
    if (index > -1) {
      this.entities.splice(index, 1);
    }
  }

  // Drop many entities at once (one pass, not an indexOf per entity).
  removeEntities(list) {
    if (!list.length) return;
    const gone = new Set(list);
    this.entities = this.entities.filter(e => !gone.has(e));
  }

  clear() {
    this.entities = [];
  }

  /**
   * Apply knockback to an entity away from a source position.
   * Reads entity.knockbackResistance (0 = none, 1 = immune) to scale force.
   */
  applyKnockback(entity, sourceX, sourceY, force, duration = 0.2) {
    const cx = entity.position.x + GRID.CELL_SIZE / 2;
    const cy = entity.position.y + GRID.CELL_SIZE / 2;
    const dx = cx - sourceX;
    const dy = cy - sourceY;
    const dist = Math.sqrt(dx * dx + dy * dy) || 1;
    this._applyKnockbackForce(entity, dx / dist, dy / dist, force, duration);
  }

  /**
   * Apply knockback to an entity along an explicit direction vector.
   * Use when the direction is independent of source position (e.g. boulders).
   */
  applyKnockbackDir(entity, dirX, dirY, force, duration = 0.2) {
    const dist = Math.sqrt(dirX * dirX + dirY * dirY) || 1;
    this._applyKnockbackForce(entity, dirX / dist, dirY / dist, force, duration);
  }

  /**
   * Freeze an entity's position integration for a short duration.
   * Takes the max of any existing timer so multiple simultaneous hits don't fight.
   */
  applyHitstop(entity, duration) {
    if (!entity) return;
    entity.hitstopTimer = Math.max(entity.hitstopTimer ?? 0, duration);
  }

  /**
   * Knockback for a player damage event, using the shared default force unless
   * the caller tunes its own. Skips no-ops (dodge/block/immune/invulnerable)
   * so a miss never shoves the player. Call at every player.takeDamage() site
   * unless the source has no meaningful origin (DoT ticks, self-inflicted) or
   * already applies its own custom knockback.
   */
  applyDamageKnockback(player, result, sourceX, sourceY, force = PHYSICS.DEFAULT_DAMAGE_KNOCKBACK) {
    if (!result || result === false || result.dodged || result.blocked || result.immune) return;
    this.applyKnockback(player, sourceX, sourceY, force);
  }

  /**
   * Additive velocity impulse, mass-scaled. Unlike applyKnockback this does not
   * override existing velocity — it nudges it. Used for recoil and soft contact.
   */
  applyImpulse(entity, dirX, dirY, force) {
    const dist = Math.sqrt(dirX * dirX + dirY * dirY) || 1;
    const massScale = 1 / (entity.mass ?? 1);
    entity.velocity.vx += (dirX / dist) * force * massScale;
    entity.velocity.vy += (dirY / dist) * force * massScale;
  }

  /**
   * Soft separation pass: gently push the player and any overlapping enemies apart.
   * Prevents stacking without using knockback (no status effects, no resistance).
   * Call once per frame after the main physics update.
   */
  resolveEntityContacts(player, enemies) {
    if (rollsThrough(player)) return;
    for (const enemy of enemies) {
      if (enemy.destroyed) continue;
      if (enemy.sapping) continue; // Sapping enemies are intentionally on the player — no separation
      if (enemy.isBossEntity) continue; // Boss entities own their movement — separation would prevent grabs
      if (enemy.chargeState === 'charging') continue; // Charging enemies (boar) plow through — soft push would cancel the dash hit
      if (enemy.data?.bump) continue; // Bumpers resolve contact by glyph box (BumpMechanic) — a 1.2-cell push would hold the glyphs apart
      if (!inSamePlane(player, enemy)) continue; // Cross-plane enemies are non-interactive
      // Still flying from a ram: the Red Warrior ends the roll right behind it
      if (player.dodgeRoll.type === 'damage' && enemy.isKnockedBack()) continue;
      // Fully knockback-immune enemies (the Training Dummy on its stick) are
      // rooted: the player slides off them instead of shoving them around.
      // So is a pinned one: the push would throw a light beast out of its pin.
      this._softPush(player, enemy, (enemy.knockbackResistance ?? 0) < 1 && !(enemy.pinnedDuration > 0));
    }
  }

  /**
   * The same soft separation between Player bodies — the Mist Battle's Act 2
   * bodies, which otherwise walk through each other and stack. Every pair
   * inside SOFT_CONTACT_DIST is pushed apart equally. A body mid-roll passes
   * through the others the way the player rolls through enemies, and a body a
   * Great Hand holds is left where the hand put it. The caller runs this after
   * steering and before the physics step: a steered body's velocity is set
   * fresh every frame, so a push added after the step would be lost.
   */
  resolveBodyContacts(bodies) {
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      if (rollsThrough(a) || a.grabbed) continue;
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        if (rollsThrough(b) || b.grabbed || !inSamePlane(a, b)) continue;
        this._softPush(a, b, true);
      }
    }
  }

  // The push both contact passes share: inside SOFT_CONTACT_DIST of `b`, `a`
  // is nudged away along the line of centers, harder the deeper the overlap,
  // and `b` the opposite way when `pushB` (false = `b` is rooted).
  _softPush(a, b, pushB) {
    const dx = a.position.x - b.position.x;
    const dy = a.position.y - b.position.y;
    // A corrupted (NaN) position must not propagate to the other entity:
    // Math.sqrt(NaN) || 1 yields 1, which passes the overlap check below.
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
    const dist = Math.sqrt(dx * dx + dy * dy) || 1;
    if (dist >= SOFT_CONTACT_DIST) return;
    const force = SOFT_CONTACT_FORCE * (SOFT_CONTACT_DIST - dist) / SOFT_CONTACT_DIST;
    this.applyImpulse(a, dx, dy, force);
    if (pushB) this.applyImpulse(b, -dx, -dy, force);
  }

  /**
   * Knocked-away chain: an enemy flying from knockback bowls over any enemy it
   * collides with — the struck enemy departs at the flyer's current speed along
   * the line of centers (billiard-style deflection: an enemy offset to the left
   * of the flight path is sent at a matching leftward angle), and inherits the
   * knocked-away state so the chain continues. Already-flying enemies are
   * skipped so two enemies travelling together don't re-launch each other.
   * Velocity transfer routes through _applyKnockbackForce, so mass/knockback
   * resistance scale the inherited speed and state interruption applies.
   * Call once per frame after the physics update.
   */
  propagateKnockAway(enemies) {
    const CONTACT_DIST = GRID.CELL_SIZE * 1.1;
    const MIN_CHAIN_SPEED = 80; // slower than this won't bowl anything over
    for (const enemy of enemies) {
      if (enemy.dead || !enemy.isKnockedBack?.()) continue;
      const speed = Math.sqrt(enemy.velocity.vx ** 2 + enemy.velocity.vy ** 2);
      if (speed < MIN_CHAIN_SPEED) continue;
      for (const other of enemies) {
        if (other === enemy || other.dead) continue;
        if (other.isKnockedBack?.()) continue;
        if (!inSamePlane(enemy, other)) continue;
        const dx = other.position.x - enemy.position.x;
        const dy = other.position.y - enemy.position.y;
        if (!Number.isFinite(dx) || !Number.isFinite(dy)) continue;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist >= CONTACT_DIST) continue;
        // Only contacts on the flyer's leading side are impacts — an enemy
        // grazed on the trailing side shouldn't launch backward into the flyer.
        if (dx * enemy.velocity.vx + dy * enemy.velocity.vy <= 0) continue;
        const nx = dist > 0 ? dx / dist : enemy.velocity.vx / speed;
        const ny = dist > 0 ? dy / dist : enemy.velocity.vy / speed;
        const remaining = Math.max(enemy.statusEffects?.knockback?.duration ?? 0, 0.2);
        this._applyKnockbackForce(other, nx, ny, speed, remaining);
      }
    }
  }

  /**
   * Speed collision: an enemy moving at/above PHYSICS.HIGH_SPEED_COLLISION_THRESHOLD
   * that runs into another enemy deals 1 damage to both and knocks the struck
   * enemy away; the fast enemy halves its own velocity (its wall-hit counterpart
   * lives in updateEntity's collision block). Unlike propagateKnockAway this
   * doesn't require the flyer to be in a knockback state — any fast-moving
   * enemy (charge dash, knockback, etc.) can trigger it, except a jumper
   * mid-leap (see isSlamSpeed). Resolves at most one
   * collision per fast enemy per frame. Call once per frame after physics update.
   */
  resolveSpeedCollisions(enemies, combatSystem = null) {
    const CONTACT_DIST = GRID.CELL_SIZE * 1.1;
    const { SPEED_COLLISION_KNOCKBACK: KNOCKBACK } = PHYSICS;

    // Tick down the grace window once per frame for every enemy, regardless
    // of whether it participates in a collision below.
    for (const enemy of enemies) {
      if (enemy.speedCollisionGraceFrames > 0) enemy.speedCollisionGraceFrames--;
    }

    for (const enemy of enemies) {
      if (enemy.dead) continue;
      if (enemy.speedCollisionGraceFrames > 0) continue; // just hit — skip as driver
      if (!isSlamSpeed(enemy, enemy.velocity.vx ** 2 + enemy.velocity.vy ** 2)) continue;
      for (const other of enemies) {
        if (other === enemy || other.dead) continue;
        if (other.speedCollisionGraceFrames > 0) continue; // just hit — skip as target
        if (!inSamePlane(enemy, other)) continue;
        // A Giant Slime and its split children never bump for damage: contact
        // between them at any speed is the re-merge (ReformMechanic), and the
        // child's spawn iframes cover its high-speed launch out of the boss.
        if (enemy.parentRef === other || other.parentRef === enemy) continue;
        const dx = other.position.x - enemy.position.x;
        const dy = other.position.y - enemy.position.y;
        if (!Number.isFinite(dx) || !Number.isFinite(dy)) continue;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist >= CONTACT_DIST) continue;

        const enemyDamaged = enemy.takeDamage(1);
        const otherDamaged = other.takeDamage(1);
        if (enemyDamaged) combatSystem?.createDamageNumber(1, enemy.position.x, enemy.position.y, '#ff4444');
        if (otherDamaged) combatSystem?.createDamageNumber(1, other.position.x, other.position.y, '#ff4444');
        const nx = dist > 0 ? dx / dist : 1;
        const ny = dist > 0 ? dy / dist : 0;
        this._applyKnockbackForce(other, nx, ny, KNOCKBACK, 0.2);
        this._applyKnockbackForce(enemy, -nx, -ny, KNOCKBACK, 0.2);
        break; // one collision resolved per fast enemy per frame
      }
    }
  }

  _applyKnockbackForce(entity, nx, ny, force, duration) {
    const massResistance = 1 - (1 / (entity.mass ?? 1));
    const resistance = Math.max(massResistance, entity.knockbackResistance ?? 0);
    if (resistance >= 1) return;
    const scaledForce = force * (1 - resistance);
    entity.velocity.vx = nx * scaledForce;
    entity.velocity.vy = ny * scaledForce;
    // Knocked back breaks a parry winding up or open (ParryMechanic). The
    // status core covers the enemy knockback status; this covers the player,
    // whose knockback is velocity alone.
    cancelParry(entity);
    // Only enemies carry the knockback status (it idles their AI); the
    // player's knockback is the velocity alone (bug #416).
    if (entity.statusEffects?.knockback) entity.applyStatusEffect('knockback', duration);

    // Knocked away interrupts in-flight telegraphs (attack windup, every
    // dash — interruptDashes) so they don't resume mid-air or fire on landing. The AI
    // loop already idles the main state machine while knockback is active.
    // An interrupted attack hands the turn to the enemy's other attack kind
    // (ChargeMechanic: charge ↔ melee) rather than re-arming the same one.
    // A spine enemy winds up inside Strike, which reads an expired windup as
    // "swing now"; leaving Strike is the cancel (as Enemy.takeDamage does), or
    // the swing lands the moment the knockback ends (#559). Unlike damage,
    // knockback cancels windupImmune swings too, as it always meant to.
    if (entity.stateMachine?.current === 'strike' && entity.windupTimer > 0) {
      entity.windupTimer = 0;
      entity.stateMachine.transition(entity, null, 'approach', 'windup knocked away');
      ChargeMechanic.onMeleeInterrupted(entity);
    } else if (entity.state === 'windup') {
      entity.state = 'chase';
      entity.windupTimer = 0;
      ChargeMechanic.onMeleeInterrupted(entity);
    }
    interruptDashes(entity);
  }

  update(deltaTime, backgroundObjects = [], room = null, combatSystem = null) {
    // Reset dry mud activation timers — only tiles overlapped this frame accumulate
    if (backgroundObjects) {
      for (const obj of backgroundObjects) {
        if (obj._mudActTimer) obj._mudActTimer = 0;
      }
    }
    // Objects move between frames (a rolling boulder, a pushed rock), so the
    // index is rebuilt from their current hitboxes once per update.
    this.objectIndex.build(backgroundObjects);
    const waterResults = [];
    for (const entity of this.entities) {
      const result = this.updateEntity(entity, deltaTime, backgroundObjects, room, combatSystem);
      if (result) waterResults.push({ entity, ...result });
    }
    return waterResults;
  }

  updateEntity(entity, deltaTime, backgroundObjects = [], room = null, combatSystem = null) {
    if (!entity.position || !entity.velocity) return null;

    // Whip-pull in progress: reel the entity toward the grabbed point,
    // bypassing normal velocity integration entirely (same "external system
    // owns position this frame" shape as carriedBySpear/pinnedDuration
    // below). Trigger sites (DungeonPuzzleSystem's hook posts, CombatSystem's
    // Stump/Tree whip hits) only ever set the target — arrival, cleanup, and
    // the damage-immunity while airborne all live here so every trigger
    // source behaves identically.
    if (entity.hookedByWhip) {
      const { targetX, targetY } = entity.hookedByWhip;
      const dx = targetX - entity.position.x;
      const dy = targetY - entity.position.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      // Re-armed every tick (rather than set once) so it can't lapse
      // mid-pull regardless of frame ordering against a takeDamage call.
      if (entity.invulnerabilityTimer !== undefined) {
        entity.invulnerabilityTimer = Math.max(entity.invulnerabilityTimer, deltaTime + 0.05);
      }
      // Arrival is step-based (would this frame's move reach/pass the
      // target?), not a fixed distance threshold — a threshold left the
      // door open for a fast pull to overshoot past the target in one
      // frame, landing within the threshold on the FAR side; dx/dy would
      // then point backward (target minus an overshot position), handing
      // the momentum dash below a reversed direction. Snapping as soon as
      // the step would reach the target means dx/dy are always read while
      // still approaching, so the direction can never flip.
      const step = WHIP_PULL_SPEED * deltaTime;
      if (dist <= step || dist < 0.001) {
        entity.position.x = targetX;
        entity.position.y = targetY;
        entity.hookedByWhip = null;
        // Carry a dash of momentum out of the pull instead of hard-stopping.
        // Ordinary friction (below, once this early-return no longer
        // applies) bleeds it off.
        if (dist > 0.001) {
          entity.velocity.vx = (dx / dist) * WHIP_PULL_MOMENTUM_SPEED;
          entity.velocity.vy = (dy / dist) * WHIP_PULL_MOMENTUM_SPEED;
        } else {
          entity.velocity.vx = 0;
          entity.velocity.vy = 0;
        }
      } else {
        entity.position.x += (dx / dist) * step;
        entity.position.y += (dy / dist) * step;
      }
      return null;
    }

    // Hitstop: freeze position integration, tick timer
    if (entity.hitstopTimer > 0) {
      entity.hitstopTimer = Math.max(0, entity.hitstopTimer - deltaTime);
      return null;
    }

    // Carried by thrown spear: TrapSystem owns position this frame — skip all physics
    if (entity.carriedBySpear) return null;

    // Pinned to wall/object (spear throw): incoming knockback breaks it, otherwise frozen.
    // A snare (or Bolo) is an Infinity pin and never breaks this way — a hit's
    // knockback on a light beast (Frog, mass 0.5) would otherwise free it.
    if (entity.pinnedDuration > 0) {
      const spd = Math.sqrt(entity.velocity.vx ** 2 + entity.velocity.vy ** 2);
      if (spd > 80 && entity.pinnedDuration !== Infinity) {
        entity.pinnedDuration = 0; // New knockback breaks the pin
      } else {
        entity.pinnedDuration = Math.max(0, entity.pinnedDuration - deltaTime);
        entity.velocity.vx = 0;
        entity.velocity.vy = 0;
      }
    }

    // Apply acceleration
    if (entity.acceleration) {
      entity.velocity.vx += entity.acceleration.ax * deltaTime;
      entity.velocity.vy += entity.acceleration.ay * deltaTime;
    }

    // Detect terrain overlap first (affects friction and velocity)
    let onIce = false;
    let inLiquid = false;
    let liquidState = 'normal';
    let electricCurrent = null; // the electrified tile's weaker current, if any
    let imbuePoolWater = false; // standing in the Giant Slime's broken Imbue Pool ice
    let inDeepWaterTile = false; // Deep water (BackgroundObject.deepWater) — see velocityMultiplier below
    let inMireTile = false; // Mire (MireLake.js) — every Mire tile climbs wet Pips
    let inGrass = false;
    let inMud = false; // Wet mud — heavier than water, dodge roll bypasses
    let slowingMultiplier = 1.0; // For numeric slowing values (trees, stumps)
    let hitTrunk = false; // moving into a slamsAtSpeed object this frame
    let damagingLiquid = null; // Track lava damage
    let inDeepLava = false; // Deep Lava (BackgroundObject.deepLava) — see velocityMultiplier below
    let healingLiquid = null; // Track hot spring heal
    let onSlopeDirection = null; // Ascent room slope push direction
    let onCurrentDirection = null; // Yellow zone river current push direction
    let inDeepSnow = false;
    let inCompactedSnow = false;
    const isProjectile = entity.type === 'bullet' || entity.type === 'arrow';

    // Reset per-frame terrain flags (read by Player.updateDodgeRoll with 1-frame lag)
    if (!isProjectile) {
      entity.isOnSlope = false;
      entity.isOnIce   = false;
    }

    if (!isProjectile && !entity.ignoreBackgroundCollision && backgroundObjects && backgroundObjects.length > 0) {
      const entityPlane = planeOf(entity);
      const metalPlatform = room?.metalPlatform;
      const entityBox = {
        x: entity.position.x,
        y: entity.position.y,
        width: entity.width || GRID.CELL_SIZE,
        height: entity.height || GRID.CELL_SIZE
      };
      const overlapsEntity = (objBox) =>
        entityBox.x < objBox.x + objBox.width && entityBox.x + entityBox.width > objBox.x &&
        entityBox.y < objBox.y + objBox.height && entityBox.y + entityBox.height > objBox.y;

      // Deep snow compacts once the entity wading it steps off, so the
      // compacted trail forms behind it and the tile underfoot keeps its
      // heavy slow (see the deep-snow check below). The tile it left can be
      // anywhere it was knocked or blinked from, so this reads every deep-snow
      // tile rather than only the objects near the entity.
      for (const obj of this.objectIndex.deepSnowIn(backgroundObjects)) {
        if (obj.compactor !== entity || obj.destroyed) continue;
        if (!objectOnPlane(obj, entityPlane)) continue;
        if (!overlapsEntity(obj.getHitbox())) this._compactSnow(obj, room);
      }

      const nearby = this._objectsNear(backgroundObjects,
        entityBox.x, entityBox.y, entityBox.width, entityBox.height, 0);
      for (const obj of nearby) {
        if (obj.destroyed) continue;
        if (!objectOnPlane(obj, entityPlane)) continue;

        const objBox = obj.getHitbox();
        const overlapping = overlapsEntity(objBox);

        if (overlapping) {
          // Check for slope tiles (Ascent room — push entity in slope direction)
          if (obj.slope) {
            onSlopeDirection = obj.slopeDirection;
            entity.isOnSlope = true; // For dodge roll slope-lock mechanic
          }

          // Check for water/lava/mud (~)
          if (obj.char === '~') {
            const isLavaObj = obj.typeId ? obj.typeId === 'lava'
                                         : (obj.damaging && obj.damage);
            const isMudObj  = obj.typeId ? (obj.typeId === 'mud_dry' || obj.typeId === 'mud_wet')
                                         : (obj.isDryMud || obj.slowing === true);
            const isHotWaterObj = obj.typeId === 'hot_water';
            // Lava under the Metal Platform is covered: look past it.
            if (isLavaObj && metalPlatform && metalPlatformCovers(metalPlatform, obj)) continue;

            // Mud activation: dry → wet after 15 frames (~0.25s) of overlap
            // so the player sees the color shift before the slowdown kicks in.
            // Any entity (player or enemy) can trigger activation.
            {
              const isDryMudTile = (obj.typeId === 'mud_dry') ||
                                   (obj.isDryMud && obj.slowing !== true);
              if (isMudObj && isDryMudTile) {
                obj._mudActTimer = (obj._mudActTimer || 0) + 1;
                if (obj._mudActTimer >= 15) {
                  if (obj.typeId === 'mud_dry') {
                    obj.typeId = 'mud_wet';
                    obj._variantData = BACKGROUND_OBJECT_VARIANTS['mud_wet'];
                    obj.color = obj._variantData.color;
                    obj.animationColor = obj._variantData.color;
                  } else {
                    obj.isDryMud = false;
                    obj.color = '#664422';
                    // getRenderPosition() draws animationColor, not color —
                    // without this the tile went wet (and slowing) but
                    // kept its dry color on screen.
                    obj.animationColor = '#664422';
                    obj.slowing = true;
                    obj.name = 'Wet Mud';
                  }
                  obj._mudActTimer = 0;
                }
              }
            }

            if (isLavaObj) {
              const dmg = obj._variantData ? obj._variantData.damage : obj.damage;
              damagingLiquid = { damage: dmg, name: obj.name || 'Lava' };
              if (obj.deepLava) inDeepLava = true;
              // Lava does NOT set inLiquid — no wet status
            } else if (isHotWaterObj) {
              healingLiquid = {
                amount: obj._variantData?.healAmount ?? 1,
                interval: obj._variantData?.healInterval ?? 3.0
              };
              // Hot water does NOT set inLiquid — no wet status (makesWet: false)
            } else if (isMudObj) {
              // Determine wetness from CURRENT state (after any conversion above)
              const isNowWet = (obj.typeId === 'mud_wet') ||
                               (obj.slowing === true && !obj.isDryMud);
              if (isNowWet) {
                inMud = true;
              } else {
                inGrass = true; // 75% — dry mud still activating
              }
              // Mud does NOT set inLiquid — no wet status, no water state transitions
            } else {
              // Real water
              const wState = obj.getWaterState ? obj.getWaterState() : 'normal';
              if (wState === 'frozen') {
                onIce = true;
                entity.isOnIce = true; // For dodge roll ice-lock mechanic
              } else {
                inLiquid = true;
                liquidState = wState;
                if (wState === 'electrified') electricCurrent = obj.electricCurrent;
                if (obj.imbuePoolIce) imbuePoolWater = true;
                if (obj.deepWater) inDeepWaterTile = true;
                if (isMireTile(obj)) inMireTile = true;
                // Glacier Crab freezes water on contact
                if (!isProjectile && entity.data?.char === 'u' && entity.isEnemy && obj.setWaterState) {
                  obj.setWaterState('frozen');
                }
                // River-current push: the whole channel is a conveyor — center
                // tiles show the arrow, bank tiles inherit the parent center's
                // direction so drift never stalls mid-river.
                if (obj.riverFlow && obj.flowDir) onCurrentDirection = obj.flowDir;
              }
            }
            break;
          }
          // Check for deep snow (full-block terrain — slows while waded, compacts behind)
          if (obj.char === '█' && obj._variantData?.environmental && obj._variantData?.compactColor) {
            if (obj.compacted) {
              inCompactedSnow = true;
            } else {
              inDeepSnow = true;
              // Compaction: the player or large enemies (mass > 1) mark the tile
              // as theirs; it compacts when they step off (above). A Vault switch
              // tile compacts on contact — the press is the switch.
              // A bat-form hero flies over it and leaves no trail.
              if (((entity.mass ?? 1) > 1 || entity.compactsSnow) && !(entity.batFormTimer > 0)) {
                if (obj.vaultSwitch) this._compactSnow(obj, room);
                else obj.compactor = entity;
              }
            }
          }
          // Check for objects with numeric slowing first (trees, stumps)
          if (obj.data && typeof obj.data.slowing === 'number') {
            // Use the numeric value as speed multiplier (0.1 = 10% speed)
            slowingMultiplier = Math.min(slowingMultiplier, obj.data.slowing);
            // Only heading in counts: the rebound, and an enemy launched from
            // a tree it stood at, are leaving the trunk rather than hitting it.
            if (obj.data.slamsAtSpeed) {
              const toTrunkX = objBox.x + objBox.width / 2 - (entityBox.x + entityBox.width / 2);
              const toTrunkY = objBox.y + objBox.height / 2 - (entityBox.y + entityBox.height / 2);
              if (toTrunkX * entity.velocity.vx + toTrunkY * entity.velocity.vy > 0) hitTrunk = true;
            }
          }
          // Check for tall grass (boolean slowing)
          else if (obj.data && obj.data.slowing === true) {
            inGrass = true;  // 75% speed for grass
          }
          // Check for wet mud (instance property, boolean slowing)
          else if (obj.slowing === true && !obj.isDryMud) {
            inMud = true;  // Heavy slowdown for wet mud
          }
        }
      }
    }

    // Shadow Robe bat form flies: no ground terrain touches it — ice, slopes,
    // currents, snow and every liquid (see hasFloat below).
    const batForm = entity.batFormTimer > 0;

    // Apply friction (ice = less friction = more sliding)
    if (entity.friction !== false) {
      // An instance override (the Giant Slime's ice Imbue) wins over terrain.
      const friction = entity.slideFriction
        ?? ((onIce && !batForm) ? PHYSICS.FRICTION * 1.03 : PHYSICS.FRICTION);
      entity.velocity.vx *= friction;
      entity.velocity.vy *= friction;
    }

    // Apply slope push (Ascent room) — constant cardinal acceleration, unaffected by dodge roll
    // Diagonal correction: scale by 1/√2 when entity is moving in both axes so that
    // net slope drift speed is identical regardless of cardinal vs diagonal movement.
    if (onSlopeDirection && !isProjectile && !batForm) {
      const SLOPE_ACCEL = 400; // px/s² — gives ~67 px/s terminal drift at FRICTION=0.9
      const absVx = Math.abs(entity.velocity.vx);
      const absVy = Math.abs(entity.velocity.vy);
      const isDiagonal = absVx > 10 && absVy > 10;
      const slopeAccel = isDiagonal ? SLOPE_ACCEL / Math.SQRT2 : SLOPE_ACCEL;
      switch (onSlopeDirection) {
        case 'up':    entity.velocity.vy -= slopeAccel * deltaTime; break;
        case 'down':  entity.velocity.vy += slopeAccel * deltaTime; break;
        case 'left':  entity.velocity.vx -= slopeAccel * deltaTime; break;
        case 'right': entity.velocity.vx += slopeAccel * deltaTime; break;
      }
    }

    // River current — constant acceleration along flow direction (8 dirs).
    // Same shape as the slope push above so diagonal vs cardinal movement gives
    // the same net drift. Floating entities are unaffected (handled below).
    if (onCurrentDirection && !isProjectile && !batForm && !(entity.floatCharge > 0) && !(entity.data?.float)) {
      const CURRENT_ACCEL = 320; // px/s² — gentler than slopes; enemies/items still navigable
      const absVx = Math.abs(entity.velocity.vx);
      const absVy = Math.abs(entity.velocity.vy);
      const isDiagonal = absVx > 10 && absVy > 10;
      const accel = isDiagonal ? CURRENT_ACCEL / Math.SQRT2 : CURRENT_ACCEL;
      const DIAG = 1 / Math.SQRT2;
      const PUSH = {
        up:    [0, -1], down:  [0, 1],
        left:  [-1, 0], right: [1, 0],
        ne:    [DIAG, -DIAG], nw: [-DIAG, -DIAG],
        se:    [DIAG,  DIAG], sw: [-DIAG,  DIAG]
      };
      const [px, py] = PUSH[onCurrentDirection] || [0, 0];
      entity.velocity.vx += px * accel * deltaTime;
      entity.velocity.vy += py * accel * deltaTime;
    }

    // Float (Floating Boots or flying enemies) — immune to all liquid and mud effects.
    // A leap in the air (LeapAttackMechanic) counts too: the lerped body sweeps
    // over liquid it never touches, and a slime leaping into the lava Imbue Pool
    // must not burn before it lands and takes the fire Imbue.
    // Floating Boots float only while there is liquid underfoot, so the raw
    // contact is recorded on the player BEFORE float clears it below —
    // FloatingBootsSystem drains the boots' charge from it, and it would
    // otherwise read dry ground under the player's own float. Only the
    // Player declares floatCharge (the boots' wearer), so only it records this.
    // Metal Platform (Island lava lake): an entity over the plate stands on
    // metal, not the lava under it — no burn, and no float charge spent.
    if (damagingLiquid && room?.metalPlatform && isOnMetalPlatform(room.metalPlatform, entity)) {
      damagingLiquid = null;
      inDeepLava = false;
    }
    const overLiquid = inLiquid || inMud || !!damagingLiquid;
    if (entity.floatCharge !== undefined) entity.overLiquid = overLiquid;
    const hasFloat = (overLiquid && entity.floatCharge > 0) || (entity.data?.float) || entity.leapAirborneActive || batForm;
    if (batForm) {
      inDeepSnow = false;
      inCompactedSnow = false;
    }
    if (hasFloat) {
      inLiquid = false;
      inDeepWaterTile = false;
      inMireTile = false;
      damagingLiquid = null;
      inDeepLava = false;
      inGrass = false;
      inMud = false;
      slowingMultiplier = 1.0; // airborne — bushes/trees/stumps pass underneath
    }

    // Apply velocity multiplier for liquid water, grass, mud, and slowing objects
    // Dodge roll ignores grass/terrain slowdown
    const isDodgeRolling = entity.dodgeRoll && (entity.dodgeRoll.active || entity.leap?.phase === 'flying');
    let velocityMultiplier = 1.0;
    if (inLiquid) {
      // swimAffinity entities (e.g. frog) glide through water at full speed —
      // they compensate via higher jump velocity in water. A polymorphed
      // player frog gets the same treatment as the enemy Frog (parity).
      const swimsFast = entity.data?.swimAffinity || entity.polymorphed;
      // Water slows by wet Pip count (StatusEffectSystem.wetPipSpeed) — pip 1
      // is the standard 0.5x, and only deep water fills pips 2–3. Flippers
      // (deepWaterImmune) never fill past pip 1, so they keep the standard
      // slow even in deep water.
      if (swimsFast) {
        velocityMultiplier = 1.0;
      } else {
        velocityMultiplier = wetPipSpeed(entity.deepWaterImmune ? 1 : wetPipCount(entity));
      }
    } else if (inDeepSnow && !isDodgeRolling) {
      // Ice-affinity enemies and small enemies travel under deep snow uninhibited
      const hasIceAffinity = entity.data?.affinities?.includes('ice');
      const isSmallEnemy = entity.data?.small === true || entity.isSmall;
      if (hasIceAffinity || isSmallEnemy) {
        velocityMultiplier = 1.0;
      } else {
        velocityMultiplier = 0.35; // Deep snow: heavy slow (same as wet mud)
      }
    } else if (inCompactedSnow && !isDodgeRolling) {
      // Small enemies travel under compacted snow uninhibited
      const isSmallEnemy = entity.data?.small === true || entity.isSmall;
      velocityMultiplier = isSmallEnemy ? 1.0 : 0.8;  // Compacted snow: light slow
    } else if (inMud && !isDodgeRolling) {
      velocityMultiplier = 0.35; // Wet mud: heavier than water, dodge roll bypasses
    } else if (inGrass && !isDodgeRolling) {
      velocityMultiplier = 0.75; // Grass slows to 75% (dodge roll ignores)
    } else if (slowingMultiplier < 1.0 && !isDodgeRolling) {
      velocityMultiplier = slowingMultiplier; // Trees/stumps use numeric value (dodge roll ignores)
    }

    // Deep Lava holds everything that wades it, a roll included — DeepLava.js.
    if (inDeepLava) velocityMultiplier = Math.min(velocityMultiplier, DEEP_LAVA_SPEED);

    if (entity.isStaffBlocking && !isDodgeRolling) {
      velocityMultiplier *= 0.5; // Staff block: half-speed while bracing
    }

    // Store snow state on entity for trail/speed/visibility logic
    if (!isProjectile) {
      entity.isInDeepSnow = inDeepSnow;
      entity.isInCompactedSnow = inCompactedSnow;
      // Read by Player.startDodgeRoll (blocks activation) and applyLiquidResults
      // (drowning-pip fill) below.
      entity.inDeepWater = inDeepWaterTile;
      // Read by applyLiquidResults (wet Pip fill) and PlayerGlyphDraw (Submerged).
      entity.inMire = inMireTile;
    }

    // Glacier Crab-specific: 2x speed in deep snow, freeze water on contact
    if (!isProjectile && entity.data?.char === 'u' && entity.isEnemy) {
      if (inDeepSnow && !isDodgeRolling) {
        velocityMultiplier *= 2.0;
      }
    }

    // Update position with velocity multiplier
    let newX = entity.position.x + entity.velocity.vx * deltaTime * velocityMultiplier;
    let newY = entity.position.y + entity.velocity.vy * deltaTime * velocityMultiplier;

    // Aquifer Current (AquiferSystem sets it per frame): a carrier displacement
    // added on top of the entity's own motion rather than written into its
    // velocity, so it is neither clamped by Player.updateInput's speed cap nor
    // erased by the frog's stroke (which assigns velocity outright). Walls
    // still stop it — collision runs on the combined step below.
    if (entity.aquiferCurrent) {
      newX += entity.aquiferCurrent.x * deltaTime;
      newY += entity.aquiferCurrent.y * deltaTime;
    }
    // A Wind Field that carries at a fixed speed (the Storm Eye's Black Hole),
    // for the same reason: the pull is the same wherever the player stands.
    if (entity.windCarry) {
      newX += entity.windCarry.x * deltaTime;
      newY += entity.windCarry.y * deltaTime;
    }

    // Collision detection (if entity has collision)
    if (entity.hasCollision) {
      const collision = this.checkCollision(entity, newX, newY, backgroundObjects, room);
      // Read before the collision response below zeroes the blocked axis.
      const intendedVx = entity.velocity.vx;
      const intendedVy = entity.velocity.vy;
      // Speed-collision ricochet: a fast enemy hitting a wall bounces off
      // (reflect + halve) instead of just stopping, and is hurt (slamDamage).
      const speedSq = entity.velocity.vx ** 2 + entity.velocity.vy ** 2;
      const highSpeed = entity.isEnemy && isSlamSpeed(entity, speedSq);
      if (!collision.x) {
        entity.position.x = newX;
      } else if (highSpeed) {
        entity.velocity.vx *= -0.5;
      } else {
        entity.velocity.vx = 0;
      }
      if (!collision.y) {
        entity.position.y = newY;
      } else if (highSpeed) {
        entity.velocity.vy *= -0.5;
      } else {
        entity.velocity.vy = 0;
      }
      if (highSpeed && hitTrunk && !collision.x && !collision.y) {
        entity.velocity.vx *= -0.5;
        entity.velocity.vy *= -0.5;
      }
      if (highSpeed && (collision.x || collision.y || hitTrunk)) {
        // The slam is tagged as an impact so it lands through the iframes of
        // the hit that launched this enemy. A Bat/Rubber Bat swing starts those
        // iframes, and at launch speed the enemy reaches anything within ~7
        // cells before they expire — so without the tag a nearby rock (or wall)
        // never hurt, and only a distant wall did (#343). takeDamage still
        // returns false when the slam is blocked (iframes left by a previous
        // slam — one per window while ricocheting — or an entity that takes no
        // damage right now), so only show the number when the damage actually
        // landed, matching the dodge-roll wall-slam's own guard at
        // CombatSystem.js's `if (result)`.
        const slam = slamDamage(entity, room, collision, newX, newY);
        const damaged = entity.takeDamage(slam, null, { impact: IMPACT_HIT_ID });
        if (damaged !== false) {
          combatSystem?.createDamageNumber(slam, entity.position.x, entity.position.y, '#ff4444');
          if (entity.shouldApplyStatusEffect('dizzy')) entity.applyStatusEffect('dizzy', SLAM_DIZZY_SECONDS);
        }
      }
      // Only player bodies carry a dodge roll.
      if (entity.dodgeRoll && !entity.isEnemy && (collision.x || collision.y)) {
        noteSpikedWallContact(room, entity, collision, newX, newY);
      }
      if (entity.pinOnWallContact && (collision.x || collision.y)) {
        entity.pinnedDuration = 2.0;
        entity.pinOnWallContact = false;
      }
      // A one-cell corridor or gap is exactly one body wide, so entering it
      // otherwise needs pixel-perfect alignment. Everything in the Maze slips;
      // elsewhere only the player and the Maze-Pathing enemies (`slipsCorners`),
      // since other enemies and NPCs route through their own pathing.
      if ((entity.inMaze || entity.slipsCorners) && entity.collisionMap) {
        if (collision.x && intendedVx !== 0 && Math.abs(intendedVy) < 1) {
          this._slipAroundCorner(entity, 'x', intendedVx, deltaTime * velocityMultiplier, room);
        } else if (collision.y && intendedVy !== 0 && Math.abs(intendedVx) < 1) {
          this._slipAroundCorner(entity, 'y', intendedVy, deltaTime * velocityMultiplier, room);
        }
      }

    } else {
      // Non-colliding entities (crows) are still blocked by blocksCrows objects
      if (!isProjectile && backgroundObjects) {
        const bw = entity.width || GRID.CELL_SIZE;
        const bh = entity.height || GRID.CELL_SIZE;
        const ePlane = planeOf(entity);
        let blocked = false;
        for (const obj of this._objectsNear(backgroundObjects, newX, newY, bw, bh)) {
          if (obj.destroyed || !obj.data?.blocksCrows) continue;
          if (!objectOnPlane(obj, ePlane)) continue;
          const ob = obj.getHitbox();
          if (newX < ob.x + ob.width && newX + bw > ob.x &&
              newY < ob.y + ob.height && newY + bh > ob.y) {
            blocked = true;
            break;
          }
        }
        if (!blocked) {
          entity.position.x = newX;
          entity.position.y = newY;
        }
      } else {
        entity.position.x = newX;
        entity.position.y = newY;
      }
    }

    // Bounds checking
    if (entity.boundToGrid) {
      this.enforceGridBounds(entity);
    }

    // Items and ingredients must not enter exit zones — the exit warp
    // animation and pickup-timing window make them unreachable there.
    // Bounce them back so loot stays retrievable.
    if (!isProjectile && entity.pickupCooldown !== undefined) {
      this.resolveExitZoneCollision(entity, room);
    }

    // Eject entity from any wall cells it currently overlaps (knockback / spawn-inside fix).
    // Keyed off collisionMap presence rather than hasCollision so entities that
    // don't block movement/others (e.g. Debris) still get pushed out of walls
    // instead of drifting through them — resolveCollisionMapOverlap already
    // no-ops without a collisionMap, so this only widens who gets ejected.
    //
    // No hookedByWhip guard needed here: a whip-pull in progress returns out
    // of updateEntity entirely at the top of the function (it needs to drag
    // the player straight through an impassable collisionMap gap band, e.g.
    // the Whip Trial's pit, by direct position mutation), so this line never
    // runs mid-pull in the first place.
    if (!isProjectile && entity.collisionMap) {
      this.resolveCollisionMapOverlap(entity, room);
    }

    // Eject entity from any solid background objects it is already overlapping.
    // This handles cases where an entity spawns inside (or is pushed into) a solid
    // object, which would otherwise leave it permanently stuck.
    if (!isProjectile && !entity.ignoreBackgroundCollision && entity.hasCollision && backgroundObjects && backgroundObjects.length > 0) {
      this.resolveSolidObjectOverlap(entity, backgroundObjects);
    }

    // Update plane if in tunnel room
    if (room && room.tunnel && entity.plane !== undefined) {
      this.updatePlane(entity, room.tunnel);
    }

    // Update plane if in underground room
    if (room && room.underground && entity.plane !== undefined) {
      this.updatePlane(entity, room.underground);
    }

    // Resolve tunnel wall overlaps (push entities towards tunnel center)
    if (room && room.tunnel && planeOf(entity) === PLANE_TUNNEL && backgroundObjects) {
      this.resolveTunnelWallOverlap(entity, room.tunnel, backgroundObjects, deltaTime);
    }

    return { inLiquid, liquidState, electricCurrent, damagingLiquid, healingLiquid, inDeepWater: inDeepWaterTile, imbuePoolWater };
  }

  // Pack a deep-snow tile down to compacted snow (light slow, compactColor).
  _compactSnow(obj, room) {
    obj.compacted = true;
    obj.compactor = null;
    obj.color = obj._variantData.compactColor;
    // The snow tile is baked into the cached background layer, which only
    // repaints when dirty — without this the compacted trail stays invisible
    // until some unrelated event forces a repaint. PhysicsSystem holds no
    // renderer reference, so the request rides the room and ExploreRenderer
    // consumes it.
    if (room) room.backgroundRepaint = true;
  }

  checkCollision(entity, newX, newY, backgroundObjects = [], room = null) {
    const collision = { x: false, y: false };

    // Get entity dimensions
    const width = entity.width || GRID.CELL_SIZE;
    const height = entity.height || GRID.CELL_SIZE;

    // Check grid bounds
    if (newX < 0 || newX + width > GRID.WIDTH) {
      collision.x = true;
    }
    if (newY < 0 || newY + height > GRID.HEIGHT) {
      collision.y = true;
    }

    // Check against walls - test X and Y axes independently for smooth sliding
    if (entity.collisionMap) {
      // Test X-axis movement (keeping current Y position)
      if (!collision.x) {
        collision.x = this.checkAxisCollision(
          entity.collisionMap,
          newX,
          entity.position.y,
          width,
          height,
          'x',
          entity,
          room
        );
      }

      // Test Y-axis movement (keeping current X position)
      if (!collision.y) {
        collision.y = this.checkAxisCollision(
          entity.collisionMap,
          entity.position.x,
          newY,
          width,
          height,
          'y',
          entity,
          room
        );
      }
    }

    // Check background object collisions (for tunnel walls and solid objects)
    if (!entity.ignoreBackgroundCollision && backgroundObjects && backgroundObjects.length > 0) {
      const bgCollision = this.checkBackgroundObjectCollision(entity, newX, newY, backgroundObjects);
      collision.x = collision.x || bgCollision.x;
      collision.y = collision.y || bgCollision.y;
    }

    return collision;
  }

  /**
   * Returns true if the entity can pass through a collisionMap cell due to a
   * room-defined conditional passable zone.
   *
   * Supported conditions (room.passableZones[i].condition):
   *   'float' — entity.floatCharge > 0 (charged Floating Boots equipped)
   *   'small' — entity.isSmall truthy (frog form / mini — future)
   *
   * The passableZones array is set on rooms at generation time and is read-only
   * by the physics system.
   */
  _isCellConditionallyPassable(row, col, entity, room) {
    if (!room?.passableZones) return false;
    for (const zone of room.passableZones) {
      if (row < zone.minRow || row > zone.maxRow) continue;
      if (col < zone.minCol || col > zone.maxCol) continue;
      if (zone.condition === 'float' && entity.floatCharge > 0) return true;
      if (zone.condition === 'small' && entity.isSmall)        return true;
    }
    return false;
  }

  /**
   * Check if a specific position collides with walls
   * Helper for independent X/Y axis collision testing
   * For 'x' axis, wall cells use half their tile width (CELL_SIZE/2 inner region)
   */
  checkAxisCollision(collisionMap, testX, testY, width, height, axis = 'y', entity = null, room = null) {
    const cellX = Math.floor(testX / GRID.CELL_SIZE);
    const cellY = Math.floor(testY / GRID.CELL_SIZE);
    const cellX2 = Math.floor((testX + width - 1) / GRID.CELL_SIZE);
    const cellY2 = Math.floor((testY + height - 1) / GRID.CELL_SIZE);

    for (let cy = cellY; cy <= cellY2; cy++) {
      for (let cx = cellX; cx <= cellX2; cx++) {
        if (collisionMap[cy]?.[cx]) {
          if (entity && room && this._isCellConditionallyPassable(cy, cx, entity, room)) continue;
          return true;
        }
      }
    }
    return false;
  }

  /**
   * Corner slip (Pac-Man pre-turn): when movement along `axis` is blocked by
   * the collisionMap but the entity sits within CORNER_SLIP_PX of the grid
   * line where that move would be open, ease it along the perpendicular axis
   * toward that line at its own speed. Only slips when both the slide itself
   * and the move after it are clear, so it never drags anything into a wall.
   */
  _slipAroundCorner(entity, axis, intendedV, stepTime, room) {
    const CS = GRID.CELL_SIZE;
    const width  = entity.width  || CS;
    const height = entity.height || CS;
    const perp = axis === 'x' ? 'y' : 'x';
    const pos = entity.position[perp];
    const off = ((pos % CS) + CS) % CS;
    if (off === 0) return;
    const target = off <= CS / 2 ? pos - off : pos + (CS - off);
    const dist = Math.abs(target - pos);
    if (dist > CORNER_SLIP_PX) return;

    const map = entity.collisionMap;
    const at = (x, y, testAxis) => this.checkAxisCollision(map, x, y, width, height, testAxis, entity, room);
    const ahead = Math.sign(intendedV);
    const aligned = axis === 'x'
      ? { x: entity.position.x, y: target }
      : { x: target, y: entity.position.y };
    if (at(aligned.x, aligned.y, perp)) return; // the slide itself is walled
    const nextX = aligned.x + (axis === 'x' ? ahead : 0);
    const nextY = aligned.y + (axis === 'y' ? ahead : 0);
    if (at(nextX, nextY, axis)) return; // still blocked once aligned — a dead wall, not a corner

    const step = Math.min(dist, Math.abs(intendedV) * stepTime);
    entity.position[perp] += Math.sign(target - pos) * step;
  }

  /**
   * Push entity out of any wall cells it currently overlaps.
   * Uses minimum-penetration vector per overlapping cell, same approach
   * as resolveSolidObjectOverlap for background objects. Called after
   * position is committed so knockback / spawn-inside cases can't deadlock.
   */
  resolveCollisionMapOverlap(entity, room = null) {
    if (!entity.collisionMap) return;
    const width  = entity.width  || GRID.CELL_SIZE;
    const height = entity.height || GRID.CELL_SIZE;

    // Two passes handle the case where pushing out of one cell causes overlap
    // with an adjacent cell (e.g. tight corridors).
    for (let pass = 0; pass < 2; pass++) {
      const cellX  = Math.floor(entity.position.x / GRID.CELL_SIZE);
      const cellY  = Math.floor(entity.position.y / GRID.CELL_SIZE);
      const cellX2 = Math.floor((entity.position.x + width  - 1) / GRID.CELL_SIZE);
      const cellY2 = Math.floor((entity.position.y + height - 1) / GRID.CELL_SIZE);

      let pushed = false;
      outer: for (let cy = cellY; cy <= cellY2; cy++) {
        for (let cx = cellX; cx <= cellX2; cx++) {
          if (!entity.collisionMap[cy]?.[cx]) continue;
          if (room && this._isCellConditionallyPassable(cy, cx, entity, room)) continue;

          const wallLeft   = cx * GRID.CELL_SIZE;
          const wallRight  = wallLeft  + GRID.CELL_SIZE;
          const wallTop    = cy * GRID.CELL_SIZE;
          const wallBottom = wallTop   + GRID.CELL_SIZE;

          const penL = (entity.position.x + width)  - wallLeft;
          const penR = wallRight  - entity.position.x;
          const penT = (entity.position.y + height) - wallTop;
          const penB = wallBottom - entity.position.y;

          const min = Math.min(penL, penR, penT, penB);
          if (min <= 0) continue;

          if (min === penL) {
            entity.position.x = wallLeft - width;
            entity.velocity.vx = Math.min(0, entity.velocity.vx);
          } else if (min === penR) {
            entity.position.x = wallRight;
            entity.velocity.vx = Math.max(0, entity.velocity.vx);
          } else if (min === penT) {
            entity.position.y = wallTop - height;
            entity.velocity.vy = Math.min(0, entity.velocity.vy);
          } else {
            entity.position.y = wallBottom;
            entity.velocity.vy = Math.max(0, entity.velocity.vy);
          }
          pushed = true;
          break outer;
        }
      }
      if (!pushed) break;
    }
  }

  /**
   * Check collision with solid background objects.
   * Plane affinity is resolved via PlaneSystem.objectOnPlane — objects not on the
   * entity's plane (e.g. tunnel walls when above ground, rocks when below) are skipped.
   */
  checkBackgroundObjectCollision(entity, newX, newY, backgroundObjects) {
    const collision = { x: false, y: false };
    const width = entity.width || GRID.CELL_SIZE;
    const height = entity.height || GRID.CELL_SIZE;
    const entityPlane = planeOf(entity);

    // The sweep covers both the current and the new position.
    const sweepX = Math.min(entity.position.x, newX);
    const sweepY = Math.min(entity.position.y, newY);
    const nearby = this._objectsNear(backgroundObjects, sweepX, sweepY,
      Math.abs(newX - entity.position.x) + width, Math.abs(newY - entity.position.y) + height);
    for (const obj of nearby) {
      if (obj.destroyed) continue;

      // A deflectable charger (Tortoise) rolls through deflector triangles like
      // a boulder rather than walling off on the solid half — ChargeMechanic's
      // findDeflectorAt/deflectVelocity check is what redirects it. Boulders
      // themselves never reach this collision pass at all (BoulderSystem moves
      // them via their own tracked x/y), so this mirrors that exemption for the
      // one other entity type that shares their deflector interaction.
      if (obj.data?.boulderDeflector && this._isDeflectableCharge(entity)) continue;

      // Plane affinity gate — must be present on entity's plane to be collidable.
      if (!objectOnPlane(obj, entityPlane)) continue;

      // tunnelWall objects are unconditionally solid on their plane (no slowing/isSolid check).
      // Other objects (including surfaceOnly) follow normal solidity rules.
      if (!obj.data.tunnelWall) {
        if (obj.data && typeof obj.data.slowing === 'number') continue;
        // Deep snow (snow_deep variant) is environmental terrain that slows but does not block.
        if (obj._variantData?.environmental && obj._variantData?.compactColor) continue;
        const isSolid = obj.data.solid || obj.data.bulletInteraction === 'block' || obj.data.bulletInteraction === 'interact-preserve';
        if (!isSolid) continue;
      }

      // Small door: passable by small entities (frog form, tamed rat)
      if (obj.data.smallDoor && entity.isSmall) continue;

      const objBox = obj.getHitbox();

      // Right-triangle collision for deflector tiles. `data.deflectorElbow`
      // names the right-angle corner; the triangle's bounding box is the
      // (inset) deflector cell, matching the drawn shape's orientation so the
      // player stops at the visible hypotenuse/legs, not the full cell.
      if (obj.collisionShape === 'triangle') {
        const triBox = this._deflectorTriBox(obj);
        const elbow = obj.data.deflectorElbow;
        const xCollision = this._rectVsRightTriangle(
          { x: newX, y: entity.position.y, w: width, h: height }, triBox, elbow
        );
        const yCollision = this._rectVsRightTriangle(
          { x: entity.position.x, y: newY, w: width, h: height }, triBox, elbow
        );
        if (xCollision) collision.x = true;
        if (yCollision) collision.y = true;
      } else
      // Use ellipse collision if object has elliptical collision shape
      if (obj.collisionShape === 'ellipse') {
        const xCollision = this.checkEllipseRectCollision(objBox, {
          x: newX,
          y: entity.position.y,
          width,
          height
        });
        const yCollision = this.checkEllipseRectCollision(objBox, {
          x: entity.position.x,
          y: newY,
          width,
          height
        });

        if (xCollision) collision.x = true;
        if (yCollision) collision.y = true;
      } else {
        // Standard AABB collision for rectangular objects.
        // Each axis is swept independently: moving X uses current Y; moving Y uses current X.
        //
        // SKIN: the perpendicular-axis check is inset by 1px on each side.
        // This prevents "sticky corners" — when the player is flush against an
        // object's face, floating-point residuals can leave entity.position barely
        // inside the object's X (or Y) range, falsely blocking the other axis.
        // With SKIN=1, the player must be ≥1px INTO the hitbox range before the
        // perpendicular axis is considered overlapping. This mirrors the Zelda NES
        // standard of a 1–2px overlap threshold for smooth wall-sliding.
        const SKIN = 1;

        // Check X-axis collision (test new X with current Y; inset Y by SKIN)
        const xOverlap =
          newX                  < objBox.x + objBox.width &&
          newX + width          > objBox.x &&
          entity.position.y + SKIN         < objBox.y + objBox.height &&
          entity.position.y + height - SKIN > objBox.y;

        if (xOverlap) {
          collision.x = true;
        }

        // Check Y-axis collision (test new Y with current X; inset X by SKIN)
        const yOverlap =
          entity.position.x + SKIN         < objBox.x + objBox.width &&
          entity.position.x + width - SKIN > objBox.x &&
          newY                  < objBox.y + objBox.height &&
          newY + height         > objBox.y;

        if (yOverlap) {
          collision.y = true;
        }
      }

      // Early exit if both axes collide
      if (collision.x && collision.y) break;
    }

    return collision;
  }

  // True while `entity` is a charging enemy whose chargeMechanic opts into
  // deflector interaction (currently: Tortoise's shell-launch). Shared by
  // both deflector collision skips above.
  _isDeflectableCharge(entity) {
    return entity.chargeState === 'charging' && entity.data?.chargeMechanic?.deflectable === true;
  }

  // Deflector collision box: the cell inset to DEFLECTOR_TRIANGLE_HITBOX_SCALE
  // and re-centered, so every triangle-shape consumer (movement sweep here,
  // the already-overlapping eject pass in resolveSolidObjectOverlap) agrees on
  // the same smaller box instead of each hand-rolling the inset.
  _deflectorTriBox(obj) {
    const cs = GRID.CELL_SIZE;
    const size = cs * DEFLECTOR_TRIANGLE_HITBOX_SCALE;
    const inset = (cs - size) / 2;
    return { x: obj.position.x + inset, y: obj.position.y + inset, width: size, height: size };
  }

  /**
   * Check collision between an ellipse and a rectangle (AABB)
   * Ellipse is defined by its bounding box (center and semi-axes from width/height)
   */
  // Rect-vs-axis-aligned-right-triangle overlap. The triangle's bounding box
  // equals `triBox`; `elbow` names the open pair (the right-angle corner is in
  // the opposite cell corner). Returns true iff `rect` overlaps the triangle
  // interior — i.e. the rect ∩ triBox intersection contains a point on the
  // RA-corner side of the hypotenuse.
  _rectVsRightTriangle(rect, triBox, elbow) {
    const ix = Math.max(rect.x, triBox.x);
    const iy = Math.max(rect.y, triBox.y);
    const iMaxX = Math.min(rect.x + rect.w, triBox.x + triBox.width);
    const iMaxY = Math.min(rect.y + rect.h, triBox.y + triBox.height);
    if (iMaxX <= ix || iMaxY <= iy) return false;  // no AABB overlap with cell
    const tw = triBox.width;
    const th = triBox.height;
    // Pick the intersection corner closest to the RA corner — it minimizes the
    // signed hypotenuse distance, so if it's still on the "outside" side, the
    // rect can't reach the triangle interior.
    let px, py;
    switch (elbow) {
      case 'NE': px = ix;     py = iMaxY; break;  // RA at SW → SW-most point
      case 'NW': px = iMaxX;  py = iMaxY; break;  // RA at SE → SE-most point
      case 'SE': px = ix;     py = iy;    break;  // RA at NW → NW-most point
      case 'SW': px = iMaxX;  py = iy;    break;  // RA at NE → NE-most point
      default:   return true;                     // unknown elbow → behave as AABB
    }
    // f(p) is the implicit form of the hypotenuse, oriented so the RA-corner
    // side is f ≤ 0. Two hypotenuse orientations:
    //   NW→SE diagonal (elbows NE / SW): f = th·dx − tw·dy
    //   NE→SW diagonal (elbows NW / SE): f = th·dx + tw·dy − tw·th
    // For RA corners on the "positive" side (SW / SE), flip the sign so the
    // inside test stays uniform: f ≤ 0.
    const dx = px - triBox.x;
    const dy = py - triBox.y;
    let f;
    if (elbow === 'NE' || elbow === 'SW') {
      f = th * dx - tw * dy;
      if (elbow === 'SW') f = -f;
    } else {
      f = th * dx + tw * dy - tw * th;
      if (elbow === 'NW') f = -f;
    }
    // Strict, epsilon-guarded inequality — not `f <= 0`. The chosen (px, py) is
    // the intersection-box corner that MINIMIZES f, so f === 0 means that single
    // corner grazes the hypotenuse line exactly while the rest of the rect ∩
    // triBox region sits strictly outside — i.e. true overlap AREA is zero. This
    // is the diagonal-hypotenuse analog of the AABB path's SKIN inset above: a
    // rect sliding along a deflector's open edge (or snapped flush against a
    // neighboring solid's face by prior collision resolution) lands exactly on
    // this f===0 boundary every frame, since CELL_SIZE-scaled positions hit it
    // exactly in float math. Treating that as a collision blocked all upward/
    // diagonal movement through visibly-open corner gaps between deflectors.
    return f < -1e-6;
  }

  checkEllipseRectCollision(ellipseBox, rectBox) {
    // Ellipse center and semi-axes
    const ex = ellipseBox.x + ellipseBox.width / 2;
    const ey = ellipseBox.y + ellipseBox.height / 2;
    const a = ellipseBox.width / 2;  // Semi-axis X
    const b = ellipseBox.height / 2; // Semi-axis Y

    // Find closest point on rectangle to ellipse center
    const closestX = Math.max(rectBox.x, Math.min(ex, rectBox.x + rectBox.width));
    const closestY = Math.max(rectBox.y, Math.min(ey, rectBox.y + rectBox.height));

    // Calculate distance from ellipse center to closest point
    const dx = closestX - ex;
    const dy = closestY - ey;

    // Check if closest point is inside ellipse using ellipse equation
    // (dx/a)² + (dy/b)² <= 1
    const normalized = (dx * dx) / (a * a) + (dy * dy) / (b * b);

    return normalized <= 1.0;
  }

  enforceGridBounds(entity) {
    const hitbox = entity.getHitbox ? entity.getHitbox() : {
      width: entity.width || GRID.CELL_SIZE,
      height: entity.height || GRID.CELL_SIZE
    };

    if (entity.position.x < 0) entity.position.x = 0;
    if (entity.position.y < 0) entity.position.y = 0;
    if (entity.position.x + hitbox.width > GRID.WIDTH) {
      entity.position.x = GRID.WIDTH - hitbox.width;
    }
    if (entity.position.y + hitbox.height > GRID.HEIGHT) {
      entity.position.y = GRID.HEIGHT - hitbox.height;
    }
  }

  /**
   * Bounce items and ingredients out of exit zones. Exit warp animations
   * and the post-animation pickup window make loot in exit lanes unreachable;
   * this keeps drops inside the playable area where the player can grab them.
   */
  resolveExitZoneCollision(entity, room = null) {
    const CS = GRID.CELL_SIZE;
    const centerX = Math.floor(GRID.COLS / 2);
    const centerY = Math.floor(GRID.ROWS / 2);
    const w = entity.width || CS;
    const h = entity.height || CS;
    const cx = entity.position.x + w / 2;
    const cy = entity.position.y + h / 2;

    // Exit zone: a 1-cell-wide lane centred on the room edge.
    // North — row 2, column centerX
    if (room?.exits?.north && cx > centerX * CS && cx < (centerX + 1) * CS && cy < 3 * CS) {
      entity.velocity.vy = Math.abs(entity.velocity.vy) || 60;
      entity.position.y = 3 * CS;
    }
    // South — row ROWS-3, column centerX
    else if (room?.exits?.south && cx > centerX * CS && cx < (centerX + 1) * CS && cy > (GRID.ROWS - 3) * CS) {
      entity.velocity.vy = -Math.abs(entity.velocity.vy) || -60;
      entity.position.y = (GRID.ROWS - 3) * CS - h;
    }
    // East — column COLS-3, row centerY
    else if (room?.exits?.east && cy > centerY * CS && cy < (centerY + 1) * CS && cx > (GRID.COLS - 3) * CS) {
      entity.velocity.vx = -Math.abs(entity.velocity.vx) || -60;
      entity.position.x = (GRID.COLS - 3) * CS - w;
    }
    // West — column 2, row centerY
    else if (room?.exits?.west && cy > centerY * CS && cy < (centerY + 1) * CS && cx < 3 * CS) {
      entity.velocity.vx = Math.abs(entity.velocity.vx) || 60;
      entity.position.x = 3 * CS;
    }
  }

  /**
   * Resolve tunnel wall overlaps by pushing entities towards tunnel center
   * Prevents entities from getting stuck in walls
   */
  resolveTunnelWallOverlap(entity, tunnelData, backgroundObjects, deltaTime = 1 / 60) {
    const { orientation, bounds } = tunnelData;
    const entityBox = {
      x: entity.position.x,
      y: entity.position.y,
      width: entity.width || GRID.CELL_SIZE,
      height: entity.height || GRID.CELL_SIZE
    };

    // Find all tunnel walls the entity is overlapping with
    const nearby = this._objectsNear(backgroundObjects,
      entityBox.x, entityBox.y, entityBox.width, entityBox.height);
    for (const obj of nearby) {
      if (!obj.data || !obj.data.tunnelWall || obj.destroyed) continue;

      const objBox = obj.getHitbox();

      // Check if entity is overlapping with this wall
      const overlapping =
        entityBox.x < objBox.x + objBox.width &&
        entityBox.x + entityBox.width > objBox.x &&
        entityBox.y < objBox.y + objBox.height &&
        entityBox.y + entityBox.height > objBox.y;

      if (!overlapping) continue;

      // Entity is overlapping with a tunnel wall - push towards tunnel center
      const wallGridX = Math.floor(obj.position.x / GRID.CELL_SIZE);
      const wallGridY = Math.floor(obj.position.y / GRID.CELL_SIZE);

      const PUSH_SPEED = 120; // Pixels per second (frame-rate independent)
      const pushAmount = PUSH_SPEED * deltaTime;

      if (orientation === 'horizontal') {
        // Horizontal tunnel: walls are on top and bottom
        // Determine if this is the top wall or bottom wall
        const tunnelCenterRow = (bounds.minRow + bounds.maxRow) / 2;

        if (wallGridY < tunnelCenterRow) {
          // Top wall - push down
          entity.position.y += pushAmount;
        } else {
          // Bottom wall - push up
          entity.position.y -= pushAmount;
        }
      } else {
        // Vertical tunnel: walls are on left and right
        // Determine if this is the left wall or right wall
        const tunnelCenterCol = (bounds.minCol + bounds.maxCol) / 2;

        if (wallGridX < tunnelCenterCol) {
          // Left wall - push right
          entity.position.x += pushAmount;
        } else {
          // Right wall - push left
          entity.position.x -= pushAmount;
        }
      }
    }
  }

  /**
   * Update entity's plane based on tunnel entrances
   * CRITICAL: Plane switches ONLY occur when crossing entrance objects, NOT at tunnel walls
   * - Enter tunnel (plane 0 → 1): Cross entrance moving INTO tunnel
   * - Exit tunnel (plane 1 → 0): Cross entrance moving OUT OF tunnel (opposite direction)
   */
  updatePlane(entity, tunnelData) {
    const { entrances, entranceAxis } = tunnelData;
    if (!entrances || entrances.length === 0) return;

    const currentPlane = planeOf(entity);

    // Use AABB hitbox overlap instead of exact grid-cell match.
    // Grid-cell equality fails for diagonal movement: when the entity first
    // reaches the entrance column, its y has simultaneously drifted outside
    // the entrance row range, so the exact (col, row) pair is never matched.
    // An overlap check fires whenever any part of the hitbox touches an entrance tile.
    const entityW = entity.width  || GRID.CELL_SIZE;
    const entityH = entity.height || GRID.CELL_SIZE;
    const CELL = GRID.CELL_SIZE;
    const OVERLAP_THRESHOLD = CELL * CELL * 0.6; // 60% of entrance cell area — must commit before plane flips

    // Group entrance cells by direction and test overlap against the union
    // bounding box of the whole gate, not each cell individually. A gate can
    // span multiple contiguous cells (e.g. a 3-wide U-room entrance strip);
    // per-cell testing let an entity straddling the boundary between two
    // adjacent cells fall under the threshold on both simultaneously, never
    // registering as "on" any entrance and bypassing the plane flip entirely.
    const gateGroups = new Map();
    for (const e of entrances) {
      if (!gateGroups.has(e.direction)) gateGroups.set(e.direction, []);
      gateGroups.get(e.direction).push(e);
    }

    let onEntrance = null;
    for (const cells of gateGroups.values()) {
      const minCol = Math.min(...cells.map(c => c.col));
      const maxCol = Math.max(...cells.map(c => c.col));
      const minRow = Math.min(...cells.map(c => c.row));
      const maxRow = Math.max(...cells.map(c => c.row));
      const gx = minCol * CELL;
      const gy = minRow * CELL;
      const gw = (maxCol - minCol + 1) * CELL;
      const gh = (maxRow - minRow + 1) * CELL;

      const overlapX = Math.max(0, Math.min(entity.position.x + entityW, gx + gw) - Math.max(entity.position.x, gx));
      const overlapY = Math.max(0, Math.min(entity.position.y + entityH, gy + gh) - Math.max(entity.position.y, gy));
      if (overlapX * overlapY >= OVERLAP_THRESHOLD) {
        onEntrance = cells[0];
        break;
      }
    }

    if (!onEntrance) {
      // Not on an entrance - no plane switch possible
      return;
    }

    // Entity is on an entrance - check if they should switch planes
    // This requires checking movement direction (are they entering or exiting?)

    // For now, we'll use a simpler approach:
    // - If on plane 0 and moving towards tunnel interior → switch to plane 1
    // - If on plane 1 and moving towards tunnel exterior → switch to plane 0

    // Determine movement direction based on velocity
    const movingRight = entity.velocity && entity.velocity.vx > 0;
    const movingLeft = entity.velocity && entity.velocity.vx < 0;
    const movingDown = entity.velocity && entity.velocity.vy > 0;
    const movingUp = entity.velocity && entity.velocity.vy < 0;

    let shouldSwitch = false;
    let newPlane = currentPlane;

    if (entranceAxis === 'horizontal') {
      // Horizontal tunnel: entrances on left/right
      if (onEntrance.direction === 'left') {
        // Left entrance: enter by moving RIGHT, exit by moving LEFT
        if (currentPlane === 0 && movingRight) {
          shouldSwitch = true;
          newPlane = 1;
        } else if (currentPlane === 1 && movingLeft) {
          shouldSwitch = true;
          newPlane = 0;
        }
      } else if (onEntrance.direction === 'right') {
        // Right entrance: enter by moving LEFT, exit by moving RIGHT
        if (currentPlane === 0 && movingLeft) {
          shouldSwitch = true;
          newPlane = 1;
        } else if (currentPlane === 1 && movingRight) {
          shouldSwitch = true;
          newPlane = 0;
        }
      }
    } else if (entranceAxis === 'vertical') {
      // Vertical tunnel: entrances on top/bottom
      if (onEntrance.direction === 'up') {
        // Top entrance: enter by moving DOWN, exit by moving UP
        if (currentPlane === 0 && movingDown) {
          shouldSwitch = true;
          newPlane = 1;
        } else if (currentPlane === 1 && movingUp) {
          shouldSwitch = true;
          newPlane = 0;
        }
      } else if (onEntrance.direction === 'down') {
        // Bottom entrance: enter by moving UP, exit by moving DOWN
        if (currentPlane === 0 && movingUp) {
          shouldSwitch = true;
          newPlane = 1;
        } else if (currentPlane === 1 && movingDown) {
          shouldSwitch = true;
          newPlane = 0;
        }
      }
    }

    if (entranceAxis === 'all') {
      // Underground rooms: 4-directional entrances.
      // dir = direction the entrance marker points (AWAY from cave, toward surface).
      // Enter cave (plane 0→1): moving opposite to dir (into cave).
      // Exit cave  (plane 1→0): moving same as dir (toward surface).
      const dir = onEntrance.direction;
      const enterCave =
        (dir === 'up'    && movingDown)  ||
        (dir === 'down'  && movingUp)    ||
        (dir === 'right' && movingLeft)  ||
        (dir === 'left'  && movingRight);
      const exitCave =
        (dir === 'up'    && movingUp)    ||
        (dir === 'down'  && movingDown)  ||
        (dir === 'right' && movingRight) ||
        (dir === 'left'  && movingLeft);

      if (currentPlane === 0 && enterCave) {
        entity.plane = 1;
      } else if (currentPlane === 1 && exitCave) {
        entity.plane = 0;
      }
      return;
    }

    if (shouldSwitch) {
      entity.plane = newPlane;
    }
  }


  // Ingredient attraction physics
  applyAttraction(ingredient, target) {
    // Don't attract while pickup cooldown is active
    if (ingredient.pickupCooldown > 0) {
      ingredient.acceleration = { ax: 0, ay: 0 };
      return false;
    }

    // Non-gravitating ingredients (e.g. vault coins) stay put
    if (ingredient.noGravitate) {
      ingredient.acceleration = { ax: 0, ay: 0 };
      return false;
    }

    // Cross-plane ingredients are unreachable — no attraction, no pickup.
    if (!inSamePlane(ingredient, target)) {
      ingredient.acceleration = { ax: 0, ay: 0 };
      return false;
    }

    const dx = target.position.x - ingredient.position.x;
    const dy = target.position.y - ingredient.position.y;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance < PHYSICS.ATTRACTION_RADIUS && distance > 0) {
      // Normalize direction and apply attraction
      const dirX = dx / distance;
      const dirY = dy / distance;

      ingredient.acceleration = {
        ax: dirX * PHYSICS.ATTRACTION_STRENGTH,
        ay: dirY * PHYSICS.ATTRACTION_STRENGTH
      };

      return distance < PHYSICS.PICKUP_RADIUS;
    } else {
      ingredient.acceleration = { ax: 0, ay: 0 };
      return false;
    }
  }

  // Check collision between two entities (pixel-perfect)
  checkEntityCollision(entity1, entity2) {
    const box1 = entity1.getHitbox ? entity1.getHitbox() : {
      x: entity1.position.x,
      y: entity1.position.y,
      width: entity1.width || GRID.CELL_SIZE,
      height: entity1.height || GRID.CELL_SIZE
    };

    const box2 = entity2.getHitbox ? entity2.getHitbox() : {
      x: entity2.position.x,
      y: entity2.position.y,
      width: entity2.width || GRID.CELL_SIZE,
      height: entity2.height || GRID.CELL_SIZE
    };

    return box1.x < box2.x + box2.width &&
           box1.x + box1.width > box2.x &&
           box1.y < box2.y + box2.height &&
           box1.y + box1.height > box2.y;
  }

  // Calculate distance between two entities
  getDistance(entity1, entity2) {
    const dx = entity2.position.x - entity1.position.x;
    const dy = entity2.position.y - entity1.position.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  // Check and apply debris pushing
  checkDebrisPush(debris, majorObjects) {
    if (!debris.isPushable) return;

    for (const obj of majorObjects) {
      // Skip if object has no velocity (not moving)
      if (!obj.velocity || (obj.velocity.vx === 0 && obj.velocity.vy === 0)) {
        continue;
      }

      // Check collision
      if (this.checkEntityCollision(debris, obj)) {
        // Apply push force from the moving object
        const mass = obj.mass || 1.0;
        debris.applyPushForce(obj.velocity, mass);
      }
    }
  }

  // Update all debris with push physics
  updateDebris(debrisList, majorObjects) {
    for (const debris of debrisList) {
      this.checkDebrisPush(debris, majorObjects);
    }
  }

  // True when `obj` is one resolveSolidObjectOverlap would push `entity` out
  // of. Shared with overlapsSolid so a placement check and the eject pass can
  // never disagree about what counts as solid.
  _ejectsEntity(obj, entity, entityPlane) {
    if (obj.destroyed) return false;
    if (!obj.data) return false;

    // See the matching skip in checkBackgroundObjectCollision — a
    // deflectable charger passes through deflector triangles entirely.
    if (obj.data.boulderDeflector && this._isDeflectableCharge(entity)) return false;

    // Plane affinity gate.
    if (!objectOnPlane(obj, entityPlane)) return false;

    // tunnelWall is unconditionally solid on its plane; others must clear solidity rules.
    if (!obj.data.tunnelWall) {
      if (typeof obj.data.slowing === 'number') return false;
      const isSolid = obj.data.solid ||
        obj.data.bulletInteraction === 'block' ||
        obj.data.bulletInteraction === 'interact-preserve';
      if (!isSolid) return false;
    }

    // Small door: passable by small entities (frog form, tamed rat)
    if (obj.data.smallDoor && entity.isSmall) return false;
    return true;
  }

  /**
   * True when `entity`, placed at (x, y), would overlap a collisionMap wall
   * cell or a solid background object — i.e. exactly what
   * resolveCollisionMapOverlap / resolveSolidObjectOverlap would eject it
   * from. For instant placements (the yellow mage's blink) that must land on
   * a clear spot instead of being corrected out of a wall over later frames.
   */
  overlapsSolid(entity, x, y, backgroundObjects = [], room = null) {
    const width = entity.width || GRID.CELL_SIZE;
    const height = entity.height || GRID.CELL_SIZE;

    if (entity.collisionMap &&
        this.checkAxisCollision(entity.collisionMap, x, y, width, height, 'y', entity, room)) {
      return true;
    }

    if (entity.ignoreBackgroundCollision || !backgroundObjects?.length) return false;
    const entityPlane = planeOf(entity);
    const rect = { x, y, w: width, h: height };
    for (const obj of this._objectsNear(backgroundObjects, x, y, width, height)) {
      if (!this._ejectsEntity(obj, entity, entityPlane)) continue;
      if (obj.collisionShape === 'triangle') {
        if (this._rectVsRightTriangle(rect, this._deflectorTriBox(obj), obj.data.deflectorElbow)) return true;
        continue;
      }
      const box = obj.getHitbox();
      if (x < box.x + box.width && x + width > box.x &&
          y < box.y + box.height && y + height > box.y) return true;
    }
    return false;
  }

  /**
   * Eject an entity out of any solid background objects it is currently overlapping.
   * Uses the minimum-penetration-depth axis to push the entity cleanly free.
   * Called every frame so entities (e.g. enemies spawned on rocks) escape quickly.
   */
  resolveSolidObjectOverlap(entity, backgroundObjects) {
    const width = entity.width || GRID.CELL_SIZE;
    const height = entity.height || GRID.CELL_SIZE;
    const entityPlane = planeOf(entity);

    // Multi-pass eject — pushing out of one object can put the entity inside
    // another (rocks placed in adjacent cells, knockback into a cluster, etc.).
    // Mirrors the 2-pass approach used by resolveCollisionMapOverlap.
    for (let pass = 0; pass < 4; pass++) {
      let pushed = false;

      // A push moves the entity by at most one object's overlap, so two cells
      // of margin cover the objects a pass can push it into.
      const nearby = this._objectsNear(backgroundObjects, entity.position.x, entity.position.y,
        width, height, GRID.CELL_SIZE * 2);
      for (const obj of nearby) {
        if (!this._ejectsEntity(obj, entity, entityPlane)) continue;

        const ex = entity.position.x;
        const ey = entity.position.y;

        // Deflector tiles: this pass used to treat them as a plain rectangle
        // via getHitbox(), which meant merely standing in the OPEN half of a
        // triangle cell (no real overlap at all) still got shoved back out —
        // the entity never got a chance to occupy that legitimately walkable
        // space in the first place. Gate on the same half-plane test the
        // movement sweep uses, and push out of the (smaller, inset) triangle
        // box rather than the full cell.
        const isTriangle = obj.collisionShape === 'triangle';
        if (isTriangle) {
          const triBox = this._deflectorTriBox(obj);
          if (!this._rectVsRightTriangle({ x: ex, y: ey, w: width, h: height }, triBox, obj.data.deflectorElbow)) continue;
        }

        const objBox = isTriangle ? this._deflectorTriBox(obj) : obj.getHitbox();

        // Compute overlap on each axis
        const overlapX = Math.min(ex + width, objBox.x + objBox.width) - Math.max(ex, objBox.x);
        const overlapY = Math.min(ey + height, objBox.y + objBox.height) - Math.max(ey, objBox.y);

        if (overlapX <= 0 || overlapY <= 0) continue; // Not actually overlapping

        // Push along the axis of minimum penetration. Preserve velocity in the
        // direction away from the object (matches resolveCollisionMapOverlap)
        // so the entity can slide along instead of fully stalling.
        if (overlapX < overlapY) {
          const entityCenterX = ex + width / 2;
          const objCenterX = objBox.x + objBox.width / 2;
          if (entityCenterX < objCenterX) {
            entity.position.x -= overlapX;
            entity.velocity.vx = Math.min(0, entity.velocity.vx);
          } else {
            entity.position.x += overlapX;
            entity.velocity.vx = Math.max(0, entity.velocity.vx);
          }
        } else {
          const entityCenterY = ey + height / 2;
          const objCenterY = objBox.y + objBox.height / 2;
          if (entityCenterY < objCenterY) {
            entity.position.y -= overlapY;
            entity.velocity.vy = Math.min(0, entity.velocity.vy);
          } else {
            entity.position.y += overlapY;
            entity.velocity.vy = Math.max(0, entity.velocity.vy);
          }
        }
        pushed = true;
      }

      if (!pushed) break;
    }
  }

  // Apply the liquid interaction results produced by update() to the world:
  // lava destroys ingredients/dropped items and ticks damage; deep water
  // destroys torches; water applies
  // bob/wet/status effects. `game` supplies the entity arrays and combat
  // feedback (damage numbers). Returns true if lava killed the player.
  applyLiquidResults(deltaTime, waterResults, game) {
    let lavaKilledPlayer = false;

    // Reset per-frame liquid flags before processing. inDamagingLiquid is
    // reset per-entity below (every player/enemy gets exactly one waterResults
    // entry per frame, so setting it there doubles as the reset for entities
    // that left lava this frame).
    game.player.inLiquid = false;
    for (const ingredient of game.ingredients) {
      ingredient.inWater = false;
    }

    for (const { entity, inLiquid, liquidState, electricCurrent, damagingLiquid, healingLiquid, inDeepWater, imbuePoolWater } of waterResults) {
      // Every body (player and enemy) carries this frame's liquid contact —
      // the enemy zap-hold, Sandstorm and seedUnderBody all read it.
      entity.inLiquid = !!inLiquid;

      // Wet Pip track — deep water fills pips 1→3, pip 3 drowns. Independent
      // of (runs before) the lava/heal/wet branches below, so pips drain even
      // on a frame the entity has left the water for dry ground; they drain
      // back to pip 1 (plain wet) while the wet timer holds. Immune:
      // aquatic enemies (data.waterAffinity or swimAffinity), frog form
      // (polymorphed), and Flippers (deepWaterImmune).
      if (entity.wetPips !== undefined) {
        const drownImmune = entity.data?.waterAffinity || entity.data?.swimAffinity
          || entity.polymorphed || entity.deepWaterImmune;
        // Mire climbs Pips on every tile, Deep Mire twice as fast (MireLake.js).
        const inMire = !!entity.inMire && !!inLiquid;
        if ((inDeepWater || inMire) && !drownImmune) {
          // pip 1 → 3 over 6s, the same time-to-drown as the old 0→3 meter
          // (3s in Deep Mire). drownRateMult (Slime Suit = 2) speeds both the
          // fill and the drown damage cadence.
          const drownRate = entity.drownRateMult || 1;
          const fillRate = drownRate * (inMire && inDeepWater ? 2 : 1);
          entity.wetPips = Math.min(3, Math.max(1, entity.wetPips) + deltaTime * fillRate / 3);
          if (entity.wetPips >= 3) {
            entity.drownDamageTimer -= deltaTime;
            if (entity.drownDamageTimer <= 0) {
              entity.drownDamageTimer = 1.0 / drownRate;
              if (entity.takeDamage) {
                // The drown hit's iframes match its interval — the default 1s
                // window would swallow every other tick of a faster drown.
                let damageResult;
                const playerHit = () => {
                  damageResult = entity.takeDamage(1, { cause: DEATH_CAUSES.drowning, iframeDuration: 1.0 / drownRate });
                };
                if (!asPlayerBody(game, entity, playerHit)) damageResult = entity.takeDamage(1);
                if (damageResult === true || (damageResult && damageResult.damaged)) {
                  game.combatSystem.createDamageNumber(1, entity.position.x, entity.position.y, WATER_COLORS.deep);
                  entity.hitFlashTimer = 0.15;
                }
              }
            }
          } else {
            entity.drownDamageTimer = 0;
          }
        } else {
          const floor = entity.isWet?.() ? 1 : 0;
          entity.wetPips = Math.max(floor, entity.wetPips - deltaTime); // one pip per second
          entity.drownDamageTimer = 0;
        }
        // Enemy wet pips render from the status's `stacks` (computePipRows).
        const wetStatus = entity.statusEffects?.wet;
        if (wetStatus?.stacks !== undefined) wetStatus.stacks = wetStatus.active ? wetPipCount(entity) : 0;
      }

      // Deep water destroys torches — the player's carried ones here, a
      // dropped one in the item branch below (TorchDousing.js).
      if (inDeepWater) asPlayerBody(game, entity, () => douseCarriedTorches(game, entity));

      // Ingredients: lava destroys them, water makes them bob. Loot on another
      // layer (the frozen surface while an Interior owns the frame) was tested
      // against the live layer's liquid at overlapping coordinates — skip it.
      if (entity.pickupCooldown !== undefined) {
        if (!lootOnActiveLayer(game, entity)) continue;
        if (damagingLiquid) {
          const idx = game.ingredients.indexOf(entity);
          if (idx !== -1) {
            this.removeEntity(entity);
            game.ingredients.splice(idx, 1);
          }
          continue;
        }
        if (inLiquid) {
          entity.inWater = true;
          entity.bobTimer += deltaTime;
        }
        continue;
      }

      // Dropped items (weapons/armor): lava destroys them
      const itemIdx = game.items.indexOf(entity);
      if (itemIdx !== -1) {
        const destroyed = damagingLiquid || (inDeepWater && isDousedByDeepWater(entity));
        if (destroyed && lootOnActiveLayer(game, entity)) {
          this.removeEntity(entity);
          game.items.splice(itemIdx, 1);
        }
        continue;
      }

      // Check for damaging liquid (lava) FIRST before water effects
      // Float (Floating Boots) bypasses all liquid damage — already cleared by PhysicsSystem,
      // but guard here too in case an enemy with float: true passes through this path.
      if (damagingLiquid) {
        if (applyLavaContact(game, entity, damagingLiquid.damage, deltaTime)) lavaKilledPlayer = true;
        // Lava doesn't apply water effects - skip rest of loop
        continue;
      } else {
        entity.inDamagingLiquid = false; // left lava (or was never in it) this frame
      }

      // Hot spring (Red Zone caldera): slow passive heal for player bodies only.
      // Per-entity cooldown timer mirrors lavaDamageTimer — NOT applyRegen(),
      // which would reset its own interval timer every frame if called here.
      if (healingLiquid && asPlayerBody(game, entity, () => {
        if (!entity.hotWaterHealTimer) entity.hotWaterHealTimer = 0;
        entity.hotWaterHealTimer -= deltaTime;
        if (entity.hotWaterHealTimer <= 0) {
          if (entity.hp < entity.maxHp) {
            entity.heal(healingLiquid.amount);
            game.combatSystem.showHeal(healingLiquid.amount, entity.position.x, entity.position.y, entity);
            playHealTick(game.audioSystem);
          }
          entity.hotWaterHealTimer = healingLiquid.interval;
        }
      })) continue;

      // Clear inLava for lava-immune entities that have left the lava
      if (entity.data?.lavaImmune && entity.inLava) entity.inLava = false;

      if (!inLiquid) continue;

      // Water washes slime (goo) off — player and enemy alike. A rinse, not
      // an elemental status, so Rubber Boots' water immunity doesn't stop it.
      if (entity.statusEffects?.goo?.active) clearStatusEffect(entity, 'goo');

      // Check water immunity (Rubber Boots) — blocks elemental status effects but not movement slow.
      // Read off the wader, not game.player: every Mist Battle body wears its own gear.
      const isImmune = !!entity.waterImmune;
      // An authored wet immunity (elementalAffinity.immunity 'wet'; no enemy
      // carries one today) blocks only the wet status — electrified water
      // still shocks it.
      // Flippers (deepWaterImmune) keep the wearer from getting wet at all.
      // The Giant Slime's own broken Imbue Pool ice doesn't soak it: it lands
      // there for the ice Imbue, not to lose its leap (Water Balloon).
      const wetImmune = isImmune || !!entity.elementalAffinity?.immunity?.includes('wet')
        || !!entity.deepWaterImmune
        || (imbuePoolWater && !!entity.data?.imbue?.enabled);
      // Shock consequences (and shock immunities — electric affinity) are
      // owned by ElectricitySystem.shockEntity, not here.

      // Apply wet status (6s; applyStatusEffect's Math.max refreshes while in water)
      if (!wetImmune && entity.applyStatusEffect) {
        // Getting wet washes any equipped Oil augment off the weapon it's
        // coating. Gate on the pre-apply dry state so this only fires on
        // the dry→wet transition, not every frame the player lingers in
        // water (the oil is already gone by the second frame).
        if (!entity.isWet?.()) asPlayerBody(game, entity, () => destroyWetOils(game.inventorySystem, entity));
        entity.applyStatusEffect('wet', 6.0);
        const wet = entity.statusEffects?.wet;
        if (wet?.stacks !== undefined) wet.stacks = wetPipCount(entity); // pips, not per-frame applications
      }

      // Water extinguishes burn for any wader, wet-immune or not — a Flippers
      // wearer in deep water must still put the fire out. clearStatusEffect also
      // drops the stale effectApplicationOrder entry — leaving it survives to the
      // next ignite, since only an inactive→active transition re-pushes it
      // (bug #301: a burn/wet/burn cycle left duplicate 'burn' entries, each
      // contributing its own full pip row once burn reactivated).
      if (entity.statusEffects?.burn?.active) clearStatusEffect(entity, 'burn');

      // Apply water state effects (skip if immune)
      if (!isImmune) {
        if (liquidState === 'poisoned') {
          // Per-frame contact holds pip 1 — lingering never stacks by itself.
          // 1.5s (was 4s): poison wears off soon after stepping out.
          // Affinity immunity gates here, as shockEntity does for zap —
          // applyStatusEffect itself doesn't consult it, so a venom-affinity
          // Sea Snake was poisoned by a poisoned pond.
          if (entity.applyStatusEffect
              && (!entity.shouldApplyStatusEffect || entity.shouldApplyStatusEffect('poison'))) {
            entity.applyStatusEffect('poison', 1.5, 1);
          }
        } else if (liquidState === 'electrified') {
          game.electricitySystem?.shockEntity(entity, electricCurrent);
        }
      }
    }

    return lavaKilledPlayer;
  }
}
