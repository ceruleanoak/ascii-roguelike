import { GRID } from '../game/GameConfig.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import { DEATH_CAUSES } from '../data/deathCauses.js';
import { planeOf, objectOnPlane, isInteriorActive, PLANE_TUNNEL } from './PlaneSystem.js';
import {
  isUndergroundClearing, isUndergroundLanding, isCavePool, isSealedAlcove,
  isTroglodyteNook, isBombableClosed, isRampClearance,
} from './undergroundLayout.js';

/**
 * CaveInSystem — the red U room's Cave-ins (claudedocs/underground-redesign-plan.md,
 * "Red: Raider / React").
 *
 * While the player is in a red Underground's cave, the roof comes down from
 * time to time near them, and sooner after a loud event (a bomb, a hammer
 * knocking a rock loose, a rolling rock striking stone: `rumble()`).
 *
 *   1. Tell: dust and pebbles fall on the cells about to collapse, for
 *      TELL_TIME seconds (the reaction-window baseline: ~0.7 s of visible tell).
 *   2. Collapse: whatever stands in those cells is hurt, and the empty ones
 *      fill with Cave-in Rubble, so the cave changes shape during the visit.
 *      Rubble is bombable, and a rolling rock breaks it as it breaks anything
 *      a bomb breaks.
 *   3. Then 1 or 2 rocks drop loose and roll off down the longest open run
 *      from the collapse (BoulderSystem.dropCaveRock).
 *
 * Connectivity guard: a cell fills only if every Ramp landing still reaches
 * the Hub on the cave plane afterwards. A cell that would cut the cave falls
 * through as an opening instead: a Cave Wall beside it gives way, so the
 * cave still reshapes and never traps the player. Clearings, landings, Ramps,
 * the Hub's centre and the reserved places (Cave Pool, Sealed Alcove, the nook, the pocket
 * behind the Bombable rocks) are never targets, and an opening never breaks
 * into the Alcove or the closed-off pocket.
 *
 * All state is the current room's: a new room drops it (as BoulderSystem
 * does), so nothing here outlives the room it fell in.
 */

const CS = GRID.CELL_SIZE;

// Seconds between Cave-ins while the player is in the cave.
const INTERVAL_MIN = 9;
const INTERVAL_MAX = 15;
// A loud event takes this many seconds off the wait (never below RUMBLE_FLOOR).
const RUMBLE_SECONDS = 4;
const RUMBLE_FLOOR = 1.2;
// The tell: real seconds of falling dust before the roof comes down.
const TELL_TIME = 0.8;
// Where it falls: an open cell this many cells from the player.
const TARGET_MIN_DIST = 1;
const TARGET_MAX_DIST = 5;
// Cells in one Cave-in: the target and up to this many open neighbours.
const EXTRA_CELLS_MAX = 2;
const DAMAGE = 3;
const ROCKS_MIN = 1;
const ROCKS_MAX = 2;

const DUST_CHARS = ['.', ',', "'", '`'];
const DUST_COLOR = '#8a7a66';
const PEBBLE_CHAR = 'o';

const key = (c, r) => `${c},${r}`;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export class CaveInSystem {
  constructor(game) {
    this.game = game;
    this._room = null;
    this.timer = 0;
    this.tells = [];   // { cells: [{col,row}], timer }
  }

  update(deltaTime) {
    const game = this.game;
    const room = game.currentRoom;
    if (room !== this._room) {
      this._room = room;
      this.tells = [];
      this.timer = this._nextInterval();
    }
    if (!this._active()) return;

    this.timer -= deltaTime;
    if (this.timer <= 0) {
      this.timer = this._nextInterval();
      this._startTell();
    }

    for (let i = this.tells.length - 1; i >= 0; i--) {
      const tell = this.tells[i];
      tell.timer -= deltaTime;
      if (tell.timer <= 0) {
        this.tells.splice(i, 1);
        this._collapse(tell.cells);
      }
    }
  }

  /** A red Underground, with the player down in its cave. */
  _active() {
    const game = this.game;
    const room = game.currentRoom;
    if (!room?.underground || room.zone !== 'red') return false;
    if (isInteriorActive(game)) return false;
    return planeOf(game.player) === PLANE_TUNNEL;
  }

  /**
   * A loud event in the cave (bomb, hammer strike, rolling-rock impact): the
   * next Cave-in comes sooner. Called from wherever the noise is made; a
   * no-op outside a red Underground's cave.
   */
  rumble() {
    if (!this._active()) return;
    this.timer = Math.max(RUMBLE_FLOOR, this.timer - RUMBLE_SECONDS);
  }

  _nextInterval() {
    return INTERVAL_MIN + Math.random() * (INTERVAL_MAX - INTERVAL_MIN);
  }

  // ── Targets ───────────────────────────────────────────────────────────────

  /** Solid plane-1 cells, keyed "col,row": walls, rubble, seals, rocks. */
  _solidCells() {
    const solid = new Set();
    for (const obj of this.game._activeBackgroundObjects()) {
      if (obj.destroyed || obj.destroyAfterAnimation || !objectOnPlane(obj, PLANE_TUNNEL)) continue;
      if (!(obj.data?.tunnelWall || obj.data?.solid)) continue;
      solid.add(key(Math.round(obj.position.x / CS), Math.round(obj.position.y / CS)));
    }
    return solid;
  }

  /** A cell no Cave-in may fill or open. The Hub's centre stays open too. */
  _reserved(col, row) {
    const u = this.game.currentRoom.underground;
    if (u.hub?.center && u.hub.center.col === col && u.hub.center.row === row) return true;
    return isUndergroundClearing(u, col, row) || isUndergroundLanding(u, col, row) ||
      isRampClearance(u, col, row) || isCavePool(u, col, row) || isSealedAlcove(u, col, row) ||
      isTroglodyteNook(u, col, row) || isBombableClosed(u, col, row) ||
      u.entrances?.some(e => e.col === col && e.row === row);
  }

  _inInterior(col, row) {
    return col >= 1 && row >= 1 && col < GRID.COLS - 1 && row < GRID.ROWS - 1;
  }

  _startTell() {
    const game = this.game;
    const solid = this._solidCells();
    const pc = Math.floor((game.player.position.x + CS / 2) / CS);
    const pr = Math.floor((game.player.position.y + CS / 2) / CS);
    const candidates = [];
    for (let r = pr - TARGET_MAX_DIST; r <= pr + TARGET_MAX_DIST; r++) {
      for (let c = pc - TARGET_MAX_DIST; c <= pc + TARGET_MAX_DIST; c++) {
        const d = Math.max(Math.abs(c - pc), Math.abs(r - pr));
        if (d < TARGET_MIN_DIST || !this._inInterior(c, r)) continue;
        if (solid.has(key(c, r)) || this._reserved(c, r)) continue;
        candidates.push({ col: c, row: r });
      }
    }
    if (!candidates.length) return;
    const target = candidates[Math.floor(Math.random() * candidates.length)];
    const cells = [target];
    const extra = Math.floor(Math.random() * (EXTRA_CELLS_MAX + 1));
    const neighbours = DIRS.map(([dc, dr]) => ({ col: target.col + dc, row: target.row + dr }))
      .filter(n => this._inInterior(n.col, n.row) && !solid.has(key(n.col, n.row)) && !this._reserved(n.col, n.row))
      .sort(() => Math.random() - 0.5);
    cells.push(...neighbours.slice(0, extra));
    this.tells.push({ cells, timer: TELL_TIME });
  }

  // ── Collapse ──────────────────────────────────────────────────────────────

  _collapse(cells) {
    const game = this.game;
    const room = game.currentRoom;
    if (!room?.underground) return;
    this._hurtUnder(cells);

    const solid = this._solidCells();
    const fallen = [];
    for (const cell of cells) {
      const k = key(cell.col, cell.row);
      if (solid.has(k) || this._occupied(cell)) continue;
      solid.add(k);
      if (this._cavernConnected(solid)) {
        fallen.push(cell);
        continue;
      }
      // Filling this cell would cut the cave: it opens a wall beside it instead.
      solid.delete(k);
      this._openBeside(cell, solid);
    }
    for (const cell of fallen) {
      const rubble = new BackgroundObject('%', cell.col * CS, cell.row * CS, { typeId: 'cave_in_rubble' });
      room.backgroundObjects.push(rubble);
    }
    game.renderer?.markBackgroundDirty?.();
    game.renderController?.screenShake?.trigger(4, 0.3);
    game.audioSystem?.playSFX?.('cave_in');
    this._dropRocks(cells, solid);
  }

  /** The player or any enemy whose centre stands in a collapsing cell is hurt. */
  _hurtUnder(cells) {
    const game = this.game;
    const keys = new Set(cells.map(c => key(c.col, c.row)));
    const cellOf = e => key(Math.floor((e.position.x + CS / 2) / CS), Math.floor((e.position.y + CS / 2) / CS));
    const player = game.player;
    if (planeOf(player) === PLANE_TUNNEL && keys.has(cellOf(player))) {
      const result = player.takeDamage(DAMAGE, { type: 'caveIn', cause: DEATH_CAUSES.caveIn });
      if (result === true || result?.damaged) {
        game.combatSystem?.createDamageNumber(DAMAGE, player.position.x, player.position.y, '#ff4400');
      }
    }
    for (const enemy of game._activeEnemies()) {
      if (enemy.hp <= 0 || planeOf(enemy) !== PLANE_TUNNEL || !keys.has(cellOf(enemy))) continue;
      enemy.takeDamage(DAMAGE, null);
      game.combatSystem?.createDamageNumber(DAMAGE, enemy.position.x, enemy.position.y, '#ff4400');
    }
  }

  /** Someone stands in the cell: it stays open rather than burying them in rubble. */
  _occupied(cell) {
    const game = this.game;
    const x0 = cell.col * CS;
    const y0 = cell.row * CS;
    const overlaps = e => e.position.x < x0 + CS && e.position.x + (e.width || CS) > x0 &&
      e.position.y < y0 + CS && e.position.y + (e.height || CS) > y0;
    if (planeOf(game.player) === PLANE_TUNNEL && overlaps(game.player)) return true;
    for (const enemy of game._activeEnemies()) {
      if (enemy.hp > 0 && planeOf(enemy) === PLANE_TUNNEL && overlaps(enemy)) return true;
    }
    for (const npc of game.neutralCharacters ?? []) {
      if (planeOf(npc) === PLANE_TUNNEL && overlaps(npc)) return true;
    }
    return false;
  }

  /**
   * Every Ramp landing reaches the Hub through open cave cells. Bombable
   * rocks and rubble count as closed: the way between Ramps must never wait
   * on a bomb.
   */
  _cavernConnected(solid) {
    const u = this.game.currentRoom.underground;
    const landings = [...(u.landingKeys ?? [])];
    if (!landings.length) return true;
    const open = k => {
      const [c, r] = k.split(',').map(Number);
      return this._inInterior(c, r) && !solid.has(k);
    };
    const start = landings.find(open);
    if (!start) return false;
    const seen = new Set([start]);
    const queue = [start];
    while (queue.length) {
      const [c, r] = queue.shift().split(',').map(Number);
      for (const [dc, dr] of DIRS) {
        const nk = key(c + dc, r + dr);
        if (seen.has(nk) || !open(nk)) continue;
        seen.add(nk);
        queue.push(nk);
      }
    }
    const hub = u.hub?.center;
    if (hub && !seen.has(key(hub.col, hub.row)) && open(key(hub.col, hub.row))) return false;
    return landings.every(k => seen.has(k));
  }

  /**
   * A Cave Wall beside the cell gives way. Never the border, never a reserved
   * cell, and never one that would open onto the Sealed Alcove or the pocket
   * behind the Bombable rocks.
   */
  _openBeside(cell, solid) {
    const game = this.game;
    const u = game.currentRoom.underground;
    const touchesClosed = (c, r) => DIRS.some(([dc, dr]) =>
      isSealedAlcove(u, c + dc, r + dr) || isBombableClosed(u, c + dc, r + dr));
    for (const [dc, dr] of [...DIRS].sort(() => Math.random() - 0.5)) {
      const c = cell.col + dc;
      const r = cell.row + dr;
      if (c < 2 || r < 2 || c > GRID.COLS - 3 || r > GRID.ROWS - 3) continue;
      if (this._reserved(c, r) || touchesClosed(c, r)) continue;
      const wall = game._activeBackgroundObjects().find(obj => !obj.destroyed && obj.data?.tunnelWall &&
        Math.round(obj.position.x / CS) === c && Math.round(obj.position.y / CS) === r);
      if (!wall) continue;
      wall.destroyed = true;
      solid.delete(key(c, r));
      return;
    }
  }

  /** 1-2 rocks drop loose and roll off along the longest open run from the collapse. */
  _dropRocks(cells, solid) {
    const bs = this.game.boulderSystem;
    if (!bs) return;
    const count = ROCKS_MIN + Math.floor(Math.random() * (ROCKS_MAX - ROCKS_MIN + 1));
    const starts = [];
    for (const cell of cells) {
      for (const [dc, dr] of DIRS) {
        const c = cell.col + dc;
        const r = cell.row + dr;
        if (solid.has(key(c, r)) || !this._inInterior(c, r) || this._reserved(c, r)) continue;
        let run = 0;
        while (run < GRID.COLS && !solid.has(key(c + dc * run, r + dr * run)) &&
               this._inInterior(c + dc * run, r + dr * run) && !this._reserved(c + dc * run, r + dr * run)) run++;
        starts.push({ col: c, row: r, dc, dr, run });
      }
    }
    starts.sort((a, b) => b.run - a.run);
    const used = new Set();
    for (const s of starts) {
      if (used.size >= count) break;
      const k = key(s.col, s.row);
      if (used.has(k)) continue;
      used.add(k);
      bs.dropCaveRock((s.col + 0.5) * CS, (s.row + 0.5) * CS, s.dc, s.dr);
    }
  }

  // ── Render ────────────────────────────────────────────────────────────────

  /** The tell: dust and pebbles falling on the cells about to collapse. */
  drawTells(renderer) {
    if (!this.tells.length || planeOf(this.game.player) !== PLANE_TUNNEL) return;
    const t = performance.now() / 1000;
    for (const tell of this.tells) {
      const progress = 1 - tell.timer / TELL_TIME;
      for (const { col, row } of tell.cells) {
        // Three motes per cell, each falling from the cell's top on its own phase.
        for (let m = 0; m < 3; m++) {
          const phase = (t * 3 + m / 3 + (col * 7 + row * 13) / 10) % 1;
          const x = col * CS + CS * (0.25 + 0.25 * m);
          const y = row * CS + phase * CS;
          const char = progress > 0.6 && m === 1 ? PEBBLE_CHAR : DUST_CHARS[(col + row + m) % DUST_CHARS.length];
          renderer.drawEntity(x, y, char, DUST_COLOR);
        }
      }
    }
  }
}
