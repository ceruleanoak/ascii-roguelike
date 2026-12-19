import { GRID } from '../game/GameConfig.js';

/**
 * StairTransition — the Dungeon's animated floor change (DungeonSystem's
 * collaborator; GLOSSARY.md "Stair Transition").
 *
 * SPACE on an armed staircase (its glyph shows white) plays five beats with
 * the world paused throughout (a PauseSystem modal, so nothing updates and
 * keys are swallowed):
 *
 *   zoomOut — a zoomed-in camera eases fully open first (holdZoom(1), ticked
 *             here since the pause stops the camera's own update); skipped
 *             when the frame is already open. The hold lasts until close.
 *   fadeOut — the player glyph fades away on the stairs.
 *   flyOut  — the floor's contents fly off inside the dungeon's border (the
 *             panel and border stay put): upward when delving down, downward
 *             when climbing back to an earlier Basement.
 *   (swap)  — the floor change itself (DungeonSystem._descend/_ascend).
 *   flyIn   — the new floor flies in from the opposite edge, same direction.
 *   fadeIn  — the player fades in beside the incoming stairs.
 *
 * On close the incoming stairs are locked out for a moment (the shared
 * _hutEntryCooldown), so they neither trigger nor show white straight away.
 *
 * CheatMenu warps (DungeonSystem.debugWarpTo) never come through here.
 */

// zoomOut has no fixed length: it ends when the camera has settled open.
const BEATS = [
  { name: 'zoomOut', seconds: Infinity },
  { name: 'fadeOut', seconds: 0.4 },
  { name: 'flyOut',  seconds: 0.28 },
  { name: 'flyIn',   seconds: 0.28 },
  { name: 'fadeIn',  seconds: 0.2 },
];

// How long the incoming stairs stay inert after the player has faded in.
const ARRIVAL_LOCKOUT_SECONDS = 0.6;

// The panel moves in whole-pixel steps of this size — a stepped slide reads
// as the same pixel grid as the glyphs instead of a smooth blur.
const SHIFT_STEP = 4;

export class StairTransition {
  constructor(game) {
    this.game = game;
    this.active = null; // { dir: 'down'|'up', swap, beat, t, swapped }
  }

  isActive() {
    return this.active !== null;
  }

  /**
   * Begin a transition. `dir` is 'down' (delving) or 'up' (climbing to an
   * earlier Basement); `swap` performs the floor change mid-animation.
   * Falls back to an instant swap when another modal already holds the pause.
   */
  begin(dir, swap) {
    if (this.active) return;
    if (!this.game.pauseSystem.openModal(this)) { swap(); return; }
    this.active = { dir, swap, beat: 0, t: 0, swapped: false };
    this.game.cameraZoomSystem?.holdZoom(1);
  }

  // ─── PauseSystem modal contract ────────────────────────────────────────────

  handleKey() {} // the world is paused; nothing acts until the player is back

  render() {} // drawn by HutInteriorOverlay (sceneShift / playerAlpha)

  update(dt) {
    const a = this.active;
    if (!a) return;
    if (BEATS[a.beat].name === 'zoomOut') {
      const camera = this.game.cameraZoomSystem;
      // A tolerance, not ===: the eased scale can land a float's width off 1.
      if (camera && camera.getScale() > 1.001) { camera.update(dt); return; }
      a.beat++;
      a.t = 0;
    }
    a.t += dt;
    while (a.t >= BEATS[a.beat].seconds) {
      a.t -= BEATS[a.beat].seconds;
      if (BEATS[a.beat].name === 'flyOut' && !a.swapped) {
        a.swapped = true;
        a.swap();
      }
      a.beat++;
      if (a.beat >= BEATS.length) { this._finish(); return; }
    }
  }

  _finish() {
    this.active = null;
    this.game.pauseSystem.closeModal();
    this.game.cameraZoomSystem?.releaseZoom();
    if (this.game.player) this.game.player._hutEntryCooldown = ARRIVAL_LOCKOUT_SECONDS;
  }

  // ─── Render reads ─────────────────────────────────────────────────────────

  /** 0..1 progress through the current beat. */
  _progress() {
    const a = this.active;
    return Math.min(1, a.t / BEATS[a.beat].seconds);
  }

  _beatName() {
    return BEATS[this.active.beat].name;
  }

  /**
   * Vertical offset (px) for the floor panel. Delving down the scene leaves
   * upward and the next floor rises in from below; climbing up it is the
   * mirror image.
   */
  sceneShift() {
    if (!this.active) return 0;
    // Far enough to carry the contents clear of the panel they slide inside.
    const travel = (this.game.activeFloor?.gridRows ?? GRID.ROWS) * GRID.CELL_SIZE;
    const sign = this.active.dir === 'down' ? -1 : 1;
    const p = this._progress();
    let shift = 0;
    switch (this._beatName()) {
      case 'flyOut': shift = sign * travel * p * p; break;                  // accelerate away
      case 'flyIn':  shift = -sign * travel * (1 - p) * (1 - p); break;     // decelerate home
      default: shift = 0;
    }
    return Math.round(shift / SHIFT_STEP) * SHIFT_STEP;
  }

  /** Player glyph alpha: fades out, stays gone while the floors fly, fades in. */
  playerAlpha() {
    if (!this.active) return 1;
    if (this._beatName() === 'zoomOut') return 1;
    const p = this._progress();
    switch (this._beatName()) {
      case 'fadeOut': return 1 - p;
      case 'fadeIn':  return p;
      default: return 0;
    }
  }
}
