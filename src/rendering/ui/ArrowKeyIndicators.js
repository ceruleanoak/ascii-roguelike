/**
 * ArrowKeyIndicators - Visual feedback for dodge roll controls
 *
 * Displays arrow keys with bracket styling on right side of REST screen. After a
 * Key Swap the arrows walk, so they take the walking keys' look and the word MOVE.
 * Shows three states:
 * - Pressed: Yellow (ready color)
 * - Cooldown: Red (dodge roll on cooldown)
 * - Inactive: White blinking after inactivity threshold
 * - Normal: Gray text color
 */

import { GRID, COLORS } from '../../game/GameConfig.js';
import { spectaclesTransformString, isSpectaclesActive, CIPHER_FONT_SCALE } from '../../data/cipher.js';
import { TextSwapDissolve } from '../effects/TextEffects.js';
import { craftingShiver } from '../effects/ShiverDraw.js';
import { isRollReady } from '../../systems/PlayerDodgeRollSystem.js';

const PRESSED_SIZE = GRID.CELL_SIZE * 1.4;

function idleColor(game) {
  const chrome = game.cursedRunSystem.restChromeColor(game);
  return game.inactivityTimer >= game.INACTIVITY_THRESHOLD && game.wasdBlinkState ? '#FFFFFF' : chrome;
}

/** How a key that walks looks in REST, whichever key that is (Key Swap). */
export function moveKeyStyle(game, isPressed) {
  return isPressed
    ? { fontSize: PRESSED_SIZE, color: COLORS.ITEM }
    : { fontSize: GRID.CELL_SIZE, color: idleColor(game) };
}

/** How a key that dodges looks in REST: it also shows the roll's cooldown. */
export function dodgeKeyStyle(game, isPressed) {
  if (isPressed) return { fontSize: PRESSED_SIZE, color: COLORS.ITEM };
  const player = game.player;
  let color = idleColor(game);
  if (player && !isRollReady(player)) color = '#ff6666';
  // Cyan rogue: only the invisibility is recharging; the roll itself works.
  else if (player?.characterType === 'cyan' && player.dodgeRoll.invisRecoveryTimer > 0) color = '#44ffff';
  return { fontSize: GRID.CELL_SIZE, color };
}

export class ArrowKeyIndicators {
  constructor(renderer) {
    this.renderer = renderer;
    // Dissolve transition for the dynamic SHIFT label (THROW/DISMANTLE/DROP)
    this._shiftLabelDissolve = new TextSwapDissolve({ speed: 8, blockSize: 4 });
    this._roleLabelDissolve = new TextSwapDissolve({ speed: 8, blockSize: 4 }); // DODGE, or MOVE after a Key Swap
  }

  render(game) {
    // Position: Right quarter of screen, mirroring WASD on left
    const arrowY = GRID.HEIGHT - GRID.CELL_SIZE * 7.5;
    const arrowCenterX = (GRID.WIDTH / 4) * 3; // Right quarter of screen

    const spectaclesOn = isSpectaclesActive(game);

    // REST's chrome goes gray once a Cursed run has run far enough.
    const chrome = game.cursedRunSystem.restChromeColor(game);

    // Check if player has an item to throw
    const hasItemToThrow = game.player && game.player.heldItem;

    // Dynamic SHIFT label: default THROW, swaps to DISMANTLE when a held item
    // is near the empty crafting center slot, or PLACE near an empty left/right
    // ingredient slot. Equipment slots don't accept a SHIFT drop action, so
    // they never override the label here.
    const nearestSlot = game.getNearestInteractiveSlot ? game.getNearestInteractiveSlot() : null;
    let shiftLabel = 'THROW';
    let shiftSlotAvailable = false;
    const cs = game.craftingSystem;
    const craftingSlotsEmpty = cs && !cs.centerSlot && !cs.leftSlot && !cs.rightSlot;
    if (hasItemToThrow && nearestSlot && nearestSlot.type === 'crafting-center' && craftingSlotsEmpty) {
      shiftLabel = 'DISMANTLE';
      shiftSlotAvailable = true;
    } else if (hasItemToThrow && nearestSlot && nearestSlot.type === 'crafting-left' && !cs.leftSlot) {
      shiftLabel = 'PLACE';
      shiftSlotAvailable = true;
    } else if (hasItemToThrow && nearestSlot && nearestSlot.type === 'crafting-right' && !cs.rightSlot) {
      shiftLabel = 'PLACE';
      shiftSlotAvailable = true;
    }
    // Blink is independent of the idle-inactivity timer — it fires whenever the
    // slot action itself is available, to draw attention regardless of how
    // recently the player moved.
    const slotBlinkOn = (performance.now() % 1000) < 500;
    const slotBlinkColor = slotBlinkOn ? '#FFFFFF' : chrome;

    // SHIFT: red when pressed with nothing to throw, blinking when a slot here
    // takes what is held, otherwise like the dodge keys.
    const getShiftStyle = (isPressed) => {
      if (isPressed && !hasItemToThrow) return { fontSize: PRESSED_SIZE, color: '#ff6666' };
      if (!isPressed && shiftSlotAvailable) return { fontSize: GRID.CELL_SIZE, color: slotBlinkColor };
      return dodgeKeyStyle(game, isPressed);
    };

    const swapped = game.keySwapSystem.swapped;
    const arrowStyle = (walk, dodge) => swapped
      ? moveKeyStyle(game, game.keys[walk])
      : dodgeKeyStyle(game, game.arrowKeys[dodge]);
    const upStyle = arrowStyle('w', 'ArrowUp');
    const downStyle = arrowStyle('s', 'ArrowDown');
    const leftStyle = arrowStyle('a', 'ArrowLeft');
    const rightStyle = arrowStyle('d', 'ArrowRight');
    const shiftStyle = getShiftStyle(game.keys.shift);

    // Draw using foreground context for proper layering with variable font sizes
    const ctx = this.renderer.fgCtx;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const half = GRID.CELL_SIZE / 2;

    const topRow = Math.floor(arrowY / GRID.CELL_SIZE);
    const centerCol = Math.floor(arrowCenterX / GRID.CELL_SIZE);
    const bottomRow = topRow + 1;

    // Brackets (static size)
    ctx.font = `${GRID.CELL_SIZE}px 'Unifont', monospace`;
    ctx.fillStyle = chrome;
    ctx.fillText('[', (centerCol - 1) * GRID.CELL_SIZE + half, topRow * GRID.CELL_SIZE + half);
    ctx.fillText(']', (centerCol + 1) * GRID.CELL_SIZE + half, topRow * GRID.CELL_SIZE + half);

    ctx.fillText('[', (centerCol - 5) * GRID.CELL_SIZE + half, bottomRow * GRID.CELL_SIZE + half);
    ctx.fillText(']', (centerCol - 3) * GRID.CELL_SIZE + half, bottomRow * GRID.CELL_SIZE + half);

    ctx.fillText('[', (centerCol - 1) * GRID.CELL_SIZE + half, bottomRow * GRID.CELL_SIZE + half);
    ctx.fillText(']', (centerCol + 1) * GRID.CELL_SIZE + half, bottomRow * GRID.CELL_SIZE + half);

    ctx.fillText('[', (centerCol + 3) * GRID.CELL_SIZE + half, bottomRow * GRID.CELL_SIZE + half);
    ctx.fillText(']', (centerCol + 5) * GRID.CELL_SIZE + half, bottomRow * GRID.CELL_SIZE + half);

    // Arrow UP (top)
    ctx.font = `${upStyle.fontSize}px 'Unifont', monospace`;
    ctx.fillStyle = upStyle.color;
    ctx.fillText('↑', centerCol * GRID.CELL_SIZE + half, topRow * GRID.CELL_SIZE + half);

    // Arrow LEFT (bottom row)
    ctx.font = `${leftStyle.fontSize}px 'Unifont', monospace`;
    ctx.fillStyle = leftStyle.color;
    ctx.fillText('←', (centerCol - 4) * GRID.CELL_SIZE + half, bottomRow * GRID.CELL_SIZE + half);

    // Arrow DOWN (bottom row)
    ctx.font = `${downStyle.fontSize}px 'Unifont', monospace`;
    ctx.fillStyle = downStyle.color;
    ctx.fillText('↓', centerCol * GRID.CELL_SIZE + half, bottomRow * GRID.CELL_SIZE + half);

    // Arrow RIGHT (bottom row)
    ctx.font = `${rightStyle.fontSize}px 'Unifont', monospace`;
    ctx.fillStyle = rightStyle.color;
    ctx.fillText('→', (centerCol + 4) * GRID.CELL_SIZE + half, bottomRow * GRID.CELL_SIZE + half);

    // Draw "D O D G E" label below arrow keys
    const dodgeY = arrowY + GRID.CELL_SIZE * 2.5;
    this._roleLabelDissolve.render(ctx, {
      text: spectaclesTransformString(swapped ? 'M O V E' : 'D O D G E', spectaclesOn),
      font: spectaclesOn
        ? `${Math.round(GRID.CELL_SIZE * 0.7 * CIPHER_FONT_SCALE)}px 'Unifont', monospace`
        : `${GRID.CELL_SIZE * 0.7}px 'VentureArcade', 'Unifont', monospace`,
      color: '#666666',
      x: centerCol * GRID.CELL_SIZE + half,
      y: dodgeY,
    });

    // SHIFT key with THROW label (grouped together)
    const shiftY = dodgeY + GRID.CELL_SIZE * 1.5;
    ctx.font = `${GRID.CELL_SIZE}px 'Unifont', monospace`;
    ctx.fillStyle = chrome;
    ctx.fillText('[', (centerCol - 6) * GRID.CELL_SIZE + half, shiftY);
    ctx.fillText(']', (centerCol + 6) * GRID.CELL_SIZE + half, shiftY);
    ctx.font = `${shiftStyle.fontSize}px 'Unifont', monospace`;
    ctx.fillStyle = shiftStyle.color;
    // At a crafting slot the SHIFT word shivers with the source slot
    // (RestRenderer) — only when there is an active item for SHIFT to place.
    const shiver = game.menuSystem.craftingSourceItem()
      ? craftingShiver(nearestSlot)
      : { x: 0, y: 0 };
    ctx.fillText('SHIFT', centerCol * GRID.CELL_SIZE + half + shiver.x, shiftY + shiver.y);

    // THROW label right below SHIFT — dissolves fully out then in when the
    // action changes (e.g. THROW -> DISMANTLE), same pixelated effect as CRAFT.
    const shiftLabelFont = spectaclesOn
      ? `${Math.round(GRID.CELL_SIZE * 0.7 * CIPHER_FONT_SCALE)}px 'Unifont', monospace`
      : `${GRID.CELL_SIZE * 0.7}px 'VentureArcade', 'Unifont', monospace`;
    this._shiftLabelDissolve.render(ctx, {
      text: spectaclesTransformString(shiftLabel.split('').join(' '), spectaclesOn),
      font: shiftLabelFont,
      color: '#666666',
      x: centerCol * GRID.CELL_SIZE + half,
      y: shiftY + GRID.CELL_SIZE * 1.3,
    });

    ctx.restore();
  }
}
