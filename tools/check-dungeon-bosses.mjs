// Dungeon Boss gate — drives the real Game (tools/lib/headless-game.mjs) into
// every zone's Vault over many seeds and asserts it holds the boss its
// Dungeon Recipe names (DungeonBossSystem, claudedocs/dungeon-boss-red.md):
//
//   green, yellow, cyan, gray   the Hoardmaw, awake-able and on the roster;
//                               the way up locked; arriving pets gilded.
//   red                         the Chained (not built yet: no encounter);
//                               no Hoardmaw; the way up open; pets not gilded.
//   any Hoardmaw Vault after    no second maw, and the way up open, or the
//   the maw died this run       player would be shut in (bug #628).
//
// Each seed rolls its own Dungeon, with the RNG seeded for the whole run, so
// a failure replays with --seed N.
//
//   node tools/check-dungeon-bosses.mjs [--seeds N] [--from S] [--seed S]

import { loadGame, construct, seedAll, unseed } from './lib/headless-game.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i === -1 ? fallback : Number(process.argv[i + 1]);
};
const single = arg('--seed', null);
const SEEDS = single !== null ? [single]
  : Array.from({ length: arg('--seeds', 40) }, (_, i) => arg('--from', 1) + i);
const HOARDMAW_ZONES = ['green', 'yellow', 'cyan', 'gray'];
const DT = 1 / 60;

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
        expect(floor.boss === 'red', `${at}: the Vault names the Chained (boss '${floor.boss}')`);
        expect(!maw && !floor.enemies.length, `${at}: no Hoardmaw and nothing else on the roster`);
        expect(!floor.stairsUpLocked, `${at}: the way up is open`);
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

const summary = `${checks} checks over ${SEEDS.length} seed(s), zones ${[...HOARDMAW_ZONES, 'red'].join('/')}`;
if (failures.length) {
  console.error(`Dungeon bosses: ${failures.length} failed (${summary})`);
  for (const f of failures.slice(0, 40)) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`Dungeon bosses ok (${summary}).`);
process.exit(0);
