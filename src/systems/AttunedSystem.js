import { GRID } from '../game/GameConfig.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import FOOTPRINT_CONTRACT from '../data/dungeon/footprintContract.json';
import { floorAnchorCells } from '../data/dungeon/footprints.js';

const C = GRID.CELL_SIZE;

// Coming this close to the pedestal is all it takes: the harp can't be refused.
const JOIN_RANGE = C * 2;
// Opposite the first crow, and a little higher, so both can be seen.
const SHOULDER_OFFSET = { x: C * 0.75, y: -C * 0.7 };
// Over the pedestal it waits on.
const PEDESTAL_OFFSET = { x: 0, y: -C * 0.95 };
// Share of the remaining distance closed per second (exponential ease).
const FOLLOW_EASE = 9;

// How many cells nearer the middle outweigh one crowded cell beside the pedestal.
const CROWDING_COST = 2;

const PEDESTAL_CHAR = '∏';
const PEDESTAL_COLOR = '#8a8078';

const cellOf = obj => ({
  col: Math.round(obj.position.x / C),
  row: Math.round(obj.position.y / C),
});

/** True when something solid on `cell` would split the `reachable` cells ("row,col"). */
function cutsOff(reachable, cell) {
  const [start] = [...reachable].filter(key => key !== cell);
  if (!start) return false;
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) {
    const [row, col] = queue.pop().split(',').map(Number);
    for (const key of [`${row + 1},${col}`, `${row - 1},${col}`, `${row},${col + 1}`, `${row},${col - 1}`]) {
      if (key === cell || seen.has(key) || !reachable.has(key)) continue;
      seen.add(key);
      queue.push(key);
    }
  }
  return seen.size < reachable.size - 1;
}

/**
 * AttunedSystem — the Attuned (GLOSSARY.md), the harp of Red's Dungeon.
 *
 * It waits on a pedestal on one floor of every Red Dungeon (the recipe's
 * `attunedPedestal.basement`), joins the player who comes near, and floats at
 * their shoulder from floor to floor. It is never an item: nothing puts it in
 * a slot or the inventory. It can't leave the Dungeon, so any way out puts it
 * back on its pedestal.
 *
 * Which floor holds the pedestal and whether the harp has joined live on the
 * D-room's interiorState.attuned (they last as long as that Dungeon does);
 * the pedestal's cell lives on the floor. Drawn by AttunedDraw.js.
 */
export class AttunedSystem {
  constructor(game) {
    this.game = game;
    // The one harp. Also the speaker its line is told by (DialogueSystem).
    this.harp = { char: '⍦', color: '#ffe08a', position: { x: 0, y: 0 } };
  }

  get state() {
    return this.game.dungeonSystem.interiorState?.attuned ?? null;
  }

  /** True while the harp floats with the player. */
  isWithPlayer() {
    return !!this.game.player?.inDungeon && !!this.state?.joined;
  }

  /** True while it says its line outside the Dungeon, before it is gone. */
  isSpeaking() {
    return this.game.dialogueSystem.getState()?.npc === this.harp;
  }

  /** True when the harp is somewhere the player can see it. */
  isVisible() {
    if (this.isSpeaking() || this.isWithPlayer()) return true;
    return !!this.game.player?.inDungeon && !!this.game.activeFloor?.attunedPedestal;
  }

  /**
   * Stand the pedestal on a finished floor: an open cell near the middle that
   * can be reached from the way up, with as little beside it as can be, so it
   * is seen at once and doesn't narrow a passage. `reachable` is a Set of "row,col".
   */
  placePedestal(floor, reachable) {
    const { collisionMap, backgroundObjects } = floor;
    const midRow = (floor.gridRows - 1) / 2;
    const midCol = (floor.gridCols - 1) / 2;
    const anchors = new Set(floorAnchorCells(FOOTPRINT_CONTRACT, floor.diagonals)
      .map(({ row, col }) => `${row},${col}`));
    const taken = new Set([
      ...backgroundObjects.filter(o => !o.destroyed), ...floor.enemies, ...floor.items,
    ].map(o => {
      const { row, col } = cellOf(o);
      return `${row},${col}`;
    }));

    const open = [...reachable].map(key => {
      const [row, col] = key.split(',').map(Number);
      return { row, col, key };
    }).filter(({ key }) => !anchors.has(key) && !taken.has(key));
    // How many of the eight cells around are something other than bare floor.
    const crowding = ({ row, col }) => {
      let n = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const key = `${row + dr},${col + dc}`;
          if (collisionMap[row + dr]?.[col + dc] !== false || taken.has(key) || anchors.has(key)) n++;
        }
      }
      return n;
    };
    const distance = ({ row, col }) => Math.hypot(row - midRow, col - midCol);
    const cell = open
      .map(c => ({ ...c, score: distance(c) + crowding(c) * CROWDING_COST }))
      .sort((a, b) => a.score - b.score)
      .find(({ key }) => !cutsOff(reachable, key));
    if (!cell) return;

    const pedestal = new BackgroundObject(PEDESTAL_CHAR, cell.col * C, cell.row * C, {
      typeId: 'yard_prop',
      variantOverrides: { name: 'Pedestal', color: PEDESTAL_COLOR, solid: true, bulletInteraction: 'block' },
    });
    pedestal.color = PEDESTAL_COLOR;
    pedestal.animationColor = PEDESTAL_COLOR; // what actually renders (getRenderPosition)
    backgroundObjects.push(pedestal);
    floor.attunedPedestal = { row: cell.row, col: cell.col };
  }

  /** A floor went live: the harp arrives with the player, or is on its pedestal. */
  onFloorActivated(floor) {
    if (this.isWithPlayer()) this._moveTo(this._shoulder());
    else if (floor.attunedPedestal) this._moveTo(this._overPedestal(floor));
  }

  // rest-parity: absent because the harp can't leave Red's Dungeon
  update(dt) {
    const { player, activeFloor } = this.game;
    if (!player || !this.state) return;
    if (!this.state.joined) {
      const cell = activeFloor?.attunedPedestal;
      if (!cell) return;
      const away = Math.hypot(player.position.x - cell.col * C, player.position.y - cell.row * C);
      if (away > JOIN_RANGE) return;
      this.state.joined = true;
    }
    const target = this._shoulder();
    const share = 1 - Math.exp(-FOLLOW_EASE * dt);
    const { position } = this.harp;
    position.x += (target.x - position.x) * share;
    position.y += (target.y - position.y) * share;
  }

  /**
   * The player climbed out: the harp says why it won't follow, and is back on
   * its pedestal. It is seen outside only while that line is on screen.
   */
  leaveBehind() {
    if (!this.state?.joined) return;
    this.returnToPedestal();
    this._moveTo(this._shoulder());
    this.game.dialogueSystem.open(this.harp, ['Too bright!']);
  }

  /** Back to the pedestal without a word (death, REST, a warp). */
  returnToPedestal() {
    if (this.state) this.state.joined = false;
  }

  _shoulder() {
    const { x, y } = this.game.player.position;
    return { x: x + SHOULDER_OFFSET.x, y: y + SHOULDER_OFFSET.y };
  }

  _overPedestal({ attunedPedestal: { row, col } }) {
    return { x: col * C + PEDESTAL_OFFSET.x, y: row * C + PEDESTAL_OFFSET.y };
  }

  _moveTo({ x, y }) {
    this.harp.position.x = x;
    this.harp.position.y = y;
  }
}
