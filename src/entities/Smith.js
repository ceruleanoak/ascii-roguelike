import { NeutralCharacter } from './NeutralCharacter.js';

const ONYX_HAMMER = '⬢';

/**
 * Smith — works the hearth in Red's Forge Room (GLOSSARY.md).
 *
 * Says one line, what he forges and what he takes for it; to a player with
 * the Onyx Hammer in hand, the refiner's fire instead. Once heard, SPACE
 * opens the forging (SmithSystem) for a player carrying a hammer he works on
 * (the Onyx Hammer, or the Cinder Hammer for the Holy Hammer); for anyone
 * else he says the line again.
 */
export class Smith extends NeutralCharacter {
  constructor(x, y) {
    super('S', '#ff9944', x, y);
    this.persuadeOwner = 'smithSystem';
  }

  getDialogueLines(game) {
    // An Onyx Hammer in hand: the refiner's fire, that nothing impure stands in
    // (Malachi 3:2). Wording proposed, not ratified (dungeon-boss-red.md).
    if (game?.player?.heldItem?.char === ONYX_HAMMER) {
      return ['WHO SHALL STAND IN THE REFINER\'S FIRE? NOTHING IMPURE.'];
    }
    return ['BRING ME AN ONYX HAMMER AND A GEM. I WILL PUT FIRE IN IT.'];
  }

  update(dt, game) {
    super.update(dt); // pulse animation
    this.updateTalkIndicator(game);
  }
}
