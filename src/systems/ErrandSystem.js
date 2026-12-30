import { GRID } from '../game/GameConfig.js';
import { ErrandCharacter } from '../entities/ErrandCharacter.js';
import { Item } from '../entities/Item.js';
import { tagLootLayer } from './PlaneSystem.js';
import { Enemy } from '../entities/Enemy.js';
import { applyZoneCombatModifiers } from '../data/zones.js';
import { SHED_KEY_CHAR, INGREDIENTS } from '../data/items.js';
import { findSafeSpawnPosition } from './safeSpawn.js';

/**
 * Three-stage trade progression.
 *
 * Stage 0 — rare ingredient → good item (tier-2 weapon/armor)
 * Stage 1 — low-tier item   → medium-tier item
 * Stage 2 — medium-tier item → legendary item  (repeats indefinitely)
 *
 * The first Stage 2 trade completes every tier and also drops the Shed Key.
 */
const STAGE_CONFIG = [
  {
    // Stage 0: rare ingredient for a solid tier-2 weapon or armor
    // Metal, Teeth, Fire Essence, Arrowhead, Axe head, Cloth, Moss.
    // Not Scale (epic), nor Eye or Silk: enemies drop Eye on under 1% of kills
    // and Silk almost never (Maze loot, rare neutral-room offers), so asking for
    // either stalled the first trade for most of a run. Not Ice or Slurry
    // either: they don't open the errand (user, 2026-11-16).
    requestPool: ['M', 't', 'F', '△', '⊿', '▤', '❦'],
    rewardPool:  ['‡', 'ᛉ', '⇒', '⊤', 'X', '⛓', '𐤄', '𐤂'],
    isIngredient: true
  },
  {
    // Stage 1: starter weapon (or a plain bottled consumable) for a strong
    // mid-tier weapon or armor
    requestPool: ['¬', '†', ')', '/', '↑', '◐'],  // tier-1 starters, Bottle of Mud
    rewardPool:  ['⌐', 'ᚺ', 'ᛟ', 'ᛏ', '✺', '𐤆'],
    isIngredient: false
  },
  {
    // Stage 2: mid-tier item for legendary — repeats on subsequent trades
    requestPool: ['‡', 'ᛉ', '⇒', '⊤', 'X', '⌐', '𐤄', '⛓', '𐤂', '𐤆'],
    rewardPool:  ['⚒', 'ᚨ', '⇒', '✦', '♦', '∞', '𐤓', '𐤉', '𐤏', 'ᚲ'],
    isIngredient: false
  }
];

// Coins the Betrayed Traveler drops when killed (rollSlainDrops).
const SLAIN_COIN_REWARD = 5;

// Now and then a trade pays an Artifact instead of the stage's reward. Same
// one-in-ten rate as the Shop's Artifact row (shopPricing.js), and rolled at
// the trade, not when the request is picked, so nothing about the traveler
// gives it away. The stage still advances: the Artifact is the reward, not a
// consolation. It's the item the traveler buys for 3 coins in the side trade
// (tryGiveArtifact), so the player can always turn it straight back to coin.
const ARTIFACT_CHAR = '⚜';
const ARTIFACT_REWARD_CHANCE = 0.10;

// The first hit on the traveler is forgiven with this line; the next betrays it.
const WARNING_LINE = 'HEY! ONE MORE LIKE THAT AND WE ARE DONE.';
// After the warning, hits are ignored this long so one swing (a thrust or
// whip lands several hitboxes on the same target) can't warn and betray at once.
const WARNING_GRACE_MS = 600;

/**
 * ErrandSystem
 *
 * Manages the persistent errand quest loop tied to the E exit-letter room type.
 *
 * Lifecycle:
 *   1. Player enters an E room → enemies spawn normally.
 *   2. Room cleared → onRoomClear(player, room): starts first errand, returns ErrandCharacter.
 *   3. Player re-enters any E room with active errand → main.js calls
 *      spawnErrandCharacter(room) after clearing enemies from the room.
 *   4. Player without the requested item, close enough to talk → SPACE opens
 *      ErrandCharacter's dialogue (flavor text naming the request).
 *   5. Player holding the requested item (or ingredient), close, presses SPACE →
 *      tryOpenMenu() opens a bare confirm popup instead of trading immediately
 *      (simplified version of RidgeSystem's bridge-donation confirm). SPACE
 *      again (menu open) → confirmGive(): removes item, returns reward data.
 *      SHIFT, or walking out of range, → closeMenu(): cancels, no trade.
 *   6. Stage advances (capped at 2); ErrandCharacter requests the next item.
 *   7. Death → resetOnDeath(): wipes state for a clean new run.
 *   8. Attacking the traveler (feature-inbox, Errand-only special case — not
 *      general NeutralCharacter attackability): the first hit only draws a
 *      warning line; the second permanently flips it hostile for the rest of
 *      the run: see checkAttackHit()/_becomeHostile().
 *   9. Killing the Betrayed Traveler drops its purse — 5 Coins and the Shed
 *      Key if not yet given — and ends it for the rest of the run: no
 *      traveler, friendly or hostile, appears anywhere again. See
 *      rollSlainDrops() and the `slain` gates in createTraveler(),
 *      replaceBetrayedTravelers(), and spawnHostileEnemy().
 *
 * The same traveler also stands on Settlement ground and in 'neutral_npc'
 * hut floors. Every site builds it through createTraveler(), and every
 * interaction (SPACE trade, Artifact side trade, popup, walk-away close,
 * attack) finds it in `interiorManager.activeNpcs()`, the player's current
 * layer. That keeps the hut, Settlement, and E room behaving the same.
 */
export class ErrandSystem {
  constructor(game = null) {
    this.game = game;        // read only for the Cursed Run's Forsaken check (createTraveler)
    this.activeErrand = null; // { requestedItem: char, rewardIndex: number, stage: number }
    this.stage = 0;           // 0 | 1 | 2
    // Confirm popup gate — mirrors game.bridgeMenuOpen, but kept internal since
    // ErrandSystem already owns activeErrand/stage itself rather than on `game`.
    // null = closed; otherwise the glyph on offer: the requested item (the
    // stage trade) or the Artifact (the side trade). Both trades confirm first.
    this.menuOffer = null;
    this.shedKeyGiven = false; // Final stage traded once — the Shed Key came with it
    this.hostile = false;     // Attacked the traveler — permanent for the run (resetOnDeath wipes it)
    this.slain = false;       // Betrayed Traveler killed — gone for the rest of the run (resetOnDeath wipes it)
    this.warned = false;      // Hit once and warned — the next hit betrays it (resetOnDeath wipes it)
    this.warnedAt = 0;        // performance.now() of the warning, for WARNING_GRACE_MS
  }

  // ── Hooks called by main.js ─────────────────────────────────────────────────

  /**
   * Called when an E room is cleared for the first time (no active errand).
   * Initialises the errand and returns the ErrandCharacter to spawn, or null.
   * @param {Player} player
   * @returns {ErrandCharacter|null}
   */
  onRoomClear(player, room) {
    if (this.activeErrand) return null; // Already have an active quest

    this._pickRequest(player);
    if (!this.activeErrand) return null;

    return this.spawnErrandCharacter(room);
  }

  /**
   * Spawn a new ErrandCharacter at (or near) room centre using the current
   * request. (Used both by onRoomClear and by main.js on re-entering an E
   * room.)
   * @param {object} [room] Current room — used to steer the spawn off
   *   liquid/collision tiles (e.g. lava landing on room centre in RED zone).
   *   Falls back to the raw centre point when omitted.
   * @returns {ErrandCharacter|null}
   */
  spawnErrandCharacter(room) {
    const { x, y } = findSafeSpawnPosition(room);
    return this.createTraveler(x, y);
  }

  /**
   * The one way a traveler is built, wherever it stands: E room, Settlement
   * ground, or a hut floor. `seed` starts an errand when none is active
   * (Settlement and hut travelers can be met before any E room is cleared).
   * Built even after a betrayal: hostility is resolved when the player enters
   * the layer (replaceBetrayedTravelers, or the E room branch of
   * spawnRoomNeutralCharacters), so every site turns hostile the same way.
   * The request shown is only a starting value:
   * ErrandCharacter.update re-reads activeErrand every frame, because a
   * Settlement traveler is built at room generation and can outlive a trade
   * made somewhere else.
   */
  createTraveler(x, y, { seed = false, player = null } = {}) {
    if (this.slain) return null; // Killed this run — no site builds it again
    // Forsaken on a Cursed Run (CursedRunSystem.forsake) — likewise gone.
    if (this.game?.cursedRunSystem?.isForsaken(this.game, ErrandCharacter)) return null;
    if (!this.activeErrand && seed) this._pickRequest(player);
    if (!this.activeErrand) return null;
    return new ErrandCharacter(x, y, this.activeErrand.requestedItem, this.activeErrand.stage);
  }

  /**
   * The traveler in `npcs` (pass `game.interiorManager.activeNpcs()`, the
   * player's current layer) when the player is within `rangeScale` × its talk
   * range, else null. Every SPACE, popup, and attack check goes through this,
   * so a hut traveler and a surface traveler answer identically.
   */
  findTravelerInRange(player, npcs, rangeScale = 1) {
    const traveler = npcs?.find(nc => nc instanceof ErrandCharacter);
    if (!traveler || !player) return null;
    const dist = Math.hypot(
      player.position.x - traveler.position.x,
      player.position.y - traveler.position.y
    );
    return dist <= traveler.getInteractionDistance() * rangeScale ? traveler : null;
  }

  /**
   * Called when the player enters a layer that may hold a traveler built
   * before the betrayal (a cached hut floor, a pre-generated Settlement).
   * Once hostile, each such traveler is swapped for the hostile enemy where
   * it stood, matching what an E room spawns on re-entry. Once the hostile
   * traveler has been killed (`slain`), the stale traveler is just removed.
   */
  replaceBetrayedTravelers(npcs, room, game) {
    if (!this.hostile || !npcs) return;
    for (let i = npcs.length - 1; i >= 0; i--) {
      if (!(npcs[i] instanceof ErrandCharacter)) continue;
      const { x, y } = npcs[i].position;
      npcs.splice(i, 1);
      this.spawnHostileEnemy(room, game, { x, y }); // no-op once slain
    }
  }

  // ── Confirm-menu gate ───────────────────────────────────────────────────────
  // A simplified version of RidgeSystem's bridge-donation confirm: SPACE opens
  // a bare popup instead of trading immediately, a second SPACE confirms.
  // Unlike Ridge's multi-material checklist, this is a single yes/no gate, so
  // there's no on-screen cursor to move — SPACE always means "give", SHIFT (or
  // walking away) always means "cancel". See ExploreRenderer._renderErrandConfirmPanel
  // for the non-instructive-compliant rendering (glyph + bare labels, no key hints).

  isMenuOpen() {
    return this.menuOffer !== null;
  }

  /** The glyph the open confirm popup offers, or null when it is closed. */
  getMenuOffer() {
    return this.menuOffer;
  }

  /**
   * Non-mutating eligibility check for tryOpenMenu(): does the player
   * currently hold (or carry, for the ingredient stage) the active errand's
   * requested item, within range? Shares _findCarriedRequest() with
   * checkGive(), so the two can't drift.
   */
  canGive(player, neutralCharacters, inventorySystem) {
    if (!this.activeErrand) return false;
    if (this.game?.cursedRun) return false; // a Forsaken traveler takes nothing

    if (!this.findTravelerInRange(player, neutralCharacters)) return false;
    return !!this._findCarriedRequest(player, inventorySystem);
  }

  /**
   * Where the requested item sits on the player, as a `remove()` that hands
   * one over, or null when they don't carry it. Stage 0 spends from the
   * ingredient pile. Item stages search everything the player owns: spare
   * weapons swapped out of a quick slot this trip, the REST Item Chest (the
   * Settlement's PAWN sells from it in the field too, so to the player it is
   * inventory), quick slots, worn armor, carried armor spares, equipped and
   * spare consumables. A stacked consumable gives up one unit, not the stack.
   */
  _findCarriedRequest(player, inv) {
    const requestedChar = this.activeErrand.requestedItem;

    if (STAGE_CONFIG[this.activeErrand.stage].isIngredient) {
      if (!inv?.hasIngredient(requestedChar)) return null;
      return { remove: () => inv.removeIngredient(requestedChar) };
    }

    // A spare weapon carried but not slotted (swapped out this trip, held in
    // pendingChestDeposits until REST) goes first, so the one in hand stays.
    const spareWeapon = inv?.pendingChestDeposits?.find(w => w.char === requestedChar);
    if (spareWeapon) return { remove: () => !!inv.retrieveFromPendingChest(spareWeapon) };
    const chestWeapon = inv?.itemChest?.find(w => w.char === requestedChar);
    if (chestWeapon) return { remove: () => !!inv.retrieveFromChest(chestWeapon) };

    const slotIdx = player.quickSlots?.findIndex(slot => slot?.char === requestedChar) ?? -1;
    if (slotIdx !== -1) {
      return {
        remove: () => {
          player.quickSlots[slotIdx] = null;
          if (slotIdx === player.activeSlotIndex) {
            const nextFilled = player.quickSlots.findIndex(
              (slot, idx) => idx !== player.activeSlotIndex && slot !== null
            );
            if (nextFilled !== -1) player.activeSlotIndex = nextFilled;
          }
          return true;
        }
      };
    }
    if (!inv) return null;

    if (inv.equippedArmor?.char === requestedChar) {
      // removeCarriedItem re-projects equipment, so the worn armor's defense
      // leaves with it (same path the Shopkeeper's Pawn sale uses).
      return { remove: () => inv.removeCarriedItem('equippedArmor', -1, player) };
    }
    const spareArmor = inv.armorInventory?.find(a => a.char === requestedChar);
    if (spareArmor) return { remove: () => inv.removeFromArmorInventory(spareArmor) };

    const takeOneFromStack = (item) => {
      if ((item.count || 1) <= 1) return false;
      item.count -= 1;
      return true;
    };
    // Spare consumables first, so handing one over doesn't strip the armed slot
    // while a spare is in the pack (same preference as itemCostDispatch).
    const spareConsumable = inv.allUnequippedConsumables().find(c => c.char === requestedChar);
    if (spareConsumable) {
      return {
        remove: () => takeOneFromStack(spareConsumable) || inv.removeFromConsumableInventory(spareConsumable)
      };
    }
    const consumableSlot = inv.equippedConsumables?.findIndex(c => c?.char === requestedChar) ?? -1;
    if (consumableSlot !== -1) {
      const equipped = inv.equippedConsumables[consumableSlot];
      return {
        remove: () => takeOneFromStack(equipped) || inv.removeCarriedItem('equippedConsumable', consumableSlot, player)
      };
    }
    return null;
  }

  /**
   * SPACE near the traveler while eligible: opens the confirm popup instead of
   * trading immediately. The stage trade wins over the Artifact side trade
   * (bug #282): a player carrying both is offered the requested item. Returns
   * whether the press was consumed (menu opened) — false leaves the press to
   * fall through to dialogue (nothing to give yet).
   */
  tryOpenMenu(player, neutralCharacters, inventorySystem) {
    if (this.isMenuOpen()) return false; // already open — caller routes SPACE to confirmGive() instead
    if (this.canGive(player, neutralCharacters, inventorySystem)) {
      this.menuOffer = this.activeErrand.requestedItem;
      return true;
    }
    if (this.canGiveArtifact(player, neutralCharacters, inventorySystem)) {
      this.menuOffer = ARTIFACT_CHAR;
      return true;
    }
    return false;
  }

  /** SPACE while the confirm popup is open: perform the trade and close either way. */
  confirmGive(player, neutralCharacters, inventorySystem) {
    const offer = this.menuOffer;
    this.menuOffer = null;
    if (offer === ARTIFACT_CHAR) return this.tryGiveArtifact(player, neutralCharacters, inventorySystem);
    return this.checkGive(player, neutralCharacters, inventorySystem);
  }

  /**
   * main.js SPACE-handler entry point for the confirm popup. Owns SPACE
   * outright while the popup is open — checked before the wise-fellow/
   * artifact flows in main.js so a stray press can't slip past it. Returns
   * false (unconsumed) when the popup isn't open, letting the press fall
   * through to those checks.
   */
  handleConfirmMenuSpacePress(game, npcArray) {
    if (!this.isMenuOpen()) return false;
    const giveResult = this.confirmGive(game.player, npcArray, game.inventorySystem);
    if (giveResult?.coins) this._spawnCoins(game, giveResult);
    else if (giveResult) this._spawnReward(game, giveResult);
    return true;
  }

  /** The Artifact side trade's payment: `coins` Coins scattered round the traveler. */
  _spawnCoins(game, { coins, x, y }) {
    for (let i = 0; i < coins; i++) {
      const angle = (i / coins) * Math.PI * 2 + Math.random() * 0.4;
      game.lootSystem.spawnIngredientDrop('c', x, y, angle, null);
    }
  }

  /**
   * Spawns the reward from a checkGive() result — shared glue for
   * handleConfirmMenuSpacePress(). An Ingredient reward (the Artifact) drops
   * as an Ingredient; everything else is an Item.
   */
  _spawnReward(game, giveResult) {
    if (INGREDIENTS[giveResult.rewardChar]) {
      game.lootSystem.spawnIngredientDrop(giveResult.rewardChar, giveResult.x, giveResult.y);
    } else {
      const rewardItem = tagLootLayer(game, new Item(giveResult.rewardChar, giveResult.x, giveResult.y));
      game.items.push(rewardItem);
      game.physicsSystem.addEntity(rewardItem);
    }
    if (giveResult.shedKey) {
      const key = tagLootLayer(game, new Item(SHED_KEY_CHAR, giveResult.x + GRID.CELL_SIZE, giveResult.y));
      game.items.push(key);
      game.physicsSystem.addEntity(key);
    }
  }

  /** SHIFT, or walking out of range, while the confirm popup is open: cancel without trading. */
  closeMenu() {
    this.menuOffer = null;
  }

  /** True once the player has wandered far enough that the open confirm popup should auto-close. */
  isOutOfRange(player, neutralCharacters) {
    // 1.5x slack matches RidgeSystem's own walk-away tolerance.
    return !this.findTravelerInRange(player, neutralCharacters, 1.5);
  }

  /**
   * Executes the trade: removes the requested item, advances the stage, and
   * returns the reward spawn data. Called only from confirmGive() — the
   * confirm popup is what SPACE opens first; this is the actual exchange.
   *
   * @param {Player} player
   * @param {Array}  neutralCharacters  – game.neutralCharacters
   * @param {InventorySystem} inventorySystem  – needed to check/consume equipped
   *   or carried armor for stage 1-2 armor requests (not reachable via quickSlots)
   * @returns {{ rewardChar, x, y }|null}
   *   Non-null means a give occurred; caller should spawn the reward Item.
   */
  checkGive(player, neutralCharacters, inventorySystem) {
    if (!this.activeErrand) return null;

    const errandChar = this.findTravelerInRange(player, neutralCharacters);
    if (!errandChar) return null;

    const stageConfig = STAGE_CONFIG[this.activeErrand.stage];
    const carried = this._findCarriedRequest(player, inventorySystem);
    if (!carried?.remove()) return null;
    const givenChar = this.activeErrand.requestedItem;

    // Collect reward before advancing stage
    const rewardChar = Math.random() < ARTIFACT_REWARD_CHANCE
      ? ARTIFACT_CHAR
      : stageConfig.rewardPool[this.activeErrand.rewardIndex];
    const result = {
      rewardChar,
      x: errandChar.position.x + (Math.random() - 0.5) * GRID.CELL_SIZE * 2,
      y: errandChar.position.y + (Math.random() - 0.5) * GRID.CELL_SIZE * 2,
      // The first final-stage trade completes every tier: the Shed Key comes
      // with that reward, once per run.
      shedKey: this.activeErrand.stage === STAGE_CONFIG.length - 1 && !this.shedKeyGiven
    };
    if (result.shedKey) this.shedKeyGiven = true;

    // Advance stage (cap at 2 so legendary trades continue indefinitely)
    this.stage = Math.min(this.stage + 1, STAGE_CONFIG.length - 1);

    // Start next errand at new stage, excluding the item just handed over
    this._pickRequest(player, givenChar);
    if (this.activeErrand) {
      // The traveler reads the new request itself on its next update, which
      // is also where it drops its speech about the old one.
      errandChar.playerIsClose = false; // force indicator refresh
    }

    return result;
  }

  /**
   * Non-mutating eligibility check for the Artifact side trade: a traveler in
   * range who will take it, and an Artifact ⚜ carried.
   */
  canGiveArtifact(player, neutralCharacters, inventorySystem) {
    if (this.game?.cursedRun) return false; // a Forsaken traveler takes nothing
    if (!this.findTravelerInRange(player, neutralCharacters)) return false;
    return !!inventorySystem?.hasIngredient(ARTIFACT_CHAR);
  }

  /**
   * Side-trade: hand the traveler an Artifact ⚜ for 3 coins, independent of
   * the active stage errand. Called only from confirmGive() — the confirm
   * popup opens first, as for the stage trade. Returns spawn data
   * ({coins, x, y}) on success. Active errand is untouched — the player can
   * still complete the stage trade.
   */
  tryGiveArtifact(player, neutralCharacters, inventorySystem) {
    if (!this.canGiveArtifact(player, neutralCharacters, inventorySystem)) return null;
    const errandChar = this.findTravelerInRange(player, neutralCharacters);
    if (!inventorySystem.removeIngredient(ARTIFACT_CHAR)) return null;

    return {
      coins: 3,
      x: errandChar.position.x,
      y: errandChar.position.y
    };
  }

  /** Wipe errand state on player death (new run starts clean). */
  resetOnDeath() {
    this.activeErrand = null;
    this.stage = 0;
    this.menuOffer = null;
    this.shedKeyGiven = false;
    this.hostile = false;
    this.slain = false;
    this.warned = false;
    this.warnedAt = 0;
  }

  // ── Hostility (feature-inbox) ───────────────────────────────────────────────
  // Attacking the traveler is an Errand-only special case (not general
  // NeutralCharacter attackability — a ratified design call, see
  // AskUserQuestion history). The first landed hit draws a warning line; the
  // second converts it into a hostile 'E' enemy, permanently for the rest of
  // the run (resetOnDeath wipes both).

  /**
   * Called once per player melee swing from CombatSystem, right alongside
   * its own enemy-hit loop. No-ops once already hostile (nothing left to
   * hit) or when there's no live traveler in range.
   * @param {Object} attack - the player's active melee attack hitbox
   * @param {CombatSystem} combatSystem - for checkMeleeCollision/createDamageNumber
   * @param {Game} game
   * @param {Object} room - current room, passed through from CombatSystem.update
   */
  checkAttackHit(attack, combatSystem, game, room) {
    if (this.hostile || attack.hasHit) return;
    // The player's current layer (hut floor or surface), same list SPACE reads.
    const npcs = game.interiorManager.activeNpcs();
    const errandChar = npcs.find(nc => nc instanceof ErrandCharacter);
    if (!errandChar) return;
    if (!combatSystem.checkMeleeCollision(attack, errandChar)) return;
    if (!this.warned) {
      this.warned = true;
      this.warnedAt = performance.now();
      game.dialogueSystem?.open(errandChar, [WARNING_LINE]);
      return;
    }
    if (performance.now() - this.warnedAt < WARNING_GRACE_MS) return;
    this._becomeHostile(errandChar, npcs, combatSystem, game, room);
  }

  /** Removes the traveler from its layer's list and spawns the hostile enemy in its place. */
  _becomeHostile(errandChar, npcs, combatSystem, game, room) {
    this.hostile = true;
    const idx = npcs.indexOf(errandChar);
    if (idx !== -1) npcs.splice(idx, 1);
    combatSystem.createDamageNumber('BETRAYED', errandChar.position.x, errandChar.position.y, '#ff4444');
    if (room) this.spawnHostileEnemy(room, game, errandChar.position);
  }

  /**
   * Spawns the hostile 'E' enemy, fully wired for live play — mirrors
   * RoundCombatSystem._spawnHag's runtime registration (physics, target,
   * room). `uncounted` keeps it out of the room's clear-gate, same as Hag:
   * a permanent hazard shouldn't lock exits behind killing it.
   * Reused by the live conversion above, by spawnRoomNeutralCharacters on any
   * later re-entry into an E room, and by replaceBetrayedTravelers.
   * `room` may be a hut floor: those keep a single `enemies` list (no
   * per-plane lists) and no zone of their own, so the zone comes from the
   * surface room the hut stands in.
   * Returns null without spawning once the traveler has been killed (`slain`).
   */
  spawnHostileEnemy(room, game, pos = null) {
    if (this.slain) return null;
    const depth = game?.getCurrentZoneDepth?.() ?? 1;
    const spawnPos = pos || findSafeSpawnPosition(room);
    const enemy = new Enemy('E', spawnPos.x, spawnPos.y, depth);
    enemy.setCollisionMap(room.collisionMap);
    enemy.setBackgroundObjects(room.backgroundObjects);
    enemy.setSteamClouds?.(game.steamClouds);
    enemy.setTarget?.(game.player);
    enemy.setGame?.(game);
    enemy.setRoom?.(room);
    applyZoneCombatModifiers(enemy, room.zone ?? game.currentRoom?.zone);
    enemy.uncounted = true;
    const planeList = enemy.plane === 1 ? room.enemiesPlane1 : room.enemiesPlane0;
    planeList?.push(enemy);
    room.enemies.push(enemy);
    game.physicsSystem.addEntity(enemy);
    return enemy;
  }

  /**
   * Called from LootSystem.spawnLoot on every enemy death. Killing the
   * Betrayed Traveler pays its purse: SLAIN_COIN_REWARD Coins, plus the Shed
   * Key if the trade route hasn't already handed it over. It also marks the
   * traveler `slain`, which keeps it from appearing again this run.
   */
  rollSlainDrops(game, enemy) {
    if (enemy.data?.char !== 'E' || this.slain) return;
    this.slain = true;
    const { x, y } = enemy.position;
    if (!this.shedKeyGiven) {
      this.shedKeyGiven = true;
      game.lootSystem.spawnItemDrop(SHED_KEY_CHAR, x, y, null, enemy);
    }
    for (let i = 0; i < SLAIN_COIN_REWARD; i++) {
      const angle = (i / SLAIN_COIN_REWARD) * Math.PI * 2 + Math.random() * 0.4;
      game.lootSystem.spawnIngredientDrop('c', x, y, angle, enemy);
    }
  }

  // ── Internal ────────────────────────────────────────────────────────────────

  /**
   * Choose a random request from the current stage's pool.
   * For item stages, filters out chars already in the player's quick slots.
   * @param {Player} player
   * @param {string|null} excludeChar  Item/ingredient just handed over — don't repeat it.
   */
  _pickRequest(player, excludeChar = null) {
    const config = STAGE_CONFIG[this.stage];

    let available;
    if (config.isIngredient) {
      // Any ingredient from the pool is fair game; just avoid immediate repeat
      available = config.requestPool.filter(c => c !== excludeChar);
    } else {
      const equipped = (player?.quickSlots ?? []).filter(Boolean).map(s => s.char);
      available = config.requestPool.filter(
        c => !equipped.includes(c) && c !== excludeChar
      );
    }

    if (available.length === 0) {
      // Fallback: allow repeat if pool is exhausted by exclusions
      available = config.requestPool.filter(c => c !== excludeChar);
    }
    if (available.length === 0) available = config.requestPool;

    const requestedItem = available[Math.floor(Math.random() * available.length)];
    this.activeErrand = {
      requestedItem,
      rewardIndex: Math.floor(Math.random() * config.rewardPool.length),
      stage: this.stage
    };
  }
}
