/**
 * FireSystem — deterministic fire front through connected flammables.
 *
 * Sibling of ElectricitySystem: PhysicsSystem / CombatSystem / TrapSystem
 * detect contact and delegate here; this system owns propagation and
 * consequences. BackgroundObject keeps the per-object burn state
 * (onFire / fireTimer / ignite / burnGrass) — FireSystem orchestrates it.
 *
 * Spread model (replaces the old 15%/s adjacency roll + 5% ember-ignition
 * roll that lived in main.js): every IGNITE_INTERVAL, each burning object
 * rolls SPREAD_CHANCE against flammable, non-burning orthogonal neighbors
 * (no diagonals — lets a single burnt/cut tile act as a real firebreak
 * instead of being flanked at the corners).
 *
 * Counterplay / propagation rules:
 *   - Burnt grass (flammability 'none' after burnGrass) never re-ignites —
 *     the decaying tail behind the front is permanent and readable.
 *   - Cutting grass / destroying objects ahead of the front is a firebreak;
 *     water and other non-flammables block naturally.
 *   - Embers are pure visuals now — they never ignite anything.
 *
 * Sources (all routed through igniteObject):
 *   - Fire weapons / projectiles (CombatSystem)
 *   - Fire Trap detonation (TrapSystem)
 *   - Burning entities (ambient scan below): an enemy with an active burn
 *     status — or the player on fire — ignites the flammable object on its
 *     own tile, mirroring ElectricitySystem's ambient source scan.
 *   - Burning ground (same scan): a lava or fire trail puddle ignites the
 *     flammable object in its cell.
 *
 * Rendering: the cached background canvas only redraws when dirty, so this
 * system marks the background dirty on every fire state TRANSITION (ignite,
 * burn-out, burnGrass) — never every frame. The per-frame flicker draw for
 * burning objects lives in ExploreRenderer.drawBurningObjects.
 */

import { GRID } from '../game/GameConfig.js';
import { tagInteriorPlane, isInteriorActive } from './PlaneSystem.js';
import { revealRodChest } from './rodChest.js';

const IGNITE_INTERVAL = 0.4;  // seconds per spread step
const SPREAD_CHANCE = 0.5;    // per-neighbor ignition chance each spread step
const SCAN_INTERVAL = 0.25;   // burning-entity contact scan cadence
// The catching-fire sound crackles: no two gaps alike, some nearly on top of
// each other, and never in step with IGNITE_INTERVAL, which made it march.
// Fixed lists rather than Math.random, which a demo replay seeds and a sound
// must not move; their lengths share no factor, so the pairing takes 77 sounds
// to come round.
const CATCH_FIRE_GAPS = [0.09, 0.47, 0.17, 0.06, 0.71, 0.13, 0.31, 0.07, 0.58, 0.22, 0.11]; // seconds
const CATCH_FIRE_VOLUMES = [0.35, 0.16, 0.27, 0.12, 0.31, 0.2, 0.14];
const CATCH_FIRE_CRACKLES = 3; // sounds owed after the latest thing to catch
const PARTICLE_BUDGET = 200;  // shared particle cap (same as the old main.js code)

// Player direct-contact ember stacking (moved from main.js unchanged):
// overlapping a burning object accrues stacks; 3 stacks within the window
// applies a real burn.
const EMBER_STACK_COOLDOWN = 0.5;
const EMBER_STACK_WINDOW = 2.0;
const EMBER_THRESHOLD = 3;

export class FireSystem {
  constructor(game) {
    this.game = game;
    this.spreadTimer = 0;
    this.scanTimer = 0;
    this._burning = new Set(); // objects seen onFire last frame (transition tracking)
    this._room = null;         // room the tracking set belongs to
    this._cracklesOwed = 0;    // catching-fire sounds still to play
    this._crackleCount = 0;    // sounds played, the place in both crackle lists
    this._crackleCooldown = 0;
  }

  reset() {
    this.spreadTimer = 0;
    this.scanTimer = 0;
    this._burning.clear();
    this._room = null;
    this._cracklesOwed = 0;
    this._crackleCount = 0;
    this._crackleCooldown = 0;
  }

  // ── Ignition (single entry point) ────────────────────────────────────────

  /**
   * Ignite a background object from an AMBIENT source — adjacency spread
   * (`_advanceFront`) or a burning entity's contact scan
   * (`_scanBurningEntities`). Routes through `registerSpark()` rather than
   * `ignite()` directly so an object with `sparkThreshold` (Tree) needs that
   * many roughly-concurrent ambient sparks before it actually catches;
   * objects with no threshold ignite immediately, unchanged. Direct
   * fire-weapon damage bypasses this entirely — CombatSystem._ignite() calls
   * `obj.ignite()` itself, never this method.
   *
   * Returns true if the object is burning after the call (false while still
   * accumulating sparks, or for non-flammables — matches the prior
   * `ignite()`-only contract). Marks the background dirty on a fresh
   * ignition so the cached canvas drops the object (it moves to the
   * foreground flicker pass).
   */
  igniteObject(obj, duration = 5.0) {
    if (!obj || obj.destroyed) return false;
    const wasBurning = obj.onFire;
    const ignited = obj.registerSpark(duration);
    if (ignited && !wasBurning) {
      this._burning.add(obj);
      this._cracklesOwed = CATCH_FIRE_CRACKLES;
      this.game.renderer?.markBackgroundDirty?.();
    }
    return ignited;
  }

  // ── Per-frame ────────────────────────────────────────────────────────────

  update(deltaTime) {
    const game = this.game;

    // Fire state is per-room and rooms regenerate — drop the tracking set on
    // transition so stale objects can't mark the new room's background dirty.
    const enteredRoom = this._room !== game.currentRoom;
    if (enteredRoom) {
      this._burning.clear();
      this._room = game.currentRoom;
    }

    const objects = this._activeObjects();

    this._trackTransitions(objects);
    this._advanceFront(deltaTime, objects);
    this._emitEmbers(deltaTime, objects);
    this._applyPlayerContact(objects);
    this._scanBurningEntities(deltaTime, objects);
    this._playCatchFire(deltaTime, enteredRoom);
  }

  // Something catching is heard at once, then crackles on for a few sounds at
  // uneven gaps. A front that keeps spreading keeps topping them up, so it
  // sizzles without a beat. What was already burning when the room was entered
  // didn't just catch.
  _playCatchFire(deltaTime, enteredRoom) {
    this._crackleCooldown -= deltaTime;
    if (enteredRoom) this._cracklesOwed = 0;
    if (this._cracklesOwed <= 0 || this._crackleCooldown > 0) return;
    const volume = CATCH_FIRE_VOLUMES[this._crackleCount % CATCH_FIRE_VOLUMES.length];
    this.game.audioSystem?.playSFX?.('catch_fire', volume);
    this._crackleCooldown = CATCH_FIRE_GAPS[this._crackleCount % CATCH_FIRE_GAPS.length];
    this._crackleCount++;
    this._cracklesOwed--;
  }

  // Detect fire state transitions regardless of entry point (lava contact in
  // InteractionSystem still calls obj.ignite directly) and mark the background
  // dirty exactly once per transition: new burn, burn-out, or burnGrass.
  _trackTransitions(objects) {
    let dirty = false;
    for (const obj of this._burning) {
      if (!obj.onFire || obj.destroyed) {
        // A Tree that burned all the way down (as opposed to being chopped,
        // which already drops via destroyObject:spawnIngredient: in
        // InteractionSystem) bypasses the dropEffect loot pipeline entirely —
        // BackgroundObject.update() sets `destroyed = true` directly on
        // burnout. This is the one place that transition is observable, so
        // it's the drop hook: same Ash ingredient the Fireplace already
        // stokes with, at a modest rate since burning down a tree costs
        // nothing to attempt.
        if (obj.destroyed && obj.originalChar === 'Y' && Math.random() < 0.35) {
          this.game.lootSystem?.spawnIngredientDrop('a', obj.position.x, obj.position.y, null, obj);
        }
        // Grass that burned to stubble no longer conceals a Sinkhole — the
        // same reveal a blade cut gives.
        if (obj.burnt) this.game.sinkholeSystem?.noteGrassCleared(obj);
        // ...nor the Rod Chest: it comes up the way a cut turns it up.
        if (obj.burnt) revealRodChest(this.game, obj);
        this._burning.delete(obj);
        dirty = true;
      }
    }
    for (const obj of objects) {
      // A Leshy's bush that catches fire flushes it out at once, from any
      // ignition source — burnout destroys the bush without the interaction
      // or destroyObject paths that otherwise spawn it. No follow credit.
      if (obj.onFire && !obj.destroyed && obj.leshyBush) {
        this.game.interactionSystem.spawnLeshy(obj, { credit: false });
      }
      // The same for a tree in the Forest: fire brings the Ent at once.
      if (obj.onFire && !obj.destroyed && obj.originalChar === 'Y') {
        this.game.forestSystem.onTreeBurning();
      }
      if (obj.onFire && !obj.destroyed && !this._burning.has(obj)) {
        this._burning.add(obj);
        this._cracklesOwed = CATCH_FIRE_CRACKLES;
        dirty = true;
      }
    }
    if (dirty) this.game.renderer?.markBackgroundDirty?.();
  }

  // Deterministic spread: a fixed-rate fire front, one ring of cells per
  // IGNITE_INTERVAL. Burnt / non-flammable / already-burning tiles are
  // excluded by the map build, so firebreaks work with zero special cases.
  _advanceFront(deltaTime, objects) {
    this.spreadTimer -= deltaTime;
    if (this.spreadTimer > 0) return;
    this.spreadTimer = IGNITE_INTERVAL;

    const burning = objects.filter(obj => obj.onFire && !obj.destroyed);
    if (burning.length === 0) return;

    const flammableMap = this._buildFlammableMap(objects);
    const orthogonal = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const obj of burning) {
      const cx = Math.round(obj.position.x / GRID.CELL_SIZE);
      const cy = Math.round(obj.position.y / GRID.CELL_SIZE);
      for (const [dx, dy] of orthogonal) {
        const n = flammableMap.get(`${cx + dx},${cy + dy}`);
        if (!n || n.destroyed || n.onFire) continue;
        if (Math.random() < SPREAD_CHANCE) this.igniteObject(n);
      }
    }
  }

  // Ember particles from burning objects and burning stuck arrows — pure
  // visuals (the old 5% ember-ignition roll is gone; the deterministic front
  // is the only spread mechanism).
  _emitEmbers(deltaTime, objects) {
    const particles = this.game.particles;
    if (!particles) return;

    for (const obj of objects) {
      if (!obj.onFire || obj.destroyed) continue;
      const emberCount = obj.flammability === 'high' ? 3 : 1;
      if (Math.random() < emberCount * deltaTime && particles.length < PARTICLE_BUDGET) {
        const travelDist = obj.flammability === 'high' ? 48 : 32;
        particles.push(tagInteriorPlane(this.game, this._makeEmber(
          obj.position.x + GRID.CELL_SIZE / 2,
          obj.position.y + GRID.CELL_SIZE / 2,
          travelDist
        )));
      }
    }

    for (const arrow of this.game.combatSystem?.getStuckArrows() ?? []) {
      if (arrow.isBurning && particles.length < PARTICLE_BUDGET && Math.random() < deltaTime) {
        particles.push(tagInteriorPlane(this.game, this._makeEmber(
          arrow.position.x + GRID.CELL_SIZE / 2,
          arrow.position.y + GRID.CELL_SIZE / 2,
          32
        )));
      }
    }
  }

  _makeEmber(x, y, travelDist) {
    const angle = Math.random() * Math.PI * 2;
    const speed = Math.random() * 50 + 30;
    return {
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 20, // Slight upward bias
      life: travelDist / speed,
      maxLife: travelDist / speed,
      char: '.',
      color: '#ff6600',
      size: 3,
      isEmber: true,
      alive: true
    };
  }

  // Direct fire contact — player overlapping a burning object accumulates
  // ember stacks without relying on emitted particles, which may travel away
  // before reaching threshold. (Moved from main.js unchanged.)
  _applyPlayerContact(objects) {
    const player = this.game.player;
    if (!player || player.fireImmune) return;
    if (player.emberStackCooldown > 0) return;

    const px = player.position.x + GRID.CELL_SIZE / 2;
    const py = player.position.y + GRID.CELL_SIZE / 2;
    for (const obj of objects) {
      if (!obj.onFire || obj.destroyed) continue;
      const cx = obj.position.x + GRID.CELL_SIZE / 2;
      const cy = obj.position.y + GRID.CELL_SIZE / 2;
      if (Math.abs(px - cx) < GRID.CELL_SIZE && Math.abs(py - cy) < GRID.CELL_SIZE) {
        player.emberStacks++;
        player.emberStackTimer = EMBER_STACK_WINDOW;
        player.emberStackCooldown = EMBER_STACK_COOLDOWN;
        if (player.emberStacks >= EMBER_THRESHOLD) {
          player.applyStatusEffect('burn', 2.0);
          player.emberStacks = 0;
          player.emberStackTimer = 0;
        }
        break; // one contact credit per frame regardless of how many tiles are burning
      }
    }
  }

  // Ambient sources: burning entities ignite what they touch (consistency
  // with electricity — a burning enemy crossing a grass field leaves fire).
  _scanBurningEntities(deltaTime, objects) {
    this.scanTimer -= deltaTime;
    if (this.scanTimer > 0) return;
    this.scanTimer = SCAN_INTERVAL;

    const game = this.game;
    const flammableMap = this._buildFlammableMap(objects);
    if (flammableMap.size === 0) return;

    const igniteUnderEntity = (entity) => {
      const cx = Math.round(entity.position.x / GRID.CELL_SIZE);
      const cy = Math.round(entity.position.y / GRID.CELL_SIZE);
      const n = flammableMap.get(`${cx},${cy}`);
      if (n && !n.onFire) this.igniteObject(n);
    };

    for (const enemy of game.currentRoom?.enemies ?? []) {
      if (enemy.isDying || enemy.hp <= 0) continue;
      if (!enemy.statusEffects?.burn?.active) continue;
      igniteUnderEntity(enemy);
    }
    const player = game.player;
    if (player?.isBurning()) igniteUnderEntity(player);

    // Burning ground: a lava stamp (fire-imbued slime trail) or a fire trail
    // puddle (Magma Slug) lights the flammable object in its cell — Tinder
    // becomes a campfire, grass catches. A puddle's position is its center,
    // so its cell is the floor of that point; only the active layer's puddles
    // count (`hutPlane` is tagged at spawn by tagInteriorPlane).
    const interior = isInteriorActive(game);
    for (const puddle of game.puddles ?? []) {
      if (puddle.type !== 'lava' && puddle.type !== 'fire') continue;
      if (puddle.expired || !!puddle.hutPlane !== interior) continue;
      const col = Math.floor(puddle.position.x / GRID.CELL_SIZE);
      const row = Math.floor(puddle.position.y / GRID.CELL_SIZE);
      const n = flammableMap.get(`${col},${row}`);
      if (n && !n.onFire) this.igniteObject(n);
    }
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  // Delegates to the canonical game accessor (single source of truth, null-safe).
  // Fire follows whichever layer the player is in.
  _activeObjects() {
    return this.game._activeBackgroundObjects();
  }

  // Cell-keyed map of ignition candidates (flammable, not yet burning).
  // Burnt grass has flammability 'none' after burnGrass, so it self-excludes.
  _buildFlammableMap(objects) {
    const map = new Map();
    for (const obj of objects) {
      if (obj.destroyed || obj.onFire || !obj.isFlammable?.()) continue;
      const key = `${Math.round(obj.position.x / GRID.CELL_SIZE)},${Math.round(obj.position.y / GRID.CELL_SIZE)}`;
      map.set(key, obj);
    }
    return map;
  }
}
