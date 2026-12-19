import { GRID, INTERACTION_RANGE } from '../game/GameConfig.js';
import { menuIntent } from './MenuInput.js';
import { BottleMapOverlay } from '../rendering/ui/BottleMapOverlay.js';

/**
 * The Message in a Bottle — a green Ocean's map to the Sunken Ship.
 *
 * Sometimes a bottle (δ) washes up on the wrack line beside a green Ocean's
 * Wreckage (oceanShape.js wreckAshore). SPACE beside it freezes the world
 * (PauseSystem modal) and unrolls what was inside: a map of this coast with
 * no words on it, only the Pearl (●) on its pedestal (∏), a dotted way out
 * through the east wall, and the ship waiting past it. The Sunken Ship is
 * behind that east exit (PearlSystem), so the map tells a player who has
 * never seen the pedestal that a Pearl offered here leads somewhere.
 *
 * The bottle stays where it lies, so the map can be read again. Any confirm
 * key or SHIFT rolls it back up.
 */

// Matches the other modals' beat: the map fades in over this window, and a
// held SPACE can't close it the instant it opens.
const INPUT_LOCKOUT_MS = 400;

// Where the pedestal rises when it hasn't yet: the first cell of
// PearlSystem.revealPearlPedestal's search.
const PEDESTAL_DEFAULT = { col: 14, row: 10 };

const C = GRID.CELL_SIZE;

export class MessageBottle {
  constructor(game) {
    this.game = game;
    this.overlay = new BottleMapOverlay();
    this.map = null;        // { cells, pedestal } read off the room at opening
    this.openedAt = 0;
    this.inputReadyAt = 0;
  }

  /** SPACE dispatch: opens the map beside a bottle. True when it opened. */
  handleSpacePress() {
    const game = this.game;
    const room = game.currentRoom;
    if (!room?.oceanShape || room.zone !== 'green') return false;
    if (!this._findNearby(room)) return false;
    if (!game.pauseSystem.openModal(this)) return false;
    this.map = readCoast(room);
    this.openedAt = performance.now();
    this.inputReadyAt = this.openedAt + INPUT_LOCKOUT_MS;
    return true;
  }

  // ── PauseSystem modal contract ───────────────────────────────────────────

  handleKey(key, event) {
    if (event?.repeat) return;
    if (performance.now() < this.inputReadyAt) return;
    const intent = menuIntent(event);
    if (intent === 'confirm' || intent === 'shift' || key === 'Escape') {
      this.game.pauseSystem.closeModal();
    }
  }

  render(renderer, game) {
    this.overlay.render(renderer, game, this);
  }

  onClose() {
    this.map = null;
  }

  _findNearby(room) {
    const { player } = this.game;
    const px = player.position.x + C / 2;
    const py = player.position.y + C / 2;
    const reach = INTERACTION_RANGE + C / 2;
    return room.backgroundObjects.find(o => o.messageBottle && !o.destroyed
      && Math.hypot(o.position.x + C / 2 - px, o.position.y + C / 2 - py) <= reach) || null;
  }
}

/**
 * The coast as the map draws it: one kind per cell ('land', 'sand',
 * 'shallow', 'deep', 'rock', 'wall'), read off the room as it stands, and
 * where the pedestal is or will rise.
 */
function readCoast(room) {
  const cells = [];
  for (let row = 0; row < GRID.ROWS; row++) {
    cells.push(new Array(GRID.COLS).fill('land'));
    for (let col = 0; col < GRID.COLS; col++) {
      if (row === 0 || col === 0 || row === GRID.ROWS - 1 || col === GRID.COLS - 1) cells[row][col] = 'wall';
    }
  }
  const rank = { land: 0, sand: 1, shallow: 2, deep: 3, rock: 4, wall: 5 };
  for (const o of room.backgroundObjects) {
    if (o.destroyed) continue;
    const col = Math.round(o.position.x / C);
    const row = Math.round(o.position.y / C);
    if (!cells[row] || cells[row][col] === undefined || cells[row][col] === 'wall') continue;
    const kind = o.char === '0' ? 'rock'
      : o.deepWater ? 'deep'
      : o.char === '~' ? 'shallow'
      : (o.char === '.' || o.typeId === 'yard_prop') && col >= room.oceanShape.beachTo[row] ? 'sand'
      : null;
    if (kind && rank[kind] > rank[cells[row][col]]) cells[row][col] = kind;
  }
  const pedestal = room.pearlPedestal
    ? { col: room.pearlPedestal.col, row: room.pearlPedestal.row }
    : PEDESTAL_DEFAULT;
  return { cells, pedestal };
}
