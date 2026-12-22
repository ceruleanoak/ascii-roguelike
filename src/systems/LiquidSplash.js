import { GRID, HEATED_WATER_DURATION, POISONED_WATER_DURATION } from '../game/GameConfig.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import { planeOf, PLANE_SURFACE, isInteriorActive } from './PlaneSystem.js';
import { createBurstParticles } from './WorldEffectsSystem.js';
import { isSealedAlcove } from './undergroundLayout.js';

const C = GRID.CELL_SIZE;

// The landing cell and the four beside it.
const PLUS = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];

// What each liquid Bottle's `splash` lays down: the tile variant, and the
// state a water tile takes (Heated Water, poisoned, electrified) once it is
// placed, for how long.
const SPLASH_TILES = {
  water:       { typeId: 'water' },
  heated:      { typeId: 'water', waterState: 'heated', duration: HEATED_WATER_DURATION },
  poisoned:    { typeId: 'water', waterState: 'poisoned', duration: POISONED_WATER_DURATION },
  electrified: { typeId: 'water', electrified: true },
  lava:        { typeId: 'lava' },
  mud:         { typeId: 'mud_wet' },
};

// How long a splashed electrified patch stays charged (s) — the same as an
// electric weapon's strike on water (CombatSystem's melee water branch).
const ELECTRIFIED_TILE_DURATION = 4.0;

/**
 * Liquid Splash — a thrown liquid Bottle (🜉 🜊 🜋 ε ◆ ◐, `splash` on its ITEMS
 * entry) lands as a plus of that liquid: its landing cell and the four beside
 * it, each only where the floor is open (inside the grid, no wall, no live
 * background object). The Bottle itself leaves an Empty Bottle
 * (leavesBottle), so the throw resolves to tiles alone. Lands on the
 * player's active layer (activeRoom: the surface, or the hut/dungeon floor
 * they are in), or on the cave plane when thrown down in the U room's cave; a
 * throw from any other tunnel puffs and places nothing.
 *
 * Called by ConsumableWindupEffects when a 'liquidSplash' windup lands.
 * @returns {number} how many tiles were placed
 */
export function splashLiquid(game, consumable, x, y) {
  createBurstParticles(game, game.particles, x, y, 18, consumable.color);
  const spec = SPLASH_TILES[consumable.data.splash];
  const room = game.activeRoom;
  // Down in the U room's cave the splash lands on the cave plane, on open cave
  // floor (never into the Sealed Alcove past its seal). Any other tunnel has
  // no floor of its own to lay tiles on.
  const plane = planeOf(game.player);
  const caveGrid = plane === PLANE_SURFACE ? null : room?.underground?.caveGrid;
  if (!spec || !room?.backgroundObjects || (plane !== PLANE_SURFACE && !caveGrid)) return 0;

  const { cols, rows, collisionMap } = game.activeGridBounds();
  const occupied = new Set(
    room.backgroundObjects
      .filter(o => !o.destroyed && planeOf(o) === plane)
      .map(o => `${Math.floor(o.position.x / C)},${Math.floor(o.position.y / C)}`)
  );
  const col0 = Math.floor(x / C), row0 = Math.floor(y / C);
  const placed = [];
  for (const [dc, dr] of PLUS) {
    const col = col0 + dc, row = row0 + dr;
    if (col < 0 || row < 0 || col >= cols || row >= rows) continue;
    if (collisionMap?.[row]?.[col]) continue;
    if (occupied.has(`${col},${row}`)) continue;
    if (caveGrid && (caveGrid[row]?.[col] !== 0 || isSealedAlcove(room.underground, col, row))) continue;
    const tile = BackgroundObject.createVariant(spec.typeId, col * C, row * C);
    if (caveGrid) tile.data = { ...tile.data, renderOnlyOnPlane: plane };
    if (spec.waterState) tile.setWaterState(spec.waterState, spec.duration);
    room.backgroundObjects.push(tile);
    placed.push(tile);
  }

  // Electrified Water: charge the patch through the cascade, so it shocks and
  // spreads into any water it touched, the same as an electric strike would.
  // Landing on standing water (no open cell left to lay a tile on) charges
  // that water instead.
  if (spec.electrified) {
    const plus = new Set(PLUS.map(([dc, dr]) => `${col0 + dc},${row0 + dr}`));
    const seed = placed[0] ?? room.backgroundObjects.find(o => !o.destroyed && o.isWater?.() &&
      planeOf(o) === plane && plus.has(`${Math.floor(o.position.x / C)},${Math.floor(o.position.y / C)}`));
    if (seed) {
      game.electricitySystem?.seedFromObject(seed, room.backgroundObjects,
        { tileDuration: ELECTRIFIED_TILE_DURATION, hutPlane: isInteriorActive(game) });
    }
  }
  return placed.length;
}
