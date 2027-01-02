import { GRID } from '../game/GameConfig.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import { setTriggerVisual } from './triggerMachine.js';
import { placeTemplateFixtures } from './dungeonFixtures.js';
import { createPushRock } from './PushRock.js';
import { rollAsleep } from '../entities/enemySleep.js';
import { hideItem, rollHiddenLoot, HIDDEN_LOOT_CHANCE } from './dungeonHidingPlaces.js';
import { placeDragMarks } from './dragMarks.js';
import { placeHeroCache } from './dungeonHeroCaches.js';
import { placeCrusherLane, placeCrusherDoorways } from './dungeonCrusherLanes.js';
import { placeSpikedWalls } from './dungeonSpikedWalls.js';
import { tooClose } from '../data/dungeon/fixtureSchema.js';
import { Enemy } from '../entities/Enemy.js';
import { Item } from '../entities/Item.js';
import { BOMB_BAG_CHAR } from './BombBagSystem.js';
import { SIMPLE_KEY_CHAR, ARROW_BUNDLE_CHAR, ITEMS } from '../data/items.js';
import { getDungeonRandomEnemy } from '../data/enemies.js';
import { applyZoneCombatModifiers } from '../data/zones.js';
import {
  pickRandomTemplateName, applyTemplateToCollisionMap, getTemplateWaterCells, getTemplateBombableCells,
  getTemplateCellsWithGlyph, getTemplateSpawners, getTemplateData, proveFloorLayout,
  getTemplateSpawnCells, getReservedFootprintCells, paintDescentVisual, paintStairsUpVisual,
  STAIRS_COL, STAIRS_UP_ROW, EXIT_ROW,
} from '../data/dungeonFloorTemplates.js';
import { getLegendOfThree, isLegendFinished, ENGRAVED_STONE, PYRAMID_FLOOR_WORDS } from '../data/legendOfThree.js';
import { SLOT_CHROME } from '../data/slotChrome.js';
import { pickWeaponTutorial } from '../data/dungeon/weaponTutorials.js';
import {
  getPuzzleTemplate, applyPuzzleTemplateToCollisionMap, getPuzzleTemplateWaterCells,
  getPuzzleTemplateBombableCells, getPuzzleTemplateExitCell, getPuzzleTemplatePedestal, getPuzzleTemplateDais,
  getPuzzleTemplateCellsWithGlyph, getPuzzleTemplateSpawners, isPuzzleTemplateProven,
} from '../data/dungeonPuzzleTemplates.js';
import { pickUnspawnedItem, markItemSpawned } from './spawnedItems.js';
import { hasKeyItem } from './keyItems.js';
import { FORGE_MAP, FORGE_PROPS, FORGE_SMITH_CHAR } from '../data/dungeon/forgeRoom.js';
import { Smith } from '../entities/Smith.js';
import { buildHeroCell, buildBrokenPyramid } from './labyrinthFloors.js';
import { WipMarker } from '../entities/WipMarker.js';
import FOOTPRINT_CONTRACT from '../data/dungeon/footprintContract.json';
import { footprintCellFor, landingCellFor, DIAGONAL_DIRS } from '../data/dungeon/footprints.js';
import { FLOOR_KINDS } from './dungeonFloorKinds.js';
import { edgesFrom, edgeInto, DESCENT_ID_FOR } from './dungeonGraphBuilder.js';
import { getDungeonRecipe } from '../data/dungeonRecipes.js';

/**
 * DungeonFloorGenerator — content for every dungeon floor and side room
 * (6-floor rework, plan Phase 0). DungeonSystem owns lifecycle (enter/exit/
 * ascend/descend, input dispatch); this file owns what gets built.
 *
 * Which floors exist and where each descent leads is no longer this file's
 * call: the visit's Dungeon Graph (interiorState.graph, rolled by
 * DungeonSystem.rollVisit from the zone's Dungeon Recipe) names every floor
 * as a node with a Floor Kind, and every descent as an edge with a footprint
 * direction and a Reveal. generateNode() looks the node's kind up in
 * FLOOR_KINDS and hands the generator a ctx:
 *
 *   { nodeId, node, depth, zone, edges (descents leaving it), upFrom }
 *
 * Each kind builds its own content (Entrance's ∩ door, Branch's panels, the
 * Pyramid's Legend of Three Slots, the Vault's bare boss arena, the Trap
 * Room's gauntlet, a Puzzle Room's template) and lays its descents from
 * ctx.edges through _makeGraphDescents. A descent starts locked unless its
 * Reveal is 'open'; DungeonPuzzleSystem.revealEdges opens it when the floor
 * emits that Reveal (the panels, the offering, a spent Skull Key).
 *
 * Every floor is stored on interiorState.floors under its node id.
 */

const INTERIOR_COLS = 24;
const INTERIOR_ROWS = 24;

// Trap Room reward pool — tier-2 weapons, spanning 3 melee subtypes + one
// bow (mirrors the pre-Whip-Trial pool's type variety). This is the payoff
// for clearing the gauntlet; easy to swap, not load-bearing on any other system.
// The Vault keeps its up-stairs at the top of the room, where every other
// floor's up-stairs sat before they moved to the South footprint: the
// Hoardmaw's whole encounter (DungeonBossSystem SPAWN_ROW, its wake line, the
// hoard and the sealed south door) is laid out for a player who walks in from
// the north. The Vault uses no template, so the reserved South footprint
// costs it nothing.
const VAULT_STAIRS_UP_ROW = 3;
// The Trap Room's reward when the zone's Dungeon Recipe names no
// trapRoomRewards of its own: Flame Sword, Maul, Trident, Sky Bow.
const TRAP_ROOM_REWARD_POOL = ['‡', '⟘', 'ⲯ', '⇒'];

// Branch's companion-panel puzzle — position mirrors the pre-rework 5-floor
// system's SWITCH_ROW/SWITCH_A_COL/SWITCH_B_COL (git-archaeology, bug #209).
// Row 11 sits one cell off SPINE_ROW (12) so it doesn't collide with the
// West/East footprints on that row; columns 7/17 clear both WEST_COL (4) and
// EAST_COL (19) with room to spare for the straight-line companion walk
// between them (see _generateBranch's bare-layout comment for why that walk
// must never cross a wall).
const BRANCH_PANEL_ROW = 11;

// Cavern Rocks scattered on an Entrance or Corridor floor
// (_scatterUnbreakableRocks): how many are wanted, and how many solver
// proofs one floor may spend finding spots for them before settling for fewer.
const UNBREAKABLE_ROCKS_MIN = 2;
const UNBREAKABLE_ROCKS_MAX = 4;
// Tombs on each floor of a zone whose Hiding Place is the Tomb (Gray).
const TOMB_HIDING_PLACE_COUNT = 3;
// The chance an Entrance or corridor floor holds an Arrow Bundle.
const ARROW_BUNDLE_CHANCE = 0.7;
// Cells kept free of spawned enemies round each landing of a Labyrinth floor.
const ARRIVAL_CLEARANCE = 4;
const UNBREAKABLE_ROCK_PROOFS = 12;
const BRANCH_PANEL_A_COL = 7;
const BRANCH_PANEL_B_COL = 17;

// Dark floors (the recipe's `dark`): how far the player sees, in cells — the
// Underground's own cave radius — and the Floor Kinds that are never dark.
const DARK_FLOOR_RADIUS = 5;
const LIT_FLOOR_KINDS = new Set(['pyramid', 'vault']);

// Where an unfinished Pyramid's WIP Marker stands: between the three Slots.
const WIP_MARKER_ROW = 11;

export class DungeonFloorGenerator {
  constructor(game) {
    this.game = game;
  }

  // ── Shared scaffold ────────────────────────────────────────────────────
  // Border + template walls + water channels. Every numbered floor and side
  // room builds on this; only footprint placement, enemy density and reward
  // content differ per room kind. useTemplate:false skips wall generation
  // for rooms whose puzzle assumes a clean playfield (Pyramid, Whip Trial,
  // Branch — the latter's straight-line-only companion pathing between its
  // two switches can't tolerate a template wall; see _generateBranch).
  // extraReservedCells lets a room protect its own fixed-position content
  // from ever getting a template wall stamped on top
  // of it, the same way the 4 staircase footprints are protected — no
  // current caller needs it, but it stays available for a future templated
  // room with fixed interior content.
  // depth/zone are what the floor's Spawn Vents spawn at — only templated
  // floors can hold one, so untemplated callers may leave them out.
  // `diagonals`: the NW/NE footprints this floor's Hidden Descents sit on —
  // kept clear, and the template drawn from those proven to keep them
  // reachable (bare scaffold when no template can).
  // `wantsTriggers`: the floor has a descent behind its 'triggers' Reveal.
  // `gateRockDir`: the footprint of a 'push' descent — the Push Rock
  // alternative to the Skull Key — which a gate rock covers; the template is
  // drawn from those proven to take it there (bare scaffold when none can).
  // `unbreakableRocks`: scatter Cavern Rocks (_scatterUnbreakableRocks).
  // `kind`: the Floor Kind being built — the template is drawn from those
  // that serve it and the zone (a template's `kinds` and `zones`).
  // `wantsVents`: the floor's way on opens on 'clear', so it draws from the
  // templates that stand Spawn Vents (a Branch whose sub-solve is 'clear').
  // Red's Branch ('attuned') asks for them too: its fight stays, though the
  // harp is what opens the door.
  // `wantsPanels`: only a template whose triggers are one pair of floor panels
  // will do (Green's companion-panel Branch), with no fallback to any other.
  _buildScaffold({ useTemplate = true, extraReservedCells = [], depth = 1, zone = 'gray', kind = 'corridor', diagonals = [], wantsTriggers = false, wantsVents = false, wantsPanels = false, gateRockDir = null, unbreakableRocks = false } = {}) {
    const cols = INTERIOR_COLS;
    const rows = INTERIOR_ROWS;
    const collisionMap = [];
    for (let r = 0; r < rows; r++) {
      collisionMap[r] = [];
      for (let c = 0; c < cols; c++) {
        collisionMap[r][c] = (r === 0 || r === rows - 1 || c === 0 || c === cols - 1);
      }
    }

    const reservedCells = [...getReservedFootprintCells(diagonals), ...extraReservedCells];
    let templateName = null;
    if (useTemplate) {
      // Excludes templates already used elsewhere this dungeon visit, so no
      // layout ever repeats within a single dungeon — when every fitting
      // template is used, the floor takes the bare scaffold instead
      // (templatesUsed on the D-room's interiorState, so it lives and dies
      // with the Dungeon itself).
      const used = this.game.dungeonSystem.interiorState.templatesUsed;
      // A floor with a descent behind its 'triggers' Reveal draws from the
      // templates whose triggers can all be solved; when none fits, any
      // template will do and generateNode falls those descents back to 'clear'.
      const pick = extra => pickRandomTemplateName(used, diagonals, { gateRock: gateRockDir, zone, kind, ...extra });
      templateName = wantsPanels ? pick({ panels: true }) : (wantsTriggers && pick({ triggers: true }))
        || (wantsVents && pick({ vents: true }))
        || pick({});
      if (templateName) {
        used.add(templateName);
        applyTemplateToCollisionMap(collisionMap, templateName, reservedCells);
      }
    }

    const backgroundObjects = [];
    // Items the template itself places (Simple Keys) — every templated
    // generator puts these in its floor's items list.
    const templateItems = [];
    let spawnCells = [];
    if (templateName) {
      for (const { row, col } of getTemplateWaterCells(templateName, reservedCells)) {
        if (collisionMap[row]?.[col]) continue;
        backgroundObjects.push(new BackgroundObject('~', col * GRID.CELL_SIZE, row * GRID.CELL_SIZE));
      }
      this._placeBombableWalls(backgroundObjects, getTemplateBombableCells(templateName, reservedCells));
      this._placeLockBlocks(backgroundObjects, getTemplateCellsWithGlyph(templateName, 'L', reservedCells));
      this._placeSimpleKeys(templateItems, getTemplateCellsWithGlyph(templateName, 'K', reservedCells));
      this._placeShutters(backgroundObjects, getTemplateCellsWithGlyph(templateName, 'S', reservedCells));
      // Author-marked enemy spawn points ('E' in the template grid) — optional;
      // _spawnEnemies() prefers these before falling back to pickOpenCell's
      // randomness, so a template with none behaves exactly as before this existed.
      spawnCells = getTemplateSpawnCells(templateName, reservedCells)
        .filter(({ row, col }) => !collisionMap[row]?.[col]);
    }
    // The fixtures a template authors (dungeonFixtures.js) — the same lists
    // a Puzzle Room takes. Spread onto the floor by every templated generator.
    const fixtures = templateName
      ? placeTemplateFixtures(getTemplateData(templateName), { backgroundObjects, items: templateItems, reservedCells })
      : { triggers: [], hookPosts: [], torches: [], gapCells: null };
    // Set once the floor's triggers are all active at once
    // (DungeonPuzzleSystem._updateFloorTriggers); the anchor cells a Push
    // Rock may never be shoved onto come from `diagonals`.
    fixtures.triggersSolved = false;
    fixtures.diagonals = diagonals;

    // The gate rock (DungeonPuzzleSystem._updateGateRock): a Push Rock on the
    // 'push' descent's own footprint. Not one of the floor's triggers — it
    // opens that descent alone, never the Trigger Blocks.
    const gateRockCell = gateRockDir ? footprintCellFor(gateRockDir, FOOTPRINT_CONTRACT) : null;
    fixtures.gateRock = gateRockCell ? createPushRock(gateRockCell.col, gateRockCell.row) : null;
    if (fixtures.gateRock) backgroundObjects.push(fixtures.gateRock);

    // What the spacing rule (fixtureSchema.js tooClose) keeps everything
    // placed from here on clear of: the staircase footprints, the template's
    // items and Spawn Vents, and every object already on the floor except
    // water. Read live, so each placement also spaces the next.
    const ventCells = templateName ? getTemplateSpawners(templateName, reservedCells) : [];
    const isSpaced = cell => {
      if (reservedCells.some(p => tooClose(p, cell)) || ventCells.some(p => tooClose(p, cell))) return false;
      const near = obj => tooClose({ row: Math.round(obj.position.y / GRID.CELL_SIZE), col: Math.round(obj.position.x / GRID.CELL_SIZE) }, cell);
      return !templateItems.some(near) && !backgroundObjects.some(obj => obj.char !== '~' && near(obj));
    };

    const cavernRocks = !unbreakableRocks ? [] : this._scatterUnbreakableRocks({
      templateName, diagonals, gateRockCell, collisionMap, backgroundObjects, reservedCells, isSpaced, rows, cols,
    });

    // Everything placed on this floor must stand where the player can reach
    // it. A template may wall off a walkable pocket (open.json's sealed
    // pool): an enemy spawned there kept the Trap Room sealed forever, since
    // it only unseals once every enemy is dead (bug #404), and a skull key or
    // Tomb there was simply lost. Measured from the up-stairs footprint,
    // which the Progression Solver checks connects to every other staircase
    // and landing.
    // Solid fixtures (rocks, Deflectors, Push Rocks) wall cells off too.
    const reachable = this._reachableCells(this._withSolidObjects(collisionMap, backgroundObjects),
      rows, cols, STAIRS_UP_ROW, STAIRS_COL);
    spawnCells = spawnCells.filter(({ row, col }) => reachable.has(`${row},${col}`));
    // A vent in a sealed pocket would hold its Shutters shut forever, so it
    // is left out the same way (the Progression Solver rejects that layout).
    const spawnVents = templateName
      ? this._placeSpawnVents(
        backgroundObjects,
        getTemplateSpawners(templateName, reservedCells).filter(({ row, col }) => reachable.has(`${row},${col}`)),
        depth, zone)
      : [];

    // Random open cell (reachable, not a reserved footprint cell, not
    // already holding a background object). Used for decor/enemy/skull
    // placement so templates never trap entities or bury the staircases.
    // `spaced` (the default) also keeps the cell clear of every interactive
    // element by the spacing rule, and out of any passage it would plug
    // (_keepsFloorWhole); enemies, which walk anyway, opt out.
    const pickOpenCell = (minRow, maxRow, minCol, maxCol, { spaced = true } = {}) => {
      for (let attempt = 0; attempt < 40; attempt++) {
        const r = minRow + Math.floor(Math.random() * (maxRow - minRow + 1));
        const c = minCol + Math.floor(Math.random() * (maxCol - minCol + 1));
        if (!reachable.has(`${r},${c}`)) continue;
        if (reservedCells.some(cell => cell.row === r && cell.col === c)) continue;
        const x = c * GRID.CELL_SIZE;
        const y = r * GRID.CELL_SIZE;
        if (backgroundObjects.some(o => o.position.x === x && o.position.y === y)) continue;
        if (spaced && !isSpaced({ row: r, col: c })) continue;
        if (spaced && !this._keepsFloorWhole({ row: r, col: c }, { collisionMap, backgroundObjects },
          { row: STAIRS_UP_ROW, col: STAIRS_COL })) continue;
        return { row: r, col: c };
      }
      return null;
    };

    return { cols, rows, collisionMap, backgroundObjects, templateItems, pickOpenCell, spawnCells, spawnVents, fixtures, cavernRocks, reachable, reservedCells };
  }

  // A copy of collisionMap with every solid background object's cell marked
  // blocked — for reachability, since a template's rocks and Deflectors are
  // solid objects rather than stamped collision.
  _withSolidObjects(collisionMap, backgroundObjects) {
    const map = collisionMap.map(row => row.slice());
    for (const obj of backgroundObjects) {
      if (!obj.data?.solid || obj.destroyed) continue;
      const row = Math.round(obj.position.y / GRID.CELL_SIZE);
      const col = Math.round(obj.position.x / GRID.CELL_SIZE);
      if (map[row]) map[row][col] = true;
    }
    return map;
  }

  // Whether something solid could stand on `cell` and leave every other cell
  // walkable from `start` still walkable. A rock or a Tomb in a one-wide
  // passage would seal off whatever staircase lies past it.
  _keepsFloorWhole(cell, { collisionMap, backgroundObjects }, start) {
    const map = this._withSolidObjects(collisionMap, backgroundObjects);
    const walkable = () => this._reachableCells(map, map.length, map[0].length, start.row, start.col);
    const before = walkable();
    map[cell.row][cell.col] = true;
    return walkable().size === before.size - (before.has(`${cell.row},${cell.col}`) ? 1 : 0);
  }

  // Cavern Rocks ('cavern_rock', the unbreakable rock look) scattered on a
  // numbered floor, so the rocks a dungeon holds are not all ones that move:
  // a gate rock looks exactly like them, and the Onyx Hammer has something
  // to roll. Each rock stands on open, reachable floor by the spacing rule,
  // and is only kept if the Progression Solver, re-run with it in place
  // (and the gate rock, wherever it can be shoved), still passes and leaves
  // no cell it reached before out of reach. A rolled rock never comes back
  // to rest, so the hammer can only ever open a floor further.
  _scatterUnbreakableRocks({ templateName, diagonals, gateRockCell, collisionMap, backgroundObjects, reservedCells, isSpaced, rows, cols }) {
    const proof = extraRocks => proveFloorLayout(templateName, diagonals, { gateRock: gateRockCell, extraRocks });
    const base = proof([]);
    if (!base.ok) return [];
    const unreached = base.regions.unreached.length;
    const reachable = this._reachableCells(this._withSolidObjects(collisionMap, backgroundObjects),
      rows, cols, STAIRS_UP_ROW, STAIRS_COL);
    const candidates = this._shuffled([...reachable].map(key => {
      const [row, col] = key.split(',').map(Number);
      return { row, col };
    }).filter(({ row, col }) => row >= 2 && row <= rows - 3 && col >= 2 && col <= cols - 3
      && !reservedCells.some(p => p.row === row && p.col === col)
      && !backgroundObjects.some(o => o.position.x === col * GRID.CELL_SIZE && o.position.y === row * GRID.CELL_SIZE)));
    const want = UNBREAKABLE_ROCKS_MIN + Math.floor(Math.random() * (UNBREAKABLE_ROCKS_MAX - UNBREAKABLE_ROCKS_MIN + 1));
    const placed = [];
    const rocks = [];
    let proofs = 0;
    for (const cell of candidates) {
      if (placed.length >= want || proofs >= UNBREAKABLE_ROCK_PROOFS) break;
      if (!isSpaced(cell)) continue;
      proofs++;
      const result = proof([...placed, cell]);
      if (!result.ok || result.regions.unreached.length !== unreached) continue;
      if (base.regions.triggersSolvable && !result.regions.triggersSolvable) continue;
      placed.push(cell);
      const rock = BackgroundObject.createVariant('cavern_rock', cell.col * GRID.CELL_SIZE, cell.row * GRID.CELL_SIZE);
      backgroundObjects.push(rock);
      rocks.push(rock);
    }
    return rocks;
  }

  // BFS-reachable interior cells from (startRow, startCol), 4-connected,
  // treating any collisionMap-true cell as blocked. Unlike pickOpenCell
  // (which only checks "not a wall"), this guarantees true graph
  // reachability — needed because the Staircase footprint contract
  // deliberately reserves only single cells, not a connecting corridor, so a
  // template's walls/water may legally cut off a whole region (see the
  // contract note in dungeonFloorTemplates.js). Used to keep fixed-position
  // reward content out of a walled-off pocket the player can never reach.
  _reachableCells(collisionMap, rows, cols, startRow, startCol) {
    const visited = new Set();
    if (collisionMap[startRow]?.[startCol]) return visited;
    const key = (r, c) => `${r},${c}`;
    const queue = [[startRow, startCol]];
    visited.add(key(startRow, startCol));
    while (queue.length) {
      const [r, c] = queue.shift();
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nr = r + dr, nc = c + dc;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        if (collisionMap[nr]?.[nc]) continue;
        const k = key(nr, nc);
        if (visited.has(k)) continue;
        visited.add(k);
        queue.push([nr, nc]);
      }
    }
    return visited;
  }

  // Random cell within bounds that's reachable (per _reachableCells),
  // walkable, not a reserved footprint, and not already holding a background
  // object. Falls back to the BFS start cell if nothing in bounds qualifies
  // (last resort — keeps the caller from ever placing content that's
  // provably unreachable).
  _pickReachableCell(reachable, collisionMap, backgroundObjects, reservedCells, minRow, maxRow, minCol, maxCol, startRow, startCol) {
    const candidates = [];
    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        if (!reachable.has(`${r},${c}`)) continue;
        if (collisionMap[r]?.[c]) continue;
        if (reservedCells.some(cell => cell.row === r && cell.col === c)) continue;
        const x = c * GRID.CELL_SIZE, y = r * GRID.CELL_SIZE;
        if (backgroundObjects.some(o => o.position.x === x && o.position.y === y)) continue;
        candidates.push({ row: r, col: c });
      }
    }
    if (candidates.length === 0) return { row: startRow, col: startCol };
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  // Bombable Wall cells ('B', numbered floors and Puzzle Rooms alike) —
  // collision is already stamped solid by the template, so the overlay's wall
  // pass draws them as ordinary wall; the object on top is what a bomb blast
  // finds and breaks (CavernSystem.bombBlast clears the collision cell when
  // it does).
  _placeBombableWalls(backgroundObjects, cells) {
    for (const { row, col } of cells) {
      backgroundObjects.push(new BackgroundObject('≡', col * GRID.CELL_SIZE, row * GRID.CELL_SIZE, { typeId: 'bombable_wall' }));
    }
  }

  // Lock Block cells ('L') — collision is already stamped solid by the
  // template; the object is what DungeonPuzzleSystem._tryOpenLockBlock finds
  // and removes when a key opens it.
  _placeLockBlocks(backgroundObjects, cells) {
    for (const { row, col } of cells) {
      backgroundObjects.push(new BackgroundObject('▣', col * GRID.CELL_SIZE, row * GRID.CELL_SIZE, { typeId: 'lock_block' }));
    }
  }

  // Shutter cells ('S') — collision is already stamped solid by the
  // template; DungeonPuzzleSystem._updateShutters removes every Shutter
  // object (and clears its cell) once the floor's enemies and Spawn Vents
  // are gone.
  _placeShutters(backgroundObjects, cells) {
    for (const { row, col } of cells) {
      backgroundObjects.push(new BackgroundObject('+', col * GRID.CELL_SIZE, row * GRID.CELL_SIZE, { typeId: 'shutter' }));
    }
  }

  // Spawn Vents (the template's `spawners` list) — a breakable spawn_vent
  // object on each cell, plus the record SpawnVentSystem ticks: what it
  // spawns (null = a zone-random enemy), how many may be alive at once, and
  // how many seconds apart. Returned as the floor's `spawnVents`.
  _placeSpawnVents(backgroundObjects, spawners, depth, zone) {
    return spawners.map(({ row, col, enemyChar, maxAlive, interval }) => {
      const obj = new BackgroundObject('&', col * GRID.CELL_SIZE, row * GRID.CELL_SIZE, { typeId: 'spawn_vent' });
      backgroundObjects.push(obj);
      return { obj, enemyChar: enemyChar ?? null, maxAlive, interval, timer: 0, alive: [], depth, zone };
    });
  }

  // Simple Key cells ('K') — a real key Item on each, picked up into the key
  // item inventory like the Skull Key.
  // An Arrow Bundle (QuiverRefill.collectArrowBundles) on most Entrance and
  // corridor floors: no floor of a Dungeon refills the quiver the way a new
  // room does, so a bow would run dry by the second or third floor.
  _placeArrowBundle(items, pickOpenCell, rows, cols) {
    if (Math.random() >= ARROW_BUNDLE_CHANCE) return;
    const cell = pickOpenCell(6, rows - 5, 3, cols - 4);
    if (cell) items.push(Object.assign(new Item(ARROW_BUNDLE_CHAR, cell.col * GRID.CELL_SIZE, cell.row * GRID.CELL_SIZE), { hutPlane: true }));
  }

  _placeSimpleKeys(items, cells) {
    for (const { row, col } of cells) {
      items.push(Object.assign(new Item(SIMPLE_KEY_CHAR, col * GRID.CELL_SIZE, row * GRID.CELL_SIZE), { hutPlane: true }));
    }
  }

  // Fisher-Yates — used to consume template-authored spawn points in random
  // order rather than always filling them top-to-bottom / left-to-right.
  _shuffled(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  _addDecor(backgroundObjects, pickOpenCell, rows, cols) {
    const decorChars = ['8', '0', '*', '8'];
    const decorCount = 5 + Math.floor(Math.random() * 5);
    for (let i = 0; i < decorCount; i++) {
      const cell = pickOpenCell(6, rows - 5, 2, cols - 3);
      if (!cell) continue;
      const char = decorChars[Math.floor(Math.random() * decorChars.length)];
      backgroundObjects.push(new BackgroundObject(char, cell.col * GRID.CELL_SIZE, cell.row * GRID.CELL_SIZE));
    }
  }

  // One Tomb ('T' — stateful container, see BackgroundObject.openTomb and
  // InteractionSystem's 'openTomb' effect branch) per eligible floor.
  // Unconditional placement, same "always exactly one" shape as
  // _hideKeys' single Skull Key, but every eligible floor gets one
  // rather than one per dungeon visit. Called from the same 3 numbered-floor
  // generators that call _addDecor (Entrance/Corridor/Branch) — Pyramid is a
  // bare static edifice with zero enemies (_generatePyramid) and the side
  // rooms (Trap Room/Puzzle Room) are bespoke authored layouts, so neither
  // calls _addDecor either; Tomb placement follows that same footprint.
  // One Tomb a floor; where the zone hides its keys in Tombs, a row of them,
  // so the one that holds the key is a choice (and each a risk).
  _addTombs(backgroundObjects, pickOpenCell, rows, cols, zone) {
    const count = getDungeonRecipe(zone)?.hidingPlace === 'tomb' ? TOMB_HIDING_PLACE_COUNT : 1;
    for (let i = 0; i < count; i++) {
      const cell = pickOpenCell(6, rows - 5, 2, cols - 3);
      if (!cell) return;
      backgroundObjects.push(new BackgroundObject('T', cell.col * GRID.CELL_SIZE, cell.row * GRID.CELL_SIZE));
    }
  }

  _spawnEnemies(count, depth, zone, { collisionMap, backgroundObjects, pickOpenCell, rows, cols, spawnCells, arrivals = [] }) {
    const enemies = [];
    const crowds = cell => arrivals.some(a => Math.max(Math.abs(a.row - cell.row), Math.abs(a.col - cell.col)) < ARRIVAL_CLEARANCE);
    const openCell = () => {
      for (let attempt = 0; attempt < 20; attempt++) {
        const cell = pickOpenCell(4, rows - 7, 3, cols - 4, { spaced: false });
        if (!cell || !crowds(cell)) return cell;
      }
      return null;
    };
    // Author-marked spots (template 'E' cells) go first, shuffled so a
    // template with more marks than the room's enemy count doesn't always
    // fill the same subset; once exhausted, fall back to pickOpenCell's
    // full-random placement — the pre-existing behavior for every template
    // that has no 'E' marks at all.
    const pool = this._shuffled(spawnCells || []).filter(cell => !crowds(cell));
    for (let i = 0; i < count; i++) {
      const enemyChar = getDungeonRandomEnemy(depth, zone);
      if (!enemyChar) continue;
      // Random placement keeps 2 rows clear above the South up-stairs, where
      // a player descending North lands (DungeonSystem._landingAnchorFor).
      const cell = pool.length ? pool.pop() : openCell();
      if (!cell) continue;
      const enemy = new Enemy(enemyChar, cell.col * GRID.CELL_SIZE, cell.row * GRID.CELL_SIZE, depth);
      enemy.setCollisionMap(collisionMap);
      enemy.setBackgroundObjects(backgroundObjects);
      applyZoneCombatModifiers(enemy, zone);
      rollAsleep(enemy);
      enemies.push(enemy);
    }
    return enemies;
  }

  // Where a player can arrive on a Labyrinth floor: beside any of its two-way
  // staircases, not just the South one. Enemies spawn ARRIVAL_CLEARANCE cells
  // clear of them. Empty on every one-way floor.
  _arrivalCells(ctx) {
    return ctx.edges.filter(e => e.backDir).map(e => {
      const { row, col } = footprintCellFor(e.dir, FOOTPRINT_CONTRACT);
      return landingCellFor(row, col, FOOTPRINT_CONTRACT);
    });
  }

  // ─── Difficulty Progression ──────────────────────────────────────────────
  // A floor's depth is its Delve Depth (GLOSSARY): DELVE_DEPTH_PER_BASEMENT
  // zone depths per Basement (B-1 = 3, B-2 = 6, ...), whatever the zone depth
  // outside was when the player went in. Its enemies roll from the zone band
  // at that depth (and the zone's Dungeon Band), and the Enemy depth stat
  // multiplier reads it, as do the floor's Spawn Vents. Each Floor Kind's
  // B-1 enemy count is below, [min, max], unless the recipe's
  // pressure.enemies sets one for the whole Dungeon; a floor deeper than B-1 adds the
  // recipe's pressure.enemiesPerBasement for every Basement below the
  // Entrance. So going down always costs more than the floor above.
  static DELVE_DEPTH_PER_BASEMENT = 3;

  static ENEMY_COUNTS = {
    entrance: [2, 4], corridor: [3, 5], branch: [4, 6], trapRoom: [5, 7],
  };

  _pressure(ctx) {
    const pressure = getDungeonRecipe(ctx.zone)?.pressure ?? {};
    return {
      enemiesPerBasement: pressure.enemiesPerBasement ?? 0,
      enemies: pressure.enemies ?? null,
    };
  }

  /** Basements below the Entrance (B-1 → 0). */
  _basementsDown(ctx) {
    return Math.max(0, (ctx.node?.basement ?? 1) - 1);
  }

  _enemyCount(kind, ctx) {
    const { enemies, enemiesPerBasement } = this._pressure(ctx);
    const [min, max] = enemies ?? DungeonFloorGenerator.ENEMY_COUNTS[kind];
    const base = min + Math.floor(Math.random() * (max - min + 1));
    return base + Math.floor(this._basementsDown(ctx) * enemiesPerBasement);
  }

  _makeViewport(cols, rows) {
    const interiorPxW = cols * GRID.CELL_SIZE;
    const interiorPxH = rows * GRID.CELL_SIZE;
    return {
      offsetX: Math.floor((GRID.WIDTH  - interiorPxW) / 2),
      offsetY: Math.floor((GRID.HEIGHT - interiorPxH) / 2),
      gridCols: cols,
      gridRows: rows,
      cellSize: GRID.CELL_SIZE,
    };
  }

  /**
   * One cell of a Slot's [glyph] frame. Color is painted explicitly (both
   * `color` and `animationColor`) because none of '[', ']' or an item glyph is
   * a registered BACKGROUND_OBJECT — they all land on BackgroundObject's
   * generic fallback, which is inert and non-solid (exactly what masonry
   * wants, and what the Pyramid's old '□' relied on) but carries a default
   * gray that would otherwise show through.
   */
  _makeSlotCell(col, row, char, color) {
    const obj = new BackgroundObject(char, col * GRID.CELL_SIZE, row * GRID.CELL_SIZE);
    obj.color = color;
    obj.animationColor = color;
    obj.indestructible = true;
    return obj;
  }

  // row/col default to the South footprint (STAIRS_UP_ROW), where every
  // graph floor's way up sits (node.upDir is always 'S', leaving N/W/E free
  // for descents); the Vault passes its own row (VAULT_STAIRS_UP_ROW).
  _makeStairsUp(locked, row = STAIRS_UP_ROW, col = STAIRS_COL) {
    const obj = new BackgroundObject('Ʌ', col * GRID.CELL_SIZE, row * GRID.CELL_SIZE);
    paintStairsUpVisual(obj, locked);
    return obj;
  }

  _makeDescent(id, row, col, { active, locked, hidden = false, destination }) {
    const obj = new BackgroundObject('x', col * GRID.CELL_SIZE, row * GRID.CELL_SIZE);
    paintDescentVisual(obj, { active, locked, hidden });
    return { id, row, col, obj, active, locked, hidden, destination };
  }

  /**
   * One descent per Dungeon Graph edge leaving this floor, each on the
   * footprint its edge's dir names. Locked until its Reveal fires, unless the
   * Reveal is 'open'; a Hidden Descent paints as bare floor until then.
   * Pushes each descent's tile into backgroundObjects.
   */
  _makeGraphDescents(ctx, backgroundObjects) {
    return ctx.edges.map(edge => {
      const { row, col } = footprintCellFor(edge.dir, FOOTPRINT_CONTRACT);
      const descent = this._makeDescent(DESCENT_ID_FOR[edge.dir], row, col, {
        active: true, locked: edge.reveal !== 'open', hidden: !!edge.hidden, destination: { node: edge.to },
      });
      descent.reveal = edge.reveal;
      // A Labyrinth's staircases only (labyrinthGraph.js): the letter both ends
      // share, the side it comes out on, whether it goes up, and the cell its
      // way leads to.
      descent.letter = edge.letter ?? null;
      descent.backDir = edge.backDir ?? null;
      descent.climbs = !!edge.climbs;
      if (descent.climbs) descent.obj = this._makeStairsUp(false, row, col);
      descent.trailTo = edge.trailTo ?? null;
      backgroundObjects.push(descent.obj);
      return descent;
    });
  }

  /**
   * The floor's up-stairs, on the footprint the graph gives its node
   * (node.upDir — the South footprint). A Labyrinth floor has none: its
   * staircases, up or down, are all two-way descents, so `obj` is null.
   */
  _makeGraphStairsUp(ctx, locked) {
    if (!ctx.node.upDir) return { row: null, col: null, obj: null };
    const { row, col } = footprintCellFor(ctx.node.upDir, FOOTPRINT_CONTRACT);
    return { row, col, obj: this._makeStairsUp(locked, row, col) };
  }

  /** The way back up from a floor: the node the graph first reaches it from. */
  _ascendToFor(ctx) {
    return ctx.upFrom ? { node: ctx.upFrom } : null;
  }

  // The floor's Hero Cache (dungeonHeroCaches.js), when the zone's recipe
  // names one and the floor rolls it: placed straight after the scaffold, so
  // its open 7×7 patch is found before decor, Tombs and keys fill the floor,
  // and taken out of `reachable` (and the template's spawn cells) so nothing
  // after it lands inside. Returns { entry, sealedRegion } or null.
  _placeHeroCache(ctx, scaffold) {
    const spec = getDungeonRecipe(ctx.zone)?.heroCache;
    if (!spec || Math.random() >= spec.chance) return null;
    const { collisionMap, backgroundObjects, templateItems, reachable, reservedCells, rows, cols, pickOpenCell, spawnCells } = scaffold;
    const cache = placeHeroCache(spec, {
      collisionMap, backgroundObjects, items: templateItems, reachable, reservedCells, rows, cols, pickOpenCell,
      avoid: [{ row: STAIRS_UP_ROW, col: STAIRS_COL }, { row: EXIT_ROW, col: STAIRS_COL }],
    });
    if (cache) {
      const kept = spawnCells.filter(({ row, col }) => reachable.has(`${row},${col}`));
      spawnCells.splice(0, spawnCells.length, ...kept);
    }
    return cache;
  }

  // The floor's Crushers (dungeonCrusherLanes.js), as the zone's recipe names
  // them and the floor rolls them: its Crusher Lane (`crusherLane`), then its
  // Doorway Crushers (`crusherDoorway`). Placed after the Hero Cache, whose
  // patch they keep out of, and before decor, so the tunnel's mouths and the
  // doorways are found while the floor is still bare. No Crusher cell is left
  // in `reachable`, so nothing is placed in the jaws. Returns the floor's
  // lane entries, lane first.
  _placeCrushers(ctx, scaffold, heroCache) {
    const recipe = getDungeonRecipe(ctx.zone);
    const opts = this._wallHazardOptions(scaffold, heroCache);
    const lanes = [];
    const lane = recipe?.crusherLane && Math.random() < recipe.crusherLane.chance
      ? placeCrusherLane(recipe.crusherLane, opts) : null;
    if (lane) lanes.push(lane);
    // Doorways start at the recipe's minBasement (B-2 and down: the Entrance
    // has none).
    const doorway = recipe?.crusherDoorway;
    if (doorway && (ctx.node?.basement ?? 1) >= (doorway.minBasement ?? 1) && Math.random() < doorway.chance) {
      lanes.push(...placeCrusherDoorways(doorway, opts));
    }
    return lanes;
  }

  // The floor's Spiked Walls (dungeonSpikedWalls.js), as the zone's recipe
  // names them (`spikedWall`) and the floor rolls them. Placed after the
  // Crushers, whose cells have left `reachable`, and before decor, so a run's
  // open front is judged on the bare floor. Returns the floor's `spikedWalls`:
  // a Set, or null.
  _placeSpikedWalls(ctx, scaffold, heroCache) {
    const spec = getDungeonRecipe(ctx.zone)?.spikedWall;
    if (!spec || Math.random() >= spec.chance) return null;
    return placeSpikedWalls(spec, { ...this._wallHazardOptions(scaffold, heroCache), gapCells: scaffold.fixtures.gapCells });
  }

  // What the Crushers and the Spiked Walls both place by: the floor's cells,
  // the stairs and exit they keep clear of, and the Hero Cache's patch.
  _wallHazardOptions(scaffold, heroCache) {
    const { collisionMap, backgroundObjects, reachable, reservedCells, rows, cols } = scaffold;
    const c = heroCache?.entry;
    return {
      collisionMap, backgroundObjects, reachable, reservedCells, rows, cols,
      avoid: [{ row: STAIRS_UP_ROW, col: STAIRS_COL }, { row: EXIT_ROW, col: STAIRS_COL }],
      keepOut: c ? { minRow: c.row - 4, maxRow: c.row + 4, minCol: c.col - 4, maxCol: c.col + 4 } : null,
    };
  }

  // The keys a floor hides, the zone's way (its recipe's Hiding Place —
  // dungeonHidingPlaces.js): the visit's one Skull Key, on the floor
  // DungeonSystem.rollVisit chose, while it hasn't been taken or spent this
  // run; a Spur end's Simple Key when the Skull Key lies elsewhere; and, where
  // the way needs a tick (a lean, a still moment), sometimes one ordinary drop,
  // so the secret turns up before the key needs it. A Push Rock zone's
  // Entrance always hides one: the lean is learned on the first floor. Green's bone pile renders
  // like any Bones decor ('8', not a bespoke glyph — 'Ω' is the hut Cauldron,
  // resolved-bugs.md): the same "which one is it?" find as the K room's vault
  // key. Returns the floor's Hiding Place entries.
  _hideKeys(ctx, { backgroundObjects, pickOpenCell, rows, cols, cavernRocks, collisionMap }) {
    const game = this.game;
    const state = game.dungeonSystem.interiorState;
    const place = getDungeonRecipe(ctx.zone)?.hidingPlace ?? 'bones';
    const hides = [];
    const skullDue = state.keySkullNode === ctx.nodeId && !hasKeyItem(game.inventorySystem, '⚿') && !state.keyUsed;
    if (skullDue) hides.push('⚿');
    else if (ctx.node.spurEnd) hides.push(SIMPLE_KEY_CHAR);
    const teachesLean = place === 'pushRock' && ctx.node.kind === 'entrance';
    if (teachesLean || ((place === 'pushRock' || place === 'stillness') && Math.random() < HIDDEN_LOOT_CHANCE)) {
      const loot = rollHiddenLoot();
      if (loot) hides.push(loot);
    }
    const entries = [];
    for (const itemChar of hides) {
      const where = { backgroundObjects, cell: null, rock: null };
      if (place === 'pushRock') {
        // A proven Cavern Rock in open ground (every neighbour clear) turns
        // into the Push Rock, so the lean can't wall a passage shut.
        const open = (r, c) => !collisionMap[r]?.[c] && !backgroundObjects.some(o =>
          !o.destroyed && o.data?.solid && Math.round(o.position.x / GRID.CELL_SIZE) === c && Math.round(o.position.y / GRID.CELL_SIZE) === r);
        const clearAround = (r, c) => [-1, 0, 1].every(dr => [-1, 0, 1].every(dc => (dr === 0 && dc === 0) || open(r + dr, c + dc)));
        const rockCell = rock => ({ r: Math.round(rock.position.y / GRID.CELL_SIZE), c: Math.round(rock.position.x / GRID.CELL_SIZE) });
        where.rock = cavernRocks.find(rock => backgroundObjects.includes(rock) && clearAround(rockCell(rock).r, rockCell(rock).c)) ?? null;
        if (!where.rock) {
          for (let tries = 0; tries < 100 && !where.cell; tries++) {
            const cell = pickOpenCell(6, rows - 5, 3, cols - 4);
            if (cell && clearAround(cell.row, cell.col)) where.cell = cell;
          }
        }
      } else {
        where.cell = pickOpenCell(6, rows - 5, 3, cols - 4);
      }
      const entry = hideItem(place, itemChar, where);
      if (entry) entries.push(entry);
    }
    return entries;
  }

  // ── Floors by node ─────────────────────────────────────────────────────

  /**
   * Build the floor for one node of the visit's Dungeon Graph. Every floor
   * comes back stamped with its Floor Kind and node id — the identity the
   * rest of the Dungeon dispatches on.
   */
  generateNode(nodeId) {
    const graph = this.game.dungeonSystem.interiorState.graph;
    const node = graph?.nodes[nodeId];
    if (!node) return null;
    const ctx = {
      nodeId, node,
      // Delve Depth: the Basement sets it, never the zone depth outside.
      depth: (node.basement ?? 1) * DungeonFloorGenerator.DELVE_DEPTH_PER_BASEMENT,
      zone: this.game.currentRoom?.zone || 'gray',
      edges: edgesFrom(graph, nodeId),
      upFrom: node.upDir ? edgeInto(graph, nodeId)?.from ?? null : null,
    };
    ctx.diagonals = ctx.edges.filter(e => DIAGONAL_DIRS.includes(e.dir)).map(e => e.dir);
    ctx.wantsTriggers = ctx.edges.some(e => e.reveal === 'triggers');
    // The Push Rock alternative to the Skull Key (dungeonGraphBuilder keyGate):
    // the footprint a gate rock covers on this floor, if the visit rolled one.
    ctx.gateRockDir = ctx.edges.find(e => e.reveal === 'push')?.dir ?? null;
    const floor = FLOOR_KINDS[node.kind].generate(this, ctx);
    // A 'triggers' Reveal needs triggers that can all be solved. A floor that
    // drew no such template (none hosts its diagonals, or the kind is
    // untemplated) opens those descents when it is cleared instead, so a
    // Hidden Descent always has a way to appear.
    if (ctx.wantsTriggers && !floor.triggers?.length) {
      for (const d of floor.descents) if (d.reveal === 'triggers') d.reveal = 'clear';
    }
    // Where rocks hide things, the ones that move are marked (GLOSSARY Drag Marks).
    if (getDungeonRecipe(ctx.zone)?.hidingPlace === 'pushRock') placeDragMarks(floor);
    if (nodeId === this.game.dungeonSystem.interiorState.attuned?.nodeId) {
      this.game.attunedSystem.placePedestal(floor, this._reachableCells(
        this._withSolidObjects(floor.collisionMap, floor.backgroundObjects),
        floor.gridRows, floor.gridCols, STAIRS_UP_ROW, STAIRS_COL));
    }
    // The dark: vision closes to the Underground's cave radius, widened by a
    // carried light (drawInteriorVisionFogOverlay).
    const darkFrom = getDungeonRecipe(ctx.zone)?.dark?.basement ?? Infinity;
    if (node.basement >= darkFrom && !LIT_FLOOR_KINDS.has(node.kind)) floor.caveFogRadius = DARK_FLOOR_RADIUS;
    // basement: the B-N number carved in the floor's north wall (GLOSSARY Basement).
    Object.assign(floor, { kind: node.kind, nodeId, basement: node.basement ?? null });
    this.game.labyrinthSystem.furnish(floor, this);
    return floor;
  }

  _generateEntrance(ctx) {
    const { depth, zone } = ctx;
    const scaffold = this._buildScaffold({
      depth, zone, kind: 'entrance', diagonals: ctx.diagonals, wantsTriggers: ctx.wantsTriggers,
      gateRockDir: ctx.gateRockDir, unbreakableRocks: true,
    });
    const { cols, rows, collisionMap, backgroundObjects, templateItems, pickOpenCell, spawnCells, spawnVents, fixtures, cavernRocks } = scaffold;
    // The ∩ door goes down first, so the decor below is spaced from it.
    backgroundObjects.push(new BackgroundObject('∩', STAIRS_COL * GRID.CELL_SIZE, EXIT_ROW * GRID.CELL_SIZE));
    const heroCache = this._placeHeroCache(ctx, scaffold);
    const crusherLanes = this._placeCrushers(ctx, scaffold, heroCache);
    const spikedWalls = this._placeSpikedWalls(ctx, scaffold, heroCache);
    this._addDecor(backgroundObjects, pickOpenCell, rows, cols);
    this._addTombs(backgroundObjects, pickOpenCell, rows, cols, ctx.zone);
    const hidingPlaces = this._hideKeys(ctx, { backgroundObjects, pickOpenCell, rows, cols, cavernRocks, collisionMap });
    this._placeArrowBundle(templateItems, pickOpenCell, rows, cols);

    const descents = this._makeGraphDescents(ctx, backgroundObjects);

    const enemies = this._spawnEnemies(this._enemyCount('entrance', ctx), ctx.depth, zone,
      { collisionMap, backgroundObjects, pickOpenCell, rows, cols, spawnCells, arrivals: this._arrivalCells(ctx) });

    return {
      type: 'DUNGEON_FLOOR',
      gridCols: cols, gridRows: rows, collisionMap, backgroundObjects, enemies,
      items: templateItems, ingredients: [], npcs: [], doors: [], tombGhosts: [], spawnVents,
      viewport: this._makeViewport(cols, rows),
      exitRow: EXIT_ROW, exitCol: STAIRS_COL,
      stairsUpRow: null, stairsUpCol: null, stairsUpObj: null, stairsUpLocked: false, ascendTo: null,
      descents, hidingPlaces,
      heroCache: heroCache?.entry ?? null,
      sealedRegions: heroCache?.sealedRegion ? [heroCache.sealedRegion] : [],
      crusherLanes, spikedWalls, spikedWallContact: null,
      ...fixtures,
    };
  }

  _generateCorridor(ctx) {
    const { depth, zone } = ctx;
    const scaffold = this._buildScaffold({
      depth, zone, kind: 'corridor', diagonals: ctx.diagonals, wantsTriggers: ctx.wantsTriggers,
      gateRockDir: ctx.gateRockDir, unbreakableRocks: true,
    });
    const { cols, rows, collisionMap, backgroundObjects, templateItems, pickOpenCell, spawnCells, spawnVents, fixtures, cavernRocks } = scaffold;
    const heroCache = this._placeHeroCache(ctx, scaffold);
    const crusherLanes = this._placeCrushers(ctx, scaffold, heroCache);
    const spikedWalls = this._placeSpikedWalls(ctx, scaffold, heroCache);
    this._addDecor(backgroundObjects, pickOpenCell, rows, cols);
    this._addTombs(backgroundObjects, pickOpenCell, rows, cols, ctx.zone);
    const hidingPlaces = this._hideKeys(ctx, { backgroundObjects, pickOpenCell, rows, cols, cavernRocks, collisionMap });
    this._placeArrowBundle(templateItems, pickOpenCell, rows, cols);

    const up = this._makeGraphStairsUp(ctx, false);
    if (up.obj) backgroundObjects.push(up.obj);

    // Descents come from the graph: the next corridor, the Branch (behind
    // the Skull Key, or open on a triangle's bypass side), and possibly the
    // visit's Trial (North, open — a quick low-tier grab) or the Trap Room.
    const descents = this._makeGraphDescents(ctx, backgroundObjects);

    const enemies = this._spawnEnemies(this._enemyCount('corridor', ctx), ctx.depth, zone,
      { collisionMap, backgroundObjects, pickOpenCell, rows, cols, spawnCells, arrivals: this._arrivalCells(ctx) });

    return {
      type: 'DUNGEON_FLOOR',
      gridCols: cols, gridRows: rows, collisionMap, backgroundObjects, enemies,
      items: templateItems, ingredients: [], npcs: [], doors: [], tombGhosts: [], spawnVents,
      viewport: this._makeViewport(cols, rows),
      exitRow: null, exitCol: null,
      stairsUpRow: up.row, stairsUpCol: up.col, stairsUpObj: up.obj, stairsUpLocked: false,
      ascendTo: this._ascendToFor(ctx),
      descents, hidingPlaces,
      heroCache: heroCache?.entry ?? null,
      sealedRegions: heroCache?.sealedRegion ? [heroCache.sealedRegion] : [],
      crusherLanes, spikedWalls, spikedWallContact: null,
      ...fixtures,
    };
  }

  _generateBranch(ctx) {
    if (ctx.node.puzzle !== 'panels' || this._panelTemplateFits(ctx)) return this._generateTemplatedBranch(ctx);
    // No panel template fits this visit (all used, or none hosts its
    // diagonals): the bare companion-panel floor below.
    const { depth, zone } = ctx;
    // Bare 'open' layout — no wall template. Matches the pre-rework 5-floor
    // system's floor 2 (git-archaeology, bug #209: "companion-panel floor
    // uses the bare 'open' layout — its puzzle assumes a clean playfield"),
    // and is a hard requirement, not just fidelity: the companion's dispatch
    // walk between the two panels (DungeonPuzzleSystem._updateBranchPanels
    // → CampNPCSystem._moveToTarget) is a straight-line, unpathed walk with
    // no obstacle avoidance, so a template wall between the panels would
    // silently strand it (the exact failure a shared-template experiment hit
    // and reverted — see BRANCH_PANEL_ROW/COL comment below for the columns
    // this preserves clearance for).
    const { cols, rows, collisionMap, backgroundObjects, pickOpenCell, spawnCells } = this._buildScaffold({ useTemplate: false });

    // Companion-panel puzzle — always visible, sitting directly in Branch
    // alongside the Trap Room door (bug #209: previously relocated into an
    // invisible-until-companion-recruited side room, which hid the puzzle's
    // very existence; the pre-rework implementation always rendered these).
    // Only *solving* it needs a companion (_updateBranchPanels); a solo
    // player can walk in, see both panels, and read the puzzle before
    // recruiting anyone. Row/cols mirror the original floor 2 constants.
    // Placed before the decor, so the decor is spaced from them.
    const panelAObj = new BackgroundObject('▭', BRANCH_PANEL_A_COL * GRID.CELL_SIZE, BRANCH_PANEL_ROW * GRID.CELL_SIZE);
    panelAObj.kind = 'panel';
    setTriggerVisual(panelAObj, false);
    backgroundObjects.push(panelAObj);

    const panelBObj = new BackgroundObject('▭', BRANCH_PANEL_B_COL * GRID.CELL_SIZE, BRANCH_PANEL_ROW * GRID.CELL_SIZE);
    panelBObj.kind = 'panel';
    setTriggerVisual(panelBObj, false);
    backgroundObjects.push(panelBObj);

    this._addDecor(backgroundObjects, pickOpenCell, rows, cols);
    this._addTombs(backgroundObjects, pickOpenCell, rows, cols, ctx.zone);
    // No _hideKeys here — the Skull Key only drops on a floor kind
    // that holds it (FLOOR_KINDS.holdsSkullKey) and is reachable before the
    // door it opens, which leads *into* the Branch.

    const up = this._makeGraphStairsUp(ctx, false);
    backgroundObjects.push(up.obj);

    // Descents come from the graph: the Pyramid, visible but locked until the
    // panel puzzle emits the 'panels' Reveal (DungeonPuzzleSystem.
    // _updateBranchPanels), and possibly the Trap Room (open — a sealed enemy
    // gauntlet with a tier-2 reward on clear).
    const descents = this._makeGraphDescents(ctx, backgroundObjects);

    const enemies = this._spawnEnemies(this._enemyCount('branch', ctx), ctx.depth, zone,
      { collisionMap, backgroundObjects, pickOpenCell, rows, cols, spawnCells });

    return {
      type: 'DUNGEON_FLOOR',
      gridCols: cols, gridRows: rows, collisionMap, backgroundObjects, enemies,
      items: [], ingredients: [], npcs: [], doors: [], tombGhosts: [], spawnVents: [],
      viewport: this._makeViewport(cols, rows),
      exitRow: null, exitCol: null,
      stairsUpRow: up.row, stairsUpCol: up.col, stairsUpObj: up.obj, stairsUpLocked: false,
      ascendTo: this._ascendToFor(ctx),
      descents,
      // The zone's sub-solve on this floor (Dungeon Recipe branchPuzzle).
      puzzle: ctx.node.puzzle,
      panelAObj, panelBObj, puzzleSolved: false,
    };
  }

  // A templated Branch (Dungeon Recipe branchPuzzle): the floor is a zone
  // template built around the puzzle —
  // 'triggers' draws one whose triggers can all be made active (the Pyramid
  // opens when they are), 'clear' one that stands Spawn Vents (the Pyramid
  // opens once they are broken and the floor is cleared). Both Reveals are
  // the generic floor events DungeonPuzzleSystem already emits on any floor,
  // so the Branch needs no puzzle tick of its own. A zone with no fitting
  // Branch template gets any template the zone may draw, and generateNode
  // falls a 'triggers' Pyramid door back to 'clear', so the way on always
  // opens.
  // 'panels' (Green) draws a template whose only triggers are one pair of
  // floor panels: they become the Branch's panelAObj/panelBObj, run by the
  // companion-panel tick (DungeonPuzzleSystem._updateBranchPanels), and leave
  // the floor's own trigger list so they never emit 'triggers' as well.
  _generateTemplatedBranch(ctx) {
    const { depth, zone } = ctx;
    const puzzle = ctx.node.puzzle;
    const { cols, rows, collisionMap, backgroundObjects, templateItems, pickOpenCell, spawnCells, spawnVents, fixtures } = this._buildScaffold({
      depth, zone, kind: 'branch', diagonals: ctx.diagonals,
      wantsTriggers: puzzle === 'triggers', wantsVents: puzzle === 'clear' || puzzle === 'attuned', wantsPanels: puzzle === 'panels',
    });
    let panels = {};
    if (puzzle === 'panels') {
      const [panelAObj, panelBObj] = fixtures.triggers.filter(t => t.kind === 'panel');
      fixtures.triggers = fixtures.triggers.filter(t => t.kind !== 'panel');
      panels = { panelAObj, panelBObj, puzzleSolved: false };
    }
    this._addDecor(backgroundObjects, pickOpenCell, rows, cols);
    this._addTombs(backgroundObjects, pickOpenCell, rows, cols, ctx.zone);

    const up = this._makeGraphStairsUp(ctx, false);
    backgroundObjects.push(up.obj);
    const descents = this._makeGraphDescents(ctx, backgroundObjects);
    const enemies = this._spawnEnemies(this._enemyCount('branch', ctx), ctx.depth, zone,
      { collisionMap, backgroundObjects, pickOpenCell, rows, cols, spawnCells });

    return {
      type: 'DUNGEON_FLOOR',
      gridCols: cols, gridRows: rows, collisionMap, backgroundObjects, enemies,
      items: templateItems, ingredients: [], npcs: [], doors: [], tombGhosts: [], spawnVents,
      viewport: this._makeViewport(cols, rows),
      exitRow: null, exitCol: null,
      stairsUpRow: up.row, stairsUpCol: up.col, stairsUpObj: up.obj, stairsUpLocked: false,
      ascendTo: this._ascendToFor(ctx),
      descents,
      puzzle,
      ...fixtures,
      ...panels,
    };
  }

  // Whether a companion-panel template is still free for this visit's Branch:
  // the same pool _buildScaffold's `wantsPanels` pick draws from.
  _panelTemplateFits(ctx) {
    const used = this.game.dungeonSystem.interiorState.templatesUsed;
    return !!pickRandomTemplateName(used, ctx.diagonals, { zone: ctx.zone, kind: 'branch', panels: true });
  }

  generateForgeRoom(ctx) {
    const { cols, rows, collisionMap, backgroundObjects } = this._buildScaffold({ useTemplate: false });
    const npcs = [];
    FORGE_MAP.forEach((line, row) => [...line].forEach((cell, col) => {
      const x = col * GRID.CELL_SIZE;
      const y = row * GRID.CELL_SIZE;
      if (cell === '#') {
        collisionMap[row][col] = true;
      } else if (cell === FORGE_SMITH_CHAR) {
        npcs.push(new Smith(x, y));
      } else if (FORGE_PROPS[cell]) {
        const { name, char, color, solid } = FORGE_PROPS[cell];
        const variantOverrides = { name, color, solid };
        if (solid) variantOverrides.bulletInteraction = 'block';
        const prop = new BackgroundObject(char, x, y, { typeId: 'yard_prop', variantOverrides });
        prop.color = color;
        prop.animationColor = color; // what actually renders (getRenderPosition)
        backgroundObjects.push(prop);
      }
    }));

    const up = this._makeGraphStairsUp(ctx, false);
    backgroundObjects.push(up.obj);

    return {
      type: 'DUNGEON_FLOOR',
      gridCols: cols, gridRows: rows,
      collisionMap, backgroundObjects,
      enemies: [], items: [], ingredients: [], npcs, doors: [], tombGhosts: [], spawnVents: [],
      viewport: this._makeViewport(cols, rows),
      exitRow: null, exitCol: null,
      stairsUpRow: up.row, stairsUpCol: up.col, stairsUpObj: up.obj, stairsUpLocked: false,
      ascendTo: this._ascendToFor(ctx),
      descents: [],
    };
  }

  // The Labyrinth's own floors (labyrinthFloors.js).
  _generateHeroCell(ctx) {
    return buildHeroCell(this, ctx);
  }

  _generateBrokenPyramid(ctx) {
    return buildBrokenPyramid(this, ctx);
  }

  _generatePyramid(ctx) {
    const { zone } = ctx;
    // Static edifice — zero enemies (plan Phase 3), bare playfield.
    const { cols, rows, collisionMap, backgroundObjects } = this._buildScaffold({ useTemplate: false });

    const up = this._makeGraphStairsUp(ctx, false);
    backgroundObjects.push(up.obj);

    // Descent to the Vault, visible but locked until the Legend of Three
    // offering emits the 'offering' Reveal (DungeonPuzzleSystem.
    // _checkPyramidComplete). The dungeon boss layer's arena lives down there.
    const descents = this._makeGraphDescents(ctx, backgroundObjects);

    // Legend of Three Slots — top (Justice), bottom-left (Truth), bottom-right
    // (Help). Each is built in the game's ubiquitous Slot shape: '[' + the
    // wanted item's glyph + ']', in the same masonry the Puzzle Room's weapon
    // pedestal uses (SLOT_CHROME). The glyph sits dimmed in PENDING until the
    // Slot is named, so each register shows what it wants — the player has to
    // know its name. Standing at a Slot and typing that name + ENTER
    // (DungeonPuzzleSystem.onKeyDown) fills it, and _fillPyramidSlot repaints
    // the glyph in the item's own color. The item itself stays with the player.
    //
    // Columns are 4 apart around STAIRS_COL (12), so the three 3-cell frames
    // (7-9, 11-13, 15-17) never touch.
    const legend = getLegendOfThree(zone);
    const slotDefs = [
      { key: 'justice', row: 8,  col: STAIRS_COL },
      { key: 'truth',   row: 14, col: STAIRS_COL - 4 },
      { key: 'help',    row: 14, col: STAIRS_COL + 4 },
    ];
    const pyramidSlots = {};
    for (const def of slotDefs) {
      const requiredChar = legend?.[def.key] ?? null;
      // An unauthored zone's Pyramid, or an unauthored register, still shows
      // its frame, just empty — dormant masonry rather than a missing edifice.
      const shown = requiredChar ?? ' ';
      const slotObj = this._makeSlotCell(def.col, def.row, shown, SLOT_CHROME.PENDING);
      backgroundObjects.push(
        this._makeSlotCell(def.col - 1, def.row, SLOT_CHROME.BRACKET_LEFT,  SLOT_CHROME.STONE),
        slotObj,
        this._makeSlotCell(def.col + 1, def.row, SLOT_CHROME.BRACKET_RIGHT, SLOT_CHROME.STONE),
      );
      pyramidSlots[def.key] = {
        row: def.row, col: def.col, obj: slotObj,
        // An unauthored register is never filled, so it holds the Vault shut.
        requiredChar, filled: false,
      };
    }

    // The Engraved Stone, beside the way in. SPACE reads it in a DialogueBox
    // (DungeonPuzzleSystem.handleSpacePress); `engravedStone` is its speaker.
    const stoneObj = this._makeSlotCell(STAIRS_COL - 3, STAIRS_UP_ROW - 1, ENGRAVED_STONE.char, ENGRAVED_STONE.color);
    backgroundObjects.push(stoneObj);
    const engravedStone = {
      position: stoneObj.position,
      char: ENGRAVED_STONE.char,
      color: ENGRAVED_STONE.color,
      getDialogueLines: () => [ENGRAVED_STONE.text],
    };

    // A Pyramid with a register still unauthored can't be solved. A WIP Marker
    // stands between its Slots, and its stone, its blank Slots and its shut way
    // down all read the same notice (DungeonPuzzleSystem._tryReadWipNotice).
    const npcs = [];
    const wipNotices = [];
    if (!isLegendFinished(zone)) {
      npcs.push(new WipMarker(STAIRS_COL * GRID.CELL_SIZE, WIP_MARKER_ROW * GRID.CELL_SIZE));
      const unfinished = [
        stoneObj,
        ...Object.values(pyramidSlots).filter(slot => !slot.requiredChar).map(slot => slot.obj),
        ...descents.filter(descent => descent.locked && !descent.hidden).map(descent => descent.obj),
      ];
      wipNotices.push(...unfinished.map(({ position }) => new WipMarker(position.x, position.y)));
    }

    return {
      type: 'DUNGEON_FLOOR',
      gridCols: cols, gridRows: rows, collisionMap, backgroundObjects, enemies: [],
      items: [], ingredients: [], npcs, doors: [], tombGhosts: [], spawnVents: [],
      viewport: this._makeViewport(cols, rows),
      exitRow: null, exitCol: null,
      stairsUpRow: up.row, stairsUpCol: up.col, stairsUpObj: up.obj, stairsUpLocked: false,
      ascendTo: this._ascendToFor(ctx),
      descents, // the offering unlocks the descent into the Vault
      pyramidSlots,
      engravedStone,
      wipNotices,
      // The zone's antithesis word, written on the floor in the cipher once
      // every Slot is named (DungeonPuzzleSystem._checkPyramidComplete);
      // floorWriting is null until then.
      floorWord: PYRAMID_FLOOR_WORDS[zone] ?? null,
      floorWriting: null,
      // Only zones with real legendOfThree.js content are solvable; unauthored
      // zones get a dormant/inert pyramid (same shape as puzzles.js's
      // DORMANT_PUZZLE) rather than an instantly-"solved" or crashing floor.
      legendAuthored: !!legend,
      puzzleSolved: false,
    };
  }

  // Vault — terminal arena beyond the Pyramid, reached via
  // its North descent once the Legend of Three offering completes. The
  // dungeon boss layer's home: content here is owned by DungeonBossSystem
  // (per-zone spec), not by this generator — the floor itself is a bare
  // authored chamber with zero ambient enemies, no decor/tombs/skull rolls
  // (contrast every other numbered floor), because the boss encounter owns
  // everything the player sees and fights. `isVault` is the marker the boss
  // system and the gilded-companion trigger key off; `gildedTriggered`
  // guards that trigger so re-activating a cached floor doesn't re-fire it.
  _generateVault(ctx) {
    const { cols, rows, collisionMap, backgroundObjects } = this._buildScaffold({ useTemplate: false });

    // Entered via the Pyramid's North descent — up-stairs at the top of the
    // room (VAULT_STAIRS_UP_ROW, not the South footprint). Locked for the
    // whole encounter (mirrors the Trap Room's "all cleared" gate): the boss
    // body sits right on top of this point, and an unlocked ascend trigger here fired an unintended
    // mid-fight floor transition whenever a pull/knockback landed the player
    // on it (bug: player/boss ending up back in the Pyramid room). Unlocked
    // in DungeonBossSystem._defeat().
    const stairsUpObj = this._makeStairsUp(true, VAULT_STAIRS_UP_ROW, STAIRS_COL);
    backgroundObjects.push(stairsUpObj);

    // The sealed inner-vault door, set into the south wall behind the hoard.
    // It never opens, has no key, and is wired to nothing — a dead end by
    // design. South is the freedom axis, so the deepest room in the delve
    // ends on the suspicion that it is not actually the deepest room. Two
    // leaves so the seam shows; the seam is what makes it read as shut.
    const doorRow = rows - 1;
    const doorCol = Math.floor(cols / 2) - 1;
    backgroundObjects.push(
      new BackgroundObject('[', doorCol * GRID.CELL_SIZE, doorRow * GRID.CELL_SIZE),
      new BackgroundObject(']', (doorCol + 1) * GRID.CELL_SIZE, doorRow * GRID.CELL_SIZE),
    );

    return {
      type: 'DUNGEON_FLOOR',
      isVault: true,
      // Which Dungeon Boss this Vault holds, from the Dungeon Recipe (the
      // graph node's `boss`); DungeonBossSystem answers to it.
      boss: ctx.node?.boss ?? 'green',
      gridCols: cols, gridRows: rows, collisionMap, backgroundObjects, enemies: [],
      items: [], ingredients: [], npcs: [], doors: [], tombGhosts: [], spawnVents: [],
      viewport: this._makeViewport(cols, rows),
      exitRow: null, exitCol: null,
      stairsUpRow: VAULT_STAIRS_UP_ROW, stairsUpCol: STAIRS_COL, stairsUpObj, stairsUpLocked: true,
      ascendTo: this._ascendToFor(ctx),
      descents: this._makeGraphDescents(ctx, backgroundObjects), // none in any recipe yet — the delve ends here
      gildedTriggered: false,
    };
  }

  // ── Side rooms ──────────────────────────────────────────────────────────
  // Floors hung off a corridor or the Branch rather than on the way to the
  // Vault. Which floor each hangs off is the graph's call (ctx.upFrom), so
  // the generators never name their origin.

  // Trap Room — sealed enemy gauntlet. Exit stays locked until every enemy
  // is cleared (same "all-N-cleared" shape as MazeSystem._checkMazeCleared;
  // DungeonPuzzleSystem unlocks it), rewarding a tier-2 weapon on clear.
  // Reintroduces the pre-Whip-Trial trapRoom shape (see git history, commit
  // 4429455) now that 'trapRoom' names this room instead.
  generateTrapRoom(ctx) {
    const { depth, zone } = ctx;
    const { cols, rows, collisionMap, backgroundObjects, templateItems, pickOpenCell, spawnCells, spawnVents, fixtures } = this._buildScaffold({ depth, zone, kind: 'trapRoom', diagonals: ctx.diagonals, wantsTriggers: ctx.wantsTriggers });

    // Locked exit until every enemy is cleared — DungeonPuzzleSystem unlocks it.
    const stairsUpObj = this._makeStairsUp(true);
    backgroundObjects.push(stairsUpObj);

    const enemies = this._spawnEnemies(this._enemyCount('trapRoom', ctx), ctx.depth, zone,
      { collisionMap, backgroundObjects, pickOpenCell, rows, cols, spawnCells });

    // Reward must be reachable from the room's entry point (the up-stairs the
    // player spawns beside on descent into this side room) — templates are
    // free to wall off regions elsewhere, so a fixed (STAIRS_COL, SPINE_ROW)
    // coordinate could land inside a sealed pocket (e.g. a walled-off water
    // pool). Bug report: reward spawned unreachable in exactly that shape.
    const reachable = this._reachableCells(this._withSolidObjects(collisionMap, backgroundObjects),
      rows, cols, STAIRS_UP_ROW, STAIRS_COL);
    const rewardCell = this._pickReachableCell(
      reachable, collisionMap, backgroundObjects, getReservedFootprintCells(ctx.diagonals),
      6, rows - 5, 3, cols - 4, STAIRS_UP_ROW, STAIRS_COL
    );
    // Shares the Spawned Items list with the surface rooms (spawnedItems.js).
    const rewardPool = getDungeonRecipe(zone)?.trapRoomRewards ?? TRAP_ROOM_REWARD_POOL;
    const rewardChar = pickUnspawnedItem(this.game, rewardPool);
    markItemSpawned(this.game, rewardChar);
    const rewardItem = Object.assign(
      new Item(rewardChar, rewardCell.col * GRID.CELL_SIZE, rewardCell.row * GRID.CELL_SIZE),
      { hutPlane: true }
    );

    return {
      type: 'DUNGEON_FLOOR',
      gridCols: cols, gridRows: rows, collisionMap, backgroundObjects, enemies,
      items: [rewardItem, ...templateItems], ingredients: [], npcs: [], doors: [], tombGhosts: [], spawnVents,
      viewport: this._makeViewport(cols, rows),
      exitRow: null, exitCol: null,
      stairsUpRow: STAIRS_UP_ROW, stairsUpCol: STAIRS_COL, stairsUpObj, stairsUpLocked: true,
      ascendTo: this._ascendToFor(ctx),
      descents: [],
      ...fixtures,
    };
  }

  // Puzzle Room — generic template-driven puzzle side room, authored via
  // tools/dungeon-editor/'s Puzzle mode rather than hand-coded geometry
  // (contrast Trap Room above and Branch's own in-room switch puzzle in
  // _generateBranch, each a bespoke, fully hardcoded layout). A template
  // supplies its own wall/water/gap/exit layout, any number of
  // switches/panels, and optionally hook posts / torches / a weapon-tutorial
  // pedestal (dungeonPuzzleTemplates.js); this method just instantiates that
  // data as a live floor. Every named template (including the original Whip
  // Trial, now authored as whip_trial.json) is reachable this way, picked by
  // weighted random per dungeon visit — DungeonSystem.rollVisit writes the
  // pick onto the graph node (ctx.node.template).
  //
  // Exit unlock rule: every trigger in the template must be active at once
  // (DungeonPuzzleSystem._updatePuzzleRoom) — the generalized form of the
  // original Whip Trial's "both switches struck together" and Branch's
  // "both switches pressed together" rules, extended to any trigger count/mix.
  generatePuzzleRoom(ctx) {
    const { depth } = ctx;
    const templateName = ctx.node.template;
    const CS = GRID.CELL_SIZE;
    const { cols, rows, collisionMap, backgroundObjects } = this._buildScaffold({ useTemplate: false });

    applyPuzzleTemplateToCollisionMap(collisionMap, templateName);

    for (const { row, col } of getPuzzleTemplateWaterCells(templateName)) {
      if (collisionMap[row]?.[col]) continue;
      backgroundObjects.push(new BackgroundObject('~', col * CS, row * CS));
    }

    // Lava, Hammer Trial rocks and Deflectors, Gaps, triggers, hook posts
    // and torches — the fixtures every templated floor shares
    // (dungeonFixtures.js). Items the template authors land in `items`.
    const items = [];
    const { triggers, hookPosts, torches, gapCells } =
      placeTemplateFixtures(getPuzzleTemplate(templateName), { backgroundObjects, items });

    this._placeBombableWalls(backgroundObjects, getPuzzleTemplateBombableCells(templateName));
    this._placeLockBlocks(backgroundObjects, getPuzzleTemplateCellsWithGlyph(templateName, 'L'));
    this._placeShutters(backgroundObjects, getPuzzleTemplateCellsWithGlyph(templateName, 'S'));
    const spawnVents = this._placeSpawnVents(backgroundObjects, getPuzzleTemplateSpawners(templateName),
      depth, this.game.currentRoom?.zone || 'gray');

    const exitCell = getPuzzleTemplateExitCell(templateName);
    const exitRow = exitCell?.row ?? STAIRS_UP_ROW;
    const exitCol = exitCell?.col ?? STAIRS_COL;
    const stairsUpObj = new BackgroundObject('Ʌ', exitCol * CS, exitRow * CS);
    // Runtime softlock net ([softlock], #401): a Puzzle Room seals the player
    // in only when its template is proven solvable. One the Progression
    // Solver rejects never joins the random pool, but a CheatMenu warp by name
    // still reaches it — that copy leaves its way back open.
    const sealed = isPuzzleTemplateProven(templateName);
    paintStairsUpVisual(stairsUpObj, sealed);
    backgroundObjects.push(stairsUpObj);

    // Weapon-tutorial pedestal — opt-in per template (generalized from the
    // original Whip Trial's own hardcoded version): a real pickup-able
    // weapon flanked by grayed decorative recipe-ingredient chrome, drawn
    // directly by HutInteriorOverlay (not a BackgroundObject — '~' is real
    // interactive water in BACKGROUND_OBJECTS, so a decorative instance
    // would behave like actual water). leftX/centerX/rightX mirror
    // CraftingStation's shared-divider bracket technique (3 slots, 2-col
    // pitch — each slot is '[' + content + ']', and adjacent slots'
    // touching ']'+'[' land on the same column so the later draw wins,
    // reading as one continuous [x][x][x] frame), anchored on the marker's
    // own column so any template can place it anywhere.
    const pedestalMarker = getPuzzleTemplatePedestal(templateName);
    this._placeSimpleKeys(items, getPuzzleTemplateCellsWithGlyph(templateName, 'K'));
    let weaponPedestal = null;
    if (pedestalMarker) {
      // Character authored directly on the marker (dungeon editor's Pedestal
      // tool — free text, not a dropdown), resolved against recipes.js
      // rather than an id-indirection registry — see weaponTutorials.js.
      const tutorial = pickWeaponTutorial(pedestalMarker.weaponChar);
      if (tutorial) {
        const weaponItem = Object.assign(
          new Item(tutorial.weaponChar, pedestalMarker.col * CS, pedestalMarker.row * CS),
          { hutPlane: true }
        );
        items.push(weaponItem);
        weaponPedestal = {
          row: pedestalMarker.row, col: pedestalMarker.col,
          leftX: pedestalMarker.col - 3, centerX: pedestalMarker.col - 1, rightX: pedestalMarker.col + 1,
          // Uncraftable (found-only) weapon: no recipe, flank Slots stay empty.
          leftChar: tutorial.recipe?.left ?? null, rightChar: tutorial.recipe?.right ?? null,
        };
      } else {
        console.warn(`[DungeonFloorGenerator] puzzle template "${templateName}" has a pedestal with weaponChar "${pedestalMarker.weaponChar}" that isn't a weapon (or the Bomb) in ITEMS — skipping weapon grant.`);
      }
    }

    // Bomb Trial dais — the Bomb Bag the Trial awards, opposite the Bomb on
    // the pedestal (whose flank Slots teach the Bomb recipe).
    const dais = getPuzzleTemplateDais(templateName);
    if (dais) {
      items.push(Object.assign(new Item(BOMB_BAG_CHAR, dais.col * CS, dais.row * CS), { hutPlane: true }));
    }

    return {
      type: 'DUNGEON_FLOOR',
      // Which puzzle-pool template this room was built from.
      templateName,
      gridCols: cols, gridRows: rows, collisionMap, backgroundObjects, enemies: [],
      items, ingredients: [], npcs: [], doors: [], tombGhosts: [], spawnVents,
      viewport: this._makeViewport(cols, rows),
      exitRow: null, exitCol: null,
      stairsUpRow: exitRow, stairsUpCol: exitCol, stairsUpObj, stairsUpLocked: sealed,
      ascendTo: this._ascendToFor(ctx),
      descents: [],
      triggers, hookPosts, torches, weaponPedestal, gapCells, puzzleSolved: false,
      // Bomb Trial dais cell ({ row, col } or null) — holds the Bomb Bag.
      dais,
      // Set when a Bomb explodes on this floor; DungeonPuzzleSystem._restockBomb
      // consumes it by dropping a fresh Bomb on the pedestal.
      bombRestockPending: false,
    };
  }
}
