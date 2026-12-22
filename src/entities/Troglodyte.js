import { GRID } from '../game/GameConfig.js';
import { NeutralCharacter } from './NeutralCharacter.js';
import { isFeed } from '../systems/feed.js';
import { PLANE_TUNNEL } from '../systems/PlaneSystem.js';
import { TROGLODYTE_HINTS, TROGLODYTE_HUNGRY_LINE } from '../data/troglodyteHints.js';

// How near thrown Feed must land for him to reach it from where he sits.
const EAT_RADIUS = GRID.CELL_SIZE * 2.5;
// Fed while the player stands this near, he tells the hint at once (inside
// DialogueSystem's break range); fed from farther off, he tells it when the
// player comes over and speaks to him.
const TELL_AT_ONCE_RANGE = GRID.CELL_SIZE * 3.5;

/**
 * Troglodyte — the cave dweller of the Underground (U) room. He sits in his
 * nook on plane 1 and trades for food: Feed thrown or dropped within his
 * reach is eaten, and each meal buys one hint, drawn at random from
 * TROGLODYTE_HINTS without repeats until all have been told. Unfed he says
 * only that he is hungry. What he has told lives on this instance, so a new
 * U room's Troglodyte starts over.
 */
export class Troglodyte extends NeutralCharacter {
  constructor(x, y) {
    super('&', '#b08a6a', x, y);
    this.plane = PLANE_TUNNEL;
    // Hints not yet told this visit, drawn from at random.
    this.untoldHints = [...TROGLODYTE_HINTS];
    // The hint the last meal bought; told again on SPACE until he eats again.
    this.currentHint = null;
  }

  getDialogueLines() {
    return [this.currentHint ?? TROGLODYTE_HUNGRY_LINE];
  }

  update(dt, game) {
    super.update(dt);
    this._eatNearbyFeed(game);
    this.updateTalkIndicator(game);
  }

  // Feed lying in reach on his plane, once it has landed (pickupReadyAt),
  // is eaten and buys the next hint.
  _eatNearbyFeed(game) {
    const items = game.items;
    if (!items || items.length === 0) return;
    const now = performance.now();
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!isFeed(item) || (item.plane ?? 0) !== this.plane) continue;
      if (item.pickupReadyAt && item.pickupReadyAt > now) continue;
      if (Math.hypot(item.position.x - this.position.x, item.position.y - this.position.y) > EAT_RADIUS) continue;
      items.splice(i, 1);
      game.physicsSystem?.removeEntity(item);
      this._learnHint();
      if (this.isInRange(game.player, TELL_AT_ONCE_RANGE)) game.dialogueSystem.open(this, this.getDialogueLines());
      return;
    }
  }

  _learnHint() {
    if (this.untoldHints.length === 0) this.untoldHints = [...TROGLODYTE_HINTS];
    const i = Math.floor(Math.random() * this.untoldHints.length);
    this.currentHint = this.untoldHints.splice(i, 1)[0];
  }
}
