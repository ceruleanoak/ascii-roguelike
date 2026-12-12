import { GRID } from '../game/GameConfig.js';
import { countsAsBoss } from './bossTest.js';

/**
 * Asleep (GLOSSARY): a random-spawn Enemy that rolled sleep starts in
 * Dormant, with its own config, though its data declares none. It does
 * nothing but breathe Z's until damage or the player close by wakes it, and
 * wakes plain: no ambush burst, no rage. A sleeper counts as undetected
 * (hasDetectedPlayer: Dormant reads as legacy 'rest'), so the Green Ranger's
 * stealth crit and the Cyan Rogue's backstab land on it.
 *
 * Rolled only for ordinary room spawns (RoomGenerator's random spawn loop,
 * DungeonFloorGenerator._spawnEnemies), never for set pieces, bosses, or an
 * Enemy that already sleeps by design (an ambusher's own Dormant).
 */

// The chance a random-spawn Enemy is Asleep: uncommon, everywhere.
export const SLEEP_CHANCE = 0.08;

// The config a sleeper's Dormant runs on (EnemyStateMachine.fallAsleep).
// The wake radius is near enough to tiptoe past.
export const ASLEEP_DORMANT = { asleep: true, wake: { onDamage: true, radius: GRID.CELL_SIZE * 2.5 } };

export function canFallAsleep(enemy) {
  const machine = enemy.stateMachine;
  return !!machine && !machine.has('dormant') && !countsAsBoss(enemy)
    && !enemy.data?.flockBehavior && !enemy.data?.phalanx;
}

/** Roll sleep for a freshly spawned Enemy. Returns true when it fell asleep. */
export function rollAsleep(enemy, chance = SLEEP_CHANCE) {
  if (!canFallAsleep(enemy) || Math.random() >= chance) return false;
  enemy.stateMachine.fallAsleep(enemy, ASLEEP_DORMANT);
  return true;
}
