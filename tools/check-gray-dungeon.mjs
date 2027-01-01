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
//   feral    Feral Gray, once a seed: 20 max HP, his alone; a held direction charges the leap, a tap
//            flies at the floor, neither is a dodge roll or spares him damage;
//            it pins an enemy (never a Boss) for three hits of 1, and damage
//            taken breaks the hold; held SPACE scratches left, right, left at
//            twice the Punch's pace, each landing, and keeps the empty hand;
//            weapons land 1 lower, down to 0.
//   breakout a mist-out with Feral Gray never met: the mist stays shut until
//            SPACE, recedes from a Gray Dungeon at L1 with nobody at its door,
//            then the player is Feral Gray in a cage in an empty cell, 20 HP
//            and bare-handed. The bars stop a step and a leap; any keys break
//            them, a held one doesn't; the stairs lead out to that door. With
//            Feral Gray found, fallen or taken, or a third hero taken, a
//            mist-out goes where it always did.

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
  '/src/entities/Enemy.js', '/src/entities/bossTest.js',
]);
const { Item } = modules['/src/entities/Item.js'];
const { CHARACTER_TYPES } = modules['/src/data/characters.js'];
const { createCharacterLoadout } = modules['/src/systems/characterLoadout.js'];
const { Enemy } = modules['/src/entities/Enemy.js'];
const { canBeConsumed } = modules['/src/entities/bossTest.js'];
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

const PREY = 'o'; // a Slime, whose goo must not break the hold
const LIGHT_PREY = 'r'; // a Rat, light enough to be shoved out of a pin
const HEROES = ['default', 'green', 'red', 'cyan', 'yellow', 'gray'];
function onFloor(g, nodeId) {
  g.dungeonSystem.debugWarpTo(nodeId);
  for (const e of [...g.activeFloor.enemies]) g.physicsSystem.removeEntity(e);
  g.activeFloor.enemies.length = 0;
  return g.activeFloor;
}
/** The staircase ids that lead from the floor underfoot to `goal`, shortest way. */
function stairsTo(g, goal) {
  const start = g.activeFloor.nodeId;
  const ways = new Map([[start, []]]);
  for (const nodeId of ways.keys()) {
    if (nodeId === goal) break;
    for (const stair of g.dungeonSystem.ensureFloorGenerated(nodeId).descents) {
      const next = stair.destination.node;
      if (!ways.has(next)) ways.set(next, [...ways.get(nodeId), stair.id]);
    }
  }
  return ways.get(goal) ?? [];
}
function standAt(g, obj) {
  g.player.position.x = obj.position.x;
  g.player.position.y = obj.position.y + C;
}

/** Feral Gray in an open, enemy-free room, empty-handed. */
function asFeralGray(seed, character = 'gray') {
  const g = inGray(seed, ROSTERS[0], 5);
  clearRoom(g);
  tick(g, 4, () => !g.animationSystem.isAnimating(g.player));
  g.currentRoom.backgroundObjects.length = 0;
  for (let row = 1; row < 29; row++) for (let col = 1; col < 29; col++) g.currentRoom.collisionMap[row][col] = false;
  g.items.length = 0;
  g.activeCharacterType = character;
  g.characterSystem.applyCharacterType(character);
  g.player.quickSlots = [null, null, null];
  place(g, 8 * C, MIDDLE);
  return g;
}
function place(g, x, y) {
  g.player.position.x = x;
  g.player.position.y = y;
  g.player.velocity.vx = g.player.velocity.vy = 0;
  g.player.invulnerabilityTimer = 0;
}
/** A still enemy `gap` px to the right of the player. */
function target(g, char, gap) {
  const e = new Enemy(char, g.player.position.x + gap, g.player.position.y, 5);
  e.setCollisionMap(g.currentRoom.collisionMap);
  e.setBackgroundObjects([]);
  e.setGame(g);
  e.setRoom(g.currentRoom);
  e.hp = e.maxHp = 50;
  e.speed = 0;
  // Its clocks run and it never acts: what hits it is the only thing under test.
  const update = e.update.bind(e);
  e.update = dt => { e.attackTimer = 9; update(dt); return {}; };
  g.physicsSystem.addEntity(e);
  g.currentRoom.enemies.push(e);
  return e;
}
/** Holds → for `held` seconds, lets go, and reports the flight. */
function leapRight(g, held) {
  const from = g.player.position.x;
  g.arrowKeys.ArrowRight = true;
  tick(g, held);
  g.arrowKeys.ArrowRight = false;
  let flew = false;
  let rolled = false;
  tick(g, 0.6, () => {
    flew ||= g.player.leap.phase === 'flying';
    rolled ||= g.player.dodgeRoll.active;
    return flew && g.player.leap.phase === null;
  });
  return { flew, rolled, distance: g.player.position.x - from };
}

const SCENARIOS = {
  feral(seed, roster, expect) {
    if (roster !== ROSTERS[0]) return;
    let g = construct(Game, seed);
    seedAll(seed);
    g.enterRestState();
    g.characterSystem.unlockCharacter('gray');
    const health = () => `${g.player.hp}/${g.player.maxHp}`;
    const base = health();
    g.characterSystem.swapWithCharacter('gray');
    expect(health() === '20/20', `20 HP in REST (${health()})`);
    g.player.hp = 15;
    g.enterExploreState('north');
    g.enterExploreState('north');
    expect(g.player.maxHp === 20 && g.player.hp === 15, `kept from room to room (${health()})`);
    g.enterRestState();
    expect(health() === '20/20', `healed to 20 by REST (${health()})`);
    g.characterSystem.swapWithCharacter('default');
    expect(health() === base, `and not left to the next hero (${health()})`);

    g = asFeralGray(seed);
    const tap = leapRight(g, DT);
    g = asFeralGray(seed);
    const full = leapRight(g, 0.8);
    expect(tap.flew && !tap.rolled && tap.distance > 2 * C, `a tap leaps (${JSON.stringify(tap)})`);
    expect(full.distance > tap.distance * 1.5, `a charged leap goes further (${full.distance} against ${tap.distance})`);

    g = asFeralGray(seed);
    g.arrowKeys.ArrowRight = true;
    tick(g, DT);
    g.arrowKeys.ArrowRight = false;
    tick(g, 1, () => g.player.leap.phase === 'flying');
    g.player.invulnerabilityTimer = 0;
    expect(g.player.takeDamage(1, {}) !== false && g.player.leap.phase === 'flying', 'damage lands in the air');
    tick(g, DT);
    expect(g.player.leap.phase === 'flying', 'and does not stop the leap');

    for (const [char, isBoss] of [[PREY, false], [LIGHT_PREY, false], [PREY, true]]) {
      g = asFeralGray(seed);
      const e = target(g, char, 2 * C);
      e.isBoss = e.isBossEntity = isBoss;
      const who = isBoss ? 'a Boss' : e.data.name;
      expect(canBeConsumed(e) === !isBoss, `${who} ${isBoss ? 'cannot' : 'can'} be pinned`);
      leapRight(g, DT);
      expect(50 - e.hp === 3, `the leap strikes ${who} three times for 1 (${50 - e.hp})`);
      expect((e.pinnedDuration > 0) === !isBoss, `${who} pinned: ${e.pinnedDuration}`);
    }

    g = asFeralGray(seed);
    let e = target(g, PREY, 2 * C);
    g.arrowKeys.ArrowRight = true;
    tick(g, DT);
    g.arrowKeys.ArrowRight = false;
    tick(g, 1, () => g.player.leap.phase === 'grapple');
    expect(e.pinnedDuration > 0, 'the grapple pins at once');
    g.player.invulnerabilityTimer = 0;
    g.player.takeDamage(1, {});
    g.update(DT);
    expect(g.player.leap.phase === null && !(e.pinnedDuration > 0) && 50 - e.hp < 3, 'damage breaks the grapple and the pin');

    const blows = character => {
      g = asFeralGray(seed, character);
      g.player.quickSlots[1] = new Item('†', 0, 0);
      g.player.facing = { x: 1, y: 0 };
      e = target(g, PREY, C);
      e.hp = e.maxHp = 500;
      const slot = g.player.activeSlotIndex;
      const hands = [];
      let last = null;
      g.keys.space = true;
      g.handleSpacePress();
      tick(g, 1.5, () => {
        e.position.x = g.player.position.x + C;
        e.position.y = g.player.position.y;
        const [punch] = g.punchSystem.punches.slice(-1);
        if (punch && punch !== last) { last = punch; hands.push(punch.scratch); }
      });
      g.keys.space = false;
      return { hands, hits: 500 - e.hp, kept: g.player.activeSlotIndex === slot };
    };
    const scratch = blows('gray');
    expect(scratch.hands.length >= 9 && scratch.hands.every((h, i) => h === (i % 2 ? 'right' : 'left')), `held SPACE alternates hands (${scratch.hands})`);
    expect(scratch.hits >= scratch.hands.length - 1, `every scratch lands (${scratch.hits} of ${scratch.hands.length})`);
    expect(scratch.kept, 'the hand stays empty');
    const punch = blows('default');
    expect(punch.hands.length === 1 && punch.hands[0] === null && !punch.kept, `another hero punches once and the hand returns (${JSON.stringify(punch)})`);

    for (const [damage, lands] of [[4, 3], [1, 0]]) {
      g = asFeralGray(seed);
      e = target(g, PREY, C);
      g.combatSystem.createAttack({ type: 'melee', position: { ...e.position }, width: C, height: C, damage, duration: 0.1, owner: g.player, color: '#fff' }, [e]);
      tick(g, 0.2);
      expect(50 - e.hp === lands, `a weapon's ${damage} lands ${50 - e.hp}, not ${lands}`);
    }
  },
  breakout(seed, roster, expect) {
    const takenBefore = roster.taken.length;
    const mistOut = (known = {}) => {
      const g = inGray(seed, roster, 10);
      for (const [list, hero] of Object.entries(known)) g[list].push(hero);
      tick(g, 12, () => g.pauseSystem.isPaused() || g.stateMachine.currentState !== 'EXPLORE' || g.currentRoom.zone !== 'gray' || g.mistBattleSystem.active);
      return g;
    };

    // Feral Gray already met: no breakout, whatever became of them.
    for (const list of ['unlockedCharacters', 'deadCharacters']) {
      expect(!mistOut({ [list]: 'gray' }).breakoutSystem.hidesPlayer, `no breakout with gray in ${list}`);
    }
    if (!takenBefore) expect(!mistOut({ lostCharacters: 'gray' }).breakoutSystem.hidesPlayer, 'no breakout with gray taken');

    const g = mistOut();
    if (takenBefore >= 2) {
      expect(!g.breakoutSystem.hidesPlayer, 'a third hero taken opens the Mist Battle instead');
      return;
    }
    const taken = g.activeCharacterType;
    expect(g.breakoutSystem.stage === 'closed', `the mist stays shut (${g.breakoutSystem.stage})`);
    const space = { key: ' ', repeat: false, preventDefault() {} };
    g.pauseSystem.handleKeydown(space);
    expect(g.breakoutSystem.stage === 'closed', 'a SPACE mashed at the close does not skip it');
    tick(g, 2);
    g.pauseSystem.handleKeydown(space);
    expect(g.breakoutSystem.stage === 'parting', 'SPACE goes on');
    expect(g.currentRoom.zone === 'gray' && !!g.currentRoom.dungeon && g.zoneDepths.gray === 1, 'to a Gray Dungeon at L1');
    const door = { ...g.player.position };
    expect(!g.currentRoom.collisionMap[door.y / C][door.x / C], 'the ground below its door is open');
    expect(tick(g, 8, () => !g.pauseSystem.isPaused()), 'the framing shot ends by itself');

    const floor = g.activeFloor;
    const { cage } = g.breakoutSystem;
    expect(!!cage && floor.kind === 'heroCell', 'the player wakes in a cage in a cell');
    expect(floor.captives.length === 1, 'nobody else is held there');
    const basements = Object.values(g.dungeonSystem.interiorState.graph.nodes).map(n => n.basement);
    expect(floor.basement === Math.max(...basements) && floor.basement === 7, `on the bottom floor (B-${floor.basement})`);
    expect(g.activeCharacterType === 'gray' && g.player.characterType === 'gray', 'as Feral Gray');
    expect(g.lostCharacters.includes(taken), `${taken} stays taken`);
    expect(g.player.hp === 20 && g.player.maxHp === 20, `at 20 HP (${g.player.hp}/${g.player.maxHp})`);
    expect(g.player.quickSlots.every(slot => !slot) && !g.inventorySystem.equippedArmor, 'with nothing in hand');
    const inside = () => ['x', 'y'].every(axis => Math.abs(g.player.position[axis] - cage.position[axis]) <= C);
    for (const key of ['w', 'a', 's', 'd']) {
      g.keys[key] = true;
      let held = true;
      tick(g, 0.6, () => { held = held && inside(); return false; });
      expect(held, `the bars stop ${key}`);
      g.keys[key] = false;
    }
    expect(!g.captiveSystem.checkCaptiveInteraction(), 'SPACE does not simply open it');
    for (let i = 0; i < 40; i++) g.breakoutSystem.struggle({ key: 'd', repeat: true });
    expect(!cage.cageDestroyed, 'a held key does not break it');
    expect(!g.unlockedCharacters.includes('gray'), 'not acquired until it breaks');
    let said = null;
    const show = g.showPickupMessage.bind(g);
    g.showPickupMessage = text => { said = text; show(text); };
    const keys = ['w', 'q', ' ', 'ArrowUp', 'Shift'];
    for (let i = 0; i < 14; i++) {
      expect(!cage.cageDestroyed, `it holds for ${i}`);
      g.breakoutSystem.struggle({ key: keys[i % keys.length], repeat: false });
      tick(g, 0.05);
    }
    expect(cage.cageDestroyed && g.unlockedCharacters.includes('gray'), 'fourteen struggles break it');
    expect(said === 'Acquired Feral Gray', `and say so (${said})`);

    const reach = walkable(floor, Math.round(cage.position.y / C), Math.round(cage.position.x / C));
    for (const stair of floor.descents) {
      const landing = landingCellFor(stair.row, stair.col, FOOTPRINT_CONTRACT);
      expect(reach.has(`${landing.row},${landing.col}`), `${stair.letter} can be walked to`);
    }
    // SPACE on a staircase up from the bottom floor, then back down the same one.
    const played = [];
    const { stairTransition } = g.dungeonSystem;
    const begin = stairTransition.begin.bind(stairTransition);
    stairTransition.begin = (direction, land) => { played.push(direction); begin(direction, land); };
    let stair = floor.descents[0];
    for (const [direction, basement] of [['up', 6], ['down', 7]]) {
      tick(g, 1);
      for (const e of g._activeEnemies()) e.hp = 0;
      Object.assign(g.player.position, stair.obj.position);
      const { letter } = stair;
      g.handleSpacePress();
      expect(tick(g, 4, () => !stairTransition.isActive() && g.activeFloor.basement === basement), `SPACE goes ${direction} to B-${basement} (${g.activeFloor.basement})`);
      expect(played.at(-1) === direction, `and plays as going ${direction} (${played})`);
      stair = g.activeFloor.descents.find(d => d.letter === letter);
    }
    for (const id of stairsTo(g, 'entrance')) {
      g.dungeonSystem._descend(g.activeFloor.descents.find(d => d.id === id));
    }
    expect(g.activeFloor.nodeId === 'entrance', 'the stairs lead back to the Entrance');
    g.dungeonSystem._exitDungeon();
    expect(!g.player.inDungeon && g.player.position.x === door.x && g.player.position.y === door.y, 'and out below the door');
    tick(g, 0.5);
    expect(g.stateMachine.currentState === 'EXPLORE', 'the run goes on');
  },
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

    for (const [cell, hero] of Object.entries(cellHeroes)) {
      const { basement } = graph.nodes[cell];
      expect(hero === 'gray' ? basement === 7 : basement >= 5, `${hero} is held on B-${basement}`);
    }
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
      expect(floor.kind !== 'vault' && !floor.stairsUpObj, `${nodeId} has no Vault and no one-way stairs up`);
      expect(floor.basement === graph.nodes[nodeId].basement, `${nodeId} shows its Basement (${floor.basement})`);
      for (const d of floor.descents) {
        const step = graph.nodes[d.destination.node].basement - floor.basement;
        const drawn = d.obj.getRenderPosition().char;
        expect(step === (d.climbs ? -1 : 1) && drawn === (d.climbs ? 'Ʌ' : 'v'), `${nodeId}'s ${d.letter} goes ${step}, drawn ${drawn}`);
      }
      const most = 2 + Math.floor((floor.basement - 1) * 0.25);
      expect(floor.enemies.length <= most, `${nodeId} on B-${floor.basement} holds ${floor.enemies.length} enemies, not over ${most}`);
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
