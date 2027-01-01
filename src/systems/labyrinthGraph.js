// The Labyrinth — the Gray Dungeon's graph shape (claudedocs/gray-dungeon.md,
// "The maze's graph"). Where every other Dungeon Graph runs one way down from
// the Entrance, the Labyrinth interlocks: its staircases run both ways and its
// rooms loop back on each other. It is still a delve. Every staircase goes
// exactly one Basement down or up, so the way to a cell may have to climb
// before it can go deeper, and each floor costs more than the one above.
//
// Each of the five cells lies two Basements below the interlocking core,
// behind two rooms of its own (far, then near). The core is the far rooms and
// three junctions, B-2 to B-5, under the Entrance at B-1. One cell alone is the
// bottom floor, B-7; the others are on B-5 or B-6. The broken Pyramid hangs
// off the core as a dead end, one Basement down.
//
// A staircase is stored as two directed edges, one per end, that share a
// `letter` (drawn in cipher below each end) and name each other's side with
// `backDir`; the end that goes up is marked `climbs`. An edge whose far end is one step nearer a cell, within
// TRAIL_REACH staircases of it, names that cell in `trailTo`; the stairs wear
// the color of whichever hero the cell holds (LabyrinthSystem.trailColor).
//
// Pure and import-free, so tools/check-dungeon-graphs.mjs runs it in plain Node.

const CELLS = 5;
const JUNCTIONS = 3;
// The Basements of the core. Two junctions sit right under the Entrance; the
// other rooms roll between the two middle ones, except the far room over the
// bottom floor.
const TOP_JUNCTIONS = 2;
const TOP_BASEMENT = 2;
const MIDDLE_BASEMENTS = [3, 4];
const LOWEST_CORE_BASEMENT = 5;
const CELL_DROP = 2; // a cell's Basements below its far room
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

/** The Basement of every room but the Pyramid, which goes under its host. */
function rollBasements(rng) {
  const middle = () => MIDDLE_BASEMENTS[Math.floor(rng() * MIDDLE_BASEMENTS.length)];
  const basements = { entrance: 1 };
  for (let i = 0; i < JUNCTIONS; i++) basements[`junction${i}`] = i < TOP_JUNCTIONS ? TOP_BASEMENT : middle();
  for (let i = 0; i < CELLS; i++) {
    const far = i === CELLS - 1 ? LOWEST_CORE_BASEMENT : middle();
    basements[`far${i}`] = far;
    basements[`near${i}`] = far + 1;
    basements[`cell${i}`] = far + CELL_DROP;
  }
  return basements;
}

/** Undirected stair pairs for one attempt, as [a, b] node ids. Every pair is one Basement apart. */
function rollPairs(rng, basements) {
  const pairs = [];
  const capacity = id => sidesOf(id).length - pairs.filter(p => p.includes(id)).length;
  const join = (a, b) => pairs.push([a, b]);
  const joined = (a, b) => pairs.some(p => p.includes(a) && p.includes(b));
  const adjacent = (a, b) => Math.abs(basements[a] - basements[b]) === 1;
  const pick = list => list[Math.floor(rng() * list.length)];

  const core = [];
  for (let i = 0; i < CELLS; i++) {
    join(`cell${i}`, `near${i}`);
    join(`near${i}`, `far${i}`);
    core.push(`far${i}`);
  }
  for (let i = 0; i < JUNCTIONS; i++) core.push(`junction${i}`);

  // Two ways down from the Entrance…
  for (let i = 0; i < TOP_JUNCTIONS; i++) join('entrance', `junction${i}`);
  // …a tree grown from there over the core, so it is one piece…
  const placed = core.filter(id => basements[id] === TOP_BASEMENT);
  const waiting = shuffled(core.filter(id => !placed.includes(id)), rng);
  while (waiting.length) {
    const hostsOf = id => placed.filter(other => adjacent(id, other) && capacity(other) > 0);
    const i = waiting.findIndex(id => hostsOf(id).length);
    if (i === -1) break; // stranded: validateLabyrinth turns this roll down
    const [id] = waiting.splice(i, 1);
    join(id, pick(hostsOf(id)));
    placed.push(id);
  }
  // …and loops until the stairs run out.
  for (let tries = 0; tries < 400 && pairs.length < TARGET_PAIRS; tries++) {
    const a = pick(core);
    const b = pick(core);
    if (adjacent(a, b) && !joined(a, b) && capacity(a) > 0 && capacity(b) > 0) join(a, b);
  }
  const hosts = core.filter(id => capacity(id) > 0);
  if (hosts.length) {
    const host = pick(hosts);
    basements.pyramid = basements[host] + 1;
    join(host, 'pyramid');
  }
  return pairs;
}

function rollOnce(rng) {
  const node = kind => ({ kind });
  const nodes = { entrance: node('entrance') };
  for (let i = 0; i < CELLS; i++) {
    nodes[`cell${i}`] = node('heroCell');
    nodes[`near${i}`] = { ...node('corridor'), cell: `cell${i}` };
    nodes[`far${i}`] = { ...node('corridor'), cell: `cell${i}` };
  }
  for (let i = 0; i < JUNCTIONS; i++) nodes[`junction${i}`] = node('corridor');
  nodes.pyramid = node('brokenPyramid');

  const basements = rollBasements(rng);
  const pairs = rollPairs(rng, basements);
  for (const id of Object.keys(nodes)) nodes[id].basement = basements[id];
  const letters = shuffled([...LETTERS], rng);
  const sides = {};
  for (const id of Object.keys(nodes)) sides[id] = shuffled(sidesOf(id), rng);
  const edges = [];
  pairs.forEach(([a, b], i) => {
    const letter = letters[i];
    const sideA = sides[a].pop();
    const sideB = sides[b].pop();
    edges.push({ from: a, dir: sideA, to: b, backDir: sideB, climbs: basements[b] < basements[a], reveal: 'open', letter });
    edges.push({ from: b, dir: sideB, to: a, backDir: sideA, climbs: basements[a] < basements[b], reveal: 'open', letter });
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

/** Roll one visit's Labyrinth. A roll that strands a room or runs short of loops is rolled again. */
export function buildLabyrinth(rng = Math.random) {
  let graph;
  for (let tries = 0; tries < 50; tries++) {
    graph = rollOnce(rng);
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

  const basementOf = id => graph.nodes[id].basement;
  if (basementOf('entrance') !== 1) errors.push('the Entrance is not B-1');
  const bottom = Math.max(...ids.map(basementOf));
  const onBottom = ids.filter(id => basementOf(id) === bottom);
  if (onBottom.length !== 1 || !cells.includes(onBottom[0])) errors.push(`the bottom floor is not one cell alone: ${onBottom}`);

  const letters = {};
  for (const e of graph.edges) {
    if (basementOf(e.to) - basementOf(e.from) !== (e.climbs ? -1 : 1)) {
      errors.push(`${e.from}→${e.to}: a staircase goes one Basement ${e.climbs ? 'up' : 'down'}`);
    }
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
