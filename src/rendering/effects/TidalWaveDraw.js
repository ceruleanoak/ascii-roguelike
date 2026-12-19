import { GRID } from '../../game/GameConfig.js';
import { surgeFront } from '../../systems/oceanTide.js';

// TidalWaveDraw — the red Ocean's Tidal Wave crest (oceanTide.js) while it
// runs across the room: a white breaking edge with paler water just behind
// it, row by row. Rows break around rocks: no crest on a blocker or in the
// lee behind it. The flood it leaves is real deep water and draws itself.

const CREST = '#e8f4ff';
const TRAIL = '#9fd0ff';

export function drawTidalWave(renderer, game) {
  const tide = game.currentRoom?.oceanTide;
  const surge = tide && surgeFront(tide);
  if (!surge) return;
  const C = GRID.CELL_SIZE;
  const col = Math.floor(surge.front / C);
  for (let row = 1; row < GRID.ROWS - 1; row++) {
    const y = row * C + C / 2;
    const k = `${col},${row}`;
    if (surge.blocked.has(k) || surge.lee.has(k)) continue;
    // The crest leans: alternate rows sit a little ahead.
    const lead = (row % 2) * 3;
    renderer.drawEntity(surge.front + C / 2 - lead, y, row % 3 === 0 ? '^' : '~', CREST);
    if (!surge.blocked.has(`${col + 1},${row}`)) renderer.drawEntity(surge.front + C * 1.5 - lead, y, '~', TRAIL);
  }
}
