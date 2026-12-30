/**
 * A Mana Spike's aura: a stepped disc of cells tinted Mana's violet. Laid over
 * the background canvas at low alpha, so a glyph inside it is tinted, not
 * hidden. The tint breathes between two steps while the aura is awake and
 * stays on the fainter one for its last second.
 *
 * The cells are counted from the spike, not from the room's grid: a thrown rod
 * lands between cells, and the disc is centered where it stands.
 */
import { GRID } from '../../game/GameConfig.js';
import { MANA_AURA_COLOR, MANA_AURA_RADIUS, wokenManaSpikes } from '../../systems/ManaSpike.js';

const C = GRID.CELL_SIZE;
const BRIGHT = 0.4;
const FAINT = 0.2;

// Offsets from the spike's own cell to every cell the aura covers.
const REACH = Math.floor(MANA_AURA_RADIUS / C);
const AURA_CELLS = [];
for (let dy = -REACH; dy <= REACH; dy++) {
  for (let dx = -REACH; dx <= REACH; dx++) {
    if (Math.hypot(dx, dy) * C <= MANA_AURA_RADIUS) AURA_CELLS.push({ x: dx * C, y: dy * C });
  }
}

export function drawManaAuras(renderer, game) {
  const spikes = wokenManaSpikes(game);
  if (spikes.length === 0) return;

  const { cols, rows, collisionMap } = game.activeGridBounds();
  const ctx = renderer.fgCtx;
  ctx.save();
  ctx.fillStyle = MANA_AURA_COLOR;
  for (const { position, manaAuraTimer } of spikes) {
    const bright = manaAuraTimer > 1 && Math.floor(manaAuraTimer * 2) % 2 === 1;
    ctx.globalAlpha = bright ? BRIGHT : FAINT;
    // One path, filled once: neighbouring cells never double their tint.
    ctx.beginPath();
    for (const cell of AURA_CELLS) {
      const x = Math.round(position.x + cell.x);
      const y = Math.round(position.y + cell.y);
      const col = Math.floor((x + C / 2) / C);
      const row = Math.floor((y + C / 2) / C);
      if (col < 0 || row < 0 || col >= cols || row >= rows || collisionMap?.[row]?.[col]) continue;
      ctx.rect(x, y, C, C);
    }
    ctx.fill();
  }
  ctx.restore();
}
