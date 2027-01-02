import { Inscription } from './Inscription.js';

const WIP_COLOR = '#ffaa00';
const WIP_NOTICE = 'Look forward to additional content soon. Thank you for participating in the beta.';

/**
 * Stands where the open beta's content runs out (claudedocs/open-beta-scope.md):
 * the letters WIP, and SPACE reads the notice. Remove a marker in the change
 * that finishes what it stands for.
 *
 * One that isn't among the room's NPCs is never drawn. It only gives an
 * unfinished object the same notice (`floor.wipNotices`).
 */
export class WipMarker extends Inscription {
  constructor(x, y) {
    super('WIP', WIP_COLOR, x, y, [WIP_NOTICE]);
  }
}
