// Forest gate — drives the real Game (tools/lib/headless-game.mjs) through the
// F room (ForestSystem, GLOSSARY "Forest") over many seeds, in each zone that
// grows one. A failure replays with --seed N.
//
//   node tools/check-forest.mjs [--seeds N] [--from S] [--seed S]
//
//   layout   an Axe on a stump in the bottom half, a wood at least four times
//            as thick in the top rows as in the clearing, more than enough
//            trees to call the Ent, wolves, one falcon, a glinting tree and a
//            portal tree with open ground below it; red and yellow grow none.
//   felling  real Axe swings: nothing comes before the 15th tree, then the Ent;
//            the glinting tree drops the Snipe Charm.
//   fire     one tree alight brings the Ent at once, and only one Ent.
//   ent      every non-fire hit deals 0, fire and burn hurt it; its steps are
//            large and delayed, land on the player, and no hit or push stops one.
//   charm    SPACE and SHIFT both toss it; down, it brings a falcon, a crow and a Thunder Hawk; one that
//            fell from the tree lures nothing; the falcon ignores Bread.
//   portal   walked into going north: green and cyan lead to the Gray, the
//            Gray to Cyan, with no bounce back; not from above; the Compass
//            points at it; felled, or in a Cursed Run, it is gone.

import { loadGame, construct, seedAll, unseed } from './lib/headless-game.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i === -1 ? fallback : Number(process.argv[i + 1]);
};
const single = arg('--seed', null);
const SEEDS = single !== null ? [single]
  : Array.from({ length: arg('--seeds', 15) }, (_, i) => arg('--from', 1) + i);

const { Game, modules } = await loadGame([
  '/src/entities/Item.js', '/src/entities/Enemy.js', '/src/entities/Crow.js', '/src/systems/CrossZoneWarp.js',
]);
const { Item } = modules['/src/entities/Item.js'];
const { Enemy } = modules['/src/entities/Enemy.js'];
const { Crow } = modules['/src/entities/Crow.js'];
const { performCrossZoneWarp } = modules['/src/systems/CrossZoneWarp.js'];
const DT = 1 / 60;
const C = 16;

function inForest(zone, seed, { cursed = false } = {}) {
  const game = construct(Game, seed);
  seedAll(seed);
  game.enterRestState();
  game.enterExploreState('north');
  game.stateMachine.currentState = 'EXPLORE';
  if (cursed) game.cursedRun = true;
  performCrossZoneWarp(game, { zone, roomType: 'FOREST', exitLetter: 'F', arrival: { x: 15 * C, y: 20 * C } });
  return game;
}
function tick(game, seconds, until) {
  for (let i = 0; i < seconds / DT; i++) {
    game.player.hp = game.player.maxHp;
    game.update(DT);
    if (until?.()) return true;
  }
  return false;
}
const trees = g => g.currentRoom.backgroundObjects.filter(o => o.originalChar === 'Y' && !o.destroyed);
const clearEnemies = g => {
  for (const e of [...g.currentRoom.enemies]) g.physicsSystem.removeEntity(e);
  g.currentRoom.enemies.length = 0;
  if (g.currentRoom.enemiesPlane0) g.currentRoom.enemiesPlane0.length = 0;
};
/** One real swing of a weapon; an arc weapon's swing is a list of attacks. */
function swing(g, char, onHit) {
  for (const attack of [new Item(char, 0, 0).executeAttack(g.player)].flat()) {
    if (onHit) attack.onHit = onHit;
    g.combatSystem.addAttack(attack, g._activeEnemies());
  }
}
function fell(g, tree) {
  const side = tree.position.x < 3 * C ? 1 : -1;
  for (let i = 0; i < 12 && !tree.destroyed; i++) {
    g.player.position.x = tree.position.x + side * C;
    g.player.position.y = tree.position.y;
    g.player.facing = { x: -side, y: 0 };
    swing(g, '⊦');
    tick(g, 0.5, () => tree.destroyed);
  }
  tick(g, 0.05);
  return tree.destroyed;
}
const plainTrees = g => trees(g).filter(t => t !== g.currentRoom.forest.glintTree && t !== g.currentRoom.forest.portalTree);
// Open ground across the clearing, for a toss that nothing should stop.
const clearTreesInRow = g => {
  for (const o of g.currentRoom.backgroundObjects) {
    if (Math.abs(o.position.y - 22 * C) < 2 * C) o.destroyed = true;
  }
};
const dropCharm = (g, x, y) => {
  const charm = new Item('❧', x, y);
  charm.droppedByPlayer = true;
  g.items.push(charm);
  return charm;
};

// Totalled over every run: in one run the prey can stay out of reach.
const divesSeen = { crow: 0, falcon: 0, hawk: 0 };

const SCENARIOS = {
  layout(g, expect, zone) {
    const room = g.currentRoom;
    const { glintTree, portalTree } = room.forest;
    const stump = room.backgroundObjects.find(o => o.originalChar === 'ŋ' && !o.destroyed);
    const axe = g.items.find(i => i.char === '⊦');
    expect(stump && stump.position.y > 15 * C, 'a stump in the bottom half');
    expect(axe && stump && Math.hypot(axe.position.x - stump.position.x, axe.position.y - stump.position.y) < C, 'the Axe is in it');
    const rows = (a, b) => trees(g).filter(t => t.position.y >= a * C && t.position.y < b * C).length;
    const [top, mid, clearing] = [rows(1, 8), rows(8, 15), rows(15, 29) / 2];
    expect(top > mid && mid > clearing && top >= 4 * clearing, `wood thickens north (${top}/${mid}/${clearing})`);
    expect(trees(g).length >= 40, `trees (${trees(g).length})`);
    expect(room.enemies.filter(e => e.char === 'w').length >= 2, 'wolves');
    expect(room.crows.filter(c => c.kind === 'falcon').length === 1, 'one falcon');
    expect(glintTree && portalTree && glintTree !== portalTree && room.backgroundObjects.includes(glintTree)
      && room.backgroundObjects.includes(portalTree), 'glint and portal trees stand');
    const below = trees(g).some(t => t !== portalTree && Math.abs(t.position.x - portalTree.position.x) < 2
      && t.position.y > portalTree.position.y && t.position.y <= portalTree.position.y + 2 * C);
    expect(!below, 'open ground below the portal');
    expect(room.zone === zone, `zone ${room.zone}`);
  },
  felling(g, expect) {
    clearEnemies(g);
    const { forest } = g.currentRoom;
    expect(fell(g, forest.glintTree ?? {}), 'the glinting tree falls');
    expect(g.items.some(i => i.char === '❧') || g.player.consumableInventory?.some(i => i?.char === '❧')
      || JSON.stringify(g.quickSlots ?? '').includes('❧'), 'it drops the Snipe Charm');
    // A wide swing can fell two at once, so the count may pass 14 in one step.
    while (forest.felled < 15) {
      expect(!forest.ent, `no Ent at ${forest.felled}`);
      if (!fell(g, plainTrees(g)[0])) break;
    }
    expect(forest.felled >= 15 && forest.ent && g.currentRoom.enemies.includes(forest.ent),
      `the 15th brings the Ent (${forest.felled})`);
  },
  fire(g, expect) {
    clearEnemies(g);
    plainTrees(g)[0].ignite();
    tick(g, 0.1);
    const { ent } = g.currentRoom.forest;
    expect(!!ent, 'fire brings the Ent');
    tick(g, 3);
    expect(g.currentRoom.forest.ent === ent && g.currentRoom.enemies.filter(e => e.char === '2').length === 1, 'only one');
  },
  ent(g, expect) {
    clearEnemies(g);
    g.forestSystem._raiseEnt();
    const { ent } = g.currentRoom.forest;
    const hp = ent.hp;
    for (const [what, item] of [['sword', '†'], ['axe', '⊦'], ['gun', '¬']]) {
      const attack = new Item(item, 0, 0);
      ent.takeDamage(5, `t-${what}`, { weaponSubtype: attack.data?.weaponSubtype });
    }
    expect(ent.hp === hp, 'non-fire hits deal nothing');
    g.physicsSystem.applyKnockback(ent, 0, 0, 900, 0.3);
    for (const status of ['freeze', 'stun', 'sleep', 'charm', 'knockback', 'bind']) {
      if (status in ent.statusEffects) { ent.applyStatusEffect(status, 5); expect(!ent.statusEffects[status].active, `${status} refused`); }
    }
    let steps = 0, longest = 0, hits = 0, from = ent.position.x, fromY = ent.position.y, still = 0, leastStill = 9;
    g.player.position.x = 15 * C; g.player.position.y = 24 * C;
    const real = g.player.takeDamage.bind(g.player);
    g.player.takeDamage = (...a) => { hits++; return real(...a); };
    let was = ent.stride;
    for (let t = 0; t < 14; t += DT) {
      // A landing throws the player; held here, or it throws them out an exit.
      g.player.position.x = 15 * C; g.player.position.y = 22 * C;
      tick(g, DT);
      if (Math.floor(t * 60) % 20 === 0) ent.takeDamage(3, `n${t}`, {});
      if (ent.stride !== 'step') still += DT;
      if (ent.stride === 'step' && was !== 'step') { leastStill = Math.min(leastStill, still); still = 0; }
      if (was === 'step' && ent.stride === 'rest') {
        steps++;
        longest = Math.max(longest, Math.hypot(ent.position.x - from, ent.position.y - fromY));
        from = ent.position.x; fromY = ent.position.y;
      }
      was = ent.stride;
    }
    delete g.player.takeDamage;
    expect(steps >= 6, `keeps stepping under fire of hits (${steps})`);
    expect(longest >= 4 * C, `large steps (${(longest / C).toFixed(1)} cells)`);
    expect(leastStill >= 1.1, `delayed (${leastStill.toFixed(2)}s still before a step)`);
    expect(hits > 0, 'a step lands on a player who stands still');
    expect(ent.hp === hp, 'still unhurt');
    ent.invulnerabilityTimer = 0;
    ent.takeDamage(2, 'fire-1', { fire: true });
    expect(ent.hp < hp, 'a fire hit hurts it');
    const scorched = ent.hp;
    ent.applyStatusEffect('burn', 5);
    tick(g, 3);
    expect(ent.hp < scorched, 'burning hurts it');
    // A real fire weapon, through CombatSystem.
    for (let i = 0; i < 300 && g.currentRoom.enemies.includes(ent); i++) {
      const b = ent.bodyCenter();
      g.player.position.x = b.x - C * 3; g.player.position.y = b.y - C / 2;
      g.player.facing = { x: 1, y: 0 };
      swing(g, '†', 'burn');
      tick(g, 0.4);
    }
    expect(!g.currentRoom.enemies.includes(ent), `fire kills it (hp ${ent.hp})`);
  },
  charm(g, expect) {
    clearEnemies(g);
    const falcon = g.currentRoom.crows.find(c => c.kind === 'falcon');
    const loaf = new Item('⌬', falcon.position.x + C * 2, falcon.position.y);
    loaf.droppedByPlayer = true;
    g.items.push(loaf);
    const fallen = new Item('❧', falcon.position.x - C * 2, falcon.position.y);
    g.items.push(fallen);
    g.player.position.x = 15 * C; g.player.position.y = 26 * C;
    tick(g, 4);
    expect(g.companionCrows.length === 0 && g.items.includes(loaf) && g.items.includes(fallen),
      'a falcon ignores Bread, and a charm no one dropped');
    g.items.length = 0;
    const charm = dropCharm(g, falcon.position.x + C * 2, falcon.position.y);
    expect(tick(g, 12, () => g.companionCrows.includes(falcon)), 'the falcon takes the charm');
    expect(!g.items.includes(charm) && !g.currentRoom.crows.includes(falcon), 'the charm is spent');
    expect(g.fedCrowCount === 0, 'nobody was fed');

    const crow = new Crow(10 * C, 20 * C);
    g.currentRoom.crows.push(crow);
    // Either key tosses an armed charm; a longer hold throws it farther.
    const toss = (press, release, hold) => {
      g.items.length = 0;
      g.player.position.x = 15 * C; g.player.position.y = 22 * C;
      g.player.facing = { x: -1, y: 0 };
      g.player.equippedConsumables[0] = g.inventorySystem.equippedConsumables[0] = new Item('❧', 0, 0);
      g.consumableTriggerSystem.selectSlot(0);
      g[press]();
      expect(!g.items.some(i => i.char === '❧') && g.trapCharging, `${press} starts the toss`);
      for (let t = 0; t < hold; t += DT) g.trapSystem.update(DT);
      g[release]();
      expect(!g.player.equippedConsumables[0] && !g.consumableTriggerSystem.armed(), `${release} empties the slot`);
      for (let t = 0; t < 3 && g.inFlightTraps.length; t += DT) g.trapSystem.update(DT);
      const down = g.items.find(i => i.char === '❧');
      expect(down?.droppedByPlayer, `${release} puts the charm down`);
      return g.player.position.x - (down?.position.x ?? 0);
    };
    clearTreesInRow(g);
    const shift = toss('handleShiftPress', 'handleShiftRelease', 0);
    const far = toss('handleSpacePress', 'handleSpaceRelease', 1);
    const near = toss('handleSpacePress', 'handleSpaceRelease', 0);
    expect(Math.abs(near - shift) < 1 && far > near, `SPACE throws as SHIFT does (${shift}, ${near}, ${far})`);
    expect(tick(g, 12, () => g.companionCrows.includes(crow)), 'a crow takes a charm');

    const hawk = new Enemy('h', 8 * C, 20 * C, 1);
    hawk.setCollisionMap(g.currentRoom.collisionMap);
    hawk.setBackgroundObjects(g.currentRoom.backgroundObjects);
    hawk.setTarget(g.player); hawk.setGame(g); hawk.setRoom(g.currentRoom);
    g.currentRoom.enemies.push(hawk);
    g.physicsSystem.addEntity(hawk);
    dropCharm(g, 12 * C, 20 * C);
    expect(tick(g, 12, () => !g.currentRoom.enemies.includes(hawk)), 'a Thunder Hawk takes a charm');
    expect(g.companionCrows.some(c => c.kind === 'hawk'), 'and rides along');

    const prey = new Enemy('w', 15 * C, 20 * C, 1);
    prey.hp = prey.maxHp = 500;
    prey.setCollisionMap(g.currentRoom.collisionMap);
    prey.setBackgroundObjects(g.currentRoom.backgroundObjects);
    prey.setTarget(g.player); prey.setGame(g); prey.setRoom(g.currentRoom);
    g.currentRoom.enemies.push(prey);
    g.physicsSystem.addEntity(prey);
    const dives = { crow: 0, falcon: 0, hawk: 0 };
    const last = new Map();
    g.player.position.y = 24 * C;
    for (let t = 0; t < 60; t += DT) {
      tick(g, DT);
      for (const c of g.companionCrows) {
        if (c.diveState === 'windup' && last.get(c) !== 'windup') dives[c.kind]++;
        last.set(c, c.diveState);
      }
    }
    for (const kind in dives) divesSeen[kind] += dives[kind];
    expect(prey.hp < 500, 'the dives land');
  },
  portal(g, expect, zone) {
    clearEnemies(g);
    const tree = g.currentRoom.forest.portalTree;
    const walk = (dir, seconds, until) => {
      for (let i = 0; i < seconds / DT; i++) {
        g.player.position.y += dir * 60 * DT;
        g.player.velocity.vx = 0; g.player.velocity.vy = dir * 60;
        g.forestSystem.update();
        if (until()) return true;
      }
      return false;
    };
    const first = g.currentRoom;
    expect(g.compassSystem.getNeedleTarget() === null || g.compassSystem.isWorn(), 'no needle bare-handed');
    g.inventorySystem.equippedArmor = { char: '⌖' };
    const needle = g.compassSystem.getNeedleTarget();
    expect(needle && needle.x === tree.position.x + C / 2 && needle.y === tree.position.y + C / 2, 'the Compass points at it');
    g.inventorySystem.equippedArmor = null;
    g.player.position.x = tree.position.x; g.player.position.y = tree.position.y - 2 * C;
    walk(1, 1.2, () => g.currentRoom !== first);
    expect(g.currentRoom === first, 'not from above');
    g.player.position.x = tree.position.x; g.player.position.y = tree.position.y + 2 * C;
    expect(walk(-1, 1, () => g.currentRoom !== first), 'from below it warps');
    const to = zone === 'gray' ? 'cyan' : 'gray';
    expect(g.currentRoom.zone === to && g.zoneSystem.currentZone === to && !!g.currentRoom.forest, `to a Forest in ${to} (${g.currentRoom.zone})`);
    const second = g.currentRoom;
    walk(-1, 0.3, () => false);
    expect(g.currentRoom === second, 'no bounce back');
  },
  felledPortal(g, expect) {
    clearEnemies(g);
    const tree = g.currentRoom.forest.portalTree;
    fell(g, tree);
    expect(tree.destroyed && g.forestSystem.portalPosition() === null && g.currentRoom.forest.portalTree === null, 'felled, the portal is gone');
  },
};

let failures = 0;
const log = console.log;
console.log = () => {};
const report = (name, zone, seed) => (ok, what) => {
  if (ok) return;
  failures++;
  log(`  FAIL  ${name} ${zone} seed ${seed}: ${what}`);
};
let runs = 0;
for (const seed of SEEDS) {
  for (const zone of ['green', 'cyan', 'gray']) {
    for (const [name, run] of Object.entries(SCENARIOS)) {
      const expect = report(name, zone, seed);
      const g = inForest(zone, seed);
      try { run(g, expect, zone); } catch (e) { expect(false, e.stack); }
      unseed();
      runs++;
    }
    const expect = report('cursed', zone, seed);
    const g = inForest(zone, seed, { cursed: true });
    expect(g.currentRoom.forest && !g.currentRoom.forest.portalTree, 'a Cursed Run grows no portal');
    unseed();
  }
  for (const zone of ['red', 'yellow']) {
    const g = inForest(zone, seed);
    report('layout', zone, seed)(!g.currentRoom.forest, 'no Forest grows here');
    unseed();
  }
}
console.log = log;
if (!(divesSeen.falcon > 0 && divesSeen.falcon * 2 < divesSeen.crow)) {
  failures++;
  log(`  FAIL  charm: the falcon dives less than half as often as the crow (${JSON.stringify(divesSeen)})`);
}
log(failures ? `Forest check: ${failures} failure(s)` : `Forest check OK (${SEEDS.length} seeds, ${runs} scenarios)`);
process.exit(failures ? 1 : 0);
