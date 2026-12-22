import { GRID } from '../game/GameConfig.js';

/**
 * Underground (U room) layout: the pure geometry of the two planes. No game
 * state and no entities. RoomGenerator.generateUndergroundRoom stamps the
 * result onto the Room. See GLOSSARY.md "Underground", "Exit Clearing",
 * "Ramp", "Gallery", "Hub".
 *
 * Surface (plane 0): one Exit Clearing at each of the four exits, each its own
 * width, depth and offset along its edge, with ragged corners. Everything else
 * is the obsidian shelf. Each clearing's innermost row carries that side's
 * Ramp (2-4 cells, anywhere along the row) between two cap rocks.
 *
 * Cave (plane 1): solid rock, carved. A Gallery winds from each Ramp's landing
 * to the Hub, a rough chamber near the middle; side pockets bud off the
 * Galleries as dead ends, some branching on to a second chamber. The Cave
 * Pool, shallow water, lies in the largest pocket or the Hub. Past the
 * deepest pocket's far wall, the Sealed Alcove waits behind its seal, and
 * one other pocket is closed off by Bombable rocks. The cave keeps
 * a one-cell rock rind round every clearing, so the only way between the
 * planes is a Ramp.
 *
 * Coordinates are grid cells inside the room border (1..COLS-2 / 1..ROWS-2).
 * Each side is built in edge-local terms: `a` runs along the edge, `d` is the
 * depth in from it (d = 1 is the row beside the border).
 */

const COLS = GRID.COLS;
const ROWS = GRID.ROWS;
const MID = Math.floor(COLS / 2); // the exit lane's column (north/south) or row (east/west)

export const SIDES = ['north', 'south', 'east', 'west'];

// Which way each side's Ramp glyph points: away from the cave, toward the
// surface. PhysicsSystem.updatePlane reads it (entranceAxis 'all').
export const RAMP_DIRECTION = { north: 'up', south: 'down', east: 'right', west: 'left' };
export const RAMP_GLYPH = { north: '^', south: 'v', east: '>', west: '<' };
export const OPPOSITE_SIDE = { north: 'south', south: 'north', east: 'west', west: 'east' };

// A clearing spans CLEARING_WIDTH cells along its edge (the exit lane always
// inside it) and CLEARING_DEPTH in. Depth starts at 4 so the Ramp row sits
// past the exit lane (ExitSystem EXIT_LANE_CELLS = 3): crossing a Ramp never
// walks the player out of the room.
const CLEARING_WIDTH = { min: 5, max: 9 };
const CLEARING_DEPTH = { min: 4, max: 6 };
// Ramp width. The player's hitbox is a whole cell, so a one-cell Ramp between
// two solid caps would only pass a body lined up to the pixel.
const RAMP_WIDTH = { min: 2, max: 4 };
// The REST corridor: the south rows beside the border stay open across these
// columns so the south exit's REST signage is never buried in obsidian.
const REST_CORRIDOR = { minA: 10, maxA: 20, maxD: 3 };
// Chance each of a clearing's four corners is bitten off (the ragged edge).
const CORNER_BITE_CHANCE = 0.5;

const HUB_RADIUS = { min: 3.2, max: 4.4 };
const HUB_JITTER = 2; // cells the Hub's centre may stray from the middle
const POCKET_COUNT = { min: 3, max: 5 };
const POCKET_STUB = { min: 2, max: 4 };
const POCKET_RADIUS = { min: 1.6, max: 2.6 };
// Chance a pocket branches: a second chamber buds off its far wall, so a
// dead end can lead on to a deeper one.
const POCKET_BRANCH_CHANCE = 0.45;
const POCKET_ATTEMPTS = 80;
// The Cave Pool: shallow water in the largest pocket, or now and then the Hub.
const CAVE_POOL_SIZE = { min: 4, max: 9 };
const CAVE_POOL_HUB_CHANCE = 0.25;
// The Sealed Alcove: a chamber of new rock past the deepest pocket's far wall,
// reached only through its Alcove Seal (1-3 cells).
const ALCOVE_SEAL_LENGTH = { min: 1, max: 3 };
const ALCOVE_RADIUS = { min: 1.6, max: 2.3 };
const ALCOVE_MIN_CELLS = 5;
const ALCOVE_ATTEMPTS = 4; // per pocket and direction
// How much a Gallery wanders: per-cell path cost is 1 + noise * this, over
// coarse value noise (one random value per NOISE_CELL block, blended), so a
// Gallery takes long bends round the dear ground. 0 is a straight run.
const GALLERY_WANDER = 14;
const NOISE_CELL = 5;
// Per Gallery cell: chance it widens to two cells (the neighbour across the
// path), and chance it bulges to three.
const GALLERY_WIDEN_CHANCE = 0.85;
const GALLERY_BULGE_CHANCE = 0.15;
const LAYOUT_ATTEMPTS = 20;

const rand = (lo, hi) => lo + Math.random() * (hi - lo);
const randInt = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
const key = (col, row) => `${col},${row}`;
const inBounds = (col, row) => col >= 1 && row >= 1 && col <= COLS - 2 && row <= ROWS - 2;

// Edge-local (a, d) → grid cell, per side.
function toCell(side, a, d) {
  switch (side) {
    case 'north': return { col: a, row: d };
    case 'south': return { col: a, row: ROWS - 1 - d };
    case 'west':  return { col: d, row: a };
    case 'east':  return { col: COLS - 1 - d, row: a };
  }
  return null;
}

/**
 * One side's Exit Clearing and Ramp. Returns { side, cells, ramp, caps,
 * landing, spawn }, all grid cells.
 */
function buildClearing(side) {
  const rampWidth = randInt(RAMP_WIDTH.min, RAMP_WIDTH.max);
  const width = randInt(Math.max(CLEARING_WIDTH.min, rampWidth + 2), CLEARING_WIDTH.max);
  const depth = randInt(CLEARING_DEPTH.min, CLEARING_DEPTH.max);
  // Offset along the edge: the span may sit anywhere that keeps the exit lane
  // (a = MID) at least one cell in from either end.
  const a0 = randInt(MID - width + 2, MID - 1);
  const a1 = a0 + width - 1;

  // The Ramp's two caps and the cells between them sit on the innermost row.
  const capLeft = randInt(a0, a1 - rampWidth - 1);
  const rampAs = [];
  for (let i = 1; i <= rampWidth; i++) rampAs.push(capLeft + i);
  const capRight = capLeft + rampWidth + 1;

  // Cells no corner bite may take: the exit lane, the Ramp row's caps and Ramp,
  // the row in front of the Ramp (its approach), and the plug footprint.
  const keep = new Set();
  for (let d = 1; d <= depth; d++) keep.add(key(MID, d));
  for (let a = capLeft; a <= capRight; a++) { keep.add(key(a, depth)); keep.add(key(a, depth - 1)); }
  // The plug footprint too, so every exit can hold a Barricade (bug #602).
  for (let a = MID - 1; a <= MID + 1; a++) for (let d = 1; d <= 2; d++) keep.add(key(a, d));

  const local = new Set();
  for (let a = a0; a <= a1; a++) for (let d = 1; d <= depth; d++) local.add(key(a, d));

  // Bite each corner: a short run off its end column, one or two cells deep.
  for (const [a, dStart, dStep] of [[a0, 1, 1], [a1, 1, 1], [a0, depth, -1], [a1, depth, -1]]) {
    if (Math.random() >= CORNER_BITE_CHANCE) continue;
    const bite = randInt(1, 2);
    for (let i = 0; i < bite; i++) {
      const d = dStart + i * dStep;
      if (!keep.has(key(a, d))) local.delete(key(a, d));
    }
  }

  if (side === 'south') {
    for (let a = REST_CORRIDOR.minA; a <= REST_CORRIDOR.maxA; a++) {
      for (let d = 1; d <= REST_CORRIDOR.maxD; d++) local.add(key(a, d));
    }
  }

  const cells = [...local].map(k => {
    const [a, d] = k.split(',').map(Number);
    return toCell(side, a, d);
  });
  return {
    side,
    cells,
    ramp: rampAs.map(a => toCell(side, a, depth)),
    caps: [toCell(side, capLeft, depth), toCell(side, capRight, depth)],
    landing: rampAs.map(a => toCell(side, a, depth + 1)),
    // The surface row the Ramp is taken from (the row in front of it).
    approach: rampAs.map(a => toCell(side, a, depth - 1)),
    // The first two rows of the exit lane, where a Barricade's plug stands
    // (BarricadeSystem.laneFootprint at its default depth and spread).
    plugFootprint: [MID - 1, MID, MID + 1].flatMap(a => [1, 2].map(d => toCell(side, a, d))),
    // Where a player arriving from the opposite exit lands: on the exit
    // lane, three cells in (the same spot the fixed layout used).
    spawn: toCell(side, MID, 3),
    // Edge-local metrics, kept for the layout check and later placers.
    width, depth, rampWidth,
  };
}

// Cheapest path over allowed cells with a random per-cell cost (Dijkstra on a
// 28×28 grid), so the result winds rather than running straight. Returns the
// cells from start to goal inclusive, or null when the goal can't be reached.
function windingPath(start, goal, allowed, noise) {
  const dist = new Map([[key(start.col, start.row), 0]]);
  const prev = new Map();
  const open = [{ ...start, cost: 0 }];
  const goalKey = key(goal.col, goal.row);
  while (open.length > 0) {
    let best = 0;
    for (let i = 1; i < open.length; i++) if (open[i].cost < open[best].cost) best = i;
    const cur = open.splice(best, 1)[0];
    const curKey = key(cur.col, cur.row);
    if (cur.cost > dist.get(curKey)) continue;
    if (curKey === goalKey) break;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const col = cur.col + dc, row = cur.row + dr;
      if (!allowed(col, row)) continue;
      const k = key(col, row);
      const cost = cur.cost + 1 + noise[row][col] * GALLERY_WANDER;
      if (cost < (dist.get(k) ?? Infinity)) {
        dist.set(k, cost);
        prev.set(k, curKey);
        open.push({ col, row, cost });
      }
    }
  }
  if (!dist.has(goalKey)) return null;
  const path = [];
  for (let k = goalKey; k; k = prev.get(k)) {
    const [col, row] = k.split(',').map(Number);
    path.unshift({ col, row });
    if (k === key(start.col, start.row)) break;
  }
  return path;
}

const STEPS_4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const STEPS_8 = [...STEPS_4, [1, 1], [1, -1], [-1, 1], [-1, -1]];

// Open cells (grid value 0) reached from `start`. `diagonal` also steps
// corner to corner: the stricter test for "is this place sealed off", since a
// player squeezes past where two rocks only touch at a corner.
function reachableFrom(grid, start, diagonal = false) {
  const seen = new Set([key(start.col, start.row)]);
  const queue = [start];
  while (queue.length > 0) {
    const { col, row } = queue.shift();
    for (const [dc, dr] of diagonal ? STEPS_8 : STEPS_4) {
      const c = col + dc, r = row + dr;
      const k = key(c, r);
      if (!seen.has(k) && grid[r]?.[c] === 0) { seen.add(k); queue.push({ col: c, row: r }); }
    }
  }
  return seen;
}

/**
 * The Cave Pool: a patch of shallow water grown from the middle of the
 * largest pocket (or, now and then, the Hub), never over a Gallery's core.
 * Returns { home: 'pocket' | 'hub', pocketIndex, cells, cellKeys } or null
 * when no home is big enough.
 */
function buildCavePool(pockets, hubCells, core, caveGrid) {
  const isOpen = c => caveGrid[c.row][c.col] === 0 && !core.has(key(c.col, c.row));
  let home = 'pocket';
  let pocketIndex = -1;
  let ground = [];
  pockets.forEach((p, i) => {
    const cells = p.cells.filter(isOpen);
    if (cells.length > ground.length) { ground = cells; pocketIndex = i; }
  });
  const hubGround = hubCells.filter(isOpen);
  if ((Math.random() < CAVE_POOL_HUB_CHANCE || ground.length < CAVE_POOL_SIZE.min) &&
      hubGround.length >= CAVE_POOL_SIZE.min * 2) {
    home = 'hub';
    pocketIndex = -1;
    ground = hubGround;
  }
  if (ground.length < CAVE_POOL_SIZE.min) return null;

  // Grow from the cell nearest the home's middle. In a pocket the pool leaves
  // at least one dry cell; in the Hub it takes at most a third of the floor.
  const groundKeys = new Set(ground.map(c => key(c.col, c.row)));
  const mid = ground.reduce((s, c) => ({ col: s.col + c.col / ground.length, row: s.row + c.row / ground.length }), { col: 0, row: 0 });
  const seed = ground.reduce((best, c) =>
    Math.hypot(c.col - mid.col, c.row - mid.row) < Math.hypot(best.col - mid.col, best.row - mid.row) ? c : best);
  const cap = home === 'hub' ? Math.floor(ground.length / 3) : ground.length - 1;
  const size = Math.min(randInt(CAVE_POOL_SIZE.min, CAVE_POOL_SIZE.max), cap);
  const cellKeys = new Set([key(seed.col, seed.row)]);
  const cells = [seed];
  while (cells.length < size) {
    const frontier = [];
    for (const c of cells) for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = key(c.col + dc, c.row + dr);
      if (groundKeys.has(k) && !cellKeys.has(k)) frontier.push({ col: c.col + dc, row: c.row + dr });
    }
    if (frontier.length === 0) break;
    const next = frontier[randInt(0, frontier.length - 1)];
    cellKeys.add(key(next.col, next.row));
    cells.push(next);
  }
  if (cells.length < CAVE_POOL_SIZE.min) return null;
  return { home, pocketIndex, cells, cellKeys };
}

/**
 * The Sealed Alcove: a chamber dug past the far wall of the pocket deepest
 * from the Hub (by walking distance; never the Cave Pool's pocket), behind its
 * Alcove Seal, a run of 1-3 cells straight on from that wall. The chamber
 * breaks only new rock and touches nothing open but its seal, so until the
 * seal breaks there is no way in, not even corner to corner.
 * Opens the chamber and seal in `caveGrid` (the placer stands the seal there)
 * and returns { pocketIndex, seal, mouth, front, cells, cellKeys, sealKeys }, or null:
 * `seal` runs from the pocket outward, `mouth` is the chamber cell past it.
 */
function buildSealedAlcove(pockets, cavePool, hubCenter, caveGrid, carvable) {
  const walk = new Map();
  const queue = [hubCenter];
  walk.set(key(hubCenter.col, hubCenter.row), 0);
  while (queue.length > 0) {
    const { col, row } = queue.shift();
    const d = walk.get(key(col, row));
    for (const [dc, dr] of STEPS_4) {
      const k = key(col + dc, row + dr);
      if (!walk.has(k) && caveGrid[row + dr]?.[col + dc] === 0) {
        walk.set(k, d + 1);
        queue.push({ col: col + dc, row: row + dr });
      }
    }
  }
  const depth = p => walk.get(key(p.center.col, p.center.row)) ?? -1;
  const order = pockets.map((_, i) => i)
    .filter(i => i !== cavePool.pocketIndex && depth(pockets[i]) >= 0)
    .sort((a, b) => depth(pockets[b]) - depth(pockets[a]));
  const isRock = (col, row) => caveGrid[row]?.[col] === 1;

  for (const pocketIndex of order) {
    const pocket = pockets[pocketIndex];
    const [pc, pr] = pocket.direction;
    // Straight on, or turned to either hand; never back toward the Gallery.
    for (const [dc, dr] of [[pc, pr], [pr, pc], [-pr, -pc]].sort(() => Math.random() - 0.5)) {
      const floor = pocket.cells.filter(c => caveGrid[c.row][c.col] === 0);
      if (floor.length === 0) continue;
      const far = floor.reduce((best, c) =>
        (c.col * dc + c.row * dr > best.col * dc + best.row * dr ? c : best), floor[0]);
      for (let attempt = 0; attempt < ALCOVE_ATTEMPTS; attempt++) {
        const seal = [];
        const sealLength = randInt(ALCOVE_SEAL_LENGTH.min, ALCOVE_SEAL_LENGTH.max);
        for (let i = 1; i <= sealLength; i++) seal.push({ col: far.col + dc * i, row: far.row + dr * i });
        if (!seal.every(c => carvable(c.col, c.row) && isRock(c.col, c.row))) continue;
        const sealKeys = new Set(seal.map(c => key(c.col, c.row)));
        const end = seal[seal.length - 1];
        const mouth = { col: end.col + dc, row: end.row + dr };
        const radius = rand(ALCOVE_RADIUS.min, ALCOVE_RADIUS.max);
        const center = { col: end.col + dc * 2, row: end.row + dr * 2 };
        const cells = [];
        const span = Math.ceil(radius);
        for (let y = -span; y <= span; y++) for (let x = -span; x <= span; x++) {
          if (Math.hypot(x, y) > radius) continue;
          const col = center.col + x, row = center.row + y;
          if (sealKeys.has(key(col, row)) || !carvable(col, row) || !isRock(col, row)) continue;
          cells.push({ col, row });
        }
        const cellKeys = new Set(cells.map(c => key(c.col, c.row)));
        if (cells.length < ALCOVE_MIN_CELLS || !cellKeys.has(key(mouth.col, mouth.row))) continue;
        // Sealed: no chamber cell borders open ground, corners included.
        const sealed = cells.every(c => STEPS_8.every(([x, y]) => {
          const k = key(c.col + x, c.row + y);
          return cellKeys.has(k) || sealKeys.has(k) || isRock(c.col + x, c.row + y);
        }));
        if (!sealed) continue;
        for (const c of [...seal, ...cells]) caveGrid[c.row][c.col] = 0;
        // `front`: the pocket floor before the seal, kept clear so every zone's
        // verb can reach the seal (a rock, a swing, a splash of water).
        return { pocketIndex, seal, mouth, front: far, cells, cellKeys, sealKeys };
      }
    }
  }
  return null;
}

/**
 * Bombable rocks: one side pocket closed off at its stub, so the Alcove's
 * Bombs have a place to be used. Never the Cave Pool's or the Alcove's
 * pocket, nor a pocket either one branches from, so what lies behind is
 * always optional. The plug is one stub cell (with any open cell beside it
 * across the stub) that cuts the pocket off, corners included.
 * Returns { pocketIndex, cells, closedKeys }, or null.
 */
function buildBombableRocks(pockets, cavePool, alcove, caveGrid, start, core) {
  const ancestors = i => {
    const chain = new Set();
    for (let j = i; j !== null && j >= 0; j = pockets[j].parent) chain.add(j);
    return chain;
  };
  const kept = new Set([...ancestors(alcove.pocketIndex),
    ...(cavePool.pocketIndex >= 0 ? ancestors(cavePool.pocketIndex) : [])]);
  const candidates = pockets.map((_, i) => i).filter(i => !kept.has(i)).sort(() => Math.random() - 0.5);
  const before = reachableFrom(caveGrid, start, true);

  for (const pocketIndex of candidates) {
    const pocket = pockets[pocketIndex];
    const [dc, dr] = pocket.direction;
    for (const s of pocket.stub) {
      if (caveGrid[s.row][s.col] !== 0 || core.has(key(s.col, s.row))) continue;
      const cells = [s];
      for (const sign of [1, -1]) {
        const c = { col: s.col + dr * sign, row: s.row + dc * sign };
        if (caveGrid[c.row]?.[c.col] === 0 && !core.has(key(c.col, c.row))) cells.push(c);
      }
      const grid = caveGrid.map(row => [...row]);
      for (const c of cells) grid[c.row][c.col] = 1;
      const after = reachableFrom(grid, start, true);
      // Closed means the chamber's whole floor is out of reach.
      const floor = pocket.cells.filter(c => caveGrid[c.row][c.col] === 0);
      if (floor.length === 0 || floor.some(c => after.has(key(c.col, c.row)))) continue;
      const closedKeys = new Set([...before].filter(k => !after.has(k) && !cells.some(c => key(c.col, c.row) === k)));
      return { pocketIndex, cells, closedKeys };
    }
  }
  return null;
}

/**
 * The Troglodyte's nook: a side pocket that holds nothing else (not the Cave
 * Pool's, not the Sealed Alcove's, not the pocket the Bombable rocks close).
 * He sits on its floor cell farthest from the Hub. With no pocket free, he
 * sits at the Hub's edge instead. Returns { pocketIndex, home, cellKeys }:
 * `cellKeys` is the ground kept clear for him (his pocket's floor, or his
 * Hub cell and its neighbours).
 */
function buildTroglodyteNook(pockets, cavePool, alcove, bombableRocks, hub, caveGrid, core) {
  const taken = new Set([cavePool.pocketIndex, alcove.pocketIndex, bombableRocks.pocketIndex]);
  const isFloor = c => caveGrid[c.row][c.col] === 0 && !core.has(key(c.col, c.row)) &&
    !cavePool.cellKeys.has(key(c.col, c.row)) && !bombableRocks.closedKeys.has(key(c.col, c.row));
  const farthest = cells => cells.reduce((best, c) =>
    Math.hypot(c.col - hub.center.col, c.row - hub.center.row) >
    Math.hypot(best.col - hub.center.col, best.row - hub.center.row) ? c : best);
  const free = pockets.map((p, i) => ({ i, floor: p.cells.filter(isFloor) }))
    .filter(({ i, floor }) => !taken.has(i) && floor.length > 0)
    .sort(() => Math.random() - 0.5);
  if (free.length > 0) {
    const { i, floor } = free[0];
    return { pocketIndex: i, home: farthest(floor), cellKeys: new Set(floor.map(c => key(c.col, c.row))) };
  }
  const hubFloor = hub.cells.filter(isFloor);
  if (hubFloor.length === 0) return null;
  const home = farthest(hubFloor);
  const cellKeys = new Set();
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    const c = { col: home.col + dc, row: home.row + dr };
    if (caveGrid[c.row]?.[c.col] === 0) cellKeys.add(key(c.col, c.row));
  }
  return { pocketIndex: -1, home, cellKeys };
}

function buildLayout() {
  const clearings = SIDES.map(buildClearing);
  const clearingKeys = new Set();
  for (const c of clearings) for (const cell of c.cells) clearingKeys.add(key(cell.col, cell.row));
  const landingKeys = new Set();
  for (const c of clearings) for (const cell of c.landing) landingKeys.add(key(cell.col, cell.row));
  // The cells that keep each Ramp takeable from its clearing: the Ramp, its
  // cap rocks and its approach row. Nothing built on the surface stands here.
  const rampClearanceKeys = new Set();
  for (const c of clearings) {
    for (const cell of [...c.ramp, ...c.caps, ...c.approach]) rampClearanceKeys.add(key(cell.col, cell.row));
  }

  // The rock rind: every cell beside a clearing stays rock on plane 1, except
  // a Ramp's own landing, so the cave reaches the surface only by a Ramp.
  const rind = new Set();
  for (const k of clearingKeys) {
    const [col, row] = k.split(',').map(Number);
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nk = key(col + dc, row + dr);
      if (!clearingKeys.has(nk) && !landingKeys.has(nk)) rind.add(nk);
    }
  }
  const carvable = (col, row) =>
    inBounds(col, row) && !clearingKeys.has(key(col, row)) && !rind.has(key(col, row));

  // caveGrid[row][col]: 1 = rock, 0 = open. Clearings are open on both
  // planes, as they always were; the rind is what seals them from the cave.
  const caveGrid = Array.from({ length: ROWS }, () => Array(COLS).fill(1));
  const open = (col, row) => { caveGrid[row][col] = 0; };
  for (const k of clearingKeys) { const [c, r] = k.split(',').map(Number); open(c, r); }
  for (const k of landingKeys) { const [c, r] = k.split(',').map(Number); open(c, r); }

  // ── Hub ────────────────────────────────────────────────────────────────────
  const hubCenter = { col: MID + randInt(-HUB_JITTER, HUB_JITTER), row: MID + randInt(-HUB_JITTER, HUB_JITTER) };
  const hubRadius = rand(HUB_RADIUS.min, HUB_RADIUS.max);
  const hub = [];
  const r = Math.ceil(hubRadius) + 1;
  for (let dr = -r; dr <= r; dr++) {
    for (let dc = -r; dc <= r; dc++) {
      // A jittered radius per cell gives the chamber a rough wall.
      if (Math.hypot(dc, dr) > hubRadius + rand(-0.6, 0.6)) continue;
      const col = hubCenter.col + dc, row = hubCenter.row + dr;
      if (!carvable(col, row)) continue;
      open(col, row);
      hub.push({ col, row });
    }
  }
  if (!carvable(hubCenter.col, hubCenter.row)) return null;

  // ── Galleries ──────────────────────────────────────────────────────────────
  // Value noise: a random value at every NOISE_CELL lattice point, blended
  // between them, so whole stretches of rock are dear or cheap and a Gallery
  // takes long bends rather than a staircase.
  const lattice = Array.from({ length: Math.ceil(ROWS / NOISE_CELL) + 2 },
    () => Array.from({ length: Math.ceil(COLS / NOISE_CELL) + 2 }, () => Math.random()));
  const smooth = t => t * t * (3 - 2 * t);
  const noise = Array.from({ length: ROWS }, (_, row) => Array.from({ length: COLS }, (_, col) => {
    const gx = col / NOISE_CELL, gy = row / NOISE_CELL;
    const x0 = Math.floor(gx), y0 = Math.floor(gy);
    const tx = smooth(gx - x0), ty = smooth(gy - y0);
    const top = lattice[y0][x0] * (1 - tx) + lattice[y0][x0 + 1] * tx;
    const bottom = lattice[y0 + 1][x0] * (1 - tx) + lattice[y0 + 1][x0 + 1] * tx;
    return top * (1 - ty) + bottom * ty;
  }));
  const galleries = [];
  // The Gallery's core cells are never closed by any later pass.
  const core = new Set();
  for (const clearing of clearings) {
    const start = clearing.landing[Math.floor(clearing.landing.length / 2)];
    const path = windingPath(start, hubCenter, (col, row) =>
      carvable(col, row) || landingKeys.has(key(col, row)), noise);
    if (!path) return null;
    const cells = [];
    // The side a Gallery widens to drifts slowly, so its wall reads as one
    // ragged edge rather than a zigzag.
    let widenSide = Math.random() < 0.5 ? 1 : -1;
    path.forEach((cell, i) => {
      open(cell.col, cell.row);
      core.add(key(cell.col, cell.row));
      cells.push(cell);
      if (Math.random() < 0.15) widenSide = -widenSide;
      // Across the path: perpendicular to the step that reached this cell.
      const prev = path[i - 1] ?? path[i + 1] ?? cell;
      const stepCol = cell.col - prev.col, stepRow = cell.row - prev.row;
      const across = stepCol !== 0 ? [0, 1] : [1, 0];
      const reach = Math.random() < GALLERY_BULGE_CHANCE ? [widenSide, -widenSide]
        : Math.random() < GALLERY_WIDEN_CHANCE ? [widenSide] : [];
      for (const sideSign of reach) {
        const col = cell.col + across[0] * sideSign, row = cell.row + across[1] * sideSign;
        if (carvable(col, row)) { open(col, row); cells.push({ col, row }); }
      }
    });
    galleries.push({ side: clearing.side, cells, core: path });
  }

  // ── side pockets ───────────────────────────────────────────────────────────
  // Dead ends budding off a Gallery: a stub sideways, then a chamber. A
  // pocket may not touch the Hub or another Gallery's opening directly, so it
  // reads as a place off the way, not part of it. Some pockets branch: a
  // second chamber buds off the first one's far wall, one more dead end
  // deeper in.
  const pockets = [];
  const pocketTarget = randInt(POCKET_COUNT.min, POCKET_COUNT.max);
  const hubKeys = new Set(hub.map(c => key(c.col, c.row)));
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  // Try to carve a stub from `from` in direction (dc, dr) and a chamber past
  // it. Returns the pocket, or null when it would run into open ground.
  const budPocket = (from, dc, dr, gallerySide, parent) => {
    const stubLength = randInt(POCKET_STUB.min, POCKET_STUB.max);
    const stub = [];
    for (let i = 1; i <= stubLength; i++) {
      const col = from.col + dc * i, row = from.row + dr * i;
      if (!carvable(col, row) || hubKeys.has(key(col, row))) return null;
      stub.push({ col, row });
    }
    // The stub must break new rock past its first cell, or it is no dead end.
    if (stub.slice(1).some(c => caveGrid[c.row][c.col] === 0)) return null;
    const end = stub[stub.length - 1];
    const center = { col: end.col + dc, row: end.row + dr };
    const radius = rand(POCKET_RADIUS.min, POCKET_RADIUS.max);
    const chamber = [];
    const pr = Math.ceil(radius);
    for (let y = -pr; y <= pr; y++) for (let x = -pr; x <= pr; x++) {
      if (Math.hypot(x, y) > radius) continue;
      const col = center.col + x, row = center.row + y;
      if (!carvable(col, row) || hubKeys.has(key(col, row))) continue;
      // A chamber breaks only new rock: it never merges into a passage.
      if (caveGrid[row][col] === 0) return null;
      chamber.push({ col, row });
    }
    if (chamber.length < 4) return null;
    for (const c of [...stub, ...chamber]) open(c.col, c.row);
    return { center, cells: chamber, stub, gallerySide, parent, direction: [dc, dr] };
  };
  for (let attempt = 0; attempt < POCKET_ATTEMPTS && pockets.length < pocketTarget; attempt++) {
    const gallery = galleries[randInt(0, galleries.length - 1)];
    // Skip the first few cells (the landing's mouth) and the Hub end.
    if (gallery.core.length < 8) continue;
    const from = gallery.core[randInt(3, gallery.core.length - 4)];
    const [dc, dr] = DIRS[randInt(0, 3)];
    // Start the stub from the Gallery's edge, past any widened cell.
    let edge = from;
    while (caveGrid[edge.row + dr]?.[edge.col + dc] === 0) edge = { col: edge.col + dc, row: edge.row + dr };
    const pocket = budPocket(edge, dc, dr, gallery.side, null);
    if (!pocket) continue;
    pockets.push(pocket);
    if (Math.random() >= POCKET_BRANCH_CHANCE) continue;
    // Branch off the chamber's far side: straight on, or turned to either hand.
    const [pc, pr] = pocket.direction;
    for (const [bc, br] of [[pc, pr], [pr, pc], [-pr, -pc]].sort(() => Math.random() - 0.5)) {
      // The chamber's furthest cell that way is where the branch's stub starts.
      const far = pocket.cells.reduce((best, c) =>
        (c.col * bc + c.row * br > best.col * bc + best.row * br ? c : best), pocket.cells[0]);
      const branch = budPocket(far, bc, br, gallery.side, pockets.length - 1);
      if (branch) { pockets.push(branch); break; }
    }
  }

  // ── Smoothing ──────────────────────────────────────────────────────────────
  // One pass that rounds the walls: rock with five or more open neighbours
  // opens (a carvable cell only), and an open nub with a single open
  // neighbour fills, unless it is Gallery core, a landing, a clearing or a
  // pocket cell.
  const pocketKeys = new Set();
  for (const p of pockets) for (const c of [...p.cells, ...p.stub]) pocketKeys.add(key(c.col, c.row));
  const next = caveGrid.map(row => [...row]);
  for (let row = 1; row < ROWS - 1; row++) {
    for (let col = 1; col < COLS - 1; col++) {
      let openCount = 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if ((dr || dc) && caveGrid[row + dr][col + dc] === 0) openCount++;
      }
      const k = key(col, row);
      if (caveGrid[row][col] === 1 && openCount >= 5 && carvable(col, row)) next[row][col] = 0;
      else if (caveGrid[row][col] === 0 && openCount <= 1 && !core.has(k) &&
               !landingKeys.has(k) && !clearingKeys.has(k) && !pocketKeys.has(k)) next[row][col] = 1;
    }
  }
  for (let row = 0; row < ROWS; row++) caveGrid[row] = next[row];

  const hubCells = hub.filter(c => caveGrid[c.row][c.col] === 0);
  const cavePool = buildCavePool(pockets, hubCells, core, caveGrid);
  if (!cavePool) return null;
  const alcove = buildSealedAlcove(pockets, cavePool, hubCenter, caveGrid, carvable);
  if (!alcove) return null;
  // Walked from the Hub with the clearings left out, as the validator does.
  const caveOnly = caveGrid.map((row, r) => row.map((v, c) => (v === 0 && !clearingKeys.has(key(c, r))) ? 0 : 1));
  const bombableRocks = buildBombableRocks(pockets, cavePool, alcove, caveOnly, hubCenter, core);
  if (!bombableRocks) return null;
  const nook = buildTroglodyteNook(pockets, cavePool, alcove, bombableRocks, { center: hubCenter, cells: hubCells }, caveGrid, core);
  if (!nook) return null;

  return {
    clearings, clearingKeys, landingKeys, rampClearanceKeys, caveGrid,
    hub: { center: hubCenter, cells: hubCells },
    galleries, pockets, cavePool, alcove, bombableRocks, nook,
  };
}

/**
 * Check a layout's promises (also run over many rooms by the layout check):
 * every landing reaches every other on plane 1, the Hub is reached, and no
 * landing is rock. Returns a list of failures; empty means sound.
 */
export function validateUndergroundLayout(layout) {
  const failures = [];
  const landings = layout.clearings.flatMap(c => c.landing);
  for (const l of landings) if (layout.caveGrid[l.row][l.col] !== 0) failures.push(`landing ${l.col},${l.row} is rock`);
  // Plane-1 walk: clearings are left out, so a path through one doesn't count.
  const caveOnly = layout.caveGrid.map((row, r) => row.map((v, c) =>
    (v === 0 && !layout.clearingKeys.has(key(c, r))) ? 0 : 1));
  const seen = reachableFrom(caveOnly, landings[0]);
  for (const l of landings) if (!seen.has(key(l.col, l.row))) failures.push(`landing ${l.col},${l.row} cut off`);
  const hc = layout.hub.center;
  if (!seen.has(key(hc.col, hc.row))) failures.push('hub cut off');
  for (const p of layout.pockets) {
    if (!seen.has(key(p.center.col, p.center.row))) failures.push(`pocket ${p.center.col},${p.center.row} cut off`);
  }
  if (!layout.cavePool) failures.push('no cave pool');
  else for (const c of layout.cavePool.cells) {
    if (!seen.has(key(c.col, c.row))) failures.push(`cave pool ${c.col},${c.row} cut off`);
  }

  // The Sealed Alcove: open once its seal breaks, shut (corners included)
  // while it stands, and its seal reached without breaking anything.
  const { alcove, bombableRocks } = layout;
  if (!alcove) failures.push('no sealed alcove');
  else {
    for (const c of [...alcove.seal, ...alcove.cells]) {
      if (!seen.has(key(c.col, c.row))) failures.push(`alcove ${c.col},${c.row} unreachable`);
    }
    const shut = caveOnly.map(row => [...row]);
    for (const c of alcove.seal) shut[c.row][c.col] = 1;
    const seenShut = reachableFrom(shut, landings[0], true);
    if (alcove.cells.some(c => seenShut.has(key(c.col, c.row)))) failures.push('alcove not sealed');
    // Bombs come from inside, so a Bombable rock can't stand between a
    // Ramp and the seal, nor between Ramps, the Hub or the pool.
    if (bombableRocks) {
      for (const c of bombableRocks.cells) shut[c.row][c.col] = 1;
      const seenPlugged = reachableFrom(shut, landings[0]);
      const must = [...landings, hc, ...(layout.cavePool?.cells ?? [])];
      for (const c of must) if (!seenPlugged.has(key(c.col, c.row))) failures.push(`bombable rocks cut off ${c.col},${c.row}`);
      const [s0] = alcove.seal;
      if (!STEPS_4.some(([x, y]) => seenPlugged.has(key(s0.col + x, s0.row + y)))) failures.push('bombable rocks cut off the alcove seal');
      const seenClosed = reachableFrom(shut, landings[0], true);
      if (bombableRocks.closedKeys.size === 0 || [...bombableRocks.closedKeys].some(k => seenClosed.has(k))) {
        failures.push('bombable rocks close nothing');
      }
    }
  }
  if (!bombableRocks) failures.push('no bombable rocks');
  if (!layout.nook) failures.push('no nook');
  else {
    const h = layout.nook.home;
    if (!seen.has(key(h.col, h.row))) failures.push(`nook ${h.col},${h.row} cut off`);
  }
  return failures;
}

/**
 * Generate a U room's layout, rerolling until it validates. In practice the
 * first attempt or two pass.
 */
export function generateUndergroundLayout() {
  for (let i = 0; i < LAYOUT_ATTEMPTS; i++) {
    const layout = buildLayout();
    if (layout && validateUndergroundLayout(layout).length === 0) return layout;
  }
  // GALLERY_WANDER is a constant, so the reroll budget ran out on bad luck
  // alone. Keep rolling: buildLayout only fails when a corner bite or Hub
  // jitter boxed a Gallery in, which the next roll redraws.
  let layout = null;
  while (!layout || validateUndergroundLayout(layout).length > 0) layout = buildLayout();
  return layout;
}

/** Is this cell part of an Exit Clearing of the room's Underground? */
export function isUndergroundClearing(underground, col, row) {
  return !!underground?.clearingKeys?.has(key(col, row));
}

/** Is this cell a Ramp's landing (the cave-side cell just inside it)? */
export function isUndergroundLanding(underground, col, row) {
  return !!underground?.landingKeys?.has(key(col, row));
}

/** Is this cell under the Cave Pool's water? */
export function isCavePool(underground, col, row) {
  return !!underground?.cavePool?.cellKeys?.has(key(col, row));
}

/** Is this cell inside the Sealed Alcove or under its seal? */
export function isSealedAlcove(underground, col, row) {
  const k = key(col, row);
  return !!(underground?.alcove?.cellKeys?.has(k) || underground?.alcove?.sealKeys?.has(k));
}

/** Is this the floor before the Alcove Seal, kept clear so the seal can be reached? */
export function isAlcoveFront(underground, col, row) {
  const front = underground?.alcove?.front;
  return !!front && front.col === col && front.row === row;
}

/** Is this cell ground kept clear for the Troglodyte? */
export function isTroglodyteNook(underground, col, row) {
  return !!underground?.nook?.cellKeys?.has(key(col, row));
}

/** Is this cell a Bombable rock, or ground it closes off? */
export function isBombableClosed(underground, col, row) {
  const k = key(col, row);
  const rocks = underground?.bombableRocks;
  return !!(rocks?.closedKeys?.has(k) || rocks?.cells?.some(c => key(c.col, c.row) === k));
}

/** Is this cell a Ramp, one of its cap rocks, or the row it is taken from? */
export function isRampClearance(underground, col, row) {
  return !!underground?.rampClearanceKeys?.has(key(col, row));
}
