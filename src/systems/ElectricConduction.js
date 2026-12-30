import { DEATH_CAUSES } from '../data/deathCauses.js';
import { inSamePlane } from './PlaneSystem.js';
import { MAX_PIPS } from './StatusEffects.js';
import { enemyInRadius, enemyVisualAnchor } from './enemyHitTest.js';

/**
 * Whether electricity does nothing at all to `enemy`, damage included: the
 * electric-affinity enemies (the Spark), who generate it. Asked by every source
 * of current that isn't a weapon's own hit: electrified water and slime, a
 * charged object, a lightning strike, conduction.
 */
export function immuneToCurrent(enemy) {
  return !!enemy.shouldApplyStatusEffect && !enemy.shouldApplyStatusEffect('zap');
}

// Wet-enemy/player electrical conduction — extracted from CombatSystem so a
// projectile/melee electric hit on a conductive object can chain into anyone
// standing in water nearby. See CombatSystem.conductElectricity for the call sites.
export function conductElectricity(combatSystem, sourceObj, damage, enemies, player = null) {
  const WET_RANGE = 80;
  const WET_MULT = 2.0;
  // The struck object took the full current; conduction through water
  // carries one pip less.
  const CONDUCTED_PIPS = MAX_PIPS - 1;

  // A circuit Barricade's dead pole counts an electric hit as current arriving.
  combatSystem.game?.barricadeSystem?.receiveCurrent(sourceObj);
  // An object that breaks to current (the yellow Alcove Seal) breaks.
  combatSystem.game?.electricitySystem?.receiveCurrent(sourceObj);

  for (const enemy of enemies) {
    if (!enemy.isWet || !enemy.isWet()) continue;
    if (!inSamePlane(sourceObj, enemy)) continue;
    if (immuneToCurrent(enemy)) continue;

    if (enemyInRadius(enemy, sourceObj.position.x, sourceObj.position.y, WET_RANGE)) {
      const dmg = Math.ceil(damage * WET_MULT);
      enemy.takeDamage(dmg);
      // 'zap', not 'stun' — electric immobilization with the shake visual;
      // electric-affinity enemies are auto-immune via EFFECT_AFFINITY.
      enemy.applyStatusEffect('zap', 3.5, CONDUCTED_PIPS);
      const at = enemyVisualAnchor(enemy);
      combatSystem.createDamageNumber(dmg, at.x, at.y, '#00ffff');
      combatSystem.createDamageNumber('ϟ', at.x, at.y - 10, '#ffff00');
    }
  }

  // Also damage wet player (they're in the electrical field) — no knockback:
  // this fires every tick the player stands in the field, and a per-frame
  // push would fight the player's own movement instead of reading as a hit.
  if (player && player.isWet && player.isWet()) {
    const dx = player.position.x - sourceObj.position.x;
    const dy = player.position.y - sourceObj.position.y;
    if (Math.sqrt(dx * dx + dy * dy) <= WET_RANGE) {
      player.applyStatusEffect('zap', 3.5, CONDUCTED_PIPS);
      const dead = player.takeDamage(Math.ceil(damage * WET_MULT), { element: 'electric', cause: DEATH_CAUSES.electricity });
      if (dead === true) {
        combatSystem.createDamageNumber(Math.ceil(damage * WET_MULT), player.position.x, player.position.y, player.color);
        return { playerDead: true };
      }
    }
  }

  return null;
}
