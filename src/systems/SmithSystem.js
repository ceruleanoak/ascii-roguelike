import { Smith } from '../entities/Smith.js';
import { inSamePlane } from './PlaneSystem.js';
import { menuIntent } from './MenuInput.js';
import { deliverPurchase } from './purchaseDelivery.js';
import { GEMS_CHEAPEST_FIRST } from '../data/items.js';
import { SmithOverlay } from '../rendering/ui/SmithOverlay.js';

export const ONYX_HAMMER = '⬢';
export const CINDER_HAMMER = '⫪';

/**
 * SmithSystem — the Smith forges an Onyx Hammer and one gem of any kind into
 * the Cinder Hammer. It is the only way to get one (`forgedOnly`, items.js).
 *
 * SPACE near the Smith, his line heard and an Onyx Hammer carried, opens a
 * PauseSystem modal showing the price. Confirm pays it when a gem is carried
 * too, else plays the shop error cue. Shift closes. He takes the least
 * valuable gem carried, as the Weapons Master does. Without the hammer, or
 * before his line, the press falls through to DialogueSystem.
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

  hasHammer() {
    return this.game.inventorySystem.countItemChar(ONYX_HAMMER, this.game.player) > 0;
  }

  /** The gem he would take: the least valuable carried, or null. */
  gemToTake() {
    const inv = this.game.inventorySystem;
    return GEMS_CHEAPEST_FIRST.find(gem => inv.countIngredient(gem) > 0) ?? null;
  }

  canAfford() {
    return this.hasHammer() && (this.gemWaived || this.gemToTake() !== null);
  }

  // ── PERSUADE (InfluenceSystem) ──────────────────────────────────────────────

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
    const gem = this.gemWaived ? null : this.gemToTake();
    if (!inv.removeItemChar(ONYX_HAMMER, game.player)) return;
    if (gem) inv.removeIngredient(gem);
    game.pauseSystem.closeModal();
    deliverPurchase(game, CINDER_HAMMER);
  }
}
