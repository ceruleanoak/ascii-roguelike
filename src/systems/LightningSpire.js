/**
 * The Lightning Spire — one mechanic for every spire in the game: the storm
 * spire on the yellow Ascent's plateau, the rod standing in the electric Imbue
 * Pool, and the Lightning Rod the player places (TrapSystem), its Mana Spike
 * included. They are the same object built by the same factory, so a change
 * here changes them all.
 *
 *   - Catch: every lightning strike, from any source, lands on the spire
 *     nearest to where it was going to land (LightningStrikeSystem.scheduleStrike
 *     asks findStrikeSpire before the telegraph is drawn, so the dodge window
 *     is shown on the spire itself).
 *   - Struck: at impact the spire charges the conductive objects around it,
 *     itself included (spireStruck → StormAscentSystem.chargeNearby). A Mana
 *     Spike's aura wakes with it (ManaSpike.js).
 *   - Call: a Lightning Rod the player placed also calls a strike on itself
 *     every few seconds, with no storm needed (armPlacedRod / tickPlacedRods).
 *     A Mana Spike does so only in the yellow zone; anywhere else it waits for
 *     lightning from another source (placedSpireCallsLightning).
 */

import { GRID, LIGHTNING_SPIRE_CHAR } from '../game/GameConfig.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import { planeOf } from './PlaneSystem.js';
import { wakeManaAura } from './ManaSpike.js';

// An indestructible conductive rod. Non-solid, so it never walls off a room.
export function createLightningSpire(x, y) {
  const spireTile = new BackgroundObject(LIGHTNING_SPIRE_CHAR, x, y);
  spireTile.data = {
    name: 'Lightning Spire',
    color: '#ccccaa',
    solid: false,
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'high',
    indestructible: true,
    environmental: true,
    interactions: { default: { animation: 'none', message: null } }
  };
  spireTile.conductive = true;
  spireTile.isSpire = true;
  spireTile.charged = false;
  spireTile.chargeTimer = 0;
  // A Lightning Rod the player placed calls strikes down on itself, storm or
  // no storm (armPlacedRod); the room's own spires only catch them.
  spireTile.callsLightning = false;
  spireTile.callTimer = 0;
  // A placed Mana Spike, and the seconds its aura has left (ManaSpike.js).
  spireTile.manaSpike = false;
  spireTile.manaAuraTimer = 0;
  return spireTile;
}

// Seconds between the strikes a placed Lightning Rod calls down, and the
// telegraph each one shows on the rod before it lands.
const ROD_CALL_MIN = 5;
const ROD_CALL_MAX = 9;
const ROD_CALL_DELAY = 0.8;

const nextRodCall = () => ROD_CALL_MIN + Math.random() * (ROD_CALL_MAX - ROD_CALL_MIN);

// Whether a spire the player placed in `room` calls its own lightning: a
// Lightning Rod does everywhere, a Mana Spike only where storms belong.
export function placedSpireCallsLightning(spire, room) {
  return !spire.manaSpike || room?.zone === 'yellow';
}

// Mark a freshly placed Lightning Rod as one that calls its own lightning.
export function armPlacedRod(spire) {
  spire.callsLightning = true;
  spire.callTimer = nextRodCall();
}

/**
 * Every placed Lightning Rod on the active layer counts down to its next
 * strike and calls it on itself (the spire catch puts the bolt on the rod).
 * Runs in every EXPLORE room via StormAscentSystem.update; strikes
 * stay inert underground (LightningStrikeSystem.scheduleStrike).
 */
export function tickPlacedRods(game, dt) {
  const C = GRID.CELL_SIZE;
  for (const obj of game?._activeBackgroundObjects?.() ?? []) {
    if (!obj.callsLightning || obj.destroyed) continue;
    obj.callTimer -= dt;
    if (obj.callTimer > 0) continue;
    obj.callTimer = nextRodCall();
    game.lightningStrikeSystem?.scheduleStrike({
      x: obj.position.x + C / 2,
      y: obj.position.y + C / 2,
      delay: ROD_CALL_DELAY,
      hitsPlayer: true,
      plane: planeOf(obj),
    });
  }
}

/**
 * The spire on the active layer and `plane` nearest (x, y) — the point the
 * strike was going to land — or null when the layer has none.
 */
export function findStrikeSpire(game, x, y, plane = 0) {
  const C = GRID.CELL_SIZE;
  let best = null;
  let bestDist = Infinity;
  for (const obj of game?._activeBackgroundObjects?.() ?? []) {
    if (!obj.isSpire || obj.destroyed || planeOf(obj) !== plane) continue;
    const d = Math.hypot(obj.position.x + C / 2 - x, obj.position.y + C / 2 - y);
    if (d < bestDist) {
      bestDist = d;
      best = obj;
    }
  }
  return best;
}

// A strike has landed on `spire`: energise the conductive objects around it
// and wake a Mana Spike's aura.
export function spireStruck(game, spire) {
  game.stormAscentSystem?.chargeNearby(spire);
  wakeManaAura(spire);
}
