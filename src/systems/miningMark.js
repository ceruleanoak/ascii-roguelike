import { planeOf } from './PlaneSystem.js';

/**
 * Mining is heard. A pickaxe swing the player lands on stone leaves a memory
 * mark at the struck stone on every Enemy on that plane whose data says it
 * hears mining (`hearsMining`, the Ice Golem). The mark is the same one
 * Search already works (`lastKnownPosition` + `aggroMemoryActive`, as a
 * Sentry Eye's alarm sets it, dungeonHeroCaches.raiseAlarm), so an awake
 * hearer walks to it; a Dormant one reads `machine.marked`
 * (EnemyStateMachine.noteMark) and wakes into Search when its Dormant
 * declares `wake.onMark` (enemyStates/dormant.js).
 *
 * Only the pickaxe mines. A hammer breaking rock, a Bomb, a rolling rock are
 * loud in their own ways (CaveInSystem.rumble) but are not mining; a pickaxe
 * clinking off obsidian is not mining either.
 */

const isStone = obj => !obj.obsidian
  && (!!obj.data?.glitteringRock || obj.char === '0' || obj.char === 'Q');

export function markMining(game, attack, obj) {
  if (!attack.isPickaxe || attack.owner !== game.player || !isStone(obj)) return;
  const plane = planeOf(obj);
  const at = { x: obj.position.x, y: obj.position.y };
  for (const enemy of game._activeEnemies?.() ?? []) {
    if (!enemy.data?.hearsMining || enemy.isDying || enemy.hp <= 0) continue;
    if (planeOf(enemy) !== plane) continue;
    enemy.lastKnownPosition = { x: at.x, y: at.y };
    enemy.aggroMemoryActive = true;
    // The plane the miner stands on, which is what Enemy.js's stale-mark check
    // compares the target against.
    enemy.memoryMarkPlane = planeOf(game.player);
    enemy.memoryMoveDelayTimer = 0;
    enemy.currentDirection = { x: 0, y: 0 };
    enemy.stateMachine?.noteMark();
  }
}
