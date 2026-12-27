import { GRID } from '../game/GameConfig.js';
import { TheChained, FIST_HIT_RADIUS, SWING_DAMAGE } from '../entities/TheChained.js';
import { RED_CHAINED_SPEC } from '../data/dungeonBosses/red.js';
import { createDebris } from '../entities/Debris.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';

const C = GRID.CELL_SIZE;

// Where it is bound in the Vault (24 × 24 cells): the face's middle, well
// south of the way in, so the player arrives out of its reach and walks to
// it. The sealed inner door is behind it, in the south wall.
const BOUND_COL = 12;
const BOUND_ROW = 13;
// The staples its chains are driven into, one in each side wall, a row above
// the face's middle (cells; the wall itself is column 0 and the last column).
const STAPLE_ROW = 12;

const SWING_KNOCKBACK = 300;
const DEBRIS_COLOR = '#7a3a2a';

// The staple each chain is driven into: a fixture in the wall, struck like
// any object. Its glyph and color are RED_CHAINED_SPEC's.
const STAPLE_CHAR = RED_CHAINED_SPEC.staple;
const STAPLE_COLOR = RED_CHAINED_SPEC.colors.staple;
const GLANCE_COLOR = '#aaaaaa';
const LINK_DEBRIS = 5;

/**
 * TheChainedSystem: Red's Vault encounter (claudedocs/dungeon-boss-red.md).
 * DungeonBossSystem holds it and hands it the Vaults whose Dungeon Recipe
 * names `red`; the Hoardmaw's encounter stays its own.
 *
 * Same contract as the Hoardmaw's. The Chained rides floor.enemies, so the
 * interior loop is its sole driver and CombatSystem and the Attuned's music
 * hit it like any enemy; this system only reads what it raised that tick and
 * resolves it against the world. It never calls chained.update() (#216).
 *
 * Built so far: bound, swinging at the harp, hurt by the harp and the
 * player, and dying (slice 2); its chains, which only the Cinder Hammer
 * breaks, struck at the staple in the wall (slice 3). Both endings (slice 4)
 * are still to come: dying today only opens the way up, and breaking both
 * chains leaves it with both arms hanging still.
 */
export class TheChainedSystem {
  constructor(game) {
    this.game = game;
    this.chained = null;    // the live encounter entity, or null
    this.vaultFloor = null; // the floor whose roster holds it
    this.staples = [];      // { obj, arm }: the wall fixtures its chains are driven into
  }

  /** True while the Chained is bound and alive. */
  isLive() {
    return !!this.chained && !this.chained.defeated;
  }

  /** A Red Vault went live. Returns false when there is nothing to fight. */
  spawn(floor) {
    if (this.game.chainedDefeatedThisRun) return false;
    if (this.chained && !this.chained.defeated) return true; // already live (cached floor)

    const stapleObjs = [1, floor.gridCols - 2].map(col => this._placeStaple(floor, col));
    const middle = obj => ({ x: obj.position.x + C / 2, y: obj.position.y + C / 2 });
    const chained = new TheChained(BOUND_COL * C + C / 2, BOUND_ROW * C + C / 2,
      { left: middle(stapleObjs[0]), right: middle(stapleObjs[1]) });
    this.staples = chained.arms.map((arm, i) => ({ obj: stapleObjs[i], arm }));
    chained.setCollisionMap(floor.collisionMap);
    chained.setBackgroundObjects(floor.backgroundObjects);
    chained.target = this.game.player;
    this.game.physicsSystem.addEntity(chained);
    floor.enemies.push(chained);
    this.chained = chained;
    this.vaultFloor = floor;
    return true;
  }

  update() {
    const chained = this.chained;
    const game = this.game;
    if (!chained || !game.activeFloor?.isVault || !game.player) return;

    chained.target = game.player;
    chained.quarry = this.quarry();

    if (chained.stepLanded) game.audioSystem?.playSFX?.('chained_step');
    if (chained.swungAt) game.audioSystem?.playSFX?.('chained_swing');
    this._resolveSwings(chained);

    if (chained.defeated) this._defeat();
  }

  /**
   * What the Chained swings at: the Attuned wherever it is, on the player's
   * shoulder or off playing. With no harp along (a DUNGEON WARP straight to
   * the Vault) it swings at the player — Proposed, not yet ratified.
   */
  quarry() {
    const game = this.game;
    const attuned = game.attunedSystem;
    if (attuned?.isWithPlayer()) {
      const { x, y } = attuned.harp.position;
      return { x: x + C / 2, y: y + C / 2 };
    }
    const p = game.player;
    return { x: p.position.x + p.width / 2, y: p.position.y + p.height / 2 };
  }

  /** A staple in the wall, beside the wall itself, on the staple row. */
  _placeStaple(floor, col) {
    const obj = new BackgroundObject(STAPLE_CHAR, col * C, STAPLE_ROW * C, {
      typeId: 'yard_prop',
      variantOverrides: { name: 'Staple', color: STAPLE_COLOR, solid: true, bulletInteraction: 'block' },
    });
    obj.color = STAPLE_COLOR;
    obj.animationColor = STAPLE_COLOR; // what actually renders (getRenderPosition)
    obj.indestructible = true;
    floor.backgroundObjects.push(obj);
    return obj;
  }

  /**
   * A melee blow landed on `obj`. On one of the Chained's staples, the Cinder
   * Hammer in the player's hands breaks that chain (`breaksChains`); anything
   * else glances off with `!`, as a hammer too weak for a glittering rock
   * does. Returns true when `obj` was a staple, so nothing else answers it.
   */
  onStapleHit(attack, obj) {
    const staple = this.staples.find(s => s.obj === obj);
    if (!staple || !this.isLive()) return false;
    attack.hasHitObject = true;
    const game = this.game;
    if (attack.owner !== game.player || !attack.breaksChains || staple.arm.broken) {
      game.combatSystem.createDamageNumber('!', obj.position.x, obj.position.y, GLANCE_COLOR);
      return true;
    }
    this.chained.breakChain(staple.arm);
    game.audioSystem?.playSFX?.('chain_break');
    const at = { x: obj.position.x + C / 2, y: obj.position.y + C / 2 };
    for (const piece of createDebris(at.x, at.y, LINK_DEBRIS, RED_CHAINED_SPEC.colors.chain)) {
      piece.hutPlane = true;
      piece.setCollisionMap(this.chained.collisionMap);
      game.debris.push(piece);
      game.physicsSystem.addEntity(piece);
    }
    return true;
  }

  /** A sweep aimed at the harp hurts a player standing in its way (ratified). */
  _resolveSwings(chained) {
    const game = this.game;
    const player = game.player;
    const px = player.position.x + player.width / 2;
    const py = player.position.y + player.height / 2;
    for (const arm of chained.sweepingFists()) {
      if (Math.hypot(px - arm.fist.x, py - arm.fist.y) >= FIST_HIT_RADIUS) continue;
      arm.landed = true;
      if (player.invulnerabilityTimer > 0 || player.dodgeRoll?.active) continue;
      player.takeDamage(SWING_DAMAGE, { attacker: chained });
      game.physicsSystem.applyDamageKnockback(player, {}, arm.fist.x, arm.fist.y, SWING_KNOCKBACK);
    }
  }

  /**
   * It died to the harp, the player or both. For now the way up opens and the
   * body comes apart; what follows (the Attuned disappears, the Vault holds
   * nothing) is slice 4.
   */
  _defeat() {
    const game = this.game;
    const chained = this.chained;
    game.chainedDefeatedThisRun = true;
    const floor = game.activeFloor;
    if (floor) game.dungeonBossSystem._openVaultStairs(floor);

    game.physicsSystem.removeEntity(chained);
    // Off the roster here, before the interior death sweep, so its generic
    // thud and gray debris aren't this boss's death (as the Hoardmaw does).
    this._leaveFloorRoster(chained);
    this.chained = null;

    const origins = [
      { x: chained.position.x, y: chained.position.y },
      ...chained.arms.map(arm => arm.fist),
    ];
    for (const o of origins) {
      for (const piece of createDebris(o.x, o.y, 8, DEBRIS_COLOR)) {
        piece.hutPlane = true;
        piece.setCollisionMap(chained.collisionMap);
        game.debris.push(piece);
        game.physicsSystem.addEntity(piece);
      }
    }
    game.audioSystem?.playSFX?.('boss_defeat');
    game.dungeonSystem?.syncDungeonMusic?.();
  }

  /** Remove the live Chained from everything that drives it, without an ending. */
  teardown() {
    this._pullStaples();
    const chained = this.chained;
    if (!chained) { this.vaultFloor = null; return; }
    this.game.physicsSystem?.removeEntity?.(chained);
    this._leaveFloorRoster(chained);
    this.chained = null;
    this.game.dungeonSystem?.syncDungeonMusic?.();
  }

  /**
   * Take the staples out of the Vault's floor. Floors persist across leaving
   * and coming back within one D-room visit, and a Chained met again is put
   * up fresh, staples and all; without this each meeting would add two more.
   */
  _pullStaples() {
    const objects = this.vaultFloor?.backgroundObjects;
    for (const { obj } of this.staples) {
      const i = objects ? objects.indexOf(obj) : -1;
      if (i !== -1) objects.splice(i, 1);
    }
    this.staples = [];
  }

  _leaveFloorRoster(chained) {
    const roster = this.vaultFloor?.enemies;
    const i = roster ? roster.indexOf(chained) : -1;
    if (i !== -1) roster.splice(i, 1);
    this.vaultFloor = null;
  }
}
