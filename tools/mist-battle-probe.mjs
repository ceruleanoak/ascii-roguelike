#!/usr/bin/env node
// Mist Battle probe — headless timings and bot fights for Gray's final
// battle (balance testing, not a build gate).
//
//   node tools/mist-battle-probe.mjs timings
//       Every tell, window and pressure timer of the warm-up, the Grasp and
//       the Gray King, in real seconds and in beats of the 94 bpm heartbeat
//       (0.638 s a beat), read live from the data, with the random draws
//       each one makes. Enemy-clock values are converted (ENEMY_TIMER_RATE).
//
//   node tools/mist-battle-probe.mjs fight [--fight king|grip|clutch|fingers|warmup]
//       [--policy idle,press,roll] [--runs N] [--seed S] [--trine SPEC] [--max SECONDS]
//       [--verbose] (a line per run) [--trace] (the run's state every 5 s)
//       [--revive 8,15,25] (each policy at each Dormant time, the Trine's
//       revive cooldown; the game's DORMANT_TIME is 15 s and stays so)
//       [--tune KEY=V,...] (GRASP_TUNING values for these runs only)
//       --fight act1 runs the warm-up through the Fingers to the Summit, and
//       act1-hands the same from the Hands; both report each stage.
//       A scripted Primary fights one stage through the real Game (input
//       through the real keydown path; Flanks mirror it as in play) over N
//       seeds, each seed rolling its own Trine unless --trine pins it.
//       Policies:
//         idle  — no input: the pressure the stage puts on a Trine that does nothing
//         press — walks at the nearest open target and attacks (aggression)
//         roll  — press, plus a dodge roll away from every tell it can see
//         wary  — press, but stays clear of the Rising Mist in the Fingers
//                 (King windup, Hand flex/reach/punch tell, Clutch tell/dive)
//       Reports per policy: clear time (s and beats), damage taken, hits
//       taken, Primary hand-offs (a body going Dormant) and wipes.
//
//   --trine SPEC pins the three bodies, '/' between bodies, fields by ':':
//       red:†,ᚲ,⟘:𐤈:♦/cyan:...   character:slot1,slot2,slot3:armor:consumable
//   any field left out or '?' is random, '·' is empty.
//
// What a bot can't show: how a tell reads on screen, how the Trine feels to
// steer, whether a fight is fun. The bot also ignores Rotate and weapon
// swaps. Treat its numbers as relative (policy against policy, loadout
// against loadout), not as what a player will see.

import { loadGame, construct, seedAll, unseed } from './lib/headless-game.mjs';

const BPM = 94;
const BEAT = 60 / BPM;
const DT = 1 / 60;
const args = process.argv.slice(2);
const mode = args[0] ?? 'timings';
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback;
};
const beats = (s) => (s / BEAT).toFixed(2);

// Capture the Game's window key listeners so the bot presses keys through
// the real handlers (spell detection, Rotate taps, roll).
const listeners = {};
const realAdd = globalThis.window.addEventListener;
globalThis.window.addEventListener = (type, fn, ...rest) => {
  (listeners[type] ??= []).push(fn);
  return realAdd.call(globalThis.window, type, fn, ...rest);
};
const keyEvent = (key) => ({ key, code: key, preventDefault() {}, stopPropagation() {}, repeat: false });
const press = (key) => (listeners.keydown ?? []).forEach(fn => fn(keyEvent(key)));
const release = (key) => (listeners.keyup ?? []).forEach(fn => fn(keyEvent(key)));

const { Game, modules } = await loadGame([
  '/src/data/grasp.js', '/src/data/enemies.js', '/src/game/GameConfig.js',
  '/src/systems/MistBattleSystem.js', '/src/data/zones.js', '/src/data/characters.js',
]);
const { GRASP_TUNING: T, CLUTCH_WAVES } = modules['/src/data/grasp.js'];
const { GRAY_KING } = modules['/src/data/enemies.js'];
const { PHYSICS, GRID } = modules['/src/game/GameConfig.js'];
const { ZONES } = modules['/src/data/zones.js'];
const CS = GRID.CELL_SIZE;
// wary: rows the Primary keeps above the Rising Mist's top edge.
const MIST_MARGIN = 4;

const RATE = PHYSICS.ENEMY_TIMER_RATE;

// ── timings ───────────────────────────────────────────────────────────────
function timings() {
  const rows = [];
  const row = (stage, what, seconds, note = '') => rows.push({ stage, what, seconds, note });
  const range = ([lo, hi]) => `${lo}–${hi} s (${beats(lo)}–${beats(hi)} beats), random`;
  row('warm-up', 'next wave once fewer than 3 enemies stand', 1.5, `${T.WARMUP_WAVES} top-ups of 4, then the rim trembles`);
  row('warm-up', 'rim tremble before the Hands rise', T.RIM_TREMBLE_TIME);
  row('Hands', 'rise from off screen', T.HAND_RISE_TIME);
  row('Hands', 'grip, between reaches', null, range(T.HAND_GRIP_TIME) + '; the right hand +1 s at the start');
  row('Hands', 'TELL flex (fingertips lift) before a reach', T.HAND_FLEX_TIME, 'reach goes for the free body nearest the palm (state, not random)');
  row('Hands', 'WINDOW reach: hittable, catches within 1 cell', T.HAND_REACH_TIME, `${T.HAND_REACH_SPEED} px/s; a rolling body slips the catch`);
  row('Hands', 'held: squeeze tick (through armor)', T.HAND_SQUEEZE_TICK, `${T.HAND_SQUEEZE_DAMAGE} damage a tick; let go after ${T.HAND_HOLD_HITS} blows or ${T.HAND_HOLD_MAX_TIME} s`);
  row('Hands', 'held: fist waits before a punch', T.HAND_PUNCH_WAIT);
  row('Hands', 'TELL punch shiver before the lunge', T.HAND_PUNCH_TELL_TIME, `lunge ${T.HAND_PUNCH_SPEED} px/s at the Primary's spot at the tell's end, ${T.HAND_PUNCH_DAMAGE} damage`);
  row('Hands', 'pool', null, `${T.HANDS_HP} HP, ${T.HANDS_DEFENSE} cut off every blow; below ${T.HANDS_BOTH_REACH_AT * 100}% both hands may reach at once`);
  row('flee', 'Hands let go, the barrier breaks', T.FLEE_TIME);
  row('Clutch', 'TELL shiver in its slot before a dive', T.CLUTCH_TELL_TIME, 'the dive glyph shows the side it swings to');
  row('Clutch', 'dive along its curve', T.CLUTCH_DIVE_TIME, 'aimed past a RANDOM living body (Flanks take no damage)');
  row('Clutch', 'between dive calls', null, range(T.CLUTCH_DIVE_INTERVAL) + `; ${T.CLUTCH_DIVERS} random divers a call`);
  row('Clutch', 'waves', null, `${CLUTCH_WAVES.map(w => w.count).join(' + ')} hands of ${T.CLUTCH_HP} HP; survivors linger ${T.CLUTCH_LINGER} s, then retreat`);
  row('Fingers', 'no tell: tips press down continuously', null, `${T.FINGER_REACH_SPEED} px/s × pace 0.8–1.2 (random per Finger), up to ×${1 + T.FINGER_RAGE} as the pool drains`);
  row('Fingers', 'struck: a Finger stalls', T.FINGER_STALL_TIME, `knocked back ${T.FINGER_KNOCKBACK} px`);
  row('Fingers', 'touch damage cooldown (through armor)', T.FINGER_TOUCH_COOLDOWN, `${T.FINGER_TOUCH_DAMAGE} damage; pool ${T.FINGERS_HP} HP`);
  row('Summit', 'climb slows to a stop', T.SUMMIT_DECEL_TIME);
  row('Summit', 'south stays open', T.SOUTH_EXPOSED_TIME);
  row('King', 'TELL melee windup', GRAY_KING.attackWindup / RATE, `data ${GRAY_KING.attackWindup} on the enemy clock`);
  row('King', 'cooldown between swings', GRAY_KING.attackCooldown / RATE, `data ${GRAY_KING.attackCooldown}; one phase`);
  row('King', 'decision interval', GRAY_KING.decisionInterval / RATE);
  row('Trine', 'a Dormant body lies still', 15, 'then wakes at full HP');
  console.log(`Mist Battle timings — beat = 60/${BPM} = ${BEAT.toFixed(3)} s\n`);
  console.log('stage    | timer                                           | seconds | beats | notes');
  console.log('---------|--------------------------------------------------|---------|-------|------');
  for (const r of rows) {
    const s = r.seconds == null ? '' : r.seconds.toFixed(2);
    const b = r.seconds == null ? '' : beats(r.seconds);
    console.log(`${r.stage.padEnd(8)} | ${r.what.padEnd(48)} | ${s.padStart(7)} | ${b.padStart(5)} | ${r.note}`);
  }
}

// ── fights ────────────────────────────────────────────────────────────────
function parseTrine(spec) {
  if (!spec) return null;
  const part = (v) => (v === undefined || v === '' || v === '?' ? undefined : v === '·' ? null : { char: v });
  return spec.split('/').map(body => {
    const [characterType, slots = '', armor, consumable] = body.split(':');
    const s = slots.split(',');
    return {
      characterType: characterType && characterType !== '?' ? characterType : undefined,
      quickSlots: [0, 1, 2].map(i => part(s[i])),
      armor: part(armor),
      consumables: [part(consumable)],
    };
  });
}

function newGame(seed) {
  const game = construct(Game, seed);
  seedAll(seed);
  game.stateMachine.transition('REST');
  for (let i = 0; i < 20; i++) game.update(DT);
  game.stateMachine.transition('EXPLORE');
  for (let i = 0; i < 5; i++) game.update(DT);
  return game;
}

const center = (e) => ({ x: e.position.x + (e.width ?? CS) / 2, y: e.position.y + (e.height ?? CS) / 2 });

// The point the bot walks at and swings toward this frame, or null.
function targetPoint(game, fight) {
  const m = game.mistBattleSystem;
  const g = game.graspSystem;
  const lead = center(game.player);
  if (fight === 'king' || g.phase === 'done' || g.phase === 'zoom') {
    if (m.king && m.king.hp > 0) return center(m.king);
    if (m.crown && !m.crown.wearer) return { x: m.crown.x, y: m.crown.y };
    return null;
  }
  if (g.phase === 'grip' || g.phase === 'flee') {
    const open = g.hands.filter(h => h.state === 'reach' || h.state === 'grab' || h.state === 'retract');
    if (!open.length) return null;
    const points = open.map(h => ({ x: h.x + (13 * CS) / 2, y: h.y + 14 * CS - CS * 2 }));
    return nearest(lead, points);
  }
  if (g.phase === 'fingers') {
    // The nearest point on any Finger's body, not a tip's middle: swollen
    // at the floor, a Finger's middle is solid all round.
    const points = g.fingers.filter(f => f.tipY > 0)
      .map(f => ({ x: Math.max(f.left, Math.min(lead.x, f.left + f.width)), y: Math.max(CS, Math.min(lead.y, f.tipY)) }));
    return points.length ? nearest(lead, points) : null;
  }
  const foes = game.currentRoom.enemies.filter(e => e.hp > 0 && !e.graspRemoved);
  return foes.length ? nearest(lead, foes.map(center)) : null;
}

function nearest(from, points) {
  let best = null;
  let d = Infinity;
  for (const p of points) {
    const dd = Math.hypot(p.x - from.x, p.y - from.y);
    if (dd < d) { d = dd; best = p; }
  }
  return best;
}

// A tell aimed at the Primary that a rolling player would answer, as the
// point it comes from; null when nothing threatens.
function threat(game) {
  const m = game.mistBattleSystem;
  const g = game.graspSystem;
  const lead = center(game.player);
  const near = (p, r) => Math.hypot(p.x - lead.x, p.y - lead.y) < r;
  if (m.king && m.king.hp > 0 && m.king.windupTimer > 0 && near(center(m.king), 4 * CS)) return center(m.king);
  for (const h of g.hands ?? []) {
    const palm = { x: h.x + (13 * CS) / 2, y: h.y + 13 * CS };
    if (h.state === 'reach' && h.target === game.player && near(palm, 4 * CS)) return palm;
    if (h.state === 'grab' && h.punchStage === 'tell') return palm;
  }
  for (const c of g.clutch?.members ?? []) {
    if ((c.state === 'tell' || c.state === 'dive') && near({ x: c.x, y: c.y }, 5 * CS)) return { x: c.x, y: c.y };
  }
  // Any other enemy winding up close by (the warm-up waves).
  for (const e of game.currentRoom.enemies) {
    if (e.isGraspUnit || e === m.king || e.hp <= 0) continue;
    if (e.windupTimer > 0 && near(center(e), 3 * CS)) return center(e);
  }
  // A shot that will pass within a cell of the Primary in the next 0.4 s.
  for (const p of game.combatSystem.enemyProjectiles ?? []) {
    const v = p.velocity;
    if (!v || p.reflected) continue;
    const px = p.position.x + CS / 2;
    const py = p.position.y + CS / 2;
    const speed2 = v.vx * v.vx + v.vy * v.vy;
    if (speed2 < 1) continue;
    const tHit = Math.max(0, Math.min(0.4, ((lead.x - px) * v.vx + (lead.y - py) * v.vy) / speed2));
    if (tHit <= 0) continue;
    if (Math.hypot(px + v.vx * tHit - lead.x, py + v.vy * tHit - lead.y) < CS) return { x: px, y: py };
  }
  return null;
}

// ── pathing ───────────────────────────────────────────────────────────────
// The bot walks a breadth-first path over the cells the Primary can stand
// in: the room's walls, solid background objects, the climb's rock and the
// Fingers block, as they do for the player (PhysicsSystem
// checkBackgroundObjectCollision, GraspSystem.resolveContact).
function blockedGrid(game) {
  const room = game.currentRoom;
  const map = room.collisionMap;
  const rows = map.length;
  const cols = map[0].length;
  const blocked = map.map(row => row.map(Boolean));
  const mark = (x, y, w, h) => {
    for (let r = Math.max(0, Math.floor(y / CS)); r < Math.min(rows, Math.ceil((y + h) / CS)); r++) {
      for (let c = Math.max(0, Math.floor(x / CS)); c < Math.min(cols, Math.ceil((x + w) / CS)); c++) blocked[r][c] = true;
    }
  };
  for (const obj of room.backgroundObjects ?? []) {
    if (obj.destroyed || !obj.data) continue;
    if (typeof obj.data.slowing === 'number') continue;
    const solid = obj.data.tunnelWall || obj.data.solid || obj.data.bulletInteraction === 'block' || obj.data.bulletInteraction === 'interact-preserve';
    if (solid) mark(obj.position.x, obj.position.y, CS, CS);
  }
  const g = game.graspSystem;
  for (const piece of g.climb?.scenery ?? []) mark(piece.x, piece.y, piece.w, piece.h);
  // A Finger blocks only the cells whose centers it covers: swollen, the
  // gaps between Fingers are one cell wide but straddle two grid cells.
  for (const f of g.fingers ?? []) {
    if (f.tipY <= 0) continue;
    for (let c = 0; c < cols; c++) {
      const cx = (c + 0.5) * CS;
      if (cx < f.left || cx > f.left + f.width) continue;
      for (let r = 0; r < rows && (r + 0.5) * CS < f.tipY; r++) blocked[r][c] = true;
    }
  }
  return blocked;
}

// The next waypoint (cell center, px) on the shortest path from `from` to
// any open cell within `reach` px of `goal`; null when no path exists or
// the Primary already stands in one.
function nextWaypoint(game, from, goal, reach) {
  const blocked = blockedGrid(game);
  const rows = blocked.length;
  const cols = blocked[0].length;
  const sc = Math.max(0, Math.min(cols - 1, Math.floor(from.x / CS)));
  const sr = Math.max(0, Math.min(rows - 1, Math.floor(from.y / CS)));
  const isGoal = (c, r) => Math.hypot((c + 0.5) * CS - goal.x, (r + 0.5) * CS - goal.y) <= reach;
  if (isGoal(sc, sr)) return null;
  const prev = new Int32Array(rows * cols).fill(-1);
  const start = sr * cols + sc;
  prev[start] = start;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const c = cur % cols;
    const r = (cur - c) / cols;
    if (cur !== start && isGoal(c, r)) {
      let step = cur;
      while (prev[step] !== start) step = prev[step];
      const sc2 = step % cols;
      return { x: (sc2 + 0.5) * CS, y: ((step - sc2) / cols + 0.5) * CS };
    }
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows || blocked[nr][nc]) continue;
      const n = nr * cols + nc;
      if (prev[n] !== -1) continue;
      prev[n] = cur;
      queue.push(n);
    }
  }
  return null;
}

const MOVE = { w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
function steer(game, dx, dy) {
  for (const [k, [mx, my]] of Object.entries(MOVE)) {
    game.keys[k] = (mx !== 0 && Math.sign(dx) === mx && Math.abs(dx) > CS / 3)
      || (my !== 0 && Math.sign(dy) === my && Math.abs(dy) > CS / 3);
  }
}

function botStep(game, fight, policy, bot) {
  const lead = game.player;
  if (!lead || lead.hp <= 0) return;
  bot.clock += DT;
  // A modal froze the world (a full-slot pickup prompt): the bot keeps its
  // loadout and moves on, as a player pressing past it would.
  if (game.pauseSystem.isPaused()) {
    game.pauseSystem.closeModal();
    bot.prompts++;
    return;
  }
  if (policy === 'idle') { steer(game, 0, 0); return; }
  const me = center(lead);
  if (policy === 'roll' && bot.rollCooldown <= 0) {
    const from = threat(game);
    if (from) {
      // Away from the tell, sideways a little so a straight lunge misses.
      steer(game, me.x - from.x + (me.y - from.y), me.y - from.y - (me.x - from.x));
      press('Shift');
      release('Shift');
      bot.rollCooldown = 0.5;
      bot.rolls++;
      return;
    }
  }
  bot.rollCooldown -= DT;
  let target = targetPoint(game, fight);
  // wary: press, but keep the whole Trine clear of the Rising Mist — the
  // Primary stays MIST_MARGIN rows above its top edge (the Flanks can stand
  // 2 cells behind it), climbing first if it is lower.
  const g = game.graspSystem;
  if (policy === 'wary' && g.phase === 'fingers' && g.risingMist.rows > 0) {
    const safeY = (GRID.ROWS - g.risingMist.rows - MIST_MARGIN) * CS;
    if (me.y > safeY) { steer(game, 0, -CS * 4); return; }
    if (target && target.y > safeY) target = { x: target.x, y: safeY };
  }
  if (!target) {
    // Nothing open to hit: hold the lower middle of the arena, the Trine's start.
    steer(game, GRID.WIDTH / 2 - me.x, GRID.HEIGHT * 0.7 - me.y);
    return;
  }
  const ranged = ['GUN', 'BOW'].includes(lead.heldItem?.data?.weaponType);
  const keep = ranged ? 5 * CS : 1.2 * CS;
  const dx = target.x - me.x;
  const dy = target.y - me.y;
  const dist = Math.hypot(dx, dy);
  if (dist > keep) {
    // Path every 0.2 s; between, keep walking at the last waypoint.
    if (bot.clock - (bot.pathAt ?? -1) > 0.2) {
      bot.pathAt = bot.clock;
      bot.waypoint = nextWaypoint(game, me, target, keep);
      if (!bot.waypoint) bot.unreachable++;
    }
    const w = bot.waypoint ?? target;
    steer(game, w.x - me.x, w.y - me.y);
  }
  else if (ranged && dist < 3 * CS) steer(game, -dx, -dy);
  else steer(game, 0, 0);
  if (Math.abs(dx) > Math.abs(dy) * 2) lead.facing = { x: Math.sign(dx), y: 0 };
  else if (Math.abs(dy) > Math.abs(dx) * 2) lead.facing = { x: 0, y: Math.sign(dy) };
  else lead.facing = { x: Math.sign(dx), y: Math.sign(dy) };
  // A press every 0.3 s: slower than the Rotate tap window (0.25 s), so the
  // bot never rotates the Trine by accident.
  if (dist < keep + 3 * CS && bot.clock - bot.lastPress > 0.3) {
    press(' ');
    bot.lastPress = bot.clock;
    bot.spaceDown = true;
  } else if (bot.spaceDown && bot.clock - bot.lastPress > 0.05) {
    release(' ');
    bot.spaceDown = false;
  }
}

const SKIP = { king: 'king', grip: 'grip', clutch: 'clutch', fingers: 'fingers', warmup: null, act1: null, 'act1-hands': 'grip' };
// The Grasp's phases grouped into the stages a report names.
const STAGE_OF = { warmup: 'warm-up', tremble: 'warm-up', grip: 'hands', flee: 'hands', clutch: 'clutch', fingers: 'fingers', summit: 'summit', zoom: 'summit', done: 'king' };
const STAGES = ['warm-up', 'hands', 'clutch', 'fingers'];
function cleared(game, fight) {
  const m = game.mistBattleSystem;
  const g = game.graspSystem;
  if (fight === 'king') return !!m.crown || m.act === 2;
  if (fight === 'grip') return g.phase !== 'grip' && g.phase !== 'warmup' && g.phase !== 'tremble';
  if (fight === 'clutch') return g.phase === 'fingers' || g.phase === 'summit' || g.phase === 'zoom' || g.phase === 'done';
  if (fight === 'fingers') return g.phase === 'summit' || g.phase === 'zoom' || g.phase === 'done';
  if (fight === 'warmup') return g.phase !== 'warmup';
  // The whole climb, to the Summit (the King is a scenario, measured apart).
  if (fight === 'act1' || fight === 'act1-hands') return g.phase === 'summit' || g.phase === 'zoom' || g.phase === 'done';
  return false;
}

// Anything holding the world still that a bot can't see (a modal, a pause).
function modalNote(game) {
  const flags = [];
  for (const [name, sys] of Object.entries(game)) {
    if (!sys || typeof sys !== 'object') continue;
    for (const key of ['active', 'isOpen', 'open', 'visible', 'showing']) {
      if (sys[key] === true && /overlay|menu|prompt|dialog|replacement|pause|cheat|spell/i.test(name)) flags.push(`${name}.${key}`);
    }
  }
  return flags.length ? ` [${flags.join(' ')}]` : '';
}

// One line of a run's state, every 5 s under --trace.
function traceLine(game, t) {
  const m = game.mistBattleSystem;
  const g = game.graspSystem;
  const foes = game.currentRoom.enemies.filter(e => e.hp > 0 && !e.isGraspUnit);
  const bodies = m.members.map(x => `${x.characterType}:${x.body.hp}${x.dormant > 0 ? 'z' : ''}${x.body === game.player ? '*' : ''}`).join(' ');
  return `    t=${t.toFixed(0).padStart(3)} ${g.phase} hands=${g.handsHp} fingers=${g.fingersHp} tips=${g.fingers.map(f => Math.round(f.tipY / CS)).join(',')} foes=${foes.length}${foes.length ? ' [' + foes.slice(0, 6).map(e => `${e.char}@${Math.round(e.position.x / CS)},${Math.round(e.position.y / CS)}`).join(' ') + ']' : ''} waves=${m.wavesSpawned} | ${bodies} held=${game.player.heldItem?.char ?? '·'}${m.king ? ` king=${m.king.hp}` : ''} at=${Math.round(game.player.position.x / CS)},${Math.round(game.player.position.y / CS)}${game.pauseSystem?.isPaused?.() ? ' PAUSED' : ''}${modalNote(game)}`;
}

// Damage by its source, for every Trine body: the attacker's glyph and how
// it landed (melee, shot, other), from Player.takeDamage's damageSource.
let damageLedger = null;
let wrappedTakeDamage = false;
function wrapTakeDamage(PlayerClass) {
  if (wrappedTakeDamage) return;
  wrappedTakeDamage = true;
  const real = PlayerClass.prototype.takeDamage;
  PlayerClass.prototype.takeDamage = function (amount, source = {}) {
    const before = this.hp;
    const result = real.call(this, amount, source);
    const lost = before - this.hp;
    if (damageLedger && lost > 0) {
      const who = source.attacker?.isGraspUnit ? `Grasp ${source.attacker.kind}` : source.attacker?.char ?? '?';
      const how = source.isBullet ? 'shot' : source.isMelee ? 'melee' : 'other';
      const key = `${who} ${how}`;
      damageLedger[key] = (damageLedger[key] ?? 0) + lost;
    }
    return result;
  };
}

function runOne(seed, fight, policy, picks, maxTime, trace = null, revive = null) {
  const game = newGame(seed);
  // --revive: a fallen body's Dormant time (the Trine's revive cooldown,
  // MistBattleSystem DORMANT_TIME) for this run only; the game's own
  // constant is untouched.
  if (revive != null) {
    const mist = game.mistBattleSystem;
    const goDormant = mist._goDormant.bind(mist);
    mist._goDormant = (member) => { goDormant(member); member.dormant = revive; };
  }
  // Who the Rising Mist takes: Primary, Flank or Dormant, and how many rows
  // above the floor it stood.
  const mistTakes = [];
  {
    const mist = game.mistBattleSystem;
    const take = mist.takeByMist.bind(mist);
    mist.takeByMist = (body) => {
      const member = mist.members.find(x => x.body === body);
      const who = member?.dormant > 0 ? 'Dormant' : body === game.player ? 'Primary' : 'Flank';
      const rows = ((GRID.ROWS - 1) * CS - body.position.y) / CS;
      const took = take(body);
      if (took) mistTakes.push(`${who}@${rows.toFixed(1)}`);
      return took;
    };
  }
  wrapTakeDamage(game.player.constructor);
  damageLedger = {};
  const roster = {};
  const m = game.mistBattleSystem;
  if (picks) m.testPicks = structuredClone(picks);
  m.enterArena(null, SKIP[fight]);
  const trine = m.snapshots.map(s => `${s.characterType} ${s.quickSlots.map(q => q?.char ?? '·').join('')}`).join(' / ');
  const bot = { clock: 0, lastPress: -1, spaceDown: false, rollCooldown: 0, rolls: 0, unreachable: 0, prompts: 0 };
  let t = 0;
  let damage = 0;
  let hits = 0;
  let handoffs = 0;
  let lastPrimary = game.player;
  const hp = new Map(m.members.map(x => [x.body, x.body.hp]));
  let outcome = 'timeout';
  // Per stage: when it began, how the Trine arrived (awake bodies, their HP
  // share), damage and hand-offs inside it, its lowest point (fewest awake
  // bodies) and the seconds spent with one awake body or none.
  const stages = {};
  let stage = null;
  const awakeState = () => {
    const awake = m.members.filter(x => x.body.hp > 0 && !(x.dormant > 0));
    const hp = awake.reduce((a, x) => a + x.body.hp, 0);
    const max = m.members.reduce((a, x) => a + x.body.maxHp, 0);
    return { awake: awake.length, hpShare: hp / max };
  };
  const king = { windups: 0, swings: 0, cut: 0, inWindup: false, hpAtWindup: 0, windupLeft: 0 };
  // The King fight is measured from the King's arrival, not the zoom before it.
  let startAt = fight === 'king' ? null : 0;
  while (t < maxTime + 10) {
    botStep(game, fight, policy, bot);
    try { game.update(DT); } catch (err) { outcome = `threw: ${err.message}`; break; }
    t += DT;
    if (startAt === null && m.king) startAt = t;
    const now = STAGE_OF[game.graspSystem.phase] ?? null;
    if (now !== stage) {
      if (stage && stages[stage]) stages[stage].end = t;
      stage = now;
      if (stage && !stages[stage]) {
        const a = awakeState();
        stages[stage] = { start: t, end: null, arrive: a, damage: 0, handoffs: 0, lowest: a.awake, lowTime: 0 };
      }
    }
    const cur = stage && stages[stage];
    if (cur) {
      const a = awakeState();
      cur.lowest = Math.min(cur.lowest, a.awake);
      if (a.awake <= 1) cur.lowTime += DT;
      // Fingers: seconds with any tip at the floor (full reach) and with any
      // tip below the Trap Line, and the pool left when the stage ends.
      if (stage === 'fingers') {
        const g = game.graspSystem;
        const floor = (GRID.ROWS - 1) * CS;
        const trap = (GRID.ROWS - 1 - T.TRAP_LINE_ROWS) * CS;
        cur.floorTime = (cur.floorTime ?? 0) + (g.fingers.some(f => f.tipY >= floor - 0.5) ? DT : 0);
        cur.pastTrapTime = (cur.pastTrapTime ?? 0) + (g.fingers.some(f => f.tipY > trap) ? DT : 0);
        cur.poolLeft = g.fingersHp;
        // Arrivals: a tip newly at the floor (counted per Finger), the first
        // one's time into the stage, and where the Primary stands (rows above
        // the floor row) while a tip is down.
        cur.atFloor ??= new Map();
        for (const f of g.fingers) {
          const down = f.tipY >= floor - 0.5;
          if (down && !cur.atFloor.get(f)) {
            cur.arrivals = (cur.arrivals ?? 0) + 1;
            cur.firstArrival ??= t - cur.start;
          }
          cur.atFloor.set(f, down);
        }
        if (g.fingers.some(f => f.tipY >= floor - 0.5) && game.player?.position) {
          (cur.primaryRows ??= []).push(Math.max(0, (floor - game.player.position.y) / CS));
        }
        // The Rising Mist: bodies it took, its highest point, its first take.
        const rm = g.risingMist;
        if (rm.taken > (cur.mistTaken ?? 0)) cur.mistFirst ??= t - cur.start;
        cur.mistTaken = rm.taken;
        cur.mistRows = Math.max(cur.mistRows ?? 0, rm.rows);
      }
    }
    // The King's windups: started, and how many ran out into a swing
    // (cut short = the windup ended early, or the King was hit or stunned in it).
    if (m.king) {
      const k = m.king;
      const w = k.windupTimer > 0;
      if (w && !king.inWindup) { king.windups++; king.hpAtWindup = k.hp; king.windupLeft = k.windupTimer; }
      if (w) king.windupLeft = k.windupTimer;
      if (!w && king.inWindup) {
        if (k.hp < king.hpAtWindup || king.windupLeft > DT * RATE * 1.5) king.cut++;
        else king.swings++;
      }
      king.inWindup = w;
    }
    for (const x of m.members) {
      const before = hp.get(x.body) ?? x.body.hp;
      if (x.body.hp < before) { damage += before - x.body.hp; hits++; if (cur) cur.damage += before - x.body.hp; }
      hp.set(x.body, x.body.hp);
    }
    if (game.player !== lastPrimary) { handoffs++; lastPrimary = game.player; if (cur) cur.handoffs++; }
    for (const e of game.currentRoom.enemies) {
      if (e.isGraspUnit || e === m.king || e._probeSeen) continue;
      e._probeSeen = true;
      roster[e.char] = (roster[e.char] ?? 0) + 1;
    }
    if (trace && Math.floor(t / 5) !== Math.floor((t - DT) / 5)) trace(traceLine(game, t));
    if (cleared(game, fight)) { outcome = 'cleared'; break; }
    // Fingers lever sweeps: the stage is over once the pool is spent.
    if (fight === 'fingers' && game.graspSystem.fingersHp <= 0 && !stages.fingers?.beaten) stages.fingers && (stages.fingers.beaten = t);
    const state = game.stateMachine.getCurrentState();
    if (state !== 'EXPLORE' || m.members.every(x => x.body.hp <= 0)) { outcome = 'wipe'; break; }
    if (startAt !== null && t - startAt >= maxTime) break;
  }
  unseed();
  if (stage && stages[stage] && stages[stage].end === null) stages[stage].end = t;
  for (const st of Object.values(stages)) st.endedIn = st === stages[stage] ? outcome : 'passed';
  return {
    stages, seed, trine, outcome, time: t - (startAt ?? t), damage, hits, handoffs, rolls: bot.rolls, prompts: bot.prompts, king, bySource: damageLedger, roster, mistTakes };
}

const median = (xs) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

function fight() {
  const which = opt('fight', 'king');
  // --tune KEY=V,KEY=V: GRASP_TUNING values for these runs only (the data
  // module's object, which the game reads live); printed so a report names them.
  const tune = opt('tune', null);
  if (tune) {
    for (const pair of tune.split(',')) {
      const [key, value] = pair.split('=');
      if (!(key in T)) throw new Error(`--tune: GRASP_TUNING has no ${key}`);
      T[key] = Number(value);
    }
  }
  const policies = opt('policy', 'idle,press,roll').split(',');
  const runs = Number(opt('runs', 10));
  const seed0 = Number(opt('seed', 1));
  const maxTime = Number(opt('max', 120));
  const picks = parseTrine(opt('trine', null));
  const verbose = args.includes('--verbose');
  const quiet = console.log;
  console.log(`Mist Battle probe — fight ${which}${tune ? ` (tune ${tune})` : ''}, ${runs} runs a policy, seeds ${seed0}..${seed0 + runs - 1}${picks ? ', pinned Trine' : ', random Trines'}, cap ${maxTime} s\n`);
  const summary = [];
  const sources = [];
  const rosters = [];
  const stageLines = [];
  // --revive 8,15,25 runs every policy at each Dormant time; omitted, the game's own.
  const revives = opt('revive', null)?.split(',').map(Number) ?? [null];
  for (const revive of revives)
  for (const policy of policies) {
    const results = [];
    for (let i = 0; i < runs; i++) {
      // The game logs a great deal; keep only the probe's own lines.
      const { warn, error } = console;
      console.log = console.warn = console.error = () => {};
      let r;
      try { r = runOne(seed0 + i, which, policy, picks, maxTime, args.includes('--trace') ? quiet : null, revive); } finally {
        console.log = quiet;
        console.warn = warn;
        console.error = error;
      }
      results.push(r);
      const kingNote = which === 'king' ? `, King windups ${r.king.windups} (${r.king.swings} swung, ${r.king.cut} cut short)` : '';
      const f = r.stages.fingers;
      const fingersNote = f ? ` | fingers ${f.endedIn} in ${(f.end - f.start).toFixed(1)} s, arrive ${f.arrive.awake} awake ${Math.round(f.arrive.hpShare * 100)}%, dmg ${f.damage}, pool left ${f.poolLeft}, ${(f.floorTime ?? 0).toFixed(1)} s with a tip at the floor, ${(f.pastTrapTime ?? 0).toFixed(1)} s past the Trap Line, ${f.arrivals ?? 0} floor arrivals, first at ${f.firstArrival === undefined ? '—' : f.firstArrival.toFixed(1) + ' s'}, Primary median ${f.primaryRows?.length ? f.primaryRows.slice().sort((a, b) => a - b)[f.primaryRows.length >> 1].toFixed(1) : '—'} rows above the floor while a tip is down, Rising Mist took ${f.mistTaken ?? 0}${f.mistFirst === undefined ? '' : ` (first ${f.mistFirst.toFixed(1)} s)`}, rose ${(f.mistRows ?? 0).toFixed(1)} rows${r.mistTakes.length ? ` [${r.mistTakes.join(' ')}]` : ''}` : '';
      if (verbose) console.log(`  ${policy} seed ${r.seed}: ${r.outcome} ${r.time.toFixed(1)} s, ${r.damage} dmg in ${r.hits} hits, ${r.handoffs} hand-offs, ${r.rolls} rolls, ${r.prompts} pickup prompts${kingNote}${fingersNote} — ${r.trine}`);
    }
    const clear = results.filter(r => r.outcome === 'cleared');
    const bySource = {};
    const roster = {};
    for (const r of results) {
      for (const [k, v] of Object.entries(r.bySource)) bySource[k] = (bySource[k] ?? 0) + v;
      for (const [k, v] of Object.entries(r.roster)) roster[k] = (roster[k] ?? 0) + v;
    }
    const label = revive == null ? policy : `${policy} @${revive}s`;
    for (const name of STAGES) {
      const reached = results.map(r => r.stages[name]).filter(Boolean);
      if (!reached.length) continue;
      const wipedIn = reached.filter(st => st.endedIn === 'wipe').length;
      const passed = reached.filter(st => st.endedIn === 'passed' || st.endedIn === 'cleared').length;
      const med = (f) => median(reached.map(f));
      stageLines.push(`  ${label.padEnd(11)} ${name.padEnd(8)} reached ${String(reached.length).padStart(2)}/${runs}, through ${String(passed).padStart(2)}, wiped in ${String(wipedIn).padStart(2)} | ${med(st => st.end - st.start).toFixed(0).padStart(4)} s | arrive ${med(st => st.arrive.awake)} awake, ${Math.round(100 * med(st => st.arrive.hpShare))}% HP | damage ${med(st => st.damage)} | hand-offs ${med(st => st.handoffs)} | low ${med(st => st.lowest)} | ≤1 awake ${med(st => st.lowTime).toFixed(0)} s`);
    }
    const total = Object.values(bySource).reduce((a, b) => a + b, 0);
    sources.push(`${revive == null ? policy : `${policy} @${revive}s`}: ` + Object.entries(bySource).sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `${k} ${Math.round((100 * v) / total)}%`).join(', '));
    if (Object.keys(roster).length) rosters.push(`${revive == null ? policy : `${policy} @${revive}s`}: ` + Object.entries(roster).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}×${v}`).join(' '));
    const wipes = results.filter(r => r.outcome === 'wipe').length;
    summary.push({
      policy: revive == null ? policy : `${policy} @${revive}s`,
      cleared: `${clear.length}/${runs}`,
      wipes,
      time: median(clear.map(r => r.time)),
      damage: median(results.map(r => r.damage)),
      hits: median(results.map(r => r.hits)),
      handoffs: median(results.map(r => r.handoffs)),
      other: (which === 'king'
        ? `| King windups ${results.reduce((a, r) => a + r.king.windups, 0)}, swung ${results.reduce((a, r) => a + r.king.swings, 0)}, cut short ${results.reduce((a, r) => a + r.king.cut, 0)} `
        : '') + (results.filter(r => r.outcome.startsWith('threw')).map(r => r.outcome)[0] ?? ''),
    });
  }
  console.log('policy      | cleared | wipes | median clear s (beats) | median damage | median hits | median hand-offs');
  console.log('------------|---------|-------|------------------------|---------------|-------------|-----------------');
  for (const s of summary) {
    const time = Number.isNaN(s.time) ? '—' : `${s.time.toFixed(1)} (${beats(s.time)})`;
    console.log(`${s.policy.padEnd(11)} | ${s.cleared.padEnd(7)} | ${String(s.wipes).padEnd(5)} | ${time.padEnd(22)} | ${String(s.damage).padEnd(13)} | ${String(s.hits).padEnd(11)} | ${s.handoffs} ${s.other}`);
  }
  console.log('\nDamage taken by source (attacker glyph, how it landed), share of all damage:');
  for (const line of sources) console.log(`  ${line}`);
  if (rosters.length) {
    console.log('Enemies met (glyph × count, all runs):');
    for (const line of rosters) console.log(`  ${line}`);
  }
  if (stageLines.length) {
    console.log('\nBy stage (median over the runs that reached it; arrive = awake bodies and their share of the Trine\'s full HP on entry; low = fewest awake bodies inside; ≤1 awake = seconds with one awake body or none):');
    for (const line of stageLines) console.log(line);
  }
  const zone = ZONES.gray;
  console.log(`\nGray hardMode: ${!!zone?.hardMode}. Each body's HP comes from its character type.`);
}

if (mode === 'timings') timings();
else if (mode === 'fight') fight();
else console.log('usage: node tools/mist-battle-probe.mjs timings | fight [--fight king|grip|clutch|fingers|warmup] [--policy idle,press,roll] [--runs N] [--seed S] [--trine SPEC] [--max S] [--verbose]');
process.exit(0);
