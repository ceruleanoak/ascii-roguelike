// Dungeon Boss gate — drives the real Game (tools/lib/headless-game.mjs) into
// every zone's Vault over many seeds and asserts it holds the boss its
// Dungeon Recipe names (DungeonBossSystem, claudedocs/dungeon-boss-red.md):
//
//   green, yellow, cyan, gray   the Hoardmaw, awake-able and on the roster;
//                               the way up locked; arriving pets gilded.
//   red                         the Chained on the roster, and no Hoardmaw;
//                               the way up locked; pets not gilded.
//   any Hoardmaw Vault after    no second maw, and the way up open, or the
//   the maw died this run       player would be shut in (bug #628).
//
// And Red's fight, played out (TheChainedSystem):
//   it swings at the harp       its quarry is the harp's middle while the harp
//                               is along, the player's when it isn't;
//   the harp alone kills it     in about a minute, while the player stands
//                               back by the way in and is never hurt;
//   a swing hurts the player    standing beside it with the harp;
//   companions leave it alone   two crows and no harp leave its HP whole;
//   the player's hits hurt it;
//   dead, it stays dead         the way up opens, the roster empties, and the
//                               Vault entered again holds nothing.
//
// Each seed rolls its own Dungeon, with the RNG seeded for the whole run, so
// a failure replays with --seed N.
//
//   node tools/check-dungeon-bosses.mjs [--seeds N] [--from S] [--seed S]

import { loadGame, construct, seedAll, unseed } from './lib/headless-game.mjs';
import { GRID } from '../src/game/GameConfig.js';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i === -1 ? fallback : Number(process.argv[i + 1]);
};
const single = arg('--seed', null);
const SEEDS = single !== null ? [single]
  : Array.from({ length: arg('--seeds', 40) }, (_, i) => arg('--from', 1) + i);
const HOARDMAW_ZONES = ['green', 'yellow', 'cyan', 'gray'];
const DT = 1 / 60;
const C = GRID.CELL_SIZE;
// Where the player stands for each fight, in px (the Vault is 24 × 24 cells).
const STAND_BACK = { x: 12 * C, y: 5.6 * C };  // by the way in, the harp in range
const BESIDE_IT  = { x: 6.9 * C, y: 12.5 * C }; // just off the face's left edge
const HARP_KILL_SECONDS = [45, 75];             // about a minute (proposed value)

const { Game } = await loadGame();

/** Fresh Game, its RNG seeded until unseed(), standing in `zone`'s Vault with two crows along. */
function inVault(zone, seed, { mawDiedThisRun = false } = {}) {
  const game = construct(Game, seed);
  seedAll(seed);
  game.enterRestState();
  game.enterExploreState('north');
  // enterExploreState doesn't move the state machine (its transition handler
  // does), and the world tick only runs in EXPLORE.
  game.stateMachine.currentState = 'EXPLORE';
  game.currentRoom.zone = zone;
  if (!game.currentRoom.dungeon) game.roomGenerator.generateDungeonRoom(game.currentRoom);
  game.dungeonSystem.rollVisit();
  game.companionSystem.grantCrows(2);
  if (mawDiedThisRun) game.hoardmawDefeatedThisRun = true;
  game.dungeonSystem.debugWarpTo('vault');
  return game;
}

const failures = [];
let checks = 0;
const expect = (ok, what) => { checks++; if (!ok) failures.push(what); };

for (const seed of SEEDS) {
  for (const zone of [...HOARDMAW_ZONES, 'red']) {
    const g = inVault(zone, seed);
    try {
      const floor = g.activeFloor;
      const at = `seed ${seed} ${zone}`;
      expect(floor?.isVault, `${at}: landed in the Vault`);
      if (!floor?.isVault) continue;
      const maw = g.dungeonBossSystem.hoardmaw;
      const gilded = (g.companionCrows ?? []).length > 0 && g.companionCrows.every(c => c.gilded);
      for (let i = 0; i < 30; i++) g.update(DT);
      if (zone === 'red') {
        const chained = g.dungeonBossSystem.theChained.chained;
        expect(floor.boss === 'red', `${at}: the Vault names the Chained (boss '${floor.boss}')`);
        expect(!maw, `${at}: no Hoardmaw`);
        expect(!!chained && floor.enemies.length === 1 && floor.enemies[0] === chained,
          `${at}: the Chained, alone, is on the roster`);
        expect(floor.stairsUpLocked, `${at}: the way up is locked while it lives`);
        expect(g.dungeonBossSystem.isEncounterLive(), `${at}: the encounter is live`);
        expect(!gilded, `${at}: pets are not gilded`);
      } else {
        expect(floor.boss === 'green', `${at}: the Vault names the Hoardmaw (boss '${floor.boss}')`);
        expect(!!maw && floor.enemies.includes(maw), `${at}: the Hoardmaw is on the roster`);
        expect(floor.stairsUpLocked, `${at}: the way up is locked for the encounter`);
        expect(gilded, `${at}: arriving pets are gilded`);
      }
    } finally { unseed(); }
  }

  // #628: a Hoardmaw Vault after the maw has already died this run.
  const g = inVault('green', seed, { mawDiedThisRun: true });
  try {
    expect(!g.dungeonBossSystem.hoardmaw, `seed ${seed} green, maw already dead: no second maw`);
    expect(!g.activeFloor.stairsUpLocked, `seed ${seed} green, maw already dead: the way up is open (#628)`);
  } finally { unseed(); }
}

/** Hold the player still at `at` for one tick. */
function standAt(g, at) {
  g.player.position.x = at.x;
  g.player.position.y = at.y;
  g.player.velocity.vx = 0;
  g.player.velocity.vy = 0;
}

/** The middle of a one-cell thing at `position`. */
const middleOf = ({ x, y }) => ({ x: x + C / 2, y: y + C / 2 });

/**
 * Red's Vault with the harp along, the player held at `at` and unkillable,
 * played for up to `seconds`. Returns what happened.
 */
function fight(seed, at, { harp = true, seconds = 90 } = {}) {
  const g = inVault('red', seed);
  const sys = g.dungeonBossSystem.theChained;
  const chained = sys.chained;
  if (harp) {
    g.dungeonSystem.interiorState.attuned.joined = true;
    g.attunedSystem.onFloorActivated(g.activeFloor);
  }
  g.player.maxHp = 1e6;
  g.player.hp = 1e6;
  let quarryOff = 0;
  let t = 0;
  for (; t < seconds && sys.chained; t += DT) {
    standAt(g, at);
    g.update(DT);
    if (!sys.chained) break;
    // Its quarry, as of this tick: the harp along, or else the player.
    const want = harp ? middleOf(g.attunedSystem.harp.position)
      : { x: g.player.position.x + g.player.width / 2, y: g.player.position.y + g.player.height / 2 };
    const q = sys.quarry();
    if (Math.hypot(q.x - want.x, q.y - want.y) > 0.01) quarryOff++;
  }
  return { g, chained, seconds: t, dead: !sys.chained, lost: 1e6 - g.player.hp, quarryOff };
}

for (const seed of SEEDS) {
  const at = `seed ${seed} red`;

  // The harp alone, the player standing back.
  let r = fight(seed, STAND_BACK);
  try {
    expect(r.quarryOff === 0, `${at}: it swings at the harp (${r.quarryOff} ticks aimed elsewhere)`);
    expect(r.dead, `${at}: the harp alone killed it within ${HARP_KILL_SECONDS[1]}s (HP ${r.chained.hp} left)`);
    expect(r.seconds >= HARP_KILL_SECONDS[0] && r.seconds <= HARP_KILL_SECONDS[1],
      `${at}: the harp alone took ${r.seconds.toFixed(1)}s (want ${HARP_KILL_SECONDS.join('-')}s)`);
    expect(r.lost === 0, `${at}: standing back by the way in, the player lost ${r.lost} HP`);
    const floor = r.g.activeFloor;
    expect(!floor.stairsUpLocked, `${at}: dead, the way up opens`);
    expect(!floor.enemies.length, `${at}: dead, the roster is empty`);
    expect(r.g.chainedDefeatedThisRun, `${at}: dead, it stays dead this run`);
    r.g.dungeonBossSystem.onFloorActivated(floor);
    expect(!r.g.dungeonBossSystem.theChained.chained && !floor.stairsUpLocked,
      `${at}: the Vault entered again holds nothing, its way up open`);
  } finally { unseed(); }

  // Beside it with the harp: a swing at the harp hurts the player in its way.
  r = fight(seed, BESIDE_IT, { seconds: 30 });
  try {
    expect(r.lost > 0, `${at}: beside it for 30s with the harp, the player was never hit`);
  } finally { unseed(); }

  // Two crows and no harp: the companions leave it alone. With no harp it
  // swings at the player.
  r = fight(seed, STAND_BACK, { harp: false, seconds: 15 });
  try {
    expect(r.chained.hp === r.chained.maxHp, `${at}: crows alone took it to ${r.chained.hp}/${r.chained.maxHp}`);
    expect(r.quarryOff === 0, `${at}: with no harp it swings at the player`);
    const hp = r.chained.hp;
    r.chained.invulnerabilityTimer = 0;
    r.chained.takeDamage(3, 'check', { kind: 'melee' });
    expect(r.chained.hp === hp - 3, `${at}: the player's hit hurt it (${hp} → ${r.chained.hp})`);
  } finally { unseed(); }
}

const summary = `${checks} checks over ${SEEDS.length} seed(s), zones ${[...HOARDMAW_ZONES, 'red'].join('/')}`;
if (failures.length) {
  console.error(`Dungeon bosses: ${failures.length} failed (${summary})`);
  for (const f of failures.slice(0, 40)) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`Dungeon bosses ok (${summary}).`);
process.exit(0);
