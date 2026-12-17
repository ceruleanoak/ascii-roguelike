import { GRID } from '../game/GameConfig.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';

// Rod Chest — the reliable way to a Fishing Pole at a Lake with no one to
// buy it from. A water Lake (not lava, not Mire) that rolls no Shore
// Fisherman marks one tall-grass blade near its shore; cutting or burning
// that blade turns up a Chest (⊞) whose contents are the Fishing Pole. See
// GLOSSARY.md "Rod Chest". Same reveal shape as the χ grass: a marked blade,
// one reveal per room.

const FISHING_POLE = 'ߒ';
// How far from a lake node's edge (cells) a blade still counts as shore.
const SHORE_REACH = 3;

/**
 * Mark one tall-grass blade near a water Lake's shore as the Rod Chest's
 * hiding place. Called from RoomGenerator after the peaceful-fishing roll
 * came back without a Fisherman. Falls back to any blade when none stands
 * near the shore; with no grass at all the room has no Rod Chest.
 */
export function seedRodChest(gen, room) {
  if (room.exitLetter !== 'L' || room.lavaLake || room.mireLake || room.lakeFisherman) return;
  const blades = room.backgroundObjects.filter(obj => obj.char === '|' && !obj.destroyed);
  if (blades.length === 0) return;
  const nodes = gen.currentLetterTemplate?.lakeZone?.nodes ?? [];
  const shore = blades.filter(obj => {
    const col = obj.position.x / GRID.CELL_SIZE;
    const row = obj.position.y / GRID.CELL_SIZE;
    return nodes.some(n => Math.hypot(col - n.col, row - n.row) - n.radius <= SHORE_REACH);
  });
  const pool = shore.length > 0 ? shore : blades;
  pool[Math.floor(Math.random() * pool.length)].rodChestGrass = true;
}

/**
 * A blade stopped standing (cut by InteractionSystem, burned by FireSystem).
 * If it was the Rod Chest's, the Chest comes up in its place, once per room.
 */
export function revealRodChest(game, blade) {
  const room = game.currentRoom;
  if (!blade?.rodChestGrass || !room || room.rodChestRevealed) return;
  room.rodChestRevealed = true;
  const chest = new BackgroundObject('⊞', blade.position.x, blade.position.y);
  chest.chestContents = FISHING_POLE;
  // The swing that cut the blade must not open the chest in the same stroke.
  chest.spawnImmunityTimer = 1.0;
  game._activeBackgroundObjects().push(chest);
  game.renderer.markBackgroundDirty();
}
