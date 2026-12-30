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
 * drops the Crystal Maul. The surface above gives nothing away.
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

// A copy of the object's shared data that draws, collides and is struck on
// plane 1 only. The registry entry itself is never touched.
function onCavePlane(obj) {
  obj.data = { ...obj.data, renderOnlyOnPlane: 1 };
  return obj;
}

/**
 * Stand the Alcove Seal and fill the Alcove (vein deepest, Chests beside it,
 * the mouth kept clear).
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
}

/** Close the chosen pocket's stub with Bombable rocks on plane 1. */
export function placeBombableRocks(room, bombableRocks) {
  for (const { col, row } of bombableRocks.cells) {
    room.backgroundObjects.push(onCavePlane(new BackgroundObject('0', col * CS, row * CS, { typeId: 'bombable_rock' })));
  }
}

/**
 * True when a melee reach from `attacker` to `target` (cell center to cell
 * center) enters the Sealed Alcove through cave rock or a seal that still
 * stands. Weapons test plain box overlap, so a long blade swung in the pocket
 * next door opened the Chests through the wall. Once the seal is down, a reach
 * through the gap lands. The seal itself is always in reach: it is the way in.
 */
export function alcoveWallBlocksReach(room, attacker, target) {
  const underground = room?.underground;
  const cellKeys = underground?.alcove?.cellKeys;
  if (!cellKeys || !underground.caveGrid) return false;
  const centerOf = e => ({ x: e.position.x + CS / 2, y: e.position.y + CS / 2 });
  const cellOf = ({ x, y }) => ({ col: Math.floor(x / CS), row: Math.floor(y / CS) });
  const from = centerOf(attacker), to = centerOf(target);
  const start = cellOf(from), end = cellOf(to);
  if (!cellKeys.has(`${end.col},${end.row}`) || cellKeys.has(`${start.col},${start.row}`)) return false;

  const isWall = (col, row) => underground.caveGrid[row]?.[col] !== 0
    || (underground.alcove.sealKeys.has(`${col},${row}`) && room.backgroundObjects.some(o =>
      !o.destroyed && o.typeId?.startsWith('alcove_seal')
      && Math.round(o.position.x / CS) === col && Math.round(o.position.y / CS) === row));

  const dx = to.x - from.x, dy = to.y - from.y;
  const steps = Math.ceil(Math.hypot(dx, dy) / (CS / 8));
  let last = start;
  for (let i = 1; i <= steps; i++) {
    const cell = cellOf({ x: from.x + dx * (i / steps), y: from.y + dy * (i / steps) });
    if (isWall(cell.col, cell.row)) return true;
    // A step across a corner slips between two cells: closed if both are wall.
    if (cell.col !== last.col && cell.row !== last.row
      && isWall(cell.col, last.row) && isWall(last.col, cell.row)) return true;
    last = cell;
  }
  return false;
}
