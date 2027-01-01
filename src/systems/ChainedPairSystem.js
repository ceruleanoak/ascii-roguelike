import { GRID } from '../game/GameConfig.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import { Enemy } from '../entities/Enemy.js';
import { ENEMIES } from '../data/enemies.js';
import { steerHeading } from './npcSteering.js';

const C = GRID.CELL_SIZE;

// The pair flanks the Justice Slot (row 8, col 12), 7 cells to either side.
const POST_ROW = 8;
const POST_COLS = [5, 19];
// Each starts one cell in from its post, toward the Slot.
const START_STEP = [1, -1];
// How far from its post a chained creature can go.
const CHAIN_LENGTH = C * 2.5;

// Placeholder creature (dungeon-boss-red.md, "Build plan": both are the same
// creature with the same glyph; which creature is not decided). The Ogre is a
// slow brute whose 2.5-cell reach matches the chain. 8 HP is about 24 seconds
// of the harp's music (1 damage every 3 seconds, AttunedSystem).
const CREATURE_CHAR = 'O';
const CREATURE_HP = 8;

// The freed raging one walks to the way up and is gone. If something keeps it
// from getting there, it is gone anyway after this long, so it can never stand
// on the stairs for good.
const LEAVE_SPEED = 30;
const LEAVE_ARRIVE = C * 0.8;
const LEAVE_TIMEOUT = 15;

const POST_CHAR = '╥'; // a fence post (set-dressing-rulebook.md width table)
const POST_COLOR = '#8a8078';

// Clones, never the shared ENEMIES entry: no loot (a retry would farm it), no
// picking things up, and the HP the harp is tuned against.
const raging = () => ({
  ...ENEMIES[CREATURE_CHAR],
  hp: CREATURE_HP,
  noLoot: true,
  itemUsage: null, // no item usage at all (a disabled block still drops on death)
});
// The calm one, and the raging one once freed: never fights.
const calm = () => ({ ...raging(), pacifist: true });

const alive = enemy => enemy.hp > 0 && !enemy.isDying;

/**
 * ChainedPairSystem — the chained creatures, the quest behind Red's Justice
 * Slot (claudedocs/dungeon-boss-red.md, "Build plan: the two chained
 * creatures").
 *
 * Two of the same creature are chained to posts on either side of the Slot,
 * one raging and one calm, sides rolled each visit. Any hammer the player
 * swings at a post breaks that creature's chain (hitting the creature only
 * hurts it). Freed, the raging one leaves in peace, and the Slot shows the
 * Hammer: the right choice. Freeing the calm one turns it on the player, and
 * the raging one dying (to the harp, or the player) leaves the Slot blank: the
 * wrong choice. Leaving the floor and coming back puts the pair back, until
 * the right choice is made.
 *
 * The harp plays only to the raging one while it is chained, the tell
 * (isHarpAudience); no companion goes near either one (companionTargets.js).
 *
 * State lives on the Pyramid floor as `floor.chainedPair`, so it lasts as long
 * as that Dungeon does. Drawn by ChainedPairDraw.js.
 */
export class ChainedPairSystem {
  constructor(game) {
    this.game = game;
  }

  /**
   * Stand the two posts on a Pyramid being generated, for the Slot `slotKey`.
   * Returns what the floor keeps as `chainedPair`.
   */
  placePosts(backgroundObjects, slotKey) {
    const posts = POST_COLS.map((col, i) => {
      const obj = new BackgroundObject(POST_CHAR, col * C, POST_ROW * C, {
        typeId: 'yard_prop',
        variantOverrides: { name: 'Post', color: POST_COLOR, solid: true, bulletInteraction: 'block' },
      });
      obj.color = POST_COLOR;
      obj.animationColor = POST_COLOR; // what actually renders (getRenderPosition)
      obj.indestructible = true;
      backgroundObjects.push(obj);
      return { obj, row: POST_ROW, col, startCol: col + START_STEP[i] };
    });
    // outcome: null until a choice is made, then 'right' or 'wrong'.
    return { slotKey, posts, creatures: [], outcome: null };
  }

  /**
   * A floor went live: the pair is put back unless the right choice was made,
   * or the Chained below has already met its end. Its Vault won't be fought
   * again, so the two are gone and only their posts are left.
   */
  onFloorActivated(floor) {
    const pair = floor.chainedPair;
    if (!pair || pair.outcome === 'right') return;
    for (const creature of pair.creatures) this._remove(floor, creature);
    if (this._vaultSpent()) {
      pair.creatures = [];
      return;
    }
    const ragingIndex = Math.random() < 0.5 ? 0 : 1;
    pair.creatures = pair.posts.map((post, i) => this._spawn(floor, post, i === ragingIndex ? 'raging' : 'calm'));
    pair.outcome = null;
  }

  // True once the Chained's fight is over in this Dungeon. The ending alone
  // isn't enough: another Red Dungeon in the same run still needs its pair to
  // open its Pyramid, and there the Vault floor doesn't exist yet.
  _vaultSpent() {
    if (!this.game.chainedEndingThisRun) return false;
    const floors = this.game.dungeonSystem?.interiorState?.floors ?? {};
    return Object.values(floors).some(floor => floor?.isVault);
  }

  // rest-parity: absent because the chained creatures only exist in Red's Pyramid
  update(dt) {
    const floor = this.game.activeFloor;
    const pair = floor?.chainedPair;
    if (!pair) return;
    for (const creature of [...pair.creatures]) {
      const chained = creature.chainedCreature;
      if (!alive(creature)) {
        if (chained.role === 'raging' && !chained.freed) this._decide(floor, pair, 'wrong');
        continue;
      }
      if (chained.leaving) this._walkAway(floor, pair, creature, dt);
    }
  }

  /**
   * A melee attack touched a background object (CombatSystem). True when it
   * was a post: a hammer in the player's hands breaks the chain, anything
   * else glances off.
   */
  onPostHit(attack, obj) {
    const floor = this.game.activeFloor;
    const post = floor?.chainedPair?.posts.find(p => p.obj === obj);
    if (!post) return false;
    attack.hasHitObject = true;
    const creature = floor.chainedPair.creatures.find(c => c.chainedCreature.post === post);
    const free = creature && alive(creature) && !creature.chainedCreature.freed;
    if (attack.owner !== this.game.player || attack.weaponSubtype !== 'hammer' || !free) {
      this.game.combatSystem.createDamageNumber('!', obj.position.x, obj.position.y, '#aaaaaa');
      return true;
    }
    this._breakChain(floor, creature);
    return true;
  }

  /** True for the one the harp plays to: the raging one, still chained. */
  isHarpAudience(enemy) {
    const chained = enemy.chainedCreature;
    return !!chained && chained.role === 'raging' && !chained.freed;
  }

  _breakChain(floor, creature) {
    const { game } = this;
    const chained = creature.chainedCreature;
    chained.freed = true;
    creature.leash = null;
    game.audioSystem?.playSFX?.('chain_break');
    const { x, y } = chained.post.obj.position;
    game.combatSystem.createDamageNumber('×', x, y, POST_COLOR);
    if (chained.role === 'raging') {
      // It turns harmless at once: whatever it was winding up goes nowhere.
      creature.data = calm();
      creature.windupTimer = 0;
      creature.state = 'idle';
      chained.leaving = true;
      this._decide(floor, floor.chainedPair, 'right');
    } else {
      creature.data = raging();
      creature.setTarget?.(game.player);
      this._decide(floor, floor.chainedPair, 'wrong');
    }
  }

  /** The first choice made is the one that counts, until the pair is put back. */
  _decide(floor, pair, outcome) {
    if (pair.outcome) return;
    pair.outcome = outcome;
    if (outcome === 'right') this.game.dungeonPuzzleSystem.revealPyramidSlot(floor, pair.slotKey);
  }

  _walkAway(floor, pair, creature, dt) {
    const chained = creature.chainedCreature;
    chained.leaveTime += dt;
    const tx = floor.stairsUpCol * C;
    const ty = floor.stairsUpRow * C;
    const away = Math.hypot(creature.position.x - tx, creature.position.y - ty);
    if (away <= LEAVE_ARRIVE || chained.leaveTime >= LEAVE_TIMEOUT) {
      this._remove(floor, creature);
      pair.creatures = pair.creatures.filter(c => c !== creature);
      return;
    }
    // An Enemy's velocity blends toward targetVelocity, so the heading is
    // written there (steerHeading is steerToward's own route-finding).
    const { heading } = steerHeading(this.game, creature, tx, ty, LEAVE_SPEED);
    creature.targetVelocity.vx = heading.x * LEAVE_SPEED;
    creature.targetVelocity.vy = heading.y * LEAVE_SPEED;
  }

  _spawn(floor, post, role) {
    const { game } = this;
    const creature = new Enemy(CREATURE_CHAR, post.startCol * C, post.row * C, 0, role === 'raging' ? raging() : calm());
    creature.setCollisionMap(floor.collisionMap);
    creature.setBackgroundObjects(floor.backgroundObjects);
    creature.setTarget?.(game.player);
    creature.setGame?.(game);
    creature.uncounted = true;
    creature.leash = { x: post.obj.position.x, y: post.obj.position.y, radius: CHAIN_LENGTH };
    creature.chainedCreature = { role, post, freed: false, leaving: false, leaveTime: 0 };
    floor.enemies.push(creature);
    game.physicsSystem.addEntity(creature);
    return creature;
  }

  _remove(floor, creature) {
    const i = floor.enemies.indexOf(creature);
    if (i !== -1) floor.enemies.splice(i, 1);
    this.game.physicsSystem.removeEntity(creature);
  }
}
