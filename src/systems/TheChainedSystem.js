import { GRID } from '../game/GameConfig.js';
import { TheChained, FIST_HIT_RADIUS, SWING_DAMAGE } from '../entities/TheChained.js';
import { RED_CHAINED_SPEC } from '../data/dungeonBosses/red.js';
import { createDebris } from '../entities/Debris.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';

const C = GRID.CELL_SIZE;

// Where it is bound in the Vault (24 × 24 cells): the face's middle, low in
// the south half, so the player arrives with room to move out of its reach
// (the user, 2026-12-27: more space) and walks to it. The sealed inner door
// is behind it, in the south wall.
const BOUND_COL = 12;
const BOUND_ROW = 17;
// The staples its chains are driven into, one in each side wall, a row above
// the face's middle (cells; the wall itself is column 0 and the last column).
const STAPLE_ROW = 16;

const SWING_KNOCKBACK = 300;
const DEBRIS_COLOR = '#7a3a2a';

// The staple each chain is driven into: a fixture in the wall, struck like
// any object. Its glyph and color are RED_CHAINED_SPEC's.
const STAPLE_CHAR = RED_CHAINED_SPEC.staple;
const STAPLE_COLOR = RED_CHAINED_SPEC.colors.staple;
const GLANCE_COLOR = '#aaaaaa';
const LINK_DEBRIS = 5;

// The pure ending's reward, an ingredient (src/data/ingredients.js), and how
// the harp comes apart when it breaks.
const SACRED_ALLOY = 'A';
const HARP_DEBRIS = 10;
const ALLOY_DROP_BELOW = 3; // cells below the face's middle it drops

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
 * Its chains break only to the Cinder Hammer, struck at the staple in the
 * wall. The fight ends one of two ways, once per run
 * (`game.chainedEndingThisRun`):
 *   'killed'  it died to the harp, the player or both. The Attuned
 *             disappears, and the Vault holds nothing.
 *   'pure'    every chain broken. It sinks and waits while the Attuned plays
 *             at the player, then rises, holds the harp overhead in both arms
 *             until it breaks apart, and drops Sacred Alloy.
 * Either way the way up opens. Leaving before the end puts it back, chained.
 */
export class TheChainedSystem {
  constructor(game) {
    this.game = game;
    this.chained = null;    // the encounter entity, or null
    this.vaultFloor = null; // the floor whose roster holds it
    this.staples = [];      // { obj, arm }: the wall fixtures its chains are driven into
  }

  /** True while the fight is unresolved: bound, or unchained and not yet done. */
  isLive() {
    return !!this.chained && !this.chained.defeated && this.chained.ending !== 'done';
  }

  /** A Red Vault went live. Returns false when there is nothing to fight. */
  spawn(floor) {
    if (this.game.chainedEndingThisRun) return false; // once per run, either ending
    if (this.isLive()) return true; // already live (cached floor)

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
    if (chained.defeated) { this._defeat(); return; }
    // The harp breaks on the tick the fight stops being live: read it first.
    if (chained.endingBeat === 'broke') { this._harpBroken(chained); return; }
    if (!this.isLive()) return;

    chained.target = game.player;
    chained.quarry = this.quarry();

    if (chained.stepLanded) game.audioSystem?.playSFX?.('chained_step');
    if (chained.swungAt) game.audioSystem?.playSFX?.('chained_swing');
    this._resolveSwings(chained);
    this._tickEnding(chained);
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
    this._scatter({ x: obj.position.x + C / 2, y: obj.position.y + C / 2 }, LINK_DEBRIS,
      RED_CHAINED_SPEC.colors.chain);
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
   * The pure ending's beats, as the Chained raises them. Turned, the harp
   * plays at the player; seized, it goes where the Chained holds it. Its
   * breaking apart is read in update(), ahead of the live check.
   */
  _tickEnding(chained) {
    const attuned = this.game.attunedSystem;
    if (chained.endingBeat === 'turned') attuned.turnOnPlayer();
    if (chained.ending === 'seizing' || chained.ending === 'holding') attuned.holdAt(chained.holdPoint());
  }

  /**
   * It held the harp overhead until it broke apart. The Attuned is gone for
   * the run, Sacred Alloy drops before the Chained, and the way up opens. The
   * Chained stays, still: no longer an enemy, so off the roster and out of
   * physics, but drawn where it stands until the Vault is left.
   */
  _harpBroken(chained) {
    const game = this.game;
    game.chainedEndingThisRun = 'pure';
    game.attunedSystem.release();
    this._scatter(chained.holdPoint(), HARP_DEBRIS, game.attunedSystem.harp.color);
    game.audioSystem?.playSFX?.('attuned_break');
    game.lootSystem.spawnIngredientDrop(SACRED_ALLOY, chained.position.x,
      chained.position.y + ALLOY_DROP_BELOW * C, null, chained);

    const floor = game.activeFloor;
    if (floor) game.dungeonBossSystem._openVaultStairs(floor);
    game.physicsSystem.removeEntity(chained);
    const roster = this.vaultFloor?.enemies;
    const i = roster ? roster.indexOf(chained) : -1;
    if (i !== -1) roster.splice(i, 1);
    game.dungeonSystem?.syncDungeonMusic?.();
  }

  /**
   * It died to the harp, the player or both. The body comes apart, the way up
   * opens, and the Attuned disappears with no word and no trace: nothing is
   * left behind (ratified).
   */
  _defeat() {
    const game = this.game;
    const chained = this.chained;
    game.chainedEndingThisRun = 'killed';
    game.attunedSystem.release();
    const floor = game.activeFloor;
    if (floor) game.dungeonBossSystem._openVaultStairs(floor);

    game.physicsSystem.removeEntity(chained);
    // Off the roster here, before the interior death sweep, so its generic
    // thud and gray debris aren't this boss's death (as the Hoardmaw does).
    this._leaveFloorRoster(chained);
    this.chained = null;

    for (const o of [chained.position, ...chained.arms.map(arm => arm.fist)]) {
      this._scatter(o, 8, DEBRIS_COLOR);
    }
    game.audioSystem?.playSFX?.('boss_defeat');
    game.dungeonSystem?.syncDungeonMusic?.();
  }

  /** Debris thrown from `at` across the Vault floor. */
  _scatter(at, count, color) {
    const game = this.game;
    const collisionMap = this.vaultFloor?.collisionMap ?? game.activeFloor?.collisionMap;
    for (const piece of createDebris(at.x, at.y, count, color)) {
      piece.hutPlane = true;
      piece.setCollisionMap(collisionMap);
      game.debris.push(piece);
      game.physicsSystem.addEntity(piece);
    }
  }

  /** Remove the Chained from everything that drives or draws it, without an ending. */
  teardown() {
    this.game.attunedSystem?.release();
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
