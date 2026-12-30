/**
 * ProjectileSoundSystem — the light sound an elemental projectile makes while
 * it flies.
 *
 * Several shots in the air share one voice instead of each bringing its own: a
 * lone shot has a sound, and more than one has another that stands for them
 * all. A volley would otherwise pile up into noise.
 *
 * Any shot of the element counts, the player's or an enemy's, so nothing that
 * fires one has to say so. Only ice has its sound yet.
 */

// Real seconds. A turn is as long as its file.
const ICE = {
  one:  { name: 'ice_tinkle',      turn: 1.5 },
  many: { name: 'ice_tinkle_many', turn: 1.9 },
};

// Mirrored in VOLUMES in tools/sfx-editor/make-review.mjs.
const ICE_VOLUME = 0.1;

function isIce(shot) {
  // extraOnHit: Frost Oil on a bow with an effect of its own.
  return shot.onHit === 'freeze' || !!shot.extraOnHit?.includes('freeze');
}

export class ProjectileSoundSystem {
  constructor(game) {
    this.game = game;
    this.playing = null;   // the ICE entry whose turn is running
    this.turnLeft = 0;
  }

  /** Called from the state-shared updatePlayerMechanics, so REST hears it too. */
  update(deltaTime) {
    const { combatSystem } = this.game;
    const inFlight = combatSystem.getProjectiles().filter(isIce).length
      + combatSystem.getEnemyProjectiles().filter(isIce).length;
    this.turnLeft -= deltaTime;

    if (inFlight === 0) {
      if (this.playing && this.turnLeft > 0) {
        this.game.audioSystem?.setSFXVolume?.(this.playing.name, 0);
      }
      this.playing = null;
      return;
    }

    // A second shot is heard at once. Back down to one, the turn runs out first.
    const due = inFlight > 1 ? ICE.many : ICE.one;
    const joined = this.playing === ICE.one && due === ICE.many;
    if (this.playing && this.turnLeft > 0 && !joined) return;
    this.playing = due;
    this.turnLeft = due.turn;
    this.game.audioSystem?.playSFX?.(due.name, ICE_VOLUME);
  }
}
