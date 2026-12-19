import { GRID } from '../game/GameConfig.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import { growGrassPatch, onlyGrassAt } from './grassPatch.js';

// The Lake's shape and shore, seeded per room (template `lakeZone.seeded`).
//
// Anatomy (set-dressing rulebook S1), each part with its job:
//   basin   — the main body of water; its deep middle is where things sink
//   lobes   — 1-3 bays off the basin at uneven angles and sizes; the notches
//             between them are what make the outline a lake, not a disc (S2/S8)
//   inflow  — a shallow stream running in from a wall: what feeds the lake, and
//             the room's line (S11)
//   mud fan — wet mud spilled on the shore either side of the stream's mouth:
//             the inflow's consequence outside the outline (S8)
//   reeds   — patches of tall grass on the lee shore, opposite the inflow;
//             cut and burnt like any grass, a reed-coloured variant (S10)
//   lily pads — on the calm shallows of the lee side, away from the current
//   dock    — two planks from the Shore Fisherman's spot out over the water,
//             so the shore shows who fishes it (E2); see placeFishermanDock
//
// The lake nodes (one per basin/lobe, `{ col, row, radius }`) stay the source
// for deep water (isDeepWaterCell), the Fisherman's spot, the Rod Chest's
// shore and the Sunken Glint, so every reader goes through room.lakeNodes.

const C = GRID.CELL_SIZE;
const REED_COLOR = '#8a9a4c';
const REED_NAME = 'Reeds';
const MUD_FAN_REACH = 2;

const rand = (lo, hi) => lo + Math.random() * (hi - lo);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * A basin plus 1-3 lobes. Lobes stand at least ~80° apart round the basin,
 * at uneven distances and radii, so no two Lakes share an outline and none is
 * mirrored about its centre (S2/S7). Every node keeps a cell of land between
 * its shore and the walls.
 */
export function generateLakeNodes() {
  const basin = { col: Math.round(rand(12, 17)), row: Math.round(rand(12, 17)), radius: rand(5, 6.5) };
  const nodes = [basin];
  const lobeCount = 1 + Math.floor(Math.random() * 3);
  let angle = Math.random() * Math.PI * 2;
  for (let i = 0; i < lobeCount; i++) {
    const radius = rand(2.5, 4.5);
    const dist = basin.radius * rand(0.75, 1.05);
    const margin = Math.ceil(radius) + 2;
    nodes.push({
      col: Math.round(clamp(basin.col + Math.cos(angle) * dist, margin, GRID.COLS - 1 - margin)),
      row: Math.round(clamp(basin.row + Math.sin(angle) * dist, margin, GRID.ROWS - 1 - margin)),
      radius,
    });
    angle += rand(Math.PI * 0.45, Math.PI * 0.8);
  }
  return nodes;
}

// The cell's liquid tile ('~' water, lava or Mire alike), or undefined.
function liquidAt(room, col, row) {
  return room.backgroundObjects.find(o => o.char === '~' && !o.destroyed
    && Math.round(o.position.x / C) === col && Math.round(o.position.y / C) === row);
}

function objectAt(room, col, row) {
  return room.backgroundObjects.find(o => !o.destroyed
    && Math.round(o.position.x / C) === col && Math.round(o.position.y / C) === row);
}

function landCell(room, col, row) {
  return col >= 1 && row >= 1 && col < GRID.COLS - 1 && row < GRID.ROWS - 1
    && !room.collisionMap[row]?.[col];
}

// Middle of each wall, where the exits open: the stream meets a wall outside these.
const inExitGap = (col, row) =>
  ((row <= 1 || row >= GRID.ROWS - 2) && col >= 11 && col <= 19)
  || ((col <= 1 || col >= GRID.COLS - 2) && row >= 11 && row <= 19);

/**
 * Dress a seeded water Lake's shore: the inflow stream and its mud fan, reeds
 * on the lee shore and lily pads on the lee shallows. Runs after the water is
 * stamped. A lava or Mire Lake keeps the outline and none of this.
 */
export function dressLakeShore(room, nodes) {
  const basin = nodes[0];
  // No wall in reach for a stream: the lake is spring-fed, and its lee side
  // (where reeds and pads grow) faces a random way.
  const inflowAngle = stampInflow(room, basin) ?? Math.random() * Math.PI * 2;
  const leeAngle = inflowAngle + Math.PI;
  const onLee = (col, row) => {
    const a = Math.atan2(row - basin.row, col - basin.col);
    const d = Math.atan2(Math.sin(a - leeAngle), Math.cos(a - leeAngle));
    return Math.abs(d) < Math.PI / 3;
  };
  growReeds(room, onLee);
  floatLilyPads(room, onLee);
}

// From a random point on the basin's shore, run a one-cell stream of shallow
// water out to the nearest wall, wandering a little. Returns the angle (from
// the basin centre) of the stream's mouth, or null if no wall could be reached.
function stampInflow(room, basin) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const angle = Math.random() * Math.PI * 2;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    // Step along the ray to the first land cell past the water: the mouth.
    let mouth = null;
    for (let t = basin.radius * 0.6; t < GRID.COLS; t += 0.5) {
      const col = Math.round(basin.col + dx * t), row = Math.round(basin.row + dy * t);
      if (!landCell(room, col, row)) break;
      if (!liquidAt(room, col, row)) { mouth = { col, row }; break; }
    }
    if (!mouth) continue;
    // Head for the wall the ray points at, along its dominant axis.
    const horizontal = Math.abs(dx) >= Math.abs(dy);
    const step = horizontal ? { c: Math.sign(dx), r: 0 } : { c: 0, r: Math.sign(dy) };
    const path = [];
    let { col, row } = mouth;
    while (landCell(room, col, row)) {
      path.push({ col, row });
      col += step.c; row += step.r;
      // Wander: now and then shift one cell across the direction of flow.
      if (landCell(room, col, row) && Math.random() < 0.3) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const nc = col + (horizontal ? 0 : side), nr = row + (horizontal ? side : 0);
        if (landCell(room, nc, nr)) { path.push({ col, row }); col = nc; row = nr; }
      }
    }
    const end = path[path.length - 1];
    if (path.length < 3 || inExitGap(end.col + step.c, end.row + step.r)) continue;
    for (const cell of path) {
      if (liquidAt(room, cell.col, cell.row)) continue;
      clearCell(room, cell.col, cell.row);
      room.backgroundObjects.push(new BackgroundObject('~', cell.col * C, cell.row * C));
    }
    spillMudFan(room, mouth, path);
    return angle;
  }
  return null;
}

// Wet mud on the land either side of the stream's mouth.
function spillMudFan(room, mouth, stream) {
  const streamCells = new Set(stream.map(c => `${c.col},${c.row}`));
  for (let dr = -MUD_FAN_REACH; dr <= MUD_FAN_REACH; dr++) {
    for (let dc = -MUD_FAN_REACH; dc <= MUD_FAN_REACH; dc++) {
      const col = mouth.col + dc, row = mouth.row + dr;
      if (Math.hypot(dc, dr) > MUD_FAN_REACH + 0.2 || Math.random() < 0.35) continue;
      if (!landCell(room, col, row) || streamCells.has(`${col},${row}`) || liquidAt(room, col, row)) continue;
      clearCell(room, col, row);
      room.backgroundObjects.push(BackgroundObject.createVariant('mud_wet', col * C, row * C));
    }
  }
}

function clearCell(room, col, row) {
  room.backgroundObjects = room.backgroundObjects.filter(o =>
    !(Math.round(o.position.x / C) === col && Math.round(o.position.y / C) === row));
}

// Reeds grow in patches along the lee shore, sparser than a Tall Grass swath:
// a few clumps centred at the water's edge, spilling up the bank.
function growReeds(room, onLee) {
  const edge = [];
  for (let row = 1; row < GRID.ROWS - 1; row++) {
    for (let col = 1; col < GRID.COLS - 1; col++) {
      if (onLee(col, row) && landCell(room, col, row) && !objectAt(room, col, row)
        && nearWater(room, col, row, 1)) edge.push({ col, row });
    }
  }
  const accepts = (col, row) => onLee(col, row) && landCell(room, col, row)
    && onlyGrassAt(room, col, row) && nearWater(room, col, row, 3);
  const patches = Math.min(edge.length, 2 + Math.floor(Math.random() * 3));
  for (let i = 0; i < patches; i++) {
    const { col, row } = edge.splice(Math.floor(Math.random() * edge.length), 1)[0];
    const radius = rand(1.5, 2.3);
    growGrassPatch(room, {
      col, row, radius,
      pairs: Math.round(Math.PI * radius * radius * rand(0.4, 0.6)),
      name: REED_NAME, color: REED_COLOR, accepts,
    });
  }
}

function nearWater(room, col, row, reach) {
  for (let dr = -reach; dr <= reach; dr++) {
    for (let dc = -reach; dc <= reach; dc++) {
      if (liquidAt(room, col + dc, row + dr)) return true;
    }
  }
  return false;
}

// 3-6 pads on the lee side's shallows (never deep water, never the stream).
function floatLilyPads(room, onLee) {
  const shallows = room.backgroundObjects.filter(o => o.char === '~' && o.isWater() && !o.deepWater
    && onLee(Math.round(o.position.x / C), Math.round(o.position.y / C)));
  const count = Math.min(shallows.length, 3 + Math.floor(Math.random() * 4));
  for (let i = 0; i < count; i++) {
    const at = Math.floor(Math.random() * shallows.length);
    shallows.splice(at, 1)[0].lilyPad = true;
  }
}

/**
 * Two dock planks from the Fisherman's cell out toward the lake's nearest
 * node, laid over shallow water only. The planks are walkable floor.
 */
export function placeFishermanDock(room, nodes, fisherman) {
  const col = Math.round(fisherman.position.x / C), row = Math.round(fisherman.position.y / C);
  const node = nodes.reduce((best, n) =>
    Math.hypot(n.col - col, n.row - row) < Math.hypot(best.col - col, best.row - row) ? n : best);
  const len = Math.hypot(node.col - col, node.row - row) || 1;
  const dx = (node.col - col) / len, dy = (node.row - row) / len;
  for (let i = 1; i <= 2; i++) {
    const pc = Math.round(col + dx * i), pr = Math.round(row + dy * i);
    const water = liquidAt(room, pc, pr);
    if (!water || !water.isWater() || water.deepWater) return;
    clearCell(room, pc, pr);
    const plank = new BackgroundObject('⊟', pc * C, pr * C, {
      typeId: 'yard_prop',
      variantOverrides: { name: 'dock', color: '#8a6a42', solid: false },
    });
    plank.color = '#8a6a42';
    plank.animationColor = '#8a6a42';
    room.backgroundObjects.push(plank);
  }
}
