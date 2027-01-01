// Dungeon Graph builder (GLOSSARY.md) — turns a zone's Dungeon Recipe into
// the concrete layout of one visit: which floors exist, and which descent on
// which floor leads where.
//
// Graph shape:
//   nodes: { [id]: { kind, upDir, puzzle?, template?, boss?, spur?, spurEnd? } }
//   edges: [{ from, dir, to, reveal, hidden? }]
//
//   kind    a Floor Kind (src/systems/dungeonFloorKinds.js)
//   upDir   the footprint of the floor's way back up — always 'S', so every
//           descent footprint (N/W/E) stays free for the graph to use;
//           absent on the Entrance, whose way out is the ∩ door
//   dir     the descent's footprint on the `from` floor: N, W or E, or a
//           diagonal corner (NW/NE) for a Hidden Descent
//   reveal  what opens the descent (a Reveal): 'open' needs nothing; 'key'
//           spends the Skull Key; 'panels' is Green's floor-panel NPC puzzle
//           on the Branch; 'offering' is the Pyramid's Legend of Three;
//           'clear' fires once the floor's enemies and Spawn Vents are gone;
//           'triggers' once the floor's triggers are all active; 'push' once
//           the gate rock covering the descent is shoved off it; 'attuned' while
//           the Attuned is with the player, on Red's Branch
//   hidden  a Hidden Descent: not drawn at all until its Reveal fires
//
// Layout (buildDungeonGraph): Entrance → the corridor layer → Branch →
// Pyramid → Vault. The corridor layer is 1-3 corridors, either a chain (each
// leads to the next; the last spends the Skull Key into the Branch) or a
// triangle (the last two corridors, A and B, both lead into the Branch, and A
// also leads to B — A's Branch door takes the key, B's is open, so the long
// way round the loop is the bypass and the key is a shortcut). The
// Trial hangs off a corridor's North; the Trap Room off any free door of a
// floor kind the recipe names. A recipe with a `forgeRoom` (Red) hangs that
// off a free door too, always open, so it can be reached without the Skull
// Key. On a `diagonals.chance` roll, one corridor
// also gets a Hidden Descent in a North corner: a shortcut that skips ahead
// (to the Branch, a later corridor, or a side room it doesn't already lead
// to), appearing when its Reveal fires. On a `keyGate.pushChance` roll, the
// Skull Key's door gets a Push Rock alternative: a second, hidden way from the
// same corridor into the Branch, on a free footprint, under a gate rock — so
// the edge opens with the key or the push. A recipe with `spurs` then hangs
// 0-2 Spurs off the Entrance or a corridor: a dead-end wing of one or two
// corridor floors (open doors, nothing onward), whose last floor holds the
// Skull Key more often than any other (DungeonSystem.rollVisit, keyBias) and
// a Simple Key when it doesn't.
//
// A recipe with `shape: 'labyrinth'` (Gray) is none of this: its stairs run both
// ways between rooms that loop, and labyrinthGraph.js builds and checks it.
//
// Pure (no game state, no imports beyond the Floor Kind table and that) so check:data,
// the dungeon editor and the game all build and validate graphs the same way.

import { FLOOR_KINDS } from './dungeonFloorKinds.js';
import { buildLabyrinth, validateLabyrinth, validateLabyrinthRecipe } from './labyrinthGraph.js';

const DIRS = ['N', 'W', 'E'];
const DIAGONALS = ['NW', 'NE'];
const REVEALS = ['open', 'key', 'panels', 'offering', 'clear', 'triggers', 'push', 'attuned'];
// What may open a Hidden Descent: a floor event, never a held item — a door
// the player can't see must not ask for a key.
const HIDDEN_REVEALS = ['clear', 'triggers', 'push'];
// What a recipe's diagonals may roll: 'push' needs a gate rock, which only
// the key gate places.
const DIAGONAL_REVEALS = ['clear', 'triggers'];
// The Branch's sub-solve, which is also the Reveal on its Pyramid door:
// 'panels' is Green's companion panel puzzle; 'triggers' and 'clear' are the
// floor's own triggers or enemies and Spawn Vents, on a zone template built
// for it (DungeonFloorGenerator._generateTemplatedBranch); 'attuned' is Red's
// harp, brought from its pedestal.
const BRANCH_PUZZLES = ['panels', 'triggers', 'clear', 'attuned'];
// The Dungeon Bosses a Vault can hold (DungeonBossSystem): green, the Hoardmaw;
// red, the Chained.
const DUNGEON_BOSSES = ['green', 'red'];
const SHAPES = ['chain', 'triangle'];
const TRAP_ROOM_HOSTS = ['branch', 'corridor'];
// Never the Branch: the Forge Room must be reachable before the Skull Key.
const FORGE_ROOM_HOSTS = ['entrance', 'corridor'];

// A descent's id names its footprint — what DungeonSystem._ascend matches to
// land the player back on the exact door they took down.
export const DESCENT_ID_FOR = { N: 'north', S: 'south', W: 'west', E: 'east', NW: 'northwest', NE: 'northeast' };

/** Recipe shape errors (empty array when the recipe is usable). */
// The ways a zone's Dungeon hides its keys (dungeonHidingPlaces.js).
export const HIDING_PLACES = ['bones', 'crystal', 'pushRock', 'stillness', 'tomb'];
// Hero Cache kinds (dungeonHeroCaches.js).
export const HERO_CACHE_KINDS = ['sealed', 'timed', 'watched'];

/**
 * Errors in the part of a recipe that fills its floors rather than wiring them
 * together: every graph shape reads these fields alike.
 */
function floorFeatureErrors(recipe) {
  const errors = [];
  if (recipe.hidingPlace !== undefined && !HIDING_PLACES.includes(recipe.hidingPlace)) {
    errors.push(`hidingPlace must be one of ${HIDING_PLACES.join(', ')}`);
  }
  if (recipe.heroCache !== undefined) {
    const { kinds, chance, watched, prize } = recipe.heroCache ?? {};
    if (!Array.isArray(kinds) || !kinds.length || !kinds.every(k => HERO_CACHE_KINDS.includes(k))) {
      errors.push(`heroCache.kinds must be a non-empty list of ${HERO_CACHE_KINDS.join(', ')}`);
    }
    if (!(chance >= 0 && chance <= 1)) errors.push('heroCache.chance must be between 0 and 1');
    if (watched !== undefined && typeof watched !== 'boolean') errors.push('heroCache.watched must be true or false');
    if (prize !== undefined && prize !== 'blessing') errors.push("heroCache.prize, when set, must be 'blessing'");
  }
  if (recipe.crusherLane !== undefined) {
    const { chance, crushers } = recipe.crusherLane ?? {};
    if (!(chance >= 0 && chance <= 1)) errors.push('crusherLane.chance must be between 0 and 1');
    if (!(Array.isArray(crushers) && Number.isInteger(crushers[0]) && Number.isInteger(crushers[1])
      && crushers[0] >= 1 && crushers[0] <= crushers[1])) {
      errors.push('crusherLane.crushers must be [min, max] with 1 <= min <= max');
    }
  }
  if (recipe.crusherDoorway !== undefined) {
    const { chance, count, minBasement } = recipe.crusherDoorway ?? {};
    if (!(chance >= 0 && chance <= 1)) errors.push('crusherDoorway.chance must be between 0 and 1');
    if (minBasement !== undefined && !(Number.isInteger(minBasement) && minBasement >= 1)) {
      errors.push('crusherDoorway.minBasement must be a whole number, 1 or more');
    }
    if (!(Array.isArray(count) && Number.isInteger(count[0]) && Number.isInteger(count[1])
      && count[0] >= 1 && count[0] <= count[1])) {
      errors.push('crusherDoorway.count must be [min, max] with 1 <= min <= max');
    }
  }
  if (recipe.pressure !== undefined) {
    const { enemiesPerBasement, enemies } = recipe.pressure ?? {};
    if (!(enemiesPerBasement >= 0)) errors.push('pressure.enemiesPerBasement must be a number >= 0');
    if (enemies !== undefined && !(Array.isArray(enemies) && enemies.length === 2 && enemies.every(Number.isInteger)
      && enemies[0] >= 0 && enemies[0] <= enemies[1])) {
      errors.push('pressure.enemies must be [min, max] with 0 <= min <= max');
    }
  }
  if (recipe.spikedWall !== undefined) {
    const { chance, runs, length } = recipe.spikedWall ?? {};
    const range = r => Array.isArray(r) && Number.isInteger(r[0]) && Number.isInteger(r[1]) && r[0] >= 1 && r[0] <= r[1];
    if (!(chance >= 0 && chance <= 1)) errors.push('spikedWall.chance must be between 0 and 1');
    if (!range(runs)) errors.push('spikedWall.runs must be [min, max] with 1 <= min <= max');
    if (!range(length)) errors.push('spikedWall.length must be [min, max] with 1 <= min <= max');
  }
  return errors;
}

export function validateRecipe(recipe) {
  const errors = [];
  if (!recipe || typeof recipe !== 'object') return ['recipe is not an object'];
  if (recipe.shape === 'labyrinth') return [...validateLabyrinthRecipe(recipe), ...floorFeatureErrors(recipe)];
  const [min, max] = recipe.corridors ?? [];
  if (!Number.isInteger(min) || !Number.isInteger(max) || min < 1 || max < min || max > 3) {
    errors.push('corridors must be [min, max] with 1 <= min <= max <= 3');
  }
  const shapes = recipe.shapes ?? {};
  for (const [shape, weight] of Object.entries(shapes)) {
    if (!SHAPES.includes(shape)) errors.push(`unknown shape "${shape}"`);
    if (!(weight >= 0)) errors.push(`shape weight for "${shape}" must be >= 0`);
  }
  if (!((shapes.chain ?? 0) + (shapes.triangle ?? 0) > 0)) errors.push('shapes needs a positive weight');
  if (min < 2 && !(shapes.chain > 0)) errors.push('a recipe that can roll 1 corridor needs a chain weight (a triangle takes 2)');
  if (!DUNGEON_BOSSES.includes(recipe.boss)) errors.push(`boss must be one of ${DUNGEON_BOSSES.join(', ')}`);
  if (!BRANCH_PUZZLES.includes(recipe.branchPuzzle)) {
    errors.push(`branchPuzzle must be one of ${BRANCH_PUZZLES.join(', ')}`);
  }
  if (recipe.branchPuzzle === 'attuned' && recipe.attunedPedestal === undefined) {
    errors.push("branchPuzzle 'attuned' needs an attunedPedestal, or nothing could open the way to the Pyramid");
  }
  if (recipe.sideRooms?.trial !== 'corridor') errors.push("sideRooms.trial must be 'corridor'");
  const trapHosts = recipe.sideRooms?.trapRoom;
  if (!Array.isArray(trapHosts) || !trapHosts.length || trapHosts.some(h => !TRAP_ROOM_HOSTS.includes(h))) {
    errors.push(`sideRooms.trapRoom must list host kinds from ${TRAP_ROOM_HOSTS.join(', ')}`);
  }
  const forgeHosts = recipe.sideRooms?.forgeRoom;
  if (forgeHosts !== undefined
    && (!Array.isArray(forgeHosts) || !forgeHosts.length || forgeHosts.some(h => !FORGE_ROOM_HOSTS.includes(h)))) {
    errors.push(`sideRooms.forgeRoom must list host kinds from ${FORGE_ROOM_HOSTS.join(', ')}`);
  }
  if (recipe.attunedPedestal !== undefined) {
    const { basement } = recipe.attunedPedestal ?? {};
    if (!(Number.isInteger(basement) && basement >= 2)) errors.push('attunedPedestal.basement must be a whole number, 2 or more');
  }
  if (recipe.dark !== undefined) {
    const { basement } = recipe.dark ?? {};
    if (!(Number.isInteger(basement) && basement >= 1)) errors.push('dark.basement must be a whole number, 1 or more');
  }
  if (recipe.diagonals !== undefined) {
    const { chance, reveals } = recipe.diagonals ?? {};
    if (!(chance >= 0 && chance <= 1)) errors.push('diagonals.chance must be between 0 and 1');
    if (!Array.isArray(reveals) || !reveals.length || reveals.some(r => !DIAGONAL_REVEALS.includes(r))) {
      errors.push(`diagonals.reveals must list Reveals from ${DIAGONAL_REVEALS.join(', ')}`);
    }
  }
  if (recipe.keyGate !== undefined) {
    const { pushChance } = recipe.keyGate ?? {};
    if (!(pushChance >= 0 && pushChance <= 1)) errors.push('keyGate.pushChance must be between 0 and 1');
  }
  if (recipe.guaranteedTrial !== undefined) {
    const { template, untilHeld } = recipe.guaranteedTrial ?? {};
    if (typeof template !== 'string' || !template || !Array.isArray(untilHeld) || !untilHeld.length || untilHeld.some(c => typeof c !== 'string' || !c)) {
      errors.push('guaranteedTrial must name a template and list the item chars that end the guarantee while held');
    }
  }
  if (recipe.excludedTrials !== undefined) {
    const excluded = recipe.excludedTrials;
    if (!Array.isArray(excluded) || excluded.some(t => typeof t !== 'string' || !t)) {
      errors.push('excludedTrials must be a list of Puzzle Room template names');
    }
  }
  if (recipe.trapRoomRewards !== undefined) {
    const rewards = recipe.trapRoomRewards;
    if (!Array.isArray(rewards) || !rewards.length || rewards.some(c => typeof c !== 'string' || !c)) {
      errors.push('trapRoomRewards must be a non-empty list of item chars');
    }
  }
  errors.push(...floorFeatureErrors(recipe));
  if (recipe.spurs !== undefined) {
    const { count, depth, keyBias } = recipe.spurs ?? {};
    const range = (r, lo, hi) => Array.isArray(r) && Number.isInteger(r[0]) && Number.isInteger(r[1]) && lo <= r[0] && r[0] <= r[1] && r[1] <= hi;
    if (!range(count, 0, 2)) errors.push('spurs.count must be [min, max] with 0 <= min <= max <= 2');
    if (!range(depth, 1, 2)) errors.push('spurs.depth must be [min, max] with 1 <= min <= max <= 2');
    if (!(keyBias >= 0 && keyBias <= 1)) errors.push('spurs.keyBias must be between 0 and 1');
  }
  return errors;
}

function pickWeighted(weights, rng) {
  const entries = Object.entries(weights).filter(([, w]) => w > 0);
  let r = rng() * entries.reduce((sum, [, w]) => sum + w, 0);
  for (const [key, w] of entries) {
    if ((r -= w) < 0) return key;
  }
  return entries[entries.length - 1][0];
}

/** Roll one visit's Dungeon Graph from `recipe`. `rng` returns [0, 1). */
export function buildDungeonGraph(recipe, rng = Math.random) {
  if (recipe.shape === 'labyrinth') return buildLabyrinth(rng);
  const pick = list => list[Math.floor(rng() * list.length)];
  const nodes = {};
  const edges = [];
  const addNode = (id, kind, extra = {}) => { nodes[id] = { kind, upDir: 'S', ...extra }; };
  const freeDirs = id => DIRS.filter(dir => !edges.some(e => e.from === id && e.dir === dir));
  const link = (from, to, reveal, dir = pick(freeDirs(from))) => edges.push({ from, dir, to, reveal });

  const [min, max] = recipe.corridors;
  const corridorCount = min + Math.floor(rng() * (max - min + 1));
  const shape = corridorCount >= 2
    ? pickWeighted(recipe.shapes, rng)
    : 'chain';

  nodes.entrance = { kind: 'entrance' };
  const corridors = [];
  for (let i = 1; i <= corridorCount; i++) {
    addNode(`corridor${i}`, 'corridor');
    corridors.push(`corridor${i}`);
  }
  addNode('trial', 'puzzleRoom');
  addNode('branch', 'branch', { puzzle: recipe.branchPuzzle });
  addNode('trapRoom', 'trapRoom');
  addNode('pyramid', 'pyramid');
  addNode('vault', 'vault', { boss: recipe.boss });

  // The Trial claims its North first, so every other door picks around it.
  link(pick(corridors), 'trial', 'open', 'N');

  link('entrance', corridors[0], 'open');
  if (shape === 'triangle') {
    const a = corridors[corridorCount - 2];
    const b = corridors[corridorCount - 1];
    for (let i = 0; i < corridorCount - 2; i++) link(corridors[i], corridors[i + 1], 'open');
    // A's own door into the Branch is the Skull Key's shortcut; the long way
    // round (A → B → Branch) is open — the bypass. Keyed on B's door instead,
    // the open A door would be the shorter route and the key worthless.
    link(a, b, 'open');
    link(a, 'branch', 'key');
    link(b, 'branch', 'open');
  } else {
    for (let i = 0; i < corridorCount - 1; i++) link(corridors[i], corridors[i + 1], 'open');
    link(corridors[corridorCount - 1], 'branch', 'key');
  }

  link('branch', 'pyramid', recipe.branchPuzzle);
  const trapHosts = Object.keys(nodes).filter(id =>
    recipe.sideRooms.trapRoom.includes(nodes[id].kind) && freeDirs(id).length > 0);
  link(pick(trapHosts), 'trapRoom', 'open');
  link('pyramid', 'vault', 'offering');

  if (recipe.diagonals && rng() < recipe.diagonals.chance) {
    const from = pick(corridors);
    const ahead = corridors.slice(corridors.indexOf(from) + 1);
    const targets = [...ahead, 'branch', 'trial', 'trapRoom']
      .filter(to => !edges.some(e => e.from === from && e.to === to));
    if (targets.length) {
      edges.push({ from, dir: pick(DIAGONALS), to: pick(targets), reveal: pick(recipe.diagonals.reveals), hidden: true });
    }
  }

  // Rolled last, and only by a recipe that has a keyGate, so a recipe
  // without one draws the same graphs from the same seed.
  if (recipe.keyGate && rng() < recipe.keyGate.pushChance) {
    const keyEdge = edges.find(e => e.reveal === 'key');
    const free = [...DIRS, ...DIAGONALS].filter(dir => !edges.some(e => e.from === keyEdge.from && e.dir === dir));
    if (free.length) edges.push({ from: keyEdge.from, dir: pick(free), to: keyEdge.to, reveal: 'push', hidden: true });
  }

  // The Forge Room, rolled only by a recipe that has one, for the same reason.
  if (recipe.sideRooms.forgeRoom) {
    const hosts = Object.keys(nodes).filter(id =>
      recipe.sideRooms.forgeRoom.includes(nodes[id].kind) && freeDirs(id).length > 0);
    addNode('forgeRoom', 'forgeRoom');
    link(pick(hosts), 'forgeRoom', 'open');
  }

  // Spurs (GLOSSARY): rolled after everything else, and only by a recipe that
  // has them, so a recipe without spurs draws the same graphs from the same
  // seed. Each hangs off a floor before the Skull Key's door (the Entrance or
  // a corridor), so its end can hold the key. Ids: spur1, or spur1a → spur1b.
  if (recipe.spurs) {
    const roll = ([lo, hi]) => lo + Math.floor(rng() * (hi - lo + 1));
    const count = roll(recipe.spurs.count);
    for (let s = 1; s <= count; s++) {
      const hosts = ['entrance', ...corridors].filter(id => freeDirs(id).length > 0);
      if (!hosts.length) break;
      const length = roll(recipe.spurs.depth);
      let from = pick(hosts);
      for (let d = 1; d <= length; d++) {
        const id = length === 1 ? `spur${s}` : `spur${s}${'ab'[d - 1]}`;
        addNode(id, 'corridor', { spur: true, spurEnd: d === length });
        link(from, id, 'open');
        from = id;
      }
    }
  }

  const graph = { nodes, edges };
  assignBasements(graph);
  return graph;
}

/**
 * Number every floor's Basement: the Entrance is B-1, and every other floor
 * is one deeper than the deepest floor with a descent into it — the longest
 * descent path from the Entrance. Every descent leads forward (the graph has
 * no cycles), so going down always reaches a higher Basement and the way back
 * up always a lower one, even across a shortcut that skips a number.
 */
export function assignBasements(graph) {
  const memo = {};
  const basementOf = (id, seen = new Set()) => {
    if (id === 'entrance') return 1;
    if (id in memo) return memo[id];
    if (seen.has(id)) return null; // a cycle would be an unsound graph; leave it unnumbered
    seen.add(id);
    const above = graph.edges.filter(e => e.to === id)
      .map(e => basementOf(e.from, seen)).filter(n => n != null);
    memo[id] = above.length ? Math.max(...above) + 1 : null;
    return memo[id];
  };
  for (const id of Object.keys(graph.nodes)) graph.nodes[id].basement = basementOf(id);
}

/** The descents leaving `nodeId`, in graph order. */
export function edgesFrom(graph, nodeId) {
  return graph.edges.filter(e => e.from === nodeId);
}

/** The descent that first leads into `nodeId` (null for the Entrance). */
export function edgeInto(graph, nodeId) {
  return graph.edges.find(e => e.to === nodeId) ?? null;
}

/**
 * Nodes reachable from the Entrance through descents whose Reveal is in
 * `reveals` (any descent when null) — e.g. the floors a Skull Key can drop
 * on are the ones reachable through 'open' descents alone.
 */
export function reachableNodes(graph, reveals = null) {
  const seen = new Set(['entrance']);
  const queue = ['entrance'];
  while (queue.length) {
    const id = queue.shift();
    for (const e of edgesFrom(graph, id)) {
      if ((reveals && !reveals.includes(e.reveal)) || seen.has(e.to)) continue;
      seen.add(e.to);
      queue.push(e.to);
    }
  }
  return seen;
}

/** The floors the visit's Skull Key may drop on: before its door, and able to hold it. */
export function skullKeyNodes(graph) {
  return [...reachableNodes(graph, ['open'])].filter(id => FLOOR_KINDS[graph.nodes[id].kind].holdsSkullKey);
}

/**
 * The floor that holds the Attuned's pedestal: the corridor or Branch on
 * `basement`. Never a Spur, which a player may never walk, nor a side room.
 * Null when the graph has none there (check:graphs fails such a recipe).
 */
export function attunedNode(graph, basement) {
  return Object.keys(graph.nodes).find(id => {
    const node = graph.nodes[id];
    return node.basement === basement && !node.spur && (node.kind === 'corridor' || node.kind === 'branch');
  }) ?? null;
}

/** Structural errors in a built graph (empty array when it is sound). */
export function validateGraph(graph) {
  if (graph.shape === 'labyrinth') return validateLabyrinth(graph);
  const errors = [];
  const ids = Object.keys(graph.nodes);
  if (graph.nodes.entrance?.kind !== 'entrance') errors.push('no Entrance node');
  for (const id of ids) {
    if (!FLOOR_KINDS[graph.nodes[id].kind]) errors.push(`${id}: unknown floor kind "${graph.nodes[id].kind}"`);
  }
  const ofKind = kind => ids.filter(id => graph.nodes[id].kind === kind);
  if (ofKind('branch').length !== 1) errors.push('exactly one Branch required');
  if (ofKind('vault').length !== 1) errors.push('exactly one Vault required');
  const [branch] = ofKind('branch');
  if (branch && !edgesFrom(graph, branch).some(e => graph.nodes[e.to]?.kind === 'pyramid')) {
    errors.push('the Branch must hold the Pyramid descent');
  }
  for (const e of graph.edges) {
    if (!graph.nodes[e.from] || !graph.nodes[e.to]) errors.push(`edge ${e.from}→${e.to}: unknown node`);
    if (!DIRS.includes(e.dir) && !(e.hidden && DIAGONALS.includes(e.dir))) {
      errors.push(`edge ${e.from}→${e.to}: bad dir "${e.dir}"`);
    }
    if (!REVEALS.includes(e.reveal)) errors.push(`edge ${e.from}→${e.to}: bad reveal "${e.reveal}"`);
    if (e.hidden && !HIDDEN_REVEALS.includes(e.reveal)) {
      errors.push(`edge ${e.from}→${e.to}: a Hidden Descent can't open with "${e.reveal}"`);
    }
    // A gate rock is only ever the key's alternative: the same way down.
    if (e.reveal === 'push' && !graph.edges.some(k => k.reveal === 'key' && k.from === e.from && k.to === e.to)) {
      errors.push(`edge ${e.from}→${e.to}: a 'push' descent must pair with the Skull Key's door`);
    }
  }
  for (const id of ids) {
    const used = edgesFrom(graph, id).map(e => e.dir);
    if (new Set(used).size !== used.length) errors.push(`${id}: two doors share one footprint`);
  }
  // A Hidden Descent is a shortcut, never the only way: every floor must be
  // reachable through the doors that are drawn.
  const reachable = reachableNodes({ ...graph, edges: graph.edges.filter(e => !e.hidden) });
  for (const id of ids) if (!reachable.has(id)) errors.push(`${id}: unreachable from the Entrance`);
  if (graph.edges.some(e => e.reveal === 'key') && skullKeyNodes(graph).length === 0) {
    errors.push('no floor before the Skull Key door can hold the key');
  }
  const byOpenDoors = reachableNodes(graph, ['open']);
  for (const id of ofKind('forgeRoom')) {
    if (!byOpenDoors.has(id)) errors.push(`${id}: must be reachable through open doors alone`);
  }
  // A Spur is a dead end: its doors lead only deeper into the same Spur.
  for (const e of graph.edges) {
    if (graph.nodes[e.from]?.spur && !graph.nodes[e.to]?.spur) errors.push(`${e.from}: a Spur's door leads out of it, to ${e.to}`);
  }
  const intoPyramid = graph.edges.filter(e => graph.nodes[e.to]?.kind === 'pyramid');
  if (intoPyramid.some(e => e.reveal === 'open')) errors.push('the way to the Pyramid must be puzzle-locked');
  return errors;
}
