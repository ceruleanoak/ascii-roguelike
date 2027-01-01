import { GRID, INTERACTION_RANGE } from '../game/GameConfig.js';
import { isItem } from '../data/items.js';

/**
 * Sunken Glint — something catching the light out in a green Ocean's deep
 * water. It twinkles the same way loot hidden in tall grass does
 * (SparkleEffects.drawSunkenGlints), and nothing says what it is. Only with
 * Goggles equipped (a passive consumable) does what it hides show through
 * the water, darkened, and only then can SPACE over it bring it up — the
 * player has to swim out, risking drowning. Usually it's a coin.
 *
 * The glint is a flag on a deep '~' BackgroundObject, not an entity of its
 * own: seedSunkenGlints() sets it at room generation, and discovering one
 * clears it, so a room's glints are spent for the rest of the run.
 *
 * The Sunken Ship's hold seeds its own (SunkenShipSystem), one of which is
 * the Slow Glint (`slowGlint`): it blinks five times less often, and finding
 * it opens the ship's secret south exit.
 *
 * Lakes and Oases hide one too, in a blob's deep middle (seedLakeGlint). In
 * the yellow zone a river can carry one (seedRiverGlint): it washes down the
 * centerline a cell at a time and is gone off the river's end unless the
 * player catches it on the way (SunkenGlintSystem.update).
 */

const GLINT_ZONE = 'green';
const COIN_CHANCE = 0.8;

// The rest of the time it's a sea find: the raw ingredients the ocean fishing
// table hauls up (fishingTables.js `ocean`), weighted the same way. Pearl
// itself stays out — the fisherman's legend is its only way in.
const SEA_FINDS = [
  { char: 'p', weight: 12 }   // Pearl Shard (Oyster)
];

/**
 * Called at the end of generateOceanTerrain. Flags 1–2 deep-water tiles in a
 * green Ocean room as Sunken Glints, taken from the outer half of the deep
 * band, so reaching one is a real swim rather than a step off the shore.
 */
export function seedSunkenGlints(room, deepStartCol, waterEndCol) {
  if (room.zone !== GLINT_ZONE) return;
  const farCol = deepStartCol + Math.floor((waterEndCol - deepStartCol) / 2);
  const candidates = room.backgroundObjects.filter(obj =>
    obj.deepWater && !obj.destroyed && obj.position.x >= farCol * GRID.CELL_SIZE);

  flagSunkenGlints(candidates, 1 + Math.floor(Math.random() * 2));
}

/**
 * Called after a Lake's or an Oasis's water blobs are stamped. Flags one
 * deep-water tile, any zone (a lava lake has no deep water, so none there).
 */
export function seedLakeGlint(room) {
  const candidates = room.backgroundObjects.filter(obj => obj.deepWater && !obj.destroyed);
  flagSunkenGlints(candidates, 1);
}

// Chance a yellow river carries a glint down it, and how long the glint
// rests on each centerline cell before the current moves it on (real seconds).
const RIVER_GLINT_CHANCE = 0.35;
const RIVER_DRIFT_STEP = 0.7;

/**
 * Called by RoomGenerator._stampRiver with the river's centerline tiles in
 * flow order. Sometimes flags the first one as a glint the current carries
 * down: `room.driftingGlints` holds where it is along the path.
 */
export function seedRiverGlint(room, centerline) {
  if (room.zone !== 'yellow' || centerline.length < 2) return;
  if (Math.random() >= RIVER_GLINT_CHANCE) return;
  const [tile] = flagSunkenGlints([centerline[0]], 1);
  room.driftingGlints ??= [];
  room.driftingGlints.push({ path: centerline, index: 0, timer: RIVER_DRIFT_STEP, tile });
}

/**
 * Flags up to `count` of the candidate deep-water tiles as Sunken Glints,
 * picked at random, and returns the flagged tiles. Shared by the green Ocean
 * (seedSunkenGlints) and the Sunken Ship's hold (SunkenShipSystem), which
 * chooses its own candidates.
 */
export function flagSunkenGlints(candidates, count) {
  const pool = [...candidates];
  const flagged = [];
  for (let i = 0; i < count && pool.length > 0; i++) {
    const [tile] = pool.splice(Math.floor(Math.random() * pool.length), 1);
    tile.sunkenGlint = true;
    tile.sunkenContents = rollContents();
    flagged.push(tile);
  }
  return flagged;
}

/** What a glint hides: a coin, or else a sea find. */
export function rollContents() {
  return Math.random() < COIN_CHANCE ? 'c' : rollSeaFind();
}

/** Are Goggles equipped in a consumable slot? */
export function wearsGoggles(game) {
  return game.inventorySystem.equippedConsumables.some(slot => slot?.data?.goggles);
}

function rollSeaFind() {
  const total = SEA_FINDS.reduce((sum, find) => sum + find.weight, 0);
  let roll = Math.random() * total;
  for (const find of SEA_FINDS) {
    roll -= find.weight;
    if (roll < 0) return find.char;
  }
  return SEA_FINDS[0].char;
}

export class SunkenGlintSystem {
  constructor(game) {
    this.game = game;
  }

  /**
   * Washes each river glint in the player's room one centerline cell
   * downstream every RIVER_DRIFT_STEP. Off the river's end it is gone. A
   * glint discovered mid-river (the flag cleared) stops drifting.
   * rest-parity: absent because REST has no rivers.
   */
  update(dt) {
    const drifting = this.game.currentRoom?.driftingGlints;
    if (!drifting?.length) return;
    for (const glint of drifting) {
      if (!glint.tile?.sunkenGlint) { glint.tile = null; continue; }
      glint.timer -= dt;
      if (glint.timer > 0) continue;
      glint.timer = RIVER_DRIFT_STEP;
      const from = glint.tile;
      from.sunkenGlint = false;
      glint.index++;
      const next = glint.path[glint.index];
      if (!next || next.destroyed) { glint.tile = null; continue; }
      next.sunkenGlint = true;
      next.sunkenContents = from.sunkenContents;
      from.sunkenContents = null;
      glint.tile = next;
    }
    this.game.currentRoom.driftingGlints = drifting.filter(glint => glint.tile);
  }

  /**
   * The nearest undiscovered glint within `range` of the player (SPACE range
   * by default; a fishing cast reaches further), or null. `castable` leaves
   * out the sunken Chest, which no fishing line can lift.
   */
  findNearby(range = INTERACTION_RANGE, { castable = false } = {}) {
    const { game } = this;
    let nearest = null;
    let nearestDistance = range;
    // Active layer only: from inside a hut or dungeon the sea isn't in reach.
    for (const obj of game._activeBackgroundObjects()) {
      if (!obj.sunkenGlint || obj.destroyed || (castable && obj.sunkenChest)) continue;
      const distance = game.physicsSystem.getDistance(game.player, obj);
      if (distance < nearestDistance) {
        nearest = obj;
        nearestDistance = distance;
      }
    }
    return nearest;
  }

  /**
   * EXPLORE SPACE dispatch. With Goggles on, discovers the glint
   * in range, if there is one: the flag clears and what it hid surfaces as a
   * drop on the tile. Without them SPACE passes it by. A Slow Glint hides
   * nothing to pick up — what it held was the way south, which
   * SunkenShipSystem opens when it sees the flag go.
   */
  handleSpacePress() {
    if (this.game.currentRoom.interactionsOff || !wearsGoggles(this.game)) return false;
    const glint = this.findNearby();
    if (!glint) return false;
    this._bringUp(glint, glint.position.x, glint.position.y);
    return true;
  }

  /**
   * A fishing cast hooked `glint` (FishingSystem): what it hid is reeled in
   * and lands at the player's feet, no Goggles and no swim needed. The glint
   * may have drifted off the hooked tile meanwhile; then the hook comes back
   * empty.
   */
  reelIn(glint) {
    if (!glint?.sunkenGlint || glint.destroyed) return;
    const { player } = this.game;
    this._bringUp(glint, player.position.x, player.position.y);
  }

  // Discover `glint`: the flag clears and its contents drop at (x, y). A Slow
  // Glint drops nothing — what it held was the way south, which
  // SunkenShipSystem opens when it sees the flag go.
  _bringUp(glint, x, y) {
    glint.sunkenGlint = false;
    if (glint.slowGlint) return;
    const char = glint.sunkenContents ?? rollContents();
    if (isItem(char)) this.game.lootSystem.spawnItemDrop(char, x, y, null, glint);
    else this.game.lootSystem.spawnIngredientDrop(char, x, y, null, glint);
  }
}
