import { GRID } from '../game/GameConfig.js';
import { blockedCells, shuffle } from './dungeonCrusherLanes.js';

/**
 * Spiked Walls (GLOSSARY): short runs of a Dungeon floor's own wall whose faces
 * bristle with spikes. An enemy knocked into one takes more than it would from
 * the bare wall beside it (PhysicsSystem's SPIKED_SLAM_DAMAGE). Touching one
 * costs nothing: the spikes only pay out on a slam, so they are the player's
 * tool and never a trap for them.
 *
 * A Spiked Wall is still wall. Its cells stay solid in `collisionMap`, no wall
 * is added or removed, and the floor only remembers which cells are spiked
 * (`floor.spikedWalls`, a Set of "row,col", or null). HutInteriorOverlay draws
 * them through spikedWallSprite.js.
 */

const cellKey = (row, col) => `${row},${col}`;

// How far into the open (cells) the floor in front of a run must reach, so
// there is room to stand and shove an enemy at it.
const FRONT_DEPTH = 2;
// Runs keep this far apart (cells, Manhattan, between their nearest cells), so
// they spread over the floor instead of lining one wall.
const RUN_SPACING = 4;

// Each side of a cell a face can look out on: (dr, dc) is the way out, and a
// run follows the wall at right angles to it.
const FACES = [{ dr: 1, dc: 0 }, { dr: -1, dc: 0 }, { dr: 0, dc: 1 }, { dr: 0, dc: -1 }];

/**
 * Choose the floor's Spiked Walls. `spec` is the recipe's spikedWall
 * ({ chance, runs: [min, max], length: [min, max] }); the other options are
 * placeCrusherLane's, plus `gapCells` (solid, but a drop and not a wall).
 * Call it once Crushers are placed: their cells have left `reachable`, so no
 * run faces into the jaws. Returns the Set of cells, or null for none.
 */
export function placeSpikedWalls(spec, opts) {
  const { collisionMap, reachable, gapCells, rows, cols } = opts;
  const blocked = blockedCells(opts);
  const isWall = (r, c) => collisionMap[r]?.[c] === true && !gapCells?.has(cellKey(r, c));
  const faces = (r, c, { dr, dc }) => {
    // The top wall's middle carries the floor's Basement label.
    if (!isWall(r, c) || blocked(r, c) || isLabelCell(r, c, cols)) return false;
    for (let i = 1; i <= FRONT_DEPTH; i++) if (!reachable.has(cellKey(r + dr * i, c + dc * i))) return false;
    return true;
  };

  const [minRuns, maxRuns] = spec.runs;
  const [minLen, maxLen] = spec.length;
  const candidates = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      for (const face of FACES) {
        const run = [];
        while (run.length < maxLen) {
          const cell = { row: r + Math.abs(face.dc) * run.length, col: c + Math.abs(face.dr) * run.length };
          if (!faces(cell.row, cell.col, face)) break;
          run.push(cell);
        }
        if (run.length >= minLen) candidates.push(run);
      }
    }
  }

  const want = minRuns + Math.floor(Math.random() * (maxRuns - minRuns + 1));
  const runs = [];
  for (const run of shuffle(candidates)) {
    if (runs.length >= want) break;
    if (runs.some(other => runDistance(other, run) < RUN_SPACING)) continue;
    runs.push(run);
  }
  return runs.length ? new Set(runs.flat().map(({ row, col }) => cellKey(row, col))) : null;
}

// "B-N" is carved across the middle of the top wall (HutInteriorOverlay).
function isLabelCell(row, col, cols) {
  return row === 0 && Math.abs(col - cols / 2) <= 3;
}

function runDistance(a, b) {
  return Math.min(...a.flatMap(p => b.map(q => Math.abs(p.row - q.row) + Math.abs(p.col - q.col))));
}

/**
 * Is a body blocked at (x, y) up against a Spiked Wall? The position is the
 * one it was refused, so any spiked cell its box would have entered counts,
 * a corner clipped included.
 */
export function touchesSpikedWall(floor, x, y, width, height) {
  if (!floor?.spikedWalls) return false;
  const cs = GRID.CELL_SIZE;
  const lastRow = Math.ceil((y + height) / cs) - 1;
  const lastCol = Math.ceil((x + width) / cs) - 1;
  for (let row = Math.floor(y / cs); row <= lastRow; row++) {
    for (let col = Math.floor(x / cs); col <= lastCol; col++) {
      if (floor.collisionMap[row]?.[col] && floor.spikedWalls.has(cellKey(row, col))) return true;
    }
  }
  return false;
}
