import { GRID } from '../game/GameConfig.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import FOOTPRINT_CONTRACT from '../data/dungeon/footprintContract.json';
import { floorAnchorCells } from '../data/dungeon/footprints.js';
import { advancePhrase, canPlayTo, canPlayToPlayer, playPhrase, playPhraseAtPlayer } from './attunedMusic.js';
import { enemyDistance } from './enemyHitTest.js';
import { isCompanionTarget } from './companionTargets.js';

const C = GRID.CELL_SIZE;

// Coming this close to the pedestal is all it takes: the harp can't be refused.
const JOIN_RANGE = C * 2;
// Opposite the first crow, and a little higher, so both can be seen.
const SHOULDER_OFFSET = { x: C * 0.75, y: -C * 0.7 };
// Over the pedestal it waits on.
const PEDESTAL_OFFSET = { x: 0, y: -C * 0.95 };
// Share of the remaining distance closed per second (exponential ease).
const FOLLOW_EASE = 9;
// The most it moves in a second: easily, between enemies; quicker than the
// player can run when it comes back to the shoulder.
const FLOAT_SPEED = 170;
const RETURN_SPEED = 320;

// It plays to enemies this near the player, circling each at HOVER_RADIUS.
const GUARD_RANGE = C * 8;
const HOVER_RADIUS = C * 2.2;
const HOVER_TURN_SPEED = 2.4; // radians a second
// Seconds between phrases (attunedMusic.js), and before the first of a fight.
const PHRASE_REST = 3;
const FIRST_PHRASE_REST = 0.8;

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
 * While enemies are near the player it floats from one to the next and plays
 * to each (attunedMusic.js).
 *
 * Which floor holds the pedestal and whether the harp has joined live on the
 * D-room's interiorState.attuned (they last as long as that Dungeon does);
 * the pedestal's cell lives on the floor. Drawn by AttunedDraw.js.
 *
 * Its end comes from the Chained (TheChainedSystem). Every chain broken, it
 * turns its music on the player (`turnOnPlayer`), then the Chained takes it
 * overhead (`holdAt`) until it breaks apart. Either ending of the Chained's
 * fight leaves it gone for the run (`isGone`): killed, the harp disappears;
 * the pure ending, it is destroyed. Its pedestal stays, empty.
 */
export class AttunedSystem {
  constructor(game) {
    this.game = game;
    // The one harp. Also the speaker its line is told by (DialogueSystem).
    // `name` is what a death to it is put down to (DeathLedgerSystem).
    this.harp = { char: '⍦', color: '#ffe08a', position: { x: 0, y: 0 }, name: 'The Attuned' };
    this.turned = false; // playing at the player (every chain broken)
    this.heldAt = null;  // { x, y } middle: the Chained holds it overhead
    this._stopPlaying();
  }

  /** True once the Chained's fight has ended this run, either way. */
  isGone() {
    return !!this.game.chainedEndingThisRun;
  }

  get state() {
    return this.game.dungeonSystem.interiorState?.attuned ?? null;
  }

  /** True while the harp floats with the player. */
  isWithPlayer() {
    return !!this.game.player?.inDungeon && !!this.state?.joined && !this.isGone();
  }

  /** True while it says its line outside the Dungeon, before it is gone. */
  isSpeaking() {
    return this.game.dialogueSystem.getState()?.npc === this.harp;
  }

  /** True when the harp is somewhere the player can see it. */
  isVisible() {
    if (this.isGone()) return false;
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
    this._stopPlaying();
    if (this.isWithPlayer()) this._moveTo(this._shoulder());
    else if (floor.attunedPedestal) this._moveTo(this._overPedestal(floor));
  }

  // rest-parity: absent because the harp can't leave Red's Dungeon
  update(dt) {
    const { player, activeFloor } = this.game;
    if (!player || !this.state || this.isGone()) return;
    if (this.heldAt) {
      this._moveTo({ x: this.heldAt.x - C / 2, y: this.heldAt.y - C / 2 });
      return;
    }
    if (this.turned) {
      this._playToPlayer(dt);
      return;
    }
    if (!this.state.joined) {
      const cell = activeFloor?.attunedPedestal;
      if (!cell) return;
      const away = Math.hypot(player.position.x - cell.col * C, player.position.y - cell.row * C);
      if (away > JOIN_RANGE) return;
      this.state.joined = true;
    }
    const enemies = this._enemiesNearPlayer();
    this.phrases = this.phrases.filter(phrase =>
      advancePhrase(phrase, dt, this.game, activeFloor.collisionMap, this._enemies()));
    if (!enemies.includes(this.audience)) this.audience = this._nextAudience(enemies);
    if (!this.audience) {
      this.phraseRest = FIRST_PHRASE_REST;
      this._floatToward(this._shoulder(), RETURN_SPEED, dt);
      return;
    }

    this.hoverAngle += HOVER_TURN_SPEED * dt;
    this._floatToward(this._hoverPoint(this.audience), FLOAT_SPEED, dt);

    this.phraseRest -= dt;
    // Behind a wall it keeps circling until it has a clear line.
    if (this.phraseRest > 0 || !canPlayTo(activeFloor.collisionMap, this.harp.position, this.audience)) return;
    this.phrases.push(playPhrase(this.harp.position, this.audience));
    this.game.audioSystem?.playSFX?.('attuned_phrase', 0.35);
    this.phraseRest = PHRASE_REST;
    this.audience = this._nextAudience(enemies);
  }

  /** Every chain is broken: from now on it plays at the player. */
  turnOnPlayer() {
    this._stopPlaying();
    this.turned = true;
  }

  /** The Chained has it overhead: it goes where it is held, and plays no more. */
  holdAt(point) {
    this._stopPlaying();
    this.turned = false;
    this.heldAt = { x: point.x, y: point.y };
  }

  /** Back to itself: not turned, not held (the fight was left or lost). */
  release() {
    this.turned = false;
    this.heldAt = null;
  }

  /** Turned: it circles the player and plays at them, as it played to enemies. */
  _playToPlayer(dt) {
    const { player, activeFloor } = this.game;
    this.phrases = this.phrases.filter(phrase =>
      advancePhrase(phrase, dt, this.game, activeFloor.collisionMap, []));
    this.hoverAngle += HOVER_TURN_SPEED * dt;
    this._floatToward({
      x: player.position.x + Math.cos(this.hoverAngle) * HOVER_RADIUS,
      y: player.position.y + Math.sin(this.hoverAngle) * HOVER_RADIUS,
    }, FLOAT_SPEED, dt);
    this.phraseRest -= dt;
    if (this.phraseRest > 0 || !canPlayToPlayer(activeFloor.collisionMap, this.harp.position, player)) return;
    this.phrases.push(playPhraseAtPlayer(this.harp.position, player));
    this.game.audioSystem?.playSFX?.('attuned_phrase');
    this.phraseRest = PHRASE_REST;
  }

  /**
   * The player climbed out: the harp says why it won't follow, and is back on
   * its pedestal. It is seen outside only while that line is on screen.
   */
  leaveBehind() {
    if (!this.state?.joined || this.isGone()) return;
    this.returnToPedestal();
    this._moveTo(this._shoulder());
    this.game.dialogueSystem.open(this.harp, ['Too bright!']);
  }

  /** Back to the pedestal without a word (death, REST, a warp). */
  returnToPedestal() {
    if (this.state) this.state.joined = false;
    this.release();
    this._stopPlaying();
  }

  /** The music in flight, the enemy it plays to, and its rest: all back to nothing. */
  _stopPlaying() {
    this.phrases = [];
    this.audience = null;
    this.hoverAngle = 0;
    this.phraseRest = FIRST_PHRASE_REST;
  }

  /**
   * Where the harp circles while it plays to `enemy`. A one-cell enemy is
   * circled from its position; a body bigger than a cell (the Chained) from
   * outside its hitbox, or the harp would circle inside it.
   */
  _hoverPoint(enemy) {
    const cos = Math.cos(this.hoverAngle), sin = Math.sin(this.hoverAngle);
    const box = enemy.getHitbox();
    if (box.width <= C && box.height <= C) {
      return { x: enemy.position.x + cos * HOVER_RADIUS, y: enemy.position.y + sin * HOVER_RADIUS };
    }
    return {
      x: box.x + box.width / 2 - C / 2 + cos * (box.width / 2 + HOVER_RADIUS),
      y: box.y + box.height / 2 - C / 2 + sin * (box.height / 2 + HOVER_RADIUS),
    };
  }

  /**
   * Living hostile enemies on this floor: whatever a companion may fight
   * (companionTargets.js), and that rule's two exceptions, which only the
   * Attuned plays to: the Chained, Red's Dungeon Boss (TheChainedSystem; the
   * player is the one it tricks into joining in), and the raging chained
   * creature of Red's Pyramid while it is chained, the tell there
   * (ChainedPairSystem).
   */
  _enemies() {
    const pair = this.game.chainedPairSystem;
    return this.game._activeEnemies().filter(e => e.hp > 0 && !e.isDying && !e.commanded
      && (isCompanionTarget(e) || e.companionsLeaveAlone || pair.isHarpAudience(e)));
  }

  /**
   * The ones it plays to. A hidden enemy isn't given away. Near is measured
   * to the nearest edge of an enemy's body, so a big one (the Chained) is
   * near when its edge is, not its middle.
   */
  _enemiesNearPlayer() {
    const { game } = this;
    const { x, y } = game.player.position;
    return this._enemies().filter(e => (e.plane ?? 0) === (game.player.plane ?? 0)
      && !game._isHiddenEnemy(e) && enemyDistance(e, x, y, 'box') <= GUARD_RANGE);
  }

  /** The nearest enemy to the harp other than the one it just played to, or that one if it is alone. */
  _nextAudience(enemies) {
    const { x, y } = this.harp.position;
    const others = enemies.filter(e => e !== this.audience);
    const choices = others.length ? others : enemies;
    return choices.reduce((best, e) =>
      (!best || enemyDistance(e, x, y) < enemyDistance(best, x, y) ? e : best), null);
  }

  _floatToward(target, maxSpeed, dt) {
    const { position } = this.harp;
    const dx = target.x - position.x;
    const dy = target.y - position.y;
    const away = Math.hypot(dx, dy);
    if (away === 0) return;
    const step = Math.min(away * (1 - Math.exp(-FOLLOW_EASE * dt)), maxSpeed * dt);
    position.x += (dx / away) * step;
    position.y += (dy / away) * step;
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
