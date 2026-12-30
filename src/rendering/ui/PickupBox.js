import { GRID, COLORS } from '../../game/GameConfig.js';

/**
 * PickupBox — the small bordered box, bottom-center, that says what just came
 * to hand (game.pickupMessage, set by MenuSystem.showPickupMessage /
 * announceItem). A new alert replaces the one showing.
 *
 * An item shows its glyph in its own color and its name, only the first time
 * it comes to hand this run (announceItem skips repeats); a plain notice
 * ('FIREPLACE LIT') shows text only. A `hint` (a Bottle's TAB line —
 * MenuSystem.announceItem) sits under the name in smaller grey text. It floats up a few
 * pixels as it arrives and fades over its last beat.
 *
 * Deliberately not center-screen: large center text belongs to the THREE's
 * voice alone (CLAUDE.md, Critical UI Constraints). Never run through the
 * Spectacles cipher — it reports what the player holds, not in-world writing,
 * and equipping Spectacles would otherwise garble its own announcement.
 */
const RISE_PX = 6;
const RISE_S = 0.15;
const FADE_S = 0.3;
const HINT_SCALE = 0.6; // the hint line's size, in cells

export class PickupBox {
  constructor(renderer) {
    this.renderer = renderer;
  }

  /** `dialogueTop`: the NPC speech panel's top edge, used while one is open. */
  render(game, dialogueTop) {
    const msg = game.pickupMessage;
    if (!msg || game.pickupMessageTimer <= 0) return;

    // The UI layer, not fg: camera zoom/shake CSS-transform only bg + fg
    // (RenderController.applyCameraEffects), so the box holds still on screen.
    const ctx = this.renderer.uiCtx;
    const cs = GRID.CELL_SIZE;
    const elapsed = (msg.shownFor ?? game.pickupMessageTimer) - game.pickupMessageTimer;
    const rise = Math.min(elapsed / RISE_S, 1);
    const alpha = Math.min(rise, game.pickupMessageTimer / FADE_S, 1);

    ctx.save();
    ctx.font = `${cs}px 'Unifont', monospace`;
    const glyphW = msg.glyph ? cs * 1.5 : 0;
    const nameW = msg.text ? ctx.measureText(msg.text).width : 0;
    ctx.font = `${cs * HINT_SCALE}px 'Unifont', monospace`;
    const hintW = msg.hint ? ctx.measureText(msg.hint).width : 0;
    ctx.font = `${cs}px 'Unifont', monospace`;
    const textW = Math.max(nameW, hintW);
    const gap = msg.glyph && msg.text ? cs * 0.75 : 0;
    const padX = cs * 0.75;
    const boxW = Math.ceil(Math.min(glyphW + gap + textW + padX * 2, GRID.WIDTH * 0.8));
    const boxH = Math.floor(cs * (msg.hint ? 2.75 : 2.25));
    const boxX = Math.floor((GRID.WIDTH - boxW) / 2);
    // Sits just above the NPC speech panel while one is open, otherwise near
    // the bottom edge where that panel would be.
    const bottom = game.dialogueSystem?.getState()
      ? dialogueTop - Math.floor(cs * 0.5)
      : GRID.HEIGHT - Math.floor(cs * 1.5);
    const boxY = Math.floor(bottom - boxH + (1 - rise) * RISE_PX);

    ctx.globalAlpha = alpha * 0.88;
    ctx.fillStyle = '#000000';
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#888888';
    ctx.lineWidth = 1;
    ctx.strokeRect(boxX + 0.5, boxY + 0.5, boxW - 1, boxH - 1);

    ctx.textBaseline = 'middle';
    const midY = boxY + boxH / 2;
    let x = boxX + padX;
    if (msg.glyph) {
      ctx.font = `${cs * 1.5}px 'Unifont', monospace`;
      ctx.textAlign = 'center';
      ctx.fillStyle = msg.color || COLORS.ITEM;
      ctx.fillText(msg.glyph, x + glyphW / 2, midY);
      x += glyphW + gap;
    }
    // With a hint, the name rises to make room for the smaller line beneath it.
    const nameY = msg.hint ? midY - cs * 0.4 : midY;
    if (msg.text) {
      ctx.font = `${cs}px 'Unifont', monospace`;
      ctx.textAlign = 'left';
      ctx.fillStyle = msg.glyph ? '#dddddd' : (msg.color || COLORS.ITEM);
      ctx.fillText(msg.text, x, nameY, boxW - (x - boxX) - padX);
    }
    if (msg.hint) {
      ctx.font = `${cs * HINT_SCALE}px 'Unifont', monospace`;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#888888';
      ctx.fillText(msg.hint, x, nameY + cs * 0.85, boxW - (x - boxX) - padX);
    }

    ctx.restore();
  }
}
