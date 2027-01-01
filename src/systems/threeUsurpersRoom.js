// The Three Usurpers — what Z opens onto in the Gray. Green's Z is the Zenith
// (ZenithSystem); the two share the letter and nothing else. No enemies, and
// one thing to do: read the stone. The map and its story: src/data/threeUsurpers.js.

import { GRID } from '../game/GameConfig.js';
import { protectRegion } from './roomFeatures.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import { Inscription } from '../entities/Inscription.js';
import {
  THREE_USURPERS_MAP, THREE_USURPERS_TILES, THREE_USURPERS_STONE, THREE_USURPERS_LINES
} from '../data/threeUsurpers.js';

const HALO = 1; // cells round every piece the room's own dressing must keep off

export function generateThreeUsurpersRoom(gen, room) {
  gen.generateBackgroundObjects(room);

  const CS = GRID.CELL_SIZE;
  const kept = new Map();
  THREE_USURPERS_MAP.forEach((line, row) => [...line].forEach((key, col) => {
    if (key === ' ') return;
    // Solid as objects, not in the collision map, which would paint a grey
    // square behind each glyph.
    for (let r = row - HALO; r <= row + HALO; r++) {
      for (let c = col - HALO; c <= col + HALO; c++) {
        kept.set(`${c},${r}`, { col: c, row: r });
        if (room.collisionMap[r]?.[c]) room.collisionMap[r][c] = false;
      }
    }
    if (key === 'I') {
      const { char, color } = THREE_USURPERS_STONE;
      room.inscription = new Inscription(char, color, col * CS, row * CS, THREE_USURPERS_LINES);
      return;
    }
    if (key === '-') return;
    const { char, name, color, solid = false } = THREE_USURPERS_TILES[key];
    const piece = new BackgroundObject(char, col * CS, row * CS, {
      typeId: 'yard_prop',
      variantOverrides: { name, color, solid, ...(solid && { bulletInteraction: 'block' }) },
    });
    piece.color = color;
    piece.animationColor = color;
    piece.structural = true;
    room.backgroundObjects.push(piece);
  }));
  // Whatever the room grew here (grass, trees, graves) is cleaned off.
  protectRegion(room, { kind: 'cells', cells: [...kept.values()] });
}
