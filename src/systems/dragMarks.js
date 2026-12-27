import { GRID } from '../game/GameConfig.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import FOOTPRINT_CONTRACT from '../data/dungeon/footprintContract.json';
import { floorAnchorCells } from '../data/dungeon/footprints.js';

/**
 * Drag Marks (GLOSSARY): dark scratches on the floor beside a rock that has
 * been moved before, so a Push Rock can be told from the Cavern Rocks around
 * it by looking closely. They lie along the axis the rock slides, are walked
 * and pushed over like bare floor, and stay when the rock has moved.
 */

const SIDES = [
  { dc: -1, dr: 0, typeId: 'drag_mark_h' },
  { dc: 1, dr: 0, typeId: 'drag_mark_h' },
  { dc: 0, dr: -1, typeId: 'drag_mark_v' },
  { dc: 0, dr: 1, typeId: 'drag_mark_v' },
];

const cellOf = obj => ({
  col: Math.round(obj.position.x / GRID.CELL_SIZE),
  row: Math.round(obj.position.y / GRID.CELL_SIZE),
});

/**
 * Lay one Drag Mark beside every Push Rock on a finished dungeon floor. A
 * cell the rock can slide into is preferred; a staircase or landing cell only
 * serves when the rock (a gate rock, on a footprint) has no other bare side.
 */
export function placeDragMarks(floor) {
  const { collisionMap, backgroundObjects } = floor;
  const anchors = new Set(floorAnchorCells(FOOTPRINT_CONTRACT, floor.diagonals)
    .map(({ row, col }) => `${row},${col}`));
  const taken = new Set(backgroundObjects.filter(o => !o.destroyed).map(o => {
    const { row, col } = cellOf(o);
    return `${row},${col}`;
  }));
  for (const rock of backgroundObjects.filter(o => o.kind === 'push')) {
    const { col, row } = cellOf(rock);
    const bare = SIDES
      .map(side => ({ ...side, col: col + side.dc, row: row + side.dr }))
      .filter(s => collisionMap[s.row]?.[s.col] === false && !taken.has(`${s.row},${s.col}`));
    const slidable = bare.filter(s => !anchors.has(`${s.row},${s.col}`));
    const sides = slidable.length ? slidable : bare;
    if (!sides.length) continue;
    const side = sides[Math.floor(Math.random() * sides.length)];
    taken.add(`${side.row},${side.col}`);
    // First in the list, so everything else on the floor draws over it.
    backgroundObjects.unshift(BackgroundObject.createVariant(side.typeId,
      side.col * GRID.CELL_SIZE, side.row * GRID.CELL_SIZE));
  }
}
