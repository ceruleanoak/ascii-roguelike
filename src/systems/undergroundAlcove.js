import { GRID } from '../game/GameConfig.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';

/**
 * The U room's Sealed Alcove and its Bombable rocks: placing what
 * undergroundLayout.js laid out. See GLOSSARY.md "Sealed Alcove",
 * "Alcove Seal", "Bombable rock".
 *
 * The Alcove (plane 1) sits past the deepest pocket's far wall behind its
 * Alcove Seal, cave wall the pickaxe breaks. In red the seal breaks instead
 * to an empowered rolling rock (`alcove_seal_red`, BoulderSystem), and in
 * yellow to current arriving (`alcove_seal_yellow`, ElectricitySystem). Inside: two Chests (Bombs, or
 * now and then the Onyx Hammer) and the secret vein, the red `⊙` rock that
 * drops the Crystal Maul. On the surface, the obsidian above the Alcove is
 * cracked (`ø`), so the shelf points at it the way the damp patch points at
 * the Cave Pool.
 *
 * The Bombs have somewhere to go: one other side pocket is closed off at its
 * stub by Bombable rocks. Whatever lies behind is optional.
 */

const CS = GRID.CELL_SIZE;

// Each zone's Alcove Seal, the door its verb opens. A zone not listed keeps
// the Green seal (pickaxe).
const SEAL_BY_ZONE = { red: 'alcove_seal_red', yellow: 'alcove_seal_yellow' };

const BOMB = '⊗';
const ONYX_HAMMER = '⬢';
// The second Chest holds the Onyx Hammer instead of a Bomb this often.
const ONYX_HAMMER_CHANCE = 0.25;

// The secret vein: the '@' rock (drops the Crystal Maul) drawn as the red
// marker that once floated under it.
const VEIN_CHAR = '⊙';
const VEIN_COLOR = '#ff3333';

// Cracked obsidian: the obsidian glyph struck through, a shade lighter.
const CRACKED_OBSIDIAN_CHAR = 'ø';
const CRACKED_OBSIDIAN_COLOR = '#4a4a4a';
// About half the Alcove's cells are cracked above, never fewer than this.
const MIN_CRACKS = 2;

const cellOf = obj => `${Math.round(obj.position.x / CS)},${Math.round(obj.position.y / CS)}`;

// A copy of the object's shared data that draws, collides and is struck on
// plane 1 only. The registry entry itself is never touched.
function onCavePlane(obj) {
  obj.data = { ...obj.data, renderOnlyOnPlane: 1 };
  return obj;
}

/**
 * Stand the Alcove Seal, fill the Alcove (vein deepest, Chests beside it, the
 * mouth kept clear), and crack the obsidian above it. Expects the surface
 * obsidian already placed over the Alcove's cells.
 */
export function placeSealedAlcove(room, alcove) {
  const typeId = SEAL_BY_ZONE[room.zone] ?? 'alcove_seal';
  for (const { col, row } of alcove.seal) {
    room.backgroundObjects.push(new BackgroundObject('}', col * CS, row * CS, { typeId }));
  }

  // Deepest first: the vein at the cell farthest from the mouth, the Chests
  // in the next two.
  const { mouth } = alcove;
  const byDepth = alcove.cells
    .filter(c => c.col !== mouth.col || c.row !== mouth.row)
    .sort((a, b) => Math.hypot(b.col - mouth.col, b.row - mouth.row) - Math.hypot(a.col - mouth.col, a.row - mouth.row));
  const [veinCell, ...chestCells] = byDepth;

  const vein = onCavePlane(new BackgroundObject('@', veinCell.col * CS, veinCell.row * CS));
  vein.char = vein.animationChar = VEIN_CHAR;
  vein.color = vein.animationColor = VEIN_COLOR;
  room.backgroundObjects.push(vein);

  const contents = [BOMB, Math.random() < ONYX_HAMMER_CHANCE ? ONYX_HAMMER : BOMB];
  contents.forEach((item, i) => {
    const cell = chestCells[i];
    if (!cell) return;
    const chest = onCavePlane(new BackgroundObject('⊞', cell.col * CS, cell.row * CS));
    chest.chestContents = item;
    room.backgroundObjects.push(chest);
  });

  // Crack the obsidian over about half the Alcove.
  const above = new Map();
  for (const obj of room.backgroundObjects) {
    if (obj.obsidian && obj.surfaceOnly) above.set(cellOf(obj), obj);
  }
  const shuffled = [...alcove.cells].sort(() => Math.random() - 0.5);
  const crackCount = Math.max(MIN_CRACKS, Math.ceil(alcove.cells.length / 2));
  for (const { col, row } of shuffled.slice(0, crackCount)) {
    const obsidian = above.get(`${col},${row}`);
    if (!obsidian) continue;
    obsidian.char = obsidian.animationChar = CRACKED_OBSIDIAN_CHAR;
    obsidian.color = obsidian.animationColor = CRACKED_OBSIDIAN_COLOR;
  }
}

/** Close the chosen pocket's stub with Bombable rocks on plane 1. */
export function placeBombableRocks(room, bombableRocks) {
  for (const { col, row } of bombableRocks.cells) {
    room.backgroundObjects.push(onCavePlane(new BackgroundObject('0', col * CS, row * CS, { typeId: 'bombable_rock' })));
  }
}
