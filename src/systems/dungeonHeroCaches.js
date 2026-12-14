import { GRID } from '../game/GameConfig.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import { Item } from '../entities/Item.js';
import { readTrigger, setTriggerVisual, overlapsCell } from './triggerMachine.js';
import { eyeClouds, sees } from './WatcherEye.js';
import { generateEnemyDrops, isIngredient, ITEMS } from '../data/items.js';

/**
 * Hero Caches (GLOSSARY): a prize on an Entrance or corridor floor that the
 * zone's own hero reaches with its own skill, and every other hero only with
 * effort. A recipe's `heroCache` names the kinds a zone rolls:
 *
 *   sealed   Yellow — the prize stands in a pocket ringed by wall or Chasm.
 *            The Mage's blink crosses the ring; a bomb opens a wall ring
 *            through its one Bombable Wall, and a spear vaults a Chasm ring.
 *   timed    Green — the pocket's one door is a Cache Door, opened by a Race
 *            Button struck far across the floor and shut again when its
 *            clock runs out with the player outside. The clock is set for
 *            the Ranger's slide; anyone else runs it empty-handed or not at
 *            all. The pocket is a sealed region, so no blink lands inside.
 *   watched  Cyan — the prize lies in the open between two Sentry Eyes. An
 *            eye sees a rolling player too: only the Rogue's hide (or the
 *            Moss Cloak) gets by unseen, and a well-timed roll is the
 *            other heroes' gamble. Seen before the prize is taken, the
 *            prize is gone and the floor is raised: every enemy is drawn to
 *            where the player stood, and sleepers wake.
 *
 * Gray has no hero. Its caches combine the others: a sealed or timed pocket
 * with Sentry Eyes inside it, slower to react but close enough that only
 * quick hands make it. What it holds is a Cache Blessing, +1 max HP and +1
 * armor or damage for the rest of the run, where any other zone's cache
 * holds an elite-tier find.
 *
 * Generation (placeHeroCache) needs a fully open 7×7 patch of the floor: the
 * pocket's 5×5 ring and interior, and a 1-cell margin kept clear so the
 * pocket can never wall a passage off. The whole patch leaves `reachable`,
 * so nothing placed after it (decor, Tombs, keys, enemies) lands inside.
 * The floor's `heroCache` entry is advanced by updateHeroCaches.
 */

// The 5×5 pocket is the ring at Chebyshev distance POCKET_RING from its
// centre; the margin kept open around it is one more cell.
const POCKET_RING = 2;
const PATCH_RADIUS = POCKET_RING + 1;
// Pockets keep this far (cells, Chebyshev) from the stairs and the exit.
const STAIRS_CLEARANCE = 5;

// The race clock: the run from the Race Button through the door into the
// pocket (the doorway's path distance + RACE_ENTRY_CELLS) over RACE_SPEED
// px/s, plus RACE_GRACE seconds. The whole run fits in one held slide: the
// Ranger's slide goes ~1.1× top speed for ~1.4s, about 15 cells, and never
// waits on a cooldown, where every other hero is walking, or rolling and
// waiting (Hero Cache check, 2026-12-12).
const RACE_SPEED = 150;
const RACE_GRACE = 0.15;
// The Race Button stands this many path cells from the doorway, or no race.
const RACE_CELLS = { min: 10, max: 12 };
// Doorway → door → the pocket's first interior cell.
const RACE_ENTRY_CELLS = 2;

// Sentry Eyes. A Cyan cache's eyes stand two cells either side of the prize
// and see far and fast; a Gray cache's stand inside its pocket, nearer and
// slower, so a Mage's blink or a Ranger's sprint can still snatch it.
const SENTRY = {
  watched: { cells: 3.5, react: 0.15 },
  gray: { cells: 2.5, react: 0.6 },
};
const EYE_OPEN = { char: 'o', color: '#66e0ff' };
const EYE_ALARM = { char: '!', color: '#ff4444' };
const EYE_RESTING = { char: '-', color: '#446677' };

// How near (px, centre to centre) the player must come to take a Blessing.
const BLESSING_REACH = GRID.CELL_SIZE * 0.75;

const key = (row, col) => `${row},${col}`;

/**
 * Place one Hero Cache of a kind `spec` (the recipe's heroCache) rolls.
 * `reachable` is the scaffold's reachable-cell Set, edited in place. Returns
 * `{ entry, sealedRegion }`, or null when no patch is open, no prize rolled,
 * or (timed) no Race Button cell is a slide's run from the door.
 */
export function placeHeroCache(spec, { collisionMap, backgroundObjects, items, reachable, reservedCells, rows, cols, pickOpenCell, avoid }) {
  const kind = spec.kinds[Math.floor(Math.random() * spec.kinds.length)];
  const blessed = spec.prize === 'blessing';
  const prizeChar = blessed ? null : rollCachePrize();
  if (!blessed && !prizeChar) return null;
  const centre = findPatch({ collisionMap, backgroundObjects, items, reachable, reservedCells, rows, cols, avoid });
  if (!centre) return null;

  const cs = GRID.CELL_SIZE;
  const patch = [];
  for (let dr = -PATCH_RADIUS; dr <= PATCH_RADIUS; dr++) {
    for (let dc = -PATCH_RADIUS; dc <= PATCH_RADIUS; dc++) patch.push(key(centre.row + dr, centre.col + dc));
  }
  for (const k of patch) reachable.delete(k);

  const entry = {
    kind, row: centre.row, col: centre.col,
    pocket: kind === 'watched' ? null : {
      minRow: centre.row - POCKET_RING, maxRow: centre.row + POCKET_RING,
      minCol: centre.col - POCKET_RING, maxCol: centre.col + POCKET_RING,
    },
    prize: null, blessing: null, taken: false, lost: false,
    eyes: [], sentry: null, eyeWatch: 0,
    door: null, doorRow: null, doorCol: null, doorOpen: false,
    button: null, buttonRow: null, buttonCol: null, raceTimer: 0,
  };

  if (kind === 'sealed') ringSealed(entry, collisionMap, backgroundObjects);
  else if (kind === 'timed') {
    ringTimed(entry, collisionMap, backgroundObjects);
    // No open cell a slide's run from the door: no race, so no cache. The
    // ring comes down and the patch goes back to the floor.
    if (!placeRaceButton(entry, { collisionMap, backgroundObjects, pickOpenCell, rows, cols })) {
      for (const { row, col } of ringCells(entry)) collisionMap[row][col] = false;
      backgroundObjects.splice(backgroundObjects.indexOf(entry.door), 1);
      for (const k of patch) reachable.add(k);
      return null;
    }
  }

  if (kind === 'watched') {
    entry.sentry = SENTRY.watched;
    placeEyes(entry, backgroundObjects, POCKET_RING, 0);
  } else if (spec.watched) {
    entry.sentry = SENTRY.gray;
    placeEyes(entry, backgroundObjects, 1, 1);
  }

  if (blessed) {
    entry.blessing = BackgroundObject.createVariant('cache_blessing', centre.col * cs, centre.row * cs);
    entry.blessing.structural = true;
    backgroundObjects.push(entry.blessing);
  } else {
    entry.prize = Object.assign(new Item(prizeChar, centre.col * cs, centre.row * cs), { hutPlane: true });
    items.push(entry.prize);
  }

  const sealedRegion = entry.pocket && kind === 'timed'
    ? { kind: 'rect', ...entry.pocket }
    : null;
  return { entry, sealedRegion };
}

/** An elite-tier find that is an item (a weapon, armor or consumable), not an ingredient. */
function rollCachePrize() {
  for (let tries = 0; tries < 10; tries++) {
    const char = generateEnemyDrops('generic', 'elite', 1)[0];
    if (char && ITEMS[char] && !isIngredient(char)) return char;
  }
  return null;
}

// A random open centre whose 7×7 patch is reachable, unwalled, unreserved,
// empty, and clear of the stairs and exit (`avoid`, a list of cells).
function findPatch({ collisionMap, backgroundObjects, items, reachable, reservedCells, rows, cols, avoid = [] }) {
  const cs = GRID.CELL_SIZE;
  const taken = new Set(reservedCells.map(({ row, col }) => key(row, col)));
  for (const obj of backgroundObjects) taken.add(key(Math.round(obj.position.y / cs), Math.round(obj.position.x / cs)));
  for (const item of items) taken.add(key(Math.round(item.position.y / cs), Math.round(item.position.x / cs)));
  const centres = [...reachable].map(k => { const [row, col] = k.split(',').map(Number); return { row, col }; })
    .filter(({ row, col }) => row - PATCH_RADIUS >= 1 && row + PATCH_RADIUS <= rows - 2
      && col - PATCH_RADIUS >= 1 && col + PATCH_RADIUS <= cols - 2
      && avoid.every(a => Math.max(Math.abs(a.row - row), Math.abs(a.col - col)) > STAIRS_CLEARANCE));
  for (let i = centres.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [centres[i], centres[j]] = [centres[j], centres[i]];
  }
  for (const centre of centres) {
    let open = true;
    for (let dr = -PATCH_RADIUS; dr <= PATCH_RADIUS && open; dr++) {
      for (let dc = -PATCH_RADIUS; dc <= PATCH_RADIUS && open; dc++) {
        const r = centre.row + dr, c = centre.col + dc;
        open = reachable.has(key(r, c)) && !collisionMap[r]?.[c] && !taken.has(key(r, c));
      }
    }
    if (open) return centre;
  }
  return null;
}

// The 16 ring cells, and the 12 of them that are not corners (a door or a
// Bombable Wall is always on a side, where it can be walked through).
function ringCells(entry) {
  const cells = [];
  for (let dr = -POCKET_RING; dr <= POCKET_RING; dr++) {
    for (let dc = -POCKET_RING; dc <= POCKET_RING; dc++) {
      if (Math.max(Math.abs(dr), Math.abs(dc)) !== POCKET_RING) continue;
      cells.push({ row: entry.row + dr, col: entry.col + dc, corner: Math.abs(dr) === Math.abs(dc) });
    }
  }
  return cells;
}

function pickSide(cells) {
  const sides = cells.filter(c => !c.corner);
  return sides[Math.floor(Math.random() * sides.length)];
}

// Sealed: a wall ring with one Bombable Wall, or a ring of Chasm.
function ringSealed(entry, collisionMap, backgroundObjects) {
  const cs = GRID.CELL_SIZE;
  const ring = ringCells(entry);
  if (Math.random() < 0.5) {
    for (const { row, col } of ring) {
      const chasm = new BackgroundObject('▓', col * cs, row * cs);
      chasm.structural = true;
      backgroundObjects.push(chasm);
    }
    return;
  }
  for (const { row, col } of ring) collisionMap[row][col] = true;
  const bomb = pickSide(ring);
  backgroundObjects.push(new BackgroundObject('≡', bomb.col * cs, bomb.row * cs, { typeId: 'bombable_wall' }));
}

// Timed: a wall ring whose one door is a Cache Door, shut.
function ringTimed(entry, collisionMap, backgroundObjects) {
  const cs = GRID.CELL_SIZE;
  const ring = ringCells(entry);
  for (const { row, col } of ring) collisionMap[row][col] = true;
  const door = pickSide(ring);
  entry.doorRow = door.row;
  entry.doorCol = door.col;
  entry.door = BackgroundObject.createVariant('cache_door', door.col * cs, door.row * cs);
  entry.door.structural = true;
  backgroundObjects.push(entry.door);
}

// Two Sentry Eyes, either side of the prize: `along` cells away on one axis
// and `across` on the other, mirrored through the centre.
function placeEyes(entry, backgroundObjects, along, across) {
  const cs = GRID.CELL_SIZE;
  const vertical = Math.random() < 0.5;
  for (const sign of [-1, 1]) {
    const row = entry.row + sign * (vertical ? along : across);
    const col = entry.col + sign * (vertical ? across : along);
    const eye = BackgroundObject.createVariant('sentry_eye', col * cs, row * cs);
    eye.structural = true;
    paint(eye, EYE_OPEN);
    entry.eyes.push(eye);
    backgroundObjects.push(eye);
  }
}

// The cell just outside the door, the one a racer has to reach.
function doorwayCell(entry) {
  return {
    row: entry.doorRow + Math.sign(entry.doorRow - entry.row),
    col: entry.doorCol + Math.sign(entry.doorCol - entry.col),
  };
}

// The Race Button, on an open cell one slide's run (RACE_CELLS) from the
// doorway by path, the furthest such cell of the ones tried.
function placeRaceButton(entry, { collisionMap, backgroundObjects, pickOpenCell, rows, cols }) {
  const cs = GRID.CELL_SIZE;
  const distances = pathDistances(collisionMap, backgroundObjects, doorwayCell(entry), rows, cols);
  let best = null, bestCells = RACE_CELLS.min - 1;
  for (let tries = 0; tries < 60; tries++) {
    const cell = pickOpenCell(2, rows - 3, 2, cols - 3);
    const cells = cell ? distances.get(key(cell.row, cell.col)) : undefined;
    if (cells !== undefined && cells > bestCells && cells <= RACE_CELLS.max) { best = cell; bestCells = cells; }
  }
  if (!best) return false;
  const button = BackgroundObject.createVariant('race_button', best.col * cs, best.row * cs);
  button.kind = 'switch';
  button.puzzleSignal = true;
  button.structural = true;
  setTriggerVisual(button, false);
  backgroundObjects.push(button);
  entry.button = button;
  entry.buttonRow = best.row;
  entry.buttonCol = best.col;
  return true;
}

// BFS path length (cells, 4-connected) from `from` to every open cell, over
// the collision map and solid objects.
function pathDistances(collisionMap, backgroundObjects, from, rows, cols, ignore = null) {
  const cs = GRID.CELL_SIZE;
  const solid = new Set(backgroundObjects
    .filter(o => o !== ignore && !o.destroyed && o.data?.solid)
    .map(o => key(Math.round(o.position.y / cs), Math.round(o.position.x / cs))));
  const dist = new Map([[key(from.row, from.col), 0]]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift();
    const d = dist.get(key(cur.row, cur.col));
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const row = cur.row + dr, col = cur.col + dc;
      if (row < 0 || col < 0 || row >= rows || col >= cols) continue;
      const k = key(row, col);
      if (dist.has(k) || collisionMap[row]?.[col] || solid.has(k)) continue;
      dist.set(k, d + 1);
      queue.push({ row, col });
    }
  }
  return dist;
}

function openDoor(entry, collisionMap, backgroundObjects) {
  const i = backgroundObjects.indexOf(entry.door);
  if (i >= 0) backgroundObjects.splice(i, 1);
  collisionMap[entry.doorRow][entry.doorCol] = false;
  entry.doorOpen = true;
}

function shutDoor(entry, collisionMap, backgroundObjects) {
  if (!backgroundObjects.includes(entry.door)) backgroundObjects.push(entry.door);
  collisionMap[entry.doorRow][entry.doorCol] = true;
  entry.doorOpen = false;
}

function paint(obj, { char, color }) {
  obj.char = char;
  obj.color = color;
  obj.animationChar = char;
  obj.animationColor = color;
}

function inPocket(entry, player) {
  const cs = GRID.CELL_SIZE;
  const { minRow, maxRow, minCol, maxCol } = entry.pocket;
  return player.position.x + player.width > minCol * cs && player.position.x < (maxCol + 1) * cs
    && player.position.y + player.height > minRow * cs && player.position.y < (maxRow + 1) * cs;
}

/**
 * Advance the floor's Hero Cache. Returns the cells to flash this frame (a
 * door opening, a prize lost or blessed), for DungeonPuzzleSystem's effect.
 */
export function updateHeroCaches(game, floor, dt) {
  const entry = floor.heroCache;
  const flashes = [];
  if (!entry || entry.taken || entry.lost) return flashes;
  const player = game.player;
  const cs = GRID.CELL_SIZE;

  if (entry.button && !entry.doorOpen && readTrigger(entry.button, dt, player)) {
    const doorway = doorwayCell(entry);
    const cells = pathDistances(floor.collisionMap, floor.backgroundObjects, doorway,
      floor.gridRows, floor.gridCols, entry.button);
    const run = cells.get(key(entry.buttonRow, entry.buttonCol)) ?? RACE_CELLS.max;
    entry.raceTimer = ((run + RACE_ENTRY_CELLS) * cs) / RACE_SPEED + RACE_GRACE;
    openDoor(entry, floor.collisionMap, floor.backgroundObjects);
    setTriggerVisual(entry.button, true);
    game.renderer?.markBackgroundDirty?.();
    game.audioSystem?.playSFX?.('dungeon_key_use');
    flashes.push({ row: entry.doorRow, col: entry.doorCol });
  } else if (entry.button && entry.doorOpen) {
    entry.raceTimer -= dt;
    if (entry.raceTimer <= 0 && !inPocket(entry, player)) {
      shutDoor(entry, floor.collisionMap, floor.backgroundObjects);
      setTriggerVisual(entry.button, false);
      entry.button.glitterHit = false;
      game.renderer?.markBackgroundDirty?.();
    }
  }

  if (entry.prize ? !game.items.includes(entry.prize) : taking(entry, player)) {
    entry.taken = true;
    if (entry.blessing) grantBlessing(game, entry, floor);
    for (const eye of entry.eyes) paint(eye, EYE_RESTING);
    if (entry.blessing) flashes.push({ row: entry.row, col: entry.col });
    return flashes;
  }

  // A cloud laid across an eye's gaze (smoke, steam, pollen) hides the
  // player from it: any hero's way past a watched cache (WatcherEye.sees).
  const clouds = entry.eyes.length ? eyeClouds(game) : null;
  if (entry.eyes.length && entry.eyes.some(eye => sees(eye, player, { cells: entry.sentry.cells, seesRolls: true, clouds }))) {
    entry.eyeWatch += dt;
    if (entry.eyeWatch >= entry.sentry.react) {
      loseCache(game, entry, floor);
      flashes.push({ row: entry.row, col: entry.col });
    }
  } else {
    entry.eyeWatch = 0;
  }
  return flashes;
}

function taking(entry, player) {
  const cs = GRID.CELL_SIZE;
  const dx = (player.position.x + player.width / 2) - (entry.col * cs + cs / 2);
  const dy = (player.position.y + player.height / 2) - (entry.row * cs + cs / 2);
  return dx * dx + dy * dy <= BLESSING_REACH * BLESSING_REACH || overlapsCell(player, entry.col * cs, entry.row * cs);
}

// Seen: the prize is gone, the eyes cry out, and the floor comes for the
// place the player was seen.
function loseCache(game, entry, floor) {
  entry.lost = true;
  if (entry.prize) {
    for (const list of [game.items, floor.items]) {
      const i = list?.indexOf(entry.prize) ?? -1;
      if (i >= 0) list.splice(i, 1);
    }
    game.physicsSystem?.removeEntity?.(entry.prize);
  }
  if (entry.blessing) {
    const i = floor.backgroundObjects.indexOf(entry.blessing);
    if (i >= 0) floor.backgroundObjects.splice(i, 1);
  }
  for (const eye of entry.eyes) paint(eye, EYE_ALARM);
  raiseAlarm(game, floor);
  game.renderer?.markBackgroundDirty?.();
}

/** Every enemy on the floor is drawn to where the player stands, and sleepers wake. */
export function raiseAlarm(game, floor) {
  const at = { x: game.player.position.x, y: game.player.position.y };
  for (const enemy of floor.enemies ?? []) {
    if (enemy.hp <= 0) continue;
    enemy.stateMachine?.noteAlarm();
    enemy.lastKnownPosition = { x: at.x, y: at.y };
    enemy.aggroMemoryActive = true;
    enemy.memoryMoveDelayTimer = 0;
    enemy.memoryChaseTimer = 5.0;
    enemy.currentDirection = { x: 0, y: 0 };
  }
}

// A Cache Blessing: +1 max HP (healed to full) and +1 armor or +1 damage,
// whichever this run's caches have given less of, for the rest of the run.
function grantBlessing(game, entry, floor) {
  const player = game.player;
  const i = floor.backgroundObjects.indexOf(entry.blessing);
  if (i >= 0) floor.backgroundObjects.splice(i, 1);
  player.maxHp += 1;
  player.hp = Math.max(player.hp, player.maxHp); // to full, keeping any Overheal
  const armor = player.cacheArmorBonus <= player.cacheDamageBonus;
  if (armor) {
    player.cacheArmorBonus += 1;
    // defense is rebuilt on every equip (EquipmentEffectsSystem), which folds
    // the bonus back in; written straight to defense it would not last.
    game.inventorySystem?.applyEquipmentEffectsToPlayer(player);
  } else {
    player.cacheDamageBonus += 1;
  }
  game.audioSystem?.playSFX?.('fairy_pickup');
  game.menuSystem?.showPickupMessage?.(armor ? '+1 MAX HP +1 ARMOR' : '+1 MAX HP +1 DAMAGE');
  game.menuSystem?.updateUI?.();
  game.renderer?.markBackgroundDirty?.();
}
