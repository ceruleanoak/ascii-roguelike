// Cracked Walls — the Maze's hammer shortcuts (GLOSSARY: Cracked Wall).
//
// Each Maze sets one or two Cracked Walls into wall cells that divide two
// corridors far apart along the maze's own path. A Cracked Wall is solid to
// everything until a hammer's melee hit breaks it (any hammer, one hit);
// then it is open floor, a shortcut. Any other hit only flashes it.
//
// Placement is at generation (MazeSystem.generateMazeInterior), so the deep-
// Maze traps seeded on entry (MazeTrapSystem) see the walls and keep their
// Rat Nests off them. All state lives on the Maze interior, which is rebuilt
// per entry, so nothing here needs a Reset Registry entry.

import { GRID } from '../game/GameConfig.js';

const CS = GRID.CELL_SIZE;
// Logical-cell path distance a shortcut must save at the least, so it is a
// real shortcut and not a wall beside a short way round.
const MIN_PATH_SAVED = 8;
const HIT_FLASH = 0.12;
const HIT_COOLDOWN = 0.2;

class CrackedWall {
  constructor(col, row) {
    this.col = col;
    this.row = row;
    this.position = { x: col * CS, y: row * CS };
    this.broken = false;
    this.hitFlash = 0;     // white flash (s) when a non-hammer hit lands
    this.hitCooldown = 0;  // prevent same-attack double-hit
  }
}

/**
 * Pick 1–2 Cracked Walls for a freshly carved maze. `degrees` is the logical
 * DFS tree's per-cell degree; dead ends (degree 1) hold tombs and are skipped,
 * as is the entrance cell. Candidates are uncarved walls between two logical
 * neighbours, ranked by how far apart the maze's own path keeps them; the
 * walls are drawn from the farthest-apart third, never two side by side.
 */
export function placeCrackedWalls(collisionMap, degrees, logicalSize) {
  const physR = (lr) => lr * 2 + 1;
  const physC = (lc) => lc * 2 + 1;
  const entrance = logicalSize - 1;
  const usable = (lr, lc) => degrees[lr][lc] > 1 && !(lr === entrance && lc === entrance);

  const candidates = [];
  for (let lr = 0; lr < logicalSize; lr++) {
    for (let lc = 0; lc < logicalSize; lc++) {
      for (const [dr, dc] of [[1, 0], [0, 1]]) {
        const nr = lr + dr, nc = lc + dc;
        if (nr >= logicalSize || nc >= logicalSize) continue;
        const wallRow = physR(lr) + dr, wallCol = physC(lc) + dc;
        if (!collisionMap[wallRow][wallCol]) continue; // already a passage
        if (!usable(lr, lc) || !usable(nr, nc)) continue;
        const saved = treeDistance(collisionMap, physR(lr), physC(lc), physR(nr), physC(nc));
        if (saved >= MIN_PATH_SAVED) candidates.push({ col: wallCol, row: wallRow, saved });
      }
    }
  }
  if (candidates.length === 0) return [];

  candidates.sort((a, b) => b.saved - a.saved);
  const pool = candidates.slice(0, Math.max(1, Math.ceil(candidates.length / 3)));
  const count = 1 + Math.floor(Math.random() * 2);
  const walls = [];
  while (walls.length < count && pool.length > 0) {
    const [cell] = pool.splice(Math.floor(Math.random() * pool.length), 1);
    if (walls.some(w => Math.abs(w.col - cell.col) + Math.abs(w.row - cell.row) <= 2)) continue;
    walls.push(new CrackedWall(cell.col, cell.row));
  }
  return walls;
}

// Physical-cell BFS distance through open cells, halved to logical cells.
function treeDistance(map, r0, c0, r1, c1) {
  const rows = map.length, cols = map[0].length;
  const dist = new Map([[`${r0},${c0}`, 0]]);
  const queue = [[r0, c0]];
  while (queue.length) {
    const [r, c] = queue.shift();
    const d = dist.get(`${r},${c}`);
    if (r === r1 && c === c1) return d / 2;
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const nr = r + dr, nc = c + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || map[nr][nc]) continue;
      const key = `${nr},${nc}`;
      if (dist.has(key)) continue;
      dist.set(key, d + 1);
      queue.push([nr, nc]);
    }
  }
  return 0;
}

/** Hammer melee hits break a Cracked Wall; any other hit only flashes it. */
export function checkCrackedWallHits(game, mi) {
  if (!mi.crackedWalls?.length) return;
  const melee = game.combatSystem.getMeleeAttacks();
  const projs = game.combatSystem.getProjectiles();
  for (const wall of mi.crackedWalls) {
    if (wall.broken) continue;
    if (wall.hitCooldown > 0) continue;
    const wx = wall.position.x + CS / 2;
    const wy = wall.position.y + CS / 2;
    let hammer = false, other = false;
    for (const atk of melee) {
      if (atk.isPunch) continue;
      const r = (atk.radius || CS) + CS * 0.6;
      if ((atk.position.x + CS / 2 - wx) ** 2 + (atk.position.y + CS / 2 - wy) ** 2 >= r * r) continue;
      if (atk.weaponSubtype === 'hammer') { hammer = true; break; }
      other = true;
    }
    if (!hammer && !other) {
      other = projs.some(p => (p.position.x + CS / 2 - wx) ** 2 + (p.position.y + CS / 2 - wy) ** 2 < (CS * 1.2) ** 2);
    }
    if (hammer) breakCrackedWall(game, mi, wall);
    else if (other) {
      wall.hitFlash = HIT_FLASH;
      wall.hitCooldown = HIT_COOLDOWN;
    }
  }
}

/** Per-frame timers (MazeSystem.update). */
export function tickCrackedWalls(mi, dt) {
  for (const wall of mi.crackedWalls ?? []) {
    if (wall.hitFlash > 0) wall.hitFlash -= dt;
    if (wall.hitCooldown > 0) wall.hitCooldown -= dt;
  }
}

function breakCrackedWall(game, mi, wall) {
  wall.broken = true;
  mi.collisionMap[wall.row][wall.col] = false;
  if (mi.ratCollisionMap) mi.ratCollisionMap[wall.row][wall.col] = false;
  game.audioSystem?.playSFX('hit');
}
