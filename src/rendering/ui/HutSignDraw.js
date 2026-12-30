import { GRID } from '../../game/GameConfig.js';

const HUT_DOOR_LABELS = { press: 'P', wise_man: 'W', alchemy: 'A', neutral_npc: 'E', fisherman: 'F', weapons_master: 'M', shopkeeper: 'S' };

/**
 * Settlement room: a wooden sign hovering above each hut's door, a smaller
 * capital letter centered on it identifying the hut kind.
 */
export function drawHutSigns(renderer, game) {
  if (!game.currentRoom.huts?.length) return;
  const CS = GRID.CELL_SIZE;
  const ctx = renderer.fgCtx;
  for (const hut of game.currentRoom.huts) {
    const label = HUT_DOOR_LABELS[hut.hutKind];
    if (!label || !hut.doorPosition) continue;
    const cx = hut.doorPosition.col * CS + CS / 2;
    const cy = (hut.doorPosition.row - 1) * CS + CS / 2;
    ctx.save();
    ctx.fillStyle = '#5a3a22';
    ctx.fillRect(cx - CS / 2 + 1, cy - CS / 2 + 1, CS - 2, CS - 2);
    ctx.strokeStyle = '#2e1f12';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - CS / 2 + 1, cy - CS / 2 + 1, CS - 2, CS - 2);
    ctx.font = `${Math.round(CS * 0.65)}px 'VentureArcade', monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#00ff00';
    ctx.fillText(label, cx, cy);
    ctx.restore();
  }
}
