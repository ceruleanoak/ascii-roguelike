import { GRID } from '../game/GameConfig.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import { Item } from '../entities/Item.js';
import { Troglodyte } from '../entities/Troglodyte.js';

/**
 * What a U room leaves to be found besides its rocks and Chests: the pickaxe
 * in an Exit Clearing, the Lantern down in the caves, red's Ember Bushes, and
 * the Troglodyte in his nook. Moved out of RoomGenerator.generateUndergroundRoom.
 */

// Chance a U room leaves a Lantern (♁) on a cave passage, underground only.
const U_ROOM_LANTERN_CHANCE = 0.25;

const pick = list => list[Math.floor(Math.random() * list.length)];

/**
 * One pickaxe in a random clearing. The pickaxe is unique: skipped while one
 * is owned (quick slots, the chest, or pending chest deposits).
 */
export function placeClearingPickaxe(room, clearings, game) {
  const inv = game?.inventorySystem;
  const ownsPickaxe = (list) => list?.some(s => s?.char === '⛏');
  const hasPickaxe = ownsPickaxe(game?.player?.quickSlots) ||
    ownsPickaxe(inv?.itemChest) || ownsPickaxe(inv?.pendingChestDeposits);
  if (hasPickaxe) return;
  // Off the border row, off the Ramp row (its Ramp and caps), and out of
  // the exit lane's plug footprint, so a Barricade raised there never
  // walls the pickaxe in.
  const clearing = pick(clearings);
  const rampRow = new Set([...clearing.ramp, ...clearing.caps, ...clearing.plugFootprint]
    .map(c => `${c.col},${c.row}`));
  const cells = clearing.cells.filter(c =>
    c.col > 1 && c.row > 1 && c.col < GRID.COLS - 2 && c.row < GRID.ROWS - 2 && !rampRow.has(`${c.col},${c.row}`));
  const cell = pick(cells);
  if (cell) room.items.push(new Item('⛏', cell.col * GRID.CELL_SIZE, cell.row * GRID.CELL_SIZE));
}

/**
 * One U room in four leaves a Lantern on plane 1, on one of `cells` (passage
 * cells off the Galleries' core that no glittering rock took), so it is found
 * by going under.
 */
export function placeCaveLantern(room, cells) {
  if (Math.random() >= U_ROOM_LANTERN_CHANCE || cells.length === 0) return;
  const cell = pick(cells);
  const lantern = new Item('♁', cell.col * GRID.CELL_SIZE, cell.row * GRID.CELL_SIZE);
  lantern.plane = 1;
  room.items.push(lantern);
}

/**
 * Red: 2-3 Ember Bushes on plane 1, on the first of `cells` (the caller lists
 * cells off the Galleries' core first). As in a Caldera, one of them always
 * gives its Fire Berry, so the cave's own dark is where the player learns that
 * a carried berry lights the way. Returns the cells taken.
 */
export function placeCaveEmberBushes(room, cells) {
  const taken = cells.slice(0, 2 + Math.floor(Math.random() * 2));
  const bushes = taken.map(({ col, row }) => {
    const bush = new BackgroundObject('e', col * GRID.CELL_SIZE, row * GRID.CELL_SIZE);
    bush.data = { ...bush.data, renderOnlyOnPlane: 1 };
    room.backgroundObjects.push(bush);
    return bush;
  });
  if (bushes.length > 0) pick(bushes).guaranteedDrop = true;
  return taken;
}

/**
 * The Troglodyte, at his nook's home cell. Stored on the room;
 * spawnRoomNeutralCharacters seats him on entry.
 */
export function placeTroglodyte(room, nook) {
  room.troglodyte = new Troglodyte(nook.home.col * GRID.CELL_SIZE, nook.home.row * GRID.CELL_SIZE);
}
