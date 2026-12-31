import { Smith } from '../entities/Smith.js';
import { inSamePlane } from './PlaneSystem.js';
import { menuIntent } from './MenuInput.js';
import { deliverPurchase } from './purchaseDelivery.js';
import { GEMS_CHEAPEST_FIRST } from '../data/items.js';
import { SmithOverlay } from '../rendering/ui/SmithOverlay.js';

export const ONYX_HAMMER = '⬢';
export const CINDER_HAMMER = '⫪';
export const HOLY_HAMMER = '⫧';
export const SACRED_ALLOY = 'A';

// What the Smith forges, first match first: the hammer he works on, what
// else it takes, and what comes out. `gem` is one gem of any kind, the least
// valuable carried; `ingredient` is that one ingredient.
export const SMITH_FORGES = [
  // JUDGMENT, Red's pure item (dungeon-boss-red.md, slice 5).
  { hammer: CINDER_HAMMER, ingredient: SACRED_ALLOY, product: HOLY_HAMMER },
  { hammer: ONYX_HAMMER, gem: true, product: CINDER_HAMMER },
];

/**
 * SmithSystem — the Smith forges an Onyx Hammer and one gem of any kind into
 * the Cinder Hammer, and the Cinder Hammer and Sacred Alloy into the Holy
 * Hammer. They are the only ways to get either (`forgedOnly`, items.js).
 *
 * SPACE near the Smith, his line heard and a hammer he works on carried,
 * opens a PauseSystem modal showing the price of the first forge in
 * SMITH_FORGES whose hammer is carried. Confirm pays it when the rest is
 * carried too, else plays the shop error cue. Shift closes. For the Cinder
 * Hammer he takes the least valuable gem carried, as the Weapons Master
 * does. Without a hammer, or before his line, the press falls through to
 * DialogueSystem.
 *
 * Cursed Run: one Forsaken line (CursedRunSystem.greet), then the same trade.
 */
export class SmithSystem {
  constructor(game) {
    this.game = game;
    this.overlay = new SmithOverlay();
    this.smith = null;
    this.openedAt = 0;
    this.inputReadyAt = 0;
    // PERSUADE: he works for no gem. The hammer is still what he forges.
    this.gemWaived = false;
  }

  /** SPACE dispatch — returns true when the press was consumed. */
  trySpacePress() {
    const game = this.game;
    const player = game.player;
    if (!player) return false;
    const smith = game.interiorManager.activeNpcs().find(n => n instanceof Smith);
    if (!smith || !inSamePlane(smith, player) || !smith.isInRange(player)) return false;

    if (game.cursedRun) {
      if (game.cursedRunSystem.greet(game, smith, 'TAKE WHAT YOU NEED, AND GO.')) return true;
    } else if (!smith.spokenOnce) {
      return false;
    }
    if (!this.hasHammer()) return false;
    this._open(smith);
    return true;
  }

  _open(smith) {
    if (!this.game.pauseSystem.openModal(this)) return;
    this.smith = smith;
    this.openedAt = performance.now();
    // Brief input lockout, same window as ShopSystem: the SPACE press that
    // opened the menu can't also pay.
    this.inputReadyAt = this.openedAt + 1000;
  }

  /** The forge on offer: the first whose hammer is carried, or null. */
  forge() {
    const inv = this.game.inventorySystem;
    return SMITH_FORGES.find(f => inv.countItemChar(f.hammer, this.game.player) > 0) ?? null;
  }

  hasHammer() {
    return this.forge() !== null;
  }

  /** The gem he would take: the least valuable carried, or null. */
  gemToTake() {
    const inv = this.game.inventorySystem;
    return GEMS_CHEAPEST_FIRST.find(gem => inv.countIngredient(gem) > 0) ?? null;
  }

  /**
   * What the forge on offer takes besides the hammer: { char, held } for the
   * gem or the ingredient, or null when nothing else (a waived gem). A gem
   * not carried shows as the commonest one.
   */
  addition() {
    const f = this.forge();
    if (!f) return null;
    if (f.ingredient) {
      return { char: f.ingredient, held: this.game.inventorySystem.countIngredient(f.ingredient) > 0 };
    }
    if (this.gemWaived) return null;
    const gem = this.gemToTake();
    return { char: gem ?? GEMS_CHEAPEST_FIRST[0], held: gem !== null };
  }

  canAfford() {
    const add = this.addition();
    return this.hasHammer() && (!add || add.held);
  }

  // ── PERSUADE (InfluenceSystem) ──────────────────────────────────────────────

  // PERSUADE waives the gem only: Sacred Alloy is what the Holy Hammer is made of.
  persuadeRefusal() {
    return this.hasHammer() ? null : 'I NEED AN ONYX HAMMER TO WORK ON.';
  }

  persuade(smith) {
    this._open(smith);
    if (this.smith) this.gemWaived = true;
  }

  // ── PauseSystem modal contract ───────────────────────────────────────────

  handleKey(key, event) {
    if (event?.repeat) return;
    if (performance.now() < this.inputReadyAt) return;
    const intent = menuIntent(event);
    if (intent === 'confirm') this._forge();
    else if (intent === 'shift') this.game.pauseSystem.closeModal();
  }

  render(renderer, game) {
    this.overlay.render(renderer, game, this);
  }

  onClose() {
    this.smith = null;
    this.gemWaived = false;
  }

  _forge() {
    const game = this.game;
    if (!this.canAfford()) {
      game.audioSystem?.playSFX?.('shop_error');
      return;
    }
    const inv = game.inventorySystem;
    const f = this.forge();
    const add = this.addition();
    if (!inv.removeItemChar(f.hammer, game.player)) return;
    if (add) inv.removeIngredient(add.char);
    game.pauseSystem.closeModal();
    deliverPurchase(game, f.product);
  }
}
