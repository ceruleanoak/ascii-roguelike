import { GRID } from '../../game/GameConfig.js';
import { getItemData } from '../../data/items.js';
import { drawModalPanel, modalFadeProgress } from './modalPanel.js';

/**
 * SmithOverlay — the Smith's popup (SmithSystem), laid out as the Jeweler's
 * barter view: the product's glyph and name (CONFIRM? once it can be paid
 * for) over its price in brackets, yellow when carried: the hammer, then a
 * gem (the Cinder Hammer) or Sacred Alloy (the Holy Hammer). Without a gem
 * the lane shows the commonest one, dim.
 *
 * COMPLIANCE RULE (non-instructive UI): glyphs, bare names and CONFIRM? only.
 */

const HELD = '#ffff00';    // CONSUMABLE role color, as in ShopOverlay
const MISSING = '#666666'; // ShopOverlay's untoggled lane bracket

export class SmithOverlay {
  render(renderer, game, state) {
    if (!state.smith) return;
    const ctx = renderer.uiCtx;
    const cs = GRID.CELL_SIZE;
    const forge = state.forge();
    if (!forge) return;
    const product = getItemData(forge.product);
    const name = product.name.toUpperCase();
    const lanes = [{ char: forge.hammer, held: true }];
    const addition = state.addition();
    if (addition) lanes.push(addition);

    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.font = `${cs * 0.85}px 'Unifont', monospace`;
    const nameW = ctx.measureText(name).width;
    const laneStep = cs * 2.3;

    const boxW = cs * 5 + nameW;
    const boxH = cs * 6;
    const boxX = Math.floor((GRID.WIDTH - boxW) / 2);
    const boxY = Math.floor((GRID.HEIGHT - boxH) / 2);
    const midX = boxX + boxW / 2;
    drawModalPanel(ctx, boxX, boxY, boxW, boxH);
    ctx.globalAlpha = modalFadeProgress(state);

    const headerY = boxY + cs * 1.6;
    ctx.textAlign = 'center';
    if (state.canAfford()) {
      ctx.font = `${cs}px 'Unifont', monospace`;
      ctx.fillStyle = HELD;
      ctx.fillText('CONFIRM?', midX, headerY);
    } else {
      const glyphX = midX - nameW / 2 - cs / 2;
      ctx.font = `${cs * 1.2}px 'Unifont', monospace`;
      ctx.fillStyle = product.color;
      ctx.fillText(forge.product, glyphX, headerY);
      ctx.textAlign = 'left';
      ctx.font = `${cs * 0.85}px 'Unifont', monospace`;
      ctx.fillStyle = '#cccccc';
      ctx.fillText(name, glyphX + cs, headerY);
      ctx.textAlign = 'center';
    }

    ctx.font = `${cs}px 'Unifont', monospace`;
    const laneY = boxY + cs * 4;
    lanes.forEach(({ char, held }, i) => {
      const x = midX + (i - (lanes.length - 1) / 2) * laneStep;
      ctx.fillStyle = held ? HELD : MISSING;
      ctx.fillText('[', x - cs * 0.55, laneY);
      ctx.fillText(']', x + cs * 0.55, laneY);
      ctx.fillStyle = held ? (getItemData(char)?.color || '#ffffff') : MISSING;
      ctx.fillText(char, x, laneY);
    });

    ctx.restore();
  }
}
