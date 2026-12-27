// A weapon that slays one affinity: a melee hit on an enemy of that affinity
// does double damage. The Holy Hammer's against the undead
// (claudedocs/zone-cosmology.md, "The pure three"; dungeon-boss-red.md).
// Kept beside MeleeStatusBonuses.js, its counterpart for statuses, so
// CombatSystem's melee-hit block names the bonus instead of open-coding it.

const SLAY_MULTIPLIER = 2;

/** True when `attack` slays an affinity `enemy` has. */
function slays(attack, enemy) {
  return !!attack.slaysAffinity && !!enemy.data?.affinities?.includes(attack.slaysAffinity);
}

/** A melee hit's damage, doubled when the weapon slays the enemy's affinity. */
export function applyAffinityDamageBonus(totalDamage, attack, enemy) {
  return slays(attack, enemy) ? totalDamage * SLAY_MULTIPLIER : totalDamage;
}

/** The word over a slaying hit, or null. Proposed, not ratified: SMITE. */
export function getAffinityBonusIndicator(attack, enemy) {
  return slays(attack, enemy) ? { text: 'SMITE', color: '#f2e6b8' } : null;
}
