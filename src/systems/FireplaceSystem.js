import { GRID } from '../game/GameConfig.js';
import { Item } from '../entities/Item.js';

/**
 * FireplaceSystem — operates the hut fireplace (mirrors PressSystem's shape).
 *
 * Players walk up to a `⌂` fireplace (or the C-room campfire, which is the
 * same station but always lit) and hit SPACE. An unlit fireplace only
 * accepts a Stick, which ignites it (recolors the instance, no state machine
 * beyond the one `burning` flag). Once burning, the menu opens up to Meat
 * (100% → Meat Jerky), Grain (100% → Bread), Slurry (100% → Lembas), a held Fire Berry (100% → Mana), an equipped Bottle of
 * Water (100% → Bottle of Hot Water — a fourth parallel path to hot water
 * alongside the Caldera fill, the Fire Essence recipe, and the Fire Berry
 * recipe in recipes.js), Sand (5 Sand → Empty Bottle), and Ore and Sticks,
 * both of which open a quantity submenu asking how many to feed at once,
 * then roll each independently for
 * a byproduct: Ore rolls Metal (30%) / Slag (rest, a whiff); Sticks roll Ash
 * (common) / Fire Essence (rare) — a whiff there just feeds the fire.
 * Byproducts pop out of the fireplace as physical drops (LootSystem) rather
 * than landing straight in inventory, same as any other world pickup.
 * A Stick Bundle burns as its three Sticks, lit or not: one lights an unlit
 * fire and the other two stoke it, or all three stoke a burning one.
 * `burning` lives on the BackgroundObject instance, so it resets for free
 * every time HutSystem regenerates the hut.
 *
 * A Torch (or a weapon flagged `lightsFireplaces`, the burning Cinder Hammer)
 * in any quick slot lights an unlit fireplace on approach, no SPACE/stick
 * needed — checked passively every frame via update().
 */

const UNLIT_COLOR = '#886655';
const LIT_COLOR = '#ff6622';

// Sticks fed to an already-burning fireplace: roll for a byproduct, in order.
// Neither hits → the stick just feeds the fire, no output.
export const STOKE_ASH_CHANCE = 0.60;
const STOKE_ESSENCE_CHANCE = 0.10;

// Ore fed to an already-burning fireplace: smelting roll, Metal or a Slag whiff.
export const ORE_METAL_CHANCE = 0.30;

const INTERACT_RADIUS = GRID.CELL_SIZE * 1.2;
const SAND_CHAR = 'D';
const EMPTY_BOTTLE_CHAR = 'B';
const GRAIN_CHAR = 'ψ';
const SLURRY_CHAR = '⚗';

// One ingredient in, one stackable consumable out, every time — the
// fireplace's plain bakes (no roll, no quantity submenu).
const FIRE_BAKES = {
  'm': 'ᒧ',          // Meat   → Meat Jerky
  [GRAIN_CHAR]: '⌬', // Grain  → Bread
  [SAND_CHAR]: EMPTY_BOTTLE_CHAR, // Sand → Empty Bottle
  [SLURRY_CHAR]: '⏣', // Slurry → Lembas
  'C': '⌓'           // Clam   → Cooked Clam
};
// Ingredients a bake consumes per output when it is more than one (default 1).
const FIRE_BAKE_COST = { [SAND_CHAR]: 5 };
// Plain bakes that open a quantity submenu when more than one is carried, so
// the whole pile can go in at once (bakes one per pick otherwise).
const FIRE_BAKES_BY_QUANTITY = new Set([GRAIN_CHAR]);
// Fish is a carried consumable, not an ingredient, so it bakes through its own
// branch in commitSelection (like the Forest Berry) rather than FIRE_BAKES.
const FISH_CHAR = '∝';
// Stick Bundle: a carried, stackable consumable of three Sticks.
const STICK_BUNDLE_CHAR = '⋕';
const STICKS_PER_BUNDLE = 3;
const COOKED_FISH_CHAR = '⍟';

export class FireplaceSystem {
  constructor(game) {
    this.game = game;
  }

  /**
   * The nearby fireplace instance, or null. The C-room campfire counts as a
   * fireplace that is always burning (RoomGenerator sets `burning` on it).
   * When the CampNPC beside it is nearer to the player than the fire, SPACE
   * belongs to the NPC's coin offering instead.
   */
  _findFireplace() {
    const game = this.game;
    if (!game.player) return null;
    const C = GRID.CELL_SIZE;
    const px = game.player.position.x + C / 2;
    const py = game.player.position.y + C / 2;
    const distTo = (pos) => Math.hypot(px - (pos.x + C / 2), py - (pos.y + C / 2));
    for (const obj of game._activeBackgroundObjects()) {
      if ((obj.char !== '⌂' && !obj.isCampfire) || obj.destroyed) continue;
      const dist = distTo(obj.position);
      if (dist >= INTERACT_RADIUS) continue;
      const npc = obj.isCampfire ? (game.companion ?? game.currentRoom?.campNPC) : null;
      if (npc && distTo(npc.position) < dist) continue;
      return obj;
    }
    return null;
  }

  /**
   * Passive tick: a Torch (or Lantern) parked in any quick slot (not necessarily the
   * held/active one — "equipped" mirrors TrapSystem's slot-presence check)
   * ignites an unlit fireplace the moment the player is in range, mirroring
   * how a real torch would light one without any menu interaction.
   */
  update() {
    const fireplace = this._findFireplace();
    if (!fireplace || fireplace.burning) return;
    const game = this.game;
    const hasFlame = game.player.quickSlots.some(slot =>
      slot?.data?.weaponSubtype === 'torch' || slot?.data?.lightsFireplaces);
    if (!hasFlame) return;

    fireplace.burning = true;
    fireplace.color = LIT_COLOR;
    fireplace.animationColor = LIT_COLOR;
    game.menuSystem.showPickupMessage('FIREPLACE LIT');
    game.audioSystem?.playSFX?.('craft');
  }

  /** SPACE near a fireplace → open its menu. */
  handleSpacePress() {
    const fireplace = this._findFireplace();
    if (!fireplace) return false;
    this.openFireplaceMenu(fireplace);
    return true;
  }

  openFireplaceMenu(fireplace) {
    const game = this.game;
    const counts = new Map();
    const items = [];

    const stickCount = game.inventorySystem.countIngredient('|');
    if (stickCount > 0) {
      counts.set('|', stickCount);
      items.push('|');
    }
    const bundleCount = this.game.inventorySystem.countConsumable(STICK_BUNDLE_CHAR);
    if (bundleCount > 0) {
      counts.set(STICK_BUNDLE_CHAR, bundleCount);
      items.push(STICK_BUNDLE_CHAR);
    }

    if (fireplace.burning) {
      const meatCount = game.inventorySystem.countIngredient('m');
      if (meatCount > 0) {
        counts.set('m', meatCount);
        items.push('m');
      }
      const grainCount = game.inventorySystem.countIngredient(GRAIN_CHAR);
      if (grainCount > 0) {
        counts.set(GRAIN_CHAR, grainCount);
        items.push(GRAIN_CHAR);
      }
      const oreCount = game.inventorySystem.countIngredient('2');
      if (oreCount > 0) {
        counts.set('2', oreCount);
        items.push('2');
      }
      const clamCount = game.inventorySystem.countIngredient('C');
      if (clamCount > 0) {
        counts.set('C', clamCount);
        items.push('C');
      }
      const fishCount = game.inventorySystem.countConsumable(FISH_CHAR);
      if (fishCount > 0) {
        counts.set(FISH_CHAR, fishCount);
        items.push(FISH_CHAR);
      }
      const sandCount = game.inventorySystem.countIngredient(SAND_CHAR);
      if (sandCount >= FIRE_BAKE_COST[SAND_CHAR]) {
        counts.set(SAND_CHAR, sandCount);
        items.push(SAND_CHAR);
      }
      const slurryCount = game.inventorySystem.countIngredient(SLURRY_CHAR);
      if (slurryCount > 0) {
        counts.set(SLURRY_CHAR, slurryCount);
        items.push(SLURRY_CHAR);
      }
      const berryCount = game.inventorySystem.countConsumable('❋');
      if (berryCount > 0) {
        counts.set('❋', berryCount);
        items.push('❋');
      }
      const hasWaterBottle = !!game.bottlesSystem.findRef('🜉');
      if (hasWaterBottle) {
        counts.set('🜉', 1);
        items.push('🜉');
      }
    }

    if (items.length === 0) {
      game.menuSystem.showPickupMessage(fireplace.burning ? 'NOTHING TO ADD' : 'NEEDS A STICK');
      return;
    }

    game.menuSystem.markMenuOpen();
    game.currentMenuSlot = 'fireplace';
    game.selectedMenuIndex = 0;
    game.menuItems = items;
    game.ingredientCounts = counts;
    this.activeFireplace = fireplace; // instance field, not game-scoped — mirrors AlchemySystem.cauldronStage
    game.renderController.menuOverlay.render(game);
    game.menuSystem.closeOnMovement = true;
  }

  /** Commit the fireplace menu selection. */
  commitSelection(rawChar) {
    const game = this.game;
    const fireplace = this.activeFireplace;
    if (!fireplace) return;

    if (rawChar === '|') {
      if (!fireplace.burning) {
        if (!game.removeIngredient('|')) return;
        this._light(fireplace);
      } else {
        // Already burning — how many sticks to feed it is a separate
        // quantity submenu rather than a single implicit stick.
        this.openStickQuantityMenu(fireplace);
        return;
      }
    } else if (rawChar === STICK_BUNDLE_CHAR) {
      if (!this.game.inventorySystem.removeOneConsumable(STICK_BUNDLE_CHAR)) return;
      let sticks = STICKS_PER_BUNDLE;
      if (!fireplace.burning) {
        this._light(fireplace);
        sticks -= 1;
      }
      for (let i = 0; i < sticks; i++) this._stokeRoll(fireplace);
    } else if (FIRE_BAKES_BY_QUANTITY.has(rawChar)
               && game.inventorySystem.countIngredient(rawChar) > 1) {
      // More than one to bake: how many is a quantity submenu, so a whole
      // pile goes in at once — see openBakeQuantityMenu.
      if (!fireplace.burning) return;
      this.openBakeQuantityMenu(fireplace, rawChar);
      return;
    } else if (FIRE_BAKES[rawChar]) {
      const cost = FIRE_BAKE_COST[rawChar] ?? 1;
      if (!fireplace.burning || game.inventorySystem.countIngredient(rawChar) < cost) return;
      for (let i = 0; i < cost; i++) game.removeIngredient(rawChar);
      const baked = new Item(FIRE_BAKES[rawChar], game.player.position.x, game.player.position.y);
      const stacked = game.inventorySystem.stowConsumable(baked, game.player);
      game.menuSystem.announceCrafted(baked.char, stacked);
    } else if (rawChar === '2') {
      // Ore, like Sticks, opens a quantity submenu rather than smelting one
      // implicit unit — see openOreQuantityMenu.
      if (!fireplace.burning) return;
      this.openOreQuantityMenu(fireplace);
      return;
    } else if (rawChar === FISH_CHAR) {
      if (!fireplace.burning) return;
      // Fish stack by count, so spend one unit off the stack — removing the
      // stack item itself cooked one fish and burned the rest (#554).
      if (!game.inventorySystem.removeOneConsumable(FISH_CHAR)) return;
      const cooked = new Item(COOKED_FISH_CHAR, game.player.position.x, game.player.position.y);
      const stacked = game.inventorySystem.stowConsumable(cooked, game.player);
      game.menuSystem.announceCrafted(cooked.char, stacked);
    } else if (rawChar === '❋') {
      if (!fireplace.burning) return;
      if (!game.inventorySystem.removeOneConsumable('❋')) return;
      // Mana goes to the magic meter once it is active, like every other
      // Mana source (MenuSystem._collectCraftedIngredient); the pile otherwise.
      game.menuSystem._collectCraftedIngredient('𝑚');
      game.menuSystem.announceCrafted('𝑚');
    } else if (rawChar === '🜉') {
      if (!fireplace.burning) return;
      const hotWater = game.bottlesSystem.replaceAt(game.bottlesSystem.findRef('🜉'), '🜊');
      if (!hotWater) return;
      // Reverts after 3 room exits, same decay as the Caldera fill — see
      // main.js's room-transition reset block.
      hotWater.hotWaterRoomsLeft = 3;
      game.menuSystem.announceCrafted('🜊');
    } else {
      return;
    }

    game.audioSystem?.playSFX?.('craft');
    game.closeMenu();
    game.updateUI();
  }

  /** How many sticks to feed the already-burning fireplace, 1..stickCount. */
  openStickQuantityMenu(fireplace) {
    const game = this.game;
    const stickCount = game.inventorySystem.countIngredient('|');
    if (stickCount === 0) return;

    const items = [];
    for (let n = 1; n <= stickCount; n++) {
      items.push({ action: 'qty', label: `|×${n}`, value: n });
    }

    game.menuSystem.markMenuOpen();
    game.currentMenuSlot = 'fireplace-stoke-qty';
    game.selectedMenuIndex = 0;
    game.menuItems = items;
    this.activeFireplace = fireplace;
    game.renderController.menuOverlay.render(game);
    game.menuSystem.closeOnMovement = true;
  }

  /**
   * Commit a stick-quantity submenu pick: consume that many sticks, roll
   * each independently for Ash/Fire Essence, and pop any hits out of the
   * fireplace as physical drops (LootSystem) instead of straight-to-inventory.
   */
  commitStickQuantity(count) {
    const game = this.game;
    const fireplace = this.activeFireplace;
    if (!fireplace || !fireplace.burning) return;

    for (let i = 0; i < count; i++) {
      if (!game.removeIngredient('|')) break;
      this._stokeRoll(fireplace);
    }

    game.audioSystem?.playSFX?.('craft');
    game.closeMenu();
    game.updateUI();
  }

  _light(fireplace) {
    fireplace.burning = true;
    fireplace.color = LIT_COLOR;
    fireplace.animationColor = LIT_COLOR;
    this.game.menuSystem.showPickupMessage('FIREPLACE LIT');
  }

  // One stick fed to a burning fire: rolls Ash / Fire Essence / nothing, and
  // pops a hit out of the fireplace as a physical drop.
  _stokeRoll(fireplace) {
    const C = GRID.CELL_SIZE;
    const dropX = fireplace.position.x + C / 2;
    const dropY = fireplace.position.y + C / 2;
    const roll = Math.random();
    if (roll < STOKE_ASH_CHANCE) {
      this.game.lootSystem.spawnIngredientDrop('a', dropX, dropY);
    } else if (roll < STOKE_ASH_CHANCE + STOKE_ESSENCE_CHANCE) {
      this.game.lootSystem.spawnIngredientDrop('F', dropX, dropY);
    }
  }

  /**
   * How many of a plain bake (FIRE_BAKES_BY_QUANTITY) to bake at once,
   * 1..count. Mirrors openOreQuantityMenu; the bake char rides on each item.
   */
  openBakeQuantityMenu(fireplace, bakeChar) {
    const game = this.game;
    const count = game.inventorySystem.countIngredient(bakeChar);
    if (count === 0) return;

    const items = [];
    for (let n = 1; n <= count; n++) {
      items.push({ action: 'qty', label: `${bakeChar}×${n}`, value: n, bakeChar });
    }

    game.menuSystem.markMenuOpen();
    game.currentMenuSlot = 'fireplace-bake-qty';
    game.selectedMenuIndex = 0;
    game.menuItems = items;
    this.activeFireplace = fireplace;
    game.renderController.menuOverlay.render(game);
    game.menuSystem.closeOnMovement = true;
  }

  /**
   * Commit a bake-quantity submenu pick: bake that many, each one ingredient
   * into one stacked consumable, the same as a single FIRE_BAKES pick.
   */
  commitBakeQuantity(bakeChar, count) {
    const game = this.game;
    const fireplace = this.activeFireplace;
    if (!fireplace || !fireplace.burning || !FIRE_BAKES[bakeChar]) return;

    let baked = null;
    let stacked = false;
    for (let i = 0; i < count; i++) {
      if (!game.removeIngredient(bakeChar)) break;
      baked = new Item(FIRE_BAKES[bakeChar], game.player.position.x, game.player.position.y);
      stacked = game.inventorySystem.stowConsumable(baked, game.player);
    }
    if (baked) game.menuSystem.announceCrafted(baked.char, stacked);

    game.audioSystem?.playSFX?.('craft');
    game.closeMenu();
    game.updateUI();
  }

  /** How many ore to smelt at once, 1..oreCount. Mirrors openStickQuantityMenu. */
  openOreQuantityMenu(fireplace) {
    const game = this.game;
    const oreCount = game.inventorySystem.countIngredient('2');
    if (oreCount === 0) return;

    const items = [];
    for (let n = 1; n <= oreCount; n++) {
      items.push({ action: 'qty', label: `2×${n}`, value: n });
    }

    game.menuSystem.markMenuOpen();
    game.currentMenuSlot = 'fireplace-ore-qty';
    game.selectedMenuIndex = 0;
    game.menuItems = items;
    this.activeFireplace = fireplace;
    game.renderController.menuOverlay.render(game);
    game.menuSystem.closeOnMovement = true;
  }

  /**
   * Commit an ore-quantity submenu pick: smelt that many ore, rolling each
   * independently for Metal (ORE_METAL_CHANCE) or a Slag whiff, and pop the
   * result out of the fireplace as a physical drop (LootSystem) instead of
   * straight-to-inventory — same shape as commitStickQuantity.
   */
  commitOreQuantity(count) {
    const game = this.game;
    const fireplace = this.activeFireplace;
    if (!fireplace || !fireplace.burning) return;

    const C = GRID.CELL_SIZE;
    const dropX = fireplace.position.x + C / 2;
    const dropY = fireplace.position.y + C / 2;

    for (let i = 0; i < count; i++) {
      if (!game.removeIngredient('2')) break;
      const char = Math.random() < ORE_METAL_CHANCE ? 'M' : '4';
      game.lootSystem.spawnIngredientDrop(char, dropX, dropY);
    }

    game.audioSystem?.playSFX?.('craft');
    game.closeMenu();
    game.updateUI();
  }
}
