// The labels a landed melee hit raises over its damage number, in order: the
// wet-boosted stun's ϟ, a status bonus (MeleeStatusBonuses.js: SMASH, the
// snare mark), an affinity slay (affinityDamageBonus.js: the Holy Hammer's
// SMITE) and the spear's full-extension PIERCE. Kept out of CombatSystem.js
// so its melee-hit block stays a dispatch (tools/arch-budgets.json).
import { getMeleeStatusBonusIndicator } from './MeleeStatusBonuses.js';
import { getAffinityBonusIndicator } from './affinityDamageBonus.js';

/** `combat` is the CombatSystem (createDamageNumber); `at` the hit's anchor. */
export function showMeleeHitIndicators(combat, attack, enemy, at, { isWet, isFrozen, isSnared }) {
  if (isWet && attack.onHit === 'stun') {
    combat.createDamageNumber('ϟ', at.x, at.y - 12, '#ffff00');
  }
  const statusBonus = getMeleeStatusBonusIndicator(attack, { isFrozen, isSnared });
  if (statusBonus) combat.createDamageNumber(statusBonus.text, at.x, at.y - 12, statusBonus.color);
  const slay = getAffinityBonusIndicator(attack, enemy);
  if (slay) combat.createDamageNumber(slay.text, at.x, at.y - 20, slay.color);
  if (attack.distanceCrit) {
    combat.createDamageNumber('PIERCE', at.x, at.y - 14, '#ffff66');
  }
}
