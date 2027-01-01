// The Labyrinth — the Gray Dungeon's graph shape (claudedocs/gray-dungeon.md,
// "The maze's graph"). Where every other Dungeon Graph runs one way down from
// the Entrance, the Labyrinth interlocks: its staircases run both ways, its
// rooms loop back on each other, and nothing in it is "deeper" than anything
// else, so no floor has a Basement number or an up-stairs.
//
// Each of the five cells sits behind two rooms of its own (near, then far).
// The far rooms, three junctions and the Entrance interlock. The broken
// Pyramid hangs off that core as a dead end.
//
// A staircase is stored as two directed edges, one per end, that share a
// `letter` (drawn in cipher below each end) and name each other's side with
// `backDir`. An edge whose far end is one step nearer a cell, within
// TRAIL_REACH staircases of it, names that cell in `trailTo`; the stairs wear
// the color of whichever hero the cell holds (LabyrinthSystem.trailColor).
//
// Pure and import-free, so tools/check-dungeon-graphs.mjs runs it in plain Node.

const CELLS = 5;
const JUNCTIONS = 3;
// Stair pairs among the 19 rooms, before the broken Pyramid's own.
const TARGET_PAIRS = 24;
const MIN_PAIRS = 22;
// Every floor template connects its four footprints, so a room takes at most
// four stairs. The Entrance keeps its South for the way outside.
const SIDES = ['N', 'S', 'W', 'E'];
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
// A stair points at a cell when it is at most this many stairs from it,
// counting itself.
export const TRAIL_REACH = 3;

const sidesOf = id => (id === 'entrance' ? SIDES.filter(side => side !== 'S') : SIDES);

function shuffled(list, rng) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Errors in a Labyrinth's Dungeon Recipe (empty array when it is sound). */
export function validateLabyrinthRecipe(recipe) {
  const errors = [];
  if (!(Number.isInteger(recipe.delveDepth) && recipe.delveDepth > 0)) {
    errors.push('a labyrinth needs a delveDepth (a positive integer): its floors have no Basement to take one from');
  }
  if (recipe.boss) errors.push('a labyrinth has no Vault, so it takes no boss');
  return errors;
}

/** Stair counts from `start` to every node. */
function distancesFrom(graph, start) {
  const dist = { [start]: 0 };
  const queue = [start];
  while (queue.length) {
    const id = queue.shift();
    for (const e of graph.edges) {
      if (e.from !== id || e.to in dist) continue;
      dist[e.to] = dist[id] + 1;
      queue.push(e.to);
    }
  }
  return dist;
}

/** Undirected stair pairs for one attempt, as [a, b] node ids. */
function rollPairs(rng) {
  const pairs = [];
  const capacity = id => sidesOf(id).length - pairs.filter(p => p.includes(id)).length;
  const join = (a, b) => pairs.push([a, b]);
  const joined = (a, b) => pairs.some(p => p.includes(a) && p.includes(b));
  const pick = list => list[Math.floor(rng() * list.length)];

  const core = [];
  for (let i = 0; i < CELLS; i++) {
    join(`cell${i}`, `near${i}`);
    join(`near${i}`, `far${i}`);
    core.push(`far${i}`);
  }
  for (let i = 0; i < JUNCTIONS; i++) core.push(`junction${i}`);

  // A spanning tree over the core, so it is one piece…
  const order = shuffled(core, rng);
  order.forEach((id, i) => {
    const earlier = order.slice(0, i).filter(other => capacity(other) > 0);
    if (earlier.length) join(id, pick(earlier));
  });
  // …two ways in from the Entrance…
  order.filter(id => capacity(id) > 0).slice(0, 2).forEach(id => join('entrance', id));
  // …and loops until the stairs run out.
  for (let tries = 0; tries < 400 && pairs.length < TARGET_PAIRS; tries++) {
    const a = pick(core);
    const b = pick(core);
    if (a !== b && !joined(a, b) && capacity(a) > 0 && capacity(b) > 0) join(a, b);
  }
  // The core's slots never divide evenly, so at least one side is always free.
  const host = pick(core.filter(id => capacity(id) > 0));
  if (host) join(host, 'pyramid');
  return pairs;
}

function rollOnce(rng, delveDepth) {
  const node = kind => ({ kind, basement: null, delveDepth });
  const nodes = { entrance: node('entrance') };
  for (let i = 0; i < CELLS; i++) {
    nodes[`cell${i}`] = node('heroCell');
    nodes[`near${i}`] = { ...node('corridor'), cell: `cell${i}` };
    nodes[`far${i}`] = { ...node('corridor'), cell: `cell${i}` };
  }
  for (let i = 0; i < JUNCTIONS; i++) nodes[`junction${i}`] = node('corridor');
  nodes.pyramid = node('brokenPyramid');

  const pairs = rollPairs(rng);
  const letters = shuffled([...LETTERS], rng);
  const sides = {};
  for (const id of Object.keys(nodes)) sides[id] = shuffled(sidesOf(id), rng);
  const edges = [];
  pairs.forEach(([a, b], i) => {
    const letter = letters[i];
    const sideA = sides[a].pop();
    const sideB = sides[b].pop();
    edges.push({ from: a, dir: sideA, to: b, backDir: sideB, reveal: 'open', letter });
    edges.push({ from: b, dir: sideB, to: a, backDir: sideA, reveal: 'open', letter });
  });

  const graph = { shape: 'labyrinth', nodes, edges };
  for (let i = 0; i < CELLS; i++) {
    const cell = `cell${i}`;
    const dist = distancesFrom(graph, cell);
    for (const e of edges) {
      if (dist[e.from] <= TRAIL_REACH && dist[e.to] === dist[e.from] - 1) e.trailTo = cell;
    }
  }
  return graph;
}

/** Roll one visit's Labyrinth. About 1 roll in 600 strands a room and is rolled again. */
export function buildLabyrinth(recipe, rng = Math.random) {
  let graph;
  for (let tries = 0; tries < 50; tries++) {
    graph = rollOnce(rng, recipe.delveDepth);
    if (validateLabyrinth(graph).length === 0) break;
  }
  return graph;
}

/** Structural errors in a built Labyrinth (empty array when it is sound). */
export function validateLabyrinth(graph) {
  const errors = [];
  const ids = Object.keys(graph.nodes);
  const cells = ids.filter(id => graph.nodes[id].kind === 'heroCell');
  const stairsOf = id => graph.edges.filter(e => e.from === id);

  if (cells.length !== CELLS) errors.push(`${cells.length} cells, not ${CELLS}`);
  if (ids.some(id => graph.nodes[id].kind === 'vault')) errors.push('a labyrinth has no Vault');
  for (const id of [...cells, 'pyramid']) {
    if (stairsOf(id).length !== 1) errors.push(`${id}: a dead end needs exactly one staircase`);
  }
  for (const id of ids) {
    const used = stairsOf(id).map(e => e.dir);
    if (new Set(used).size !== used.length) errors.push(`${id}: two stairs share one footprint`);
    if (used.some(dir => !sidesOf(id).includes(dir))) errors.push(`${id}: a staircase on a side it doesn't have`);
  }

  const letters = {};
  for (const e of graph.edges) {
    (letters[e.letter] ??= []).push(e);
    if (e.reveal !== 'open') errors.push(`${e.from}→${e.to}: a labyrinth's stairs are always open`);
  }
  for (const [letter, ends] of Object.entries(letters)) {
    const [a, b] = ends;
    if (ends.length !== 2 || a.from !== b.to || a.to !== b.from || a.dir !== b.backDir || b.dir !== a.backDir) {
      errors.push(`stair ${letter}: its two ends don't match`);
    }
  }
  const pairs = Object.keys(letters).length;
  if (pairs < MIN_PAIRS + 1 || pairs > LETTERS.length) errors.push(`${pairs} stair pairs`);

  const fromEntrance = distancesFrom(graph, 'entrance');
  for (const id of ids) if (!(id in fromEntrance)) errors.push(`${id}: unreachable from the Entrance`);
  for (const [i, cell] of cells.entries()) {
    if (fromEntrance[cell] <= TRAIL_REACH) errors.push(`${cell}: its trail shows at the Entrance`);
    const dist = distancesFrom(graph, cell);
    for (const other of cells.slice(i + 1)) {
      if (dist[other] < 2 * TRAIL_REACH - 1) errors.push(`${cell} and ${other}: close enough for their trails to cross`);
    }
  }
  return errors;
}
