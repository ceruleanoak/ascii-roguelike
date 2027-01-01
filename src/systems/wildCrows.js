import { GRID, ROOM_TYPES } from '../game/GameConfig.js';
import { Crow } from '../entities/Crow.js';

/**
 * The wild crows a room is generated with (RoomGenerator.generateRoom calls
 * spawnWildCrows once, after the room's contents are down). `gen` is the
 * RoomGenerator. A Forest's falcon isn't one of them: ForestSystem places it.
 */

// Curated corvid hoard — shiny things a crow would snatch.
// Each glyph is a valid INGREDIENTS key; Ingredient's constructor picks the
// matching color from data/items.js so the dropped "pixel" matches the gem.
const CROW_HOARD_POOL = [
  '●', // Pearl
  '◇', // Topaz
  '⬥', // Garnet
  '⬦', // Emerald
  '⧫', // Diamond
  '⬧', // Onyx
  '◈', // Ruby
  '⬨', // Sapphire
  'c'  // Coin
];

// hoardPool: glyphs the carrier crow may pick from (random).
// guaranteedItem: if set, the carrier always drops this glyph instead of rolling.
// count: number of crows in the flock.
function spawnCrows(gen, room, { hoardPool = null, guaranteedItem = null, count = 3 } = {}) {
  // Global cap: there are only ever 3 crows in the game at any time
  // (companions + followers + wild crows in the current room). The room
  // being generated starts empty, so the available headroom equals
  // 3 - (companions + followers).
  const existing = (gen.game?.companionCrows?.length || 0)
    + (gen.game?.followerCrows?.length || 0);
  const headroom = Math.max(0, 3 - existing);
  if (headroom === 0) return;
  const COUNT = Math.min(count, headroom);
  const minDistFromPlayer = GRID.CELL_SIZE * 5;
  const minDistFromOther = GRID.CELL_SIZE * 3;
  const playerStart = room.playerStartPos || { x: GRID.WIDTH / 2, y: (GRID.ROWS - 3) * GRID.CELL_SIZE };

  const isClear = (x, y) => {
    const col = Math.floor(x / GRID.CELL_SIZE);
    const row = Math.floor(y / GRID.CELL_SIZE);
    if (col < 2 || col >= GRID.COLS - 2 || row < 2 || row >= GRID.ROWS - 2) return false;
    if (room.collisionMap[row]?.[col]) return false;
    const px = playerStart.x - x;
    const py = playerStart.y - y;
    if (px * px + py * py < minDistFromPlayer * minDistFromPlayer) return false;
    for (const obj of room.backgroundObjects) {
      if (obj.destroyed) continue;
      const dx = obj.position.x - x;
      const dy = obj.position.y - y;
      if (dx * dx + dy * dy < (GRID.CELL_SIZE * 0.9) ** 2) return false;
    }
    return true;
  };

  // Prefer positions adjacent to trees/stumps; fall back to scattered open ground.
  const candidates = [];
  for (const obj of room.backgroundObjects) {
    if (obj.destroyed) continue;
    if (obj.char !== 'Y' && obj.char !== 'ŋ') continue;
    const cx = obj.position.x;
    const cy = obj.position.y - GRID.CELL_SIZE;
    if (isClear(cx, cy)) candidates.push({ x: cx, y: cy });
  }
  gen._shuffleArray(candidates); // shuffle for variety

  const pickRandomOpen = () => {
    for (let attempt = 0; attempt < 30; attempt++) {
      const col = 3 + Math.floor(Math.random() * (GRID.COLS - 6));
      const row = 3 + Math.floor(Math.random() * (GRID.ROWS - 6));
      const x = col * GRID.CELL_SIZE;
      const y = row * GRID.CELL_SIZE;
      if (isClear(x, y)) return { x, y };
    }
    return null;
  };

  const positions = [];
  while (positions.length < COUNT) {
    let candidate = candidates.shift() || pickRandomOpen();
    if (!candidate) break;
    const tooClose = positions.some(p =>
      (p.x - candidate.x) ** 2 + (p.y - candidate.y) ** 2 < minDistFromOther ** 2);
    if (tooClose) continue;
    positions.push(candidate);
  }

  if (positions.length === 0) return;

  const carrierIndex = Math.floor(Math.random() * positions.length);
  const pool = hoardPool && hoardPool.length ? hoardPool : null;
  positions.forEach((pos, i) => {
    let hoardItem = null;
    if (i === carrierIndex) {
      if (guaranteedItem) hoardItem = guaranteedItem;
      else if (pool) hoardItem = pool[Math.floor(Math.random() * pool.length)];
    }
    room.crows.push(new Crow(pos.x, pos.y, { hoardItem }));
  });
}

/** Every rule that puts crows in a new room, first match wins. */
export function spawnWildCrows(gen, room, { type, zoneType, exitLetter }) {
  // First-room flourish: a single idle crow in the very first green-zone
  // explore room, carrying a shiny it drops the first time it's scared.
  // Teaches the player that not all motion is hostile. Solo (not a flock):
  // extra wild crows this early have nothing to hoard and were free to
  // loot-seek the player's own dropped starting gear before they could
  // grab it back — a bad first impression. Skip BOSS rooms (high-tension
  // first impression would clash).
  const introRoomEligible = type === ROOM_TYPES.COMBAT
    || type === ROOM_TYPES.DISCOVERY
    || type === ROOM_TYPES.CAMP;
  if (gen.currentDepth === 1 && zoneType === 'green' && introRoomEligible) {
    // 50/50 Pearl or Onyx. Pearl gates the Ocean pedestal exit (PearlSystem
    // requires it to spawn the guide fairy) — this was a guaranteed 100%
    // Pearl drop until deliberately made a coin flip, so pedestal access is
    // no longer promised every run. Pearl is still reachable the rest of a
    // no-Pearl run via the X-room crow hoard (CROW_HOARD_POOL), just at much
    // lower odds.
    spawnCrows(gen, room, { hoardPool: ['●', '⬧'], count: 1 });
    console.log(`[Crows] spawned ${room.crows.length} in depth-1 ${type} room`);
  }

  // X (Crossroads) rooms: a flock of crows hoards a random shiny.
  // Same mechanic, different pool — gems/coin/pearl all possible.
  // Skip if the intro flock already populated this room (depth-1 green).
  // Green only: the crows are green's Help lesson (Legend of Three — feed
  // them Bread, gain a companion); other zones teach Help their own way.
  if (exitLetter === 'X' && zoneType === 'green' && introRoomEligible && room.crows.length === 0) {
    spawnCrows(gen, room, { hoardPool: CROW_HOARD_POOL });
    console.log(`[Crows] spawned ${room.crows.length} in X crossroads room`);
  }

  // Bread-fed crows raise the odds of crows appearing in ANY eligible room.
  // 25% per fed crow, capped at 75% (3 fed crows). One small flock — not the
  // full X-room treatment. Only fires if no other rule already populated.
  const fedCount = gen.game?.fedCrowCount || 0;
  if (fedCount > 0 && introRoomEligible && room.crows.length === 0) {
    const chance = Math.min(0.75, fedCount * 0.25);
    if (Math.random() < chance) {
      spawnCrows(gen, room, { hoardPool: CROW_HOARD_POOL, count: 2 });
      console.log(`[Crows] fed-bonus flock (fedCount=${fedCount}, p=${chance.toFixed(2)})`);
    }
  }
}
