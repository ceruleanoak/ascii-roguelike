import { Inscription } from './Inscription.js';

/** The board beside the north exit of the Gray's L9 (GrayZoneSystem). */
export class WarningSign extends Inscription {
  constructor(x, y) {
    super('╤', '#a8a294', x, y, ['None who strive further will be found.']);
  }
}
