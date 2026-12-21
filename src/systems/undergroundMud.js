import { GRID } from '../game/GameConfig.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';

/**
 * The red U room's Wet Mud: 3-5 patches of slowing mud on plane 1, laid on
 * the cave passage cells the glittering rocks left. Moved out of
 * RoomGenerator.generateUndergroundRoom unchanged.
 */

const MUD_COLOR = '#664422';

const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

/** Lay the patches over `freeCells` (grid cells, shuffled here). */
export function placeCaveMud(room, freeCells) {
  const mudCells = [...freeCells];
  shuffle(mudCells);
  const patchCount = randInt(3, 5);
  let next = 0;
  for (let p = 0; p < patchCount && next < mudCells.length; p++) {
    const patchSize = randInt(3, 5);
    next++; // the patch's centre cell, left dry as before
    for (let t = 0; t < patchSize && next < mudCells.length; t++) {
      const cell = mudCells[next++];
      const mud = new BackgroundObject('~', cell.col * GRID.CELL_SIZE, cell.row * GRID.CELL_SIZE);
      mud.data = { ...mud.data, renderOnlyOnPlane: 1 };
      mud.typeId = 'mud_wet';
      mud.color = MUD_COLOR;
      mud.animationColor = MUD_COLOR;
      mud.name = 'Wet Mud';
      mud.slowing = true;
      mud.environmental = true;
      room.backgroundObjects.push(mud);
    }
  }
}
