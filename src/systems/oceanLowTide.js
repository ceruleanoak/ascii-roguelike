/**
 * The cyan Ocean's Low Tide — OceanSystem's cyan-zone weather.
 *
 * Out past the reef, beyond the outermost sea stack, a Chest lies under the
 * deep. From above it is only a Sunken Glint's twinkle; through Goggles it
 * shows, and a swimmer wearing them can bring up what it holds
 * (SunkenGlintSystem). The other way is to wait. A player who stands still long
 * enough (Cyan: the world reveals itself to the patient) watches the sea go
 * out:
 *   high     — the sea as it always is. Standing on one cell for STILL_SECONDS
 *              starts the ebb; any step starts the count again.
 *   ebbing   — the shallows bare to wet sand from the shore out, then a
 *              sandbar rises from the land along the reef to the Chest,
 *              which stands bare last of all. The waves fall silent. Slower than the red Ocean's pull-back,
 *              which is a warning; this is the reward for waiting.
 *   low      — the sandbar holds for LOW_SECONDS.
 *   flooding — the waves come back first, then the sea, outermost first: a
 *              player still out at the Chest is cut off and swims home
 *              through deep water, on the ordinary drowning clock.
 * Then high again; the cycle repeats for whoever waits again.
 *
 * State lives on the room (`room.oceanLowTide`), so it dies with the room.
 */

import { GRID } from '../game/GameConfig.js';
import { AFFINITY_POOLS } from '../data/items.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import { walkableFromMainland } from './oceanShape.js';
import { WET_SAND_COLOR } from './oceanTide.js';

const C = GRID.CELL_SIZE;
const FIRST = 1, LAST = GRID.COLS - 2;   // interior columns (and rows)
const EAST_EXIT_ROWS = [12, 18];         // the Pearl pedestal's east exit (oceanShape)

const STILL_SECONDS = 7;                 // standing still before the sea goes out
const EBB_SECONDS = 5;                   // the sea going out (the red pull-back is 2.5s)
const SHALLOWS_SHARE = 0.3;              // of the ebb, spent baring the shallows
const LOW_SECONDS = 18;                  // the sandbar stands this long
const FLOOD_SECONDS = 3;                 // the sea coming back in
const WIDEN_CHANCE = 0.35;               // per sandbar cell, a second cell beside it

const cellOf = (o) => ({ col: Math.round(o.position.x / C), row: Math.round(o.position.y / C) });
const key = (col, row) => `${col},${row}`;
const interior = (col, row) => col >= FIRST && row >= FIRST && col <= LAST && row <= LAST;
const inEastExit = (col, row) => col >= LAST - 3 && row >= EAST_EXIT_ROWS[0] && row <= EAST_EXIT_ROWS[1];

// What a cyan Chest holds: one crafted thing from the Frozen Peaks' own pool
// (weapons, armor, traps — never a bare ingredient).
function rollCyanItem() {
  const pool = AFFINITY_POOLS.ice;
  const items = [];
  for (const category of ['weapons', 'armor', 'traps']) {
    for (const chars of Object.values(pool[category] ?? {})) items.push(...chars);
  }
  return items.length ? items[Math.floor(Math.random() * items.length)] : null;
}

// Set the cyan Ocean's Chest out past the reef and lay out the sandbar that
// will reach it. Called once at generation (roomFeatures.generateOceanTerrain).
// A coast whose reef leaves no open sea beyond it, or no way back to land,
// has no Low Tide.
export function seedOceanLowTide(room) {
  const shape = room.oceanShape;
  if (!shape || room.zone !== 'cyan' || !shape.reef?.length) return;
  const contents = rollCyanItem();
  if (!contents) return;

  const deep = new Map();
  for (const o of room.backgroundObjects) {
    if (o.deepWater && !o.destroyed) {
      const { col, row } = cellOf(o);
      deep.set(key(col, row), o);
    }
  }
  const islet = chestCell(shape.reef, deep);
  if (!islet) return;
  const path = sandbarPath(room, shape.reef, deep, islet);
  if (!path) return;

  // The Chest, under the deep beside the last stack.
  const water = deep.get(key(islet.col, islet.row));
  water.sunkenGlint = true;
  water.sunkenChest = true;
  water.sunkenContents = contents;

  // The cells that bare, each with the moment (0-1 of the ebb) it goes.
  const cells = [{ col: islet.col, row: islet.row, at: 1 }]; // the Chest's own, last
  const { shore, shallowTo } = shape;
  for (let row = FIRST; row <= LAST; row++) {
    const width = shallowTo[row] - shore[row];
    for (let col = shore[row]; col < shallowTo[row]; col++) {
      cells.push({ col, row, at: SHALLOWS_SHARE * ((col - shore[row] + Math.random() * 0.6) / Math.max(1, width)) });
    }
  }
  const taken = new Set(path.map(p => key(p.col, p.row)));
  const reef = new Set(shape.reef.map(s => key(s.col, s.row)));
  path.forEach((p, i) => {
    const at = SHALLOWS_SHARE + (1 - SHALLOWS_SHARE) * (i / path.length);
    cells.push({ col: p.col, row: p.row, at });
    if (Math.random() >= WIDEN_CHANCE) return;
    // A bar is never a ruled line: now and then it runs a cell wider.
    const side = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .map(([dc, dr]) => ({ col: p.col + dc, row: p.row + dr }))
      .filter(n => deep.has(key(n.col, n.row)) && !taken.has(key(n.col, n.row))
        && !reef.has(key(n.col, n.row)) && !(n.col === islet.col && n.row === islet.row));
    if (side.length === 0) return;
    const n = side[Math.floor(Math.random() * side.length)];
    taken.add(key(n.col, n.row));
    cells.push({ col: n.col, row: n.row, at });
  });

  room.oceanLowTide = {
    phase: 'high',
    timer: 0,
    still: 0,
    lastCell: null,
    cells,          // { col, row, at, water, sand } — water/sand set while bared
                    // (on the Chest's cell `sand` is the Chest, until it's emptied)
  };
}

// The Chest's cell: open deep sea just past the outermost stack, carrying on
// the reef's line outward (east, then along its drift), never in the east exit.
function chestCell(reef, deep) {
  const outer = reef[reef.length - 1];
  const prev = reef.length > 1 ? reef[reef.length - 2] : null;
  const drift = prev ? Math.sign(outer.row - prev.row) || 1 : 1;
  const candidates = [
    { col: outer.col + 1, row: outer.row + drift },
    { col: outer.col + 1, row: outer.row },
    { col: outer.col, row: outer.row + drift },
    { col: outer.col - 1, row: outer.row + drift },
  ];
  const open = candidates.filter(c => interior(c.col, c.row) && !inEastExit(c.col, c.row)
    && deep.has(key(c.col, c.row)));
  // Out at sea, not pressed into the room's wall or corner, where it can be.
  const offEdge = (c) => c.col > FIRST && c.col < LAST && c.row > FIRST && c.row < LAST;
  return open.find(offEdge) ?? open[0] ?? null;
}

// The sandbar: the cheapest run of deep-water cells from the Chest back to
// walkable land, kept to the reef's side (a cell touching a stack costs
// least). Returned land end first, the Chest's own cell left out.
function sandbarPath(room, reef, deep, islet) {
  const land = walkableFromMainland(room);
  const nearReef = (col, row) => reef.some(s => Math.abs(s.col - col) <= 1 && Math.abs(s.row - row) <= 1);
  const touchesLand = (col, row) => [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .some(([dc, dr]) => land.has(key(col + dc, row + dr)));
  const start = key(islet.col, islet.row);
  const cost = new Map([[start, 0]]);
  const from = new Map();
  const open = [{ col: islet.col, row: islet.row, d: 0 }];
  while (open.length) {
    open.sort((a, b) => a.d - b.d);
    const cur = open.shift();
    const k = key(cur.col, cur.row);
    if (cur.d > cost.get(k)) continue;
    if (k !== start && touchesLand(cur.col, cur.row)) {
      const path = [];
      for (let at = k; at !== start; at = from.get(at)) {
        const [col, row] = at.split(',').map(Number);
        path.push({ col, row });
      }
      return path;   // land end first
    }
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const col = cur.col + dc, row = cur.row + dr, nk = key(col, row);
      if (!deep.has(nk) || inEastExit(col, row)) continue;
      const d = cur.d + (nearReef(col, row) ? 1 : 3);
      if (d >= (cost.get(nk) ?? Infinity)) continue;
      cost.set(nk, d);
      from.set(nk, k);
      open.push({ col, row, d });
    }
  }
  return null;
}

/** True while the sea is out: no ambient wave sound. */
export function lowTideHushed(lowTide) {
  return lowTide.phase === 'ebbing' || lowTide.phase === 'low';
}

export function updateOceanLowTide(game, room, lowTide, dt) {
  switch (lowTide.phase) {
    case 'high': {
      const cell = game.player?.getGridPosition();
      if (!cell) return;
      const same = lowTide.lastCell && cell.x === lowTide.lastCell.x && cell.y === lowTide.lastCell.y;
      lowTide.still = same ? lowTide.still + dt : 0;
      lowTide.lastCell = cell;
      if (lowTide.still >= STILL_SECONDS) {
        lowTide.phase = 'ebbing';
        game.audioSystem?.playSFX?.('wave_recede');
        lowTide.timer = 0;
      }
      break;
    }
    case 'ebbing':
      lowTide.timer += dt;
      bare(room, lowTide, lowTide.timer / EBB_SECONDS);
      if (lowTide.timer >= EBB_SECONDS) {
        lowTide.phase = 'low';
        lowTide.timer = 0;
      }
      break;
    case 'low':
      lowTide.timer += dt;
      if (lowTide.timer >= LOW_SECONDS) {
        lowTide.phase = 'flooding';
        lowTide.timer = 0;
      }
      break;
    case 'flooding':
      lowTide.timer += dt;
      // Outermost first: the reverse of the ebb's order.
      refill(room, lowTide, 1 - lowTide.timer / FLOOD_SECONDS);
      if (lowTide.timer >= FLOOD_SECONDS) {
        lowTide.phase = 'high';
        lowTide.still = 0;
        lowTide.lastCell = null;
      }
      break;
  }
}

// Every cell whose moment has come (at <= t) turns from its water to wet sand.
function bare(room, lowTide, t) {
  const objs = room.backgroundObjects;
  let changed = false;
  for (const cell of lowTide.cells) {
    if (cell.sand || cell.at > t) continue;
    const water = objs.find(o => !o.destroyed && o.char === '~'
      && Math.round(o.position.x / C) === cell.col && Math.round(o.position.y / C) === cell.row);
    if (!water) continue;
    const sand = water.sunkenChest && water.sunkenGlint ? baredChest(water) : wetSand(cell);
    objs.splice(objs.indexOf(water), 1, sand);
    cell.water = water;
    cell.sand = sand;
    changed = true;
  }
  if (changed) room.backgroundRepaint = true;
}

function wetSand(cell) {
  const sand = new BackgroundObject('.', cell.col * C, cell.row * C);
  sand.color = WET_SAND_COLOR;
  sand.animationColor = WET_SAND_COLOR;
  return sand;
}

// The sunken Chest with the sea gone from over it: an ordinary Chest to break.
function baredChest(water) {
  const chest = new BackgroundObject('⊞', water.position.x, water.position.y);
  chest.chestContents = water.sunkenContents;
  return chest;
}

// Every bared cell whose moment is past (at >= t) takes its water back.
function refill(room, lowTide, t) {
  const objs = room.backgroundObjects;
  let changed = false;
  for (const cell of lowTide.cells) {
    if (!cell.sand || cell.at < t) continue;
    const i = objs.indexOf(cell.sand);
    // A Chest broken open while bare has nothing left to hide under the water.
    if (cell.water.sunkenChest && (i < 0 || cell.sand.destroyed || cell.sand.destroyAfterAnimation)) {
      cell.water.sunkenGlint = false;
    }
    if (i >= 0) objs.splice(i, 1, cell.water);
    else objs.push(cell.water);
    cell.sand = null;
    cell.water = null;
    changed = true;
  }
  if (changed) room.backgroundRepaint = true;
}
