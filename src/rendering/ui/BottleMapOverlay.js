import { GRID } from '../../game/GameConfig.js';

/**
 * BottleMapOverlay — the map out of a Message in a Bottle (oceanBottle.js),
 * drawn over the frozen frame through the PauseSystem modal render hook.
 *
 * COMPLIANCE RULE (non-instructive UI): no words, no key hints. The map is
 * the coast in flat colour, the Pearl (●) over its pedestal (∏), a dotted
 * way east through the wall, and a ship on the open sea past it.
 *
 * Unifont for the glyphs; the coast itself is filled squares.
 */

const MAP_CELL = 8;           // px per room cell on the map
const OPEN_SEA_COLS = 7;      // the sea drawn past the east wall
const SHIP_COL = GRID.COLS + 3;
const EXIT_ROW = Math.floor(GRID.ROWS / 2);
const EAST_EXIT_ROWS = [12, 18]; // the wall opens here once the Pearl is offered

const KIND_COLORS = {
  wall: '#3a3328',
  land: '#4a5a34',
  sand: '#b8a070',
  shallow: '#5b8fb0',
  deep: '#2f5d82',
  rock: '#6b6458',
};
const PAPER = '#d8c8a0';
const INK = '#3a2a1a';

export class BottleMapOverlay {
  render(renderer, game, state) {
    const map = state.map;
    if (!map) return;
    const ctx = renderer.uiCtx;
    const cs = GRID.CELL_SIZE;

    const mapW = (GRID.COLS + OPEN_SEA_COLS) * MAP_CELL;
    const mapH = GRID.ROWS * MAP_CELL;
    const pad = cs;
    const boxW = mapW + pad * 2;
    const boxH = mapH + pad * 2;
    const boxX = Math.floor((GRID.WIDTH - boxW) / 2);
    const boxY = Math.floor((GRID.HEIGHT - boxH) / 2);
    const mapX = boxX + pad;
    const mapY = boxY + pad;

    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(0, 0, GRID.WIDTH, GRID.HEIGHT);

    // The paper it was rolled in.
    ctx.fillStyle = PAPER;
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.strokeRect(boxX + 0.5, boxY + 0.5, boxW - 1, boxH - 1);

    // Unroll it over the input-lockout window.
    const now = performance.now();
    const span = Math.max(1, state.inputReadyAt - state.openedAt);
    ctx.globalAlpha = Math.min(1, Math.max(0, (now - state.openedAt) / span));

    // The coast, then the open sea past the east wall, then the gap the wall
    // opens at the middle — the way the dots go.
    for (let row = 0; row < GRID.ROWS; row++) {
      for (let col = 0; col < GRID.COLS; col++) {
        ctx.fillStyle = KIND_COLORS[map.cells[row][col]];
        ctx.fillRect(mapX + col * MAP_CELL, mapY + row * MAP_CELL, MAP_CELL, MAP_CELL);
      }
    }
    ctx.fillStyle = KIND_COLORS.deep;
    ctx.fillRect(mapX + GRID.COLS * MAP_CELL, mapY, OPEN_SEA_COLS * MAP_CELL, mapH);
    ctx.fillRect(mapX + (GRID.COLS - 1) * MAP_CELL, mapY + EAST_EXIT_ROWS[0] * MAP_CELL,
      MAP_CELL, (EAST_EXIT_ROWS[1] - EAST_EXIT_ROWS[0] + 1) * MAP_CELL);

    const at = (col, row) => ({
      x: mapX + col * MAP_CELL + MAP_CELL / 2,
      y: mapY + row * MAP_CELL + MAP_CELL / 2,
    });
    const ped = at(map.pedestal.col, map.pedestal.row);
    const exit = at(GRID.COLS - 1, EXIT_ROW);
    const ship = at(SHIP_COL, EXIT_ROW);

    // The dotted way: pedestal → the gap in the east wall → the ship.
    ctx.fillStyle = INK;
    dots(ctx, ped, exit);
    dots(ctx, exit, { x: ship.x - MAP_CELL * 2, y: ship.y });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${cs}px 'Unifont', monospace`;
    ctx.fillStyle = INK;
    ctx.fillText('∏', ped.x, ped.y);
    ctx.fillStyle = '#f4f4f8';
    ctx.fillText('●', ped.x, ped.y - cs * 0.9);

    // The ship: a mast and sail over a hull.
    ctx.fillStyle = INK;
    ctx.fillText('|\\', ship.x + cs * 0.25, ship.y - cs * 0.55);
    ctx.fillText('\\_/', ship.x, ship.y + cs * 0.35);

    ctx.restore();
  }
}

// A dotted line, one dot every two map cells.
function dots(ctx, a, b) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const steps = Math.floor(len / (MAP_CELL * 2));
  for (let i = 1; i <= steps; i++) {
    const t = i / (steps + 1);
    ctx.fillRect(Math.round(a.x + (b.x - a.x) * t) - 1, Math.round(a.y + (b.y - a.y) * t) - 1, 2, 2);
  }
}
