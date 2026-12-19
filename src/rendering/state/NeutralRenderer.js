import { GRID, COLORS } from '../../game/GameConfig.js';
import { drawUndead } from '../ui/UndeadRenderer.js';
import { drawFramePasses } from '../framePasses.js';
import { animatingSetChanged } from '../animatingObjectRepaint.js';
import { BackgroundLayerSignature } from '../backgroundLayerSignature.js';
import { drawSunkenGlints } from '../effects/SparkleEffects.js';
import { drawVisionFogOverlay } from '../ui/torchLight.js';
import { drawSeaSerpentHealthBars } from '../ui/SeaSerpentHealthBars.js';

/**
 * NeutralRenderer - Renders NEUTRAL state (Leshy Grove, Oasis, Three Room, ...)
 * A neutral room runs the EXPLORE world tick (Limited Explore), so its combat
 * and effects draw through the shared Frame Passes and ExploreRenderer's
 * enemy helpers; the room's scenery and prizes stay its own.
 * Scripts can optionally provide onRender hook for custom overlays
 */
export class NeutralRenderer {
  constructor(renderer, renderController) {
    this.renderer = renderer;
    this.renderController = renderController;
    // Background Objects mid-animation (hit shake, crack, flash) — they leave
    // the cached layer while they move; see animatingObjectRepaint.js.
    this._animatingObjects = new Set();
    // Repaints the cached layer when anything it draws changed; see
    // backgroundLayerSignature.js.
    this._backgroundSignature = new BackgroundLayerSignature();
  }

  render(game) {
    if (!game.currentRoom || !game.player) return;

    this.renderBackground(game);
    this.renderForeground(game);
  }

  renderBackground(game) {
    // An object that starts or stops animating (a hit's shake) leaves or rejoins
    // the cached layer, so its still copy isn't left under the moving one.
    if (animatingSetChanged(this._animatingObjects, game.currentRoom.backgroundObjects)) {
      this.renderer.backgroundDirty = true;
    }

    // Anything else the cached layer draws (a glyph, colour, position, a
    // collision cell, the border) changed since the last frame.
    if (this._backgroundSignature.changed(game, game.currentRoom.backgroundObjects)) {
      this.renderer.backgroundDirty = true;
    }

    // Render background (only if dirty)
    if (!this.renderer.backgroundDirty) return;

    this.renderer.clearBackground('#000000');

    // Draw border with exits (neutral rooms always have exits unlocked)
    this.renderer.drawBorder(game.currentRoom.exits, game.currentRoom.borderColor || '#00ff00');

    // Draw static background objects (grass on background layer)
    for (const obj of game.currentRoom.backgroundObjects) {
      if (!obj.destroyed && !obj.currentAnimation && !obj.coveredBy) {
        const x = obj.position.x + GRID.CELL_SIZE / 2 + (obj.renderOffsetX || 0);
        const y = obj.position.y + GRID.CELL_SIZE / 2 + (obj.renderOffsetY || 0);
        this.renderer.bgCtx.fillStyle = obj.color;
        this.renderer.bgCtx.fillText(obj.char, x, y);
      }
    }

    this.renderer.backgroundDirty = false;
  }

  renderForeground(game) {
    this.renderer.clearForeground();

    const centerX = Math.floor(GRID.COLS / 2);
    const centerY = Math.floor(GRID.ROWS / 2);

    // Draw return-exit warp zone on the entry edge (south / west / east)
    const returnExit = game.currentRoom.returnExit || 'south';
    if (game.currentRoom.exits[returnExit]) {
      const warpZoneColor = 'rgba(100, 150, 255, 0.15)';
      if (returnExit === 'south') {
        this.renderer.drawRect(
          (centerX - 1) * GRID.CELL_SIZE,
          (GRID.ROWS - 3) * GRID.CELL_SIZE,
          3 * GRID.CELL_SIZE,
          2 * GRID.CELL_SIZE,
          warpZoneColor,
          true
        );
      } else if (returnExit === 'west') {
        this.renderer.drawRect(
          1 * GRID.CELL_SIZE,
          (centerY - 1) * GRID.CELL_SIZE,
          2 * GRID.CELL_SIZE,
          3 * GRID.CELL_SIZE,
          warpZoneColor,
          true
        );
      } else if (returnExit === 'east') {
        this.renderer.drawRect(
          (GRID.COLS - 3) * GRID.CELL_SIZE,
          (centerY - 1) * GRID.CELL_SIZE,
          2 * GRID.CELL_SIZE,
          3 * GRID.CELL_SIZE,
          warpZoneColor,
          true
        );
      }
    }

    // Draw animating background objects
    for (const obj of game.currentRoom.backgroundObjects) {
      if (obj.currentAnimation && !obj.coveredBy) {
        const renderData = obj.getRenderPosition();
        this.renderer.drawEntity(
          renderData.x + GRID.CELL_SIZE / 2 + obj.animationOffset.x + (obj.renderOffsetX || 0),
          renderData.y + GRID.CELL_SIZE / 2 + obj.animationOffset.y + (obj.renderOffsetY || 0),
          renderData.char,
          renderData.color
        );
      }
    }

    // The Sunken Ship's hold glints (a neutral room has no planes to hide them).
    drawSunkenGlints(this.renderer, game, () => true);

    // Shared ground Frame Passes (puddles, debris, traps); prizes draw
    // plainly just below.
    drawFramePasses(this.renderController, game, 'neutral', 'ground');

    // Draw items (prizes)
    for (const item of game.items) {
      const x = item.position.x + GRID.CELL_SIZE / 2;
      const y = item.position.y + GRID.CELL_SIZE / 2;
      this.renderer.drawEntity(x, y, item.char, item.color);
    }

    // Draw ingredients (Leshy grass prize drops live in the ingredients array)
    for (const ingredient of game.ingredients) {
      const x = ingredient.position.x + GRID.CELL_SIZE / 2;
      const y = ingredient.position.y + GRID.CELL_SIZE / 2;
      this.renderer.drawEntity(x, y, ingredient.char, ingredient.color);
    }

    // The Undead — drawn with the other living figures and under the player,
    // so a crowd never hides the one thing the player is steering.
    drawUndead(this.renderer, game);

    // Enemies a script places in the room, through the EXPLORE helpers.
    const explore = this.renderController.exploreRenderer;
    const threeRoom = this.renderController.threeRoomRenderer;
    // In the Three Room's darkness the Death Fight's enemies are drawn after
    // the dark, below.
    if (!threeRoom.isDark(game)) explore.drawNonSappingEnemies(game, game.currentRoom.enemies);
    // The Sunken Hold's Sea Serpents: one HP bar per serpent, not per segment.
    drawSeaSerpentHealthBars(this.renderer, game.currentRoom);

    // Draw neutral characters (Leshy, Fairy, etc.)
    for (const neutralChar of game.neutralCharacters) {
      neutralChar.render(this.renderer.fgCtx, (gx, gy) => ({
        x: gx * GRID.CELL_SIZE,
        y: gy * GRID.CELL_SIZE
      }));
    }

    // Script-specific rendering before player (background-layer content e.g. draw canvas)
    if (game.neutralRoomSystem.currentScript?.onRenderBefore) {
      game.neutralRoomSystem.currentScript.onRenderBefore(
        this.renderer, game.currentRoom, game.player, game.neutralRoomSystem.state
      );
    }

    // The Three Room's slot frames and Death's darkness — under the combat and
    // player passes, so the player and their swings stay lit in the dark.
    threeRoom.render(game);
    if (threeRoom.isDark(game)) explore.drawNonSappingEnemies(game, game.currentRoom.enemies);
    threeRoom.renderDeath(game);

    // Shared combat + player Frame Passes. The player glyph pulses with the
    // room script here (getPulseAlpha) instead of the i-frame fade.
    drawFramePasses(this.renderController, game, 'neutral', 'combat');
    drawFramePasses(this.renderController, game, 'neutral', 'player');
    explore.drawSappingEnemies(game, game.currentRoom.enemies);

    // Follower flock (persists across rooms after feeding events).
    if (game.followerCrows && game.followerCrows.length > 0) {
      for (const f of game.followerCrows) {
        const fOff = f.getRenderOffsetY();
        this.renderer.drawEntity(
          f.position.x + GRID.CELL_SIZE / 2,
          f.position.y + GRID.CELL_SIZE / 2 + fOff,
          f.char,
          f.color
        );
      }
    }

    // Companion crows: persist across states; perch around the player.
    if (game.companionCrows && game.companionCrows.length > 0) {
      for (const c of game.companionCrows) {
        const offY = c.getRenderOffsetY();
        this.renderer.drawEntity(
          c.position.x + GRID.CELL_SIZE / 2,
          c.position.y + GRID.CELL_SIZE / 2 + offY,
          c.char,
          c.color
        );
      }
    }

    drawFramePasses(this.renderController, game, 'neutral', 'indicators');

    // Vision fog: an underwater room's dark (and the Lantern's glow) and the
    // player's blind status, whichever is tighter — after everything in the
    // room, as in EXPLORE.
    drawVisionFogOverlay(this.renderer, game, false);

    // Script-specific rendering (if script provides onRender hook)
    if (game.neutralRoomSystem.currentScript && game.neutralRoomSystem.currentScript.onRender) {
      game.neutralRoomSystem.currentScript.onRender(
        this.renderer,
        game.currentRoom,
        game.player,
        game.neutralRoomSystem.state
      );
    }

    // Draw cuts-remaining counter while minigame is active
    const nrState = game.neutralRoomSystem.state;
    if (nrState && nrState.cutsRemaining !== undefined && !nrState.celebrationActive) {
      const ctx = this.renderer.fgCtx;
      ctx.save();
      ctx.font = `${GRID.CELL_SIZE}px 'Unifont', monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#00cc44';
      ctx.globalAlpha = 0.85;
      const label = nrState.cutsRemaining > 0
        ? `[ choose ${nrState.cutsRemaining} ]`
        : `[ done ]`;
      ctx.fillText(label, GRID.WIDTH / 2, GRID.CELL_SIZE * 1.5);
      ctx.restore();
    }

    // Pickup box (what just came to hand) — see PickupBox.
    this.renderController.pickupBox.render(game);

    // Wind-themed rooms (e.g. Oasis) — drifting sand motes, same visual as
    // the yellow zone's Sandstorm. No-ops when the current room isn't bound.
    game.sandstormSystem?.render(this.renderer.fgCtx);

    // Draw inventory overlay while Tab is held (same gate as Explore/Rest)
    if (game.keys.tab) {
      this.renderController.inventoryOverlay.render(game);
    }
  }
}
