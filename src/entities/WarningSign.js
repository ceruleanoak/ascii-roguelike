import { NeutralCharacter } from './NeutralCharacter.js';

/**
 * The board beside the north exit of the Gray's L9 (GrayZoneSystem). Read like
 * any speaker, through the dialogue box, but it is a thing: it doesn't pulse.
 */
export class WarningSign extends NeutralCharacter {
  constructor(x, y) {
    super('╤', '#a8a294', x, y);
    this.pulseMin = 1;
    this.persuadeRefusal = 'NO ONE.'; // PERSUADE beside a board finds nobody
  }

  getDialogueLines() {
    return ['None who strive further will be found.'];
  }

  update(dt, game) {
    super.update(dt);
    this.updateTalkIndicator(game);
  }
}
