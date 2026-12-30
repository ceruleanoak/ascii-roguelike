import { GRID } from '../../game/GameConfig.js';

// SpikeBallDraw — the Storm Eye's Spike Balls (SpikeBallSystem). Airborne, the
// glyph rises off a shadow that marks where the ball really is; charged, it
// flickers yellow.

const SPIKE_BALL_CHAR = '✸';
const IRON = '#c4c9d4';
const CHARGED = ['#ffff66', '#ffffff'];
const FLICKER_MS = 80;

export function drawSpikeBalls(renderer, game) {
  const balls = game.currentRoom?.spikeBalls;
  if (!balls?.length) return;
  const ctx = renderer.fgCtx;
  const flicker = Math.floor(performance.now() / FLICKER_MS) % CHARGED.length;
  for (const ball of balls) {
    if (ball.z > 0) {
      ctx.save();
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.ellipse(ball.x, ball.y + GRID.CELL_SIZE * 0.4, GRID.CELL_SIZE * 0.35, GRID.CELL_SIZE * 0.15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    renderer.drawEntity(ball.x, ball.y - ball.z, SPIKE_BALL_CHAR, ball.charge > 0 ? CHARGED[flicker] : IRON);
  }
}
