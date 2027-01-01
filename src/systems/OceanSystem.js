/**
 * OceanSystem — the O room's live coast: what the sea does while the player
 * is in it. The coast's layout is oceanShape.js; this is its weather.
 *
 *   - Waves: the ambient wave sound, a random variant every 3-5s (every zone).
 *   - Yellow (Channel) — the storm: lightning comes faster the longer the
 *     player stays (SandstormSystem `lightningRamp`), and Sea Urchins (✳) lie
 *     along the wet beach. Their spines hurt whatever brushes them. A bolt
 *     near one, or charged sea beside it, charges it (StormAscentSystem's
 *     charged objects: damage + stun on contact), and only a charged urchin
 *     breaks off when hit, dropping a loose one (V) that keeps the charge.
 *   - Red — the Tidal Wave: the sea pulls back, then a wave runs the width of
 *     the room, throws whatever it carries against the west wall and leaves
 *     the land under deep water (oceanTide.js).
 *   - Cyan — the Low Tide: a player who stands still long enough watches the
 *     sea go out, and a sandbar runs along the reef to the Chest beyond the
 *     last sea stack, until the tide comes back in (oceanLowTide.js).
 *   - Green — the Wreckage on the wrack line, and sometimes a Message in a
 *     Bottle beside it: SPACE unrolls a map to the Sunken Ship (oceanBottle.js).
 *
 * State lives on the room (`room.oceanStorm`, `room.oceanTide`,
 * `room.oceanLowTide`), so it dies with the room.
 */

import { floatHpLost } from './DamageNumberQueue.js';
import { GRID } from '../game/GameConfig.js';
import { DEATH_CAUSES } from '../data/deathCauses.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import { isInteriorActive } from './PlaneSystem.js';
import { updateOceanTide, tideHushed } from './oceanTide.js';
import { updateOceanLowTide, lowTideHushed } from './oceanLowTide.js';
import { MessageBottle } from './oceanBottle.js';

const C = GRID.CELL_SIZE;
const SHORE_WAVE_VOLUME = 0.3;
const URCHIN = '✳';
const URCHIN_CHANCE = 0.35;           // per beach row, at the waterline
const SPINE_REACH = C * 0.7;          // contact distance, player/enemy to urchin
const STRIKE_CHARGE_RADIUS = C * 2.5; // a bolt this close charges an urchin

// Lay the yellow Ocean's urchins on the wet sand at the waterline and turn
// the storm on. Called once at generation (roomFeatures.generateOceanTerrain).
export function seedOceanStorm(room) {
  const shape = room.oceanShape;
  if (!shape || room.zone !== 'yellow') return;
  room.oceanStorm = { urchins: [] };
  room.forceLightning = true;
  room.lightningRamp = true;
  for (let row = 1; row < GRID.ROWS - 1; row++) {
    const col = shape.shore[row] - 1;
    if (col < shape.beachTo[row] || Math.random() >= URCHIN_CHANCE) continue;
    const sand = room.backgroundObjects.find(o => !o.destroyed && o.char === '.'
      && Math.round(o.position.x / C) === col && Math.round(o.position.y / C) === row);
    if (!sand) continue;
    room.backgroundObjects.splice(room.backgroundObjects.indexOf(sand), 1);
    const urchin = new BackgroundObject(URCHIN, col * C, row * C);
    urchin.conductive = true;
    room.backgroundObjects.push(urchin);
    room.oceanStorm.urchins.push(urchin);
  }
}

export class OceanSystem {
  constructor(game) {
    this.game = game;
    this.waveSfxTimer = 0;
    this.messageBottle = new MessageBottle(game);
  }

  /** SPACE dispatch: beside a Message in a Bottle, its map opens. */
  handleSpacePress() {
    return this.messageBottle.handleSpacePress();
  }

  update(dt) {
    const game = this.game;
    const room = game.currentRoom;
    if (!room?.letterTemplate?.oceanZone?.enabled) {
      this.waveSfxTimer = 0;
      return;
    }
    // The wave sound stops while the sea is bared: the Tidal Wave's warning,
    // and the Low Tide's quiet, whose end is the waves coming back.
    const hushed = (room.oceanTide && tideHushed(room.oceanTide))
      || (room.oceanLowTide && lowTideHushed(room.oceanLowTide));
    if (!hushed) this._tickWaves(dt);
    if (room.oceanStorm) this._updateStorm(room.oceanStorm);
    if (room.oceanTide && !isInteriorActive(game)) updateOceanTide(game, room, room.oceanTide, dt);
    if (room.oceanLowTide && !isInteriorActive(game)) updateOceanLowTide(game, room, room.oceanLowTide, dt);
  }

  // A storm bolt landed (SandstormSystem's onResolve, in a room with
  // oceanStorm): urchins near it take the charge.
  strikeLanded(strike) {
    if (!this.game.currentRoom?.oceanStorm) return;
    this.game.stormAscentSystem.chargeAround(strike.x - C / 2, strike.y - C / 2, STRIKE_CHARGE_RADIUS);
  }

  _tickWaves(dt) {
    this.waveSfxTimer -= dt;
    if (this.waveSfxTimer <= 0) {
      // One roll over six waves; the last three are shore_wave's takes, which
      // are denser noise and need turning down to sit level with the others.
      const variant = 1 + Math.floor(Math.random() * 6);
      if (variant <= 3) this.game.audioSystem.playSFX(`wave_${variant}`);
      else this.game.audioSystem.playSFX('shore_wave', SHORE_WAVE_VOLUME);
      this.waveSfxTimer = 3 + Math.random() * 2;
    }
  }

  _updateStorm(storm) {
    const game = this.game;
    storm.urchins = storm.urchins.filter(u => !u.destroyed && !u.destroyAfterAnimation);
    if (storm.urchins.length === 0) return;
    // Charged sea charges the urchin lying in it.
    const water = game._activeBackgroundObjects().filter(o => !o.destroyed
      && o.waterState === 'electrified' && o.isWater?.());
    for (const urchin of storm.urchins) {
      if (urchin.charged) continue;
      if (water.some(w => Math.abs(w.position.x - urchin.position.x) <= C
        && Math.abs(w.position.y - urchin.position.y) <= C)) {
        game.stormAscentSystem.charge(urchin);
      }
    }
    this._spines(storm.urchins);
  }

  // Spines: an uncharged urchin pricks whoever touches it. A charged one is
  // StormAscentSystem's charged-object contact (damage + zap) instead.
  _spines(urchins) {
    const game = this.game;
    const near = (e, u) => Math.hypot(e.position.x - u.position.x, e.position.y - u.position.y) <= SPINE_REACH;
    const player = game.player;
    for (const urchin of urchins) {
      if (urchin.charged) continue;
      const spines = urchin.data.spines;
      if (player && player.invulnerabilityTimer <= 0 && near(player, urchin)) {
        const result = player.takeDamage(spines, { cause: DEATH_CAUSES.urchin });
        if (result !== false) {
          game.physicsSystem.applyDamageKnockback(player, result, urchin.position.x, urchin.position.y);
          floatHpLost(game.combatSystem, player, '#ff4444');
        }
      }
      for (const enemy of game._activeEnemies()) {
        if (enemy.hp <= 0 || enemy.collapsed || !near(enemy, urchin)) continue;
        // Enemy.takeDamage's own iframes pace a standing enemy.
        if (enemy.takeDamage(spines) !== false) {
          game.combatSystem.createDamageNumber(spines, enemy.position.x, enemy.position.y, '#ff4444');
        }
      }
    }
  }
}
