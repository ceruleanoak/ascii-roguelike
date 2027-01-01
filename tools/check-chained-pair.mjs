// Chained pair gate — drives the real Game (tools/lib/headless-game.mjs)
// through Red's Pyramid quest behind the Justice Slot, the two chained
// creatures (ChainedPairSystem, claudedocs/dungeon-boss-red.md), over many
// seeds. Each seed rolls its own Dungeon and its own sides, and the RNG stays
// seeded for the whole run, so a failure replays with --seed N.
//
//   node tools/check-chained-pair.mjs [--seeds N] [--from S] [--seed S]
//
// Per seed, each on a fresh Game warped to the Pyramid:
//   spawn    two creatures, one raging and one calm, on the roster, uncounted,
//            no loot; the Justice Slot blank; neither strays past its chain
//            while the player stands between them.
//   glance   a non-hammer at a post and a hammer at a creature break nothing.
//   right    a real Hammer swing at the raging one's post (through
//            CombatSystem) frees it: harmless, the Slot shows ⊥, it walks off
//            and is gone; HAMMER names the Slot and the Vault stays shut.
//   wrong    freeing the calm one turns it hostile and the Slot stays blank;
//            freeing the raging one after that changes nothing; leaving the
//            floor and coming back puts the pair back, with nothing left over.
//   harp     with the Attuned along, the harp kills the raging one and never
//            touches the calm one, and that death is the wrong choice.
//   friends  a companion crow never takes either creature as its target.
// And once: Green's Pyramid has no pair and all three Slots showing.

import { loadGame, construct, seedAll, unseed } from './lib/headless-game.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i === -1 ? fallback : Number(process.argv[i + 1]);
};
const single = arg('--seed', null);
const SEEDS = single !== null ? [single]
  : Array.from({ length: arg('--seeds', 40) }, (_, i) => arg('--from', 1) + i);

const { Game, modules } = await loadGame(['/src/entities/Item.js', '/src/entities/Enemy.js']);
const { Item } = modules['/src/entities/Item.js'];
const DT = 1 / 60;
const C = 16;

/** Fresh Game, its RNG seeded until `done`, standing in `zone`'s Pyramid. */
function inPyramid(zone, seed) {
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
  game.dungeonSystem.debugWarpTo('pyramid');
  return game;
}
const done = () => unseed();

/** Ticks up to `seconds`, the player kept alive; stops early when `until` is true. */
function tick(game, seconds, until) {
  for (let i = 0; i < seconds / DT; i++) {
    game.player.hp = game.player.maxHp;
    game.update(DT);
    if (until?.()) return true;
  }
  return false;
}
const pairOf = g => g.activeFloor.chainedPair;
const role = (g, r) => pairOf(g).creatures.find(c => c.chainedCreature.role === r);
const justice = g => g.activeFloor.pyramidSlots.justice;
const postHit = (g, creature, weaponSubtype) =>
  g.chainedPairSystem.onPostHit({ owner: g.player, weaponSubtype }, creature.chainedCreature.post.obj);
const furthestFromPost = c => {
  const { x, y } = c.chainedCreature.post.obj.position;
  return Math.hypot(c.position.x - x, c.position.y - y);
};
const standAt = (g, col, row) => { g.player.position.x = col * C; g.player.position.y = row * C; };

/** Swing a Hammer from beside the post, facing it, the way the player would. */
function swingHammerAt(g, creature) {
  const post = creature.chainedCreature.post.obj;
  const side = post.position.x < 12 * C ? 1 : -1;
  g.player.position.x = post.position.x + side * C;
  g.player.position.y = post.position.y;
  g.player.facing = { x: -side, y: 0 };
  g.combatSystem.addAttack(new Item('⊥', 0, 0).executeAttack(g.player), g._activeEnemies());
  return tick(g, 1.5, () => creature.chainedCreature.freed);
}

const SCENARIOS = {
  spawn(g, expect) {
    const pair = pairOf(g);
    expect(pair?.creatures.length === 2, 'two creatures');
    if (!pair || pair.creatures.length !== 2) return;
    expect(!!role(g, 'raging') && !!role(g, 'calm'), 'one raging, one calm');
    expect(pair.creatures.every(c => g.activeFloor.enemies.includes(c) && c.uncounted && c.data.noLoot),
      'on the roster, uncounted, no loot');
    expect(!justice(g).revealed && justice(g).obj.animationChar === ' ', 'Justice Slot blank');
    standAt(g, 12, 8);
    let worst = 0;
    tick(g, 6, () => { for (const c of pair.creatures) worst = Math.max(worst, furthestFromPost(c)); });
    expect(worst <= 2.5 * C + 0.01, `within the chain (furthest ${(worst / C).toFixed(2)} cells)`);
    expect(worst > 1.5 * C, `the raging one strains toward the player (${(worst / C).toFixed(2)} cells)`);
  },

  glance(g, expect) {
    postHit(g, role(g, 'raging'), 'sword');
    expect(!role(g, 'raging').chainedCreature.freed, 'a sword glances off the post');
    role(g, 'raging').takeDamage(1);
    expect(!role(g, 'raging').chainedCreature.freed && pairOf(g).outcome === null, 'hitting the creature breaks nothing');
  },

  right(g, expect) {
    const r = role(g, 'raging');
    expect(swingHammerAt(g, r), 'a Hammer swing at the post breaks the chain');
    expect(r.leash === null && r.data.pacifist, 'the raging one turns harmless');
    expect(pairOf(g).outcome === 'right', 'outcome right');
    expect(justice(g).revealed && justice(g).obj.animationChar === '⊥', 'Justice Slot shows the Hammer');
    standAt(g, 12, 18);
    expect(tick(g, 20, () => !g.activeFloor.enemies.includes(r)), 'it walks off and is gone');
    const slot = justice(g);
    g.player.position.x = slot.obj.position.x;
    g.player.position.y = slot.obj.position.y + C;
    for (const key of 'HAMMER') g.dungeonPuzzleSystem.onKeyDown({ key });
    g.dungeonPuzzleSystem.onKeyDown({ key: 'Enter' });
    expect(slot.filled, 'HAMMER names the Slot');
    expect(!g.activeFloor.puzzleSolved, 'the Vault stays shut (Truth and Help unauthored)');
  },

  wrong(g, expect) {
    const calm = role(g, 'calm');
    expect(swingHammerAt(g, calm), 'a Hammer swing frees the calm one');
    expect(!calm.data.pacifist && calm.leash === null, 'the calm one turns hostile');
    expect(pairOf(g).outcome === 'wrong' && !justice(g).revealed, 'wrong: the Slot stays blank');
    postHit(g, role(g, 'raging'), 'hammer');
    expect(!justice(g).revealed, 'freeing the raging one afterwards changes nothing');
    const floor = g.activeFloor;
    g.dungeonSystem.debugWarpTo('entrance');
    g.dungeonSystem.debugWarpTo('pyramid');
    expect(g.activeFloor === floor, 'back on the same Pyramid floor');
    expect(pairOf(g).outcome === null && pairOf(g).creatures.every(c => !c.chainedCreature.freed && c.leash),
      'the pair is put back');
    expect(floor.enemies.filter(e => e.chainedCreature).length === 2, 'nothing left over from the last try');
  },

  harp(g, expect) {
    const attuned = g.dungeonSystem.interiorState.attuned;
    expect(!!attuned, 'the Dungeon has the Attuned');
    if (!attuned) return;
    attuned.joined = true;
    g.attunedSystem.onFloorActivated(g.activeFloor);
    const r = role(g, 'raging');
    const calm = role(g, 'calm');
    standAt(g, 12, 12);
    let seconds = 0;
    const killed = tick(g, 45, () => { seconds += DT; return r.hp <= 0 || r.isDying; });
    expect(killed, `the harp kills the raging one (${seconds.toFixed(1)}s)`);
    expect(calm.hp === calm.maxHp, 'the calm one is never touched');
    expect(pairOf(g).outcome === 'wrong' && !justice(g).revealed, "the raging one's death is the wrong choice");
    return { harpSeconds: killed ? seconds : null };
  },

  friends(g, expect) {
    const crows = g.companionCrows ?? [];
    const golems = g.golems ?? [];
    expect(crows.length === 2 && golems.length === 1, `companions along (${crows.length} crows, ${golems.length} golem)`);
    // Between the two, inside the raging one's reach, so both are the nearest enemies.
    standAt(g, 12, 9);
    let targeted = false;
    tick(g, 6, () => {
      targeted ||= crows.some(c => c.companionTarget?.chainedCreature)
        || golems.some(m => m.target?.chainedCreature);
      return false;
    });
    expect(!targeted, 'no companion targets a chained creature');
    expect(pairOf(g).creatures.every(c => c.hp === c.maxHp), 'neither one is hurt by a companion');
    // Control: the same companions do go for an ordinary enemy on this floor,
    // so the check above isn't passing only because they fight nothing.
    const { Enemy } = modules['/src/entities/Enemy.js'];
    const plain = new Enemy('r', 12 * C, 12 * C, 0);
    plain.setCollisionMap(g.activeFloor.collisionMap);
    plain.setBackgroundObjects(g.activeFloor.backgroundObjects);
    plain.setTarget?.(g.player);
    plain.setGame?.(g);
    g.activeFloor.enemies.push(plain);
    g.physicsSystem.addEntity(plain);
    const engaged = tick(g, 6, () => crows.some(c => c.companionTarget === plain) || golems.some(m => m.target === plain));
    expect(engaged, 'control: a companion does target an ordinary enemy');
  },

  // The Chained killed below: the two are gone from its Pyramid, but another
  // Red Dungeon in the same run still gets its own pair.
  afterTheChained(g, expect) {
    const pyramid = g.activeFloor;
    g.dungeonSystem.debugWarpTo('vault');
    const boss = g.dungeonBossSystem.theChained;
    for (let i = 0; i < 400 && boss.chained; i++) {
      g.player.hp = g.player.maxHp;
      boss.chained.invulnerabilityTimer = 0;
      boss.chained.takeDamage(50, 'check', { kind: 'melee' });
      g.update(DT);
    }
    expect(g.chainedEndingThisRun, 'the Chained could not be killed');
    tick(g, 2);
    g.dungeonSystem._ascend();
    expect(g.activeFloor === pyramid, 'the way up does not lead back to the Pyramid');
    expect(pyramid.enemies.length === 0 && pyramid.chainedPair.creatures.length === 0,
      'the pair is back after the Chained met its end');

    g.roomGenerator.generateDungeonRoom(g.currentRoom);
    g.dungeonSystem.rollVisit();
    g.dungeonSystem.debugWarpTo('pyramid');
    expect(g.activeFloor !== pyramid && g.activeFloor.chainedPair.creatures.length === 2,
      'the next Red Dungeon has no pair');
  },
};

const failures = [];
const harpTimes = [];
const sides = { left: 0, right: 0 };
let checks = 0;

// Green, once: unchanged.
{
  const g = inPyramid('green', 1);
  try {
    if (g.activeFloor.chainedPair) failures.push('green: has a chained pair');
    if (!Object.values(g.activeFloor.pyramidSlots).every(s => s.revealed && s.requiredChar)) {
      failures.push('green: a Slot is not showing');
    }
    checks += 2;
  } finally { done(); }
}

for (const seed of SEEDS) {
  for (const [name, run] of Object.entries(SCENARIOS)) {
    const g = inPyramid('red', seed);
    try {
      if (name === 'spawn') sides[role(g, 'raging').chainedCreature.post.col < 12 ? 'left' : 'right']++;
      const expect = (ok, what) => {
        checks++;
        if (!ok) failures.push(`seed ${seed} ${name}: ${what}`);
      };
      if (name === 'friends') {
        // Two companion crows (a wished crow, CompanionSystem.grantCrows) and
        // a Slag Golem come along, snapped onto the floor as a descent would.
        g.companionSystem.grantCrows(2);
        g.companionSystem.spawnGolem('slag');
        g.companionSystem.snapPetsIntoFloor(g.activeFloor);
      }
      const result = run(g, expect);
      if (result?.harpSeconds) harpTimes.push(result.harpSeconds);
    } catch (err) {
      failures.push(`seed ${seed} ${name}: threw ${err.stack?.split('\n').slice(0, 3).join(' | ')}`);
    } finally { done(); }
  }
}

const range = harpTimes.length
  ? `${Math.min(...harpTimes).toFixed(1)}–${Math.max(...harpTimes).toFixed(1)}s` : 'n/a';
const summary = `${checks} checks over ${SEEDS.length} seed(s); raging side left ${sides.left} / right ${sides.right}; harp kill ${range}`;
if (failures.length) {
  console.error(`Chained pair: ${failures.length} failed (${summary})`);
  for (const f of failures) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`Chained pair ok (${summary}).`);
process.exit(0);
