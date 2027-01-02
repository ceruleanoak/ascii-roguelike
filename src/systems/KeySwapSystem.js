import { GRID } from '../game/GameConfig.js';

/**
 * KeySwapSystem — which keys walk and which dodge.
 *
 * WASD walks and the arrows dodge until the player presses SPACE at the square
 * between MOVE and DODGE in REST; then they trade. The physical key is turned
 * into the key it stands in for once, in main.js's keydown/keyup, so
 * game.keys always means walking and game.arrowKeys always means dodging.
 *
 * Everything that reads a key as itself stays as typed: Spell letters, menus
 * (which take both sets) and the arrows under TAB.
 *
 * While TAB is held nothing walks or dodges: the held keys are parked, so
 * every reader of game.keys / game.arrowKeys sees none, and whatever is still
 * held when TAB is let go takes effect again.
 *
 * A preference, not run state: it outlives death, and ends with the page.
 */
const PAIRS = [['w', 'ArrowUp'], ['a', 'ArrowLeft'], ['s', 'ArrowDown'], ['d', 'ArrowRight']];
const SWAP = Object.fromEntries(PAIRS.flatMap(([walk, dodge]) => [[walk, dodge], [dodge, walk]]));

// Centre of the square, level with the words MOVE and DODGE.
export const KEY_SWAP_X = GRID.WIDTH / 2;
export const KEY_SWAP_Y = GRID.HEIGHT - GRID.CELL_SIZE * 5;
const REACH = GRID.CELL_SIZE * 1.5;

export class KeySwapSystem {
  constructor(game) {
    this.game = game;
    this.swapped = false;
    this._parked = null; // Set of roles held through TAB
  }

  /** The key `key` stands in for: 'w' | 'a' | 's' | 'd' walk, 'Arrow…' dodge, anything else is itself. */
  roleOf(key) {
    const name = key.length === 1 ? key.toLowerCase() : key;
    return this.swapped ? SWAP[name] ?? name : name;
  }

  /** A physical key went down or up; anything that neither walks nor dodges is ignored. */
  setHeld(key, down) {
    const role = this.roleOf(key);
    if (!(role in SWAP)) return;
    const parked = this.game.keys.tab ? this._parked : null;
    if (down && parked) parked.add(role);
    else this._setLive(role, down);
    if (!down) parked?.delete(role);
  }

  /** TAB pressed: let go of everything that walks or dodges. */
  park() {
    const { keys, arrowKeys } = this.game;
    this._parked = new Set(Object.keys(SWAP).filter(role => keys[role] || arrowKeys[role]));
    for (const role of this._parked) this._setLive(role, false);
  }

  /** TAB released: the keys still held work again. */
  unpark() {
    for (const role of this._parked ?? []) this._setLive(role, true);
    this._parked = null;
  }

  _setLive(role, down) {
    const { keys, arrowKeys, player } = this.game;
    if (!role.startsWith('Arrow')) keys[role] = down;
    else arrowKeys[role] = down && !player?.polymorphed; // a frog has no roll
  }

  isPlayerAtSquare() {
    const pos = this.game.player?.position;
    if (!pos) return false;
    const half = GRID.CELL_SIZE / 2;
    return Math.hypot(pos.x + half - KEY_SWAP_X, pos.y + half - KEY_SWAP_Y) < REACH;
  }

  /** SPACE in REST. Returns true when the square took the press. */
  trySpacePress() {
    if (!this.isPlayerAtSquare()) return false;
    this.swapped = !this.swapped;
    // A key held through the trade would otherwise stay down in its old role.
    const { keys, arrowKeys } = this.game;
    for (const [walk, dodge] of PAIRS) keys[walk] = arrowKeys[dodge] = false;
    return true;
  }
}
