// MossyRock — the green zone's Moss grows on its rocks, where it can be seen.
//
// Moss is green's zone mineral, but it is not rolled out of a rock at random
// the way the other zones' minerals are. Some of a green room's plain Rocks
// are Mossy Rocks from the moment the room is made, drawn in Moss's own green.
// Any touch takes the Moss off: SPACE, a shot, a melee blow (even one that
// cannot break the rock), or breaking it. The rock is a plain Rock after that.
// A grey rock holds no Moss, so knowing which rocks to touch is the gate.
// Only plain Rocks grow it (BoulderSystem.isPlainRock), never obsidian or the
// unbreakable rocks that share the glyph.

import { isPlainRock } from './BoulderSystem.js';

const MOSS_CHAR = '❦';
const MOSS_COLOR = '#5a8a3a';     // the Moss ingredient's colour (ingredients.js)
const MOSSY_ROCK_CHANCE = 0.20;   // share of a green room's plain Rocks that carry Moss

/**
 * Room generation, last pass: in a green room, some plain Rocks grow Moss.
 * Run after every placement pass so rocks from any of them can carry it.
 */
export function seedMossyRocks(room) {
  if (room.zone !== 'green') return;
  for (const obj of room.backgroundObjects) {
    if (!isPlainRock(obj) || Math.random() >= MOSSY_ROCK_CHANCE) continue;
    obj.mossy = true;
    obj.color = MOSS_COLOR;
    obj.animationColor = MOSS_COLOR;
  }
}

/**
 * Something touched this object. A Mossy Rock drops its Moss and turns plain
 * grey. Returns true when Moss came off.
 */
export function shedMoss(game, obj) {
  if (!obj?.mossy) return false;
  obj.mossy = false;
  obj.color = obj.data.color;
  obj.animationColor = obj.color;
  game.lootSystem.spawnIngredientDrop(MOSS_CHAR, obj.position.x, obj.position.y, null, obj);
  game.renderer?.markBackgroundDirty?.();
  return true;
}

/** True when `char` is Moss: the green zone's rocks give it only by shedMoss. */
export function isMoss(char) {
  return char === MOSS_CHAR;
}
