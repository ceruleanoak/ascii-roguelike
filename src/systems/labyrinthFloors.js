// The Labyrinth's own Floor Kinds (claudedocs/gray-dungeon.md): a hero's cell
// and the broken Pyramid. Its other rooms are ordinary corridors. Both take the
// DungeonFloorGenerator as `gen` for the scaffold and the graph's staircases.

import { GRID } from '../game/GameConfig.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import { STAIRS_COL, STAIRS_UP_ROW } from '../data/dungeonFloorTemplates.js';
import { ENGRAVED_STONE, BROKEN_INSCRIPTION } from '../data/legendOfThree.js';
import {
  HERO_CELL_MAP, HERO_CELL_PROPS, BROKEN_PYRAMID_MAP, BROKEN_PYRAMID_PROPS,
} from '../data/dungeon/labyrinthRooms.js';

/** The floor a hero is held on. An empty one is the same room without a Cage. */
export function buildHeroCell(gen, ctx) {
  return buildAuthoredRoom(gen, ctx, HERO_CELL_MAP, HERO_CELL_PROPS);
}

/** A dead end: no Slot to name and no way down, only an inscription. */
export function buildBrokenPyramid(gen, ctx) {
  const floor = buildAuthoredRoom(gen, ctx, BROKEN_PYRAMID_MAP, BROKEN_PYRAMID_PROPS);
  // Where every Pyramid's Engraved Stone stands (DungeonFloorGenerator._generatePyramid).
  const stone = gen._makeSlotCell(STAIRS_COL - 3, STAIRS_UP_ROW - 1, ENGRAVED_STONE.char, ENGRAVED_STONE.color);
  floor.backgroundObjects.push(stone);
  floor.engravedStone = {
    position: stone.position,
    char: ENGRAVED_STONE.char,
    color: ENGRAVED_STONE.color,
    getDialogueLines: () => BROKEN_INSCRIPTION,
  };
  return floor;
}

function buildAuthoredRoom(gen, ctx, map, props) {
  const { cols, rows, collisionMap, backgroundObjects } = gen._buildScaffold({ useTemplate: false });
  map.forEach((line, row) => [...line].forEach((cell, col) => {
    if (cell === '#') {
      collisionMap[row][col] = true;
    } else if (props[cell]) {
      const { name, char, color } = props[cell];
      const prop = new BackgroundObject(char, col * GRID.CELL_SIZE, row * GRID.CELL_SIZE,
        { typeId: 'yard_prop', variantOverrides: { name, color } });
      prop.color = color;
      prop.animationColor = color; // what actually renders (getRenderPosition)
      backgroundObjects.push(prop);
    }
  }));
  return {
    type: 'DUNGEON_FLOOR',
    gridCols: cols, gridRows: rows,
    collisionMap, backgroundObjects,
    enemies: [], items: [], ingredients: [], npcs: [], doors: [], tombGhosts: [], spawnVents: [],
    viewport: gen._makeViewport(cols, rows),
    exitRow: null, exitCol: null,
    stairsUpRow: null, stairsUpCol: null, stairsUpObj: null, stairsUpLocked: false,
    ascendTo: null,
    descents: gen._makeGraphDescents(ctx, backgroundObjects),
  };
}
