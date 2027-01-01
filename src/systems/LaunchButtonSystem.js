import { GAME_STATES } from '../game/GameConfig.js';

/**
 * LaunchButtonSystem — the title screen's launch button, the one thing in the
 * game a mouse works. The renderers that draw it set `game.launchButtonBounds`;
 * this owns whether the mouse is on it and what a click does.
 */
export class LaunchButtonSystem {
  constructor(game) {
    this.game = game;
  }

  /** Is this page-space point on the button, on a screen that shows it? */
  isOver(clientX, clientY) {
    const game = this.game;
    const state = game.stateMachine.getCurrentState();
    // The button stays clickable while the arcade demo plays behind it.
    if (state !== GAME_STATES.TITLE && state !== GAME_STATES.ARCADE_DEMO) return false;
    const bounds = game.launchButtonBounds;
    if (!bounds) return false;
    const rect = game.renderer.fgCanvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    return x >= bounds.x && x <= bounds.x + bounds.width &&
           y >= bounds.y && y <= bounds.y + bounds.height;
  }

  handleClick(e) {
    const game = this.game;
    if (!this.isOver(e.clientX, e.clientY)) return;
    if (game.screenFade) return; // ignore clicks while the transition fade is running
    if (!game.audioSystem.singleTrackReady) return; // title music still loading

    // If the demo is playing, end it first so we land cleanly on the title.
    if (game.stateMachine.getCurrentState() === GAME_STATES.ARCADE_DEMO) {
      game.stateMachine.transition(GAME_STATES.TITLE);
    }

    // Pre-intro click starts the intro animation; post-intro click skips to REST.
    if (!game.introAnimationStarted) {
      game.introAnimationStarted = true;
      game.audioSystem.play();
      game.renderer.markBackgroundDirty();
    } else {
      game.screenFadeSystem.start(GAME_STATES.REST);
    }
  }
}
