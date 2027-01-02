/**
 * CraftingStation - Visual representation of the crafting interface
 *
 * Displays three slots: [Left] [Center] [Right]
 * - Left and Right slots: Input ingredients
 * - Center slot: Output result. Not there until the run's first craft
 *   (CraftingSystem.showsCenterSlot): it arrives with the first result
 * - Cycling animation (gold) when two identical weapons are placed
 * - "CRAFT" label rendered in dark gray below the slots
 */

import { CRAFTING, COLORS, GRID } from '../../game/GameConfig.js';

// Ember tell (CraftingSystem.emberTell) — REST station only; the forge never raises it.
export const EMBER_TELL_CHAR = '*';
export const EMBER_TELL_COLOR = '#aa4400';

export class CraftingStation {
  constructor(renderer) {
    this.renderer = renderer;
  }

  /** Called on background pass — draws brackets and static slot contents. */
  render(game) {
    // REST's chrome goes gray once a Cursed run has run far enough.
    const chrome = game.cursedRunSystem.restChromeColor(game);

    // Draw crafting slot brackets
    this.renderer.drawCell(CRAFTING.LEFT_SLOT_X,     CRAFTING.STATION_Y, '[', chrome);
    this.renderer.drawCell(CRAFTING.LEFT_SLOT_X + 1, CRAFTING.STATION_Y, ' ', chrome);
    this.renderer.drawCell(CRAFTING.LEFT_SLOT_X + 2, CRAFTING.STATION_Y, ']', chrome);

    if (game.craftingSystem.showsCenterSlot()) {
      this.renderer.drawCell(CRAFTING.CENTER_SLOT_X,     CRAFTING.STATION_Y, '[', chrome);
      this.renderer.drawCell(CRAFTING.CENTER_SLOT_X + 1, CRAFTING.STATION_Y, ' ', chrome);
      this.renderer.drawCell(CRAFTING.CENTER_SLOT_X + 2, CRAFTING.STATION_Y, ']', chrome);
    }

    this.renderer.drawCell(CRAFTING.RIGHT_SLOT_X,     CRAFTING.STATION_Y, '[', chrome);
    this.renderer.drawCell(CRAFTING.RIGHT_SLOT_X + 1, CRAFTING.STATION_Y, ' ', chrome);
    this.renderer.drawCell(CRAFTING.RIGHT_SLOT_X + 2, CRAFTING.STATION_Y, ']', chrome);

    // Draw slot contents
    const state = game.craftingSystem.getState();
    if (state.leftSlot) {
      this.renderer.drawCell(CRAFTING.LEFT_SLOT_X + 1, CRAFTING.STATION_Y, state.leftSlot, COLORS.ITEM);
    }
    if (state.rightSlot) {
      this.renderer.drawCell(CRAFTING.RIGHT_SLOT_X + 1, CRAFTING.STATION_Y, state.rightSlot, COLORS.ITEM);
    }
    // Static center slot — only drawn here when NOT cycling (cycling draws on foreground every frame)
    if (state.centerSlot && !state.cycleState) {
      this.renderer.drawCell(CRAFTING.CENTER_SLOT_X + 1, CRAFTING.STATION_Y, state.centerSlot, COLORS.ITEM);
    } else if (state.emberTell) {
      // A Forge Recipe pair: a dim, unclaimable ember — needs the Dragon Forge.
      this.renderer.drawCell(CRAFTING.CENTER_SLOT_X + 1, CRAFTING.STATION_Y, EMBER_TELL_CHAR, EMBER_TELL_COLOR);
    }
  }

  /** Called every frame on the foreground pass — animates the cycling center slot. */
  renderForeground(game) {
    const state = game.craftingSystem.getState();
    if (!state.cycleState) return;

    const { pool, cyclingStartTime } = state.cycleState;
    const idx = Math.floor((performance.now() - cyclingStartTime) / 100) % pool.length;
    const char = pool[idx];

    const ctx = this.renderer.fgCtx;
    const halfCell = GRID.CELL_SIZE / 2;
    const px = (CRAFTING.CENTER_SLOT_X + 1) * GRID.CELL_SIZE + halfCell;
    const py = CRAFTING.STATION_Y * GRID.CELL_SIZE + halfCell;

    ctx.save();
    ctx.font = `${GRID.CELL_SIZE}px 'Unifont', monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffcc00';
    ctx.fillText(char, px, py);
    ctx.restore();
  }
}
