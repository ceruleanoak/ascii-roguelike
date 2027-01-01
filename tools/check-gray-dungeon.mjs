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
//            Beside that north stands one sign, and SPACE reads it.
//   late     a hero lost after L8 was cleared still turns its north into 'D'.
//   maze     every floor of the L9 Dungeon is built; each staircase comes out
//            beside its other end, which has the same letter; every staircase
//            on a floor can be walked to from every other; nothing is a Vault.
//   heroes   every missing hero is caged, none else; following their color from
//            any colored staircase reaches them; SPACE twice frees them, unhurt,
//            still trained, with only their Starter Weapon; the color is gone.
//   chests   every cell has one chest on its way, which can be walked to; those
//            off a hero's way give back what fallen heroes carried, and say so.
//   streak   three forced norths in a row never call the Three Room.
//   usurpers Z is offered in the Gray however few heroes are left and after the
//            Zenith Gathering, while green's follows both; it opens onto the
//            Three Usurpers, whose stone every exit reaches and SPACE reads.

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

const { Game, modules } = await loadGame([
  '/src/entities/Item.js', '/src/data/characters.js', '/src/systems/characterLoadout.js',
]);
const { Item } = modules['/src/entities/Item.js'];
const { CHARACTER_TYPES } = modules['/src/data/characters.js'];
const { createCharacterLoadout } = modules['/src/systems/characterLoadout.js'];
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

const HEROES = ['default', 'green', 'red', 'cyan', 'yellow'];
function onFloor(g, nodeId) {
  g.dungeonSystem.debugWarpTo(nodeId);
  for (const e of [...g.activeFloor.enemies]) g.physicsSystem.removeEntity(e);
  g.activeFloor.enemies.length = 0;
  return g.activeFloor;
}
function standAt(g, obj) {
  g.player.position.x = obj.position.x;
  g.player.position.y = obj.position.y + C;
}

const SCENARIOS = {
  heroes(seed, roster, expect) {
    if (roster.possible) return;
    const g = inGray(seed, roster, 8);
    const trained = { sword: true };
    for (const hero of roster.dead) {
      g.inventorySystem.characterInventories[hero] = {
        ...createCharacterLoadout(hero), quickSlots: [new Item('⬢', 0, 0), null, null], trainedWeapons: trained, bossMaxHp: 5,
      };
    }
    clearRoom(g);
    goNorth(g);
    tick(g, 4, () => !g.animationSystem.isAnimating(g.player));
    g.dungeonSystem.debugWarpTo('entrance');
    const { graph, cellHeroes } = g.dungeonSystem.interiorState;
    const missing = HEROES.filter(h => h !== g.activeCharacterType && !roster.taken.includes(h)
      && (!roster.unlocked.includes(h) || roster.dead.includes(h)));
    expect(Object.values(cellHeroes).sort().join() === missing.sort().join(),
      `cells hold ${Object.values(cellHeroes)}, missing are ${missing}`);

    for (const [cell, hero] of Object.entries({ ...cellHeroes })) {
      const color = CHARACTER_TYPES[hero].color;
      const colored = id => g.dungeonSystem.ensureFloorGenerated(id).descents.filter(d => g.labyrinthSystem.trailColor(d) === color);
      const starts = Object.keys(graph.nodes).filter(id => id !== cell && colored(id).length);
      expect(starts.length >= 1, `${hero} has a trail`);
      for (const start of starts) {
        let at = start;
        for (let step = 0; step < 6 && at !== cell; step++) at = colored(at)[0]?.destination.node;
        expect(at === cell, `the ${hero} trail from ${start} reaches the cell (${at})`);
      }
      const floor = onFloor(g, cell);
      const [captive] = floor.captives;
      expect(floor.captives.length === 1 && captive.characterType === hero, `${hero} is caged in ${cell}`);
      standAt(g, captive);
      g.handleSpacePress();
      expect(captive.cageDestroyed && !g.unlockedCharacters.includes(hero) === !roster.unlocked.includes(hero), `the first SPACE breaks ${hero}'s cage`);
      tick(g, 0.5);
      standAt(g, captive);
      g.handleSpacePress();
      expect(captive.freed && g.unlockedCharacters.includes(hero) && !g.deadCharacters.includes(hero), `the second SPACE frees ${hero}`);
      expect(!starts.some(id => colored(id).length), `${hero}'s trail is gone`);
      const loadout = g.inventorySystem.characterInventories[hero];
      if (roster.dead.includes(hero)) {
        expect(loadout.trainedWeapons === trained && loadout.bossMaxHp === 5, `${hero} keeps what they learned`);
        expect((loadout.quickSlots[0]?.char ?? null) === (CHARACTER_TYPES[hero].starterWeapon ?? null)
          && !loadout.quickSlots[1], `${hero} comes back with only a Starter Weapon`);
      }
    }
    expect(HEROES.every(h => g.unlockedCharacters.includes(h)) && !g.deadCharacters.length, 'every hero can be freed in one visit');
  },
  chests(seed, roster, expect) {
    if (roster.possible) return;
    const g = inGray(seed, roster, 8);
    const hero = g.activeCharacterType;
    // Two heroes' worth, through the real handoff's recorder.
    const lost = [['⬢', '🜛'], [']']].map(chars => chars.map(c => new Item(c, 0, 0)));
    for (const items of lost) {
      g.player.quickSlots = [items[0], items[1] ?? null, null];
      g.labyrinthSystem.recordLostLoadout();
    }
    g.player.quickSlots = [CHARACTER_TYPES[hero].starterWeapon ? new Item(CHARACTER_TYPES[hero].starterWeapon, 0, 0) : null, null, null];
    g.labyrinthSystem.recordLostLoadout();
    expect(g.lostLoadouts.length === 2, `two Lost Loadouts are kept (${g.lostLoadouts.length})`);
    clearRoom(g);
    goNorth(g);
    tick(g, 4, () => !g.animationSystem.isAnimating(g.player));
    // All but two heroes are home, so some ways lead to nobody.
    g.unlockedCharacters = HEROES.filter(h => h !== 'red' && h !== 'cyan');
    g.deadCharacters = [];
    g.dungeonSystem.debugWarpTo('entrance');
    const chests = Object.entries(g.dungeonSystem.interiorState.familiarChests);
    expect(chests.length === 5, `five Familiar Chests (${chests.length})`);
    const empties = chests.filter(([, c]) => !c.onHeroWay);
    expect(empties.length === 3, `three are off a hero's way (${empties.length})`);
    const messages = [];
    const show = g.menuSystem.showPickupMessage;
    g.menuSystem.showPickupMessage = text => messages.push(text);
    const back = [];
    for (const [nodeId, record] of [...chests].sort((a, b) => b[1].onHeroWay - a[1].onHeroWay)) {
      const floor = onFloor(g, nodeId);
      const chest = floor.backgroundObjects.filter(o => o.familiarChest);
      expect(chest.length === 1, `${nodeId} has its chest`);
      if (!chest.length) continue;
      const d = floor.descents[0];
      const landing = landingCellFor(d.row, d.col, FOOTPRINT_CONTRACT);
      const reached = walkable(floor, landing.row, landing.col);
      const row = chest[0].position.y / C, col = chest[0].position.x / C;
      expect([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([r, c]) => reached.has(`${row + r},${col + c}`)), `${nodeId}'s chest can be walked to`);
      const before = new Set(g.items);
      const said = messages.length;
      standAt(g, chest[0]);
      g.interactionSystem.openContainer(chest[0]);
      tick(g, 1.2);
      const dropped = [...g.items].filter(i => !before.has(i));
      const familiar = messages.slice(said).includes('These contents are familiar.');
      expect(dropped.length > 0, `${nodeId}'s chest holds something`);
      if (record.onHeroWay) expect(!familiar, `${nodeId}, on a hero's way, leaves the loadouts to the others`);
      if (familiar) back.push(...dropped);
    }
    g.menuSystem.showPickupMessage = show;
    expect(lost.flat().every(item => back.includes(item)) && back.length === 3, `the very items come back (${back.map(i => i.char)})`);
    expect(g.lostLoadouts.length === 0, 'no Lost Loadout is left over');
  },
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
    const signs = g.neutralCharacters.filter(npc => npc.constructor.name === 'WarningSign');
    expect(signs.length === 1, `L9 has one sign (${signs.length})`);
    if (signs.length) {
      const [sign] = signs;
      expect(Math.abs(sign.position.x - MIDDLE) <= 7 * C && sign.position.y <= 6 * C, 'the sign stands beside the north exit');
      tick(g, 4, () => !g.animationSystem.isAnimating(g.player));
      standAt(g, sign);
      g.handleSpacePress();
      expect(g.dialogueSystem.active?.lines[0] === 'None who strive further will be found.', 'SPACE reads the sign');
      g.dialogueSystem.close();
      g.zoneSystem.reapplyGatesOnRestore(g);
      expect(g.neutralCharacters.filter(npc => npc.constructor.name === 'WarningSign').length === 1, 'a restored L9 keeps one sign');
    }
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
  usurpers(seed, roster, expect) {
    const g = inGray(seed, roster, 4);
    const weightIn = zone => g.exitSystem.getLetterWeightsForZone(zone, 4).Z;
    const [gray, green] = [weightIn('gray'), weightIn('green')];
    expect(gray > 0.1, `the Gray offers Z (weight ${gray})`);
    g.zenithGathered = true;
    expect(weightIn('gray') === gray && green > 0 && weightIn('green') === 0, 'the Gathering retires only green\'s Z');

    clearRoom(g);
    g.currentRoom.exits.north = { letter: 'Z', color: '#999999' };
    g.updateExitCollisions();
    expect(goNorth(g), 'the Z is walked');
    const room = g.currentRoom;
    expect(room.type === 'THREE_USURPERS' && !room.zenith, `Z opens onto the Three Usurpers (${room.type})`);
    tick(g, 4, () => !g.animationSystem.isAnimating(g.player));
    expect(room.enemies.length === 0, 'nothing fights there');
    expect(room.backgroundObjects.filter(o => o.char === '@').length === 3, 'three stone figures stand there');
    const stones = g.neutralCharacters.filter(npc => npc.constructor.name === 'Inscription');
    expect(stones.length === 1, `one stone to read (${stones.length})`);
    const [stone] = stones;
    const reach = walkable(room, Math.round(stone.position.y / C), Math.round(stone.position.x / C));
    for (const spot of ['1,15', '28,15', '15,1', '15,28']) expect(reach.has(spot), `the stone is reached from ${spot}`);
    const props = room.backgroundObjects.filter(o => o.solid || o.data?.solid || o._variantData?.solid);
    const buried = [...g.items, ...(g.ingredients ?? [])].filter(item => item.position && props.some(o =>
      Math.abs(o.position.x - item.position.x) < C / 2 && Math.abs(o.position.y - item.position.y) < C / 2));
    expect(props.length > 100, `the crown is solid (${props.length})`);
    expect(buried.length === 0, `no loot lies inside the crown (${buried.map(item => item.char).join('')})`);
    g.items.length = 0; // loot by the stone would take the SPACE
    standAt(g, stone);
    g.handleSpacePress();
    const told = () => g.dialogueSystem.active?.lines[g.dialogueSystem.active.lineIndex];
    expect(told() === 'Three Usurpers', 'SPACE reads the stone');
    g.dialogueSystem.close();
    g.handleSpacePress();
    expect(told() === 'The meaning of this inscription is unclear.', 'SPACE again reads on');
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
