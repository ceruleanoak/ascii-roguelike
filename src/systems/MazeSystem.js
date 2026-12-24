import { placeCrackedWalls, checkCrackedWallHits, tickCrackedWalls } from './MazeCrackedWalls.js';
import { fireStrikesTorch } from './torchIgnition.js';
import { GRID } from '../game/GameConfig.js';
import { Ingredient } from '../entities/Ingredient.js';
import { Item } from '../entities/Item.js';
import { INGREDIENTS } from '../data/items.js';
import { coverFor } from '../data/cipher.js';
import { freezeSurfaceRoom, thawSurfaceRoom, isInteriorActive } from './PlaneSystem.js';
import { bfsPath } from './mazePath.js';
import { hasTorchLight, PLAYER_TORCH_LIGHT_RADIUS } from '../rendering/ui/torchLight.js';
import { MazeTrapSystem } from './MazeTrapSystem.js';

/**
 * MazeSystem — manages the Maze (M) room interior.
 *
 * A single continuous 19×19 cell DFS maze (9×9 logical cells with 1-cell walls).
 * At 16 px/cell this is 304×304 px, rendered as a PiP centered on the 480×480 canvas.
 *
 * Maze objects are placed at dead-end corridors (degree-1 nodes in the maze).
 * Each takes 3 hits to break, dropping the hidden ingredient beneath its cipher cover.
 * Those 3 hits are the tomb's ticks (its HP pips), and the blink warning spends
 * the same ticks — see below — so a tomb chipped and then left is closer to a ghost.
 *
 * Blink warning:
 *   - Nothing blinks until the first maze object is broken open — that
 *     disturbance is what summons the doom system.
 *   - One object at a time (the "candidate") blinks red — a visible on/off toggle.
 *   - Every 3 completed red blinks take one tick (1 HP), the same as a hit.
 *     When a blink takes the last tick, the candidate converts into a ghost:
 *     an untouched tomb holds out for 9 blinks, one already hit twice for 3.
 *   - Breaking the candidate before then cancels the threat; a 5 s
 *     cooldown follows before a different surviving object becomes the candidate.
 *   - Once 2 ghosts have spawned this way ("doom"), every surviving object blinks
 *     simultaneously with no cooldown/candidate gating.
 *   - Clearing every object AND collecting every dropped ingredient without ever
 *     spawning a ghost grants Spectacles at the maze center.
 *
 * Ghosts (U+2689 '⚉'):
 *   - Immune to all damage; no knockback on player contact.
 *   - 1 damage per 0.75 s touch.
 *   - Pac-man style pathing toward the player; always blocked by walls.
 *   - Torch light destroys them: a Ghost that drifts inside the player's own
 *     light (a carried Torch, or a Fire Berry's glow — hasTorchLight) or a lit
 *     Maze Torch's light is gone for good. A ghost already spawned still counts
 *     toward doom and still forfeits the Spectacles.
 *
 * Maze Torches (5 per maze, distributed at non-dead-end cells):
 *   - Lit by striking one with a fire attack (torchIgnition.js) — permanent once lit.
 *   - Torch light shields tombs: a tomb inside any light (a lit Maze Torch's,
 *     or the player's own — carried Torch or Fire Berry) loses no ticks to the
 *     blink. It is never chosen as the candidate, a candidate the light reaches
 *     is defused, and in doom mode it stops blinking until the light moves off.
 *   - Once all 5 are lit, every tomb's blink persists 3x as long (same
 *     flicker cadence, 3x the completed blinks per tick) before conversion.
 *   - Ghosts destroy any unlit torch they touch (a lit one's light destroys
 *     them first) — snuffed out for the rest of the
 *     run, losing its shielding/all-lit contribution. So does the flood
 *     (deep water destroys torches).
 *
 * Cracked Walls (1–2 per maze, MazeCrackedWalls.js): wall cells between two
 * far-apart corridors that any hammer's hit breaks open — a shortcut.
 *
 * Shared lists: mazeInterior.backgroundObjects and mazeInterior.enemies are
 * what InteriorManager.activeBackgroundObjects()/activeEnemies() return while
 * the player is inside, so the flood's deep water and the Maze Rats run
 * through the shared physics, combat and enemy pipelines. Ghosts stay
 * MazeSystem's own (mazeInterior.ghosts), ticked here.
 *
 * Deep Maze traps (zone Depth ≥ 6): the Wellspring and its Torch, Flood
 * Panels and the flood, Rat Nests and their Maze Rats — seeded and ticked by
 * MazeTrapSystem (this.trapSystem), with state on the mazeInterior.
 *
 * Re-entry: once the player exits the maze door is permanently sealed.
 */

// ─── Constants ───────────────────────────────────────────────────────────────

const LOGICAL_SIZE = 9;                              // 9×9 logical maze cells
const PHYS         = LOGICAL_SIZE * 2 + 1;           // 19×19 physical grid
const CS           = GRID.CELL_SIZE;                 // 16 px per cell
const MAZE_CENTER_CELL = Math.floor(LOGICAL_SIZE / 2) * 2 + 1; // logical-center room cell (phys coords)

/** Maze-local pixel center of the cell where the Spectacles appear (the Compass needle's Maze target). */
export function mazeCenterPosition() {
  return { x: MAZE_CENTER_CELL * CS + CS / 2, y: MAZE_CENTER_CELL * CS + CS / 2 };
}

// Proximity radius for exterior door interaction (px from door center)
const DOOR_INTERACT_RADIUS = CS * 2;

const GHOST_CHAR           = '⚉';  // U+2689
const GHOST_COLOR          = '#9988cc';
const GHOST_SPEED          = 35;   // px/s
const GHOST_DAMAGE         = 1;
const GHOST_DAMAGE_INTERVAL = 0.75; // s between damage ticks

const BLINK_INTERVAL  = 0.4; // s per on/off toggle
const BLINKS_PER_TICK = 3;   // completed red on-blinks that take one tick (1 HP) off a tomb
const BLINK_COOLDOWN  = 5.0; // s pause before the next single candidate blinks
const DOOM_THRESHOLD  = 2;   // ghosts spawned before all-remaining-blink mode

export const TORCH_COUNT           = 5;
export const TORCH_LIGHT_RADIUS    = CS * 3.5;   // "decent sized radius" of a lit torch's glow
const TORCH_LIGHT_RIM = 1.35; // × a light's radius: the rim band, where a Flood Panel half-shows
const GHOST_TORCH_DESTROY_RADIUS = CS * 1.0; // ghost proximity that destroys a torch
export const TORCH_ALPHA_HIGH      = 0.3;
export const TORCH_ALPHA_LOW       = 0.1;
export const TORCH_PULSE_SPEED     = 2.0;        // rad/s
export const TORCH_LIT_COLOR       = '#ffaa33';
export const TORCH_UNLIT_COLOR     = '#664422';
const DISTURBED_BLINKS_MULT = 3;          // blink duration multiplier once all torches lit — same flicker cadence, 3x more blinks per tick

// Maze object cover color — actual cover glyph is derived from the hidden
// ingredient via the cipher (see coverFor). Each cover taught is a cipher
// pairing learned.
const OBJ_COLOR  = '#9977aa';

// Maze loot table — each entry has a baseWeight (at depth 0) and a depthBonus
// added per zone-depth level.  Commons stay flat so basic ingredients are always
// reliably available; uncommons grow steadily; gems start at zero and only
// appear once the player has gone deep enough to earn the risk vs. reward.
//
// Effective weight at depth d: max(0, baseWeight + d * depthBonus)
const MAZE_LOOT_TABLE = [
  // ── Common ──────────────────────────────────────────────────────────────────
  { char: 'c', baseWeight: 18, depthBonus: 0.0 }, // Coin
  { char: 'b', baseWeight: 16, depthBonus: 0.0 }, // Bone
  { char: 'd', baseWeight: 14, depthBonus: 0.0 }, // Dust
  { char: 'a', baseWeight: 14, depthBonus: 0.0 }, // Ash
  { char: 'l', baseWeight: 14, depthBonus: 0.0 }, // Leaf
  { char: 'r', baseWeight: 12, depthBonus: 0.0 }, // Root
  { char: 'h', baseWeight: 12, depthBonus: 0.0 }, // Herb
  { char: 'f', baseWeight: 10, depthBonus: 0.0 }, // Fur
  { char: 't', baseWeight: 10, depthBonus: 0.0 }, // Teeth
  { char: 'm', baseWeight: 10, depthBonus: 0.0 }, // Meat
  { char: '0', baseWeight:  8, depthBonus: 0.0 }, // Rock
  { char: 'g', baseWeight: 12, depthBonus: 0.0 }, // Goo

  // ── Uncommon ─────────────────────────────────────────────────────────────────
  { char: 'w', baseWeight:  5, depthBonus: 0.8 }, // Wing
  { char: 'e', baseWeight:  4, depthBonus: 0.8 }, // Eye
  { char: 'k', baseWeight:  4, depthBonus: 0.8 }, // Silk
  { char: 'v', baseWeight:  4, depthBonus: 0.8 }, // Venom
  { char: 'F', baseWeight:  3, depthBonus: 1.0 }, // Fire Essence
  { char: 'M', baseWeight:  3, depthBonus: 1.0 }, // Metal
  { char: 'j', baseWeight:  3, depthBonus: 1.0 }, // Jaw
  { char: 'i', baseWeight:  3, depthBonus: 1.0 }, // Ice

  // ── Rare (gemstones) ─────────────────────────────────────────────────────────
  // Zero at depth 0 — only appear once you've gone deep enough.
  { char: '◇', baseWeight:  0, depthBonus: 1.5 }, // Topaz
  { char: '⬥', baseWeight:  0, depthBonus: 1.5 }, // Garnet
  { char: '⬦', baseWeight:  0, depthBonus: 1.5 }, // Emerald
  { char: '⧫', baseWeight:  0, depthBonus: 1.2 }, // Diamond
  { char: '◈', baseWeight:  0, depthBonus: 1.8 }, // Ruby  — "ruby is the stone of flame"
  { char: '⬨', baseWeight:  0, depthBonus: 1.5 }, // Sapphire
  { char: '⬧', baseWeight:  0, depthBonus: 1.2 }, // Onyx
  { char: 's', baseWeight:  0, depthBonus: 1.0 }, // Scale — epic elsewhere, so deep-only here too
];

// ─── MazeObject ────────────────────────────────────────────────────────────

class MazeObject {
  constructor(char, col, row, hiddenChar) {
    this.char       = char;
    this.color      = OBJ_COLOR;
    this.col        = col;
    this.row        = row;
    this.position   = { x: col * CS, y: row * CS };
    this.hp         = 3;
    this.maxHp      = 3;
    this.hiddenChar = hiddenChar;
    this.destroyed  = false;
    this.hitFlash   = 0;     // white flash (s) when struck
    this.hitCooldown = 0;    // prevent same-attack double-hit
    this.blinking   = false; // true while this object is the blink candidate
    this.blinkOn    = false; // current on/off toggle state
    this.blinkTimer = 0;     // s until next toggle
    this.blinkCount = 0;     // completed on-blinks toward the next tick (0..BLINKS_PER_TICK)
  }
}

// ─── MazeGhost ─────────────────────────────────────────────────────────────

class MazeGhost {
  constructor(x, y) {
    this.char           = GHOST_CHAR;
    this.color          = GHOST_COLOR;
    // Read by deathCauseOf() — a Ghost kill is credited on the tombstone.
    this.name           = 'Ghost';
    this.description    = 'Cannot be fought. Hurts on touch.';
    this.position       = { x, y };
    this.speed          = GHOST_SPEED;
    this.damageCooldown = 0;
    // Immune — absorbs all weapon hits silently
    this.hp             = Infinity;
    this.takeDamage     = () => 0;
  }
}

// ─── MazeTorch ─────────────────────────────────────────────────────────────

class MazeTorch {
  constructor(col, row) {
    this.char       = '!';           // ASCII, per background-object char rule (flame-over-post)
    this.col        = col;
    this.row        = row;
    this.position   = { x: col * CS, y: row * CS };
    this.lit        = false;
    this.pulseTimer = 0;
    this.destroyed  = false;
  }
}

// ─── MazeSystem ───────────────────────────────────────────────────────────

export class MazeSystem {
  constructor(game) {
    this.game = game;
    // Deep-Maze traps: Wellspring, Flood Panels, Rat Nests.
    this.trapSystem = new MazeTrapSystem(game);
  }

  // ─── Interior Generation ─────────────────────────────────────────────────

  generateMazeInterior() {
    // All solid to start
    const collisionMap = Array.from({ length: PHYS }, () => new Array(PHYS).fill(true));

    // DFS maze — carve logical cells and passages
    const visited = Array.from({ length: LOGICAL_SIZE }, () => new Array(LOGICAL_SIZE).fill(false));
    const degrees = Array.from({ length: LOGICAL_SIZE }, () => new Array(LOGICAL_SIZE).fill(0));

    const physR = (lr) => lr * 2 + 1;
    const physC = (lc) => lc * 2 + 1;

    const carve = (lr, lc) => {
      visited[lr][lc] = true;
      collisionMap[physR(lr)][physC(lc)] = false; // open the room cell

      const dirs = [[-1,0],[1,0],[0,-1],[0,1]].sort(() => Math.random() - 0.5);
      for (const [dr, dc] of dirs) {
        const nr = lr + dr, nc = lc + dc;
        if (nr < 0 || nr >= LOGICAL_SIZE || nc < 0 || nc >= LOGICAL_SIZE) continue;
        if (visited[nr][nc]) continue;
        // Carve wall between current and neighbor
        collisionMap[physR(lr) + dr][physC(lc) + dc] = false;
        degrees[lr][lc]++;
        degrees[nr][nc]++;
        carve(nr, nc);
      }
    };
    carve(0, 0);

    // Logical column of the entrance cell on the bottom row: the centre,
    // matching the exterior's centred south door.
    const ENTRY_LC = Math.floor(LOGICAL_SIZE / 2);

    // Place maze objects at dead-end logical cells (degree 1)
    const mazeObjects = [];
    const depth = this.game.getCurrentZoneDepth?.() ?? 0;
    for (let lr = 0; lr < LOGICAL_SIZE; lr++) {
      for (let lc = 0; lc < LOGICAL_SIZE; lc++) {
        if (degrees[lr][lc] !== 1) continue; // only dead ends
        // The entrance cell (bottom row, ENTRY_LC) stays clear: the player spawns on it
        if (lr === LOGICAL_SIZE - 1 && lc === ENTRY_LC) continue;
        const hidden = this._weightedLootPick(depth);
        const char   = coverFor(hidden);
        mazeObjects.push(new MazeObject(char, physC(lc), physR(lr), hidden));
        // Object is solid — player must hit it, not walk through it
        collisionMap[physR(lr)][physC(lc)] = true;
      }
    }

    // 1–2 Cracked Walls: hammer shortcuts between far-apart corridors
    // (MazeCrackedWalls). Placed before the torches and tombs claim nothing
    // they need — they sit in wall cells, which neither uses.
    const crackedWalls = placeCrackedWalls(collisionMap, degrees, LOGICAL_SIZE);

    // Place 5 Maze Torches at non-dead-end cells, spread across the maze —
    // one per corner region plus the center, nearest available cell to each anchor.
    const torches = [];
    const torchAnchors = [
      [1, 1], [1, LOGICAL_SIZE - 2],
      [Math.floor(LOGICAL_SIZE / 2), Math.floor(LOGICAL_SIZE / 2)],
      [LOGICAL_SIZE - 2, 1], [LOGICAL_SIZE - 2, LOGICAL_SIZE - 2],
    ];
    const usedTorchCells = new Set();
    for (const [alr, alc] of torchAnchors) {
      let best = null, bestDist = Infinity;
      for (let lr = 0; lr < LOGICAL_SIZE; lr++) {
        for (let lc = 0; lc < LOGICAL_SIZE; lc++) {
          if (degrees[lr][lc] === 1) continue; // leave dead ends to the tombs
          const key = `${lr},${lc}`;
          if (usedTorchCells.has(key)) continue;
          const dist = (lr - alr) ** 2 + (lc - alc) ** 2;
          if (dist < bestDist) { bestDist = dist; best = { lr, lc, key }; }
        }
      }
      if (best) {
        usedTorchCells.add(best.key);
        torches.push(new MazeTorch(physC(best.lc), physR(best.lr)));
      }
    }

    // Exit/entrance: bottom-row centre cell, under the exterior's centred
    // south door (RoomGenerator puts the ∩ at centerCol), so walking in
    // through the door lands you where the door is.
    const exitRow = physR(LOGICAL_SIZE - 1); // 17
    const exitCol = physC(ENTRY_LC);         // 9
    // Open the south-side border cell so the player can step out
    collisionMap[PHYS - 1][exitCol] = false; // row 18, the outer wall
    // Also open the room cell itself
    collisionMap[exitRow][exitCol] = false;

    // Spawn on the entrance cell itself, the one cell guaranteed open: the cell
    // north of it is a wall unless the generator carved that link. The exit
    // fires only past it, on the outer wall row (checkInteriorExit).
    const spawnPoint = { x: exitCol * CS, y: exitRow * CS };

    return {
      gridCols: PHYS,
      gridRows: PHYS,
      collisionMap,
      mazeObjects,
      torches,
      crackedWalls,         // CrackedWall[] — hammer shortcuts (MazeCrackedWalls)
      ghosts: [],
      // Shared-pipeline lists: deep-water tiles and other BackgroundObjects,
      // and standard Enemies (Maze Rats). InteriorManager.activeBackgroundObjects()
      // / activeEnemies() return these while the player is in the Maze, so
      // physics, drowning, combat and EnemyUpdateSystem run on them as on any layer.
      backgroundObjects: [],
      enemies: [],
      wellspring: null,     // { col, row } at depth ≥ 6 (MazeTrapSystem.seed), else null
      floodPanels: [],      // FloodPanel[] (MazeTrapSystem)
      flood: null,          // { open, rate, progress, next, order } once seeded
      ratNests: [],         // RatNest[] (MazeTrapSystem)
      ratCollisionMap: null, // collisionMap with standing Rat Nests opened — the Maze Rats' map
      trapDepth: 0,         // zone depth the traps were seeded at — the Maze Rats' depth
      spawnCount: 0,        // cumulative ghosts spawned via blink expiry
      blinkCooldown: 0,     // s before the next single candidate may blink
      disturbed: false,     // true once the first object is broken open — arms the blink system
      doomMode: false,      // spawnCount >= DOOM_THRESHOLD: all survivors blink
      spectaclesGranted: false,
      exitsSealed: false,
      exitRow: PHYS - 1, // outer south wall row (player steps here to exit)
      exitCol,
      spawnPoint,
    };
  }

  _weightedLootPick(depth) {
    let total = 0;
    for (const entry of MAZE_LOOT_TABLE) {
      total += Math.max(0, entry.baseWeight + depth * entry.depthBonus);
    }
    let roll = Math.random() * total;
    for (const entry of MAZE_LOOT_TABLE) {
      const w = Math.max(0, entry.baseWeight + depth * entry.depthBonus);
      roll -= w;
      if (roll <= 0) return entry.char;
    }
    return MAZE_LOOT_TABLE[0].char;
  }

  // ─── Entry / Exit ────────────────────────────────────────────────────────

  /** Returns true if player is close enough to the exterior maze door to interact. */
  nearExteriorDoor() {
    const { game } = this;
    if (!game.player || isInteriorActive(game)) return false;
    if (!game.currentRoom?.maze) return false;
    if (game.currentRoom.maze.sealed) return false;
    if ((game.player._mazeEntryCooldown ?? 0) > 0) return false;
    const { doorPosition } = game.currentRoom.maze;
    if (!doorPosition) return false;
    return this._nearCell(game.player, doorPosition.col * CS, doorPosition.row * CS);
  }

  /** The exterior maze door's cell while it can be entered (ignores distance), else null. */
  exteriorDoorCell() {
    const { game } = this;
    const maze = game.currentRoom?.maze;
    if (!game.player || isInteriorActive(game) || !maze || maze.sealed) return null;
    return maze.doorPosition ?? null;
  }

  /** Go in through the maze door (ENTERMAZE's arrival; SPACE uses the same path). */
  enterMaze() {
    if (this.exteriorDoorCell()) this._enterMaze();
  }

  /** Leave by the maze's south exit unless it is sealed (EXITMAZE's arrival). */
  exitMaze() {
    const { game } = this;
    if (game.player?.inMaze && game.mazeInterior && !game.mazeInterior.exitsSealed) this._exitMaze();
  }

  _enterMaze() {
    const { game } = this;
    game.player.mazeExitPosition = { x: game.player.position.x, y: game.player.position.y };
    game.mazeInterior = this.generateMazeInterior();
    game.currentRoom.maze.interiorGenerated = true;
    game.compassSystem.onMazeEntered();

    game.player.setCollisionMap(game.mazeInterior.collisionMap);
    game.player.position.x = game.mazeInterior.spawnPoint.x;
    game.player.position.y = game.mazeInterior.spawnPoint.y;
    game.player.inMaze = true;
    freezeSurfaceRoom(game);
    this.trapSystem.seed(game.mazeInterior, game.getCurrentZoneDepth?.() ?? 0);

    // Bring the camp companion (if any) along, onto the maze's collision map —
    // left behind it kept following the player's maze coordinates across the
    // surface room and wedged itself inside the maze structure. Snapped onto
    // the player's own cell (offset 0): the cells beside the entrance are walls.
    game.campNPCSystem?.snapCompanionToPlayer?.(0);
    if (game.companion) game.companion.collisionMap = game.mazeInterior.collisionMap;
    game.renderer.backgroundDirty = true;

    // Maze music override: the mono maze track fills both dual-layer slots
    // with the bassline layer muted, mirroring the cyan/green zone pattern.
    if (game.audioSystem.isZoneMusicActive()) {
      const base = import.meta.env.BASE_URL;
      const mazeTrack = `${base}assets/audio/maze.mp3`;
      game.audioSystem.switchMusic(mazeTrack, mazeTrack)
        .then(() => game.audioSystem.setLayer2Enabled(false));
    }
  }

  checkInteriorExit() {
    const { game } = this;
    if (!game.player?.inMaze || !game.mazeInterior) return;
    const mi = game.mazeInterior;
    if (mi.exitsSealed) return;

    // Player exits when they walk off the bottom of the maze
    if (game.player.position.y >= mi.exitRow * CS) {
      this._exitMaze();
    }
  }

  _exitMaze() {
    const { game } = this;

    if (game.player.mazeExitPosition) {
      game.player.position.x = game.player.mazeExitPosition.x;
      game.player.position.y = game.player.mazeExitPosition.y;
    }
    game.player._mazeEntryCooldown = 0.5;

    if (game.currentRoom?.collisionMap) {
      game.player.setCollisionMap(game.currentRoom.collisionMap);
    }

    if (game.currentRoom?.maze) {
      game.currentRoom.maze.sealed = true;
      const { doorPosition } = game.currentRoom.maze;
      // Close the gap in the room collision map
      if (game.currentRoom.collisionMap) {
        game.currentRoom.collisionMap[doorPosition.row][doorPosition.col] = true;
      }
      // Replace door glyph '∩' with wall '≡'
      const doorPx = doorPosition.col * CS;
      const doorPy = doorPosition.row * CS;
      const doorObj = game.backgroundObjects?.find(
        o => o.char === '∩' && o.position.x === doorPx && o.position.y === doorPy
      );
      if (doorObj) { doorObj.char = '≡'; doorObj.color = '#888888'; }
    }

    game.player.inMaze = false;
    game.player.hookedByTongue = null;
    game.player.hookedByWhip = null;
    thawSurfaceRoom(game);

    // Bring the companion back outside onto the player's (known-walkable) exit
    // cell and the surface collision map — the cell beside it may be the maze
    // structure's own wall.
    game.campNPCSystem?.snapCompanionToPlayer?.(0);
    if (game.companion && game.currentRoom?.collisionMap) {
      game.companion.collisionMap = game.currentRoom.collisionMap;
    }

    // Maze enemies leave the physics roster with the Maze (as exitFloor does
    // for a floor's), and drop their unconsumed tick cache (bug #92).
    for (const enemy of game.mazeInterior?.enemies ?? []) {
      game.physicsSystem.removeEntity(enemy);
      enemy._frameUpdateResult = null;
    }

    // Drop maze-plane loot (abandoned on exit)
    game.ingredients = game.ingredients.filter(i => !i.mazePlane);
    game.items       = game.items.filter(i => !i.mazePlane);

    game.mazeInterior = null;
    game.renderer.backgroundDirty = true;

    // Restore the zone's normal music. Forced because currentMusicZone was
    // never touched by the maze override above.
    game.audioSystem.switchZoneMusic(game.currentRoom?.zone || 'green', import.meta.env.BASE_URL, true);
  }

  // ─── Update Loop ─────────────────────────────────────────────────────────

  update(dt) {
    const { game } = this;
    if (!game.player) return;

    if ((game.player._mazeEntryCooldown ?? 0) > 0) {
      game.player._mazeEntryCooldown -= dt;
    }

    if (!game.player.inMaze || !game.mazeInterior) {
      return;
    }

    game.compassSystem.updateMaze();

    const mi = game.mazeInterior;

    // Hit detection: player attacks vs maze objects
    this._checkObjectHits(mi);
    checkCrackedWallHits(game, mi);
    tickCrackedWalls(mi, dt);

    // Per-object flash/cooldown
    for (const obj of mi.mazeObjects) {
      if (obj.hitFlash    > 0) obj.hitFlash    -= dt;
      if (obj.hitCooldown > 0) obj.hitCooldown -= dt;
    }

    // Maze Torches: pulse while lit; ignite when a fire attack strikes one
    for (const torch of mi.torches) {
      if (torch.destroyed) continue;
      torch.pulseTimer += dt;
      if (torch.lit) continue;
      if (fireStrikesTorch(game.combatSystem, torch)) torch.lit = true;
    }

    // Torch light destroys Ghosts. Run before the torch-snuff check so a lit
    // torch's light (wider than a ghost's touch) is what wins.
    this._banishLitGhosts(mi);

    // Ghosts destroy any torch they touch — snuffs it out and removes its
    // shielding/slowdown contribution for good.
    for (const ghost of mi.ghosts) {
      for (const torch of mi.torches) {
        if (torch.destroyed) continue;
        if (this._within(ghost.position, torch.position, GHOST_TORCH_DESTROY_RADIUS)) {
          torch.destroyed = true;
          torch.lit = false;
        }
      }
    }

    // Deep-Maze traps: Flood Panels and the flood (MazeTrapSystem).
    this.trapSystem.update(mi, dt);

    // Blink candidate selection (single-candidate mode only — doom mode keeps
    // every survivor blinking continuously, set once on doom entry). Nothing
    // blinks until the first object is broken open — that disturbance is what
    // summons the doom system.
    if (mi.disturbed && !mi.doomMode) {
      if (mi.blinkCooldown > 0) {
        mi.blinkCooldown -= dt;
      } else if (!mi.mazeObjects.some(o => o.blinking)) {
        this._selectBlinkCandidate(mi);
      }
    }
    // Doom mode: every survivor out of the light blinks. One the light let go
    // of (the player walked on with a Torch) starts again from a fresh count.
    if (mi.doomMode) {
      for (const obj of mi.mazeObjects) {
        if (!obj.destroyed && !obj.blinking && !this._inTorchLight(obj, mi)) this._armBlink(obj);
      }
    }

    // Tick every currently-blinking object toward ghost conversion
    const activeTorches = mi.torches.filter(t => !t.destroyed);
    const allTorchesLit = activeTorches.length > 0 && activeTorches.every(t => t.lit);
    for (const obj of mi.mazeObjects) {
      if (obj.destroyed || !obj.blinking) continue;
      this._tickBlink(obj, mi, dt, allTorchesLit);
    }

    // Win condition: every object destroyed, every dropped ingredient/item
    // actually collected, and no ghost ever spawned → grant Spectacles
    this._checkMazeCleared(mi);

    // Ghost AI
    for (const ghost of mi.ghosts) {
      this._updateGhost(ghost, dt, mi);
    }

    // Ghost contact damage (no knockback)
    this._checkGhostDamage(mi, dt);

    this.checkInteriorExit();
  }

  // ─── Object Hits ─────────────────────────────────────────────────────────

  _checkObjectHits(mi) {
    const { game } = this;
    const melee = game.combatSystem.getMeleeAttacks();
    const projs = game.combatSystem.getProjectiles();

    for (const obj of mi.mazeObjects) {
      if (obj.destroyed || obj.hitCooldown > 0) continue;

      const ox = obj.position.x + CS / 2;
      const oy = obj.position.y + CS / 2;
      let hit = false;

      for (const atk of melee) {
        // The Punch never chips a tomb: it is only ever thrown at open
        // ground, and SPACE beside a tomb chips it through handleSpacePress
        // instead. Letting it land here made one SPACE-mash both interact
        // and punch the same tomb.
        if (atk.isPunch) continue;
        const r = (atk.radius || CS) + CS * 0.6;
        if ((atk.position.x + CS / 2 - ox) ** 2 + (atk.position.y + CS / 2 - oy) ** 2 < r * r) {
          hit = true; break;
        }
      }
      if (!hit) {
        for (const proj of projs) {
          if ((proj.position.x + CS / 2 - ox) ** 2 + (proj.position.y + CS / 2 - oy) ** 2 < (CS * 1.2) ** 2) {
            hit = true; break;
          }
        }
      }

      if (hit) {
        obj.hp--;
        obj.hitFlash    = 0.12;
        obj.hitCooldown = 0.2;
        this.game.audioSystem?.playSFX('hit');
        if (obj.hp <= 0) this._destroyObject(obj, mi);
      }
    }
  }

  _destroyObject(obj, mi) {
    const { game } = this;
    obj.destroyed = true;
    mi.disturbed = true; // breaking any tomb arms the blink/doom system
    mi.collisionMap[obj.row][obj.col] = false; // clear solid cell

    // Breaking the blink candidate defuses it — no ghost. Outside doom mode,
    // pause before a different survivor picks up the warning.
    if (obj.blinking) {
      obj.blinking = false;
      if (!mi.doomMode) mi.blinkCooldown = BLINK_COOLDOWN;
    }

    // Drop hidden ingredient
    if (INGREDIENTS[obj.hiddenChar]) {
      const ing = new Ingredient(obj.hiddenChar, obj.position.x, obj.position.y);
      ing.mazePlane = true;
      game.ingredients.push(ing);
      game.physicsSystem.addEntity(ing);
    }
  }

  // ─── Blink / Ghost Conversion ────────────────────────────────────────────

  _selectBlinkCandidate(mi) {
    const alive = mi.mazeObjects.filter(o => !o.destroyed && !this._inTorchLight(o, mi));
    if (alive.length === 0) return;
    this._armBlink(alive[Math.floor(Math.random() * alive.length)]);
  }

  _armBlink(obj) {
    obj.blinking   = true;
    obj.blinkOn    = false;
    obj.blinkTimer = BLINK_INTERVAL;
    obj.blinkCount = 0;
  }

  _tickBlink(obj, mi, dt, allTorchesLit) {
    // A tomb in torch light is defused mid-blink — no tick, no ghost.
    if (this._inTorchLight(obj, mi)) {
      obj.blinking  = false;
      obj.blinkOn   = false;
      obj.blinkCount = 0;
      return;
    }
    obj.blinkTimer -= dt;
    if (obj.blinkTimer > 0) return;
    obj.blinkTimer = BLINK_INTERVAL;
    obj.blinkOn = !obj.blinkOn;
    if (!obj.blinkOn) return;
    obj.blinkCount++;
    const blinksPerTick = allTorchesLit ? BLINKS_PER_TICK * DISTURBED_BLINKS_MULT : BLINKS_PER_TICK;
    if (obj.blinkCount < blinksPerTick) return;
    // The blink spends a tick, exactly as a hit would — so every hit the
    // player lands and walks away from shortens the warning.
    obj.blinkCount = 0;
    obj.hp--;
    if (obj.hp <= 0) this._convertToGhost(obj, mi);
  }

  _convertToGhost(obj, mi) {
    obj.destroyed = true;
    obj.blinking  = false;
    mi.collisionMap[obj.row][obj.col] = false;
    mi.ghosts.push(new MazeGhost(obj.position.x, obj.position.y));
    mi.spawnCount++;
    this.game.audioSystem?.playSFX('ghost_spawn');

    if (!mi.doomMode && mi.spawnCount >= DOOM_THRESHOLD) {
      mi.doomMode = true;
      mi.blinkCooldown = 0;
      // Every surviving object now blinks simultaneously — no more cooldown gating,
      // except tombs in torch light, which stay immune.
      for (const survivor of mi.mazeObjects) {
        if (survivor.destroyed || this._inTorchLight(survivor, mi)) continue;
        this._armBlink(survivor);
      }
    }
  }

  // ─── Win Condition ───────────────────────────────────────────────────────

  _checkMazeCleared(mi) {
    const { game } = this;
    if (mi.spectaclesGranted || mi.spawnCount !== 0) return;
    if (game.spectaclesObtainedThisRun) return;
    if (!mi.mazeObjects.every(o => o.destroyed)) return;
    if (game.ingredients.some(i => i.mazePlane)) return;
    if (game.items.some(i => i.mazePlane && !i.wellspringTorch)) return;

    mi.spectaclesGranted = true;
    game.spectaclesObtainedThisRun = true;

    const x = MAZE_CENTER_CELL * CS;
    const y = MAZE_CENTER_CELL * CS;
    const glasses = new Item('⊙', x, y);
    glasses.mazePlane = true;
    game.items.push(glasses);
    game.physicsSystem.addEntity(glasses);
  }

  // ─── Space Interaction ───────────────────────────────────────────────────

  /**
   * SPACE near exterior maze door: enter the maze.
   * SPACE inside maze: directly damage the nearest adjacent maze object.
   * Returns true if handled (prevents default SPACE weapon-attack behavior).
   */
  handleSpacePress() {
    const { game } = this;

    // Exterior entry
    if (!game.player?.inMaze && this.nearExteriorDoor()) {
      this._enterMaze();
      return true;
    }

    if (!game.player?.inMaze || !game.mazeInterior) return false;

    const mi = game.mazeInterior;
    const px = game.player.position.x + CS / 2;
    const py = game.player.position.y + CS / 2;

    let closest = null;
    let closestDist = Infinity;

    for (const obj of mi.mazeObjects) {
      if (obj.destroyed) continue;
      const ox = obj.position.x + CS / 2;
      const oy = obj.position.y + CS / 2;
      const dist = Math.sqrt((ox - px) ** 2 + (oy - py) ** 2);
      if (dist < CS * 1.5 && dist < closestDist) {
        closest = obj;
        closestDist = dist;
      }
    }

    // A standing Rat Nest is chipped the same way, and the closer of the two wins.
    for (const nest of this.trapSystem.nestsInReach(mi, px, py, CS * 1.5)) {
      const dist = Math.hypot(nest.col * CS + CS / 2 - px, nest.row * CS + CS / 2 - py);
      if (dist < closestDist) {
        closest = nest;
        closestDist = dist;
      }
    }

    if (!closest) return false;
    // A tomb in reach owns SPACE even while it is still recovering from the
    // last hit: the press is consumed without a chip rather than falling
    // through to the unarmed Punch (interaction always wins over a Punch).
    if (closest.hitCooldown > 0) return true;

    if (mi.ratNests.includes(closest)) {
      this.trapSystem.hitRatNest(mi, closest);
      return true;
    }
    closest.hp--;
    closest.hitFlash = 0.12;
    closest.hitCooldown = 0.2;
    game.audioSystem?.playSFX('hit');
    if (closest.hp <= 0) this._destroyObject(closest, mi);
    return true;
  }

  // ─── Ghost AI ────────────────────────────────────────────────────────────

  _updateGhost(ghost, dt, mi) {
    const { game } = this;
    if (!game.player) return;

    const dx = game.player.position.x - ghost.position.x;
    const dy = game.player.position.y - ghost.position.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 1) return;

    // Pac-man style: commit to a target cell, only choose next direction on arrival
    if (!ghost._targetCell) {
      const gc = Math.floor(ghost.position.x / CS);
      const gr = Math.floor(ghost.position.y / CS);
      ghost._targetCell = { col: gc, row: gr };
      this._chooseGhostNextCell(ghost, mi);
    }

    const tx = ghost._targetCell.col * CS;
    const ty = ghost._targetCell.row * CS;
    const tdx = tx - ghost.position.x;
    const tdy = ty - ghost.position.y;
    const tdist = Math.sqrt(tdx * tdx + tdy * tdy);

    if (tdist < 2) {
      // Arrived at cell: snap and pick next target
      ghost.position.x = tx;
      ghost.position.y = ty;
      this._chooseGhostNextCell(ghost, mi);
    } else {
      const nx = ghost.position.x + (tdx / tdist) * ghost.speed * dt;
      const ny = ghost.position.y + (tdy / tdist) * ghost.speed * dt;
      if (!this._ghostCollides(nx, ny, mi)) {
        ghost.position.x = nx;
        ghost.position.y = ny;
      }
    }
  }

  _chooseGhostNextCell(ghost, mi) {
    const { game } = this;
    if (!game.player) return;
    const col = ghost._targetCell.col;
    const row = ghost._targetCell.row;
    const pc = Math.floor(game.player.position.x / CS);
    const pr = Math.floor(game.player.position.y / CS);
    const path = bfsPath(mi.collisionMap, col, row, pc, pr);
    if (path && path.length > 0) {
      ghost._targetCell = path[0];
    }
    // If no path (player at same cell), stay put until next arrival
  }

  _ghostCollides(x, y, mi) {
    const hw = CS * 0.3;
    for (const { cx, cy } of [
      { cx: x + hw,      cy: y + hw      },
      { cx: x + CS - hw, cy: y + hw      },
      { cx: x + hw,      cy: y + CS - hw },
      { cx: x + CS - hw, cy: y + CS - hw },
    ]) {
      const gc = Math.floor(cx / CS), gr = Math.floor(cy / CS);
      if (gc < 0 || gc >= PHYS || gr < 0 || gr >= PHYS) return true;
      if (mi.collisionMap[gr][gc]) return true;
    }
    return false;
  }

  // ─── Ghost Banishing ─────────────────────────────────────────────────────

  /**
   * A Ghost inside torch light — the player's own (carried Torch or Fire
   * Berry) or a lit Maze Torch's — is destroyed. Same light test that draws
   * the Flood Panels (torchLightBand, band 2 = inside a light); the rim band
   * doesn't count. The ghost stays counted in mi.spawnCount, so doom and the
   * Spectacles forfeit are unchanged.
   */
  _banishLitGhosts(mi) {
    let banished = false;
    for (let i = mi.ghosts.length - 1; i >= 0; i--) {
      const { position } = mi.ghosts[i];
      if (this.torchLightBand(mi, position.x, position.y) < 2) continue;
      mi.ghosts.splice(i, 1);
      banished = true;
    }
    if (banished) this.game.audioSystem?.playSFX('magic_death');
  }

  // ─── Ghost Contact Damage ────────────────────────────────────────────────

  _checkGhostDamage(mi, dt) {
    const { game } = this;
    const player = game.player;
    if (!player) return;
    const px = player.position.x + CS / 2;
    const py = player.position.y + CS / 2;

    for (const ghost of mi.ghosts) {
      if (ghost.damageCooldown > 0) { ghost.damageCooldown -= dt; continue; }
      const gx = ghost.position.x + CS / 2, gy = ghost.position.y + CS / 2;
      if ((px - gx) ** 2 + (py - gy) ** 2 < (CS * 1.2) ** 2) {
        const hpBefore = player.hp;
        const result = player.takeDamage(GHOST_DAMAGE, { cause: ghost });
        game.physicsSystem.applyDamageKnockback(player, result, gx, gy);
        ghost.damageCooldown = GHOST_DAMAGE_INTERVAL;
        game.audioSystem?.playSFX('hit');
        if (hpBefore > 0 && player.hp <= 0) player._killedByGhost = true;
      }
    }
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  _within(posA, posB, radius) {
    const dx = posA.x - posB.x, dy = posA.y - posB.y;
    return dx * dx + dy * dy < radius * radius;
  }

  // Whether a tomb stands inside any torch light: a lit Maze Torch's or the
  // player's own. Same light test that banishes Ghosts (band 2; the rim
  // doesn't count).
  _inTorchLight(obj, mi) {
    return this.torchLightBand(mi, obj.position.x, obj.position.y) >= 2;
  }

  /**
   * How much torch light reaches a Maze point: 2 inside a light, 1 at its rim
   * (out to TORCH_LIGHT_RIM × the radius), 0 dark. The lights are the
   * player's own (a carried Torch or Fire Berry, hasTorchLight) and every lit
   * Maze Torch fixture. Flood Panels are drawn by it (MazeInteriorOverlay).
   */
  torchLightBand(mi, x, y) {
    const bandFor = (pos, radius) => {
      const dist = Math.hypot(pos.x - x, pos.y - y);
      if (dist <= radius) return 2;
      return dist <= radius * TORCH_LIGHT_RIM ? 1 : 0;
    };
    let band = 0;
    const { player } = this.game;
    if (player && hasTorchLight(this.game)) band = bandFor(player.position, PLAYER_TORCH_LIGHT_RADIUS);
    for (const torch of mi.torches) {
      if (band === 2) break;
      if (torch.lit && !torch.destroyed) band = Math.max(band, bandFor(torch.position, TORCH_LIGHT_RADIUS));
    }
    return band;
  }

  _nearCell(player, cellPx, cellPy) {
    const px = player.position.x + CS / 2;
    const py = player.position.y + CS / 2;
    const cx = cellPx + CS / 2;
    const cy = cellPy + CS / 2;
    const dx = px - cx, dy = py - cy;
    return Math.sqrt(dx * dx + dy * dy) < DOOR_INTERACT_RADIUS;
  }

  _overlapsCell(player, cellPx, cellPy) {
    const px = player.position.x, py = player.position.y;
    return px < cellPx + CS && px + CS > cellPx && py < cellPy + CS && py + CS > cellPy;
  }
}
