import { beginRusalkaCall } from './RusalkaCall.js';
import { GRID } from '../game/GameConfig.js';
import { FISHING_TABLES, pickRandomCatch } from '../data/fishingTables.js';
import { Bobber } from '../entities/Bobber.js';
import { FishEntity } from '../entities/FishEntity.js';
import { Item } from '../entities/Item.js';
import { tagLootLayer } from './PlaneSystem.js';
import { RewardObject } from '../entities/RewardObject.js';
import { Rusalka } from '../entities/Rusalka.js';
import { spawnMireToad } from './MireLake.js';

// What a stranded ambient fish becomes in hand: the same Fish a landed catch gives.
const STRANDED_FISH_ITEM = '∝';

const STATES = {
  IDLE: 'IDLE',
  CHARGING: 'CHARGING',
  BOBBING: 'BOBBING',
  BITE_WINDOW: 'BITE_WINDOW',
  WINDOW_CLOSED: 'WINDOW_CLOSED'
};

const MAX_CHARGE_TIME = 1.5;
const BITE_WINDOW_DURATION = 0.5;
const FISH_SPAWN_INTERVAL_MIN = 3.0;
const FISH_SPAWN_INTERVAL_MAX = 8.0;
const FISH_SEARCH_RADIUS = GRID.CELL_SIZE * 6; // How far to scan for water tiles to place fish
const CAST_WATER_RADIUS = GRID.CELL_SIZE * 8;  // Max cast distance to find water
// How far a cast reaches a Sunken Glint — the same reach as casting at a fish.
const GLINT_CAST_REACH = GRID.CELL_SIZE * 4;

/**
 * FishingSystem — state machine for the fishing minigame.
 *
 * States:
 *   IDLE → CHARGING (hold space with pole) → BOBBING (release space)
 *        → BITE_WINDOW (0.5s) → WINDOW_CLOSED (reset) → IDLE
 *
 * Movement is locked from startCharge() through BITE_WINDOW expiry.
 */
export class FishingSystem {
  constructor() {
    this.state = STATES.IDLE;
    this.chargeTime = 0;
    this.biteTimer = 0;     // countdown until bite occurs
    this.windowTimer = 0;   // countdown during BITE_WINDOW

    this.bobber = null;
    this.rewardObjects = [];
    this.rusalka = null;
    this.rusalkaHasAppeared = false; // True once a Rusalka has been summoned this run (never reset per room)
    // The Cure Rusalka (PolymorphSystem) appeared this room visit. The lethal
    // Rusalka stays away for the rest of the visit — otherwise the water-touch
    // respawn summoned her beside the healer, or onto the player the moment
    // the cure landed.
    this.cureRusalkaThisRoom = false;
    // Her voice before she surfaces (RusalkaCall): { x, y, needsWater, line, timer } or null.
    this.rusalkaCall = null;
    this.lakeWaterTime = 0; // seconds in a quiet, fished-out Lake's water (RusalkaCall)
    this.fishEntities = [];
    this.targetedFish = null; // The specific fish entity the current cast is aimed at
    this.targetedGlint = null; // The Sunken Glint the current cast is aimed at, if any
    this.maxFishCount = 3; // Decreases with each successful catch
    this.fishSpawnTimer = 0;
    this.rusalkaKilledPlayer = false;
    // Electrified water killed the fish this room visit — they drop Meat and
    // the minigame stays disabled until the player leaves the room.
    this.fishingElectrocuted = false;
  }

  // ── Condition checks ─────────────────────────────────────────────────────

  // A lava lake (red L, RoomGenerator.generateLakeTerrain) holds no fish.
  isLakeRoom(game) {
    return game.currentRoom?.letterTemplate?.name === 'Lake' && !game.currentRoom.lavaLake;
  }

  // Ocean ('O') rooms fish like lakes but roll the dedicated 'ocean' table
  // (ocean creatures + the sea supply line).
  isOceanRoom(game) {
    return game.currentRoom?.letterTemplate?.name === 'Ocean';
  }

  // The Maw Shadow's lake arena (the L_BOSS template, reached through the
  // Aquifer) fishes like a Lake — and a cast there wakes the Maw.
  isMawShadowRoom(game) {
    return !!game.currentRoom?.mawShadow;
  }

  isOpenWaterRoom(game) {
    return this.isLakeRoom(game) || this.isOceanRoom(game) || this.isMawShadowRoom(game);
  }

  // Fountain ('F') rooms support fishing with the FOUNTAIN_CATCHES table.
  // Treated as a "fishable room" parallel to Lake — same minigame, different table.
  isFountainRoom(game) {
    return game.currentRoom?.letterTemplate?.name === 'Fountain'
        || game.currentRoom?.type === 'FOUNTAIN';
  }

  isFishableRoom(game) {
    return this.isOpenWaterRoom(game) || this.isFountainRoom(game);
  }

  fishingZone(game) {
    if (this.isFountainRoom(game)) return 'fountain';
    if (this.isOceanRoom(game)) return 'ocean';
    return game.currentRoom?.zone || 'green';
  }

  roomCleared(game) {
    // A frozen room (player inside a hut/dungeon/maze) has its enemies parked
    // on _frozenEnemies, not actually defeated — don't read it as cleared.
    if (game.currentRoom?._frozenEnemies) return false;
    // Same count the exits unlock on (_countedEnemies): a Moose or Rabbit
    // that HuntingSystem brings in while the angler stands still is pacifist
    // and never clears by fighting, so it must not freeze the fish (#480).
    const enemies = game.currentRoom?.enemies;
    return !!enemies && game._countedEnemies(enemies).length === 0;
  }

  holdingFishingRod(game) {
    return game.player?.heldItem?.data?.isFishingRod === true;
  }

  nearFish(game) {
    if (!game.player || this.fishEntities.length === 0) return false;
    const px = game.player.position.x;
    const py = game.player.position.y;
    const threshold = GRID.CELL_SIZE * 4;
    return this.fishEntities.some(fish => {
      const dx = fish.position.x - px;
      const dy = fish.position.y - py;
      return dx * dx + dy * dy < threshold * threshold;
    });
  }

  // Nearest fountain water tile within casting range, or null.
  // Fountains have no ambient fish entities — the player just casts at the water.
  nearestFountainWater(game) {
    if (!game.player || !this.isFountainRoom(game)) return null;
    const objs = game.currentRoom?.backgroundObjects || [];
    const px = game.player.position.x;
    const py = game.player.position.y;
    const threshold = GRID.CELL_SIZE * 4;
    let nearest = null;
    let nearestDist = threshold * threshold;
    for (const obj of objs) {
      if (!obj.fountainWater || obj.destroyed) continue;
      const dx = obj.position.x - px;
      const dy = obj.position.y - py;
      const d = dx * dx + dy * dy;
      if (d < nearestDist) {
        nearestDist = d;
        nearest = obj;
      }
    }
    return nearest;
  }

  canFish(game) {
    if (!this.holdingFishingRod(game) || this.state !== STATES.IDLE) return false;
    // A Sunken Glint within reach can be hooked in any room it shines in,
    // cleared or not — it isn't a fish.
    if (this.nearestGlint(game)) return true;
    if (this.fishingElectrocuted) return false; // dead water — nothing left to catch
    if (!this.isFishableRoom(game) || !this.roomCleared(game)) return false;
    // Fountain rooms: cast at the water itself, no ambient fish required.
    if (this.isFountainRoom(game)) return this.nearestFountainWater(game) !== null;
    return this.nearFish(game);
  }

  // ── State transitions ─────────────────────────────────────────────────────

  startCharge(game) {
    this.state = STATES.CHARGING;
    this.chargeTime = 0;
    game.player.fishingLocked = true;
  }

  releaseCharge(game) {
    if (this.state !== STATES.CHARGING) return;

    const chargeRatio = Math.min(this.chargeTime / MAX_CHARGE_TIME, 1.0);

    // Lake: aim at the nearest fish entity. Fountain: aim at the nearest water tile.
    const px = game.player.position.x;
    const py = game.player.position.y;
    let targetX, targetY;
    const glint = this.nearestGlint(game);
    const fish = glint ? this.findNearestFish(game) : null;
    if (glint && !(fish && this._closer(game, fish, glint))) {
      // A Sunken Glint in reach takes the cast over any farther fish.
      this.targetedGlint = glint;
      this.targetedFish = null;
      targetX = glint.position.x;
      targetY = glint.position.y;
    } else if (this.isFountainRoom(game)) {
      const tile = this.nearestFountainWater(game);
      if (!tile) { this.resetMinigame(game); return; }
      targetX = tile.position.x;
      targetY = tile.position.y;
      this.targetedFish = null;
    } else {
      const nearest = this.findNearestFish(game);
      if (!nearest) { this.resetMinigame(game); return; }
      this.targetedFish = nearest;
      targetX = nearest.position.x;
      targetY = nearest.position.y;
    }

    // Bobber flies from player position to the target tile in a parabolic arc
    this.bobber = new Bobber(px, py, targetX, targetY, chargeRatio);

    // Bite timer starts AFTER bobber lands (-1 = not yet initialized)
    this.biteTimer = -1;
    this.state = STATES.BOBBING;
    game.audioSystem?.playSFX?.('fish_cast', 0.6);
  }

  onSpacePress(game) {
    if (this.state === STATES.BOBBING) {
      // Cancel fishing mid-cast — despawn the targeted fish
      this.cancelFishing(game);
      return;
    }

    if (this.state !== STATES.BITE_WINDOW) return;

    // A hooked Sunken Glint is reeled in, not caught: no fish, no catch table.
    if (this.targetedGlint) {
      game.sunkenGlintSystem.reelIn(this.targetedGlint);
      this.resetMinigame(game);
      return;
    }

    // Successful catch — despawn the targeted fish and reduce the population cap
    this.despawnTargetedFish();
    this.maxFishCount = Math.max(0, this.maxFishCount - 1);

    this.resolveCatch(game);
    this.resetMinigame(game);
  }

  cancelFishing(game) {
    this.despawnTargetedFish();
    this.resetMinigame(game);
  }

  despawnTargetedFish() {
    if (!this.targetedFish) return;
    const idx = this.fishEntities.indexOf(this.targetedFish);
    if (idx !== -1) this.fishEntities.splice(idx, 1);
    this.targetedFish = null;
  }

  resetMinigame(game) {
    this.bobber = null;
    this.targetedFish = null;
    this.targetedGlint = null;
    this.state = STATES.IDLE;
    this.chargeTime = 0;
    this.biteTimer = 0;
    this.windowTimer = 0;
    if (game?.player) {
      game.player.fishingLocked = false;
    }
  }

  // ── Catch resolution ──────────────────────────────────────────────────────

  resolveCatch(game) {
    // The Mire holds nothing but toads: every catch is another Mire Toad,
    // and the room is uncleared until it dies (MireLake.js).
    if (game.currentRoom?.mireLake) {
      if (this.bobber) spawnMireToad(game, this.bobber.position.x, this.bobber.position.y);
      return;
    }
    const zone = this.fishingZone(game);
    const table = FISHING_TABLES[zone];
    if (!table) return;

    // Check Rusalka (green zone only)
    if (table.rusalkaChance > 0 && Math.random() < table.rusalkaChance) {
      this.spawnRusalka(game);
      return;
    }

    const catchData = pickRandomCatch(zone);
    if (!catchData) return;

    this.spawnRewardObject(game, catchData);
  }

  spawnRewardObject(game, catchData) {
    if (!this.bobber) return;

    const reward = new RewardObject(
      this.bobber.position.x,
      this.bobber.position.y,
      catchData
    );
    this.rewardObjects.push(reward);
  }

  // The Cure Rusalka is arriving: dismiss any lethal Rusalka and keep her
  // away for the rest of this room visit.
  yieldToCureRusalka(player) {
    if (this.rusalka) {
      this.rusalka.cleanup(player);
      this.rusalka = null;
    }
    this.cureRusalkaThisRoom = true;
  }

  // A catch that hooks the Rusalka: her call rises from the bobber, and she
  // follows it whatever the player does (RusalkaCall).
  spawnRusalka(game) {
    if (!this.bobber) return;
    beginRusalkaCall(game, this.bobber.position.x, this.bobber.position.y);
  }

  spawnRusalkaAt(game, x, y) {
    // A cursed frog's Rusalka is the healer, never this one (see yieldToCureRusalka).
    if (game.cureRusalka || game.player?.polymorphCursed || this.cureRusalkaThisRoom) return;

    // Remove any existing Rusalka first
    if (this.rusalka) {
      this.rusalka.cleanup(game.player);
    }

    this.rusalka = new Rusalka(x, y);
    this.rusalkaHasAppeared = true;
    game.audioSystem?.playSFX?.('rusalka_appear');
    // Rusalka is updated by FishingSystem.update() and rendered by ExploreRenderer
    // (not added to neutralCharacters to avoid double-update)
  }

  // ── Update ────────────────────────────────────────────────────────────────

  update(dt, game) {
    if (!game.currentRoom) return;

    // Update state machine
    switch (this.state) {
      case STATES.CHARGING:
        this.chargeTime = Math.min(this.chargeTime + dt, MAX_CHARGE_TIME);
        break;

      case STATES.BOBBING:
        if (this.bobber) this.bobber.update(dt);

        if (this.bobber && !this.bobber.flying) {
          // Bobber has landed — in a Maw Shadow room nothing bites: the
          // Maw wakes instead, the cast is dropped and the fish scatter.
          if (this.isMawShadowRoom(game)) {
            this.cancelFishing(game);
            this.fishEntities = [];
            game.bossSystem.mawShadowSystem.wake();
            break;
          }
          // Bobber has landed — initialize bite timer on first landed frame
          if (this.biteTimer < 0) {
            // A glint doesn't swim off to think it over: the hook snags it soon.
            this.biteTimer = this.targetedGlint ? 1.0 + Math.random() : 2.0 + Math.random() * 6.0;
          }
          this.biteTimer -= dt;
          if (this.biteTimer <= 0) {
            // Bite! Hide bobber, start window
            this.bobber.visible = false;
            this.windowTimer = BITE_WINDOW_DURATION;
            this.state = STATES.BITE_WINDOW;
            game.audioSystem?.playSFX?.('fish_bite', 0.7);
          }
        }
        break;

      case STATES.BITE_WINDOW:
        this.windowTimer -= dt;
        if (this.windowTimer <= 0) {
          // Window expired — unlock and return to IDLE
          this.resetMinigame(game);
        }
        break;

      case STATES.WINDOW_CLOSED:
        this.resetMinigame(game);
        break;
    }

    // Update reward objects
    for (let i = this.rewardObjects.length - 1; i >= 0; i--) {
      const reward = this.rewardObjects[i];
      if (!reward.alive) {
        this.rewardObjects.splice(i, 1);
        continue;
      }
      reward.update(dt, game.player?.position);
    }

    // Update Rusalka (managed here, not in neutralCharacters)
    if (this.rusalka) {
      if (!this.rusalka.alive) {
        this.rusalka.cleanup(game.player);
        this.rusalka = null;
      } else {
        this.rusalka.update(dt, game);
      }
    }

    // Spawn ambient fish when room is cleared — open water (Lake/Ocean) only.
    // Fountains are fishable but visually a clean sanctuary; the fountain
    // catch table is rolled at cast time, no ambient fish needed.
    if (this.isOpenWaterRoom(game) && this.roomCleared(game)) {
      // Electrified water kills fish on contact (the cascade front sweeps the
      // lake and pops them one by one into Meat drops).
      this.checkFishElectrocution(game);

      this.fishSpawnTimer -= dt;
      if (this.fishSpawnTimer <= 0 && !this.fishingElectrocuted) {
        this.spawnAmbientFish(game);
        this.fishSpawnTimer = FISH_SPAWN_INTERVAL_MIN +
          Math.random() * (FISH_SPAWN_INTERVAL_MAX - FISH_SPAWN_INTERVAL_MIN);
      }

      // Update existing fish
      for (let i = this.fishEntities.length - 1; i >= 0; i--) {
        this.fishEntities[i].update(dt);
        if (this.fishEntities[i].gone) this.fishEntities.splice(i, 1);
      }
      this.updateStranding(game);
    }
  }

  /**
   * Kill any fish whose water tile is electrified: the fish pops into a Meat
   * ('m') ingredient drop, and fishing is disabled for the rest of this room
   * visit (the catch is dead — nothing left to hook). An in-progress cast is
   * cancelled so the player isn't stuck waiting on a bite from a dead lake.
   */
  checkFishElectrocution(game) {
    if (this.fishEntities.length === 0) return;
    const C = GRID.CELL_SIZE;
    const electrifiedCells = new Set();
    for (const obj of game.currentRoom?.backgroundObjects ?? []) {
      if (obj.destroyed || !obj.isWater?.()) continue;
      if (obj.waterState !== 'electrified') continue;
      electrifiedCells.add(`${Math.round(obj.position.x / C)},${Math.round(obj.position.y / C)}`);
    }
    if (electrifiedCells.size === 0) return;

    for (let i = this.fishEntities.length - 1; i >= 0; i--) {
      const fish = this.fishEntities[i];
      const key = `${Math.round(fish.position.x / C)},${Math.round(fish.position.y / C)}`;
      if (!electrifiedCells.has(key)) continue;

      this.fishEntities.splice(i, 1);
      this.fishingElectrocuted = true;
      game.lootSystem?.spawnIngredientDrop?.('m', fish.position.x, fish.position.y);
      game.combatSystem?.createDamageNumber?.('ϟ', fish.position.x, fish.position.y - C * 0.5, '#ffff00');

      // Cancel an in-flight cast (charging/bobbing/bite) — the lake is dead.
      if (this.state !== STATES.IDLE) {
        this.state = STATES.IDLE;
        this.bobber = null;
        this.chargeTime = 0;
        this.biteTimer = 0;
        this.windowTimer = 0;
        this.targetedFish = null;
        if (game.player) game.player.fishingLocked = false;
      }
    }
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  // The nearest undiscovered Sunken Glint within a cast's reach, or null.
  nearestGlint(game) {
    return game.sunkenGlintSystem?.findNearby(GLINT_CAST_REACH, { castable: true }) ?? null;
  }

  // Is `a` nearer the player than `b`?
  _closer(game, a, b) {
    const { x, y } = game.player.position;
    return Math.hypot(a.position.x - x, a.position.y - y) < Math.hypot(b.position.x - x, b.position.y - y);
  }

  /**
   * Returns the nearest fish entity to the player.
   * The bobber always lands on that fish's tile.
   */
  findNearestFish(game) {
    if (!game.player || this.fishEntities.length === 0) return null;
    const px = game.player.position.x;
    const py = game.player.position.y;
    let nearest = null;
    let nearestDist = Infinity;
    const water = this._waterCells(game);
    for (const fish of this.fishEntities) {
      if (fish.leaving || this._isStranded(fish, water)) continue; // on bared sand: grabbed, not fished; leaving: gone
      const dx = fish.position.x - px;
      const dy = fish.position.y - py;
      const dist = dx * dx + dy * dy;
      if (dist < nearestDist) {
        nearestDist = dist;
        nearest = fish;
      }
    }
    return nearest;
  }

  /**
   * Finds the water tile whose distance from the player best matches
   * the preferred cast distance derived from chargeRatio (0=near, 1=far).
   */
  findWaterTileAtDistance(game, chargeRatio) {
    if (!game.player) return null;

    const playerX = game.player.position.x;
    const playerY = game.player.position.y;
    const minDist = GRID.CELL_SIZE * 2;
    const preferredDist = minDist + chargeRatio * (CAST_WATER_RADIUS - minDist);

    let best = null;
    let bestDelta = Infinity;

    for (const obj of game._activeBackgroundObjects()) {
      if (obj.char !== '~') continue;

      const dx = obj.position.x - playerX;
      const dy = obj.position.y - playerY;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist > CAST_WATER_RADIUS) continue;

      const delta = Math.abs(dist - preferredDist);
      if (delta < bestDelta) {
        bestDelta = delta;
        best = obj;
      }
    }

    return best ? { x: best.position.x, y: best.position.y } : null;
  }

  spawnAmbientFish(game) {
    if (this.fishEntities.length >= this.maxFishCount) return;

    const allWater = game._activeBackgroundObjects().filter(o => o.char === '~' || o.char === '=');
    if (allWater.length === 0) return;

    // Build a set of occupied grid cells for fast adjacency lookup
    const waterSet = new Set(
      allWater.map(o => `${Math.round(o.position.x / GRID.CELL_SIZE)},${Math.round(o.position.y / GRID.CELL_SIZE)}`)
    );

    // Only spawn on tiles that have at least 2 cardinal-direction water
    // neighbors. Electrified tiles are excluded — no fish surfaces into a
    // live current (checkFishElectrocution would just kill it next frame).
    const eligible = allWater.filter(tile => {
      if (tile.waterState === 'electrified') return false;
      const col = Math.round(tile.position.x / GRID.CELL_SIZE);
      const row = Math.round(tile.position.y / GRID.CELL_SIZE);
      let neighbors = 0;
      if (waterSet.has(`${col},${row - 1}`)) neighbors++;
      if (waterSet.has(`${col},${row + 1}`)) neighbors++;
      if (waterSet.has(`${col - 1},${row}`)) neighbors++;
      if (waterSet.has(`${col + 1},${row}`)) neighbors++;
      return neighbors >= 2;
    });

    if (eligible.length === 0) return;

    const tile = eligible[Math.floor(Math.random() * eligible.length)];
    this.fishEntities.push(new FishEntity(tile.position.x, tile.position.y));
  }

  // Called when a melee blade attack hits a reward object.
  // spawnIngredientFn: (char, x, y) => void  (INGREDIENTS namespace)
  // spawnSpecialFn:    (specialKey, x, y) => void  (optional; ITEMS keys or sentinels like 'fairy')
  hitRewardObject(reward, spawnIngredientFn, spawnSpecialFn = null) {
    if (!reward.alive) return;
    reward.alive = false;

    // Ingredients fan out in a ring, as a Stick Bundle's break does (dropEffect
    // spawnMultiple in InteractionSystem).
    const count = reward.drops.length;
    const scatter = () => (Math.random() - 0.5) * GRID.CELL_SIZE * 2;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      spawnIngredientFn(reward.drops[i], reward.position.x, reward.position.y, angle);
    }
    if (spawnSpecialFn && reward.specialDrops) {
      for (const specialKey of reward.specialDrops) {
        spawnSpecialFn(
          specialKey,
          reward.position.x + scatter(),
          reward.position.y + scatter()
        );
      }
    }
  }

  // Cuts a catch open in the world: ingredients drop as loot, specials as
  // items, and a fairy catch flies free (unless the fairies are angered).
  // Used for a player's blade and the shore Fisherman's (ShoreFishermanSystem).
  cutRewardObject(game, reward) {
    this.hitRewardObject(
      reward,
      (char, x, y, angle) => game.lootSystem.spawnIngredientDrop(char, x, y, angle, reward),
      (specialKey, x, y) => {
        if (specialKey === 'fairy') {
          if (game.fairiesAngered) return;
          game.cursedRunSystem.releaseWildFairy(game, x, y);
          return;
        }
        game.lootSystem.spawnItemDrop(specialKey, x, y, null, null);
      }
    );
  }

  checkRewardObjectHits(game, meleeAttacks) {
    if (!this.rewardObjects.length || !meleeAttacks.length) return;
    for (const attack of meleeAttacks) {
      if (!attack.isBlade) continue;
      const atkX = attack.position.x, atkY = attack.position.y;
      const atkR = (attack.radius || GRID.CELL_SIZE) + GRID.CELL_SIZE;
      for (const reward of this.rewardObjects) {
        if (!reward.alive) continue;
        const dx = reward.position.x + GRID.CELL_SIZE / 2 - atkX;
        const dy = reward.position.y + GRID.CELL_SIZE / 2 - atkY;
        if (dx * dx + dy * dy < atkR * atkR) {
          this.cutRewardObject(game, reward);
        }
      }
    }
  }

  // Direct SPACE pickup for catches flagged directPickupItem (currently just
  // "Fish") — grabbed straight out of the air like Bread, no blade needed.
  // Returns the granted ITEMS key, or null if nothing was in range.
  // A fish stranded on bared sand (the Ocean's Low Tide or Ebb drained its
  // water from under it) is grabbed the same way.
  trySpacePickup(game) {
    if (!game.player) return false;
    let char;
    const reward = this.reachableFishReward(game.player);
    if (reward) {
      this.takeReward(reward);
      char = reward.directPickupItem;
    } else {
      const fish = this.strandedFishNear(game);
      if (!fish) return false;
      this.fishEntities.splice(this.fishEntities.indexOf(fish), 1);
      this.maxFishCount = Math.max(0, this.maxFishCount - 1);
      char = STRANDED_FISH_ITEM;
    }
    const grabbed = tagLootLayer(game, new Item(char, game.player.position.x, game.player.position.y));
    game.items.push(grabbed);
    game.physicsSystem.addEntity(grabbed);
    game.tryPickupItem();
    return true;
  }

  // Marks the fish the Ocean's tide has left on bared sand, and sends one off
  // once the water is back under it: a fish that was left stranded does not
  // stay to be fished (FishEntity.swimOff). It was not caught, so the room's
  // catch (maxFishCount) is not spent.
  updateStranding(game) {
    if (this.fishEntities.length === 0) return;
    const water = this._waterCells(game);
    for (const fish of this.fishEntities) {
      if (fish.leaving) continue;
      const stranded = this._isStranded(fish, water);
      if (fish.stranded && !stranded) fish.swimOff();
      fish.stranded = stranded;
    }
  }

  /** Cells holding live water ('~'/'=') in the active layer. */
  _waterCells(game) {
    const cells = new Set();
    for (const o of game._activeBackgroundObjects()) {
      if (o.destroyed || (o.char !== '~' && o.char !== '=')) continue;
      cells.add(`${Math.round(o.position.x / GRID.CELL_SIZE)},${Math.round(o.position.y / GRID.CELL_SIZE)}`);
    }
    return cells;
  }

  /** Is this ambient fish on a cell with no water left under it? */
  _isStranded(fish, waterCells) {
    const col = Math.round(fish.position.x / GRID.CELL_SIZE), row = Math.round(fish.position.y / GRID.CELL_SIZE);
    return !waterCells.has(`${col},${row}`);
  }

  /** The first stranded ambient fish within grab reach of the player, or null. Not removed. */
  strandedFishNear(game) {
    if (this.fishEntities.length === 0) return null;
    const water = this._waterCells(game);
    const radius = GRID.CELL_SIZE * 1.5;
    const { x, y } = game.player.position;
    for (const fish of this.fishEntities) {
      if (fish.leaving || !this._isStranded(fish, water)) continue;
      const dx = fish.position.x - x, dy = fish.position.y - y;
      if (dx * dx + dy * dy <= radius * radius) return fish;
    }
    return null;
  }

  /** The first direct-pickup catch within grab reach of `player`, or null. Not removed. */
  reachableFishReward(player) {
    const radius = GRID.CELL_SIZE * 1.5;
    for (const reward of this.rewardObjects) {
      if (!reward.alive || !reward.directPickupItem) continue;
      const dx = reward.position.x - player.position.x, dy = reward.position.y - player.position.y;
      if (dx * dx + dy * dy <= radius * radius) return reward;
    }
    return null;
  }

  /** Removes a catch from the water and the roster, whether grabbed or bottled. */
  takeReward(reward) {
    reward.alive = false;
    this.rewardObjects.splice(this.rewardObjects.indexOf(reward), 1);
  }

  resetForNewRoom(player = null) {
    // Clean up all fishing state when entering a new room
    if (this.rusalka) {
      this.rusalka.cleanup(player);
      this.rusalka = null;
    }
    this.state = STATES.IDLE;
    this.bobber = null;
    this.chargeTime = 0;
    this.biteTimer = 0;
    this.windowTimer = 0;
    this.rewardObjects = [];
    this.fishEntities = [];
    this.maxFishCount = 3;
    this.fishSpawnTimer = 0;
    this.rusalkaKilledPlayer = false;
    this.cureRusalkaThisRoom = false;
    this.rusalkaCall = null;
    this.lakeWaterTime = 0;
    this.fishingElectrocuted = false; // dead water is per-room — new room, new fish
    // rusalkaHasAppeared is intentionally NOT reset — it's a permanent run toggle
    if (player) {
      player.fishingLocked = false;
    }
  }

  get STATES() {
    return STATES;
  }
}
