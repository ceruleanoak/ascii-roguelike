import { GRID } from '../game/GameConfig.js';
import { steerToward } from './npcSteering.js';
import { buildTerrainGrid, lineWithin, DRY_GROUND } from './steeringTerrain.js';
import { ZONES } from '../data/zones.js';
import { CampNPC, CAMP_NPC_STATE } from '../entities/CampNPC.js';
import { Item } from '../entities/Item.js';
import { isInteriorActive, activeInteriorFloor } from './PlaneSystem.js';
import { inBumpFlight } from '../entities/enemyMechanics/BumpMechanic.js';
import { isCompanionTarget } from './companionTargets.js';

/**
 * CampNPCSystem
 *
 * Owns all C-room mercenary behavior:
 *   - Coin offering (well-style arc + plink) for hint or hire
 *   - Weapon pickup (sword/bow/gun only)
 *   - Tether enforcement (INTERESTED state stays near campfire)
 *   - Companion AI (chase/keep distance, attack nearest enemy)
 *   - Damage handling (enemy melee/projectiles can hit the companion)
 *   - Flee-to-exit on death (Leshy pattern)
 *
 * The active companion lives on `game.companion`. Idle/interested NPCs live on
 * the room (`room.campNPC`) and are not promoted to companion until hired.
 */

const COIN_INTERACT_RADIUS = GRID.CELL_SIZE * 1.25;
const WEAPON_PICKUP_RADIUS = GRID.CELL_SIZE * 4;
const WEAPON_SCAN_RADIUS   = GRID.CELL_SIZE * 10; // IDLE NPC walks toward weapons within this
const HEAL_PICKUP_RADIUS   = GRID.CELL_SIZE * 4;  // thrown/dropped bread or potion within this heals
const COMPANION_ATTACK_SPEED_MULT = 2.0;          // 50% slower than the player would attack
const COMPANION_FOLLOW_SPEED_MULT = 0.75;         // companion trails a bit slower than its combat speed
const COIN_ARC_DURATION = 0.55;
const COIN_ARC_PEAK_HEIGHT = GRID.CELL_SIZE * 4;


const COMPANION_FOLLOW_DISTANCE = GRID.CELL_SIZE * 4;
const COMPANION_MAX_LEASH       = GRID.CELL_SIZE * 12;
const ENEMY_AGGRO_RANGE         = GRID.CELL_SIZE * 8;

// Per-weapon-type AI tuning
const KEEPER_PREFERRED_RANGE = GRID.CELL_SIZE * 5;
const KEEPER_RANGE_TOLERANCE = GRID.CELL_SIZE * 1.5;
const KEEPER_BACK_OFF_REACH  = GRID.CELL_SIZE * 3;   // how far ahead a back-off steers for

// Delay between spotting an enemy and the first attack — gives the player a
// beat to react and prevents the companion from instantly opening fire the
// moment something walks into aggro range. Resets whenever the companion has
// no current target.
const AGGRO_ACQUIRE_DELAY = 0.5;

// Dodge roll against a sap (_updateDodgeRoll). A bat latched on (Enemy
// createSapAttack: it picks the companion as its target the way it picks the
// player) is rolled off the way the player rolls it off: the roll breaks the
// latch with the same knockback (PlayerDodgeRollSystem.start). The companion
// reacts a beat late and rolls less often than the player, so a sap can still
// cost it a tick. Roll speed mirrors the player's: 1.1x its own top speed.
const COMPANION_ROLL_REACT    = 0.3;  // seconds latched before it rolls
const COMPANION_ROLL_DURATION = 0.2;  // seconds the roll carries it (i-frames for as long)
const COMPANION_ROLL_COOLDOWN = 1.0;  // seconds between rolls
const COMPANION_ROLL_SPEED_MULT = 1.1;
const SAP_BREAK_KNOCKBACK = 300;      // PlayerDodgeRollSystem.start's roll knockback

export class CampNPCSystem {
  constructor(game) {
    this.game = game;
    this.coinAnim = null;       // { startX, startY, endX, endY, t, spinPhase, intent: 'hint'|'hire', target }
  }

  // ─── Frame update ────────────────────────────────────────────────────────

  update(dt) {
    const game = this.game;

    // Animate the in-flight coin
    if (this.coinAnim) {
      this.coinAnim.t += dt;
      this.coinAnim.spinPhase += dt * 12;
      if (this.coinAnim.t >= COIN_ARC_DURATION) {
        const anim = this.coinAnim;
        this.coinAnim = null;
        this._completeCoinOffering(anim);
      }
    }

    // Update the room's idle/interested NPC (if any) and the active companion
    const roomNPC = game.currentRoom?.campNPC;
    if (roomNPC) this._updateNPC(dt, roomNPC, /*isCompanion=*/false);

    const companion = game.companion;
    if (companion) {
      this._updateNPC(dt, companion, /*isCompanion=*/true);

      // Despawn fleeing companion that has reached an exit
      if (companion.state === CAMP_NPC_STATE.FLEEING && companion.fleeReached) {
        game.companion = null;
      }
    }
  }

  _updateNPC(dt, npc, isCompanion) {
    const windupAttack = npc.update(dt, this.game);
    if (windupAttack) this._emitAttack(windupAttack);

    // Tick companion's slowed attack cooldown (50% debuff vs player)
    if (npc._attackCooldown && npc._attackCooldown > 0) {
      npc._attackCooldown -= dt;
    }

    if (npc.state === CAMP_NPC_STATE.FLEEING) return;

    // Thrown/dropped bread or potion within range fully heals — any state,
    // but only while actually hurt (won't pick up at full health).
    this._tryConsumablePickup(npc);

    // Idle/interested room NPC: walk toward and pick up nearby weapon drops
    if (!isCompanion && (npc.state === CAMP_NPC_STATE.IDLE || npc.state === CAMP_NPC_STATE.INTERESTED)) {
      this._tryWeaponPickup(npc);

      // IDLE NPC walks toward a nearby valid weapon if one is on the ground
      if (npc.state === CAMP_NPC_STATE.IDLE) {
        this._idleSeekWeapon(dt, npc);
      }
    }

    if (npc.state === CAMP_NPC_STATE.INTERESTED) {
      this._updateInterested(dt, npc);
    } else if (npc.state === CAMP_NPC_STATE.COMPANION) {
      if (!inBumpFlight(npc, dt)) this._updateCompanion(dt, npc);
    }

    // Damage from enemy attacks (only when armed/active to keep idle NPC safe)
    if (npc.state === CAMP_NPC_STATE.INTERESTED || npc.state === CAMP_NPC_STATE.COMPANION) {
      this._applyEnemyDamage(npc);

      if (npc.hp <= 0) {
        const game = this.game;
        if (activeInteriorFloor(game)) {
          // Inside an interior, flee toward the floor-0 exit door or the up-stairs —
          // exterior exit coordinates are meaningless here.
          const interior = activeInteriorFloor(game);
          const fleeX = (interior.exitCol ?? Math.floor(interior.gridCols / 2)) * GRID.CELL_SIZE;
          const fleeY = (interior.exitRow ?? (interior.gridRows - 2)) * GRID.CELL_SIZE;
          npc.startFleeingToPosition(fleeX, fleeY);
        } else {
          npc.startFleeing(game.currentRoom?.exits || {});
        }
        // If this was the active companion, companion is still rendered until fleeReached
      }
    }

    // Clamp companion to interior bounds — the companion self-manages its position
    // with no physics collision, so without this it can drift outside the PiP panel.
    if (isCompanion && activeInteriorFloor(this.game)) {
      const C = GRID.CELL_SIZE;
      const interior = this.game.activeFloor;
      npc.position.x = Math.max(C, Math.min((interior.gridCols - 2) * C, npc.position.x));
      npc.position.y = Math.max(C, Math.min((interior.gridRows - 2) * C, npc.position.y));
    }
  }

  // ─── State: INTERESTED (tethered follow, ? indicator at limit) ──────────

  _updateInterested(dt, npc) {
    const player = this.game.player;
    if (!player) return;

    const dx = player.position.x - npc.position.x;
    const dy = player.position.y - npc.position.y;
    const distToPlayer = Math.sqrt(dx * dx + dy * dy);

    // Distance from campfire
    const cdx = npc.position.x - npc.campfirePos.x;
    const cdy = npc.position.y - npc.campfirePos.y;
    const distFromFire = Math.sqrt(cdx * cdx + cdy * cdy);

    // If at tether limit, stop and show ?
    if (distFromFire >= npc.tetherRadius) {
      npc.setIndicator('?', '#ffffff', -GRID.CELL_SIZE);
      // Pull back toward campfire slightly so they don't drift over edge
      const pullSpeed = 30;
      const len = Math.max(distFromFire, 0.001);
      npc.velocity.vx = -(cdx / len) * pullSpeed;
      npc.velocity.vy = -(cdy / len) * pullSpeed;
      // Position update delegated to PhysicsSystem.updateEntity()
      return;
    }

    // Otherwise, follow the player at a comfortable distance
    npc.clearIndicator();

    if (distToPlayer > COMPANION_FOLLOW_DISTANCE) {
      // Shared steering (stuck detection + detour + BFS fallback) — bare
      // straight-line follow catches on corners in the dungeon (#208 family).
      const followSpeed = npc.speed * COMPANION_FOLLOW_SPEED_MULT;
      const result = steerToward(this.game, npc, player.position.x, player.position.y, followSpeed);
      if (result?.heading) {
        npc.facing.x = Math.sign(result.heading.x) || npc.facing.x;
        npc.facing.y = Math.sign(result.heading.y) || npc.facing.y;
      }
      // Position update delegated to PhysicsSystem.updateEntity()
    } else {
      npc.velocity.vx = 0;
      npc.velocity.vy = 0;
    }
  }

  // ─── State: COMPANION (full follow + aggro) ─────────────────────────────

  _updateCompanion(dt, npc) {
    const game = this.game;
    const player = game.player;
    if (!player) return;

    // Companion tracks the player's plane every tick — a Sinkhole dive (or
    // any other plane-1 warp within a room) moves the player without moving
    // the companion's plane, which left it colliding against plane-0 objects
    // while the player was already in the cave (bug #313).
    npc.plane = player.plane ?? 0;

    game.hexSystem.update(dt, npc);

    // Find nearest enemy within aggro range (in same plane).
    // Inside an Interior the active enemies are on its floor, not currentRoom.
    const enemies = activeInteriorFloor(game)?.enemies ?? game.currentRoom?.enemies ?? [];
    let target = null;
    let targetDist = Infinity;
    for (const e of enemies) {
      if (!isCompanionTarget(e) || e.hp <= 0) continue;
      if ((e.plane ?? 0) !== npc.plane) continue;
      const ex = e.position.x - npc.position.x;
      const ey = e.position.y - npc.position.y;
      const d = Math.sqrt(ex * ex + ey * ey);
      if (d < targetDist) { targetDist = d; target = e; }
    }

    const hasEnemy = !!target && targetDist < ENEMY_AGGRO_RANGE;
    // Coin offering is blocked while aggro'd — see handleSpacePress.
    npc.inCombat = hasEnemy;

    // A roll owns the companion's movement while it runs (no steering, leash
    // or swing this frame).
    if (this._updateDodgeRoll(dt, npc, enemies, target)) return;

    // Aggro acquisition timer — counts up while a target is in range, resets
    // the moment the companion has no target. _tryAttack gates on this.
    if (hasEnemy) {
      npc._aggroTimer = (npc._aggroTimer || 0) + dt;
    } else {
      npc._aggroTimer = 0;
    }

    // Update facing toward target (or player if no target)
    if (hasEnemy) {
      const fx = target.position.x - npc.position.x;
      const fy = target.position.y - npc.position.y;
      const flen = Math.max(Math.sqrt(fx * fx + fy * fy), 0.001);
      npc.facing.x = fx / flen;
      npc.facing.y = fy / flen;
    } else {
      const fx = player.position.x - npc.position.x;
      const fy = player.position.y - npc.position.y;
      const flen = Math.max(Math.sqrt(fx * fx + fy * fy), 0.001);
      if (flen > 1) {
        npc.facing.x = fx / flen;
        npc.facing.y = fy / flen;
      }
    }

    // Movement: combat archetype if engaging, otherwise commanded target or follow player.
    // commandTarget is an externally-set { x, y } (e.g., DungeonSystem switch puzzle); enemy aggro overrides it.
    let steer = null;
    if (hasEnemy) {
      steer = this._moveCombat(dt, npc, target, targetDist);
      this._tryAttack(npc, target, targetDist);
    } else if (npc.commandTarget) {
      steer = this._moveToTarget(dt, npc, npc.commandTarget);
    } else {
      steer = this._moveFollow(dt, npc, player);
    }

    // Hard leash to player — suspended while honoring a command target so the
    // companion can reach distant interactables (e.g., the second floor switch),
    // and while steering is routing it around something: the leash pulls in a
    // straight line, so applied mid-route it drags the companion back into the
    // wall it is walking around and pins it there. It also only pulls over
    // dry, open ground: a position write skips collision and terrain, so a
    // companion holding in a fight was dragged straight into the deep water
    // (or lava, or a wall) between it and a player across a lake.
    const routing = steer && steer.mode !== 'direct';
    if (!npc.commandTarget && !routing) {
      const px = player.position.x - npc.position.x;
      const py = player.position.y - npc.position.y;
      const playerDist = Math.sqrt(px * px + py * py);
      if (playerDist > COMPANION_MAX_LEASH) {
        const len = Math.max(playerDist, 0.001);
        const pullX = (px / len) * (playerDist - COMPANION_MAX_LEASH);
        const pullY = (py / len) * (playerDist - COMPANION_MAX_LEASH);
        if (this._leashClear(npc, pullX, pullY)) {
          npc.position.x += pullX;
          npc.position.y += pullY;
        }
      }
    }
  }

  // The companion's dodge roll: rolls off any bat sapping it once the sap has
  // held it COMPANION_ROLL_REACT, away from `target` (else to either side, on
  // dry ground), breaking every latch on it. True while a roll is moving it.
  // The roll ends on its own timer, so it is a straight burst rather than a
  // steerToward walk (the CLAUDE.md steering rule's self-terminating case);
  // the direction is checked clear before it starts.
  _updateDodgeRoll(dt, npc, enemies, target) {
    if (npc.rollCooldown > 0) npc.rollCooldown -= dt;
    if (npc.rollTimer > 0) {
      npc.rollTimer -= dt;
      const speed = npc.speed * COMPANION_ROLL_SPEED_MULT;
      npc.velocity.vx = npc.rollDirection.x * speed;
      npc.velocity.vy = npc.rollDirection.y * speed;
      if (npc.rollTimer > 0) return true;
      npc.velocity.vx = 0;
      npc.velocity.vy = 0;
      return false;
    }

    const sappers = enemies.filter(e => e?.sapping && e.sappingTarget === npc);
    npc.sappedTimer = sappers.length ? npc.sappedTimer + dt : 0;
    if (!sappers.length || npc.sappedTimer < COMPANION_ROLL_REACT || npc.rollCooldown > 0) return false;

    // Away from the nearest foe not riding on it (a latched bat sits on its
    // position, so it gives no direction).
    const free = target && !sappers.includes(target) ? target : this._nearestFoe(npc, enemies, sappers);
    const dir = this._rollDirection(npc, free);
    if (!dir) return false;
    for (const sapper of sappers) sapper.breakSapping(SAP_BREAK_KNOCKBACK);
    npc.sappedTimer = 0;
    npc.rollDirection = dir;
    npc.rollTimer = COMPANION_ROLL_DURATION;
    npc.rollCooldown = COMPANION_ROLL_COOLDOWN;
    npc.invulnerabilityTimer = Math.max(npc.invulnerabilityTimer, COMPANION_ROLL_DURATION);
    if (dir.x) npc.facing.x = Math.sign(dir.x);
    if (dir.y) npc.facing.y = Math.sign(dir.y);
    return true;
  }

  _nearestFoe(npc, enemies, skip) {
    let best = null, bestDist = Infinity;
    for (const e of enemies) {
      if (!e || e.hp <= 0 || skip.includes(e) || (e.plane ?? 0) !== npc.plane) continue;
      const d = Math.hypot(e.position.x - npc.position.x, e.position.y - npc.position.y);
      if (d < bestDist) { bestDist = d; best = e; }
    }
    return best;
  }

  // A unit roll direction for the companion: away from `target`, else either
  // side of it, whichever first has dry, open ground for the whole roll.
  // Null when all three are blocked.
  _rollDirection(npc, target) {
    const game = this.game;
    const cx = npc.position.x + npc.width / 2, cy = npc.position.y + npc.height / 2;
    let ax = 0, ay = 1;
    if (target) {
      const dx = cx - (target.position.x + (target.width ?? GRID.CELL_SIZE) / 2);
      const dy = cy - (target.position.y + (target.height ?? GRID.CELL_SIZE) / 2);
      const len = Math.hypot(dx, dy);
      if (len > 0.001) { ax = dx / len; ay = dy / len; }
    }
    const side = Math.random() < 0.5 ? 1 : -1;
    const dirs = [{ x: ax, y: ay }, { x: -ay * side, y: ax * side }, { x: ay * side, y: -ax * side }];
    const reach = Math.max(GRID.CELL_SIZE, npc.speed * COMPANION_ROLL_SPEED_MULT * COMPANION_ROLL_DURATION);
    const map = npc.collisionMap || game.activeRoom?.collisionMap || game.currentRoom?.collisionMap || null;
    const grid = buildTerrainGrid(game, npc, map);
    return dirs.find(d => lineWithin(grid, cx, cy, cx + d.x * reach, cy + d.y * reach, DRY_GROUND, npc.width, npc.height)) ?? null;
  }

  // Whether the leash's straight pull of (dx, dy) keeps the companion's box
  // on ground it could walk (no walls, hazards or deep water on the way).
  _leashClear(npc, dx, dy) {
    const game = this.game;
    const map = npc.collisionMap || game.activeRoom?.collisionMap || game.currentRoom?.collisionMap || null;
    const grid = buildTerrainGrid(game, npc, map);
    const cx = npc.position.x + npc.width / 2, cy = npc.position.y + npc.height / 2;
    return lineWithin(grid, cx, cy, cx + dx, cy + dy, DRY_GROUND, npc.width, npc.height);
  }

  _moveToTarget(dt, npc, target) {
    const dx = target.x - npc.position.x;
    const dy = target.y - npc.position.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < GRID.CELL_SIZE * 0.4) {
      npc.velocity.vx = 0;
      npc.velocity.vy = 0;
      return;
    }
    // Shared steering (stuck detection + detour + BFS fallback): the switch-
    // puzzle dispatch and interior flee paths cross real rooms with walls,
    // and bare straight-line steering wedges against the first one (#208).
    const result = steerToward(this.game, npc, target.x, target.y, npc.speed);
    if (result?.heading) {
      npc.facing.x = Math.sign(result.heading.x) || npc.facing.x;
      npc.facing.y = Math.sign(result.heading.y) || npc.facing.y;
    }
    // Position update delegated to PhysicsSystem.updateEntity()
    return result;
  }

  _moveFollow(dt, npc, player) {
    const dx = player.position.x - npc.position.x;
    const dy = player.position.y - npc.position.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (dist > COMPANION_FOLLOW_DISTANCE) {
      // Shared steering (stuck detection + detour + BFS fallback) — bare
      // straight-line follow catches on corners in the dungeon (#208 family).
      const followSpeed = npc.speed * COMPANION_FOLLOW_SPEED_MULT;
      const result = steerToward(this.game, npc, player.position.x, player.position.y, followSpeed);
      if (result?.heading) {
        npc.facing.x = Math.sign(result.heading.x) || npc.facing.x;
        npc.facing.y = Math.sign(result.heading.y) || npc.facing.y;
      }
      // Position update delegated to PhysicsSystem.updateEntity()
      return result;
    }
    npc.velocity.vx = 0;
    npc.velocity.vy = 0;
    return null;
  }

  _moveCombat(dt, npc, target, distToTarget) {
    const wt = npc.weapon?.data?.weaponType;
    const isMelee = wt === 'MELEE';

    let desiredDist;
    if (isMelee) {
      // Stand at the swing's sweet spot: close enough that the enemy is inside
      // the attack hitbox, far enough that the enemy doesn't slip past it. Short
      // patterns like multistab spawn a 12x12 hitbox at +range; if we stop at
      // range*0.6 the enemy can sit inside the dead zone and never get hit.
      const range = npc.weapon.data.range || 20;
      desiredDist = Math.max(range - GRID.CELL_SIZE * 0.25, GRID.CELL_SIZE);
    } else {
      desiredDist = KEEPER_PREFERRED_RANGE; // bow/gun keep distance
    }

    const dx = target.position.x - npc.position.x;
    const dy = target.position.y - npc.position.y;
    const len = Math.max(distToTarget, 0.001);
    const dirX = dx / len;
    const dirY = dy / len;

    const tolerance = isMelee ? GRID.CELL_SIZE * 0.5 : KEEPER_RANGE_TOLERANCE;
    // Approach and back-off both go through the shared steering, so a target
    // across a wall is walked around to, and a retreat that starts against a
    // wall slides along it, instead of pressing into it (#208 family).
    // Position update delegated to PhysicsSystem.updateEntity()
    if (distToTarget > desiredDist + tolerance) {
      return steerToward(this.game, npc, target.position.x, target.position.y, npc.speed);
    }
    if (distToTarget < desiredDist - tolerance) {
      const backX = npc.position.x - dirX * KEEPER_BACK_OFF_REACH;
      const backY = npc.position.y - dirY * KEEPER_BACK_OFF_REACH;
      return steerToward(this.game, npc, backX, backY, npc.speed * 0.7);
    }
    npc.velocity.vx = 0;
    npc.velocity.vy = 0;
    return null;
  }

  _tryAttack(npc, target, distToTarget) {
    // Aggro acquisition delay — companion can't fire until it's been locked on
    // for AGGRO_ACQUIRE_DELAY seconds. Prevents instant attacks on first sight.
    if ((npc._aggroTimer || 0) < AGGRO_ACQUIRE_DELAY) return;
    // Companion-side cooldown enforces a 50% attack-speed debuff vs the player
    if ((npc._attackCooldown || 0) > 0) return;

    const game = this.game;
    const weapon = npc.weapon;
    if (!weapon) return;

    const wt = weapon.data.weaponType;
    const setCooldown = () => {
      const base = weapon.data.cooldown || weapon.data.recovery || 0.5;
      npc._attackCooldown = base * COMPANION_ATTACK_SPEED_MULT;
    };
    const activeEnemies = this._activeEnemies();

    // Bow charge release: when fully charged, release toward target
    if (wt === 'BOW') {
      if (weapon.isCharging) {
        if (weapon.chargeTime >= weapon.maxChargeTime * 0.85) {
          const arrows = weapon.releaseBow();
          if (arrows) {
            game.combatSystem.createAttack(arrows, activeEnemies);
            setCooldown();
          }
        }
      } else if (weapon.canUse() && distToTarget < ENEMY_AGGRO_RANGE) {
        weapon.use(npc); // starts charging
      }
      return;
    }

    if (wt === 'GUN') {
      if (weapon.canUse() && distToTarget < ENEMY_AGGRO_RANGE) {
        // A windup gun (Sling) returns null here and fires from _emitAttack
        // when the windup ends; the companion debuff starts either way.
        const attack = weapon.use(npc);
        if (attack) game.combatSystem.createAttack(attack, activeEnemies);
        setCooldown();
      }
      return;
    }

    if (wt === 'MELEE') {
      const range = weapon.data.range || 20;
      const swingRange = range + GRID.CELL_SIZE; // grace
      if (distToTarget < swingRange && weapon.canUse()) {
        // Bypass windup for predictable companion swing timing
        const attack = weapon.executeAttack(npc, 0);
        if (attack) {
          game.combatSystem.createAttack(attack, activeEnemies);
          weapon.cooldownTimer = weapon.data.recovery || weapon.data.cooldown || 0.5;
          setCooldown();
        }
      }
      return;
    }
  }

  // Route attacks to the active enemy list (interior or surface) so the
  // companion's hits register against dungeon enemies, not the surface room.
  _activeEnemies() {
    const game = this.game;
    return activeInteriorFloor(game)?.enemies ?? game.currentRoom?.enemies ?? [];
  }

  // A windup the weapon finished on its own tick (CampNPC.update) — the shot
  // the companion committed to in _tryAttack lands here.
  _emitAttack(attack) {
    this.game.combatSystem.createAttack(attack, this._activeEnemies());
  }

  // ─── IDLE: walk toward a nearby dropped weapon ──────────────────────────

  _idleSeekWeapon(dt, npc) {
    const items = this.game.items;
    if (!items?.length) return;

    let nearest = null;
    let nearestDist = Infinity;
    const now = performance.now();
    for (const item of items) {
      if (item.pickupReadyAt && item.pickupReadyAt > now) continue;
      if (!CampNPC.acceptsWeapon(item)) continue;
      const dx = item.position.x - npc.position.x;
      const dy = item.position.y - npc.position.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < nearestDist) { nearestDist = d; nearest = item; }
    }

    if (!nearest || nearestDist > WEAPON_SCAN_RADIUS) {
      npc.velocity.vx = 0;
      npc.velocity.vy = 0;
      return;
    }

    // Walk toward the weapon (pickup happens via _tryWeaponPickup)
    // Position update delegated to PhysicsSystem.updateEntity()
    const dx = nearest.position.x - npc.position.x;
    const dy = nearest.position.y - npc.position.y;
    const len = Math.max(Math.sqrt(dx * dx + dy * dy), 0.001);
    npc.velocity.vx = (dx / len) * npc.speed;
    npc.velocity.vy = (dy / len) * npc.speed;
  }

  // ─── Weapon pickup ──────────────────────────────────────────────────────

  _tryWeaponPickup(npc) {
    if (npc._pickupCooldown > 0) return;
    const game = this.game;
    const items = game.items;
    if (!items || items.length === 0) return;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      // Respect normal pickup-ready timer so a just-dropped weapon doesn't snap back
      if (item.pickupReadyAt && item.pickupReadyAt > performance.now()) continue;
      if (!CampNPC.acceptsWeapon(item)) continue;

      const dx = item.position.x - npc.position.x;
      const dy = item.position.y - npc.position.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > WEAPON_PICKUP_RADIUS) continue;

      // Pick it up — replace any existing weapon (drops the old one)
      if (npc.weapon) {
        const old = npc.weapon;
        old.position = { x: npc.position.x, y: npc.position.y };
        old.velocity = { vx: 0, vy: 0 };
        old.pickupReadyAt = performance.now() + 1500;
        items.push(old);
        if (game.physicsSystem) game.physicsSystem.addEntity(old);
      }
      npc.weapon = item;
      // Hand the companion a "ready" weapon. Player-dropped bows can carry over
      // any of: empty magazine + 9999 cooldown, mid-charge state pointing at the
      // previous owner, or an active windup — all of which would make the bow's
      // charge/fire pipeline misbehave for the npc. Sanitize fully.
      this._sanitizeWeaponForCarrier(item);
      items.splice(i, 1);
      if (game.physicsSystem) game.physicsSystem.removeEntity(item);

      // First weapon transitions IDLE → INTERESTED
      if (npc.state === CAMP_NPC_STATE.IDLE) npc.setInterested();
      game.audioSystem?.playSFX?.('pickup');
      game.menuSystem?.showPickupMessage?.(`HIRED FOR ${item.data.name?.toUpperCase() ?? 'A WEAPON'}?`);
      return;
    }
  }

  // ─── Consumable pickup (thrown/dropped bread or potion → full heal) ────

  // Bread and potions must actually be thrown/dropped onto the ground for the
  // NPC to notice them (SHIFT-throw or bread's own SPACE-drop) — handing them
  // over isn't a thing the NPC does. Only picked up while hurt; at full
  // health the item is left alone for the player to reclaim.
  _tryConsumablePickup(npc) {
    if (npc.hp >= npc.maxHp) return;
    const game = this.game;
    const items = game.items;
    if (!items || items.length === 0) return;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.pickupReadyAt && item.pickupReadyAt > performance.now()) continue;
      if (!CampNPC.acceptsHeal(item)) continue;

      const dx = item.position.x - npc.position.x;
      const dy = item.position.y - npc.position.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > HEAL_PICKUP_RADIUS) continue;

      npc.hp = npc.maxHp;
      items.splice(i, 1);
      if (game.physicsSystem) game.physicsSystem.removeEntity(item);
      game.audioSystem?.playSFX?.('pickup');
      game.menuSystem?.showPickupMessage?.('HEALED.');
      return;
    }
  }

  // ─── Coin offering (SPACE near NPC with `c` ingredient) ─────────────────

  /** Returns true if SPACE was handled by the camp NPC system. */
  handleSpacePress() {
    const game = this.game;
    const player = game.player;
    if (!player) return false;
    // Coin interactions are surface-only — inside an Interior the player can't
    // see or reach the C-room campfire, so swallow nothing and let the interior
    // system handle SPACE instead.
    if (isInteriorActive(game)) return false;

    const npc = game.companion ?? game.currentRoom?.campNPC;
    if (!npc) return false;
    if (npc.state === CAMP_NPC_STATE.FLEEING) return false;
    // No coin offerings while aggro'd — the NPC is busy fighting.
    if (npc.inCombat) return false;
    if (this.coinAnim) return true; // ritual in progress, swallow

    const pcx = player.position.x + GRID.CELL_SIZE / 2;
    const pcy = player.position.y + GRID.CELL_SIZE / 2;
    const ncx = npc.position.x + GRID.CELL_SIZE / 2;
    const ncy = npc.position.y + GRID.CELL_SIZE / 2;
    const dx = pcx - ncx, dy = pcy - ncy;
    if (dx * dx + dy * dy > COIN_INTERACT_RADIUS * COIN_INTERACT_RADIUS) return false;

    // Cursed Run: no coin asked — the first SPACE and it follows, and the
    // Camp NPC is Forsaken (no fire is kept by one again this run).
    if (game.cursedRun && npc !== game.companion) return this._joinCursed(npc);

    // Empty-handed SPACE: campfire talk instead of an offering (the Well's
    // shape — a coin buys the ritual, no coin gets a plain line). Only at the
    // fire: a hired companion walks at the player's elbow, and talk there
    // would take SPACE from everything else it does in a fight.
    if (!game.inventorySystem?.hasCoin()) {
      return npc !== game.companion && game.dialogueSystem.talk(npc);
    }

    // Determine intent: heal takes priority when hurt, then hire (INTERESTED
    // + armed), otherwise hint.
    let intent;
    if (npc.hp < npc.maxHp) {
      intent = 'heal';
    } else if (npc.state === CAMP_NPC_STATE.INTERESTED && npc.weapon) {
      intent = 'hire';
    } else {
      intent = 'hint';
    }

    game.inventorySystem.removeCoin();
    this.coinAnim = {
      startX: pcx, startY: pcy,
      endX: ncx,   endY: ncy,
      t: 0, spinPhase: 0,
      intent, target: npc,
      zone: game.currentRoom?.zone || 'green'
    };
    return true;
  }

  _completeCoinOffering(anim) {
    const game = this.game;
    if (!anim?.target) return;

    // Note: the room the toss started in may already be gone by the time the
    // arc finishes (rooms are regenerated fresh on every transition, and the
    // ~0.55s coin arc leaves enough time to walk into the next one). The
    // offering must still resolve against the captured npc/zone rather than
    // bailing out on a stale game.currentRoom reference — bailing here used
    // to spend the coin and silently drop the NPC with nothing to show for it.
    const npc = anim.target;
    game.audioSystem?.playSFX?.('coin_plink');

    if (anim.intent === 'heal') {
      npc.hp = npc.maxHp;
      game.menuSystem?.showPickupMessage?.('HEALED.');
    } else if (anim.intent === 'hire') {
      this._promoteToCompanion(npc);
      game.menuSystem?.showPickupMessage?.('AT YOUR SIDE.');
    } else {
      // Hint — the NPC speaks a zone wise-saying through the dialogue box.
      // Never center-screen text: that's the narrator's voice, not an NPC's.
      const sayings = ZONES[anim.zone]?.wiseSayings || [];
      const text = sayings.length > 0
        ? sayings[Math.floor(Math.random() * sayings.length)]
        : 'KEEP MOVING.';
      game.dialogueSystem?.open(npc, [text]);
    }
    game.menuSystem?.updateUI?.();
  }

  /**
   * A Cursed Run's Camp NPC joins on the first interaction, replacing any
   * current companion (hireFollower's shape).
   */
  _joinCursed(npc) {
    const game = this.game;
    if (game.companion) game.physicsSystem.removeEntity(game.companion);
    this._promoteToCompanion(npc);
    game.cursedRunSystem.forsake(game, npc);
    return game.dialogueSystem.open(npc, ['YOU LEAD. I WILL FOLLOW.']);
  }

  /**
   * Make `npc` the active companion: off the room (room.campNPC → game.companion),
   * its weapon made ready, registered with physics. The coin hire and the
   * CheatMenu's COMPANIONS spawn both land here.
   */
  _promoteToCompanion(npc) {
    const game = this.game;
    if (game.currentRoom && game.currentRoom.campNPC === npc) {
      game.currentRoom.campNPC = null;
    }
    game.companion = npc;
    npc.setCompanion();
    // Promoting to companion is the first moment the bow/gun fire pipeline
    // becomes active — make sure nothing carried over from the INTERESTED
    // phase or a previous owner.
    if (npc.weapon) this._sanitizeWeaponForCarrier(npc.weapon);
    npc._attackCooldown = 0;
    // The room.campNPC was never added to physicsSystem (only game.companion
    // gets registered). Register now so the companion can move immediately.
    this.registerWithPhysics(game.physicsSystem);
  }

  /**
   * COMMAND on an NPC (InfluenceSystem.command): `npc` follows as the
   * companion — an unarmed Camp NPC wearing its glyph and color, which still
   * picks up and fights like any hired one. Replaces any current companion.
   */
  /**
   * `npc` leaves its room or floor and follows as the companion
   * (hireFollower) — COMMAND's YES and the Witch joining a Cursed Run.
   */
  takeFollower(npc) {
    const game = this.game;
    const npcs = game.interiorManager.activeNpcs();
    const index = npcs.indexOf(npc);
    if (index !== -1) npcs.splice(index, 1);
    if (game.dialogueSystem?.getState?.()?.npc === npc) game.dialogueSystem.close?.();
    return this.hireFollower(npc);
  }

  hireFollower(npc) {
    const game = this.game;
    if (game.companion) game.physicsSystem.removeEntity(game.companion);
    const { x, y } = npc.position;
    const follower = new CampNPC(x, y, { x, y });
    follower.char = npc.char;
    follower.color = npc.color;
    follower.hexes = !!npc.hexesAsCompanion;
    follower.plane = game.player?.plane ?? 0;
    this._promoteToCompanion(follower);
    // registerWithPhysics read the surface room's map; inside an Interior the
    // follower walks the floor's (InteriorManager's entry resync).
    const floor = activeInteriorFloor(game);
    if (floor) follower.collisionMap = floor.collisionMap;
    return follower;
  }

  /**
   * CheatMenu COMPANIONS: a Camp NPC already hired, holding `weaponChar`,
   * beside the player. Replaces any current companion. Surface EXPLORE only —
   * registerWithPhysics reads the current room's collision map.
   */
  spawnCheatCompanion(weaponChar) {
    const game = this.game;
    const room = game.currentRoom;
    const origin = game.player.position;
    const pos = game.findSpawnPosition(origin, GRID.CELL_SIZE * 2, room.collisionMap, room.enemies) ?? origin;
    if (game.companion) game.physicsSystem.removeEntity(game.companion);
    const npc = new CampNPC(pos.x, pos.y, { x: pos.x, y: pos.y });
    npc.weapon = new Item(weaponChar, pos.x, pos.y);
    this._promoteToCompanion(npc);
    return npc;
  }

  // ─── Damage from enemies ────────────────────────────────────────────────

  _applyEnemyDamage(npc) {
    const cs = this.game.combatSystem;
    if (!cs) return;
    if (npc.invulnerabilityTimer > 0) return;

    // Projectiles
    const projs = cs.enemyProjectiles || [];
    for (let i = projs.length - 1; i >= 0; i--) {
      const p = projs[i];
      if ((p.plane ?? 0) !== npc.plane) continue;
      if (this._pointHitsNPC(p.position.x, p.position.y, npc, GRID.CELL_SIZE * 0.6)) {
        npc.takeDamage(p.damage || 1, { isBullet: true, attacker: p.owner });
        projs.splice(i, 1);
        cs.createDamageNumber?.(p.damage || 1, npc.position.x, npc.position.y, npc.color);
        return;
      }
    }

    // Melee attack hitboxes
    const melee = cs.enemyMeleeAttacks || [];
    for (const m of melee) {
      if (m.windupPhase) continue;
      if (m.hasHit) continue;
      if ((m.plane ?? 0) !== npc.plane) continue;
      if (this._rectHitsNPC(m, npc)) {
        m.hasHit = true;
        npc.takeDamage(m.damage || 1, { isMelee: true, attacker: m.owner });
        cs.createDamageNumber?.(m.damage || 1, npc.position.x, npc.position.y, npc.color);
        return;
      }
    }
  }

  _pointHitsNPC(x, y, npc, radius) {
    const cx = npc.position.x + npc.width / 2;
    const cy = npc.position.y + npc.height / 2;
    const dx = x - cx, dy = y - cy;
    const r = radius + Math.min(npc.width, npc.height) / 2;
    return dx * dx + dy * dy < r * r;
  }

  _rectHitsNPC(attack, npc) {
    const ax = attack.position.x;
    const ay = attack.position.y;
    const aw = attack.width || GRID.CELL_SIZE;
    const ah = attack.height || GRID.CELL_SIZE;
    const nx = npc.position.x;
    const ny = npc.position.y;
    return (
      ax < nx + npc.width && ax + aw > nx &&
      ay < ny + npc.height && ay + ah > ny
    );
  }

  // ─── Room transition hook ───────────────────────────────────────────────

  /** Teleport the companion to wherever the player just landed. */
  snapCompanionToPlayer(offset = GRID.CELL_SIZE) {
    const npc = this.game.companion;
    const player = this.game.player;
    if (!npc || !player) return;
    if (npc.state === CAMP_NPC_STATE.FLEEING) return;
    npc.position.x = player.position.x + offset;
    npc.position.y = player.position.y;
    npc.velocity.vx = 0;
    npc.velocity.vy = 0;
  }

  /** Teleports companion to player and restores full HP. Called on room entry. */
  onRoomEnter() {
    const game = this.game;
    const npc = game.companion;
    if (!npc) return;
    if (npc.state === CAMP_NPC_STATE.FLEEING) return;

    npc.position.x = game.player.position.x + GRID.CELL_SIZE; // beside player
    npc.position.y = game.player.position.y;
    npc.velocity.vx = 0;
    npc.velocity.vy = 0;
    npc.hp = npc.maxHp;
    npc.invulnerabilityTimer = 0;
    npc._attackCooldown = 0;
    npc.bumpFlightTimer = 0;
    // Mirror the player's per-room reset, and additionally clear any lingering
    // charge/windup state so the bow/gun fire pipeline starts clean each room.
    if (npc.weapon) this._sanitizeWeaponForCarrier(npc.weapon);
  }

  /**
   * Re-register the companion with PhysicsSystem after physicsSystem.clear().
   * Call this after every physics entity rebuild in the EXPLORE state.
   * Sets collisionMap from the current room so wall/slope/object collision matches the player's.
   */
  registerWithPhysics(physicsSystem) {
    const npc = this.game.companion;
    if (!npc) return;
    npc.collisionMap = this.game.currentRoom?.collisionMap || null;
    physicsSystem.addEntity(npc);
  }

  /**
   * Reset every piece of transient state that could prevent the companion's
   * weapon from entering the normal use → charge → release → cooldown cycle.
   * Called when a weapon changes hands (pickup) and on room entry.
   */
  _sanitizeWeaponForCarrier(item) {
    if (!item) return;
    item.resetUses?.();
    item.isCharging = false;
    item.chargeTime = 0;
    item.chargingPlayer = null;
    item.windupActive = false;
    item.windupTimer = 0;
    item.pendingPlayer = null;
    item.attackLockTimer = 0;
    // resetUses only clears cooldowns > 1000 (the 9999 sentinel). A normal
    // post-fire cooldown left by the previous owner would otherwise force the
    // npc to wait it out before the first shot.
    if (item.cooldownTimer > 0) item.cooldownTimer = 0;
    item.chargeAttackUsed = false;
  }

  // ─── Coin animation rendering helper ────────────────────────────────────

  /** Returns the active coin anim (for renderer), or null. */
  getCoinAnim() {
    return this.coinAnim;
  }

}

export const COIN_ARC_PEAK_HEIGHT_EXPORT = COIN_ARC_PEAK_HEIGHT;
export const COIN_ARC_DURATION_EXPORT = COIN_ARC_DURATION;
