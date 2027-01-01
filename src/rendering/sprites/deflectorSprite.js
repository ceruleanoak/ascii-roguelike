import { GRID } from '../../game/GameConfig.js';
import { noteShapeGlyph } from '../GlyphLog.js';

/**
 * Draws a deflector as a filled right triangle centered at (cx, cy). The
 * triangle fills the cell exactly so it lines up with the collision shape
 * used by PhysicsSystem / BoulderSystem / CombatSystem.
 */
export function drawDeflectorTriangle(ctx, cx, cy, obj, color) {
  const h = GRID.CELL_SIZE * 0.5;
  let v0, v1, v2;
  switch (obj.data.deflectorElbow) {
    case 'NE': v0 = [cx - h, cy + h]; v1 = [cx - h, cy - h]; v2 = [cx + h, cy + h]; break;
    case 'NW': v0 = [cx + h, cy + h]; v1 = [cx + h, cy - h]; v2 = [cx - h, cy + h]; break;
    case 'SE': v0 = [cx - h, cy - h]; v1 = [cx - h, cy + h]; v2 = [cx + h, cy - h]; break;
    case 'SW': v0 = [cx + h, cy - h]; v1 = [cx + h, cy + h]; v2 = [cx - h, cy - h]; break;
    default:   return;
  }
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(v0[0], v0[1]);
  ctx.lineTo(v1[0], v1[1]);
  ctx.lineTo(v2[0], v2[1]);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  noteShapeGlyph(ctx, obj.char, cx, cy);
}
