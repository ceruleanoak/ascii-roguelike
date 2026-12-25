// The sound of an enemy's windup beginning: a sharp intake, breath drawn in
// before the blow and cut off. It is anticipation, not power charging, so it
// has nothing of the player's own melee charge in it. An archer or a caster
// stays silent here.
const NOT_MELEE = new Set(['ranged', 'magic', 'fire', 'item_ranged', 'none']);

// Low: a pack winds up together.
const WINDUP_VOLUME = 0.5;

/** A Strike's windup (enemyStates/strike.js). */
export function playStrikeWindupSound(enemy) {
  if (enemy.windupTimer > 0 && !NOT_MELEE.has(enemy.attackType)) playChargeWindupSound(enemy);
}

/** A charge's windup (ChargeMechanic): always a body attack, whoever makes it. */
export function playChargeWindupSound(enemy) {
  enemy.game?.audioSystem?.playSFX?.('enemy_windup', WINDUP_VOLUME);
}
