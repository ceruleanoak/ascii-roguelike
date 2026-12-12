import { GRID } from '../../game/GameConfig.js';

// A Crusher (src/systems/dungeonCrusherLanes.js): jaws set in both walls of a
// one-cell tunnel, closing across it. Framed, never eased: each frame of the
// beat is one fixed pose, so the close reads as a hard snap and the open
// tunnel reads clean.
//
//   open    the jaws back in the walls: a thin lip along each wall edge, the
//           tunnel floor open between them. Most of the beat looks like this.
//   ready   the jaws out a third of the way: the tell.
//   crush1  shut, flashing pale: the hit.
//   crush2  shut, in the jaws' own colour, with the seam where they meet.
//
// `axis` is the lane's: 'h' runs left-right, so the jaws come from above and
// below; 'v' runs up-down, so they come from the sides. Filled rects only, no
// strokes (rulebook G5). (cx, cy) is the cell centre, as for every customSprite.
const LIP = 2;
const READY = 5;
const FLASH = '#e0ffe0';
const SEAM = '#203020';

export function drawCrusher(ctx, cx, cy, axis, frame, color) {
  const cs = GRID.CELL_SIZE;
  const left = Math.round(cx - cs / 2);
  const top = Math.round(cy - cs / 2);
  // Draw as if the lane ran left-right (jaws above and below), swapping x/y for 'v'.
  const rect = axis === 'v'
    ? (along, across, len, depth) => ctx.fillRect(left + across, top + along, depth, len)
    : (along, across, len, depth) => ctx.fillRect(left + along, top + across, len, depth);
  ctx.save();
  switch (frame) {
    case 'crush1':
      ctx.fillStyle = FLASH;
      ctx.fillRect(left, top, cs, cs);
      break;
    case 'crush2':
      ctx.fillStyle = color;
      ctx.fillRect(left, top, cs, cs);
      ctx.fillStyle = SEAM;
      rect(0, cs / 2 - 1, cs, 1);
      break;
    case 'ready':
      ctx.fillStyle = color;
      rect(0, 0, cs, READY);
      rect(0, cs - READY, cs, READY);
      break;
    default: // open
      ctx.fillStyle = color;
      rect(0, 0, cs, LIP);
      rect(0, cs - LIP, cs, LIP);
  }
  ctx.restore();
}
