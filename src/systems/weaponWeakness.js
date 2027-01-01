import { hasDetectedPlayer } from '../entities/enemyVision.js';

// What a weapon's hit does to an enemy in these hands. Feral Gray's hits land
// `weaponDamagePenalty` (characters.js) lower, down to nothing. Only what the
// hit does to enemies goes through here: an Axe still fells a tree and a
// Pickaxe still breaks a Rock. The Punch and the leap are not weapons.
export function weakenWeaponHit(owner, damage) {
  const penalty = owner?.weaponDamagePenalty || 0;
  return penalty > 0 ? Math.max(0, damage - penalty) : damage;
}

// The Green Ranger lands lower on an enemy that has detected the player; an
// unseen one takes a guaranteed crit instead (rollCrit). Never below 1, except
// that a 0-damage hit (Flag, Freeze Ray, fizzled spark) stays harmless.
export function weakenDetectedHit(owner, enemy, damage) {
  if (owner?.characterType !== 'green' || damage <= 0 || !hasDetectedPlayer(enemy)) return damage;
  return Math.max(1, damage - owner.greenCombatDamagePenalty);
}
