// Gray Dungeon gate — drives the real Game (tools/lib/headless-game.mjs)
// through the last rooms before the mist, over many seeds. A failure replays
// with --seed N.
//
//   node tools/check-gray-dungeon.mjs [--seeds N] [--from S] [--seed S]
//
//   forced   L8 and L9, once cleared, lead only north; L7 does not.
//   dungeon  L8's north is a 'D' exactly when fewer than three heroes are
//            taken or playable, and walking it arrives in a Dungeon at L9,
//            whose own north arrives at L10 and starts the mist.
//   late     a hero lost after L8 was cleared still turns its north into 'D'.
//   maze     every floor of the L9 Dungeon is built; each staircase comes out
//            beside its other end, which has the same letter; every staircase
//            on a floor can be walked to from every other; nothing is a Vault.
//   streak   three forced norths in a row never call the Three Room.

import { landingCellFor } from '../src/data/dungeon/footprints.js';
import { readFileSync } from 'node:fs';
import { loadGame, construct, seedAll, unseed } from './lib/headless-game.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i === -1 ? fallback : Number(process.argv[i + 1]);
};
const single = arg('--seed', null);
const SEEDS = single !== null ? [single]
  : Array.from({ length: arg('--seeds', 15) }, (_, i) => arg('--from', 1) + i);

const { Game } = await loadGame([]);
const FOOTPRINT_CONTRACT = JSON.parse(readFileSync(new URL('../src/data/dungeon/footprintContract.json', import.meta.url)));
const DT = 1 / 60;
const stats = { floors: 0 };
const C = 16;
const MIDDLE = 15 * C;

// Who is taken, lost at 0 HP and still playable, and whether the Mist Battle
// is still possible with them.
const ROSTERS = [
  { name: 'one hero', unlocked: ['default'], dead: [], taken: [], possible: false },
  { name: 'one lost, two left', unlocked: ['default', 'green', 'red'], dead: ['green'], taken: [], possible: false },
  { name: 'one taken, one left', unlocked: ['default', 'green'], dead: [], taken: ['green'], possible: false },
  { name: 'three left', unlocked: ['default', 'green', 'red'], dead: [], taken: [], possible: true },
  { name: 'two taken, one left', unlocked: ['default', 'green', 'red'], dead: [], taken: ['green', 'red'], possible: true },
];

let failures = 0;
const log = console.log;
console.log = () => {};
const report = (scenario, seed) => (ok, what) => {
  if (ok) return;
  failures++;
  log(`  FAIL  seed ${seed}  ${scenario}: ${what}`);
};

function inGray(seed, roster, depth) {
  const game = construct(Game, seed);
  seedAll(seed);
  game.enterRestState();
  game.enterExploreState('north');
  game.stateMachine.currentState = 'EXPLORE';
  game.cheatWarpSystem.handleZoneTeleport(game, 'gray');
  setRoster(game, roster);
  game.cheatWarpSystem.handleDepthJump(game, depth);
  return game;
}
function setRoster(game, { unlocked, dead, taken }) {
  game.unlockedCharacters = [...unlocked];
  game.deadCharacters = [...dead];
  game.lostCharacters = [...taken];
}
function tick(game, seconds, until) {
  for (let i = 0; i < seconds / DT; i++) {
    game.player.hp = game.player.maxHp;
    game.update(DT);
    if (until?.()) return true;
  }
  return false;
}
function clearRoom(game) {
  return tick(game, 2, () => {
    for (const e of [...game.currentRoom.enemies]) game.physicsSystem.removeEntity(e);
    game.currentRoom.enemies.length = 0;
    return game.currentRoom.cleared;
  });
}
/** Walks out of the north exit; true once another room has been entered. */
function goNorth(game) {
  const from = game.currentRoom;
  // The walk in owns the player's position until it ends.
  tick(game, 4, () => !game.animationSystem.isAnimating(game.player));
  game.player.position.x = MIDDLE;
  game.player.position.y = 0;
  return tick(game, 4, () => game.currentRoom !== from);
}
const northOnly = exits => !!exits.north?.letter && !exits.east && !exits.west;

/** Enters the Dungeon at L9. */
function enterMaze(seed, roster) {
  const g = inGray(seed, roster, 8);
  clearRoom(g);
  goNorth(g);
  tick(g, 4, () => !g.animationSystem.isAnimating(g.player));
  g.dungeonSystem.debugWarpTo('entrance');
  return g;
}
/** The cells walkable from (row, col) with nothing broken, solved or opened. */
function walkable(floor, row, col) {
  const solid = new Set(floor.backgroundObjects
    .filter(o => !o.destroyed && (o.data?.solid || o.solid || o.isGap || o.data?.gap))
    .map(o => `${Math.round(o.position.y / C)},${Math.round(o.position.x / C)}`));
  const seen = new Set([`${row},${col}`]);
  const queue = [[row, col]];
  while (queue.length) {
    const [r, c] = queue.pop();
    for (const [nr, nc] of [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]]) {
      const key = `${nr},${nc}`;
      if (seen.has(key) || solid.has(key) || floor.collisionMap[nr]?.[nc] !== false) continue;
      seen.add(key);
      queue.push([nr, nc]);
    }
  }
  return seen;
}

const SCENARIOS = {
  maze(seed, roster, expect) {
    if (roster.possible) return;
    const g = enterMaze(seed, roster);
    const { graph } = g.dungeonSystem.interiorState;
    expect(graph.shape === 'labyrinth', 'L9 is a Labyrinth');
    for (const nodeId of Object.keys(graph.nodes)) {
      const floor = g.dungeonSystem.ensureFloorGenerated(nodeId);
      expect(floor.kind !== 'vault' && !floor.stairsUpObj, `${nodeId} has no Vault and no way up`);
      const landings = floor.descents.map(d => landingCellFor(d.row, d.col, FOOTPRINT_CONTRACT));
      const reached = walkable(floor, landings[0].row, landings[0].col);
      landings.forEach((cell, i) => expect(reached.has(`${cell.row},${cell.col}`),
        `${nodeId} (${floor.templateName ?? 'bare'}): ${floor.descents[i].id} can be walked to from ${floor.descents[0].id}`));
      stats.floors++;
      for (const descent of floor.descents) {
        g.dungeonSystem.debugWarpTo(nodeId);
        const here = g.activeFloor.descents.find(d => d.id === descent.id);
        g.dungeonSystem._descend(here);
        const there = g.activeFloor;
        const end = there.descents.find(d => d.letter === here.letter);
        expect(end?.destination.node === nodeId, `${nodeId}'s ${here.letter} leads back from ${there.nodeId}`);
        if (!end) continue;
        const dist = Math.hypot(g.player.position.x - end.col * C, g.player.position.y - end.row * C);
        expect(dist <= C * 2, `${nodeId}'s ${here.letter} comes out beside its other end (${dist}px)`);
      }
    }
  },
  forced(seed, roster, expect) {
    for (const depth of [7, 8, 9]) {
      const g = inGray(seed, roster, depth);
      expect(clearRoom(g), `L${depth} clears`);
      const { exits } = g.currentRoom;
      expect(!!exits.north?.gate === depth > 7, `L${depth} ${depth > 7 ? 'forces' : 'does not force'} north`);
      if (depth > 7) expect(northOnly(exits), `L${depth} leads only north (${JSON.stringify(exits)})`);
    }
  },
  dungeon(seed, roster, expect) {
    const g = inGray(seed, roster, 8);
    clearRoom(g);
    const { letter } = g.currentRoom.exits.north;
    expect((letter === 'D') === !roster.possible, `L8's north is ${letter}`);
    expect(goNorth(g), 'the north of L8 is walked');
    expect(g.zoneDepths.gray === 9 && g.currentRoom.zone === 'gray', `it arrives at gray L9 (${g.currentRoom.zone} L${g.zoneDepths.gray})`);
    if (!roster.possible) expect(!!g.currentRoom.dungeon, 'L9 holds a Dungeon');
    clearRoom(g);
    expect(northOnly(g.currentRoom.exits), 'L9 leads only north');
    expect(goNorth(g), 'the north of L9 is walked');
    expect(g.zoneDepths.gray === 10 && g.grayZoneSystem.mistOutActive, `L10 starts the mist (L${g.zoneDepths.gray})`);
  },
  late(seed, roster, expect) {
    if (!roster.possible) return;
    const g = inGray(seed, roster, 8);
    clearRoom(g);
    setRoster(g, ROSTERS[0]);
    g.zoneSystem.reapplyGatesOnRestore(g);
    expect(g.currentRoom.exits.north.letter === 'D', 'the restored L8 leads to the Dungeon');
  },
  streak(seed, roster, expect) {
    const g = inGray(seed, roster, 8);
    clearRoom(g);
    g.threeRoomSystem._northStreak = 2;
    goNorth(g);
    expect(g.currentRoom.scriptName !== 'threeRoom', 'a forced north is not the third north');
  },
};

let runs = 0;
for (const seed of SEEDS) {
  for (const roster of ROSTERS) {
    for (const [name, run] of Object.entries(SCENARIOS)) {
      const expect = report(`${name} (${roster.name})`, seed);
      try { run(seed, roster, expect); } catch (e) { expect(false, e.stack); }
      unseed();
      runs++;
    }
  }
}
console.log = log;
log(failures ? `Gray Dungeon check: ${failures} failure(s)` : `Gray Dungeon check OK (${SEEDS.length} seeds, ${runs} scenarios)`);
process.exit(failures ? 1 : 0);
