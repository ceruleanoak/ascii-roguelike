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
//   only the Cinder Hammer      breaks a chain, swung through the real attack
//   breaks a chain              pipeline at its staple; the Onyx Hammer
//                               glances off with `!`; a broken chain's arm
//                               hangs still and never swings again, the other
//                               keeps swinging; met again, it is chained anew.
//   killed, the harp is gone    not with the player, not drawn, for the run.
//   every chain broken          the pure ending: it sinks and nothing hurts it,
//                               the harp plays at the player (and a hit is
//                               put down to the Attuned), then the Chained
//                               holds the harp overhead until it breaks; the
//                               harp is gone, Sacred Alloy drops, the way up
//                               opens, and the Vault entered again is empty.
//
// And what the alloy is for (SmithSystem, red doc slice 5):
//   the Smith forges            the Cinder Hammer and Sacred Alloy into the
//   the Holy Hammer             Holy Hammer, taking both; without the alloy
//                               he takes nothing; an Onyx Hammer alone is
//                               still offered the Cinder Hammer.
//   it smites the undead        a swing at a Skeleton says SMITE and does
//                               double damage; at a Frog, neither.
//   the refiner's fire          the Smith's line to an Onyx Hammer in hand.
//   the THREE's top slot        reads the true 3 for the Holy Hammer only,
//                               not the Onyx or Cinder Hammer.
//
// Each seed rolls its own Dungeon, with the RNG seeded for the whole run, so
// a failure replays with --seed N.
//
//   node tools/check-dungeon-bosses.mjs [--seeds N] [--from S] [--seed S]

import { loadGame, construct, seedAll, unseed } from './lib/headless-game.mjs';
import { GRID } from '../src/game/GameConfig.js';
import { TURNED_TIME } from '../src/entities/TheChained.js';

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
const STAND_BACK = { x: 12 * C, y: 7.5 * C };  // well clear of it, the harp in range
const BESIDE_IT  = { x: 6.9 * C, y: 16.5 * C }; // just off the face's left edge
const HARP_KILL_SECONDS = [45, 75];             // about a minute (proposed value)

const { Game, modules } = await loadGame(['/src/entities/Item.js', '/src/entities/Enemy.js', '/src/systems/affinityDamageBonus.js']);
const { Item } = modules['/src/entities/Item.js'];
const { Enemy } = modules['/src/entities/Enemy.js'];
const { applyAffinityDamageBonus } = modules['/src/systems/affinityDamageBonus.js'];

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
    expect(r.g.chainedEndingThisRun === 'killed', `${at}: dead, the ending is 'killed' (${r.g.chainedEndingThisRun})`);
    const harp = r.g.attunedSystem;
    expect(harp.isGone() && !harp.isWithPlayer() && !harp.isVisible(),
      `${at}: killed, the Attuned has disappeared`);
    r.g.dungeonBossSystem.onFloorActivated(floor);
    expect(!r.g.dungeonBossSystem.theChained.chained && !floor.stairsUpLocked,
      `${at}: the Vault entered again holds nothing, its way up open`);
  } finally { unseed(); }

  // Beside it with the harp: a swing at the harp hurts the player in its way.
  // Its aim scatters, so an unlucky seed (134) goes nearly 50s before a fist
  // lands; a minute is the window.
  r = fight(seed, BESIDE_IT, { seconds: 60 });
  try {
    expect(r.lost > 0, `${at}: beside it for 60s with the harp, the player was never hit`);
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

/**
 * The player, holding `weaponChar`, swings once at `staple` from the cell
 * beside it, through the real attack pipeline (Item.createMeleeAttack →
 * CombatSystem), and the world plays on for `seconds`. Returns which arms
 * swung meanwhile and whether a `!` glance came up.
 */
function swingAtStaple(g, staple, weaponChar, seconds = 1.5) {
  const side = staple.obj.position.x < C * 12 ? 1 : -1; // stand on the room's side of it
  const at = { x: staple.obj.position.x + side * C, y: staple.obj.position.y };
  standAt(g, at);
  g.player.facing = { x: -side, y: 0 };
  const numbersBefore = g.combatSystem.damageNumbers.length;
  g.combatSystem.createAttack(new Item(weaponChar, 0, 0).createMeleeAttack(g.player), g.activeFloor.enemies);
  let glanced = false;
  const swung = new Set();
  for (let t = 0; t < seconds; t += DT) {
    standAt(g, at);
    g.update(DT);
    glanced ||= g.combatSystem.damageNumbers.slice(numbersBefore).some(n => n.value === '!');
    for (const arm of g.dungeonBossSystem.theChained.chained?.arms ?? []) {
      if (arm.state === 'sweep') swung.add(arm.side);
    }
  }
  return { glanced, swung };
}

for (const seed of SEEDS) {
  const at = `seed ${seed} red chains`;
  const g = inVault('red', seed);
  try {
    g.player.maxHp = 1e6;
    g.player.hp = 1e6;
    const sys = g.dungeonBossSystem.theChained;
    const chained = sys.chained;
    const [left, right] = sys.staples;
    expect(sys.staples.length === 2 && sys.staples.every(s => g.activeFloor.backgroundObjects.includes(s.obj)),
      `${at}: two staples stand in the wall`);

    let r = swingAtStaple(g, left, '⬢');
    expect(!left.arm.broken, `${at}: the Onyx Hammer broke a chain`);
    expect(r.glanced, `${at}: the Onyx Hammer didn't glance off with '!'`);

    swingAtStaple(g, left, '⫪');
    expect(left.arm.broken && !right.arm.broken, `${at}: the Cinder Hammer broke the left chain, and only it`);
    r = swingAtStaple(g, left, '⫪', 12);
    expect(left.arm.state === 'limp' && !r.swung.has(left.arm.side),
      `${at}: the left arm, its chain broken, swung again (state ${left.arm.state})`);
    expect(r.swung.has(right.arm.side), `${at}: the right arm, still chained, stopped swinging`);

    swingAtStaple(g, right, '⫪');
    r = swingAtStaple(g, right, '⫪', 8);
    expect(chained.unchained(), `${at}: both chains broken`);
    expect(r.swung.size === 0, `${at}: both chains broken, an arm still swung`);

    // Left and met again: chained anew, and still just two staples.
    g.dungeonBossSystem.reset();
    g.dungeonBossSystem.onFloorActivated(g.activeFloor);
    const again = sys.chained;
    expect(!!again && again !== chained && again.arms.every(a => !a.broken),
      `${at}: met again, it is chained anew`);
    const staples = g.activeFloor.backgroundObjects.filter(o => o.char === left.obj.char && o.data?.name === 'Staple');
    expect(staples.length === 2, `${at}: met again, ${staples.length} staples in the wall (want 2)`);
  } finally { unseed(); }
}

// The pure ending, played out: both chains broken with the Cinder Hammer, the
// player standing back by the way in.
for (const seed of SEEDS) {
  const at = `seed ${seed} red pure ending`;
  const g = inVault('red', seed);
  try {
    g.dungeonSystem.interiorState.attuned.joined = true;
    g.attunedSystem.onFloorActivated(g.activeFloor);
    g.player.maxHp = 1e6;
    g.player.hp = 1e6;
    const sys = g.dungeonBossSystem.theChained;
    const chained = sys.chained;
    for (const staple of sys.staples) swingAtStaple(g, staple, '⫪', 0.5);
    expect(chained.unchained() && chained.isEnding(), `${at}: both chains broken, its ending began`);
    const hpAtEnd = chained.hp;
    expect(chained.takeDamage(5, 'check', { kind: 'melee' }) === false, `${at}: unchained, a hit hurt it`);

    const harp = g.attunedSystem;
    let lostTurned = 0, creditedHarp = false, heldOff = 0, heldTicks = 0;
    let t = 0;
    const limit = TURNED_TIME + 10;
    for (; t < limit && !g.chainedEndingThisRun; t += DT) {
      standAt(g, STAND_BACK);
      const before = g.player.hp;
      g.update(DT);
      if (g.player.hp < before && chained.ending === 'waiting') {
        lostTurned += before - g.player.hp;
        creditedHarp ||= g.player._lastDamageCause === harp.harp;
      }
      if ((chained.ending === 'holding') && !g.chainedEndingThisRun) {
        heldTicks++;
        const mid = { x: harp.harp.position.x + C / 2, y: harp.harp.position.y + C / 2 };
        const h = chained.holdPoint();
        if (Math.hypot(mid.x - h.x, mid.y - h.y) > 2) heldOff++;
      }
    }
    const floor = g.activeFloor;
    expect(chained.hp === hpAtEnd, `${at}: unchained, it lost HP (${hpAtEnd} → ${chained.hp})`);
    expect(lostTurned > 0, `${at}: turned, the harp never hurt the player`);
    expect(creditedHarp, `${at}: a turned harp's hit wasn't put down to the Attuned`);
    expect(heldTicks > 0 && heldOff === 0, `${at}: the harp wasn't held overhead (${heldOff}/${heldTicks} ticks off)`);
    expect(g.chainedEndingThisRun === 'pure', `${at}: within ${limit}s the ending is 'pure' (${g.chainedEndingThisRun})`);
    expect(harp.isGone() && !harp.isVisible() && !harp.isWithPlayer(), `${at}: the Attuned is destroyed`);
    expect(g.ingredients.some(i => i.char === 'A'), `${at}: Sacred Alloy dropped`);
    expect(!floor.stairsUpLocked, `${at}: the way up opens`);
    expect(!floor.enemies.length && !g.dungeonBossSystem.isEncounterLive(), `${at}: the fight is over`);
    g.dungeonBossSystem.reset();
    g.dungeonBossSystem.onFloorActivated(floor);
    expect(!sys.chained && !floor.stairsUpLocked, `${at}: the Vault entered again holds nothing`);
  } finally { unseed(); }
}

/** Fresh Game, RNG seeded until unseed(), standing by the Smith in Red's Forge Room. */
function atTheForge(seed) {
  const game = construct(Game, seed);
  seedAll(seed);
  game.enterRestState();
  game.enterExploreState('north');
  game.stateMachine.currentState = 'EXPLORE';
  game.currentRoom.zone = 'red';
  if (!game.currentRoom.dungeon) game.roomGenerator.generateDungeonRoom(game.currentRoom);
  game.dungeonSystem.rollVisit();
  const nodes = game.dungeonSystem.interiorState.graph.nodes;
  game.dungeonSystem.debugWarpTo(Object.keys(nodes).find(id => nodes[id].kind === 'forgeRoom'));
  const smith = game.interiorManager.activeNpcs().find(n => n.persuadeOwner === 'smithSystem');
  smith.spokenOnce = true;
  game.player.position.x = smith.position.x;
  game.player.position.y = smith.position.y + C;
  return game;
}

/** SPACE at the Smith, then confirm once his input lockout has passed. */
function forgeAtSmith(g) {
  const opened = g.smithSystem.trySpacePress();
  if (opened) { g.smithSystem.inputReadyAt = 0; g.smithSystem._forge(); }
  if (g.pauseSystem.activeModal === g.smithSystem) g.pauseSystem.closeModal();
  return opened;
}

/** One Holy Hammer swing at a fresh enemy pinned in front of the player: damage, and the words it raised. */
function holySwingAt(g, enemyChar) {
  const p = g.player;
  p.facing = { x: 1, y: 0 };
  const e = new Enemy(enemyChar, p.position.x + 20, p.position.y);
  e.hp = e.maxHp = 999;
  const pin = { x: e.position.x, y: e.position.y };
  g.activeFloor.enemies.push(e);
  g.combatSystem.createAttack(new Item('⫧', 0, 0).createMeleeAttack(p), g.activeFloor.enemies);
  const words = new Set();
  for (let t = 0; t < 1.2; t += DT) {
    e.position.x = pin.x; e.position.y = pin.y;
    g.update(DT);
    for (const n of g.combatSystem.damageNumbers) if (typeof n.value === 'string') words.add(n.value);
  }
  g.activeFloor.enemies.splice(g.activeFloor.enemies.indexOf(e), 1);
  g.combatSystem.damageNumbers.length = 0;
  return { took: 999 - e.hp, words, enemy: e };
}

for (const seed of SEEDS) {
  const at = `seed ${seed} red forge`;
  const g = atTheForge(seed);
  try {
    const inv = g.inventorySystem;
    const p = g.player;
    p.quickSlots[0] = new Item('⫪', 0, 0);
    expect(g.smithSystem.forge()?.product === '⫧', `${at}: a Cinder Hammer isn't offered the Holy Hammer`);
    forgeAtSmith(g);
    expect(inv.countItemChar('⫪', p) === 1 && inv.countItemChar('⫧', p) === 0,
      `${at}: without Sacred Alloy, the Smith took the hammer or forged`);
    g.addIngredient('A');
    expect(forgeAtSmith(g), `${at}: SPACE at the Smith didn't open the forge`);
    expect(inv.countItemChar('⫧', p) === 1 && inv.countItemChar('⫪', p) === 0 && inv.countIngredient('A') === 0,
      `${at}: the Smith didn't turn the Cinder Hammer and the alloy into the Holy Hammer`);

    const bones = holySwingAt(g, 'S');
    const frog = holySwingAt(g, 'g');
    expect(bones.took > 0 && bones.words.has('SMITE'), `${at}: a Holy Hammer hit on a Skeleton didn't SMITE (${bones.took})`);
    expect(frog.took > 0 && !frog.words.has('SMITE'), `${at}: a Holy Hammer hit on a Frog said SMITE (${frog.took})`);
    const holy = new Item('⫧', 0, 0).createMeleeAttack(p);
    expect(applyAffinityDamageBonus(3, holy, bones.enemy) === 6 && applyAffinityDamageBonus(3, holy, frog.enemy) === 3,
      `${at}: the Holy Hammer doesn't do double, and only to the undead`);

    p.quickSlots[0] = new Item('⬢', 0, 0);
    expect(g.smithSystem.forge()?.product === '⫪', `${at}: an Onyx Hammer isn't offered the Cinder Hammer`);
    const smith = g.interiorManager.activeNpcs().find(n => n.persuadeOwner === 'smithSystem');
    p.activeSlotIndex = 0;
    const toOnyx = smith.getDialogueLines(g).join(' ');
    p.quickSlots[0] = null;
    const toNone = smith.getDialogueLines(g).join(' ');
    expect(/REFINER'S FIRE/.test(toOnyx) && !/REFINER'S FIRE/.test(toNone),
      `${at}: the refiner's fire isn't said to an Onyx Hammer in hand alone (${toOnyx} / ${toNone})`);

    // The THREE's reading: a room of three filled slots, the true 3's Experience
    // and Convention, and each hammer in turn on top.
    const slot = char => ({ threeFilled: true, threeCracked: false, threeOffering: char });
    const reads = top => g.threeRoomSystem.readOffering({ backgroundObjects: [] , __slots: [slot(top), slot('⊙'), slot('🜛')] });
    const three = g.threeRoomSystem;
    const realSlots = three._slots;
    three._slots = room => room.__slots;
    try {
      expect(reads('⫧') === 'true-three', `${at}: the THREE didn't read the Holy Hammer as the true 3 (${reads('⫧')})`);
      for (const hammer of ['⬢', '⫪']) {
        expect(reads(hammer) === 'power-trio', `${at}: the THREE read ${hammer} as the true 3`);
      }
    } finally { three._slots = realSlots; }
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
