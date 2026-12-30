// ManaSpike — a Lightning Rod with Mana (𝑚) in it. Placed, it is a Lightning
// Spire like any other (LightningSpire.js: it catches strikes, charges when
// struck), drawn in Mana's violet. In the yellow zone it calls its own strikes
// the way a Lightning Rod does; elsewhere it only catches lightning that comes
// from something else (LightningSpire.placedSpireCallsLightning). Each strike it takes
// wakes a Mana Aura on the floor around it, and the player's meter fills while
// they stand in the aura. It never drops Mana.
//
// The aura reaches past the bolt's own radius, so there is room to stand in it
// and not be hit, but the strike has to be waited for and the charged spire
// still shocks on contact.

import { GRID } from '../game/GameConfig.js';
import { INGREDIENTS } from '../data/ingredients.js';
import { inSamePlane } from './PlaneSystem.js';

const C = GRID.CELL_SIZE;
export const MANA_AURA_RADIUS = C * 3;
export const MANA_AURA_COLOR = INGREDIENTS['𝑚'].color;
const MANA_AURA_SECONDS = 4;       // a strike during an aura starts it over
const MANA_AURA_PER_SECOND = 1;    // MANAFLOW gives a third of this, everywhere

/** Turn a freshly placed Lightning Spire into a Mana Spike. */
export function fillSpireWithMana(spire) {
  spire.manaSpike = true;
  spire.color = MANA_AURA_COLOR;
  spire.animationColor = MANA_AURA_COLOR;
}

/** Lightning landed on `spire`: a Mana Spike's aura wakes, or starts over. */
export function wakeManaAura(spire) {
  if (spire.manaSpike) spire.manaAuraTimer = MANA_AURA_SECONDS;
}

/** Mana Spikes on the active layer and the player's plane whose aura is awake. */
export function wokenManaSpikes(game) {
  return (game._activeBackgroundObjects() ?? []).filter(obj =>
    obj.manaSpike && !obj.destroyed && obj.manaAuraTimer > 0 && inSamePlane(obj, game.player));
}

/**
 * Run every aura down and fill the meter of a player standing in one. Two
 * overlapping auras fill no faster than one.
 */
export function tickManaAuras(game, dt) {
  const player = game.player;
  const standsIn = wokenManaSpikes(game).some(spire =>
    Math.hypot(player.position.x - spire.position.x, player.position.y - spire.position.y) <= MANA_AURA_RADIUS);
  if (standsIn) game.magicSystem.addMana(player, MANA_AURA_PER_SECOND * dt);

  for (const obj of game._activeBackgroundObjects() ?? []) {
    if (obj.manaSpike && obj.manaAuraTimer > 0) obj.manaAuraTimer -= dt;
  }
}
