/**
 * GameOverRenderer - Renders the game over screen
 *
 * Responsibilities:
 * - Display the room where player died
 * - Show debris and particle effects
 * - Display "GAME OVER" text, drawn as the run's Ending (endingScreens.js)
 * - Show "Press SPACE to continue" after delay
 */

import { GRID, COLORS } from '../../game/GameConfig.js';
import { objectOnPlane, planeOf, isDeathHeldOffSurface, PLANE_SURFACE } from '../../systems/PlaneSystem.js';
import { drawVisionFogOverlay } from '../ui/torchLight.js';
import { endingScreen, drawEndingGround, drawEndingLine } from './endingScreens.js';

export class GameOverRenderer {
  constructor(renderer, renderController) {
    this.renderer = renderer;
    this.renderController = renderController;
  }

  render(game) {
    if (!game.currentRoom) return;

    // Deaths off the surface layer (Interior PiP, or plane 1 underground /
    // tunnel) hold the scene the player died in for the 2-second death delay,
    // then cut to the surface room for the GAME OVER text.
    const isCharacterDeath = game.characterDeathPending;
    const timerExpired = isCharacterDeath ? game.characterDeathTimer <= 0 : game.gameOverDeathTimer <= 0;
    const holdOffSurface = isDeathHeldOffSurface(game);
    const holdInterior = holdOffSurface && (game.interiorManager?.isActive ?? false);
    const holdPlane = holdOffSurface && !holdInterior;

    // The cached background canvas still holds the EXPLORE paint of the
    // layer the player died on (for plane 1: the blacked-out cave). Keep it
    // untouched during the hold, and force a surface repaint the frame the
    // hold ends — without this the plane-1 background was never repainted,
    // so the cave showed full-screen with no fog behind GAME OVER (#274
    // regression: the plane-0 filter below only runs on a dirty repaint).
    if (this._wasHoldingOffSurface && !holdOffSurface) this.renderer.backgroundDirty = true;
    this._wasHoldingOffSurface = holdOffSurface;

    // Render background (keep the room visible)
    if (this.renderer.backgroundDirty && !holdPlane) {
      this.renderer.clearBackground();

      // Only create holes in border when exits are unlocked
      // Exception: south exit opens if player has no items (escape route)
      const borderExits = game.currentRoom.exitsLocked ?
        { north: false, south: game.currentRoom.exits.south && game.playerHasNoItems(), east: false, west: false } :
        game.currentRoom.exits;

      // Draw collision map as filled cells, then the border on top — same order
      // as ExploreRenderer. Drawing the border first and stamping '█' glyphs
      // over it left gray bars striping the zone-colored perimeter whenever the
      // background repainted during GAME_OVER.
      const centerX = Math.floor(GRID.COLS / 2);
      const centerY = Math.floor(GRID.ROWS / 2);
      for (let y = 0; y < GRID.ROWS; y++) {
        for (let x = 0; x < GRID.COLS; x++) {
          if (game.currentRoom.collisionMap[y][x]) {
            if (borderExits.south && y === GRID.ROWS - 1 && x === centerX) continue;
            if (borderExits.north && y === 0             && x === centerX) continue;
            if (borderExits.east  && x === GRID.COLS - 1 && y === centerY) continue;
            if (borderExits.west  && x === 0             && y === centerY) continue;
            this.renderer.drawFilledCell(x, y, '#444444');
          }
        }
      }
      this.renderer.drawBorder(borderExits, game.currentRoom.borderColor, game.zoneSystem.getStagingStripeColor());

      // Draw static background objects (water and grass render on foreground).
      // Always render plane 0 (surface) here, regardless of which plane the
      // player died on: the game-over screen is the top-layer view, and
      // plane-1-only objects (glittering rocks, red vein markers, tunnel
      // walls) must not bleed onto it just because death happened underground
      // (bug #274 — dying on the tunnel/Aquifer plane showed those instead of
      // the surface room).
      for (const obj of game.backgroundObjects) {
        if (!objectOnPlane(obj, PLANE_SURFACE)) continue;
        const isGrass = obj.char === '|' || obj.char === '\\' || obj.char === '/' || obj.char === ',';
        if (!obj.currentAnimation && obj.char !== '~' && !isGrass) {
          const x = obj.position.x + GRID.CELL_SIZE / 2;
          const y = obj.position.y + GRID.CELL_SIZE / 2;
          this.renderer.bgCtx.fillStyle = obj.color;
          this.renderer.bgCtx.fillText(obj.data?.showsAnimationChar ? obj.animationChar : obj.char, x, y);
        }
      }

      this.renderer.backgroundDirty = false;
    }

    // Render foreground
    this.renderer.clearForeground();

    // Interior deaths (hut/dungeon/maze) hold their PIP view up for the full
    // 2-second death delay so the death reads in place — the interior scene
    // stays visible, then the view cuts to the plain GAME OVER screen at the
    // same moment the "GAME OVER" text appears, rather than the two being
    // superimposed instantly.
    if (holdInterior) {
      // Gray mist is surface scenery: drawn first, so the PiP's veil and
      // panel cover it as they do in EXPLORE (ExploreRenderer's renderMist).
      game.grayZoneSystem?.renderMistDeath(this.renderer.fgCtx, game);
      // Delegate to the matching interior overlay (hut/dungeon/maze — see
      // InteriorOverlay/ADR-0001) so the death explosion renders at the
      // correct PIP position instead of the frozen, empty surface room.
      this.renderController.interiorOverlay.render(game);
    } else if (holdPlane) {
      this._renderPlaneDeathHold(game);
    } else if (!isCharacterDeath && drawEndingGround(this.renderer.fgCtx, game)) {
      // The Ending's own ground hides the room; the death still plays on it.
      this._drawDeathEffects(game);
    } else {
      // Draw water tiles (dynamic state changes each frame)
      for (const obj of game.backgroundObjects) {
        if (obj.char === '~' && !obj.currentAnimation) {
          const renderData = obj.getRenderPosition();
          this.renderer.drawEntity(
            renderData.x + GRID.CELL_SIZE / 2,
            renderData.y + GRID.CELL_SIZE / 2,
            renderData.char,
            renderData.color
          );
        }
      }

      // Draw grass on foreground (renders over debris)
      for (const obj of game.backgroundObjects) {
        const isGrass = obj.char === '|' || obj.char === '\\' || obj.char === '/' || obj.char === ',';
        if (isGrass && !obj.currentAnimation && !obj.destroyed) {
          const offsetX = obj.grassRenderOffset ? obj.grassRenderOffset.x : 0;
          this.renderer.drawEntity(
            obj.position.x + GRID.CELL_SIZE / 2 + offsetX,
            obj.position.y + GRID.CELL_SIZE / 2,
            obj.char,
            obj.color
          );
        }
      }

      this._drawDeathEffects(game);
    }

    // Gray zone: the mist swallows the death site — the vision hole lingers
    // over the body (death effects stay visible), then closes; the death text
    // waits until the mist has fully taken the field.
    if (!holdInterior) game.grayZoneSystem?.renderMistDeath(this.renderer.fgCtx, game);
    const mistSwallowing = game.grayZoneSystem?.isSwallowing() ?? false;
    if (mistSwallowing) return;

    // Still inside the off-surface hold window — no GAME OVER text yet, just
    // the interior PIP / underground scene rendered above.
    if (holdOffSurface) return;

    // Draw main death text. A true GAME OVER takes the run's Ending's color.
    const deathText = isCharacterDeath ? `${game.characterDeathName} lost` : 'GAME OVER';
    const deathColor = isCharacterDeath ? '#ffaa00' : endingScreen(game).color;

    this.renderer.fgCtx.save();
    this.renderer.fgCtx.font = `${GRID.CELL_SIZE * 2}px 'VentureArcade', monospace`;
    this.renderer.fgCtx.textAlign = 'center';
    this.renderer.fgCtx.textBaseline = 'middle';
    this.renderer.fgCtx.fillStyle = deathColor;
    this.renderer.fgCtx.fillText(deathText, GRID.WIDTH / 2, GRID.HEIGHT / 2);
    this.renderer.fgCtx.restore();

    // A unique Ending has its own line under GAME OVER; the prompt drops below.
    const lined = !isCharacterDeath && drawEndingLine(this.renderer.fgCtx, game);
    const promptCells = lined ? 4.5 : 3;

    // Draw "Press SPACE to continue" text (only after 2-second delay)
    if (timerExpired) {
      const continueText = 'Press SPACE to continue';
      this.renderer.fgCtx.save();
      this.renderer.fgCtx.font = `${GRID.CELL_SIZE}px 'VentureArcade', monospace`;
      this.renderer.fgCtx.textAlign = 'center';
      this.renderer.fgCtx.textBaseline = 'middle';
      this.renderer.fgCtx.fillStyle = COLORS.TEXT;
      this.renderer.fgCtx.fillText(continueText, GRID.WIDTH / 2, GRID.HEIGHT / 2 + GRID.CELL_SIZE * promptCells);
      this.renderer.fgCtx.restore();
    }
  }

  /**
   * The plane the player died on (U-room cave, T-room tunnel, Aquifer), as
   * EXPLORE drew it: the cached plane-1 background, dithered tunnel walls,
   * the death debris/particles, then the cave fog around the body. Mirrors
   * the plane-1 parts of ExploreRenderer's surface pass.
   */
  _renderPlaneDeathHold(game) {
    const deathPlane = planeOf(game.player);
    const room = game.currentRoom;
    if ((room.tunnel || room.underground) && deathPlane === 1) {
      for (const obj of game.backgroundObjects) {
        if (!obj.data?.tunnelWall || obj.destroyed) continue;
        this.renderer.drawEntityDithered(
          obj.position.x + GRID.CELL_SIZE / 2,
          obj.position.y + GRID.CELL_SIZE / 2,
          obj.char,
          obj.color
        );
      }
    }
    this._drawDeathEffects(game);
    drawVisionFogOverlay(this.renderer, game, false);
  }

  /** Death debris (remains on ground) + explosion/ember particles. */
  _drawDeathEffects(game) {
    // Draw debris (remains on ground)
    for (const piece of game.debris) {
      this.renderer.drawEntity(
        piece.position.x + GRID.CELL_SIZE / 2,
        piece.position.y + GRID.CELL_SIZE / 2,
        piece.char,
        piece.color
      );
    }

    // Draw particles (explosion and embers)
    for (const particle of game.particles) {
      if (particle.getAlpha) {
        const alpha = particle.getAlpha();
        this.renderer.drawTextWithAlpha(
          particle.position.x + GRID.CELL_SIZE / 2,
          particle.position.y + GRID.CELL_SIZE / 2,
          particle.char,
          particle.color,
          alpha
        );
      } else {
        const alpha = Math.max(0, particle.life / particle.maxLife);
        this.renderer.drawTextWithAlpha(
          particle.x,
          particle.y,
          particle.char,
          particle.color,
          alpha
        );
      }
    }
  }
}
