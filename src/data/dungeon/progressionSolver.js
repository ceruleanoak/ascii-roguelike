// Progression Solver — the static proof that a dungeon template cannot
// softlock (bug #401, category [softlock]).
//
// A softlock is a state the player can reach from which the way on or the way
// back can no longer be reached, and only death gets them out. The solver
// explores every state the player can reach in a template and checks that the
// goal is still reachable from each one:
//
//   floor mode (Interior templates — numbered floors and the Trap Room):
//     every staircase footprint, every landing cell beside one and the
//     Entrance's arrival cell must connect using only the base kit — no tools,
//     no keys. Anything behind a tool tile is optional by contract.
//   puzzle mode (Puzzle Room templates — a sealed room):
//     from the North landing, the player must be able to make every trigger
//     active and reach the Exit ('X') using only the tools the room itself
//     supplies (pedestal weapon, dais Bomb Bag, Simple Keys), and no
//     reachable state — a Push Rock shoved the wrong way, a one-way hook
//     across a gap taken too early, a Simple Key spent on the wrong Lock
//     Block — may cut that off.
//
// Shutters ('S') open once the floor has no live enemies and no standing
// Spawn Vent. Enemies are only ever spawned where the player can already
// stand, so the solver treats them as killable and models just the Vents:
//   floor mode: the arrival cells and every Vent must sit in the Up-stairs
//     region with the Shutters closed; the other staircases may then rely on
//     the Shutters opening.
//   puzzle mode: breaking a Vent is an action, and "the Shutters open" is an
//     action available once every Vent is broken and every Vent cell lies in
//     the player's region (a Vent's last enemies, left behind across a
//     one-way hook, could never be fought).
//
// Timing is not proven: timed triggers that can't be struck in one swing get
// a warning when the walk between them looks longer than their timer.
//
// Pure, imports only other pure dungeon data modules, so the editor's
// CommonJS main process, the plain-Node data gate and the game all share it.

import { DUNGEON_TILES } from './tiles.js';
import { reservedFootprintCells, landingCellFor, floorAnchorCells } from './footprints.js';

const CELL_PX = 16;                 // GRID.CELL_SIZE
const WALK_PX_PER_SECOND = 180;     // PLAYER_SPEED
const BASE_STRIKE_CELLS = 1.5;      // a held melee weapon reaches the 8 neighbouring cells
const HOOK_MIN_CELLS = 4;           // hook posts only count a crack segment this far out (placeTemplateFixtures)
const NOMINAL_WHIP_CELLS = 5;       // a floor supplies no whip; judge its hook posts by the default reach (toolKitForItem)
const BOMB_BLAST_CELLS = 40 / CELL_PX;
const TORCH_IGNITE_CELLS = BASE_STRIKE_CELLS; // lit by the Torch's own swing (torchIgnition.js)
const LOCK_REACH_CELLS = 1.5;       // LOCK_BLOCK_REACH (DungeonPuzzleSystem)
// Exploring every order of every trigger is exponential; past this many
// states the proof is abandoned with a warning rather than hanging the editor.
const STATE_CAP = 100000;

const DIRECTIONS_8 = [
  [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1],
];
const DIRECTIONS_4 = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const DIRECTION_NAMES = { '-1,0': 'north', '1,0': 'south', '0,-1': 'west', '0,1': 'east' };

/**
 * The tools an item gives the Progression Solver: { tag: reach-in-cells | true }.
 * Callers look the item up themselves (pedestal weaponChar → ITEMS) so this
 * module stays free of the item catalogue.
 */
export function toolKitForItem(item) {
  const kit = {};
  if (!item) return kit;
  if (item.weaponSubtype === 'whip') kit.whip = item.whipReach || 5;
  if (item.boomerang) kit.boomerang = item.boomerangMaxCells ?? 5;
  if (item.weaponSubtype === 'torch') kit.torch = true; // Torch or Lantern
  if (item.effect === 'explode') kit.bomb = true;
  if (item.opensAnyLock) kit.anyLock = true;
  return kit;
}

/**
 * Prove one template file the way every caller must: the game's random pools,
 * the data gate (tools/check-data.js) and the dungeon editor's save all go
 * through here, so none of them can drift on which tools a pedestal supplies
 * or which templates are exempt.
 *
 * A Puzzle Room's pedestal weapon is the room's supplied kit; `solverExempt`
 * templates (hand-checked, e.g. the Hammer Trial's rolling rocks) pass
 * without a proof and report `exempt: true`.
 *
 * @param {object} data       the template JSON
 * @param {'floor'|'puzzle'} mode
 * @param {object} contract   footprintContract.json
 * @param {object} items      the ITEMS catalogue (passed in so this module stays pure)
 * @param {string[]} [diagonals] floor mode: diagonal footprints (NW/NE) the floor uses,
 *                              proven clear and connected alongside the base four
 * @param {object} [opts.gateRock] floor mode: { row, col } of a gate rock covering a footprint
 */
export function proveTemplate(data, mode, contract, items, diagonals = [], { gateRock = null } = {}) {
  if (mode === 'puzzle' && data.solverExempt) {
    return { ok: true, exempt: true, errors: [], warnings: [], regions: { unreached: [] } };
  }
  const suppliedTools = mode === 'puzzle' && data.pedestal
    ? toolKitForItem(items[data.pedestal.weaponChar])
    : {};
  const fixtures = gateRock ? { ...data, gateRock } : data;
  return solveTemplate({ grid: data.grid, fixtures, mode, contract, suppliedTools, diagonals });
}

const cellName = (row, col) => `(${row},${col})`;

/**
 * @param {object} args
 * @param {string[]} args.grid       the template's rows
 * @param {object}   [args.fixtures] { triggers, hookPosts, unbreakableRocks, deflectors, spawners } — both modes;
 *                                    { pedestal, dais } — puzzle mode; { items, gateRock } — floor mode
 * @param {'floor'|'puzzle'} args.mode
 * @param {object}   args.contract   footprintContract.json
 * @param {object}   [args.suppliedTools] toolKitForItem() of the pedestal item — picked up at the pedestal
 * @param {string[]} [args.diagonals] floor mode: diagonal footprints (NW/NE) the floor uses
 * @returns {{ ok: boolean, errors: string[], warnings: string[], regions: { unreached: {row:number,col:number}[], triggersSolvable?: boolean } }}
 *   floor mode: `regions.triggersSolvable` — the floor has triggers and every one is in reach,
 *   so its 'triggers' Reveal can fire
 */
export function solveTemplate({ grid, fixtures = {}, mode, contract, suppliedTools = {}, diagonals = [] }) {
  const errors = [];
  const warnings = [];
  const { rows, cols } = contract;

  for (let r = 0; r < rows; r++) {
    for (const ch of [...(grid[r] ?? '')]) {
      const tile = DUNGEON_TILES[ch];
      if (!tile || !tile.modes.includes(mode)) {
        errors.push(`Row ${r} has "${ch}", which isn't a ${mode} tile.`);
        return { ok: false, errors, warnings, regions: { unreached: [] } };
      }
    }
  }

  const map = buildTileMap(grid, mode, contract, diagonals);
  const result = mode === 'floor'
    ? solveFloor(map, contract, fixtures, errors, warnings, diagonals)
    : solvePuzzle(map, contract, fixtures, suppliedTools, errors, warnings);
  return { ok: errors.length === 0, errors, warnings, regions: result };
}

// ── Tile map ────────────────────────────────────────────────────────────────

// The glyph grid as the game stamps it: the outer ring is always wall, and on
// floor templates the footprint cells — and any diagonal the floor uses — are
// always plain floor (applyTemplateToCollisionMap and getTemplateWaterCells
// skip them).
function buildTileMap(grid, mode, contract, diagonals = []) {
  const { rows, cols } = contract;
  const reserved = new Set(
    mode === 'floor' ? reservedFootprintCells(contract, diagonals).map(({ row, col }) => row * cols + col) : []
  );
  const tiles = new Array(rows * cols);
  for (let r = 0; r < rows; r++) {
    const line = [...(grid[r] ?? '')];
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (r === 0 || c === 0 || r === rows - 1 || c === cols - 1) tiles[i] = '#';
      else if (reserved.has(i)) tiles[i] = '.';
      else tiles[i] = line[c] ?? '#';
    }
  }
  return { rows, cols, tiles };
}

// Label 4-connected walkable regions. `blocked(i)` decides walkability.
function labelRegions(map, blocked) {
  const { rows, cols } = map;
  const labels = new Int32Array(rows * cols).fill(-1);
  for (let start = 0; start < rows * cols; start++) {
    if (labels[start] !== -1 || blocked(start)) continue;
    // The region's label is its lowest cell index — stable across geometries,
    // so a state key can name "the region containing cell i".
    labels[start] = start;
    const queue = [start];
    while (queue.length) {
      const i = queue.pop();
      const r = Math.floor(i / cols), c = i % cols;
      for (const [dr, dc] of DIRECTIONS_4) {
        const nr = r + dr, nc = c + dc;
        if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
        const j = nr * cols + nc;
        if (labels[j] !== -1 || blocked(j)) continue;
        labels[j] = start;
        queue.push(j);
      }
    }
  }
  return labels;
}

// ── Floor mode ──────────────────────────────────────────────────────────────

function solveFloor(map, contract, fixtures, errors, warnings, diagonals = []) {
  const { cols, tiles } = map;
  const at = (row, col) => row * cols + col;
  const tileSolid = i => DUNGEON_TILES[tiles[i]].solid;
  // Fixtures that stand solid on a plain floor cell: Unbreakable Rocks and
  // Deflectors for good, Push Rocks wherever they have been shoved to.
  const triggers = (fixtures.triggers ?? []).map(t => ({ ...t, index: at(t.row, t.col) }));
  // A gate rock: a Push Rock the generator sets ON a descent footprint (the
  // Push Rock alternative to the Skull Key, DungeonFloorGenerator), covering
  // the Hidden Descent that shoving it off reveals. It is not one of the
  // floor's triggers; it must be pushable, and its footprint only has to
  // connect once it is uncovered.
  const gateRock = fixtures.gateRock
    ? { ...fixtures.gateRock, kind: 'push', index: at(fixtures.gateRock.row, fixtures.gateRock.col) }
    : null;
  const pushRocks = [...triggers.filter(t => t.kind === 'push'), ...(gateRock ? [gateRock] : [])];
  const plainTriggers = triggers.filter(t => t.kind !== 'push');
  const fixedSolid = new Set([...(fixtures.unbreakableRocks ?? []), ...(fixtures.deflectors ?? [])]
    .map(p => at(p.row, p.col)));
  const hasShutters = tiles.includes('S');
  const vents = (fixtures.spawners ?? []).map(v => ({ ...v, index: at(v.row, v.col) }));
  const items = (fixtures.items ?? []).map(it => ({ ...it, index: at(it.row, it.col) }));
  const points = floorAnchorCells(contract, diagonals).map(p => ({ ...p, index: at(p.row, p.col) }));
  const anchorCells = new Set(points.map(p => p.index));
  const startRocks = new Set(pushRocks.map(r => r.index));

  for (const p of points) {
    if (tileSolid(p.index)) {
      errors.push(`${p.what} ${cellName(p.row, p.col)} is solid — the player would land in a wall.`);
    } else if (fixedSolid.has(p.index) || (startRocks.has(p.index) && p.index !== gateRock?.index)) {
      errors.push(`${p.what} ${cellName(p.row, p.col)} holds a rock or Deflector — the player would land in it.`);
    }
  }
  for (const v of vents) {
    if (DUNGEON_TILES[tiles[v.index]]?.solid !== false) {
      errors.push(`Spawn Vent ${cellName(v.row, v.col)} sits on a solid cell.`);
    }
  }
  for (const it of items) {
    if (DUNGEON_TILES[tiles[it.index]]?.solid !== false) {
      errors.push(`Item ${it.char} ${cellName(it.row, it.col)} sits on a solid cell.`);
    }
  }
  if (errors.length) return { unreached: [] };

  // The floor's base-kit geometry with the rocks at `rockCells`: `closed`
  // with the Shutters still shut, `labels` once they open.
  const baseGeometry = rockCells => {
    const blocked = i => rockCells.has(i) || fixedSolid.has(i);
    const closed = labelRegions(map, i => blocked(i) || tileSolid(i));
    const labels = hasShutters
      ? labelRegions(map, i => blocked(i) || (tileSolid(i) && tiles[i] !== 'S'))
      : closed;
    return { closed, labels };
  };
  // Where the player could ever walk with the rocks at `rockCells`: every
  // tile that opens (a Shutter, a Bomb, a key, the triggers) counted as open.
  // Generous on purpose — a rock shoved from there is still a rock in the way.
  const freeGeometry = (rockCells, keepClosed = null) => {
    const blocked = i => rockCells.has(i) || fixedSolid.has(i);
    const solid = i => blocked(i) || (tileSolid(i) && (!DUNGEON_TILES[tiles[i]].opensWith || tiles[i] === keepClosed));
    const stopsStrike = i => blocked(i) || (tileSolid(i) && !DUNGEON_TILES[tiles[i]].reachOver);
    return { solid, stopsStrike, labels: labelRegions(map, solid) };
  };

  // Every anchor cell must connect to the Up-stairs. The cells a floor is
  // entered by (and every Vent) must do so with the Shutters still shut.
  const connectionProblems = rockCells => {
    const { closed, labels } = baseGeometry(rockCells);
    const anchor = labels[points[0].index];
    const closedAnchor = closed[points[0].index];
    const problems = [];
    for (const p of points) {
      if (p.index === gateRock?.index && rockCells.has(p.index)) continue;   // still covered
      const shut = hasShutters && p.arrival;
      if ((shut ? closed : labels)[p.index] !== (shut ? closedAnchor : anchor)) {
        const how = shut ? 'without tools or opening a Shutter' : 'without tools';
        problems.push(`${p.what} ${cellName(p.row, p.col)} is cut off from the Up-stairs ${how}`);
      }
    }
    if (hasShutters) {
      for (const v of vents) {
        if (closed[v.index] !== closedAnchor) {
          problems.push(`Spawn Vent ${cellName(v.row, v.col)} is cut off from the Up-stairs — its Shutters would never open`);
        }
      }
    }
    return problems;
  };

  for (const problem of connectionProblems(startRocks)) errors.push(`${problem}.`);
  if (errors.length) return { unreached: [] };

  let gateRockMoves = false;
  if (pushRocks.length) searchPushRocks();
  if (gateRock && !gateRockMoves && !errors.length) {
    errors.push(`The gate rock ${cellName(gateRock.row, gateRock.col)} can't be pushed off its footprint from the staircases' side.`);
  }
  checkHookPosts();

  // Leaning on a Push Rock is open to anyone, so every place the rocks can be
  // shoved to must keep the floor connected — and keep the player on the
  // connected side. PushRock never slides onto an anchor cell (the runtime
  // reserves them), and each rock moves only once.
  function searchPushRocks() {
    const keyOf = dirs => dirs.join(',');
    const start = pushRocks.map(() => -1);
    const queue = [{ dirs: start, trace: [] }];
    const seen = new Set([keyOf(start)]);
    let reported = 0;
    while (queue.length) {
      if (seen.size > STATE_CAP) {
        warnings.push(`Solver stopped after ${STATE_CAP} Push Rock positions — too many to prove this floor safe.`);
        return;
      }
      const { dirs, trace } = queue.shift();
      const rockCells = new Set(pushRocks.map((rock, k) => rockAt(rock, dirs[k])));
      const geo = freeGeometry(rockCells);
      const here = geo.labels[points[0].index];
      pushRocks.forEach((rock, k) => {
        if (dirs[k] !== -1) return;
        DIRECTIONS_4.forEach(([dr, dc], d) => {
          const from = at(rock.row - dr, rock.col - dc);
          const to = at(rock.row + dr, rock.col + dc);
          if (geo.labels[from] !== here || geo.solid(to) || rockCells.has(to) || anchorCells.has(to)) return;
          const next = dirs.slice();
          next[k] = d;
          const key = keyOf(next);
          if (seen.has(key)) return;
          seen.add(key);
          const step = `push rock ${cellName(rock.row, rock.col)} ${DIRECTION_NAMES[`${dr},${dc}`]}`;
          const nextRocks = new Set(pushRocks.map((r, j) => rockAt(r, next[j])));
          const problems = connectionProblems(nextRocks);
          const nextGeo = freeGeometry(nextRocks);
          if (nextGeo.labels[from] !== nextGeo.labels[points[0].index]) {
            problems.push('the player is shut in away from the staircases');
          }
          if (problems.length) {
            if (reported++ < 3) errors.push(`Softlock: ${[...trace, step].join(' → ')} — ${problems[0]}.`);
            return;
          }
          if (rock === gateRock) gateRockMoves = true;
          queue.push({ dirs: next, trace: [...trace, step] });
        });
      });
    }
  }

  // A Hook Post the player can be pulled to across a Gap must not strand
  // them: from its side there has to be a post back on the staircases' side
  // in reach of the same whip.
  function checkHookPosts() {
    const posts = (fixtures.hookPosts ?? []).map(p => at(p.row, p.col));
    if (!posts.length) return;
    const geo = freeGeometry(startRocks);
    const home = geo.labels[points[0].index];
    for (const post of posts) {
      const there = geo.labels[post];
      if (there === home || there === -1) continue;
      if (!strikeReaches(map, geo, home, post, NOMINAL_WHIP_CELLS, HOOK_MIN_CELLS)) continue;
      const wayBack = posts.some(back => geo.labels[back] === home
        && strikeReaches(map, geo, there, back, NOMINAL_WHIP_CELLS, HOOK_MIN_CELLS));
      if (!wayBack) {
        errors.push(`Hook post ${cellName(Math.floor(post / cols), post % cols)} pulls the player across to a side with no post to pull them back.`);
      }
    }
  }

  function rockAt(rock, d) {
    return d === -1 ? rock.index : at(rock.row + DIRECTIONS_4[d][0], rock.col + DIRECTIONS_4[d][1]);
  }

  // Triggers open only optional reward (Trigger Blocks) or a Hidden
  // Descent, so what they can't reach is a warning, not a softlock.
  const blocks = tiles.filter(t => t === 'T').length;
  if (blocks && !triggers.length) {
    warnings.push(`${blocks} Trigger Block(s) but no trigger — they never open.`);
  }
  let triggersSolvable = false;
  if (triggers.length) {
    // The Trigger Blocks themselves stay shut until the triggers are done.
    const geo = freeGeometry(startRocks, 'T');
    const home = geo.labels[points[0].index];
    const reachable = t => {
      if (t.kind === 'panel') return geo.labels[t.index] === home;
      if (t.kind === 'torch') return regionNear(map, geo, home, t.index, TORCH_IGNITE_CELLS);
      if (t.kind === 'push') return DIRECTIONS_4.some(([dr, dc]) => geo.labels[at(t.row + dr, t.col + dc)] === home);
      return strikeReaches(map, geo, home, t.index, BASE_STRIKE_CELLS);
    };
    const outOfReach = triggers.filter(t => !reachable(t));
    for (const t of outOfReach) {
      warnings.push(`${t.kind === 'push' ? 'Push Rock' : t.kind} ${cellName(t.row, t.col)} is out of reach — the triggers can never all be active.`);
    }
    triggersSolvable = outOfReach.length === 0;
  }
  if (items.length) {
    const geo = freeGeometry(startRocks);
    const home = geo.labels[points[0].index];
    for (const it of items) {
      if (geo.labels[it.index] !== home) {
        warnings.push(`Item ${it.char} ${cellName(it.row, it.col)} can't be reached even with every gate open.`);
      }
    }
  }

  // What the base kit reaches once the Shutters open — and, when every
  // trigger can be made active, the Trigger Blocks too: what they wall off
  // is optional reward, not a sealed pocket.
  // A Lock Block counts as open too when the floor itself holds a Simple Key
  // for every Lock Block, and each key lies where the player can reach it
  // with the Shutters open: a key-and-lock cache is optional reward.
  const lockCount = tiles.filter(t => t === 'L').length;
  const keysOpenLocks = lockCount > 0 && (() => {
    const { labels: base } = baseGeometry(startRocks);
    const home = base[points[0].index];
    return tiles.filter((t, i) => t === 'K' && base[i] === home).length >= lockCount;
  })();
  const stillShut = i => tileSolid(i) && tiles[i] !== 'S'
    && !(triggersSolvable && tiles[i] === 'T') && !(keysOpenLocks && tiles[i] === 'L');
  const { labels } = triggersSolvable || keysOpenLocks
    ? { labels: labelRegions(map, i => startRocks.has(i) || fixedSolid.has(i) || stillShut(i)) }
    : baseGeometry(startRocks);
  const anchor = labels[points[0].index];
  const unreached = [];
  let unreachedSpawns = 0;
  for (let i = 0; i < tiles.length; i++) {
    if (labels[i] === -1 || labels[i] === anchor) continue;
    unreached.push({ row: Math.floor(i / cols), col: i % cols });
    if (tiles[i] === 'E') unreachedSpawns++;
  }
  if (unreachedSpawns) {
    warnings.push(`${unreachedSpawns} enemy spawn mark(s) sit in a sealed pocket the player can't reach.`);
  }
  if (unreached.length) {
    warnings.push(`${unreached.length} walkable cell(s) can't be reached from the staircases.`);
  }
  const locks = tiles.filter(t => t === 'L').length;
  const keys = tiles.filter(t => t === 'K').length;
  if (locks > keys) {
    warnings.push(`${locks} Lock Block(s) but ${keys} Simple Key(s) — the rest open only with a key carried in.`);
  }
  return { unreached, triggersSolvable };
}

// Is there a cell in region `label` within `reach` of `target` along one of
// the 8 directions (and at least `minReach` away), with nothing between that
// stops a strike? `geo` supplies `labels` and `stopsStrike`.
function strikeReaches(map, geo, label, target, reach, minReach = 0) {
  const { rows, cols } = map;
  const r0 = Math.floor(target / cols), c0 = target % cols;
  for (const [dr, dc] of DIRECTIONS_8) {
    const step = Math.hypot(dr, dc);
    for (let k = 1; k * step <= reach; k++) {
      const r = r0 + dr * k, c = c0 + dc * k;
      if (r < 0 || c < 0 || r >= rows || c >= cols) break;
      const i = r * cols + c;
      if (geo.labels[i] === label && k * step >= minReach) return true;
      if (geo.stopsStrike(i)) break;
    }
  }
  return false;
}

// Does region `label` come within `radius` cells of `target`?
function regionNear(map, geo, label, target, radius) {
  const { rows, cols } = map;
  const r0 = Math.floor(target / cols), c0 = target % cols;
  const span = Math.ceil(radius);
  for (let r = r0 - span; r <= r0 + span; r++) {
    for (let c = c0 - span; c <= c0 + span; c++) {
      if (r < 0 || c < 0 || r >= rows || c >= cols) continue;
      if (Math.hypot(r - r0, c - c0) > radius) continue;
      if (geo.labels[r * cols + c] === label) return true;
    }
  }
  return false;
}

// ── Puzzle mode ─────────────────────────────────────────────────────────────

function solvePuzzle(map, contract, fixtures, suppliedTools, errors, warnings) {
  const { rows, cols, tiles } = map;
  const at = (row, col) => row * cols + col;
  const rowOf = i => Math.floor(i / cols);
  const colOf = i => i % cols;

  const exitIndex = tiles.indexOf('X');
  if (exitIndex === -1) {
    errors.push('No Exit (X) — the room has no way back up.');
    return { unreached: [] };
  }

  const triggers = (fixtures.triggers ?? []).map(t => ({ ...t, index: at(t.row, t.col) }));
  const pushRocks = triggers.filter(t => t.kind === 'push');
  const plainTriggers = triggers.filter(t => t.kind !== 'push');
  const hookPosts = (fixtures.hookPosts ?? []).map(p => at(p.row, p.col));
  // Gates: solid tiles that open — Bombable Walls (a bomb), Lock Blocks (a
  // key) and Shutters (the room cleared). `open` in a state is a bitmask over
  // this list.
  const gates = [];
  const simpleKeys = [];
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] === 'B') gates.push({ index: i, opensWith: 'bomb' });
    if (tiles[i] === 'L') gates.push({ index: i, opensWith: 'key' });
    if (tiles[i] === 'S') gates.push({ index: i, opensWith: 'clear' });
    if (tiles[i] === 'K') simpleKeys.push(i);
  }
  let shutterMask = 0;
  gates.forEach((gate, k) => { if (gate.opensWith === 'clear') shutterMask |= 1 << k; });
  const vents = (fixtures.spawners ?? []).map(v => at(v.row, v.col));
  for (const v of vents) {
    if (DUNGEON_TILES[tiles[v]]?.solid !== false) {
      errors.push(`Spawn Vent ${cellName(rowOf(v), colOf(v))} sits on a solid cell.`);
    }
  }
  if (errors.length) return { unreached: [] };
  if (shutterMask && !vents.length) {
    warnings.push('Shutters with no Spawn Vent open the moment the player arrives.');
  }
  // Bitmasks are 32-bit; past that the proof would silently be wrong.
  if (gates.length > 30 || simpleKeys.length > 30 || vents.length > 30) {
    errors.push(`Too many to prove: ${gates.length} Bombable Walls/Lock Blocks/Shutters, `
      + `${simpleKeys.length} Simple Keys and ${vents.length} Spawn Vents (30 each at most).`);
    return { unreached: [] };
  }

  // Tool sources: the pedestal holds the supplied weapon, the dais holds the
  // Bomb Bag. A source with no cell is treated as already in hand.
  const sources = [];
  if (Object.keys(suppliedTools).length) {
    sources.push({ index: fixtures.pedestal ? at(fixtures.pedestal.row, fixtures.pedestal.col) : -1, kit: suppliedTools, what: 'the pedestal' });
  }
  if (fixtures.dais) sources.push({ index: at(fixtures.dais.row, fixtures.dais.col), kit: { bomb: true }, what: 'the dais' });

  const kitOf = toolsMask => {
    const kit = {};
    sources.forEach((s, k) => { if (toolsMask & (1 << k)) Object.assign(kit, s.kit); });
    return kit;
  };

  // Every Puzzle Room is entered by a North descent, so the North landing is the only way in.
  const arrival = landingCellFor(contract.NORTH_ROW, contract.STAIRS_COL, contract);
  const arrivalIndex = at(arrival.row, arrival.col);

  // Geometry = which gates are open + where each Push Rock sits.
  // rockDirs[k] is -1 (unpushed) or an index into DIRECTIONS_4.
  const rockCell = (k, rockDirs) => {
    const rock = pushRocks[k];
    const d = rockDirs[k];
    return d === -1 ? rock.index : at(rock.row + DIRECTIONS_4[d][0], rock.col + DIRECTIONS_4[d][1]);
  };
  const geometryCache = new Map();
  const geometry = (openMask, rockDirs) => {
    const key = `${openMask}|${rockDirs.join(',')}`;
    let geo = geometryCache.get(key);
    if (geo) return geo;
    const rockCells = new Set(rockDirs.map((_, k) => rockCell(k, rockDirs)));
    const openCells = new Set(gates.filter((_, k) => openMask & (1 << k)).map(g => g.index));
    const solid = i => rockCells.has(i) || (DUNGEON_TILES[tiles[i]].solid && !openCells.has(i));
    // A strike passes over gaps and water, never through walls or rocks.
    const stopsStrike = i => rockCells.has(i) || (solid(i) && !DUNGEON_TILES[tiles[i]].reachOver);
    geo = { solid, stopsStrike, labels: labelRegions(map, solid) };
    geometryCache.set(key, geo);
    return geo;
  };

  const struckFrom = (geo, label, target, reach, minReach = 0) =>
    strikeReaches(map, geo, label, target, reach, minReach);
  const regionWithin = (geo, label, target, radius) => regionNear(map, geo, label, target, radius);

  const canActivate = (trigger, geo, label, kit) => {
    if (trigger.kind === 'panel') return geo.labels[trigger.index] === label;
    if (trigger.kind === 'torch') return !!kit.torch && regionWithin(geo, label, trigger.index, TORCH_IGNITE_CELLS);
    // switch — struck by whatever the player holds
    if (struckFrom(geo, label, trigger.index, BASE_STRIKE_CELLS)) return true;
    if (kit.whip && struckFrom(geo, label, trigger.index, kit.whip)) return true;
    if (kit.boomerang && struckFrom(geo, label, trigger.index, kit.boomerang)) return true;
    return false;
  };

  // ── State search ──
  // A state: the region the player stands in, which plain triggers are
  // active, which gates are open, which tool sources and Simple Keys are
  // picked up, how many keys are spent, which Spawn Vents are broken, and
  // where every Push Rock sits.
  const start = {
    label: geometry(0, pushRocks.map(() => -1)).labels[arrivalIndex],
    trig: 0, open: 0, tools: 0, keys: 0, spent: 0, vents: 0, rocks: pushRocks.map(() => -1),
  };
  if (start.label === -1) {
    errors.push(`The North landing ${cellName(arrival.row, arrival.col)} is solid — the player arrives in a wall.`);
    return { unreached: [] };
  }

  const keyOf = s => `${s.label}|${s.trig}|${s.open}|${s.tools}|${s.keys}|${s.spent}|${s.vents}|${s.rocks.join(',')}`;
  const bitCount = mask => { let n = 0; for (; mask; mask &= mask - 1) n++; return n; };
  const states = [start];
  const parent = [-1];
  const via = [''];
  const index = new Map([[keyOf(start), 0]]);
  const edges = [];      // edges[i] = successor state indices
  const reached = new Set();
  const allTriggersMask = (1 << plainTriggers.length) - 1;
  const allVentsMask = (1 << vents.length) - 1;

  const isGoal = s => {
    const geo = geometry(s.open, s.rocks);
    return s.trig === allTriggersMask
      && s.rocks.every(d => d !== -1)
      && geo.labels[exitIndex] === s.label;
  };

  let capped = false;
  for (let n = 0; n < states.length; n++) {
    if (states.length > STATE_CAP) { capped = true; break; }
    const s = states[n];
    const geo = geometry(s.open, s.rocks);
    const kit = kitOf(s.tools);
    for (let i = 0; i < geo.labels.length; i++) if (geo.labels[i] === s.label) reached.add(i);
    const out = [];
    const push = (next, action) => {
      const key = keyOf(next);
      let j = index.get(key);
      if (j === undefined) {
        j = states.length;
        index.set(key, j);
        states.push(next);
        parent.push(n);
        via.push(action);
      }
      out.push(j);
    };

    sources.forEach((src, k) => {
      if (s.tools & (1 << k)) return;
      if (src.index === -1 || geo.labels[src.index] === s.label) {
        push({ ...s, tools: s.tools | (1 << k) }, `take ${src.what}`);
      }
    });
    plainTriggers.forEach((t, k) => {
      if (s.trig & (1 << k)) return;
      if (canActivate(t, geo, s.label, kit)) {
        push({ ...s, trig: s.trig | (1 << k) }, `activate ${t.kind} ${cellName(t.row, t.col)}`);
      }
    });
    simpleKeys.forEach((cell, k) => {
      if (s.keys & (1 << k) || geo.labels[cell] !== s.label) return;
      push({ ...s, keys: s.keys | (1 << k) }, `take key ${cellName(rowOf(cell), colOf(cell))}`);
    });
    const keysHeld = bitCount(s.keys) - s.spent;
    vents.forEach((vent, k) => {
      if (s.vents & (1 << k)) return;
      const broken = geo.labels[vent] === s.label
        || struckFrom(geo, s.label, vent, BASE_STRIKE_CELLS)
        || (kit.whip && struckFrom(geo, s.label, vent, kit.whip))
        || (kit.boomerang && struckFrom(geo, s.label, vent, kit.boomerang))
        || (kit.bomb && regionWithin(geo, s.label, vent, BOMB_BLAST_CELLS));
      if (broken) push({ ...s, vents: s.vents | (1 << k) }, `break vent ${cellName(rowOf(vent), colOf(vent))}`);
    });
    // Every Shutter opens at once, when no Vent stands and each Vent's last
    // enemies are somewhere the player can still fight them.
    if ((s.open & shutterMask) !== shutterMask && s.vents === allVentsMask
      && vents.every(v => geo.labels[v] === s.label)) {
      const open = s.open | shutterMask;
      const label = geometry(open, s.rocks).labels[s.label];
      push({ ...s, open, label }, 'clear the room (Shutters open)');
    }
    gates.forEach((gate, k) => {
      if (s.open & (1 << k) || gate.opensWith === 'clear') return;
      let spent = s.spent;
      if (gate.opensWith === 'bomb') {
        if (!kit.bomb || !regionWithin(geo, s.label, gate.index, BOMB_BLAST_CELLS)) return;
      } else {
        if (!kit.anyLock && keysHeld < 1) return;
        if (!regionWithin(geo, s.label, gate.index, LOCK_REACH_CELLS)) return;
        if (!kit.anyLock) spent++;
      }
      const open = s.open | (1 << k);
      // A region's label is its lowest cell, so it names a cell still in the grown region.
      const label = geometry(open, s.rocks).labels[s.label];
      const verb = gate.opensWith === 'bomb' ? 'bomb' : 'unlock';
      push({ ...s, open, spent, label }, `${verb} ${cellName(rowOf(gate.index), colOf(gate.index))}`);
    });
    if (kit.whip) {
      for (const post of hookPosts) {
        if (geo.solid(post) || geo.labels[post] === s.label) continue;
        if (!struckFrom(geo, s.label, post, kit.whip, HOOK_MIN_CELLS)) continue;
        push({ ...s, label: geo.labels[post] }, `hook to post ${cellName(rowOf(post), colOf(post))}`);
      }
    }
    pushRocks.forEach((rock, k) => {
      if (s.rocks[k] !== -1) return;
      DIRECTIONS_4.forEach(([dr, dc], d) => {
        const from = at(rock.row - dr, rock.col - dc);
        const to = at(rock.row + dr, rock.col + dc);
        if (geo.labels[from] !== s.label) return;
        // PushRock only slides into an open cell, never onto the stairs.
        if (geo.solid(to) || to === exitIndex) return;
        const rocks = s.rocks.slice();
        rocks[k] = d;
        const label = geometry(s.open, rocks).labels[from];
        push({ ...s, rocks, label }, `push rock ${cellName(rock.row, rock.col)} ${DIRECTION_NAMES[`${dr},${dc}`]}`);
      });
    });
    edges[n] = out;
  }

  if (capped) {
    warnings.push(`Solver stopped after ${STATE_CAP} states — too many trigger orders to prove this room safe.`);
  }

  // Which explored states can still reach a goal state?
  const predecessors = states.map(() => []);
  edges.forEach((out, n) => { for (const j of out) predecessors[j].push(n); });
  const alive = new Uint8Array(states.length);
  const queue = [];
  states.forEach((s, n) => { if (edges[n] && isGoal(s)) { alive[n] = 1; queue.push(n); } });
  while (queue.length) {
    const n = queue.pop();
    for (const p of predecessors[n]) if (!alive[p]) { alive[p] = 1; queue.push(p); }
  }

  const traceOf = n => {
    const steps = [];
    for (let k = n; k > 0; k = parent[k]) steps.unshift(via[k]);
    return steps.join(' → ');
  };

  if (!capped && !alive[0]) {
    errors.push('Unsolvable — the exit never unlocks using only what the room supplies'
      + `${missingHint(states, edges, plainTriggers, pushRocks)}.`);
  } else if (!capped) {
    // Report the first few distinct ways in, shortest first (states are in BFS order).
    const seen = new Set();
    for (let n = 0; n < states.length && seen.size < 3; n++) {
      if (alive[n] || !edges[n]) continue;
      const cause = via[n];
      if (seen.has(cause)) continue;
      seen.add(cause);
      errors.push(`Softlock: ${traceOf(n)} leaves no way to the exit.`);
    }
  }

  warnTimedTriggers(map, plainTriggers, suppliedTools, warnings);

  const unreached = [];
  for (let i = 0; i < tiles.length; i++) {
    if (DUNGEON_TILES[tiles[i]].solid || reached.has(i)) continue;
    unreached.push({ row: rowOf(i), col: colOf(i) });
  }
  return { unreached };
}

// Name what was never achieved in any explored state, so an unsolvable room
// says which trigger is out of reach.
function missingHint(states, edges, plainTriggers, pushRocks) {
  let trig = 0;
  const pushed = new Set();
  states.forEach((s, n) => {
    if (!edges[n]) return;
    trig |= s.trig;
    s.rocks.forEach((d, k) => { if (d !== -1) pushed.add(k); });
  });
  const missing = [];
  plainTriggers.forEach((t, k) => { if (!(trig & (1 << k))) missing.push(`${t.kind} ${cellName(t.row, t.col)}`); });
  pushRocks.forEach((t, k) => { if (!pushed.has(k)) missing.push(`push rock ${cellName(t.row, t.col)}`); });
  return missing.length ? ` (never reached: ${missing.join(', ')})` : ' (the exit itself is out of reach)';
}

// Rule 5 — timing is a warning, not a proof. Timed switches that one strike
// line can cover are fine; otherwise compare the walk between the farthest
// pair against the shortest timer.
function warnTimedTriggers(map, plainTriggers, suppliedTools, warnings) {
  const timed = plainTriggers.filter(t => t.activation === 'timed');
  if (timed.length < 2) return;
  const { rows, cols, tiles } = map;
  const reach = Math.max(BASE_STRIKE_CELLS, suppliedTools.whip ?? 0, suppliedTools.boomerang ?? 0);
  if (timed.every(t => t.kind === 'switch')) {
    const targets = new Set(timed.map(t => t.row * cols + t.col));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (DUNGEON_TILES[tiles[r * cols + c]].solid) continue;
        for (const [dr, dc] of DIRECTIONS_8) {
          const step = Math.hypot(dr, dc);
          let hit = 0;
          for (let k = 1; k * step <= reach; k++) {
            const nr = r + dr * k, nc = c + dc * k;
            if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) break;
            const i = nr * cols + nc;
            if (targets.has(i)) hit++;
            if (DUNGEON_TILES[tiles[i]].solid && !DUNGEON_TILES[tiles[i]].reachOver) break;
          }
          if (hit === targets.size) return;
        }
      }
    }
  }
  let farthest = 0;
  for (const a of timed) for (const b of timed) {
    farthest = Math.max(farthest, Math.abs(a.row - b.row) + Math.abs(a.col - b.col));
  }
  const seconds = farthest * CELL_PX / WALK_PX_PER_SECOND;
  const timer = Math.min(...timed.map(t => t.neutralizeSeconds ?? 0));
  if (seconds > timer) {
    warnings.push(`Timed triggers are up to ${farthest} cells apart (~${seconds.toFixed(2)}s on foot) `
      + `but revert after ${timer}s and no single strike covers them all.`);
  }
}
