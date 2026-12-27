import { GRID } from '../../game/GameConfig.js';

// The Attuned (AttunedSystem): the harp over its pedestal, at the player's
// shoulder, or outside for as long as its line is on screen.

const BOB_CELLS = 0.12;
const BOB_PERIOD = 2.2; // seconds

export function drawAttuned(renderer, game) {
  const attuned = game.attunedSystem;
  if (!attuned.isVisible()) return;
  const { char, color, position } = attuned.harp;
  const C = GRID.CELL_SIZE;
  const bob = Math.sin((performance.now() / 1000 / BOB_PERIOD) * Math.PI * 2) * C * BOB_CELLS;
  renderer.drawEntity(position.x + C / 2, position.y + C / 2 + bob, char, color);
}

/**
 * On its pedestal the harp shows through a dark floor, so it is found from
 * across the room. Floor-owned (it runs after the fog, HutInteriorOverlay);
 * the pedestal under it stays in the dark, and a blind player sees neither.
 */
export function drawAttunedOverDark(renderer, game) {
  const floor = game.activeFloor;
  if (!floor?.caveFogRadius || !floor.attunedPedestal || game.attunedSystem.isWithPlayer()) return;
  if (game.player.statusEffects?.blind?.active) return;
  drawAttuned(renderer, game);
}
