import { NeutralCharacter } from './NeutralCharacter.js';

/**
 * Something written that stands in a Room (a board, a stone). SPACE reads it
 * through the dialogue box like any speaker, but it is a thing: it doesn't pulse.
 */
export class Inscription extends NeutralCharacter {
  constructor(char, color, x, y, lines) {
    super(char, color, x, y);
    this.lines = lines;
    this.pulseMin = 1;
    this.persuadeRefusal = 'NO ONE.'; // PERSUADE beside it finds nobody
  }

  getDialogueLines() {
    return this.lines;
  }

  update(dt, game) {
    super.update(dt);
    this.updateTalkIndicator(game);
  }
}
