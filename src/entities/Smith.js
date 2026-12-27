import { NeutralCharacter } from './NeutralCharacter.js';

/**
 * Smith — works the hearth in Red's Forge Room (GLOSSARY.md).
 *
 * Says one line, what he forges and what he takes for it. Once heard, SPACE
 * opens the forging (SmithSystem) for a player carrying a hammer he works on
 * (the Onyx Hammer, or the Cinder Hammer for the Holy Hammer); for anyone
 * else he says the line again.
 */
export class Smith extends NeutralCharacter {
  constructor(x, y) {
    super('S', '#ff9944', x, y);
    this.persuadeOwner = 'smithSystem';
  }

  getDialogueLines() {
    return ['BRING ME AN ONYX HAMMER AND A GEM. I WILL PUT FIRE IN IT.'];
  }

  update(dt, game) {
    super.update(dt); // pulse animation
    this.updateTalkIndicator(game);
  }
}
