import { ITEMS } from '../data/items.js';
import { planeOf, objectOnPlane } from './PlaneSystem.js';
import { createExplosionAftermath, createBurstParticles } from './WorldEffectsSystem.js';
import { enemyInRadius, enemyNearestPoint, enemyVisualAnchor } from './enemyHitTest.js';
import { weakenWeaponHit } from './weaponWeakness.js';

// Area-effect combat helpers — extracted from CombatSystem (proximity check,
// AOE status application, explosion damage/knockback/object destruction).
// See CombatSystem.checkProximity/applyAOEStatus/createExplosion for the
// call sites; combatSystem is passed through for the pieces that still need
// its damage-number/physics/ignite helpers.

// Check if at least one enemy is within proximity range.
// position: the query center (e.g. player's center position).
export function checkProximity(position, proximityRange, enemies, sourcePlane = 0) {
  for (const enemy of enemies) {
    if (planeOf(enemy) !== sourcePlane) continue;

    // Measured from the enemy's center (enemy.position is top-left).
    if (enemyInRadius(enemy, position.x, position.y, proximityRange, 'center')) {
      return true; // At least one enemy in range
    }
  }
  return false; // No enemies in range
}

// Apply status effect to all enemies in radius
export function applyAOEStatus(position, radius, statusType, duration, enemies, sourcePlane = 0) {
  let affectedCount = 0;
  for (const enemy of enemies) {
    if (planeOf(enemy) !== sourcePlane) continue;

    if (enemyInRadius(enemy, position.x, position.y, radius)) {
      enemy.applyStatusEffect(statusType, duration);
      affectedCount++;
    }
  }
  return affectedCount;
}

// A Bomb's blast: flat damage to every enemy in radius, the heavy
// aftermath, and the Bombable Rock / bombable wall opening. Shared by the
// thrown Bomb (ConsumableWindupEffects) and the Explosive Bow's arrow
// (CombatSystem), so the arrow is the same explosion a Bomb is — not the
// lighter falloff createExplosion below.
export function detonateBomb(game, x, y, { damage, radius, enemies, particles, color }) {
  for (const enemy of enemies) {
    if (!enemyInRadius(enemy, x, y, radius, 20)) continue;
    // A number only for a blow that landed: takeDamage returns false under
    // iframes/shell form and { dodged } on a dodge ([damage-number-desync]).
    const result = enemy.takeDamage(damage);
    if (result === false) continue;
    const at = enemyVisualAnchor(enemy);
    if (result?.dodged) game.combatSystem.createDamageNumber('DODGE', at.x, at.y, '#ffffff');
    else game.combatSystem.createDamageNumber(result?.actualDamage ?? damage, at.x, at.y, '#ff8800');
  }
  createBurstParticles(game, particles, x, y, 20, color || '#ff4400');
  createExplosionAftermath(game, x, y, { shake: 10, shakeDuration: 0.5, smoke: 16, spread: radius * 0.5 });
  game.audioSystem?.playSFX?.('bomb_blast');
  game.cavernSystem.bombBlast(x, y, radius);
  game.caveInSystem?.rumble();   // a Bomb in the red U room's cave brings the next Cave-in sooner
}

// The Explosive Bow's arrow (proj.bombBlast) detonates as a Bomb wherever it
// stops — enemy, wall, object or ground — with the Bomb's own numbers.
export function detonateBombArrow(game, proj, enemies) {
  const bomb = ITEMS['⊗'];
  detonateBomb(game, proj.position.x, proj.position.y, {
    damage: weakenWeaponHit(proj.owner, bomb.damage), radius: bomb.radius * 2, enemies, particles: game.particles, color: proj.color
  });
}

export function createExplosion(combatSystem, x, y, radius, damage, enemies, backgroundObjects = [], damageMin = 0, sourcePlane = 0, label = 'BOOM!') {
  // Damage enemies in blast radius
  // damageMin: minimum damage multiplier at edge (0 = full falloff, 0.25 = 25% damage at edge)
  for (const enemy of enemies) {
    if (planeOf(enemy) !== sourcePlane) continue;

    const dist = enemyNearestPoint(enemy, x, y, 'corner', radius).dist;

    if (dist <= radius) {
      // Calculate damage falloff: ranges from 1.0 at center to damageMin at edge
      const falloffRange = 1.0 - damageMin;
      const damageFalloff = damageMin + falloffRange * (1 - dist / radius);
      const explosionDamage = Math.ceil(damage * damageFalloff);

      const landed = enemy.takeDamage(explosionDamage)?.actualDamage ?? explosionDamage;
      const at = enemyVisualAnchor(enemy);
      combatSystem.createDamageNumber(landed, at.x, at.y, '#ff8800');

      // Knockback and hitstop from explosion center
      if (dist > 0) {
        combatSystem.physicsSystem.applyKnockback(enemy, x, y, 300 * damageFalloff);
      }
      combatSystem.physicsSystem.applyHitstop(enemy, 0.06);
    }
  }

  // Affect background objects in blast radius
  for (const obj of backgroundObjects) {
    if (obj.destroyed || obj.isRecipeSign) continue; // Skip destroyed and recipe signs
    if (!objectOnPlane(obj, sourcePlane)) continue; // a blast never reaches another Plane's objects

    const dx = obj.position.x - x;
    const dy = obj.position.y - y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (dist <= radius) {
      // Glittering rocks: explosions always destroy and drop gems
      if (obj.data?.glitteringRock) {
        const result = obj.takeDamage(9999);
        if (result.effect) {
          combatSystem.objectDestroyEvents.push({ obj, effect: result.effect });
        }
        continue;
      }

      const damageFalloff = 1 - (dist / radius);
      const explosionDamage = Math.ceil(damage * damageFalloff);

      // Ignite flammable objects (routed through FireSystem)
      if (obj.isFlammable && obj.isFlammable()) {
        combatSystem._ignite(obj);
      }

      // Damage destructible objects
      // Obsidian is unbreakable — checked directly because its `indestructible`
      // flag is overwritten in the constructor (known bug #155).
      if (!obj.indestructible && !obj.obsidian && obj.hp !== null) {
        const result = obj.takeDamage(explosionDamage);
        if (result.effect) {
          combatSystem.objectDestroyEvents.push({ obj, effect: result.effect });
        }
      }
    }
  }

  // Create visual effect (you can enhance this later)
  combatSystem.createDamageNumber(label, x, y, '#ff4400');
  // Explosive weapon hits fire this every hit, so the shake is lighter than a Bomb's.
  if (combatSystem.game) createExplosionAftermath(combatSystem.game, x, y, { shake: 4, shakeDuration: 0.25, smoke: 6, spread: radius * 0.4 });

  // Red zone Vault: a bomb in range of the wall breaks it, same as a boulder.
  combatSystem.game?.interactionSystem?.tryBreakVaultWall(x, y, radius);
}
