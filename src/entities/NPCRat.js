import { GRID } from '../game/GameConfig.js';
import { steerToward } from '../systems/npcSteering.js';
import { enemyDistance, enemyNearestPoint } from '../systems/enemyHitTest.js';
import { objectOnPlane } from '../systems/PlaneSystem.js';
import { isCompanionTarget } from '../systems/companionTargets.js';

/**
 * NPCRat — bread-tamed companion. Separate class from Enemy so it carries no
 * hostile AI baggage (no enraged state, no packBehavior, no chargeMechanic).
 *
 * State machine:
 *   'idle'      — no target; drifts toward player to stay close
 *   'chase'     — pursuing a hostile enemy
 *   'flee'      — short retreat after each hit (1.5s), then re-engages
 *   'permaFlee' — third hit in a room; runs to nearest exit, despawns on arrival
 *   'dig'       — no target; walks to a nearby mud tile and digs it (Dig).
 *                 A hostile in range always interrupts.
 *
 * Created by main.js when a wild rat (Enemy) reaches a dropped loaf. Lives on
 * game.tamedRats, persists across room transitions like other companions, and
 * is dispatched through the shared snapAllCompanionsOnRoomEnter pipeline via
 * its own onRoomEnter method.
 *
 * Renders through the existing Enemy render path — exposes the minimum surface
 * (color, char, position, plane, shouldRenderVisible, getIframeFlashColor,
 * getDOTBlinkColor) so drawNonSappingEnemies can iterate it without branching.
 */

const MAX_HP = 5;                          // 3 hits to flee + 2 hp buffer
const HIT_FLEE_DURATION = 1.5;             // short retreat after each hit
const PERMA_FLEE_HIT_THRESHOLD = 3;
const INVULNERABILITY_DURATION = 0.5;
// Shared low-hp blink tuning — see getLowHealthBlinkColor.
const LOW_HP_BLINK_THRESHOLD = 0.25;
const LOW_HP_BLINK_PERIOD_MS = 200;
// Hard cap on the perma-flee run. permaFlee gates both takeDamage and enemy
// targeting, so a rat that never arrives is a permanently invulnerable prop
// standing in the room — this guarantees the despawn regardless of arrival.
const PERMA_FLEE_TIMEOUT = 4.0;

const SPEED = 110;                         // > wild rat (50) so it catches up and disengages cleanly
// Match wild-rat range so closing distance feels honest. No windup (unlike
// the wild rat's 1.0s telegraph) preserves the first-bite advantage — a tamed
// rat reliably lands the opening hit on whatever it engages. Cooldown itself
// is on the long side so DPS stays modest, especially in packs: at 0.35s the
// rats trivialized fights once you had 3+ companions.
// Measured from the rat's centre to the nearest edge of the target's hitbox
// ('box' anchor), so a big body (Giant Slime) is bitten from outside it.
const ATTACK_RANGE = GRID.CELL_SIZE * 1.25;
// Closer than this to the hitbox edge (or inside it) the rat is in the body:
// it steps back out before biting.
const BODY_CLEARANCE = GRID.CELL_SIZE * 0.5;
const ATTACK_COOLDOWN = 1.2;
const ATTACK_DAMAGE = 1;
const AGGRO_RANGE = GRID.CELL_SIZE * 9;    // slightly broader than wild rat

const FOLLOW_RADIUS = GRID.CELL_SIZE * 3;  // idle drift target around player
const FOLLOW_SPEED_MULT = 0.6;
const HOLD_RADIUS = GRID.CELL_SIZE * 0.25; // close enough to stand on a commandTarget cell
const FLEE_SPEED_MULT = 1.4;
const FLEE_REACH = GRID.CELL_SIZE * 4;     // how far ahead a retreat steers for
const PERMA_FLEE_SPEED = 140;
const PERMA_FLEE_ARRIVE_DIST = 6;

// Dig: an idle rat seeks a mud tile near itself and the player, digs for
// DIG_DURATION, then has DIG_CHANCE to unearth one plant Ingredient. Each
// tile is dug once (BackgroundObject.ratDug).
const DIG_SEEK_RANGE = GRID.CELL_SIZE * 6;   // from the rat
const DIG_LEASH = GRID.CELL_SIZE * 8;        // from the player — never wander off to dig
const DIG_REACH = GRID.CELL_SIZE * 0.5;
const DIG_DURATION = 3.0;
const DIG_CHANCE = 0.20;
const DIG_REST = 1.5;                        // pause after a dig before seeking the next tile
const DIG_POOL = ['r', 'l', 'h', '|', 'ŝ'];  // Root, Leaf, Herb, Stick, Sap

export class NPCRat {
  constructor(x, y) {
    this.position = { x, y };
    this.velocity = { vx: 0, vy: 0 };
    this.targetVelocity = { vx: 0, vy: 0 };

    this.char = 'r';
    this.color = '#ffffff';
    this.baseColor = '#ffffff';
    this.width = GRID.CELL_SIZE;
    this.height = GRID.CELL_SIZE;
    this.plane = 0;

    this.maxHp = MAX_HP;
    this.hp = MAX_HP;
    this.hitsThisRoom = 0;
    this.invulnerabilityTimer = 0;
    this.attackTimer = 0;

    // Gilded (dungeon-vault reward): HP-less helper form — damage immune,
    // gold-tinted render, combat-elevated. Flipped only by CompanionSystem
    // (setPetsGilded); initialized here, never lazy-assigned.
    this.gilded = false;
    // A point it is sent to and holds (a Branch panel, DungeonPuzzleSystem);
    // null = follow the player. Enemies still come first.
    this.commandTarget = null;
    // Feed it is walking to while hurt (companionFeed.js); null otherwise.
    this.feedTarget = null;
    // Bump Flight: real seconds left on a Bumper's shove (BumpMechanic).
    this.bumpFlightTimer = 0;

    this.state = 'idle';
    this.target = null;
    this.fleeTimer = 0;
    this.fleeFromPos = null;
    this.fleeTargetPos = null;
    this.fleeReached = false;
    this.permaFleeTimer = 0;

    // Dig state — see DIG_* above.
    this.digTile = null;
    this.digTimer = 0;
    this.digCooldown = 0;

    // Physics flags so PhysicsSystem treats us like a normal collide-able mover.
    this.hasCollision = true;
    this.boundToGrid = true;
    this.isSmall = true; // small enough to pass through small doors (▄)
    this.collisionMap = null;
    this.backgroundObjects = null; // layer-guard-ok: router-injected

    // Render-path compatibility: drawNonSappingEnemies checks these.
    this.sapping = false;
    this.isBossEntity = false;
    this.isDying = false;
    this.dead = false;
    this.data = { float: false };

    // Wired by game on creation / room entry.
    this.game = null;
    this.room = null;
  }

  setGame(game) { this.game = game; }
  setRoom(room) { this.room = room; }
  setCollisionMap(collisionMap) { this.collisionMap = collisionMap; }
  setBackgroundObjects(backgroundObjects) { this.backgroundObjects = backgroundObjects; } // layer-guard-ok

  // Shared companion hook: snap to a radial slot around the player and reset
  // per-room state. Mirrors Crow.onRoomEnter / CampNPC.onRoomEnter so main.js
  // can dispatch all companions through one unified call site.
  onRoomEnter(player, game, slot = 0, total = 1) {
    if (!player) return;
    const angle = (slot / Math.max(total, 1)) * Math.PI * 2;
    const radius = GRID.CELL_SIZE * 1.1;
    this.position.x = player.position.x + Math.cos(angle) * radius;
    this.position.y = player.position.y + Math.sin(angle) * radius;
    this.velocity.vx = 0;
    this.velocity.vy = 0;
    this.targetVelocity.vx = 0;
    this.targetVelocity.vy = 0;
    this.hp = this.maxHp;
    this.hitsThisRoom = 0;
    this.invulnerabilityTimer = 0;
    this.attackTimer = 0;
    this.state = 'idle';
    this.target = null;
    this.commandTarget = null;
    this.feedTarget = null;
    this.bumpFlightTimer = 0;
    this.fleeTimer = 0;
    this.fleeFromPos = null;
    this.fleeTargetPos = null;
    this.fleeReached = false;
    this.permaFleeTimer = 0;
    this._clearDig();
    this.digCooldown = 0;
    if (game) {
      this.game = game;
      this.room = game.currentRoom;
      this.collisionMap = game.currentRoom?.collisionMap || null;
      this.backgroundObjects = game._activeBackgroundObjects() || null; // layer-guard-ok: routed read
    }
  }

  // Per-frame driver. main.js passes the live hostile-enemies array, the
  // player, and the sibling tamed-rat roster (for separation so rats don't
  // stack into a single linear column on a shared target).
  update(deltaTime, enemies, player, siblings = null) {
    if (this.invulnerabilityTimer > 0) {
      this.invulnerabilityTimer -= deltaTime;
      if (this.invulnerabilityTimer < 0) this.invulnerabilityTimer = 0;
    }
    if (this.attackTimer > 0) this.attackTimer -= deltaTime;
    if (this.digCooldown > 0) this.digCooldown -= deltaTime;

    if (this.state === 'permaFlee') {
      this._updatePermaFlee(deltaTime);
      return null;
    }

    if (this.state === 'flee') {
      this.fleeTimer -= deltaTime;
      if (this.fleeTimer <= 0) {
        this.state = 'idle';
        this.target = null;
        this.fleeFromPos = null;
      } else if (this.fleeFromPos || this.target) {
        this._fleeFromThreat();
        this._applySeparation(siblings);
        return null;
      }
    }

    // Re-acquire nearest hostile each frame so combat priority stays accurate.
    this.target = this._findNearestEnemy(enemies);

    let result = null;
    if (this.target) {
      this._clearDig();
      this.state = 'chase';
      result = this._chaseAndAttack(deltaTime);
    } else if (this.commandTarget) {
      this._clearDig();
      this.state = 'idle';
      this._holdAt(this.commandTarget);
    } else if (this.feedTarget) {
      this._clearDig();
      this.state = 'idle';
      this._holdAt(this.feedTarget.position);
    } else {
      const dig = this._updateDig(deltaTime, player, siblings);
      if (dig) {
        this.state = 'dig';
        if (dig.unearthed) result = dig;
      } else {
        this.state = 'idle';
        this._driftTowardPlayer(deltaTime, player);
      }
    }
    this._applySeparation(siblings);
    return result;
  }

  // Boids-style separation: nudge velocity away from any sibling rat that
  // crowds inside a half-cell. Stops a pack from collapsing onto one target
  // along a single line.
  _applySeparation(siblings) {
    if (!siblings || siblings.length < 2) return;
    const RADIUS = GRID.CELL_SIZE * 0.9;
    const RADIUS_SQ = RADIUS * RADIUS;
    const STRENGTH = SPEED * 0.7;
    let pushX = 0;
    let pushY = 0;
    let count = 0;
    for (const other of siblings) {
      if (!other || other === this) continue;
      const dx = this.position.x - other.position.x;
      const dy = this.position.y - other.position.y;
      const dSq = dx * dx + dy * dy;
      if (dSq > 0 && dSq < RADIUS_SQ) {
        const d = Math.sqrt(dSq);
        // Falloff: closer = stronger push.
        const w = (RADIUS - d) / RADIUS;
        pushX += (dx / d) * w;
        pushY += (dy / d) * w;
        count++;
      }
    }
    if (count > 0) {
      this.velocity.vx += pushX * STRENGTH;
      this.velocity.vy += pushY * STRENGTH;
      this.targetVelocity.vx = this.velocity.vx;
      this.targetVelocity.vy = this.velocity.vy;
    }
  }

  // Damage handler — counts hits, triggers flee, returns truthy on damage.
  // 3rd hit kicks the rat into permaFlee; below that, 1.5s short retreat.
  //
  // `attacker` is the entity that landed the hit (enemy melee/projectile owner).
  // The retreat needs its own direction: `this.target` is only the nearest
  // hostile inside AGGRO_RANGE, so a rat shot from further out — or one whose
  // target just died — used to have nothing to run from and simply stood there.
  takeDamage(amount, attacker = null) {
    if (this.invulnerabilityTimer > 0) return false;
    if (this.state === 'permaFlee') return false;
    // Gilded rats are the vault's reward — nothing can hurt them.
    if (this.gilded) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.hitsThisRoom++;
    this.invulnerabilityTimer = INVULNERABILITY_DURATION;
    const from = attacker?.position || this.target?.position || null;
    this.fleeFromPos = from ? { x: from.x, y: from.y } : null;
    this._clearDig();
    this.game?.audioSystem?.playSFX?.('enemy_hit', 0.6);
    if (this.hitsThisRoom >= PERMA_FLEE_HIT_THRESHOLD) {
      this._startPermaFlee();
    } else {
      this.state = 'flee';
      this.fleeTimer = HIT_FLEE_DURATION;
    }
    return { damaged: true };
  }

  // Render-path compatibility shims.
  shouldRenderVisible() { return true; }

  getIframeFlashColor() {
    // White blink during iframes — same cadence as Enemy renderer expects.
    if (this.invulnerabilityTimer <= 0) return null;
    const blinkCycle = Math.floor(this.invulnerabilityTimer / 0.08);
    return blinkCycle % 2 === 0 ? '#ffffff' : null;
  }

  getDOTBlinkColor() { return null; }
  getStatusPipRows() { return []; }

  // Red pulse once hp drops to/under 25% of max (0 hp included) — shared
  // convention for every non-golem companion; see Crow.getLowHealthBlinkColor.
  // Takes priority under the iframe white-flash in the renderer's color pick,
  // not here — this only reports whether the condition holds this frame.
  getLowHealthBlinkColor() {
    if (this.hp > this.maxHp * LOW_HP_BLINK_THRESHOLD) return null;
    const cycle = Math.floor(performance.now() / LOW_HP_BLINK_PERIOD_MS);
    return cycle % 2 === 0 ? '#ff0000' : null;
  }

  // ─── Internals ──────────────────────────────────────────────────────────

  _findNearestEnemy(enemies) {
    if (!enemies || enemies.length === 0) return null;
    let best = null;
    let bestDistSq = AGGRO_RANGE * AGGRO_RANGE;
    for (const e of enemies) {
      if (!e || e === this) continue;
      if (!isCompanionTarget(e)) continue;
      if (e.hp <= 0 || e.isDying) continue;
      if ((e.plane ?? 0) !== this.plane) continue;
      const c = this._centre();
      const d = enemyDistance(e, c.x, c.y, 'box') ** 2;
      if (d < bestDistSq) { bestDistSq = d; best = e; }
    }
    return best;
  }

  _chaseAndAttack(deltaTime) {
    const t = this.target;
    // Its nearest point — a Great Hand's art rather than its frame, a big
    // body's edge rather than its corner (enemyHitTest 'box').
    const c = this._centre();
    const aim = enemyNearestPoint(t, c.x, c.y, 'box');
    const dist = aim.dist;

    if (dist < BODY_CLEARANCE) {
      // In the body — back out, away from its middle, before biting.
      const box = t.getHitbox?.() ?? { x: t.position.x, y: t.position.y, width: GRID.CELL_SIZE, height: GRID.CELL_SIZE };
      let ax = c.x - (box.x + box.width / 2), ay = c.y - (box.y + box.height / 2);
      const len = Math.hypot(ax, ay) || 1;
      ax /= len; ay /= len;
      this._steer(this.position.x + ax * GRID.CELL_SIZE * 2, this.position.y + ay * GRID.CELL_SIZE * 2, SPEED);
      return null;
    }
    if (dist > ATTACK_RANGE) {
      // Approach
      // Aim the rat's centre a cell short of the edge, on its own side, so
      // it arrives outside the body rather than half inside it.
      const ux = (c.x - aim.x) / dist, uy = (c.y - aim.y) / dist;
      const half = GRID.CELL_SIZE / 2;
      this._steer(aim.x + ux * GRID.CELL_SIZE - half, aim.y + uy * GRID.CELL_SIZE - half, SPEED);
      return null;
    }
    // In range — stand and bite
    this._halt();
    if (this.attackTimer <= 0 && typeof t.takeDamage === 'function') {
      t.takeDamage(ATTACK_DAMAGE);
      this.attackTimer = ATTACK_COOLDOWN;
      return { attacked: t, damage: ATTACK_DAMAGE };
    }
    return null;
  }

  // Shared Steering toward a point, mirrored into targetVelocity (the field
  // separation and the renderer read) — walls, solid objects and hazards are
  // routed around rather than pressed against.
  _steer(x, y, speed) {
    steerToward(this.game, this, x, y, speed);
    this.targetVelocity.vx = this.velocity.vx;
    this.targetVelocity.vy = this.velocity.vy;
  }

  // Sent to a point (commandTarget): walk there, then stand on it.
  _holdAt(point) {
    const d = Math.hypot(point.x - this.position.x, point.y - this.position.y);
    if (d > HOLD_RADIUS) this._steer(point.x, point.y, SPEED * FOLLOW_SPEED_MULT);
    else this._halt();
  }

  _centre() {
    return { x: this.position.x + GRID.CELL_SIZE / 2, y: this.position.y + GRID.CELL_SIZE / 2 };
  }

  _halt() {
    this.velocity.vx = 0;
    this.velocity.vy = 0;
    this.targetVelocity.vx = 0;
    this.targetVelocity.vy = 0;
  }

  // Retreat straight away from the recorded hit origin, falling back to the
  // current target so a rat that re-acquires mid-retreat still runs the right
  // way.
  _fleeFromThreat() {
    const from = this.fleeFromPos || this.target?.position;
    if (!from) return;
    const dx = this.position.x - from.x;
    const dy = this.position.y - from.y;
    const d = Math.hypot(dx, dy);
    let dirX;
    let dirY;
    if (d < 0.001) {
      // Struck from exactly on top of us — no usable direction, so hold the
      // heading we already had rather than normalizing zero into garbage.
      const vd = Math.hypot(this.velocity.vx, this.velocity.vy) || 1;
      dirX = this.velocity.vx / vd;
      dirY = this.velocity.vy / vd;
    } else {
      dirX = dx / d;
      dirY = dy / d;
    }
    // Steer for a point FLEE_REACH away rather than pushing the bare heading,
    // so a retreat that starts against a wall slides along it instead of
    // pinning the rat in place.
    this._steer(this.position.x + dirX * FLEE_REACH, this.position.y + dirY * FLEE_REACH,
                SPEED * FLEE_SPEED_MULT);
  }

  _driftTowardPlayer(deltaTime, player) {
    if (!player) {
      this.velocity.vx = 0;
      this.velocity.vy = 0;
      this.targetVelocity.vx = 0;
      this.targetVelocity.vy = 0;
      return;
    }
    const dx = player.position.x - this.position.x;
    const dy = player.position.y - this.position.y;
    const d = Math.hypot(dx, dy);
    if (d > FOLLOW_RADIUS) this._steer(player.position.x, player.position.y, SPEED * FOLLOW_SPEED_MULT);
    else this._halt();
  }

  // Dig driver. Returns null when the rat isn't digging (caller drifts toward
  // the player instead), {} while walking to / digging a tile, and
  // { unearthed, x, y } on the frame a dig turns something up —
  // CompanionSystem spawns the Ingredient.
  _updateDig(deltaTime, player, siblings) {
    if (!player) return null;
    let tile = this.digTile;
    if (tile && (tile.destroyed || tile.ratDug || !tile.isMud?.()
                 || this._distTo(tile.position, player.position) > DIG_LEASH)) {
      this._clearDig();
      tile = null;
    }
    if (!tile) {
      if (this.digCooldown > 0) return null;
      tile = this._findDigTile(player, siblings);
      if (!tile) return null;
      this.digTile = tile;
      this.digTimer = 0;
    }

    const { x, y } = tile.position;
    if (this._distTo(this.position, tile.position) > DIG_REACH) {
      this._steer(x, y, SPEED * FOLLOW_SPEED_MULT);
      return {};
    }

    this.velocity.vx = 0;
    this.velocity.vy = 0;
    this.targetVelocity.vx = 0;
    this.targetVelocity.vy = 0;
    this.digTimer += deltaTime;
    if (this.digTimer < DIG_DURATION) return {};

    tile.ratDug = true;
    this._clearDig();
    this.digCooldown = DIG_REST;
    if (Math.random() >= DIG_CHANCE) return {};
    return { unearthed: DIG_POOL[Math.floor(Math.random() * DIG_POOL.length)], x, y };
  }

  // Nearest undug mud tile on the rat's plane, within reach of both the rat
  // and the player, that no sibling rat has already claimed.
  _findDigTile(player, siblings) {
    const objects = this.backgroundObjects; // layer-guard-ok: router-injected
    if (!objects) return null;
    let best = null;
    let bestDist = DIG_SEEK_RANGE;
    for (const obj of objects) {
      if (obj.ratDug || !obj.isMud?.()) continue;
      if (!objectOnPlane(obj, this.plane)) continue;
      if (this._distTo(obj.position, player.position) > DIG_LEASH) continue;
      if (siblings?.some(r => r !== this && r.digTile === obj)) continue;
      const d = this._distTo(this.position, obj.position);
      if (d < bestDist) { bestDist = d; best = obj; }
    }
    return best;
  }

  _clearDig() {
    this.digTile = null;
    this.digTimer = 0;
  }

  _distTo(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  _startPermaFlee() {
    this.state = 'permaFlee';
    this.fleeReached = false;
    this.permaFleeTimer = 0;
    const exits = this.game?.currentRoom?.exits;
    if (!exits) {
      this.fleeTargetPos = this._nearestEdgePoint();
      return;
    }
    const centerX = Math.floor(GRID.COLS / 2);
    const centerY = Math.floor(GRID.ROWS / 2);
    const exitPositions = {
      north: { x: centerX * GRID.CELL_SIZE, y: 2 * GRID.CELL_SIZE },
      east:  { x: (GRID.COLS - 3) * GRID.CELL_SIZE, y: centerY * GRID.CELL_SIZE },
      west:  { x: 2 * GRID.CELL_SIZE, y: centerY * GRID.CELL_SIZE },
      south: { x: centerX * GRID.CELL_SIZE, y: (GRID.ROWS - 3) * GRID.CELL_SIZE }
    };
    const available = ['north', 'east', 'west', 'south'].filter(d => exits[d]);
    let nearest = null;
    let nearestDist = Infinity;
    for (const dir of available) {
      const ep = exitPositions[dir];
      const dx = ep.x - this.position.x;
      const dy = ep.y - this.position.y;
      const d = dx * dx + dy * dy;
      if (d < nearestDist) { nearestDist = d; nearest = ep; }
    }
    // Rooms can have every exit closed (linear-spine blue rooms kill east/west
    // and can kill north; noRest zones have no south). Head for the nearest
    // wall instead — the rat can't leave through it, but the run reads as
    // fleeing rather than freezing mid-room, and the timeout ends it either way.
    this.fleeTargetPos = nearest || this._nearestEdgePoint();
  }

  // Nearest point on the room's inner border, using the same one-cell inset as
  // the exit positions above.
  _nearestEdgePoint() {
    const minX = 2 * GRID.CELL_SIZE;
    const minY = 2 * GRID.CELL_SIZE;
    const maxX = (GRID.COLS - 3) * GRID.CELL_SIZE;
    const maxY = (GRID.ROWS - 3) * GRID.CELL_SIZE;
    const { x, y } = this.position;
    const candidates = [
      { d: x - minX, p: { x: minX, y } },
      { d: maxX - x, p: { x: maxX, y } },
      { d: y - minY, p: { x, y: minY } },
      { d: maxY - y, p: { x, y: maxY } }
    ];
    return candidates.reduce((a, b) => (b.d < a.d ? b : a)).p;
  }

  _updatePermaFlee(deltaTime) {
    // The exit run is a straight steer with no pathfinding — PhysicsSystem just
    // zeroes the blocked axis — so scenery on the way can park the rat short of
    // its target forever. Since permaFlee gates takeDamage and enemy targeting,
    // that leaves an invulnerable rat standing in the room until the player
    // changes rooms. Time-box the run so the despawn always happens.
    this.permaFleeTimer += deltaTime;
    if (this.permaFleeTimer >= PERMA_FLEE_TIMEOUT) this.fleeReached = true;

    if (!this.fleeTargetPos || this.fleeReached) {
      this.velocity.vx = 0;
      this.velocity.vy = 0;
      this.targetVelocity.vx = 0;
      this.targetVelocity.vy = 0;
      return;
    }
    const dx = this.fleeTargetPos.x - this.position.x;
    const dy = this.fleeTargetPos.y - this.position.y;
    const d = Math.hypot(dx, dy);
    if (d < PERMA_FLEE_ARRIVE_DIST) {
      this.fleeReached = true;
      this.velocity.vx = 0;
      this.velocity.vy = 0;
      this.targetVelocity.vx = 0;
      this.targetVelocity.vy = 0;
      return;
    }
    // Shared steering replaces the bare straight-line steer: scenery on the
    // exit run used to park the rat short of its target until the timeout
    // (the invulnerable-strand half of bug #157).
    steerToward(this.game, this, this.fleeTargetPos.x, this.fleeTargetPos.y, PERMA_FLEE_SPEED);
    this.targetVelocity.vx = this.velocity.vx;
    this.targetVelocity.vy = this.velocity.vy;
  }
}
