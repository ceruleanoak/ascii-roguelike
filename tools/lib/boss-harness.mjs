// Boss harness — drives a real boss fight in the real Game, headless, for the
// boss rule checks (tools/check-boss-rules.mjs) and the basic gear fights
// (tools/check-miniboss-gear.mjs). Nothing here reads a boss's constants: what
// a check knows about a boss, it saw happen.
//
// Time is simulated. performance.now() and Date.now() follow the ticks, so a
// run doesn't depend on how fast this machine is, and a seed replays exactly.

import { loadGame, construct, seedAll, unseed } from './headless-game.mjs';

// The game logs freely and headless audio always fails to load; checks print
// through this instead.
const log = console.log.bind(console);
export const print = (...args) => log(...args);
console.log = console.warn = console.error = () => {};

export const DT = 1 / 60;
// AudioSystem's MUSIC_BPM (not exported): every song shares it.
export const BPM = 94;
export const BEAT = 60 / BPM;
export const beats = seconds => seconds / BEAT;

let clockMs = 0;
performance.now = () => clockMs;
const EPOCH = 1_700_000_000_000;
Date.now = () => EPOCH + clockMs;

const { Game, modules } = await loadGame([
  '/src/game/GameConfig.js', '/src/entities/Item.js', '/src/systems/RoomGenerator.js',
  '/src/data/zones.js', '/src/data/items.js', '/src/rendering/state/BossRenderer.js',
  '/src/data/exitLetters.js', '/src/entities/LakeBoss.js',
]);
export const { GRID, ROOM_TYPES } = { ...modules['/src/game/GameConfig.js'] };
export const { Item } = modules['/src/entities/Item.js'];
export const { ZONES } = modules['/src/data/zones.js'];
export const ITEMDATA = modules['/src/data/items.js'];
/** The jaw clamp's drawn warning, on code that has one. */
export const DRAWS_CLAMP = '_drawClampTelegraph' in modules['/src/rendering/state/BossRenderer.js'].BossRenderer.prototype;
/** Phase 2.5 of the Frosted Maw, on code that has it (branch maw-phase-2-5). */
export const MAW_PHASE25_HP = modules['/src/entities/LakeBoss.js'].LAKE_BOSS_PHASE25_HP_THRESHOLD ?? null;
const { BossRenderer } = modules['/src/rendering/state/BossRenderer.js'];
export const C = GRID.CELL_SIZE;

/** One seeded run standing in EXPLORE, with everything that reaches the player recorded. */
export class Fight {
  constructor(seed) {
    this.seed = seed;
    this.game = construct(Game, seed);
    seedAll(seed);
    const g = this.game;
    g.enterRestState();
    g.enterExploreState('north');
    g.stateMachine.currentState = 'EXPLORE'; // enterExploreState leaves this to its transition
    this.t = 0;
    this.hits = [];      // { t, amount, by } — every hit that reached the player
    this.launches = [];  // { t, label, atk } — every attack the fight launched
    this._watch();
  }

  end() { unseed(); }
  reseed(seed) { unseed(); seedAll(seed); }

  _watch() {
    const g = this.game, me = this;
    const p = g.player;
    const take = p.takeDamage.bind(p);
    p.takeDamage = (amount, src = {}) => {
      const before = p.hp;
      const r = take(amount, src);
      // `amount` is the authored hit; `took` is what it cost after armor.
      if (p.hp < before) { // zero-damage debris and shockwaves are looks, not hits
        me.hits.push({ t: me.t, amount, took: before - p.hp, by: src?.attacker?.data?.name ?? src?.attacker?.name ?? src?.cause?.name ?? 'hazard' });
      }
      return r;
    };
    const combat = g.combatSystem;
    const create = combat.createEnemyAttack.bind(combat);
    combat.createEnemyAttack = (atk) => {
      if (atk && !Array.isArray(atk) && (atk.damage > 0)) me.launches.push({ t: me.t, label: attackLabel(atk), atk });
      return create(atk);
    };
    // An area hit the Maw lands itself (branch maw-phase-2-5) rather than as a shot
    const bosses = g.bossSystem, land = bosses._landCrush?.bind(bosses);
    if (land) bosses._landCrush = (boss, c) => { me.launches.push({ t: me.t, label: `area dmg ${c.damage} ${c.radius ? 'disc' : 'box'}`, atk: { ...c, owner: boss } }); return land(boss, c); };
    const storm = g.lightningStrikeSystem;
    const strike = storm.scheduleStrike.bind(storm);
    storm.scheduleStrike = (s) => { me.launches.push({ t: me.t, label: `strike dmg ${s.damage}`, atk: s }); return strike(s); };
  }

  tick(seconds = DT, each = null) {
    const n = Math.max(1, Math.round(seconds / DT));
    for (let i = 0; i < n; i++) {
      this.t += DT;
      clockMs += DT * 1000;
      this.game.update(DT);
      if (each && each(this) === false) return false;
    }
    return true;
  }

  /** Hold the player at a cell-space or px point for this tick. */
  hold(x, y) {
    const p = this.game.player;
    p.position.x = x; p.position.y = y;
    p.velocity.vx = 0; p.velocity.vy = 0;
  }

  /** The player can be hit but never dies, and no hit shields the next. */
  immortal() {
    const p = this.game.player;
    p.maxHp = 1e6; p.hp = 1e6;
  }

  clearShots() {
    const c = this.game.combatSystem;
    c.enemyProjectiles.length = 0;
    c.pendingEnemyProjectiles.length = 0;
    this.game.lightningStrikeSystem.strikes.length = 0;
    this.game.gooBlobs.length = 0;
  }

  /** Bare arena: nothing for a shot to catch on. Not for a fight that needs its terrain. */
  clearObjects() { (this.game._activeBackgroundObjects()).length = 0; }

  enterZoneBoss(zone) {
    this.game.cheatWarpSystem.handleBossTest(this.game, zone);
    this.immortal();
  }

  enterVault(zone = 'green') {
    const g = this.game;
    g.currentRoom.zone = zone;
    if (!g.currentRoom.dungeon) g.roomGenerator.generateDungeonRoom(g.currentRoom);
    g.dungeonSystem.rollVisit();
    g.dungeonSystem.debugWarpTo('vault');
    this.immortal();
  }

  /** A miniboss room, by its bossPool encounter id, at the depth a run meets it. */
  enterMiniboss(zone, encounterId, depth = 9) {
    const g = this.game;
    g.zoneSystem.currentZone = zone;
    g.zoneDepths[zone] = depth;
    g.roomGenerator.setDepth(depth);
    const spawn = { x: Math.floor(GRID.COLS / 2) * C, y: (GRID.ROWS - 3) * C };
    const pool = g.zoneSystem.getAvailableBossPool;
    g.zoneSystem.getAvailableBossPool = () => [encounterId];
    g.roomGenerator.isZoneBossRoom = false;
    const room = g.roomGenerator.generateRoom(BOSS_ROOM, spawn, zone, null);
    g.zoneSystem.getAvailableBossPool = pool;
    if (room.bossEncounterId !== encounterId) throw new Error(`miniboss room holds ${room.bossEncounterId}, wanted ${encounterId}`);
    g.currentRoom = room;
    g.player.position.x = spawn.x; g.player.position.y = spawn.y;
    g.player.setCollisionMap(room.collisionMap);
    g.applyRoomSwap(room);
    return room;
  }
}

const BOSS_ROOM = ROOM_TYPES?.BOSS ?? 'BOSS';

/** What kind of attack this is, apart from its looks and how fast it comes. */
export function attackLabel(atk) {
  const box = atk.width ? `${Math.round(atk.width)}x${Math.round(atk.height)}` : 'cell';
  return `${atk.type && atk.type !== 'projectile' ? atk.type : 'shot'} dmg ${atk.damage}${atk.onHit ? ` ${atk.onHit}` : ''} ${box}`;
}

// ── What is drawn ───────────────────────────────────────────────────────────

/**
 * A canvas that writes down the shapes drawn on it, so a warning is judged by
 * what the renderer really draws. shapes: polygons in px, plus loose glyphs.
 */
export function recordDraw(drawWith) {
  const shapes = [], glyphs = [];
  let path = [], width = 1;
  const ctx = {
    save() {}, restore() {}, translate() {}, scale() {}, setLineDash() {},
    beginPath() { path = []; },
    moveTo(x, y) { path.push([x, y]); }, lineTo(x, y) { path.push([x, y]); }, closePath() {},
    arc(x, y, r, a0, a1) { for (let i = 0; i <= 48; i++) { const a = a0 + (a1 - a0) * i / 48; path.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); } },
    fillRect(x, y, w, h) { shapes.push([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]); },
    fillText() {},
    fill() { if (path.length > 2) shapes.push(path); },
    stroke() {
      if (path.length > 2) shapes.push(path);           // an outline marks the area inside it
      else if (path.length === 2 && width >= 4) {        // a thick line is a lane
        const [[x0, y0], [x1, y1]] = path;
        const d = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / d * width / 2, ny = (x1 - x0) / d * width / 2;
        shapes.push([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]]);
      }
    },
    set lineWidth(v) { width = v; }, get lineWidth() { return width; },
  };
  const renderer = { fgCtx: ctx, drawEntity: (x, y) => glyphs.push([x, y]), drawEntityScaled: (x, y) => glyphs.push([x, y]) };
  drawWith(new BossRenderer(renderer), ctx);
  if (glyphs.length > 2) shapes.push(hull(glyphs));      // marks set around an area mark that area
  return shapes;
}

function hull(points) {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = list => { const h = []; for (const p of list) { while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  return [...half(pts), ...half(pts.reverse())];
}

/** Signed distance from a point to a set of polygons: negative inside any of them. */
export function distanceTo(shapes, x, y) {
  let best = Infinity;
  for (const poly of shapes) {
    let inside = false, d = Infinity;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
      const dx = xj - xi, dy = yj - yi, len = dx * dx + dy * dy;
      const t = len ? Math.max(0, Math.min(1, ((x - xi) * dx + (y - yi) * dy) / len)) : 0;
      d = Math.min(d, Math.hypot(x - xi - t * dx, y - yi - t * dy));
    }
    best = Math.min(best, inside ? -d : d);
  }
  return best;
}
