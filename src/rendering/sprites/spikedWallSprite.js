import { GRID } from '../../game/GameConfig.js';

// A Spiked Wall cell (src/systems/dungeonSpikedWalls.js): the Dungeon's own
// wall stone with iron teeth along every side that looks onto open floor. The
// teeth stand inside the cell, tips on its edge, so what is drawn is exactly
// what a body hits. A side against more wall has no teeth and its stone runs
// flush to the edge, so a run reads as one block and joins the plain wall.
//
// `open` says which sides look onto floor: { up, down, left, right }.
// Filled rects only, no strokes (rulebook G5).
const STONE = '#3a2a1c';
const PLATE = '#6e6a72';
const TOOTH = '#c9c4cc';

const PLATE_DEPTH = 2;
// One tooth, tip first: how wide each step is, out from the plate.
const TOOTH_STEPS = [{ width: 2, depth: 2 }, { width: 4, depth: 2 }, { width: 6, depth: 2 }];
const TOOTH_DEPTH = TOOTH_STEPS.reduce((sum, step) => sum + step.depth, 0);
const TOOTH_PITCH = GRID.CELL_SIZE / 2;

export function drawSpikedWall(ctx, left, top, open) {
  const cs = GRID.CELL_SIZE;
  const x0 = left + (open.left ? TOOTH_DEPTH : 0);
  const y0 = top + (open.up ? TOOTH_DEPTH : 0);
  const x1 = left + cs - (open.right ? TOOTH_DEPTH : 0);
  const y1 = top + cs - (open.down ? TOOTH_DEPTH : 0);

  ctx.fillStyle = STONE;
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);

  ctx.fillStyle = PLATE;
  if (open.up) ctx.fillRect(x0, y0, x1 - x0, PLATE_DEPTH);
  if (open.down) ctx.fillRect(x0, y1 - PLATE_DEPTH, x1 - x0, PLATE_DEPTH);
  if (open.left) ctx.fillRect(x0, y0, PLATE_DEPTH, y1 - y0);
  if (open.right) ctx.fillRect(x1 - PLATE_DEPTH, y0, PLATE_DEPTH, y1 - y0);

  ctx.fillStyle = TOOTH;
  for (const middle of toothMiddles(open.left, open.right)) {
    let out = 0;
    for (const { width, depth } of TOOTH_STEPS) {
      if (open.up) ctx.fillRect(left + middle - width / 2, top + out, width, depth);
      if (open.down) ctx.fillRect(left + middle - width / 2, top + cs - out - depth, width, depth);
      out += depth;
    }
  }
  for (const middle of toothMiddles(open.up, open.down)) {
    let out = 0;
    for (const { width, depth } of TOOTH_STEPS) {
      if (open.left) ctx.fillRect(left + out, top + middle - width / 2, depth, width);
      if (open.right) ctx.fillRect(left + cs - out - depth, top + middle - width / 2, depth, width);
      out += depth;
    }
  }
}

// Where the teeth stand along a side. Round an outer corner the stone is cut
// back for the next side's teeth, and a tooth there would hang off its plate,
// so it is left out; a cell cut back at both ends keeps one in the middle.
function toothMiddles(startCut, endCut) {
  if (startCut && endCut) return [GRID.CELL_SIZE / 2];
  const near = TOOTH_PITCH / 2;
  const far = GRID.CELL_SIZE - TOOTH_PITCH / 2;
  if (startCut) return [far];
  return endCut ? [near] : [near, far];
}
