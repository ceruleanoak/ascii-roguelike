import { GRID } from '../game/GameConfig.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';

// A patch of grass laid the way Tall Grass swaths are (generateGrassSwaths in
// roomFeatures.js): pairs of blades at off-grid pixel positions, scattered
// round a centre and thickest in the middle, so it reads as a clump rather than
// a row of posts. The shore grasses (the Lake's Reeds, the Ocean's Dune Grass)
// grow in these. Every blade is a plain Tall Grass '|' with the patch's name
// and colour, cut and burnt like any grass (rulebook S10).

const C = GRID.CELL_SIZE;
const PAIR_OFFSET = 6;   // px between the two blades of a pair, as in a swath

const cellOf = (px) => Math.round(px / C);

/**
 * Grow one patch. `col`/`row` is its centre cell, `radius` its reach in cells,
 * `pairs` how many blade pairs to scatter (density = pairs / area). `accepts`
 * (col, row) is asked for every cell a blade would stand in; a pair is laid
 * only if it accepts both blades' cells.
 */
export function growGrassPatch(room, { col, row, radius, pairs, name, color, accepts }) {
  const cx = col * C, cy = row * C, reach = radius * C;
  for (let i = 0; i < pairs; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.sqrt(Math.random()) * reach;
    const x = cx + Math.cos(angle) * dist;
    const y = cy + Math.sin(angle) * dist;
    const r = cellOf(y);
    if (!accepts(cellOf(x), r) || !accepts(cellOf(x + PAIR_OFFSET), r)) continue;
    for (const dx of [0, PAIR_OFFSET]) {
      const blade = new BackgroundObject('|', x + dx, y);
      blade.name = name;
      blade.color = color;
      blade.animationColor = color;
      room.backgroundObjects.push(blade);
    }
  }
}

/** True when nothing but grass stands in the cell: grass may grow among grass. */
export function onlyGrassAt(room, col, row) {
  return !room.backgroundObjects.some(o => o.char !== '|' && !o.destroyed
    && cellOf(o.position.x) === col && cellOf(o.position.y) === row);
}
