import { LOOK_HERE_OBJECT_LINES } from '../data/lookHereLines.js';

/**
 * What the player does to Background Objects, written to the Log: BROKE A BUSH,
 * CUT TALL GRASS, SEARCHED A SHRUB, OPENED A CRATE.
 *
 * The name is the one LOOKHERE uses, so the Log never tells more than the glyph
 * does: a Bombable Rock is a ROCK here too, and an object LOOKHERE won't list
 * (a Secret Vein Rock, a wall) is not logged.
 */
function nameOf(objectName) {
  return LOOK_HERE_OBJECT_LINES[objectName]?.replace(/^YOU SEE /, '') ?? null;
}

function logInteraction(game, obj, verb, objectName = obj.data?.name) {
  const name = nameOf(objectName);
  if (name) game.logSystem.recordInteraction({ glyph: obj.char, text: `${verb} ${name}`, color: obj.color });
}

/** The player's melee blow on `obj`: `result` is what takeDamage returned, null for a blow that bounced off. */
export function logBlow(game, attack, obj, result = null) {
  if (!game || attack.owner !== game.player || obj.isEnvironmental()) return;
  if (!result?.destroyed && obj.destroyAfterAnimation) return; // already breaking
  // Cut grass has already turned into its cut self, so what it was is said here.
  // Counted by the swing, not the blade: one swing takes a dozen of them.
  if (result?.effect === 'cutGrass') {
    if (attack.cutLogged) return;
    attack.cutLogged = true;
    logInteraction(game, obj, 'CUT', 'Tall Grass');
  } else logInteraction(game, obj, result?.destroyed ? 'BROKE' : 'HIT');
}

/**
 * The player's shot meeting `obj`; `result` is what handleBulletCollision
 * returned. A shot that only passes through is not logged, and one that touches
 * the same object over several frames is logged once.
 */
export function logShot(game, shot, obj, result) {
  if (!game || shot.owner !== game.player || obj.isEnvironmental()) return;
  if (!result.effect && !result.shouldDestroyBullet && result.bulletBehavior !== 'rockRicochet') return;
  shot.loggedObjects ??= new Set();
  if (shot.loggedObjects.has(obj)) return;
  shot.loggedObjects.add(obj);
  logInteraction(game, obj, obj.destroyAfterAnimation || obj.destroyed ? 'BROKE' : 'HIT');
}

/** SPACE on something that holds something: a Crate is opened, a Shrub searched. */
export function logOpen(game, obj) {
  logInteraction(game, obj, obj.data?.kind === 'brush' ? 'SEARCHED' : 'OPENED');
}

/** SPACE with nothing to swing. */
export function logTouch(game, obj) {
  logInteraction(game, obj, 'TOUCHED');
}
