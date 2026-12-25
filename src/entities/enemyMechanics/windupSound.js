// The sound of an enemy's windup beginning. It is the player's own melee
// windup, altered: every enemy windup is the player's windup for the same kind
// of attack. So an archer or a caster is silent here until the enemy versions
// of the bow and wand windups exist.
const NOT_MELEE = new Set(['ranged', 'magic', 'fire', 'item_ranged', 'none']);

// Low: a pack winds up together.
const WINDUP_VOLUME = 0.4;

/** A Strike's windup (enemyStates/strike.js). */
export function playStrikeWindupSound(enemy) {
  if (enemy.windupTimer > 0 && !NOT_MELEE.has(enemy.attackType)) playChargeWindupSound(enemy);
}

/** A charge's windup (ChargeMechanic): always a body attack, whoever makes it. */
export function playChargeWindupSound(enemy) {
  enemy.game?.audioSystem?.playSFX?.('enemy_windup', WINDUP_VOLUME);
}
