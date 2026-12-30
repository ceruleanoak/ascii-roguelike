/**
 * EnemySpawnSystem - Handles all mid-combat enemy spawning
 *
 * Responsibilities:
 * - Collect and process spawn requests from enemy update results (spawning config)
 * - Enforce the room enemy cap (max 10 enemies)
 * - Handle spawn-on-death behavior
 * - Notify parent spawners when a spawned enemy dies
 */

import { SplitOnDamageMechanic } from '../entities/enemyMechanics/SplitOnDamageMechanic.js';

export class EnemySpawnSystem {
  constructor(game) {
    this.game = game;
    this._pendingRequests = [];
  }

  /**
   * Queue a spawn request from an enemy's update result.
   * Call this during the enemy update loop when updateResult.shouldSpawn is true.
   */
  queueRequest(spawner, spawnData) {
    this._pendingRequests.push({ spawner, spawnData });
  }

  /**
   * Process all queued spawn requests.
   * Call this after the enemy update loop, before combat updates.
   */
  flush() {
    for (const request of this._pendingRequests) {
      if (this.game._activeEnemies().length >= 10) break;
      const newEnemies = this.game.roomGenerator.spawnEnemiesFrom(
        this.game,
        request.spawner,
        request.spawnData
      );
      for (const newEnemy of newEnemies) {
        // Generic spawner registration (active/lifetime counts)
        if (typeof request.spawner.registerSpawn === 'function' && request.spawner.spawning) {
          request.spawner.registerSpawn(newEnemy);
        }
        // Giant Slime split linkage: tag child with parent + reform fields
        const link = request.spawnData._splitChildLink;
        if (link) {
          SplitOnDamageMechanic.registerSplitChild(link.parent, newEnemy, link);
        }
      }
      this.game._activeEnemies().push(...newEnemies);
    }
    this._pendingRequests = [];
  }

  /**
   * Handle spawn-on-death behavior and parent spawner notification.
   * Call this when an enemy's hp reaches 0, before removing it from the room.
   */
  handleEnemyDeath(enemy) {
    if (enemy.spawning && enemy.spawning.spawnOnDeath) {
      const deathSpawns = this.game.roomGenerator.spawnEnemiesFrom(this.game, enemy, {
        spawnChar: enemy.spawning.spawnChar,
        spawnCount: enemy.spawning.spawnOnDeathCount || 3,
        spawnRange: enemy.spawning.spawnRange,
        spawnerPosition: { x: enemy.position.x, y: enemy.position.y }
      });
      this.game._activeEnemies().push(...deathSpawns);
    }

    if (enemy.spawner) {
      enemy.spawner.notifySpawnDeath(enemy);
    }

    // Split-child notifies parent so reform tracking stays accurate
    if (enemy.parentRef) {
      SplitOnDamageMechanic.notifySplitChildGone(enemy.parentRef, enemy, false);
      enemy.parentRef = null;
    }

    // Release a grab this enemy was holding — Recover's `lockPlayer` variant
    // (enemyStates/recover.js) has no death hook of its own, and without this
    // a killed grabber leaves the player permanently rooted.
    const player = this.game.player;
    if (player?.grabbedBy === enemy) {
      player.grabbed = false;
      player.grabbedBy = null;
    }

    // A bat killed while latched lets go. Damage breaks a sap through
    // takeDamage, but a burn or poison tick kills without it, and the dead bat
    // stayed in player.activeSappingBats: the player kept its slow until REST (#500).
    const sappers = enemy.sappingTarget?.activeSappingBats;
    const idx = sappers ? sappers.indexOf(enemy) : -1;
    if (idx !== -1) sappers.splice(idx, 1);
    enemy.sapping = false;
    enemy.sappingTarget = null;
  }
}
