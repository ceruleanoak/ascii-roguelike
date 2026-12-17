import { GRID } from '../game/GameConfig.js';

/**
 * Drowned Warren layout: the pure geometry of the flooded cave network under a
 * green Lake. No game state and no entities. DrownedWarrenSystem stamps the
 * result onto a floor.
 *
 * Shape: an uneven starfish. A flooded hub (the surfacing point is its middle)
 * puts out 4-6 Arms at uneven angles and lengths. Each Arm is a ragged
 * one-to-two-cell tunnel of deep water. `dryCount` of them end in a Dry
 * Pocket, a small chamber of dry ground. The rest end flooded.
 *
 * Cells: 0 = rock, WATER, DRY. Coordinates are grid cells inside the room
 * border (1..COLS-2 / 1..ROWS-2).
 */

export const ROCK = 0;
export const WATER = 1;
export const DRY = 2;

const COLS = GRID.COLS;
const ROWS = GRID.ROWS;

const HUB_RADIUS = 2.6;
const ARM_COUNT = { min: 4, max: 6 };
const ARM_LENGTH = { min: 6, max: 12 };
// How far an Arm's heading may wander per step, and how hard it is pulled
// back to its own angle (so Arms bend but never curl into a neighbour).
const ARM_WANDER = 0.35;
const ARM_RECENTER = 0.3;
// Chance an Arm cell widens to two cells, and that a rock cell beside an Arm
// is bitten out (the ragged wall).
const WIDEN_CHANCE = 0.5;
const RAGGED_CHANCE = 0.15;
// An Arm keeps this many cells off the room border, so a Dry Pocket fits.
const EDGE_MARGIN = 3;
const POCKET_RADIUS = { min: 1.6, max: 2.2 };
const FLOODED_END_RADIUS = 1.3;
const LAYOUT_ATTEMPTS = 20;

const rand = (lo, hi) => lo + Math.random() * (hi - lo);
const randInt = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
const inBounds = (col, row) => col >= 1 && row >= 1 && col <= COLS - 2 && row <= ROWS - 2;
const inMargin = (col, row) => col >= EDGE_MARGIN && row >= EDGE_MARGIN
  && col <= COLS - 1 - EDGE_MARGIN && row <= ROWS - 1 - EDGE_MARGIN;

function disc(mask, col, row, radius, value) {
  const cells = [];
  const r = Math.ceil(radius);
  for (let dr = -r; dr <= r; dr++) {
    for (let dc = -r; dc <= r; dc++) {
      const c = col + dc, rr = row + dr;
      if (!inBounds(c, rr) || Math.hypot(dc, dr) > radius) continue;
      mask[rr][c] = value;
      cells.push({ col: c, row: rr });
    }
  }
  return cells;
}

/**
 * Carve one Arm out from the hub along `angle`. Returns its centre-line cells,
 * hub side first, or null when it can't reach ARM_LENGTH.min.
 */
function carveArm(mask, hub, angle, length) {
  let heading = angle;
  // Walk out from the hub's middle, so the Arm's first cell always touches it.
  let x = hub.col, y = hub.row;
  let last = { col: hub.col, row: hub.row };
  const cells = [];
  for (let i = 0; i < length + HUB_RADIUS; i++) {
    heading += rand(-ARM_WANDER, ARM_WANDER) + (angle - heading) * ARM_RECENTER;
    const nx = x + Math.cos(heading), ny = y + Math.sin(heading);
    const col = Math.round(nx), row = Math.round(ny);
    if (!inMargin(col, row)) break;
    x = nx; y = ny;
    if (last.col === col && last.row === row) continue;
    // A diagonal step gets a shoulder cell, so the tunnel is never pinched
    // to a corner touch.
    if (last.col !== col && last.row !== row) mask[last.row][col] = WATER;
    mask[row][col] = WATER;
    last = { col, row };
    // Cells inside the hub are already water; only those past it are the Arm.
    if (Math.hypot(col - hub.col, row - hub.row) <= HUB_RADIUS) continue;
    cells.push({ col, row });
    if (Math.random() < WIDEN_CHANCE) {
      // Widen sideways to the heading.
      const side = Math.random() < 0.5 ? 1 : -1;
      const sc = Math.round(col - Math.sin(heading) * side);
      const sr = Math.round(row + Math.cos(heading) * side);
      if (inBounds(sc, sr)) mask[sr][sc] = WATER;
    }
  }
  return cells.length >= ARM_LENGTH.min ? cells : null;
}

function roughen(mask) {
  const bites = [];
  for (let row = 2; row < ROWS - 2; row++) {
    for (let col = 2; col < COLS - 2; col++) {
      if (mask[row][col] !== ROCK) continue;
      const wet = mask[row - 1][col] === WATER || mask[row + 1][col] === WATER
        || mask[row][col - 1] === WATER || mask[row][col + 1] === WATER;
      if (wet && Math.random() < RAGGED_CHANCE) bites.push({ col, row });
    }
  }
  for (const { col, row } of bites) mask[row][col] = WATER;
}

/**
 * Open a shoulder wherever two open cells meet only at a corner, so every
 * open cell is a swim or a step from its neighbours, never a squeeze.
 */
function unpinch(mask) {
  let changed = true;
  while (changed) {
    changed = false;
    for (let row = 1; row < ROWS - 2; row++) {
      for (let col = 1; col < COLS - 2; col++) {
        const a = mask[row][col], b = mask[row][col + 1];
        const c = mask[row + 1][col], d = mask[row + 1][col + 1];
        if (a && d && !b && !c) { mask[row][col + 1] = WATER; changed = true; }
        else if (b && c && !a && !d) { mask[row][col] = WATER; changed = true; }
      }
    }
  }
}

function tryLayout(dryCount) {
  const mask = Array.from({ length: ROWS }, () => new Array(COLS).fill(ROCK));
  const hub = { col: Math.floor(COLS / 2) + randInt(-1, 1), row: Math.floor(ROWS / 2) + randInt(-1, 1) };
  disc(mask, hub.col, hub.row, HUB_RADIUS, WATER);

  // Uneven angles: an even spread, each pushed up to a third of a gap aside.
  const count = randInt(ARM_COUNT.min, ARM_COUNT.max);
  const gap = (Math.PI * 2) / count;
  const base = Math.random() * Math.PI * 2;
  const arms = [];
  for (let i = 0; i < count; i++) {
    const angle = base + gap * i + rand(-gap / 3, gap / 3);
    const cells = carveArm(mask, hub, angle, randInt(ARM_LENGTH.min, ARM_LENGTH.max));
    if (cells) arms.push({ angle, cells, end: cells[cells.length - 1], dry: false });
  }
  if (arms.length < Math.max(ARM_COUNT.min, dryCount)) return null;

  roughen(mask);

  // The longest Arms end dry: a pocket is the far end of something.
  const byLength = [...arms].sort((a, b) => b.cells.length - a.cells.length);
  const pockets = [];
  for (const arm of byLength.slice(0, dryCount)) {
    arm.dry = true;
    const { col, row } = arm.end;
    pockets.push({ col, row, cells: disc(mask, col, row, rand(POCKET_RADIUS.min, POCKET_RADIUS.max), DRY) });
  }
  const floodedEnds = [];
  for (const arm of arms) {
    if (arm.dry) continue;
    disc(mask, arm.end.col, arm.end.row, FLOODED_END_RADIUS, WATER);
    floodedEnds.push({ col: arm.end.col, row: arm.end.row });
  }
  // A pocket's disc may have swallowed part of a neighbour's water; re-wet
  // every Arm's centre line except the dry ends' own discs, so every Arm
  // stays a swim from the hub.
  for (const arm of arms) {
    for (const { col, row } of arm.cells) {
      if (pockets.some(p => p.cells.some(c => c.col === col && c.row === row))) continue;
      mask[row][col] = WATER;
    }
  }
  unpinch(mask);
  return { mask, hub, surfacing: { ...hub }, arms, pockets, floodedEnds };
}

/**
 * Build a Warren with `dryCount` Dry Pockets. Retries until the starfish has
 * enough Arms; the last resort is any layout at all.
 */
export function generateWarrenLayout(dryCount) {
  for (let i = 0; i < LAYOUT_ATTEMPTS; i++) {
    const layout = tryLayout(dryCount);
    if (layout) return layout;
  }
  let layout = null;
  while (!layout) layout = tryLayout(Math.min(dryCount, ARM_COUNT.min));
  return layout;
}
