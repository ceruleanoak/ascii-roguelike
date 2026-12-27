import { GRID } from '../game/GameConfig.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import { createPushRock } from './PushRock.js';
import { tickTriggers } from './triggerMachine.js';
import { generateEnemyDrops, isIngredient } from '../data/items.js';

/**
 * Hiding Places (GLOSSARY): where a zone's Dungeon hides its keys. Each zone
 * hides the Skull Key one way, every visit, and a Spur's Simple Key and some
 * of the floor's loot the same way, so the secret is learned once and holds:
 *
 *   bones      Green — the tutorial: a bone pile among the bones; strike it.
 *   crystal    Yellow — a Crystal among the crystals; break it.
 *   pushRock   Red — under a rock that gives to a lean, among stubborn ones;
 *              the item lies on the cell it left. Drag Marks (dragMarks.js)
 *              beside it give it away to a close look.
 *   stillness  Cyan — nothing is there until the player stands still near
 *              it; then it resolves (zone-cosmology: what the hurried miss).
 *   tomb       Gray — in a Tomb; open it, and risk what else is in there.
 *
 * Bones, Crystal and Tomb are ordinary containers carrying `dropsDungeonKey`
 * and `keyChar` (InteractionSystem drops the key when one is broken or
 * opened). A Push Rock or a stillness spot needs a tick, so it comes back as
 * a Hiding Place entry for the floor's `hidingPlaces`, which
 * DungeonPuzzleSystem advances through updateHidingPlaces().
 */

// The chance an Entrance or corridor floor also hides one ordinary drop the
// zone's way, where the way needs a tick (a pushRock or stillness floor), so
// the secret turns up before the key ever needs it. A pushRock zone's Entrance
// always hides one (DungeonFloorGenerator._hideKeys).
export const HIDDEN_LOOT_CHANCE = 0.5;

// Stillness: how long the player must stand still, and how near (cells).
const STILL_SECONDS = 1.5;
const STILL_RADIUS_CELLS = 6;
const STILL_EPSILON_PX = 0.25;

const containerFor = { bones: '8', crystal: '*', tomb: 'T' };

/**
 * Hide `itemChar` the `place` way. `cell` is an open floor cell
 * (DungeonFloorGenerator.pickOpenCell); `rock`, for a pushRock, is a Cavern
 * Rock already proven safe to stand there, which the Push Rock replaces.
 * Returns the Hiding Place entry when the place needs a tick, else null.
 */
export function hideItem(place, itemChar, { cell, rock = null, backgroundObjects }) {
  const cs = GRID.CELL_SIZE;
  if (containerFor[place]) {
    if (!cell) return null;
    const obj = new BackgroundObject(containerFor[place], cell.col * cs, cell.row * cs);
    obj.dropsDungeonKey = true;
    obj.keyChar = itemChar;
    backgroundObjects.push(obj);
    return null;
  }
  if (place === 'pushRock') {
    const at = rock
      ? { col: Math.round(rock.position.x / cs), row: Math.round(rock.position.y / cs) }
      : cell;
    if (!at) return null;
    if (rock) backgroundObjects.splice(backgroundObjects.indexOf(rock), 1);
    const pushRock = createPushRock(at.col, at.row);
    backgroundObjects.push(pushRock);
    return { place, itemChar, col: at.col, row: at.row, rock: pushRock, found: false, stillSeconds: 0, lastX: null, lastY: null };
  }
  if (place === 'stillness') {
    if (!cell) return null;
    return { place, itemChar, col: cell.col, row: cell.row, rock: null, found: false, stillSeconds: 0, lastX: null, lastY: null };
  }
  return null;
}

/** One ordinary drop, rolled the way a Tomb rolls its own. */
export function rollHiddenLoot() {
  return generateEnemyDrops('generic', 'normal', 1)[0] ?? null;
}

/**
 * Advance the floor's Hiding Places. `world` is the floor's Push Rock world
 * (DungeonPuzzleSystem._pushWorld). Returns the entries found this frame.
 */
export function updateHidingPlaces(game, floor, dt, world) {
  const found = [];
  const player = game.player;
  for (const entry of floor.hidingPlaces ?? []) {
    if (entry.found) continue;
    if (entry.place === 'pushRock') {
      if (tickTriggers([entry.rock], dt, player, game.companionSystem.companions(), world)) found.push(entry);
    } else if (entry.place === 'stillness') {
      const moved = entry.lastX === null
        || Math.hypot(player.position.x - entry.lastX, player.position.y - entry.lastY) > STILL_EPSILON_PX
        || player.dodgeRoll?.active;
      entry.lastX = player.position.x;
      entry.lastY = player.position.y;
      const near = Math.hypot(player.position.x - entry.col * GRID.CELL_SIZE,
        player.position.y - entry.row * GRID.CELL_SIZE) <= STILL_RADIUS_CELLS * GRID.CELL_SIZE;
      entry.stillSeconds = moved || !near ? 0 : entry.stillSeconds + dt;
      if (entry.stillSeconds >= STILL_SECONDS) found.push(entry);
    }
  }
  for (const entry of found) {
    entry.found = true;
    const x = entry.col * GRID.CELL_SIZE, y = entry.row * GRID.CELL_SIZE;
    // It lies on the cell, unscattered, the way the Ocean room's Flippers lie
    // where their rock was (PushRockSystem 'flippers').
    const source = entry.rock ?? player;
    const drop = isIngredient(entry.itemChar)
      ? game.lootSystem.spawnIngredientDrop(entry.itemChar, x, y, null, source)
      : game.lootSystem.spawnItemDrop(entry.itemChar, x, y, null, source);
    if (drop?.velocity) { drop.velocity.vx = 0; drop.velocity.vy = 0; }
  }
  return found;
}
