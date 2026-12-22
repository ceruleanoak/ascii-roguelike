import { GRID } from '../game/GameConfig.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import { Item } from '../entities/Item.js';
import { planeOf } from './PlaneSystem.js';

/**
 * Yellow's U room: lightning brought underground. See GLOSSARY.md
 * "Charged Rock", "Charged Pool".
 *
 * A Charged Rock stands against the Cave Pool, a cave wall cell that holds
 * its charge for good. ElectricitySystem re-seeds the water it touches, so the
 * pool is a Charged Pool: a source of electricity the player can always come
 * back to. Empty Bottles lie in the side pockets, so the charge can be carried
 * off as a Bottle of Electrified Water (ε) and thrown where it is wanted:
 * at the Alcove Seal (alcove_seal_yellow), at the water the Hub's resting
 * enemies stand in, or carried up to a circuit Barricade's dead pole.
 */

const CS = GRID.CELL_SIZE;
const EMPTY_BOTTLE = 'B';
const BOTTLES = { min: 1, max: 2 };
// Chance a resting enemy's neighbouring cell stays dry, so each patch is ragged.
const HUB_WATER_SPREAD = 0.4;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

const key = (col, row) => `${col},${row}`;
const cellOf = obj => key(Math.round(obj.position.x / CS), Math.round(obj.position.y / CS));
const pick = list => list[Math.floor(Math.random() * list.length)];

function chargedRock(col, row) {
  const rock = new BackgroundObject('}', col * CS, row * CS, { typeId: 'charged_rock' });
  // An endless chargeTimer: StormAscentSystem's charge tick never runs it out.
  rock.charged = true;
  rock.chargeTimer = Infinity;
  return rock;
}

/**
 * Turn one cave wall cell beside the Cave Pool into a Charged Rock. A pool
 * out in the Hub may touch no wall; then the rock stands on a free floor cell
 * beside it, off every Gallery's core path so the way through stays open.
 * Expects the cave walls, rocks and finds already placed.
 * @returns {BackgroundObject|null} the rock
 */
export function placeChargedRock(room, { cavePool, caveGrid, galleries }) {
  if (!cavePool) return null;
  const around = new Map();
  for (const { col, row } of cavePool.cells) {
    for (const [dc, dr] of SIDES) {
      const c = col + dc, r = row + dr;
      if (c < 1 || r < 1 || c >= GRID.COLS - 1 || r >= GRID.ROWS - 1) continue;
      if (!cavePool.cellKeys.has(key(c, r))) around.set(key(c, r), { col: c, row: r });
    }
  }
  const caveObjectAt = new Map();
  for (const obj of room.backgroundObjects) {
    if (!obj.destroyed && planeOf(obj) === 1) caveObjectAt.set(cellOf(obj), obj);
  }

  const walls = [...around.values()].filter(c =>
    caveGrid[c.row][c.col] === 1 && caveObjectAt.get(key(c.col, c.row))?.data?.tunnelWall);
  if (walls.length > 0) {
    const cell = pick(walls);
    const wall = caveObjectAt.get(key(cell.col, cell.row));
    const rock = chargedRock(cell.col, cell.row);
    room.backgroundObjects.splice(room.backgroundObjects.indexOf(wall), 1, rock);
    return rock;
  }

  const core = new Set(galleries.flatMap(g => g.core.map(c => key(c.col, c.row))));
  const taken = new Set(room.items.filter(i => i.plane === 1).map(cellOf));
  const floor = [...around.values()].filter(c => {
    const k = key(c.col, c.row);
    return caveGrid[c.row][c.col] === 0 && !core.has(k) && !caveObjectAt.has(k) && !taken.has(k);
  });
  if (floor.length === 0) return null;
  const cell = pick(floor);
  const rock = chargedRock(cell.col, cell.row);
  room.backgroundObjects.push(rock);
  return rock;
}

/**
 * Leave 1-2 Empty Bottles on plane 1, each in a different side pocket, on a
 * free floor cell: no object, no item, not the Cave Pool.
 */
export function placeCaveBottles(room, { pockets, cavePool, caveGrid }) {
  const occupied = new Set(room.backgroundObjects
    .filter(o => !o.destroyed && planeOf(o) === 1).map(cellOf));
  for (const item of room.items) if (item.plane === 1) occupied.add(cellOf(item));
  const free = c => caveGrid[c.row][c.col] === 0 && !occupied.has(key(c.col, c.row)) &&
    !cavePool?.cellKeys.has(key(c.col, c.row));

  const homes = pockets.map(p => p.cells.filter(free)).filter(cells => cells.length > 0)
    .sort(() => Math.random() - 0.5);
  const count = Math.min(homes.length, BOTTLES.min + Math.floor(Math.random() * (BOTTLES.max - BOTTLES.min + 1)));
  for (const cells of homes.slice(0, count)) {
    const cell = pick(cells);
    const bottle = new Item(EMPTY_BOTTLE, cell.col * CS, cell.row * CS);
    bottle.plane = 1;
    room.items.push(bottle);
  }
}

/**
 * Shallow water in the Hub, under the shockable enemies resting there: each one's own
 * cell and the open floor beside it. Current brought to any of it (a thrown
 * Bottle of Electrified Water, a shock weapon's hit) runs through the patch
 * and shocks the pack where they stand. Ordinary water, as the Cave Pool is.
 * Expects the enemies and the cave's objects and items already placed.
 */
export function placeHubWater(room, { hub, caveGrid, cavePool }) {
  const hubKeys = new Set(hub.cells.map(c => key(c.col, c.row)));
  const occupied = new Set(room.backgroundObjects
    .filter(o => !o.destroyed && planeOf(o) === 1).map(cellOf));
  for (const item of room.items) if (item.plane === 1) occupied.add(cellOf(item));
  const wet = new Map();
  for (const enemy of room.enemies) {
    if (enemy.plane !== 1 || enemy.state !== 'rest') continue;
    // An electric-affinity enemy would charge the water itself from the first
    // frame (ElectricitySystem's ambient sources); the patch waits dead for
    // the player's current, so it lies only under enemies current can shock.
    if (enemy.data?.affinities?.includes('electric')) continue;
    const col = Math.round(enemy.position.x / CS), row = Math.round(enemy.position.y / CS);
    if (!hubKeys.has(key(col, row))) continue;
    for (const [dc, dr] of [[0, 0], ...SIDES]) {
      const c = col + dc, r = row + dr, k = key(c, r);
      if (caveGrid[r]?.[c] !== 0 || !hubKeys.has(k) || occupied.has(k) || cavePool?.cellKeys.has(k)) continue;
      if (dc !== 0 || dr !== 0) { if (Math.random() < HUB_WATER_SPREAD) continue; }
      wet.set(k, { col: c, row: r });
    }
  }
  for (const { col, row } of wet.values()) {
    const water = new BackgroundObject('~', col * CS, row * CS, { typeId: 'water' });
    water.data = { ...water.data, renderOnlyOnPlane: 1 };
    room.backgroundObjects.push(water);
  }
  return wet.size;
}
