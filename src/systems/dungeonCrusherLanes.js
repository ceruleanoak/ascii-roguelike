import { GRID } from '../game/GameConfig.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';

/**
 * Crusher Lanes (GLOSSARY): a shortcut on a Green or Gray Dungeon floor. A straight
 * tunnel one cell wide is cut through a wall the floor would otherwise make
 * you walk around, and every cell of it is a Crusher, a pair of jaws set in
 * the tunnel's walls. A lane's Crushers close one after another, near mouth
 * to far mouth, each STAGGER_FRAMES after the one before, so a close ripples
 * down the tunnel. Anyone can cross on time: walk in behind the ripple, or
 * step in from the far mouth the moment it has passed. Whatever stands in a
 * Crusher as it closes, the player or an enemy, is hurt and left dizzy.
 *
 * The beat is played in frames, not eased: OPEN (the jaws back in the walls)
 * for most of it, one READY step (the jaws out, the tell), then the two CRUSH
 * frames, which are the whole damage window, and straight back to OPEN.
 *
 * Generation (placeCrusherLane) looks for a straight run of wall, between two
 * reachable floor cells, whose sides are wall all along it (so it reads as a
 * tunnel and opens nothing sideways), and that saves real walking: the way
 * round must be at least SHORTCUT_GAIN cells longer than the lane. A lane is
 * only ever a shortcut, so a floor never needs it.
 *
 * A doorway Crusher (placeCrusherDoorways) is a lone Crusher in a doorway the
 * floor already has, a gap one cell wide in a wall. It is an obstacle, not a
 * shortcut: its beat holds open long enough for anyone to walk through on
 * time, and each doorway keeps its own beat.
 */

// One animation frame of the beat (s). Every phase is a whole number of them.
const FRAME = 0.1;
const READY_FRAMES = 2;
const CRUSH_FRAMES = 2;
// Each Crusher in a lane closes this many frames after the one before it:
// about one cell at the armed walk, so the ripple moves at walking pace.
const STAGGER_FRAMES = 2;
// The open part of the beat is sized for a walker against the ripple, the
// harder way: in at the far mouth just after its close, then each cell nearer
// the start closes a STAGGER sooner. That is the run through the lane (its
// Crushers plus the cell stepped out onto) at WALK_SPEED px/s, plus the
// stagger it walks into, plus LANE_GRACE; READY counts as open. Walking with
// the ripple needs less. The armed walk is ~89 px/s (bug #493 measurement);
// WALK_SPEED leaves room for a floor that slows it.
const WALK_SPEED = 80;
const LANE_GRACE = 0.4;
// The way round must be at least this many cells longer than the lane.
const SHORTCUT_GAIN = 8;
// A doorway Crusher's open part (frames). Walking through from a cell back,
// the body is in the jaws for ~0.6s armed, and nearer 1s when the floor slows
// the walk; 1.0s open plus the 0.2s tell lets that walker through on time.
const DOORWAY_OPEN_FRAMES = 10;
// Lanes and doorways keep this far (cells, Chebyshev) from the stairs and the exit.
const STAIRS_CLEARANCE = 3;

const DAMAGE = 1;
// Enemies fare worse than the hero, so knocking one into closing jaws pays the
// same as slamming it into a Spiked Wall (PhysicsSystem's SPIKED_SLAM_DAMAGE).
const ENEMY_DAMAGE = 3;
const DIZZY_SECONDS = 1.5;
// The jaws' hit box is the cell less this inset (px) on each side, so a body
// brushing the tunnel mouth isn't caught.
const HIT_INSET = 3;

const COLOR = '#6f8f6f';
const CAUSE = { name: 'Crusher', char: '▦', color: COLOR };

const DIRS = [{ dr: 0, dc: 1 }, { dr: 1, dc: 0 }];

/**
 * Cut one Crusher Lane into the floor, if a wall run fits. `spec` is the
 * recipe's crusherLane; `reachable` is the scaffold's reachable-cell Set (the
 * lane's cells stay out of it, so nothing is placed in the tunnel). `avoid`
 * lists cells (stairs, exit) the lane keeps clear of, and `keepOut` is a
 * rect of cells it must not touch (a Hero Cache's patch). Returns the lane
 * entry, or null.
 */
// The cells no Crusher (or Spiked Wall, dungeonSpikedWalls.js) may take: a reserved footprint (the floor's descents,
// `reservedCells`, a list of { row, col }) or the cell beside one, where the
// player lands; near the stairs or the exit; inside `keepOut`; or under an
// object already placed.
export function blockedCells({ backgroundObjects, reservedCells = [], avoid = [], keepOut = null }) {
  return (r, c) => reservedCells.some(f => Math.max(Math.abs(f.row - r), Math.abs(f.col - c)) <= 1)
    || avoid.some(a => Math.max(Math.abs(a.row - r), Math.abs(a.col - c)) <= STAIRS_CLEARANCE)
    || (keepOut && r >= keepOut.minRow && r <= keepOut.maxRow && c >= keepOut.minCol && c <= keepOut.maxCol)
    || backgroundObjects.some(o => !o.destroyed && Math.round(o.position.y / GRID.CELL_SIZE) === r && Math.round(o.position.x / GRID.CELL_SIZE) === c);
}

export function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export function placeCrusherLane(spec, opts) {
  const { collisionMap, backgroundObjects, reachable, rows, cols, phase = Math.random() } = opts;
  const [minLen, maxLen] = spec.crushers;
  const candidates = [];
  const blocked = blockedCells(opts);
  const wall = (r, c) => r > 0 && c > 0 && r < rows - 1 && c < cols - 1 && collisionMap[r][c];

  for (const key of reachable) {
    const [r0, c0] = key.split(',').map(Number);
    for (const { dr, dc } of DIRS) {
      // r0,c0 is the near mouth; walk the wall run that follows it.
      let len = 0;
      while (len < maxLen && wall(r0 + dr * (len + 1), c0 + dc * (len + 1))
        && wall(r0 + dr * (len + 1) + dc, c0 + dc * (len + 1) + dr)
        && wall(r0 + dr * (len + 1) - dc, c0 + dc * (len + 1) - dr)) len++;
      if (len < minLen) continue;
      const far = { row: r0 + dr * (len + 1), col: c0 + dc * (len + 1) };
      if (!reachable.has(`${far.row},${far.col}`)) continue;
      const cells = [];
      for (let i = 1; i <= len; i++) cells.push({ row: r0 + dr * i, col: c0 + dc * i });
      if (cells.some(({ row, col }) => blocked(row, col))) continue;
      if (blocked(r0, c0) || blocked(far.row, far.col)) continue;
      candidates.push({ near: { row: r0, col: c0 }, far, cells, axis: dr ? 'v' : 'h' });
    }
  }

  // Shuffle, then take the first that saves enough walking.
  for (const lane of shuffle(candidates)) {
    const around = pathLength(collisionMap, backgroundObjects, lane.near, lane.far, rows, cols);
    if (around == null || around < lane.cells.length + 1 + SHORTCUT_GAIN) continue;
    return cutLane(lane, { collisionMap, backgroundObjects, phase });
  }
  return null;
}

/**
 * Set lone Crushers in the floor's one-cell gaps: a reachable cell with
 * two cells of wall on both sides and reachable floor ahead and behind. `spec` is the
 * recipe's crusherDoorway ({ chance, count: [min, max] }); the other options
 * are placeCrusherLane's. A doorway leaves `reachable`, so nothing is placed
 * in the jaws. Returns the doorways' lane entries (possibly none).
 */
export function placeCrusherDoorways(spec, opts) {
  const { collisionMap, backgroundObjects, reachable } = opts;
  const blocked = blockedCells(opts);
  const open = (r, c) => reachable.has(`${r},${c}`);
  const shut = (r, c) => collisionMap[r]?.[c] === true;
  const candidates = [];
  for (const key of reachable) {
    const [r, c] = key.split(',').map(Number);
    if (blocked(r, c)) continue;
    // Passage running down (walls left and right) or across (walls above and
    // below). The wall runs on two cells either side, so the gap is a doorway
    // in a wall, not a slot beside a lone pillar.
    if (shut(r, c - 1) && shut(r, c - 2) && shut(r, c + 1) && shut(r, c + 2) && open(r - 1, c) && open(r + 1, c)) {
      candidates.push({ row: r, col: c, axis: 'v' });
    } else if (shut(r - 1, c) && shut(r - 2, c) && shut(r + 1, c) && shut(r + 2, c) && open(r, c - 1) && open(r, c + 1)) {
      candidates.push({ row: r, col: c, axis: 'h' });
    }
  }
  const [min, max] = spec.count;
  const want = min + Math.floor(Math.random() * (max - min + 1));
  const doorways = [];
  for (const cell of shuffle(candidates)) {
    if (doorways.length >= want) break;
    // Two doorways never stand side by side.
    if (doorways.some(d => Math.abs(d.cells[0].row - cell.row) + Math.abs(d.cells[0].col - cell.col) < 3)) continue;
    reachable.delete(`${cell.row},${cell.col}`);
    const near = cell.axis === 'v' ? { row: cell.row - 1, col: cell.col } : { row: cell.row, col: cell.col - 1 };
    const far = cell.axis === 'v' ? { row: cell.row + 1, col: cell.col } : { row: cell.row, col: cell.col + 1 };
    doorways.push(cutLane({ near, far, cells: [{ row: cell.row, col: cell.col }], axis: cell.axis },
      { collisionMap, backgroundObjects, phase: Math.random(), openFrames: DOORWAY_OPEN_FRAMES }));
  }
  return doorways;
}

// `openFrames`, when given, fixes the open part of the beat (a doorway's);
// otherwise it is sized to the lane's length.
function cutLane(lane, { collisionMap, backgroundObjects, phase, openFrames: fixedOpen = null }) {
  const cs = GRID.CELL_SIZE;
  const window = ((lane.cells.length + 1) * cs) / WALK_SPEED
    + (lane.cells.length - 1) * STAGGER_FRAMES * FRAME + LANE_GRACE;
  const openFrames = fixedOpen ?? Math.max(1, Math.round(window / FRAME) - READY_FRAMES);
  const beatFrames = openFrames + READY_FRAMES + CRUSH_FRAMES;
  const crushers = lane.cells.map(({ row, col }) => {
    collisionMap[row][col] = false;
    const obj = new BackgroundObject('▦', col * cs, row * cs, { typeId: 'crusher' });
    obj.crusherAxis = lane.axis;
    obj.crusherFrame = 'open';
    backgroundObjects.push(obj);
    return obj;
  });
  return {
    ...lane,
    crushers,
    openFrames,
    beatFrames,
    // Lanes on one floor don't share a beat.
    clock: phase * beatFrames * FRAME,
    // Per Crusher, by index: how many closes it has made, and the bodies hit
    // by its close in progress (null while it is open).
    slams: crushers.map(() => 0),
    struck: crushers.map(() => null),
  };
}

// 4-connected path length from a to b over open floor, or null.
function pathLength(collisionMap, backgroundObjects, a, b, rows, cols) {
  const solid = new Set();
  for (const o of backgroundObjects) {
    if (o.destroyed || !o.data?.solid) continue;
    solid.add(`${Math.round(o.position.y / GRID.CELL_SIZE)},${Math.round(o.position.x / GRID.CELL_SIZE)}`);
  }
  const seen = new Set([`${a.row},${a.col}`]);
  let frontier = [a];
  for (let steps = 0; frontier.length; steps++) {
    const next = [];
    for (const { row, col } of frontier) {
      if (row === b.row && col === b.col) return steps;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const r = row + dr, c = col + dc, k = `${r},${c}`;
        if (r < 0 || c < 0 || r >= rows || c >= cols || seen.has(k)) continue;
        if (collisionMap[r][c] || solid.has(k)) continue;
        seen.add(k);
        next.push({ row: r, col: c });
      }
    }
    frontier = next;
  }
  return null;
}

/** Which frame of the beat a lane's i-th Crusher is on: 'open' | 'ready' | 'crush1' | 'crush2'. */
function frameOf(lane, i) {
  const n = lane.beatFrames;
  const f = (((Math.floor(lane.clock / FRAME) - i * STAGGER_FRAMES) % n) + n) % n;
  if (f < lane.openFrames) return 'open';
  if (f < lane.openFrames + READY_FRAMES) return 'ready';
  return f === lane.openFrames + READY_FRAMES ? 'crush1' : 'crush2';
}

function inJaws(obj, body) {
  const cs = GRID.CELL_SIZE;
  const x0 = obj.position.x + HIT_INSET, y0 = obj.position.y + HIT_INSET;
  const x1 = obj.position.x + cs - HIT_INSET, y1 = obj.position.y + cs - HIT_INSET;
  const w = body.width ?? cs, h = body.height ?? cs;
  return body.position.x < x1 && body.position.x + w > x0 && body.position.y < y1 && body.position.y + h > y0;
}

/**
 * Advance the floor's Crusher Lanes: step each beat, paint each Crusher's
 * frame, and on a Crusher's first CRUSH frame hurt and daze whatever is in
 * its jaws. A body is struck once per close, even across both CRUSH frames.
 */
export function updateCrusherLanes(game, floor, dt) {
  const lanes = floor.crusherLanes;
  if (!lanes?.length) return;
  for (const lane of lanes) {
    lane.clock += dt;
    lane.crushers.forEach((obj, i) => {
      const frame = frameOf(lane, i);
      obj.crusherFrame = frame;
      if (frame === 'open' || frame === 'ready') { lane.struck[i] = null; return; }
      if (!lane.struck[i]) {
        lane.struck[i] = new Set();
        lane.slams[i]++;
        game.audioSystem?.playSFX?.('crusher_slam');
      }
      const struck = lane.struck[i];
      const player = game.player;
      if (player && !struck.has(player) && inJaws(obj, player)) {
        struck.add(player);
        const result = player.takeDamage(DAMAGE, { type: 'crush', cause: CAUSE, ignoresIframes: true });
        // Only a landed hit dazes: PlayerDamageSystem returns { damaged } for
        // one (true when it kills), and false or a dodge/block/immune note
        // otherwise.
        if (result?.damaged) player.applyStatusEffect('dizzy', DIZZY_SECONDS);
      }
      for (const enemy of floor.enemies ?? []) {
        if (enemy.hp <= 0 || struck.has(enemy) || !inJaws(obj, enemy)) continue;
        struck.add(enemy);
        // Tagged as an impact (its own id, so a wall slam doesn't block it) to
        // land through the iframes of the blow that knocked the enemy in.
        const hit = enemy.takeDamage(ENEMY_DAMAGE, null, { impact: `crusher:${i}:${lane.slams[i]}` });
        if (hit !== false) {
          game.combatSystem?.createDamageNumber(ENEMY_DAMAGE, enemy.position.x, enemy.position.y, '#ff4444');
          if (enemy.shouldApplyStatusEffect('dizzy')) enemy.applyStatusEffect('dizzy', DIZZY_SECONDS);
        }
      }
    });
  }
}
