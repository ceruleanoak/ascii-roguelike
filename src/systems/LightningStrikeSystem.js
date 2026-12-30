/**
 * LightningStrikeSystem — schedules and resolves delayed lightning strikes.
 *
 * Lifecycle per strike:
 *   1. Warning  — pulsing dashed circle at ground point for `delay` seconds.
 *                 Color crossfades yellow → white as the strike approaches.
 *   2. Flash    — ~0.12s jagged bolt drawn from the top of the room to the
 *                 strike point. Damage is applied at the start of this phase,
 *                 so a player who clears the zone on the last warning frame
 *                 survives.
 *   3. Impact   — spark particles with gravity are spawned at flash start;
 *                 they live on after the strike record is removed.
 *
 * Callers:
 *   scheduleStrike({ x, y, radius, delay, damage, hitsPlayer, hutPlane, source,
 *                    attacker, onResolve })
 *
 * Used by: Lightning Sword (weapon-driven test driver). Designed for reuse by
 * future yellow-zone storm hazards and enemy attacks — same pipeline, same
 * telegraph contract.
 */

import { DEATH_CAUSES } from '../data/deathCauses.js';
import { GRID } from '../game/GameConfig.js';
import { planeOf, inSamePlane, isInteriorActive } from './PlaneSystem.js';
import { MAX_PIPS } from './StatusEffects.js';
import { absorbsZap } from './ImbuePoolSystem.js';
import { immuneToCurrent } from './ElectricConduction.js';
import { chargeManaRocks } from './ManaRock.js';
import { findStrikeSpire, spireStruck } from './LightningSpire.js';
import { enemyInRadius, enemyNearestPoint, enemyVisualAnchor, enemyEffectSource } from './enemyHitTest.js';

const FLASH_DURATION = 0.12;
const DEFAULT_RADIUS = GRID.CELL_SIZE * 1.2;
const DEFAULT_DAMAGE = 4;
const THUNDER_VOLUME = 0.7; // a storm's strikes overlap

export class LightningStrikeSystem {
  constructor(game) {
    this.game = game;
    this.strikes = [];   // active warning + flash records
  }

  // Public API. Returns the strike record (mostly for tests).
  scheduleStrike({
    x, y,
    radius = DEFAULT_RADIUS,
    delay = 0.6,
    damage = DEFAULT_DAMAGE,
    hitsPlayer = true,
    plane = 0,
    hutPlane = isInteriorActive(this.game),
    source = null,
    // The entity that called the bolt down, when there is one (the Storm Eye's Thundercloud).
    // Carried to the player's damage source so a lightning kill is credited on
    // the REST tombstone; weapon- and storm-driven strikes leave it null.
    attacker = null,
    // Fired once, at impact — never at schedule time. Hazards that go live
    // with the bolt (the yellow Ascent spire charging its metal) hang here so
    // the telegraph window stays a real dodge window.
    onResolve = null
  }) {
    // Lightning is deliberately inert underground (#281) — gate at schedule
    // time so neither the gameplay effect nor its warning/flash/spark visuals
    // ever fire, rather than letting the visual render a strike that (after
    // the active-layer fix above) would otherwise now land in a dungeon.
    if (this.game?.player?.inDungeon) return null;

    // A Lightning Spire catches every strike, whatever the source: the one
    // nearest the strike's landing point takes it (LightningSpire.js). The
    // telegraph is drawn on the spire, so the dodge window stays honest.
    const spire = findStrikeSpire(this.game, x, y, plane);
    if (spire) {
      x = spire.position.x + GRID.CELL_SIZE / 2;
      y = spire.position.y + GRID.CELL_SIZE / 2;
      const sourceResolve = onResolve;
      onResolve = (s) => {
        spireStruck(this.game, spire);
        sourceResolve?.(s);
      };
    }

    const strike = {
      x, y, radius, damage, hitsPlayer, plane, hutPlane, source, attacker, onResolve,
      warningTimer: delay,
      warningDuration: delay,
      flashTimer: 0,
      flashFired: false,
      done: false
    };
    this.strikes.push(strike);
    return strike;
  }

  update(deltaTime) {
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const s = this.strikes[i];

      if (s.warningTimer > 0) {
        s.warningTimer -= deltaTime;
        if (s.warningTimer <= 0) {
          this._resolveStrike(s);
          s.warningTimer = 0;
          s.flashTimer = FLASH_DURATION;
          s.flashFired = true;
        }
      } else if (s.flashTimer > 0) {
        s.flashTimer -= deltaTime;
        if (s.flashTimer <= 0) {
          s.done = true;
        }
      }

      if (s.done) {
        this.strikes.splice(i, 1);
      }
    }
  }

  _resolveStrike(s) {
    const game = this.game;
    if (!game) return;

    // Active-layer accessor, not currentRoom directly — freezeSurfaceRoom()
    // empties currentRoom.enemies while a hut/dungeon/maze interior is
    // active, which silently no-op'd this whole method in any interior (#281).
    const enemies = game._activeEnemies?.() || [];

    // Enemy damage — plane-gated, circle test on enemy center
    for (const enemy of enemies) {
      if (enemy === s.attacker) continue;   // nobody is hurt by their own lightning
      if (planeOf(enemy) !== s.plane) continue;
      if (enemyInRadius(enemy, s.x, s.y, s.radius, 'center')) {
        // An Imbue-capable enemy takes the bolt as its electric Imbue instead.
        if (absorbsZap(enemy)) continue;
        if (immuneToCurrent(enemy)) continue;
        enemy.takeDamage(s.damage);
        const at = enemyVisualAnchor(enemy);
        game.combatSystem.createDamageNumber(s.damage, at.x, at.y, '#ffff88');
      }
    }

    // Player damage — only when hitsPlayer is on AND player shares the plane
    if (s.hitsPlayer && game.player && planeOf(game.player) === s.plane) {
      const px = game.player.position.x + GRID.CELL_SIZE / 2;
      const py = game.player.position.y + GRID.CELL_SIZE / 2;
      const dx = px - s.x;
      const dy = py - s.y;
      if (Math.sqrt(dx * dx + dy * dy) <= s.radius) {
        const result = game.player.takeDamage(s.damage, s.attacker
          ? { attacker: s.attacker, element: 'electric' }
          : { cause: DEATH_CAUSES.lightning, element: 'electric' });
        game.physicsSystem.applyDamageKnockback(game.player, result, s.x, s.y);
      }
    }

    // Strike on (or near) water: charge the body of water — the cascade
    // spreads tile-to-tile from the impact point at a fixed rate.
    // Strikes land on the surface plane: seedNear also reaches slime trail
    // stamps (plane 0 default), and the strike sets off any placed trap in
    // its blast radius (TrapSystem electric trigger).
    game.electricitySystem?.seedNear(s.x, s.y, s.radius, { initialCharge: s.electricityCharge, hutPlane: s.hutPlane });
    game.trapSystem?.triggerElectricAt(s.x, s.y, s.radius, 0);
    game.bossSystem?.spikeBallSystem.onLightning(s);
    chargeManaRocks(game, s);

    // Spark burst — simple particles with gravity, parabolic arc
    const sparks = createLightningSparks(s.x, s.y);
    for (const spark of sparks) {
      spark.hutPlane = s.hutPlane;
      game.particles.push(spark);
    }

    game.audioSystem?.playSFX?.('thunder', THUNDER_VOLUME);

    s.onResolve?.(s);
  }

  createChainLightning(source, hitEnemy, enemies) {
    const game = this.game;
    game.audioSystem?.playSFX('lightning');
    const chainRange = 80;
    const chainDamage = source.damage * 0.5;
    const maxChains = source.chainCount || 3;

    let chained = 0;
    const alreadyHit = new Set([hitEnemy]);
    let currentEnemy = hitEnemy;
    // The struck enemy took the full current (zap pip 3); each hop carries
    // one pip less than the link before it. A hop past pip 1 still deals its
    // damage but no longer zaps.
    let pips = MAX_PIPS;

    while (chained < maxChains) {
      let nearestEnemy = null;
      let nearestDist = Infinity;
      // The hop leaves from where the last link is drawn (a Great Hand's
      // palm), not its frame corner.
      const hopFrom = enemyEffectSource(currentEnemy);
      for (const enemy of enemies) {
        if (alreadyHit.has(enemy)) continue;
        if (!inSamePlane(hitEnemy, enemy)) continue;
        const dist = enemyNearestPoint(enemy, hopFrom.x, hopFrom.y, 'corner', chainRange).dist;
        if (dist < chainRange && dist < nearestDist) {
          nearestEnemy = enemy;
          nearestDist = dist;
        }
      }
      if (!nearestEnemy) break;

      const isWet = nearestEnemy.isWet && nearestEnemy.isWet();
      const actualDamage = isWet ? chainDamage * 2 : chainDamage;
      const stunDur = isWet ? 3.5 : 2.0;
      nearestEnemy.takeDamage(actualDamage);
      pips -= 1;
      if (pips > 0) nearestEnemy.applyStatusEffect('zap', stunDur, pips);
      const at = enemyVisualAnchor(nearestEnemy);
      game.combatSystem.createDamageNumber(actualDamage, at.x, at.y, '#00ffff');
      if (isWet) {
        game.combatSystem.createDamageNumber('ϟ', at.x, at.y - 12, '#ffff00');
      }

      // Each end of the arc sits on its enemy as drawn (enemyVisualAnchor).
      const from = enemyVisualAnchor(currentEnemy, (currentEnemy.width || GRID.CELL_SIZE) / 2);
      const to = enemyVisualAnchor(nearestEnemy, (nearestEnemy.width || GRID.CELL_SIZE) / 2);
      game.combatSystem.chainArcs.push({
        x1: from.x,
        y1: from.y,
        x2: to.x,
        y2: to.y,
        color: isWet ? '#ffff66' : '#88ddff',
        timer: 0.18,
        duration: 0.18
      });

      alreadyHit.add(nearestEnemy);
      currentEnemy = nearestEnemy;
      chained++;
    }
  }

  reset() {
    this.strikes = [];
  }

  getStrikes() {
    return this.strikes;
  }
}

// Spark factory — upward-hemisphere launch with gravity for a parabolic arc.
// Returns simple particle objects (not Particle class) so the main.js simple-
// particle update path handles vx/vy/gravity integration directly.
function createLightningSparks(x, y, count = 14) {
  const sparks = [];
  // Small marks only — no `*` or `+` (those render full-cell)
  const chars = ['·', '`', "'", '.'];
  const colors = ['#ffff88', '#ffffff', '#ffee44', '#aaddff'];
  for (let i = 0; i < count; i++) {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.3;
    const speed = 45 + Math.random() * 55;   // ~½ previous reach
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;
    const life = 0.4 + Math.random() * 0.3;
    sparks.push({
      x, y,
      vx, vy,
      gravity: 320,                          // matched to lower launch speed
      char: chars[Math.floor(Math.random() * chars.length)],
      color: colors[Math.floor(Math.random() * colors.length)],
      life,
      maxLife: life
    });
  }
  return sparks;
}
