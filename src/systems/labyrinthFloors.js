// The Labyrinth's own Floor Kinds (claudedocs/gray-dungeon.md): a hero's cell
// and the broken Pyramid. Its other rooms are ordinary corridors. Both take the
// DungeonFloorGenerator as `gen` for the scaffold and the graph's staircases.

import { GRID } from '../game/GameConfig.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import { STAIRS_COL, STAIRS_UP_ROW } from '../data/dungeonFloorTemplates.js';
import { landingCellFor } from '../data/dungeon/footprints.js';
import FOOTPRINT_CONTRACT from '../data/dungeon/footprintContract.json';
import { ENGRAVED_STONE, BROKEN_INSCRIPTION } from '../data/legendOfThree.js';
import {
  HERO_CELL_MAP, HERO_CELL_PROPS, BROKEN_PYRAMID_MAP, BROKEN_PYRAMID_PROPS,
} from '../data/dungeon/labyrinthRooms.js';

/** The floor a hero is held on. An empty one is the same room without a Cage. */
export function buildHeroCell(gen, ctx) {
  return buildAuthoredRoom(gen, ctx, HERO_CELL_MAP, HERO_CELL_PROPS);
}

/** A dead end: no Slot to name and no way down, only an inscription. */
export function buildBrokenPyramid(gen, ctx) {
  const floor = buildAuthoredRoom(gen, ctx, BROKEN_PYRAMID_MAP, BROKEN_PYRAMID_PROPS);
  // Where every Pyramid's Engraved Stone stands (DungeonFloorGenerator._generatePyramid).
  const stone = gen._makeSlotCell(STAIRS_COL - 3, STAIRS_UP_ROW - 1, ENGRAVED_STONE.char, ENGRAVED_STONE.color);
  floor.backgroundObjects.push(stone);
  floor.engravedStone = {
    position: stone.position,
    char: ENGRAVED_STONE.char,
    color: ENGRAVED_STONE.color,
    getDialogueLines: () => BROKEN_INSCRIPTION,
  };
  return floor;
}

function buildAuthoredRoom(gen, ctx, map, props) {
  const { cols, rows, collisionMap, backgroundObjects } = gen._buildScaffold({ useTemplate: false });
  map.forEach((line, row) => [...line].forEach((cell, col) => {
    if (cell === '#') {
      collisionMap[row][col] = true;
    } else if (props[cell]) {
      const { name, char, color } = props[cell];
      const prop = new BackgroundObject(char, col * GRID.CELL_SIZE, row * GRID.CELL_SIZE,
        { typeId: 'yard_prop', variantOverrides: { name, color } });
      prop.color = color;
      prop.animationColor = color; // what actually renders (getRenderPosition)
      backgroundObjects.push(prop);
    }
  }));
  return {
    type: 'DUNGEON_FLOOR',
    gridCols: cols, gridRows: rows,
    collisionMap, backgroundObjects,
    enemies: [], items: [], ingredients: [], npcs: [], doors: [], tombGhosts: [], spawnVents: [],
    viewport: gen._makeViewport(cols, rows),
    exitRow: null, exitCol: null,
    stairsUpRow: null, stairsUpCol: null, stairsUpObj: null, stairsUpLocked: false,
    ascendTo: null,
    descents: gen._makeGraphDescents(ctx, backgroundObjects),
  };
}

// The cell a hero's Cage is centred on (its 5x5 stays clear in HERO_CELL_MAP).
export const HERO_CELL_CENTER = { row: 12, col: 12 };

// A Familiar Chest stands at least this far from every staircase and its letter.
const CHEST_STAIR_CLEARANCE = 4;

/**
 * An open cell for a Familiar Chest: walkable from the floor's staircases with
 * nothing broken or solved, and never one it would plug (a chest is solid).
 * Prefers a cell with nothing beside it, out of a Crusher's lanes; null when no
 * cell will do.
 */
export function findChestCell(gen, floor) {
  const keyOf = (row, col) => `${row},${col}`;
  const standing = floor.backgroundObjects.filter(obj => !obj.destroyed).map(obj => ({
    char: obj.char,
    row: Math.round(obj.position.y / GRID.CELL_SIZE),
    col: Math.round(obj.position.x / GRID.CELL_SIZE),
  }));
  const occupied = new Set(standing.map(({ row, col }) => keyOf(row, col)));
  const crushers = standing.filter(({ char }) => char === '▦');

  const start = landingCellFor(floor.descents[0].row, floor.descents[0].col, FOOTPRINT_CONTRACT);
  const map = gen._withSolidObjects(floor.collisionMap, floor.backgroundObjects);
  const open = [...gen._reachableCells(map, floor.gridRows, floor.gridCols, start.row, start.col)]
    .map(key => key.split(',').map(Number))
    .map(([row, col]) => ({ row, col }))
    .filter(({ row, col }) => !occupied.has(keyOf(row, col)) && floor.descents.every(d =>
      Math.max(Math.abs(d.row - row), Math.abs(d.col - col)) >= CHEST_STAIR_CLEARANCE));
  const roomy = open.filter(({ row, col }) =>
    !crushers.some(crusher => crusher.row === row || crusher.col === col)
    && [-1, 0, 1].every(dr => [-1, 0, 1].every(dc => !occupied.has(keyOf(row + dr, col + dc)))));

  for (const pool of [roomy, open]) {
    const cell = gen._shuffled(pool).find(candidate => gen._keepsFloorWhole(candidate, floor, start));
    if (cell) return cell;
  }
  return null;
}
