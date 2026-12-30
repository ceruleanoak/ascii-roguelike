import { GRID } from '../../game/GameConfig.js';
import { drawUndead } from './UndeadRenderer.js';
import { drawSeaSerpentHealthBars } from './SeaSerpentHealthBars.js';

/**
 * NeutralRoomDraw — what a scripted room (neutralRooms.js) draws that a
 * generated one doesn't. ExploreRenderer draws the room itself, like any
 * other; these are the pieces that belong to the script, each called at its
 * own depth in that frame and each a no-op in a generated room.
 */

/** A scripted room is on the frame: it brings its own ground, walls and way out. */
export function isScriptedRoom(game) {
  return !!game.currentRoom?.scriptName;
}

/**
 * The way out: a pale tint inside the edge the player walked in by. It leads
 * back to the room they came from, so it wears no REST word and no letter.
 */
export function drawReturnExit(renderer, game) {
  if (!isScriptedRoom(game)) return;
  const edge = game.currentRoom.returnExit;
  if (!game.currentRoom.exits[edge]) return;

  const cs = GRID.CELL_SIZE;
  const centerX = Math.floor(GRID.COLS / 2);
  const centerY = Math.floor(GRID.ROWS / 2);
  const tint = {
    south: [centerX - 1, GRID.ROWS - 3, 3, 2],
    west: [1, centerY - 1, 2, 3],
    east: [GRID.COLS - 3, centerY - 1, 2, 3],
  }[edge];
  if (!tint) return;
  const [col, row, cols, rows] = tint;
  renderer.drawRect(col * cs, row * cs, cols * cs, rows * cs, 'rgba(100, 150, 255, 0.15)', true);
}

/** Death's darkness is down: the room's enemies draw over it, not under it. */
export function enemiesWaitForDark(rc, game) {
  return rc.threeRoomRenderer.isDark(game);
}

/**
 * Under the combat and player Frame Passes, so nothing here hides the player:
 * the Undead, the Sunken Hold's serpent bars, the script's own drawing, and
 * the Three Room's frames and darkness.
 */
export function drawNeutralRoomUnderPlayer(rc, game) {
  if (!isScriptedRoom(game)) return;
  const { renderer, threeRoomRenderer: threeRoom } = rc;
  const { currentScript, state } = game.neutralRoomSystem;

  drawUndead(renderer, game);
  drawSeaSerpentHealthBars(renderer, game.currentRoom);
  currentScript?.onRenderBefore?.(renderer, game.currentRoom, game.player, state);

  threeRoom.render(game);
  if (enemiesWaitForDark(rc, game)) rc.exploreRenderer.drawNonSappingEnemies(game, game.currentRoom.enemies);
  threeRoom.renderDeath(game);
}

/** Over the whole room, fog included: the script's overlay and the grove's count. */
export function drawNeutralRoomOverlay(rc, game) {
  if (!isScriptedRoom(game)) return;
  const { renderer } = rc;
  const { currentScript, state } = game.neutralRoomSystem;
  currentScript?.onRender?.(renderer, game.currentRoom, game.player, state);

  // Cuts left while the grove's minigame is on. UI layer: it is pinned to the
  // screen's top, which the camera zoom would push out of view.
  if (state?.cutsRemaining === undefined || state.celebrationActive) return;
  const ctx = renderer.uiCtx;
  ctx.save();
  ctx.font = `${GRID.CELL_SIZE}px 'Unifont', monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#00cc44';
  ctx.globalAlpha = 0.85;
  const label = state.cutsRemaining > 0 ? `[ choose ${state.cutsRemaining} ]` : '[ done ]';
  ctx.fillText(label, GRID.WIDTH / 2, GRID.CELL_SIZE * 1.5);
  ctx.restore();
}
