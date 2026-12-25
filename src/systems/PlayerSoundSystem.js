// PlayerSoundSystem — the sounds of what happens to the player: hurt, and a
// harmful status effect landing.
//
// Damage and statuses reach the player from dozens of places, through modules
// with no game or audio access (PlayerDamageSystem, StatusEffects). So this
// system watches the player instead: once a frame it compares HP and status
// pips with the frame before. A different player (character swap, a Mist
// Battle body) or a changed max HP only sets the new baseline, since HP that
// moved with either wasn't lost to a hit.

// Wet and slimeBoost are left out: neither harms.
const HARMFUL_STATUSES = ['burn', 'poison', 'freeze', 'zap', 'stun', 'sleep', 'charm', 'blind', 'dizzy', 'goo'];

const HURT_VOLUME = 0.8;
const STATUS_VOLUME = 0.6;

function pipsOf(player, status) {
  const slot = player.statusEffects?.[status];
  return slot?.active ? Math.max(1, slot.stacks ?? 1) : 0;
}

export class PlayerSoundSystem {
  constructor(game) {
    this.game = game;
    this.player = null; // whose baseline is held below
    this.hp = 0;
    this.maxHp = 0;
    this.pips = {};
  }

  /** Called from the state-shared updatePlayerMechanics, so REST hears it too. */
  update() {
    const { player, audioSystem } = this.game;
    const samePlayer = player === this.player && player.maxHp === this.maxHp;
    // Death has a sound of its own (player_death).
    if (samePlayer && player.hp > 0) {
      if (player.hp < this.hp) audioSystem?.playSFX?.('player_hurt', HURT_VOLUME);
      // A pip gained, not a refresh: standing in fire doesn't retrigger it.
      if (HARMFUL_STATUSES.some(status => pipsOf(player, status) > this.pips[status])) {
        audioSystem?.playSFX?.('status_taken', STATUS_VOLUME);
      }
    }
    this.player = player;
    this.hp = player.hp;
    this.maxHp = player.maxHp;
    for (const status of HARMFUL_STATUSES) this.pips[status] = pipsOf(player, status);
  }
}
