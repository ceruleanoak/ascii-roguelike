/**
 * The red Ocean's Tidal Wave — OceanSystem's red-zone weather.
 *
 * One cycle, over and over while the player is in the room:
 *   calm     — the sea as it always is.
 *   ebb      — the sea pulls back: the water nearest the shore bares to wet
 *              sand, a column at a time, and the waves fall silent. This is
 *              the whole warning.
 *   surge    — the wave comes in from the east edge and runs the width of the
 *              room. The sand it bared fills back in as the front reaches
 *              it, the outermost column first. Whatever it reaches is
 *              carried west at its speed, and slams into the first wall or
 *              rock it meets (the west wall, if nothing else). The land and
 *              the shallows it crosses go under deep water.
 *   backwash — the flood drains from the west back toward the sea along a
 *              ragged edge (each row's edge wanders, each cell a little
 *              more), pulling whatever stands in it east as it goes, out
 *              across the shallows to the deep sea. Deep
 *              water drowns on the ordinary wet-pip clock, so the slam is
 *              not the end of it.
 *
 * Shelter: a rock (any solid object) or wall breaks the wave. The few cells
 * in its lee, west of it in the same row, are never reached and never
 * flooded. The headland's rampart is one long shelter.
 *
 * State lives on the room (`room.oceanTide`), so it dies with the room.
 */

import { GRID } from '../game/GameConfig.js';
import { DEATH_CAUSES } from '../data/deathCauses.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import { bodyInExitLane } from './ExitSystem.js';

const C = GRID.CELL_SIZE;
const FIRST = 1, LAST = GRID.COLS - 2;   // interior columns (and rows)

const FIRST_CALM = 10;                   // s before the first wave
const CALM = [16, 22];                   // s between waves
const EBB_SECONDS = 2.5;                 // the warning
const EBB_COLS = 4;                      // how far the sea pulls back
const WAVE_SPEED = 12 * C;               // px/s, east edge to west wall in ~2.3s
const LEE_CELLS = 3;                     // shelter behind a rock, in cells
const SLAM_DAMAGE = 2;
const DRAIN_DELAY = 1.5;                 // s the flood stands before it drains
const DRAIN_SPEED = 2.5;                 // columns/s, west to east
const BACKWASH_SPEED = 3 * C;            // px/s pull east on whatever stands in it; outruns the
                                         // draining edge (DRAIN_SPEED) so a body rides it out to sea
const DRAIN_WANDER = 1.6;                // columns the draining edge wanders, row to row
const DRAIN_JITTER = 1.4;                // and each cell on its own

export const WET_SAND_COLOR = '#6f6450';  // also the cyan Low Tide's bared sea
const SPRAY_CHARS = ['~', "'", '.', 'o', ','];
const SPRAY_COLORS = ['#e8f4ff', '#9fd0ff', '#5f9fdf'];

const cellOf = (o) => ({ col: Math.round(o.position.x / C), row: Math.round(o.position.y / C) });
const key = (col, row) => `${col},${row}`;
const randIn = ([lo, hi]) => lo + Math.random() * (hi - lo);

// Turn the red Ocean's tide on. Called once at generation
// (roomFeatures.generateOceanTerrain).
export function seedOceanTide(room) {
  if (!room.oceanShape || room.zone !== 'red') return;
  room.oceanTide = {
    phase: 'calm',
    timer: FIRST_CALM,
    ebb: [],              // { water, sand, col, row, step } — the bared shore
    front: 0,             // surge: px of the wave's leading (west) edge
    blocked: new Set(),   // surge: cells holding a wall or a solid object
    lee: new Set(),       // surge: cells sheltered behind one
    wet: new Set(),       // surge: cells already holding water
    flooded: new Set(),   // surge: columns the wave has already flooded
    flood: [],            // { obj, cell, at } — the deep water left on the land;
                          //   it drains once drainCol passes `at`
    drainEdge: [],        // surge: per row, how far the draining edge lags
    caught: new Set(),    // entities the wave is carrying
    slammed: new Set(),   // entities it has already thrown against something
    sprayed: new Set(),   // cells whose break has already thrown spray
    drainCol: FIRST,
  };
}

/** True while the sea is bared or the wave is coming: no ambient wave sound. */
export function tideHushed(tide) {
  return tide.phase === 'ebb' || tide.phase === 'surge';
}

/** The surge's draw state, for TidalWaveDraw: null outside the surge. */
export function surgeFront(tide) {
  if (tide.phase !== 'surge') return null;
  return { front: tide.front, blocked: tide.blocked, lee: tide.lee };
}

export function updateOceanTide(game, room, tide, dt) {
  tide.timer -= dt;
  switch (tide.phase) {
    case 'calm':
      if (tide.timer <= 0) startEbb(game, room, tide);
      break;
    case 'ebb':
      bareShore(game, room, tide);
      if (tide.timer <= 0) startSurge(game, room, tide);
      break;
    case 'surge':
      runSurge(game, room, tide, dt);
      break;
    case 'backwash':
      runBackwash(game, room, tide, dt);
      break;
  }
}

// ── ebb ──────────────────────────────────────────────────────────────────

function startEbb(game, room, tide) {
  const { shore } = room.oceanShape;
  const water = new Map();
  for (const o of room.backgroundObjects) {
    if (o.char === '~' && !o.destroyed) {
      const { col, row } = cellOf(o);
      water.set(key(col, row), o);
    }
  }
  tide.ebb = [];
  for (let row = FIRST; row <= LAST; row++) {
    for (let step = 0; step < EBB_COLS; step++) {
      const col = shore[row] + step;
      const w = water.get(key(col, row));
      if (w) tide.ebb.push({ water: w, sand: null, col, row, step });
    }
  }
  tide.phase = 'ebb';
  game.audioSystem?.playSFX?.('wave_recede');
  tide.timer = EBB_SECONDS;
}

// The water nearest the shore goes first, then the next column out.
function bareShore(game, room, tide) {
  const elapsed = EBB_SECONDS - tide.timer;
  const perStep = (EBB_SECONDS * 0.8) / EBB_COLS;
  let changed = false;
  for (const cell of tide.ebb) {
    if (cell.sand || elapsed < cell.step * perStep) continue;
    const i = room.backgroundObjects.indexOf(cell.water);
    if (i < 0) continue;
    const sand = new BackgroundObject('.', cell.col * C, cell.row * C);
    sand.color = WET_SAND_COLOR;
    sand.animationColor = WET_SAND_COLOR;
    room.backgroundObjects.splice(i, 1, sand);
    cell.sand = sand;
    changed = true;
  }
  if (changed) room.backgroundRepaint = true;
}

// ── surge ────────────────────────────────────────────────────────────────

function startSurge(game, room, tide) {
  tide.blocked.clear(); tide.lee.clear(); tide.wet.clear();
  tide.flooded.clear(); tide.caught.clear(); tide.slammed.clear(); tide.sprayed.clear();
  const map = room.collisionMap;
  for (let row = FIRST; row <= LAST; row++) {
    for (let col = FIRST; col <= LAST; col++) if (map?.[row]?.[col]) tide.blocked.add(key(col, row));
  }
  for (const o of room.backgroundObjects) {
    if (o.destroyed) continue;
    const { col, row } = cellOf(o);
    if (o.isWater?.()) tide.wet.add(key(col, row));
    else if (isSolid(o)) tide.blocked.add(key(col, row));
  }
  // Each blocker shades the cells west of it, up to the next blocker.
  for (const k of tide.blocked) {
    const [col, row] = k.split(',').map(Number);
    for (let c = col - 1; c >= Math.max(FIRST, col - LEE_CELLS); c--) {
      if (tide.blocked.has(key(c, row))) break;
      tide.lee.add(key(c, row));
    }
  }
  // The draining edge: two slow swells down the rows, so it reads as water
  // running off, never a ruled line.
  const p1 = Math.random() * Math.PI * 2, p2 = Math.random() * Math.PI * 2;
  tide.drainEdge = [];
  for (let row = 0; row < GRID.ROWS; row++) {
    tide.drainEdge.push(DRAIN_WANDER * (0.65 * Math.sin(row * 0.35 + p1) + 0.35 * Math.sin(row * 0.9 + p2)));
  }
  tide.front = (GRID.COLS - 1) * C;
  tide.phase = 'surge';
  game.audioSystem?.playSFX?.('wave_3');
}

function isSolid(o) {
  const d = o.data;
  if (!d || typeof d.slowing === 'number') return false;
  return !!(d.solid || d.bulletInteraction === 'block' || d.bulletInteraction === 'interact-preserve');
}

function runSurge(game, room, tide, dt) {
  tide.front = Math.max(FIRST * C, tide.front - WAVE_SPEED * dt);
  const frontCol = Math.floor(tide.front / C);
  refillShore(room, tide);
  // The land behind the front goes under; a break throws spray.
  for (let col = LAST; col >= frontCol; col--) {
    if (tide.flooded.has(col)) continue;
    tide.flooded.add(col);
    for (let row = FIRST; row <= LAST; row++) floodCell(game, room, tide, col, row);
  }
  for (const entity of tideBodies(game)) carry(game, room, tide, entity, dt);
  if (tide.front <= FIRST * C) {
    crashOnWestWall(game);
    tide.caught.clear();
    tide.phase = 'backwash';
    tide.timer = DRAIN_DELAY;
    tide.drainCol = FIRST;
  }
}

// The bared sand fills back in as the front reaches it: the ebb reversed,
// outermost column first.
function refillShore(room, tide) {
  if (tide.ebb.length === 0) return;
  tide.ebb = tide.ebb.filter(cell => {
    if (cell.col * C < tide.front) return true;
    if (cell.sand) {
      const i = room.backgroundObjects.indexOf(cell.sand);
      if (i >= 0) room.backgroundObjects.splice(i, 1, cell.water);
      room.backgroundRepaint = true;
    }
    return false;
  });
}

function floodCell(game, room, tide, col, row) {
  const k = key(col, row);
  if (tide.blocked.has(k)) {
    // The wave breaks on the rock's face.
    if (!tide.lee.has(key(col + 1, row)) && !tide.blocked.has(key(col + 1, row)) && !tide.sprayed.has(k)) {
      tide.sprayed.add(k);
      spray(game, (col + 1) * C, row * C + C / 2, 4);
    }
    return;
  }
  if (tide.lee.has(k)) return;
  const { shore, shallowTo } = room.oceanShape;
  if (col >= shallowTo[row]) return;                     // the deep sea itself
  // Inland pools stay as they are; the shallows go under too, so the
  // backwash carries a body across them all the way out to the deep water.
  // The deep '~' lies over the shallow tile and the drain lifts it off again.
  if (col < shore[row] && tide.wet.has(k)) return;
  const obj = new BackgroundObject('~', col * C, row * C, { deepWater: true });
  room.backgroundObjects.push(obj);
  tide.flood.push({ obj, cell: key(col, row), at: col + tide.drainEdge[row] + Math.random() * DRAIN_JITTER });
}

// Whatever the wave can move: the player and every living, ordinary enemy.
function tideBodies(game) {
  const bodies = game.player ? [game.player] : [];
  for (const e of game._activeEnemies()) {
    if (e.hp > 0 && !e.collapsed && !e.isBossEntity) bodies.push(e);
  }
  return bodies;
}

const centreCell = (e) => ({
  col: Math.floor((e.position.x + C / 2) / C),
  row: Math.floor((e.position.y + C / 2) / C),
});

function carry(game, room, tide, entity, dt) {
  if (tide.slammed.has(entity)) return;
  if (!tide.caught.has(entity)) {
    if (entity.position.x + C / 2 < tide.front) return;
    const { col, row } = centreCell(entity);
    if (tide.lee.has(key(col, row)) || tide.blocked.has(key(col, row))) return;
    tide.caught.add(entity);
  }
  const newX = entity.position.x - WAVE_SPEED * dt;
  const hit = game.physicsSystem.checkCollision(entity, newX, entity.position.y,
    game._activeBackgroundObjects(), room);
  // The wave throws a body against the wall, never out of the room: an exit's
  // lane (which warps whoever enters it) stops it the way a wall would.
  const w = entity.width || C, h = entity.height || C;
  if (hit.x || newX < FIRST * C || bodyInExitLane(newX, entity.position.y, w, h)) {
    tide.caught.delete(entity);
    tide.slammed.add(entity);
    slam(game, entity);
  } else {
    entity.position.x = newX;
  }
}

function slam(game, entity) {
  const x = entity.position.x, y = entity.position.y + C / 2;
  spray(game, x, y, 10);
  game.renderController?.screenShake.trigger(entity === game.player ? 6 : 2, 0.25);
  if (entity === game.player) {
    const result = entity.takeDamage(SLAM_DAMAGE, { cause: DEATH_CAUSES.tidalWave });
    if (result !== false) game.combatSystem.createDamageNumber(SLAM_DAMAGE, entity.position.x, entity.position.y, '#ff4444');
  } else if (entity.takeDamage(SLAM_DAMAGE, null, { impact: 'tidalWave' }) !== false) {
    game.combatSystem.createDamageNumber(SLAM_DAMAGE, entity.position.x, entity.position.y, '#ff4444');
  }
}

function crashOnWestWall(game) {
  for (let row = FIRST; row <= LAST; row++) spray(game, FIRST * C, row * C + C / 2, 3);
  game.renderController?.screenShake.trigger(5, 0.4);
  game.audioSystem?.playSFX?.('tidal_wave_crash', 0.9);
}

// Spray thrown back east off whatever the wave struck.
function spray(game, x, y, count) {
  for (let i = 0; i < count; i++) {
    const angle = -Math.PI / 2 + (Math.random() - 0.3) * Math.PI * 0.9;
    const speed = 40 + Math.random() * 70;
    const life = 0.4 + Math.random() * 0.5;
    game.particles.push({
      x: x + Math.random() * 4,
      y: y + (Math.random() - 0.5) * C,
      vx: Math.abs(Math.cos(angle)) * speed,
      vy: Math.sin(angle) * speed,
      gravity: 160,
      life,
      maxLife: life,
      char: SPRAY_CHARS[Math.floor(Math.random() * SPRAY_CHARS.length)],
      color: SPRAY_COLORS[Math.floor(Math.random() * SPRAY_COLORS.length)],
      hutPlane: false,
    });
  }
}

// ── backwash ─────────────────────────────────────────────────────────────

function runBackwash(game, room, tide, dt) {
  if (tide.timer <= 0) tide.drainCol += DRAIN_SPEED * dt;
  const before = tide.flood.length;
  tide.flood = tide.flood.filter(({ obj, at }) => {
    if (at >= tide.drainCol && !obj.destroyed) return true;
    const i = room.backgroundObjects.indexOf(obj);
    if (i >= 0) room.backgroundObjects.splice(i, 1);
    return false;
  });
  if (tide.flood.length !== before) room.backgroundRepaint = true;

  // What stands in the flood is pulled back toward the sea.
  if (tide.flood.length > 0) {
    const flooded = new Set(tide.flood.map(({ obj }) => {
      const { col, row } = cellOf(obj);
      return key(col, row);
    }));
    for (const entity of tideBodies(game)) {
      const { col, row } = centreCell(entity);
      if (!flooded.has(key(col, row))) continue;
      const newX = entity.position.x + BACKWASH_SPEED * dt;
      const hit = game.physicsSystem.checkCollision(entity, newX, entity.position.y,
        game._activeBackgroundObjects(), room);
      if (!hit.x) entity.position.x = newX;
    }
    return;
  }
  tide.phase = 'calm';
  tide.timer = randIn(CALM);
}
