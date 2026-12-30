import { GRID } from '../../game/GameConfig.js';
import { ErrandCharacter } from '../../entities/ErrandCharacter.js';
import { getItemData } from '../../data/items.js';
import { activeInteriorFloor } from '../../systems/PlaneSystem.js';

/**
 * ErrandConfirmOverlay — trade confirm popup for the Errand traveler.
 *
 * A simplified version of RidgeSystem's bridge donation panel: floats over
 * the traveler's head instead of screen-centered, and gates a single
 * yes/no trade instead of a multi-material checklist.
 *
 * COMPLIANCE RULE (non-instructive UI): no key hints, no question text.
 * Content is limited to the offered glyph (the requested item, or the
 * Artifact for the coin side trade) and the two bare option
 * labels GIVE / CANCEL — SPACE always confirms, SHIFT always cancels
 * (ErrandSystem.confirmGive / closeMenu), so there's no cursor to move.
 */
const EDGE = 4; // least gap kept between the panel and the screen's edge, px

export class ErrandConfirmOverlay {
  constructor(renderer) {
    this.renderer = renderer;
  }

  /**
   * One pass for the surface and a hut alike. Drawn on the UI layer at the
   * point where the camera zoom shows the traveler, so the panel keeps its
   * size and is held inside the screen however tight the frame is.
   */
  render(game) {
    if (!game.errandSystem?.isMenuOpen()) return;

    const floor = activeInteriorFloor(game);
    const npcs = floor ? floor.npcs : game.neutralCharacters;
    const errandChar = npcs?.find(nc => nc instanceof ErrandCharacter);
    if (!errandChar) return;

    const camera = game.cameraZoomSystem;
    const at = camera.toScreen(camera.entityCanvasCenter(errandChar));
    drawPanel(this.renderer.uiCtx, game, at, camera.getScale());
  }
}

// `at` is the traveler's center on screen, drawn at `scale`.
function drawPanel(ctx, game, at, scale) {

  const cs = GRID.CELL_SIZE;
  const PAN_W = cs * 5;
  const PAN_H = cs * 4.5;
  const clamp = (value, max) => Math.round(Math.min(Math.max(value, EDGE), max - EDGE));
  const reach = (cs / 2) * scale + cs * 1.2; // from the traveler's center to the panel
  const panX = clamp(at.x - PAN_W / 2, GRID.WIDTH - PAN_W);
  // Over the traveler's head; under their feet when there's no room above.
  const above = at.y - reach - PAN_H;
  const panY = clamp(above >= EDGE ? above : at.y + reach, GRID.HEIGHT - PAN_H);

  ctx.save();

  ctx.fillStyle = 'rgba(8, 8, 12, 0.92)';
  ctx.fillRect(panX, panY, PAN_W, PAN_H);
  ctx.strokeStyle = '#44ffee';
  ctx.lineWidth = 1;
  ctx.strokeRect(panX + 0.5, panY + 0.5, PAN_W - 1, PAN_H - 1);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Offered glyph — pure visual feedback, same role as
  // SlotReplacementOverlay's incoming-item glyph.
  const offer = game.errandSystem.getMenuOffer();
  const itemData = getItemData(offer);
  ctx.font = `${cs * 1.4}px 'Unifont', monospace`;
  ctx.fillStyle = itemData?.color || '#ffffff';
  ctx.fillText(offer, panX + PAN_W / 2, panY + cs * 1.3);

  // GIVE (bright — the default SPACE action) / CANCEL (dim — SHIFT)
  ctx.font = `${cs * 0.8}px 'Unifont', monospace`;
  ctx.fillStyle = '#ffff44';
  ctx.fillText('GIVE', panX + PAN_W / 2, panY + cs * 2.7);
  ctx.fillStyle = '#666666';
  ctx.fillText('CANCEL', panX + PAN_W / 2, panY + cs * 3.6);

  ctx.restore();
}
