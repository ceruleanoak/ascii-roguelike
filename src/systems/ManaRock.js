// ManaRock — a Rock with Mana (𝑚) in it, drawn in Mana's own violet.
//
// Very rare in any yellow room, and scattered through the Storm Eye's arena,
// where the storm can be made to pay: broken it gives 2 Mana, and broken while
// lightning's charge is still in it, 4. The charge is the ordinary one
// (StormAscentSystem): it blinks, runs out in a few seconds, and shocks whoever
// touches the rock. Only plain Rocks turn (BoulderSystem.isPlainRock), and a
// Mana Rock breaks to whatever breaks a Rock.

import { GRID } from '../game/GameConfig.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import { INGREDIENTS } from '../data/ingredients.js';
import { isPlainRock } from './BoulderSystem.js';
import { planeOf } from './PlaneSystem.js';

const CS = GRID.CELL_SIZE;
const MANA_CHAR = '𝑚';
const MANA_DROPS = 2;
const CHARGED_MANA_DROPS = 4;
const MANA_ROCK_CHANCE = 0.04;   // share of a yellow room's plain Rocks: about one room in 12

// Arena placement, in cells.
const ARENA_ROCKS = 7;
const ARENA_SPACING = 4;         // between two Mana Rocks
const ARENA_EYE_CLEARANCE = 4;   // from the room's centre, where the eye wakes
const ARENA_EDGE_CLEARANCE = 3;  // from the border, so no exit is blocked

function fillWithMana(rock) {
  rock.manaRock = true;
  rock.conductive = true;   // takes a charge (StormAscentSystem)
  rock.color = INGREDIENTS[MANA_CHAR].color;
  rock.animationColor = rock.color;
}

/**
 * Room generation, last pass: in a yellow room, a very few plain Rocks are
 * Mana Rocks. Run after every placement pass so rocks from any can be one.
 */
export function seedManaRocks(room) {
  if (room.zone !== 'yellow') return;
  for (const obj of room.backgroundObjects) {
    if (isPlainRock(obj) && Math.random() < MANA_ROCK_CHANCE) fillWithMana(obj);
  }
}

/** Scatter Mana Rocks over the Storm Eye arena's dry, open floor. */
export function scatterArenaManaRocks(room) {
  const taken = new Set(room.backgroundObjects.filter(o => !o.destroyed)
    .map(o => `${Math.floor(o.position.x / CS)},${Math.floor(o.position.y / CS)}`));
  const centerCol = GRID.COLS / 2 - 0.5, centerRow = GRID.ROWS / 2 - 0.5;
  const open = [];
  for (let row = ARENA_EDGE_CLEARANCE; row < GRID.ROWS - ARENA_EDGE_CLEARANCE; row++) {
    for (let col = ARENA_EDGE_CLEARANCE; col < GRID.COLS - ARENA_EDGE_CLEARANCE; col++) {
      if (room.collisionMap?.[row]?.[col] || taken.has(`${col},${row}`)) continue;
      if (Math.hypot(col - centerCol, row - centerRow) < ARENA_EYE_CLEARANCE) continue;
      open.push({ col, row });
    }
  }
  const placed = [];
  while (placed.length < ARENA_ROCKS) {
    const free = open.filter(c => placed.every(p => Math.hypot(p.col - c.col, p.row - c.row) >= ARENA_SPACING));
    if (free.length === 0) return;
    const cell = free[Math.floor(Math.random() * free.length)];
    placed.push(cell);
    const rock = new BackgroundObject('0', cell.col * CS, cell.row * CS);
    fillWithMana(rock);
    room.backgroundObjects.push(rock);
  }
}

/** A lightning strike landed: it charges every Mana Rock in its radius. */
export function chargeManaRocks(game, strike) {
  for (const obj of game._activeBackgroundObjects()) {
    if (!obj.manaRock || obj.destroyed || planeOf(obj) !== strike.plane) continue;
    const dx = obj.position.x + CS / 2 - strike.x;
    const dy = obj.position.y + CS / 2 - strike.y;
    if (Math.hypot(dx, dy) <= strike.radius) game.stormAscentSystem.charge(obj);
  }
}

/** A broken Mana Rock's Mana. Returns false when `obj` is an ordinary Rock. */
export function dropRockMana(game, obj) {
  if (!obj.manaRock) return false;
  const count = obj.charged ? CHARGED_MANA_DROPS : MANA_DROPS;
  const base = Math.random() * Math.PI * 2;
  for (let i = 0; i < count; i++) {
    game.lootSystem.spawnIngredientDrop(MANA_CHAR, obj.position.x, obj.position.y,
      base + (i / count) * Math.PI * 2, obj);
  }
  return true;
}
