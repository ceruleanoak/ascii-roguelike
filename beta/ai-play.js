// AI Play — the game in turns, for a player that sees screenshots instead of
// motion. It sits beside the game like the notebook: nothing in src/ reads it.
//
// The world stands still until the player sends a turn. Keys pressed meanwhile
// are saved, then played back in order while the world runs, and it stands
// still again. F2 (or the notebook's button) turns it on and off.
//
// It stops the clock, not the game: every system in the game reads time from
// performance.now(), the loop included, so holding that still holds all of it
// (enemies, menus, fades, the run timer) without touching any of them.

import { betaPauseHost } from '../src/systems/PauseSystem.js';

const STEP_MS = 100;      // one saved key: about one cell of walking
const WAIT_MS = 500;      // a saved ","
const COAST_MS = 200;     // after the last key: a blow lands
const SLIDE_MAX_MS = 800; // and the player slides to a stop, unless something keeps moving them
const STILL = 6;          // pixels per second
const MIN_TURN_MS = 300;  // even an empty turn lets this much happen
const MAX_KEYS = 40;
const MAX_FRAME_MS = 50;  // a slow or hidden tab stretches the turn, it never skips ahead
const AFTERMATH_MS = 150; // what still plays once a turn is cut short, so the picture shows why

const SEND = '.';
const WAIT = ',';
const HOLD = '-';
const MOVES = ['w', 'a', 's', 'd'];
const NAMES = { ' ': 'space', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const nameOf = key => NAMES[key] ?? key.toLowerCase();

const realNow = performance.now.bind(performance);

let on = false;
let clock = 0;       // what the game is told the time is, while on
let lastReal = 0;
let behind = 0;      // how far the game's time trails real time, once off again
let saved = [];      // keys waiting for the next turn
let sendNext = false; // SEND arrived while a turn was still running
let turn = null;     // { keys, at, elapsed, endsAt, hp, room, state, cut } while one runs
let turns = 0;
let lastTurn = '';   // how the last turn went, for the status line
let held = [];       // keys this file is holding down in the game
let statusLine = null;
const ours = new WeakSet(); // the key events this file sends
const live = new Set();     // keys the player pressed while nothing was paused

const game = () => betaPauseHost()?.game ?? null;
const stateOf = g => g.stateMachine.getCurrentState();

// Outside a run (title, demo, death screen, CLI) time flows and keys go
// straight through: there is nothing to dodge, only things to wait for.
const inRun = g => ['REST', 'EXPLORE'].includes(stateOf(g));
// Nothing to decide yet: a fade or a staircase is still playing, or the player
// is still appearing or being walked through a door and takes no keys.
const settling = g => !!g.screenFade || !!g.pauseSystem.activeModal?.sceneShift ||
  !!g.player && (g.player.spawnFadeTimer > 0 || g.player.titleSpawnMovementLocked || g.animationSystem.isAnimating(g.player));

export const isAiPlayOn = () => on;

export function toggleAiPlay() {
  if (!game()) return;
  if (on) {
    releaseAll();
    on = false;
    behind = realNow() - clock;
    performance.now = () => realNow() - behind;
    statusLine.hidden = true;
    return;
  }
  on = true;
  clock = performance.now();
  lastReal = realNow();
  performance.now = () => clock;
  saved = [];
  sendNext = false;
  turn = null;
  turns = 0;
  lastTurn = '';
  live.clear();
  // Whatever was physically held is let go: its keyup will never reach the game.
  for (const key of [...MOVES, 'Tab', ' ', 'Shift', ...Object.keys(NAMES).slice(1)]) betaPauseHost().handleKeyup({ key });
  statusLine.hidden = false;
  window.focus();
  requestAnimationFrame(frame);
}

// ── Keys ────────────────────────────────────────────────────────────────────

function emit(type, key) {
  const event = new KeyboardEvent(type, { key, bubbles: true, cancelable: true });
  ours.add(event);
  document.body.dispatchEvent(event);
}

function press(key) {
  if (!held.includes(key)) held.push(key);
  emit('keydown', key);
}

function release(keys) {
  held = held.filter(k => !keys.includes(k));
  for (const key of keys) emit('keyup', key);
}

const sliding = g => Math.hypot(g.player?.velocity?.vx ?? 0, g.player?.velocity?.vy ?? 0) > STILL;

// Whichever keys walk now (Key Swap).
const walks = key => MOVES.includes(game().keySwapSystem.roleOf(key));

const releaseAll = () => release([...held]);

// Play one saved key. Walking on in the same direction doesn't let go between
// steps; any other key is let go first, so "space space" is two blows. TAB
// stays down, through the pause too, until TAB again or a key that isn't for
// its screen.
function play(key) {
  if (key === HOLD) return;
  const closesTab = key === 'Tab' && held.includes('Tab');
  const keep = held.filter(k => (k === key && walks(k)) ||
    (k === 'Tab' && (key === WAIT || key.startsWith('Arrow'))));
  release(held.filter(k => !keep.includes(k)));
  if (key !== WAIT && !closesTab) press(key);
}

function save(key) {
  if (key === SEND) {
    if (turn) sendNext = true;
    else startTurn();
  } else if (key === 'Backspace') saved.pop();
  else if (saved.length < MAX_KEYS) saved.push(key);
}

function intercept(e) {
  if (ours.has(e) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target instanceof Element && e.target.closest('#beta-notebook')) return;
  if (e.key === 'F2') {
    if (e.type === 'keydown' && !e.repeat) toggleAiPlay();
  } else {
    const g = game();
    if (!on || !g || e.key === '`') return;
    // A key that went straight to the game must be let go there too, even if
    // the world has stopped since (SPACE on the death screen).
    if (e.type === 'keyup' && live.delete(e.key)) return;
    if (!inRun(g) && !turn) {
      if (e.type === 'keydown') live.add(e.key);
      return;
    }
    if (e.type === 'keydown' && !e.repeat) save(e.key);
  }
  e.preventDefault();
  e.stopImmediatePropagation();
}

// ── Turns ───────────────────────────────────────────────────────────────────

function startTurn() {
  const g = game();
  turn = {
    keys: saved, next: 0, nextAt: 0, elapsed: 0, endsAt: null,
    hp: g.player?.hp ?? 0, room: g.currentRoom, state: stateOf(g), cut: '',
  };
  saved = [];
  sendNext = false;
  turns++;
}

// Something the player has to see before doing anything else.
function interruption(g) {
  if (stateOf(g) !== turn.state) return inRun(g) ? 'you changed place' : 'the run stopped';
  if (g.currentRoom !== turn.room) return 'you entered a new room';
  if ((g.player?.hp ?? 0) < turn.hp) return 'you were hurt';
  return '';
}

function stepTurn(g, dt) {
  turn.elapsed += dt;
  if (!turn.cut) {
    turn.cut = interruption(g);
    if (turn.cut) {
      releaseAll();
      turn.endsAt = turn.elapsed + AFTERMATH_MS;
    }
  }
  while (!turn.cut && turn.next < turn.keys.length && turn.elapsed >= turn.nextAt) {
    const key = turn.keys[turn.next++];
    play(key);
    turn.nextAt += key === WAIT ? WAIT_MS : STEP_MS;
  }
  if (!turn.cut && turn.next === turn.keys.length && turn.elapsed >= turn.nextAt) {
    release(held.filter(k => k !== 'Tab'));
    turn.endsAt ??= Math.max(turn.nextAt + COAST_MS, MIN_TURN_MS);
  }
  if (turn.endsAt === null || turn.elapsed < turn.endsAt || settling(g)) return;
  if (!turn.cut && sliding(g) && turn.elapsed < turn.endsAt + SLIDE_MAX_MS) return;

  const unplayed = turn.keys.length - turn.next;
  lastTurn = turn.cut
    ? `cut short: ${turn.cut}${unplayed ? `, ${unplayed} not played` : ''}`
    : `ran ${(turn.elapsed / 1000).toFixed(1)}s`;
  // Keys sent ahead were meant for a picture the player hasn't seen.
  if (turn.cut) sendNext = false;
  turn = null;
  if (sendNext) startTurn();
}

function frame() {
  if (!on) return;
  const now = realNow();
  const dt = Math.min(now - lastReal, MAX_FRAME_MS);
  lastReal = now;
  const g = game();
  if (turn || !inRun(g) || settling(g)) clock += dt;
  if (turn) stepTurn(g, dt);
  showStatus(g);
  requestAnimationFrame(frame);
}

function showStatus(g) {
  let text;
  if (turn) text = `AI PLAY \u00b7 turn ${turns} running`;
  else if (!inRun(g) || settling(g)) text = 'AI PLAY on \u00b7 not pausing here, keys work at once \u00b7 turns begin when you can move';
  else {
    text = `AI PLAY \u00b7 PAUSED${turns ? ` after turn ${turns} (${lastTurn})` : ''}\n` +
      `saved: ${saved.map(nameOf).join(' ') || 'nothing'}${saved.length === MAX_KEYS ? ' (full)' : ''} \u00b7 press ${SEND} to play them`;
  }
  if (statusLine.textContent !== text) statusLine.textContent = text;
}

statusLine = document.createElement('div');
statusLine.id = 'ai-play-status';
statusLine.hidden = true;
document.body.append(statusLine);
window.addEventListener('keydown', intercept, true);
window.addEventListener('keyup', intercept, true);
