import { GRID } from '../game/GameConfig.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import { growGrassPatch, onlyGrassAt } from './grassPatch.js';

// The Ocean's coast, seeded per room. The sea fills the east of the room; the
// player comes in on the dry west side and looks out at it.
//
// Anatomy (set-dressing rulebook S1), each part with its job:
//   coastline — where the land stops: a slow swell along its length, never a
//               straight column (S2)
//   headland  — a rocky point pushed out into the sea in one third of the room;
//               its tip drops straight to deep water, so it has no beach
//   reef      — 2-3 sea stacks running on from the headland's tip, out into
//               the deep: the sea's own line (S11), and the eye's way out east
//   tide pools — 1-2 shallow pools caught among the headland's rocks
//   cove      — the shore bitten back in the other third: sheltered, its
//               shallows shelving wide and slow
//   beach     — sand from the water up, widest in the cove, thin along the open
//               coast, gone at the headland
//   wrack line — what the tide leaves at its high mark: a broken line of
//               seaweed with driftwood caught in it, running along the beach
//               (S11), thickest in the cove where the sea drops what it carries
//   dunes     — patches of dune grass behind the cove's wide beach, where the
//               wind piles the sand
//   shallows  — a wading strip at the water's edge, wide in the cove, one cell
//               at the headland
//   deep sea  — everything beyond, unbroken
//
// Positions (S7): the cove is where things wash up, so the Flippers' Push Rock
// sits on its beach above the wrack line; the headland is where the deep water
// comes close, so a Shore Fisherman stands on its tip. Which third holds which
// is rolled per room.
//
// The shape is stored on `room.oceanShape` ({ shore, shallowTo, headland,
// cove, fishingSpots, flipperCells, reef }) for every later reader.

const C = GRID.CELL_SIZE;
const LAST = GRID.COLS - 2;             // last interior column (east wall is COLS-1)

// The north and south exits open at the middle of their walls. The shore keeps
// clear of them, so the walk in from either exit stays on dry land.
const EXIT_ROWS_CLEAR = 4;
const EXIT_LANE_MIN_SHORE = 18;
// Elsewhere the cove may bite this far west.
const MIN_SHORE = 13;
// The Pearl pedestal's east exit opens at the middle of the east wall.
const EAST_EXIT_ROWS = [12, 18];

const SEAWEED = { char: '⸗', name: 'Seaweed', color: '#5f7a3a' };
const DRIFTWOOD = { char: '⸺', name: 'Driftwood', color: '#a89478' };
// A green Ocean's Wreckage: a ship's ribs and planks thrown up on the wrack line.
const WRECKAGE = [
  { char: '╪', name: 'Wreckage', color: '#8a6a48' },
  { char: '╧', name: 'Wreckage', color: '#7a5c3e' },
];
// The Message in a Bottle (oceanBottle.js) lies among it, some of the time.
const BOTTLE = { char: 'δ', name: 'Message in a Bottle', color: '#7fc29b' };
const BOTTLE_CHANCE = 0.5;
const DUNE_GRASS_COLOR = '#b4a462';
const DUNE_GRASS_NAME = 'Dune Grass';

/** Sand, or the wrack line's Seaweed and Driftwood: ground other features may build over. */
export function isBeachCell(obj) {
  if (obj.char === '.' && !obj.typeId) return true;
  const name = obj.data?.name;
  return obj.typeId === 'yard_prop'
    && (name === SEAWEED.name || name === DRIFTWOOD.name || name === WRECKAGE[0].name);
}

const rand = (lo, hi) => lo + Math.random() * (hi - lo);
const randInt = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * Roll the coast: per row, the first water column (`shore`), the column where
 * the shallows give way to deep water (`shallowTo`), and the headland and cove
 * profiles that shaped them.
 */
export function generateOceanShape(baseCol) {
  const north = Math.random() < 0.5;
  // Headland and cove take opposite thirds, centred off the exit rows.
  const headland = {
    row: north ? randInt(6, 9) : randInt(20, 23),
    reach: rand(6, 8),
    up: rand(3.5, 5.5),     // rows it spreads north of its centre
    down: rand(3.5, 5.5),   // and south — unequal, so the point leans
  };
  const cove = {
    row: north ? randInt(20, 23) : randInt(6, 9),
    depth: rand(2.5, 3.5),
    half: rand(4, 5.5),
  };
  const phase1 = rand(0, Math.PI * 2), phase2 = rand(0, Math.PI * 2), phase3 = rand(0, Math.PI * 2);

  const headlandAt = (row) => {
    const d = row - headland.row;
    const spread = d < 0 ? headland.up : headland.down;
    const t = 1 - Math.abs(d) / spread;
    return t > 0 ? headland.reach * Math.pow(t, 1.2) : 0;
  };
  const coveAt = (row) => {
    const d = Math.abs(row - cove.row);
    return d < cove.half ? cove.depth * Math.cos((Math.PI / 2) * (d / cove.half)) ** 2 : 0;
  };

  const shore = [], shallowTo = [], headlandBy = [], coveBy = [];
  for (let row = 0; row < GRID.ROWS; row++) {
    const swell = 1.4 * Math.sin(row * 0.3 + phase1) + 0.7 * Math.sin(row * 0.8 + phase2);
    const h = headlandAt(row), c = coveAt(row);
    // The tip of the point breaks unevenly.
    const jag = h > 2 ? randInt(-1, 0) : 0;
    let col = Math.round(baseCol + swell - c + h + jag);
    const nearExitRow = row <= EXIT_ROWS_CLEAR || row >= GRID.ROWS - 1 - EXIT_ROWS_CLEAR;
    col = clamp(col, nearExitRow ? EXIT_LANE_MIN_SHORE : MIN_SHORE, LAST - 4);
    shore.push(col);
    headlandBy.push(h);
    coveBy.push(c);
    // Shallows: wide and slow in the cove, one cell where the point drops away,
    // and along the open coast a strip that widens and narrows with the swell.
    const openShallows = 2 + Math.round(0.9 * Math.sin(row * 0.45 + phase3));
    const shallowCols = h > 1.5 ? 1 : c > 0.8 ? 2 + Math.round(c * 0.6) : openShallows;
    shallowTo.push(col + shallowCols);
  }
  return { shore, shallowTo, headland, cove, headlandBy, coveBy };
}

function clearCell(room, col, row) {
  room.backgroundObjects = room.backgroundObjects.filter(o =>
    !(Math.round(o.position.x / C) === col && Math.round(o.position.y / C) === row));
}

// A wall structure the coast reaches is taken out whole: the sea doesn't stand
// behind walls, and half a wall on a beach is no ruin, only a cut. Its cells
// leave the protected 'cells' region too, or the final cleanup would strip
// whatever is laid over them.
function clearWallStructures(room, seeds) {
  const map = room.collisionMap;
  const interior = (c, r) => c > 0 && r > 0 && c < GRID.COLS - 1 && r < GRID.ROWS - 1;
  const gone = new Set();
  const stack = seeds.filter(({ col, row }) => interior(col, row) && map[row][col]);
  while (stack.length) {
    const { col, row } = stack.pop();
    const key = `${col},${row}`;
    if (gone.has(key)) continue;
    gone.add(key);
    map[row][col] = false;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const c = col + dc, r = row + dr;
        if (interior(c, r) && map[r][c]) stack.push({ col: c, row: r });
      }
    }
  }
  if (gone.size === 0) return;
  for (const region of room.protectedRegions || []) {
    if (region.kind !== 'cells') continue;
    region.cells = region.cells.filter(c => !gone.has(`${c.col},${c.row}`));
  }
}

function water(room, col, row, deep) {
  clearCell(room, col, row);
  room.backgroundObjects.push(new BackgroundObject('~', col * C, row * C, { deepWater: deep }));
}

function sand(room, col, row) {
  clearCell(room, col, row);
  room.backgroundObjects.push(new BackgroundObject('.', col * C, row * C));
}

function prop(room, col, row, { char, name, color }, flags = {}) {
  clearCell(room, col, row);
  const obj = new BackgroundObject(char, col * C, row * C, {
    typeId: 'yard_prop',
    variantOverrides: { name, color, solid: false },
    ...flags,
  });
  obj.color = color;
  obj.animationColor = color;
  room.backgroundObjects.push(obj);
}

function rockAt(room, col, row) {
  return room.backgroundObjects.some(o => o.char === '0'
    && Math.round(o.position.x / C) === col && Math.round(o.position.y / C) === row);
}

function rock(gen, room, col, row) {
  clearCell(room, col, row);
  const obj = new BackgroundObject('0', col * C, row * C);
  gen.applyZoneProperties(obj, room.zone);
  room.backgroundObjects.push(obj);
}

/**
 * Lay the sea, the beach and the coast's dressing over a generated room.
 * `gen` is the RoomGenerator (zone properties for the rocks). Returns the
 * shape, also stored on `room.oceanShape`.
 */
export function stampOcean(gen, room, baseCol) {
  const shape = generateOceanShape(baseCol);
  const { shore, shallowTo, headlandBy, coveBy, headland } = shape;
  const beachTo = [];   // per row, the first sand column (beach runs beachTo..shore-1)
  const coastCells = [];

  // Sea and beach, row by row. Everything already in these cells goes.
  for (let row = 1; row < GRID.ROWS - 1; row++) {
    const h = headlandBy[row], c = coveBy[row];
    const beachWidth = h > 1.5 ? 0 : c > 0.8 ? 3 + Math.round(c * 0.7) : randInt(1, 2);
    beachTo[row] = shore[row] - beachWidth;
    const landward = Math.min(beachTo[row], shore[row] - Math.round(h)) - 2;
    for (let col = landward; col <= LAST; col++) coastCells.push({ col, row });
    // The room's own puddles near the beach would read as broken shallows.
    const drySince = beachTo[row] - 4;
    room.backgroundObjects = room.backgroundObjects.filter(o => !(o.char === '~' && !o.deepWater
      && Math.round(o.position.y / C) === row && Math.round(o.position.x / C) >= drySince));
  }
  clearWallStructures(room, coastCells);
  for (let row = 1; row < GRID.ROWS - 1; row++) {
    for (let col = shore[row]; col <= LAST; col++) water(room, col, row, col >= shallowTo[row]);
    for (let col = beachTo[row]; col < shore[row]; col++) sand(room, col, row);
  }

  const headlandRows = [];
  for (let row = 1; row < GRID.ROWS - 1; row++) if (headlandBy[row] > 1.5) headlandRows.push(row);
  const fishingSpots = dressHeadland(gen, room, shape, headlandRows);
  const reef = placeReef(gen, room, shape, headlandRows);
  layWrackLine(room, shape, beachTo);
  if (room.zone === 'green') wreckAshore(room, shape, beachTo);
  growDunes(room, shape, beachTo);

  // The Flippers' rock: the cove's beach, above the wrack line.
  const flipperCells = [];
  for (let row = 1; row < GRID.ROWS - 1; row++) {
    if (coveBy[row] < 1) continue;
    // Landward of the wrack line (layWrackLine's mark and its second strand).
    const mark = shore[row] - 1 - Math.floor((shore[row] - beachTo[row]) / 2);
    for (let col = beachTo[row]; col < mark - 1; col++) flipperCells.push({ col, row });
  }

  room.oceanShape = { ...shape, beachTo, fishingSpots, flipperCells, reef, headlandRow: headland.row };
  return room.oceanShape;
}

// The headland's ground: an unbroken rampart of boulders along its sea edge
// (doubled at the tip, so the point reads as one rock mass), a few strewn over
// its back, and tide pools left among them. Returns the land cells on its tip
// that face deep water — where a Fisherman would stand.
function dressHeadland(gen, room, shape, rows) {
  const { shore, headlandBy } = shape;
  const tipRows = rows.filter(r => headlandBy[r] > shape.headland.reach * 0.55);
  const fishingSpots = [];
  // The tip's last land cell faces the deep: keep one open per row for a
  // Fisherman; line the rest of the edge with boulders.
  for (const row of rows) {
    const edge = shore[row] - 1;
    if (tipRows.includes(row) && fishingSpots.length < 3 && Math.random() < 0.6) {
      fishingSpots.push({ col: edge, row });
      sand(room, edge, row);   // spawnShoreFisherman scoops it from under him
      continue;
    }
    rock(gen, room, edge, row);
  }
  // The point's back, between the old line of the coast and its edge: sand
  // run out from the beach, boulders strewn over it.
  for (const row of rows) {
    const from = shore[row] - Math.round(headlandBy[row]) - 1;
    const spot = fishingSpots.some(f => f.row === row);
    for (let col = from; col < shore[row] - 1; col++) {
      if (room.collisionMap[row][col]) continue;
      // The way out to a fishing spot stays open.
      const path = spot && col === shore[row] - 2;
      const rampart = tipRows.includes(row) && col === shore[row] - 2;
      if (!path && (rampart || Math.random() < 0.1)) rock(gen, room, col, row);
      else sand(room, col, row);
    }
  }
  // Tide pools: shallow water ringed by the point's ground, never on its edge.
  const pools = [];
  for (const row of rows) {
    for (let col = shore[row] - Math.round(headlandBy[row]) + 1; col < shore[row] - 2; col++) {
      if (!room.collisionMap[row][col] && !rockAt(room, col, row)) pools.push({ col, row });
    }
  }
  const poolCount = Math.min(pools.length, randInt(1, 2));
  for (let i = 0; i < poolCount; i++) {
    const { col, row } = pools.splice(Math.floor(Math.random() * pools.length), 1)[0];
    water(room, col, row, false);
  }
  const reached = walkableFromMainland(room);
  return fishingSpots.filter(({ col, row }) => reached.has(`${col},${row}`));
}

// Cells a player without Flippers can walk to from the room's west side:
// boulders, walls and deep water stop them.
export function walkableFromMainland(room) {
  const blocked = new Set();
  for (const o of room.backgroundObjects) {
    if (o.char === '0' || o.deepWater) blocked.add(`${Math.round(o.position.x / C)},${Math.round(o.position.y / C)}`);
  }
  const open = (c, r) => c > 0 && r > 0 && c < GRID.COLS - 1 && r < GRID.ROWS - 1
    && !room.collisionMap[r][c] && !blocked.has(`${c},${r}`);
  const reached = new Set();
  const queue = [];
  for (let r = 1; r < GRID.ROWS - 1; r++) if (open(1, r)) { reached.add(`1,${r}`); queue.push([1, r]); }
  while (queue.length) {
    const [c, r] = queue.shift();
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc, nr = r + dr, key = `${nc},${nr}`;
      if (reached.has(key) || !open(nc, nr)) continue;
      reached.add(key);
      queue.push([nc, nr]);
    }
  }
  return reached;
}

// Sea stacks on from the headland's tip in one diagonal run, a gap of water
// between each, leaning away from the room's middle: the point carried on
// under the sea. Clear of the east exit. Returns the stacks' cells, the
// headland's end first.
function placeReef(gen, room, shape, rows) {
  const reef = [];
  if (rows.length === 0) return reef;
  const { shore, headland } = shape;
  const tipRow = rows.reduce((best, r) => (shore[r] > shore[best] ? r : best), rows[0]);
  const drift = headland.row < GRID.ROWS / 2 ? -1 : 1;
  let col = shore[tipRow], row = tipRow;
  const stacks = randInt(2, 3);
  for (let i = 0; i < stacks; i++) {
    col += i === 0 ? 2 : 1;
    row += drift;
    if (col > LAST || row < 1 || row > GRID.ROWS - 2) break;
    if (col >= LAST - 3 && row >= EAST_EXIT_ROWS[0] && row <= EAST_EXIT_ROWS[1]) break;
    rock(gen, room, col, row);
    reef.push({ col, row });
  }
  return reef;
}

// The high-tide mark: a broken line of seaweed partway up the beach, with
// driftwood caught in it. A second strand lies above it in the cove.
function layWrackLine(room, shape, beachTo) {
  const { shore, coveBy } = shape;
  for (let row = 1; row < GRID.ROWS - 1; row++) {
    const width = shore[row] - beachTo[row];
    if (width < 2) continue;
    const mark = shore[row] - 1 - Math.floor(width / 2);
    if (Math.random() < 0.8) {
      prop(room, mark, row, Math.random() < 0.18 ? DRIFTWOOD : SEAWEED);
    }
    if (coveBy[row] > 1.5 && Math.random() < 0.5) {
      prop(room, mark - 1, row, Math.random() < 0.3 ? DRIFTWOOD : SEAWEED);
    }
  }
}

// A green Ocean: a wreck came ashore on the wrack line, somewhere in the
// room's middle rows (the Sunken Ship lies out east), and sometimes a
// Message in a Bottle washed up beside it.
function wreckAshore(room, shape, beachTo) {
  const { shore } = shape;
  const markOf = row => shore[row] - 1 - Math.floor((shore[row] - beachTo[row]) / 2);
  const rows = [];
  for (let row = 9; row <= 21; row++) if (shore[row] - beachTo[row] >= 2) rows.push(row);
  if (rows.length === 0) return;
  const centre = rows[Math.floor(Math.random() * rows.length)];
  const spread = rows.filter(r => Math.abs(r - centre) <= 2);
  for (const row of spread) {
    if (row !== centre && Math.random() < 0.15) continue;
    const mark = markOf(row);
    prop(room, mark, row, WRECKAGE[Math.floor(Math.random() * WRECKAGE.length)]);
    if (Math.random() < 0.5 && mark - 1 >= beachTo[row]) {
      prop(room, mark - 1, row, WRECKAGE[Math.floor(Math.random() * WRECKAGE.length)]);
    }
  }
  if (Math.random() >= BOTTLE_CHANCE) return;
  // The bottle lies a row or two off the wreck, on the same line.
  const near = rows.filter(r => Math.abs(r - centre) >= 1 && Math.abs(r - centre) <= 3);
  if (near.length === 0) return;
  const row = near[Math.floor(Math.random() * near.length)];
  prop(room, markOf(row), row, BOTTLE, { messageBottle: true });
}

// Dune grass behind the cove's beach: two or three patches spread along the
// cove, as thick as a Tall Grass swath, never out on the sand.
function growDunes(room, shape, beachTo) {
  const { coveBy } = shape;
  const coveRows = [];
  for (let row = 1; row < GRID.ROWS - 1; row++) if (coveBy[row] >= 1) coveRows.push(row);
  if (coveRows.length === 0) return;
  const accepts = (col, row) => col >= 1 && row >= 1 && row < GRID.ROWS - 1
    && col < beachTo[row] && !room.collisionMap[row][col] && onlyGrassAt(room, col, row);
  const patches = randInt(2, 3);
  for (let i = 0; i < patches; i++) {
    // Spread the centres along the cove, each a little back from the sand.
    const row = coveRows[Math.floor(((i + rand(0.2, 0.8)) / patches) * coveRows.length)];
    const radius = rand(1.6, 2.4);
    growGrassPatch(room, {
      col: beachTo[row] - randInt(1, 2), row, radius,
      pairs: Math.round(Math.PI * radius * radius * rand(0.9, 1.2)),
      name: DUNE_GRASS_NAME, color: DUNE_GRASS_COLOR, accepts,
    });
  }
}
