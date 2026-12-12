// Dungeon floor interior wall layouts — 24×24 grids.
//
// # = solid wall cell    . = floor (walkable)
// ~ = water channel (walkable; DungeonSystem places a Puddle object on it)
// The full glyph vocabulary (Bombable Wall, Lock Block, Simple Key,
// Shutter, ...) lives in dungeon/tiles.js.
//
// Besides `weight` and `grid`, a template may name `zones` (the zones whose
// Dungeons may draw it, e.g. ["red"]; absent = every zone) and `kinds` (the
// Floor Kinds it serves; absent = TEMPLATE_DEFAULT_KINDS — a Branch draws
// only templates that name "branch"). It may carry a `spawners` fixture
// list — Spawn Vents, [{ row, col, enemyChar, maxAlive, interval }] (see
// getTemplateSpawners below). A standing Vent keeps the floor's Shutters
// shut, so the Progression Solver requires every Vent to be reachable from
// the Up-stairs with the Shutters still closed.
//
// A numbered floor takes the same fixture lists a Puzzle Room does —
// `triggers`, `hookPosts`, `torches`, `unbreakableRocks`, `deflectors`
// (schema in dungeonPuzzleTemplates.js; placed by dungeonFixtures.js) —
// plus `items`: [{ row, col, char }], any ITEMS char laid on a plain floor
// cell. On a numbered floor the triggers open the floor's Trigger Blocks
// ('T') and emit its 'triggers' Reveal; what they open is optional reward,
// never the way on (DungeonPuzzleSystem._updateFloorTriggers). The Puzzle
// Room's Exit, pedestal and dais stay puzzle-only.
//
// Coordinate contract:
//   The grid is 24 cols × 24 rows. Row 0, row 23, col 0, col 23 are the
//   outer border (always walls — the generator stamps these unconditionally).
//   Templates can override interior cells (rows 1–22, cols 1–22).
//
// ── Staircase footprint contract (6-floor rework) ──────────────────────────
// Every floor (numbered floor or side room) has up to 4 fixed single-cell
// footprints:
//   ^ up-stairs      (STAIRS_COL, STAIRS_UP_ROW)  — floors 1+ only (floor 0
//                     has the exterior exit door instead, see below)
//   v North descent  (STAIRS_COL, NORTH_ROW)
//   v West descent   (WEST_COL,   SPINE_ROW)
//   v East descent   (EAST_COL,   SPINE_ROW)
//   ∩ exit door      (STAIRS_COL, EXIT_ROW)       — floor 0 only, border cell
//
// Not every floor uses all 3 descent footprints (e.g. floor 0 has only North
// active). Inactive footprints render nothing (see paintDescentVisual below)
// — but each footprint's own single cell is still always kept clear,
// regardless of which cells a given floor actually activates, since a later
// state change (e.g. Branch's switch puzzle unlocking East) can flip one
// live without moving it.
// Reservation is deliberately just those 4 cells, not a connecting corridor
// between them — a forced-open spine constrained template wall layouts more
// than the walkability guarantee was worth, so a template's walls are free
// to route however the author likes between footprints (including cutting
// one off from another, if that's the intended layout). See
// getReservedFootprintCells() below, backed by dungeon/footprints.js — the
// single source of truth, shared by DungeonFloorGenerator and the dungeon
// layout editor (tools/dungeon-editor/). Whether the footprints actually
// connect is the Progression Solver's job (dungeon/progressionSolver.js).
//
// ── Data storage (Phase 0.4 of the dungeon-rework plan) ────────────────────
// The footprint numbers below and every named template's grid live in
// git-tracked JSON under src/data/dungeon/ (footprintContract.json,
// floorTemplates/*.json) rather than as JS template literals — that is what
// lets tools/dungeon-editor/ read and write them as plain data files instead
// of parsing JS source. This file's exported function signatures are
// unchanged from before the migration, so no call site elsewhere had to move.

import FOOTPRINT_CONTRACT from './dungeon/footprintContract.json';
import { reservedFootprintCells, footprintCellFor, DIAGONAL_DIRS } from './dungeon/footprints.js';
import { proveTemplate } from './dungeon/progressionSolver.js';
import { DUNGEON_TILES, cellsWithGlyph } from './dungeon/tiles.js';

export const STAIRS_COL    = FOOTPRINT_CONTRACT.STAIRS_COL;     // vertical spine column (up-stairs, North descent, exit door)
export const STAIRS_UP_ROW = FOOTPRINT_CONTRACT.STAIRS_UP_ROW;  // ^ up-stairs row (floors 1+)
export const NORTH_ROW     = FOOTPRINT_CONTRACT.NORTH_ROW;      // North descent footprint row
export const SPINE_ROW     = FOOTPRINT_CONTRACT.SPINE_ROW;      // horizontal spine row (West/East descent footprints)
export const WEST_COL      = FOOTPRINT_CONTRACT.WEST_COL;
export const EAST_COL      = FOOTPRINT_CONTRACT.EAST_COL;
export const EXIT_ROW      = FOOTPRINT_CONTRACT.EXIT_ROW;       // floor 0 exterior exit door (border row)

/**
 * The 4 single-cell footprints that must stay walkable on every floor/side-
 * room, regardless of which descent footprints that floor activates, plus
 * each diagonal (NW/NE) in `diagonals` the floor's Hidden Descents use.
 * Callers pass this straight through to applyTemplateToCollisionMap's
 * reservedCells.
 * Deliberately just the 4 points — see the file header for why no connecting
 * corridor is reserved between them.
 */
export function getReservedFootprintCells(diagonals = []) {
  return reservedFootprintCells(FOOTPRINT_CONTRACT, diagonals);
}

// ── Footprint visual contract (3-state model) ───────────────────────────────
// Shared by DungeonFloorGenerator (initial paint) and DungeonPuzzleSystem
// (repaint on state change — key consumed, companion joins, puzzle solved).
// inactive: footprint isn't live this floor — renders nothing (a blank
// space glyph), same "fades to nothing" idiom as the crack/scatter animation
// frames in GameConfig.js. The cell itself stays reserved/walkable (see
// getReservedFootprintCells above) so a later state flip can activate it in
// place without moving anything.
export const FOOTPRINT_LOCKED_COLOR   = '#cc3333';
export const FOOTPRINT_UNLOCKED_COLOR = '#8b7355';
export const FOOTPRINT_INACTIVE_COLOR = '#333333';

/**
 * Paint a descent footprint tile per its active/locked state. A Hidden
 * Descent (GLOSSARY.md) that is still locked paints as nothing at all, the
 * same blank as an inactive footprint — it isn't a locked door, it simply
 * isn't there until its Reveal fires.
 */
export function paintDescentVisual(obj, { active, locked, hidden = false }) {
  let char, color;
  if (!active || (hidden && locked)) { char = ' '; color = FOOTPRINT_INACTIVE_COLOR; }  // renders nothing — see file header
  else if (locked) { char = '⚿'; color = FOOTPRINT_LOCKED_COLOR; }  // squared key — reads as "needs a key"
  else { char = 'v'; color = FOOTPRINT_UNLOCKED_COLOR; }
  obj.char = char;
  obj.originalChar = char;  // keep in sync — BackgroundObject.update() reverts animationChar to
                             // originalChar when a transient animation (e.g. shake, from an attack
                             // bouncing off this indestructible tile) ends; without this it snaps
                             // back to the constructor's 'x' placeholder instead of the current glyph.
  obj.color = color;
  obj.animationChar = char;
  obj.animationColor = color;
}

/** Paint an up-stairs tile's locked/unlocked color (side rooms with a lockable exit). */
export function paintStairsUpVisual(obj, locked) {
  const color = locked ? FOOTPRINT_LOCKED_COLOR : FOOTPRINT_UNLOCKED_COLOR;
  obj.color = color;
  obj.animationColor = color;
}

// Named templates: every src/data/dungeon/floorTemplates/*.json, keyed by
// file name. Each file is { weight, grid }. Registration is automatic — a
// template the dungeon editor saves is live on the next build/reload with no
// JS edit (bug #402: hand-written imports left editor templates dead).
const TEMPLATE_FILES = import.meta.glob('./dungeon/floorTemplates/*.json', { eager: true, import: 'default' });
const templateNameOf = filePath => filePath.split('/').pop().replace(/\.json$/, '');
const TEMPLATE_DATA = Object.fromEntries(
  Object.entries(TEMPLATE_FILES).map(([filePath, data]) => [templateNameOf(filePath), data])
);

export const DUNGEON_FLOOR_TEMPLATES = Object.fromEntries(
  Object.entries(TEMPLATE_DATA).map(([name, data]) => [name, data.grid])
);

// The random pool holds only templates the Progression Solver passes, so a
// draft that could strand the player (a landing in a wall, a footprint cut
// off without tools) never reaches play. It stays in the map above, so a
// direct lookup by name still finds it.
//
// Each pooled template also records which diagonal footprint sets it can
// host (`hosts`, keys like 'NW' or 'NW+NE'): the set is reserved clear and
// re-proven connected, so a floor with a Hidden Descent in a corner only
// ever draws a template that keeps that corner reachable.
const DIAGONAL_SETS = [['NW'], ['NE'], DIAGONAL_DIRS];
const diagonalKey = dirs => [...dirs].sort().join('+');

// The Floor Kinds a template serves when it names none of its own (`kinds`):
// the templated numbered floors and the Trap Room. A Branch draws a template
// only when the template names 'branch' — a Branch template is built around
// the zone's sub-solve (DungeonFloorGenerator._generateBranch).
export const TEMPLATE_DEFAULT_KINDS = ['entrance', 'corridor', 'trapRoom'];

const TEMPLATE_WEIGHTS = Object.entries(TEMPLATE_DATA)
  .filter(([name, data]) => {
    const { ok, errors } = proveTemplate(data, 'floor', FOOTPRINT_CONTRACT);
    if (!ok) console.warn(`[dungeonFloorTemplates] "${name}" left out of the floor pool: ${errors[0]}`);
    return ok;
  })
  .map(([name, data]) => ({
    name,
    weight: data.weight,
    // Which zones' Dungeons may draw it (null = every zone), and which Floor
    // Kinds (TEMPLATE_DEFAULT_KINDS when the template names none).
    zones: Array.isArray(data.zones) ? new Set(data.zones) : null,
    kinds: new Set(Array.isArray(data.kinds) ? data.kinds : TEMPLATE_DEFAULT_KINDS),
    // Spawn Vents it stands — what a Branch whose Reveal is 'clear' needs.
    hasVents: (data.spawners ?? []).length > 0,
    // Exactly two triggers, both floor panels — what Green's companion-panel
    // Branch needs (one panel for the player, one for a Companion).
    panelPair: (data.triggers ?? []).length === 2 && data.triggers.every(t => t.kind === 'panel'),
    // Its triggers can all be made active, so a floor whose node has a
    // 'triggers' Reveal can draw it (pickRandomTemplateName's `triggers`).
    solvesTriggers: !!proveTemplate(data, 'floor', FOOTPRINT_CONTRACT).regions.triggersSolvable,
    hosts: new Set(DIAGONAL_SETS
      .filter(dirs => proveTemplate(data, 'floor', FOOTPRINT_CONTRACT, null, dirs).ok)
      .map(diagonalKey)),
  }));

// Whether a template can take a gate rock (a Push Rock covering one descent
// footprint — DungeonFloorGenerator's Push Rock alternative to the Skull Key)
// on footprint `dir` with `diagonals` in use: proven on first ask, then kept.
const gateRockProofs = new Map();
function hostsGateRock(name, dir, diagonals) {
  const key = `${name}|${dir}|${diagonalKey(diagonals)}`;
  if (!gateRockProofs.has(key)) {
    gateRockProofs.set(key, proveTemplate(TEMPLATE_DATA[name], 'floor', FOOTPRINT_CONTRACT, null, diagonals,
      { gateRock: footprintCellFor(dir, FOOTPRINT_CONTRACT) }).ok);
  }
  return gateRockProofs.get(key);
}

/**
 * Pick a random template name using the configured weights. `excludeNames`
 * (a Set) keeps every floor's layout distinct within one dungeon visit —
 * DungeonFloorGenerator passes the set of templates already used this visit,
 * and a used template is never picked again: when every candidate has been
 * used, this returns null and the floor goes bare rather than repeating.
 * `diagonals` narrows the pool to templates that can host those diagonal
 * footprints; null when none can (the floor goes bare). `triggers` narrows
 * it to templates whose triggers can all be made active; null when none fit.
 * `gateRock` (a footprint dir) narrows it to templates proven to take a gate
 * rock there; null when none can. `zone` and `kind` narrow it to the
 * templates a zone's Dungeon and a Floor Kind may draw (a template's own
 * `zones` and `kinds` fields); `vents` to templates that stand Spawn Vents; `panels` to
 * templates whose only triggers are one pair of floor panels.
 */
export function pickRandomTemplateName(excludeNames = null, diagonals = [], { triggers = false, gateRock = null, zone = null, kind = null, vents = false, panels = false } = {}) {
  let pool = diagonals.length
    ? TEMPLATE_WEIGHTS.filter(t => t.hosts.has(diagonalKey(diagonals)))
    : TEMPLATE_WEIGHTS;
  // `zone`: only templates shared by every zone or tagged for this one.
  // `kind`: only templates that serve this Floor Kind.
  if (zone) pool = pool.filter(t => !t.zones || t.zones.has(zone));
  if (kind) pool = pool.filter(t => t.kinds.has(kind));
  if (triggers) pool = pool.filter(t => t.solvesTriggers);
  if (vents) pool = pool.filter(t => t.hasVents);
  if (panels) pool = pool.filter(t => t.panelPair);
  if (gateRock) pool = pool.filter(t => hostsGateRock(t.name, gateRock, diagonals));
  if (pool.length === 0) return null;
  if (excludeNames && excludeNames.size > 0) pool = pool.filter(t => !excludeNames.has(t.name));
  if (pool.length === 0) return null;
  const total = pool.reduce((s, t) => s + t.weight, 0);
  let r = Math.random() * total;
  for (const t of pool) {
    r -= t.weight;
    if (r < 0) return t.name;
  }
  return pool[0]?.name ?? 'open';
}

/**
 * Apply a template's interior wall pattern to an existing collisionMap —
 * every solid tile in the catalogue (dungeon/tiles.js): walls, and Bombable
 * Walls until a bomb opens them. The map's outer border (row 0/last, col
 * 0/last) is left unchanged — templates are responsible only for interior
 * cells. Cells listed in `reservedCells` are never stamped, guaranteeing
 * reachability of staircases and the spawn corridor.
 */
export function applyTemplateToCollisionMap(collisionMap, templateName, reservedCells = []) {
  const grid = DUNGEON_FLOOR_TEMPLATES[templateName] ?? DUNGEON_FLOOR_TEMPLATES.open;
  const reserved = new Set(reservedCells.map(({ row, col }) => `${row},${col}`));
  const rows = collisionMap.length;
  const cols = collisionMap[0]?.length ?? 0;
  for (let r = 1; r < rows - 1; r++) {
    const line = grid[r] ?? '';
    for (let c = 1; c < cols - 1; c++) {
      if (!DUNGEON_TILES[line[c]]?.solid) continue;
      if (reserved.has(`${r},${c}`)) continue;
      collisionMap[r][c] = true;
    }
  }
}

/**
 * A template's whole JSON ({ weight, grid, spawners?, and the fixture lists
 * dungeonPuzzleTemplates.js documents }) — what dungeonFixtures.js's
 * placeTemplateFixtures reads. Falls back to 'open' like every getter here.
 */
export function getTemplateData(templateName) {
  return TEMPLATE_DATA[templateName] ?? TEMPLATE_DATA.open;
}

// An untemplated floor as the solver sees it: the border wall around open floor.
const BARE_TEMPLATE = {
  grid: Array.from({ length: FOOTPRINT_CONTRACT.rows }, (_, row) =>
    (row === 0 || row === FOOTPRINT_CONTRACT.rows - 1)
      ? '#'.repeat(FOOTPRINT_CONTRACT.cols)
      : `#${'.'.repeat(FOOTPRINT_CONTRACT.cols - 2)}#`),
};

/**
 * Prove one generated floor layout: `templateName` (null = the bare
 * scaffold) with its `diagonals` in use, a gate rock at `gateRock`
 * ({ row, col } or null), and the generator's `extraRocks` (Unbreakable Rocks
 * it scattered) added to the template's own. The Progression Solver's result.
 */
export function proveFloorLayout(templateName, diagonals = [], { gateRock = null, extraRocks = [] } = {}) {
  const data = templateName ? getTemplateData(templateName) : BARE_TEMPLATE;
  const unbreakableRocks = [...(data.unbreakableRocks ?? []), ...extraRocks];
  return proveTemplate({ ...data, unbreakableRocks }, 'floor', FOOTPRINT_CONTRACT, null, diagonals, { gateRock });
}

/**
 * Interior cells a template marks as Bombable Wall ('B') — the generator
 * places a bombable_wall object on each, which a bomb blast breaks open
 * (CavernSystem.bombBlast). A floor never supplies a bomb, so the Progression
 * Solver requires every staircase to connect without opening one: whatever a
 * Bombable Wall hides on a numbered floor is optional.
 */
export function getTemplateBombableCells(templateName, reservedCells = []) {
  const grid = DUNGEON_FLOOR_TEMPLATES[templateName] ?? DUNGEON_FLOOR_TEMPLATES.open;
  return cellsWithGlyph(grid, 'B', reservedCells);
}

/**
 * Interior cells holding `glyph` — for tiles that need only their cells
 * found: Lock Blocks ('L', a lock_block object each), Simple Keys ('K', a
 * key Item each) and Shutters ('S', a shutter object each). Reserved
 * footprint cells are excluded.
 */
export function getTemplateCellsWithGlyph(templateName, glyph, reservedCells = []) {
  const grid = DUNGEON_FLOOR_TEMPLATES[templateName] ?? DUNGEON_FLOOR_TEMPLATES.open;
  return cellsWithGlyph(grid, glyph, reservedCells);
}

/**
 * The template's Spawn Vents — [{ row, col, enemyChar, maxAlive, interval }],
 * defaulting to none. A Vent on a reserved footprint cell is dropped, the
 * same as every other template content there.
 */
export function getTemplateSpawners(templateName, reservedCells = []) {
  const data = TEMPLATE_DATA[templateName] ?? TEMPLATE_DATA.open;
  const reserved = new Set(reservedCells.map(({ row, col }) => `${row},${col}`));
  return (data.spawners ?? []).filter(({ row, col }) => !reserved.has(`${row},${col}`));
}

/**
 * Interior cells a template marks as water ('~'). Walkable — the generator
 * places a Puddle background object on each. Reserved cells are excluded so
 * stair corridors always stay dry.
 */
export function getTemplateWaterCells(templateName, reservedCells = []) {
  const grid = DUNGEON_FLOOR_TEMPLATES[templateName] ?? DUNGEON_FLOOR_TEMPLATES.open;
  const reserved = new Set(reservedCells.map(({ row, col }) => `${row},${col}`));
  const cells = [];
  for (let r = 0; r < grid.length; r++) {
    const line = grid[r];
    for (let c = 0; c < line.length; c++) {
      if (line[c] !== '~') continue;
      if (reserved.has(`${r},${c}`)) continue;
      cells.push({ row: r, col: c });
    }
  }
  return cells;
}

/**
 * Interior cells a template marks as a preferred enemy spawn point ('E').
 * Optional per-template authoring — _spawnEnemies() in DungeonFloorGenerator
 * shuffles and prefers these before falling back to its own random open-cell
 * placement, so a template with none of these behaves exactly as before this
 * marker existed.
 */
export function getTemplateSpawnCells(templateName, reservedCells = []) {
  const grid = DUNGEON_FLOOR_TEMPLATES[templateName] ?? DUNGEON_FLOOR_TEMPLATES.open;
  const reserved = new Set(reservedCells.map(({ row, col }) => `${row},${col}`));
  const cells = [];
  for (let r = 0; r < grid.length; r++) {
    const line = grid[r];
    for (let c = 0; c < line.length; c++) {
      if (line[c] !== 'E') continue;
      if (reserved.has(`${r},${c}`)) continue;
      cells.push({ row: r, col: c });
    }
  }
  return cells;
}
