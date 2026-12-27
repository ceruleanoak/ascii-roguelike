import { GRID } from '../../game/GameConfig.js';

// The Attuned (AttunedSystem): the harp over its pedestal, at the player's
// shoulder, among the enemies it plays to, or outside for as long as its line
// is on screen. Its music (attunedMusic.js) is drawn with it.

const BOB_CELLS = 0.12;
const BOB_PERIOD = 2.2; // seconds

export function drawAttuned(renderer, game) {
  const attuned = game.attunedSystem;
  if (!attuned.isVisible()) return;
  const { char, color, position } = attuned.harp;
  const C = GRID.CELL_SIZE;
  const bob = Math.sin((performance.now() / 1000 / BOB_PERIOD) * Math.PI * 2) * C * BOB_CELLS;
  renderer.drawEntity(position.x + C / 2, position.y + C / 2 + bob, char, color);
  for (const { notes } of attuned.phrases) {
    for (const note of notes) {
      if (note.travelled >= 0) renderer.drawEntity(note.x, note.y, note.char, color);
    }
  }
}

/**
 * The harp and its music show through a dark floor: it is found on its
 * pedestal from across the room, and seen wherever it floats off to play.
 * Floor-owned (it runs after the fog, HutInteriorOverlay). The pedestal and
 * the enemies it plays to stay in the dark, and a blind player sees none of it.
 */
export function drawAttunedOverDark(renderer, game) {
  if (!game.activeFloor?.caveFogRadius) return;
  if (game.player.statusEffects?.blind?.active) return;
  drawAttuned(renderer, game);
}
