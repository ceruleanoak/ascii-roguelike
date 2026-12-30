import { GRID } from '../game/GameConfig.js';

/**
 * Companion wall clearance — a placed Companion ends up on the player's side
 * of every wall.
 *
 * Companions are placed in a ring around the player on room entry and on
 * dungeon floor entry/exit (CompanionSystem). The ring has no wall check, so
 * a slot can land inside a wall cell or a solid Background Object, where
 * PhysicsSystem blocks every move, or on open floor the player can't be walked
 * to from: behind the Barricade across the lane they came in by, or in a gap
 * between the U room's rocks. Either way it is caught there for the whole room.
 *
 * After placement, a Companion keeps its slot only if it fits there and can
 * walk to it from the player. Otherwise it moves to the nearest cell that
 * passes both, tested with the same PhysicsSystem.checkCollision its own
 * movement uses (its own collisionMap and Background Objects), with a standing
 * Barricade's plug always counted as a wall (a lava moat isn't solid). If there
 * is none within SEARCH_RADIUS, it takes the player's position, which is
 * always open.
 */

const SEARCH_RADIUS = 6; // cells

const C = GRID.CELL_SIZE;

function blockedAt(game, entity, x, y) {
  const hit = game.physicsSystem.checkCollision(entity, x, y, entity.backgroundObjects || [], game.currentRoom);
  return hit.x || hit.y;
}

/** The plug pieces of this room's Barricade that still stand on the companion's floor. */
function standingPlug(game, entity) {
  const barricade = game.currentRoom?.barricade;
  if (!barricade || barricade.cleared) return [];
  const objs = entity.backgroundObjects || [];
  return barricade.objects.filter(obj => !obj.destroyed && objs.includes(obj));
}

/** Move `entity` (placed, collision refs already set) somewhere it can walk to the player from. */
export function stepOutOfWalls(game, entity) {
  const pos = entity?.position;
  const player = game?.player;
  if (!pos || !player || !game.physicsSystem) return;
  const w = entity.width || C;
  const h = entity.height || C;
  const plug = standingPlug(game, entity);
  // checkCollision tests each axis against the current position on the other
  // axis, so the probe moves the entity to the candidate first.
  const fits = (x, y) => {
    if (plug.some(obj => x < obj.position.x + C && x + w > obj.position.x
      && y < obj.position.y + C && y + h > obj.position.y)) return false;
    const ox = pos.x, oy = pos.y;
    pos.x = x; pos.y = y;
    const blocked = blockedAt(game, entity, x, y);
    pos.x = ox; pos.y = oy;
    return !blocked;
  };
  const colOf = x => Math.floor((x + w / 2) / C);
  const rowOf = y => Math.floor((y + h / 2) / C);

  // Flood outward from the player's cell over cells the companion fits in.
  const startCol = colOf(player.position.x);
  const startRow = rowOf(player.position.y);
  const slotCol = colOf(pos.x);
  const slotRow = rowOf(pos.y);
  const seen = new Set([`${startCol},${startRow}`]);
  const queue = [{ col: startCol, row: startRow }];
  let best = null;
  let bestDist = Infinity;
  for (const { col, row } of queue) {
    if (col === slotCol && row === slotRow && fits(pos.x, pos.y)) return;
    const x = col * C + (C - w) / 2;
    const y = row * C + (C - h) / 2;
    const d = (col - slotCol) ** 2 + (row - slotRow) ** 2;
    if (d < bestDist && fits(x, y)) { bestDist = d; best = { x, y }; }
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const c = col + dc;
      const r = row + dr;
      if (Math.max(Math.abs(c - startCol), Math.abs(r - startRow)) > SEARCH_RADIUS) continue;
      const key = `${c},${r}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (fits(c * C + (C - w) / 2, r * C + (C - h) / 2)) queue.push({ col: c, row: r });
    }
  }
  pos.x = best ? best.x : player.position.x;
  pos.y = best ? best.y : player.position.y;
}
