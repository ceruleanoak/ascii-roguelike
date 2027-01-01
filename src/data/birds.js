import { GRID } from '../game/GameConfig.js';

/**
 * The birds that can ride on the player's shoulder. All of them are a `Crow`
 * (src/entities/Crow.js): same perch, same errands, same dive. What differs is
 * here: how each one looks, and how it dives.
 *
 *   dive.windup    seconds it circles before the strike
 *   dive.speed     px/sec of the strike
 *   dive.duration  seconds the strike lasts
 *   dive.cooldown  seconds before it can dive again
 *   dive.miss      chance (0-1) that the strike swerves past
 *   dive.damage    HP a strike takes
 *
 * `lureOnly`: wild, it takes the Snipe Charm and nothing else. It ignores
 * Feed, steals no loot and never joins a flock.
 */
export const BIRDS = {
  crow: {
    char: 'v',
    color: '#5a5a6a',
    lureOnly: false,
    dive: { windup: 1.3, speed: 210, duration: 0.45, cooldown: 2.4, miss: 0.45, damage: 1 }
  },
  // The Thunder Hawk ('h' in enemies.js) once it is charmed. Wild, it is an Enemy.
  hawk: {
    char: 'h',
    color: '#ffee44',
    lureOnly: true,
    dive: { windup: 1.1, speed: 250, duration: 0.45, cooldown: 3.6, miss: 0.3, damage: 2 }
  },
  // Lives in the Forest. Fast, hard and sure, and rarely.
  falcon: {
    char: 'v',
    color: '#d9822b',
    lureOnly: true,
    dive: { windup: 0.9, speed: 380, duration: 0.4, cooldown: 16, miss: 0.08, damage: 4 }
  }
};

/** How far to the side a strike that misses swerves. */
export const DIVE_MISS_OFFSET = GRID.CELL_SIZE * 1.1;
