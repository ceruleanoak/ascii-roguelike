// The sounds of an enemy's own body attacks: the windup beginning, the Strike
// going live, a charge ending against something solid.
//
// The windup is a sharp intake, breath drawn in before the blow and cut off. It
// is anticipation, not power charging, so it has nothing of the player's own
// melee charge in it. An archer or a caster stays silent here.
const NOT_MELEE = new Set(['ranged', 'magic', 'fire', 'item_ranged', 'none']);

// Low: a pack winds up together.
const WINDUP_VOLUME = 0.5;
const STRIKE_VOLUME = 0.45;
const CHARGE_WALL_VOLUME = 0.7;

/** A Strike's windup (enemyStates/strike.js). */
export function playStrikeWindupSound(enemy) {
  if (enemy.windupTimer > 0 && !NOT_MELEE.has(enemy.attackType)) playChargeWindupSound(enemy);
}

/** A charge's windup (ChargeMechanic): always a body attack, whoever makes it. */
export function playChargeWindupSound(enemy) {
  enemy.game?.audioSystem?.playSFX?.('enemy_windup', WINDUP_VOLUME);
}

/** The windup lands: a Strike goes live (Telegraph.js). An enemy holding a
 *  weapon is heard swinging that instead (Enemy.js, weaponSounds.js). */
export function playStrikeSound(enemy) {
  if (!enemy.equippedWeapon) enemy.game?.audioSystem?.playSFX?.('enemy_strike', STRIKE_VOLUME);
}

/** A charge ends in something that doesn't give: a wall, a tree, a Deflect. */
export function playChargeWallSound(enemy) {
  enemy.game?.audioSystem?.playSFX?.('charge_wall', CHARGE_WALL_VOLUME);
}
