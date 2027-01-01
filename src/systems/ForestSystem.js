import { GRID, ROOM_TYPES } from '../game/GameConfig.js';
import { applyZoneCombatModifiers } from '../data/zones.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import { Crow } from '../entities/Crow.js';
import { Enemy } from '../entities/Enemy.js';
import { Ent } from '../entities/Ent.js';
import { Item } from '../entities/Item.js';
import { performCrossZoneWarp } from './CrossZoneWarp.js';
import { isInteriorActive } from './PlaneSystem.js';
import { protectRegion } from './roomFeatures.js';
import { createBurstParticles } from './WorldEffectsSystem.js';

const C = GRID.CELL_SIZE;
const MID_ROW = GRID.ROWS / 2;

// Trees cut before the Ent comes.
const TREES_BEFORE_ENT = 15;
// How thick the wood is, from its edge at the clearing to the north wall.
const DENSITY_EDGE = 0.16;
const DENSITY_TOP = 0.72;
// The clearing keeps a ragged hem of trees against the east and west walls.
const HEM_DENSITY = 0.35;
const WOLVES = { green: 2, cyan: 3, gray: 3 };
// The Ent rises at least this far from the player.
const ENT_MIN_DISTANCE = 8;

const center = (obj) => ({ x: obj.position.x + C / 2, y: obj.position.y + C / 2 });

/**
 * ForestSystem: the F room (GLOSSARY "Forest"). A clearing with an Axe in a
 * stump, and a wood that thickens toward the north. The wood keeps count: cut
 * enough of it, or set any of it alight, and the Ent comes. One tree glints
 * and holds the Snipe Charm; another hides a portal to a Forest in another
 * zone.
 *
 * All state is on `room.forest`, so it goes with the room:
 *   glintTree   the tree with the charm, null once it has dropped
 *   portalTree  the tree with the portal, null when there is none
 *   felled      trees cut so far
 *   ent         the Ent, once it has come (one a room)
 */
export class ForestSystem {
  constructor(game) {
    this.game = game;
  }

  get forest() {
    return this.game.currentRoom?.forest ?? null;
  }

  // ── Layout ────────────────────────────────────────────────────────────────

  generateForestRoom(gen, room) {
    const taken = new Set();
    const key = (col, row) => `${col},${row}`;
    const isOpen = (col, row) => col > 0 && col < GRID.COLS - 1 && row > 0 && row < GRID.ROWS - 1
      && !gen._isInExitClearance(col, row) && !taken.has(key(col, row));
    const place = (char, col, row) => {
      taken.add(key(col, row));
      const obj = gen.applyZoneProperties(new BackgroundObject(char, col * C, row * C), room.zone);
      room.backgroundObjects.push(obj);
      return obj;
    };

    // The stump first: the Axe is the one thing every Forest promises. Off
    // the lane between the exits, so it is seen and not tripped over.
    const side = Math.random() < 0.5 ? -1 : 1;
    const stumpCol = MID_ROW + side * (4 + Math.floor(Math.random() * 3));
    const stumpRow = MID_ROW + 5 + Math.floor(Math.random() * 3);
    const stump = place('ŋ', stumpCol, stumpRow);
    stump.structural = true;
    room.items.push(new Item('⊦', stumpCol * C, stumpRow * C - C * 0.3));
    const clearing = [];
    for (let dc = -2; dc <= 2; dc++) {
      for (let dr = -2; dr <= 2; dr++) {
        taken.add(key(stumpCol + dc, stumpRow + dr));
        clearing.push({ col: stumpCol + dc, row: stumpRow + dr });
      }
    }
    protectRegion(room, { kind: 'cells', cells: clearing });

    // The portal tree stands among the others, with open ground below it: it
    // is only entered walking north.
    let portalTree = null;
    if (!this.game.cursedRun) {
      let col;
      let row;
      do {
        col = 3 + Math.floor(Math.random() * (GRID.COLS - 6));
        row = 4 + Math.floor(Math.random() * 6);
      } while (!isOpen(col, row) || !isOpen(col, row + 1) || !isOpen(col, row + 2));
      portalTree = place('Y', col, row);
      portalTree.structural = true;
      taken.add(key(col, row + 1));
      taken.add(key(col, row + 2));
    }

    const woodTrees = [];
    for (let row = 1; row < GRID.ROWS - 1; row++) {
      for (let col = 1; col < GRID.COLS - 1; col++) {
        if (!isOpen(col, row)) continue;
        const inWood = row < MID_ROW;
        const fromWall = Math.min(col, GRID.COLS - 1 - col);
        const depth = (MID_ROW - row) / (MID_ROW - 1);
        const density = inWood
          ? DENSITY_EDGE + (DENSITY_TOP - DENSITY_EDGE) * depth
          : (fromWall <= 2 ? HEM_DENSITY / fromWall : 0);
        if (Math.random() < density) {
          const tree = place('Y', col, row);
          if (inWood) woodTrees.push(tree);
        } else if (Math.random() < (inWood ? 0.12 : 0.07)) {
          this._placeGrass(gen, room, col, row);
        }
      }
    }

    const glintTree = woodTrees[Math.floor(Math.random() * woodTrees.length)];
    glintTree.structural = true;

    room.forest = { glintTree, portalTree, felled: 0, ent: null, compassCalled: false };

    this._placeWolves(gen, room, isOpen);
    this._placeFalcon(room, woodTrees);
  }

  _placeGrass(gen, room, col, row) {
    for (const dx of [0, 6]) {
      const blade = new BackgroundObject('|', col * C + dx, row * C);
      blade.surfaceOnly = true;
      if (gen.currentEnvironmentColors) {
        blade.color = gen.currentEnvironmentColors.grass;
        blade.animationColor = gen.currentEnvironmentColors.grass;
      }
      room.backgroundObjects.push(blade);
    }
  }

  /** The pack waits along the edge of the wood. */
  _placeWolves(gen, room, isOpen) {
    const count = WOLVES[room.zone] ?? WOLVES.green;
    for (let i = 0; i < count; i++) {
      let col;
      let row;
      do {
        col = 4 + Math.floor(Math.random() * (GRID.COLS - 8));
        row = 7 + Math.floor(Math.random() * 7);
      } while (!isOpen(col, row) || room.collisionMap[row]?.[col]);
      const wolf = new Enemy('w', col * C, row * C, gen.currentDepth);
      wolf.setCollisionMap(room.collisionMap);
      wolf.setBackgroundObjects(room.backgroundObjects);
      gen.addEnemyToRoom(room, wolf);
    }
  }

  /** One falcon, sitting over the wood. It isn't an enemy. */
  _placeFalcon(room, woodTrees) {
    const perches = woodTrees.filter(t => t.position.y > C * 2);
    const perch = perches[Math.floor(Math.random() * perches.length)] ?? woodTrees[0];
    room.crows.push(new Crow(perch.position.x, perch.position.y - C, { kind: 'falcon' }));
  }

  // ── The Ent ───────────────────────────────────────────────────────────────

  /** A tree was cut down (InteractionSystem). Burning doesn't count as cutting. */
  onTreeFelled(tree) {
    const forest = this.forest;
    if (!forest || isInteriorActive(this.game)) return;
    forest.felled++;
    if (tree === forest.glintTree) {
      forest.glintTree = null;
      const at = center(tree);
      this.game.lootSystem.spawnItemDrop('❧', at.x, at.y);
    }
    if (forest.felled >= TREES_BEFORE_ENT) this._raiseEnt();
  }

  /** A tree here caught fire, whoever lit it (FireSystem). */
  onTreeBurning() {
    if (this.forest && !isInteriorActive(this.game)) this._raiseEnt();
  }

  /** It steps out of the wood, out of reach of the player. */
  _raiseEnt() {
    const { game, forest } = this;
    if (forest.ent) return;
    const room = game.currentRoom;
    const player = game.player.position;

    let at = null;
    let best = -1;
    for (let tries = 0; tries < 12; tries++) {
      const spot = {
        x: (2 + Math.floor(Math.random() * (GRID.COLS - 7))) * C,
        y: (2 + Math.floor(Math.random() * 8)) * C,
      };
      const dist = Math.hypot(spot.x - player.x, spot.y - player.y);
      if (dist > best) { best = dist; at = spot; }
      if (dist >= ENT_MIN_DISTANCE * C) break;
    }

    const ent = new Ent(at.x, at.y, game.getCurrentZoneDepth?.() ?? 1);
    ent.setCollisionMap(room.collisionMap);
    ent.setBackgroundObjects(room.backgroundObjects);
    ent.setSteamClouds(game.steamClouds);
    ent.setTarget(game.player);
    ent.setGame(game);
    ent.setRoom(room);
    applyZoneCombatModifiers(ent, room.zone);
    room.enemiesPlane0?.push(ent);
    if (room.enemies !== room.enemiesPlane0) room.enemies.push(ent);
    game.physicsSystem.addEntity(ent);
    forest.ent = ent;

    const body = ent.bodyCenter();
    createBurstParticles(game, game.particles, body.x, body.y, 18, '#5f8f3a');
    game.audioSystem?.playSFX('boss_slam');
  }

  // ── The portal ────────────────────────────────────────────────────────────

  /** World px of the middle of the portal, for the Compass. Null without one. */
  portalPosition() {
    const tree = this.forest?.portalTree;
    return tree && !tree.destroyed ? center(tree) : null;
  }

  update() {
    const { game, forest } = this;
    if (!forest || isInteriorActive(game)) return;

    // Burned, the charm is gone with its tree.
    if (forest.glintTree?.destroyed) forest.glintTree = null;

    const tree = forest.portalTree;
    if (!tree) return;
    if (game.cursedRun && !tree.destroyed) {
      // The curse takes the way out with it.
      const objects = game._activeBackgroundObjects();
      objects.splice(objects.indexOf(tree), 1);
      forest.portalTree = null;
      return;
    }
    if (tree.destroyed) {
      forest.portalTree = null;
      return;
    }
    if (!forest.compassCalled && game.compassSystem.isWorn()) {
      forest.compassCalled = true;
      game.compassSystem.announceFind();
    }
    if (this._entersFromBelow(tree)) this._warp();
  }

  /** The player is walking north into the trunk, from under it. */
  _entersFromBelow(tree) {
    const { player } = this.game;
    if (player.velocity.vy >= 0) return false;
    const at = center(player);
    const trunk = center(tree);
    return Math.abs(at.x - trunk.x) < C * 0.5
      && at.y > trunk.y && at.y - trunk.y < C * 0.75;
  }

  /** To the Gray's Forest, or from the Gray to Cyan's. */
  _warp() {
    const { game } = this;
    const zone = game.currentRoom.zone === 'gray' ? 'cyan' : 'gray';
    performCrossZoneWarp(game, {
      zone,
      roomType: ROOM_TYPES.FOREST,
      exitLetter: 'F',
      // Out from under the portal on the other side, far enough below it that
      // a held key doesn't go straight back in.
      afterGenerate: (room) => {
        const tree = room.forest?.portalTree;
        return tree ? { x: tree.position.x, y: (MID_ROW + 1) * C } : null;
      },
    });
  }
}
