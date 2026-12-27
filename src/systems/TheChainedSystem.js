import { GRID } from '../game/GameConfig.js';
import { TheChained, FIST_HIT_RADIUS, SWING_DAMAGE } from '../entities/TheChained.js';
import { createDebris } from '../entities/Debris.js';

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
 * Built so far (slice 2): bound, swinging at the harp, hurt by the harp and
 * the player, and dying. The chains (slice 3) and both endings (slice 4) are
 * still to come: dying today only opens the way up.
 */
export class TheChainedSystem {
  constructor(game) {
    this.game = game;
    this.chained = null;    // the live encounter entity, or null
    this.vaultFloor = null; // the floor whose roster holds it
  }

  /** True while the Chained is bound and alive. */
  isLive() {
    return !!this.chained && !this.chained.defeated;
  }

  /** A Red Vault went live. Returns false when there is nothing to fight. */
  spawn(floor) {
    if (this.game.chainedDefeatedThisRun) return false;
    if (this.chained && !this.chained.defeated) return true; // already live (cached floor)

    const staples = {
      left:  { x: 1 * C + C / 2, y: STAPLE_ROW * C + C / 2 },
      right: { x: (floor.gridCols - 2) * C + C / 2, y: STAPLE_ROW * C + C / 2 },
    };
    const chained = new TheChained(BOUND_COL * C + C / 2, BOUND_ROW * C + C / 2, staples);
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
    const chained = this.chained;
    if (!chained) { this.vaultFloor = null; return; }
    this.game.physicsSystem?.removeEntity?.(chained);
    this._leaveFloorRoster(chained);
    this.chained = null;
    this.game.dungeonSystem?.syncDungeonMusic?.();
  }

  _leaveFloorRoster(chained) {
    const roster = this.vaultFloor?.enemies;
    const i = roster ? roster.indexOf(chained) : -1;
    if (i !== -1) roster.splice(i, 1);
    this.vaultFloor = null;
  }
}
