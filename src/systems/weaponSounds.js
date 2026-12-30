// Which sound a weapon makes when its attack goes off.
//
// `playWeaponSound` is for an attack that came out of a windup (a blade's
// swing, a whip's lash, a Sling's shot). `playShotSound` is for the attacks
// that go off at once, on the press or on a bow's release: only guns and bows
// sound there.
import { WEAPON_TYPES } from '../data/items.js';

// The element's own sound, played with the magical lash. An Infused Whip
// (dizzy) has no element: it is the lash alone.
const WHIP_ELEMENT_SFX = { burn: 'whip_fire', freeze: 'whip_ice', poison: 'whip_poison', stun: 'whip_lightning' };
const MAGICAL_WHIP_HITS = new Set(['burn', 'freeze', 'poison', 'stun', 'dizzy']);

const SHOT_VOLUME = 0.55;
const THRUST_VOLUME = 0.5;
const AXE_VOLUME = 0.55;
const HAMMER_VOLUME = 0.5;

export function playWeaponSound(audio, weapon) {
  const data = weapon?.data;
  if (!data) return;
  if (data.weaponSubtype === 'spear') {
    audio.playSFX('spear_thrust', THRUST_VOLUME); // a blade in the data, but it is thrust, not swung
  } else if (data.weaponSubtype === 'axe' || data.weaponSubtype === 'pickaxe') {
    audio.playSFX('axe_swing', AXE_VOLUME);
  } else if (data.weaponSubtype === 'hammer') {
    audio.playSFX('hammer_swing', HAMMER_VOLUME); // the Crystal Maul's charged blow is hammer_impact (MagicSystem)
  } else if (data.isBlade) {
    audio.playSFX('attack_blade');
  } else if (data.weaponSubtype === 'whip') {
    playWhipSound(audio, data);
  } else {
    playShotSound(audio, weapon);
  }
}

function playWhipSound(audio, data) {
  if (!MAGICAL_WHIP_HITS.has(data.onHit)) {
    audio.playSFX('attack_whip');
    return;
  }
  audio.playSFX('whip_magic', 0.6);
  const element = WHIP_ELEMENT_SFX[data.onHit];
  if (element) audio.playSFX(element, 0.6);
}

/** A gun's shot or a bow's release. A thrown Boomerang or Chakram is a BOW in
 *  the data, but no string is let go: it stays silent. */
export function playShotSound(audio, weapon, volume = SHOT_VOLUME) {
  const data = weapon?.data;
  if (!data || data.boomerang) return;
  if (data.weaponType === WEAPON_TYPES.GUN) {
    audio.playSFX(data.bulletCount > 1 ? 'gun_spread' : 'gun_single', volume);
  } else if (data.weaponType === WEAPON_TYPES.BOW) {
    audio.playSFX('bow_release', volume);
  }
}

/** An enemy's shot is the same sound as the player's, further off. */
export function playEnemyShotSound(enemy) {
  const audio = enemy.game?.audioSystem;
  if (audio) playShotSound(audio, enemy.equippedWeapon, SHOT_VOLUME * 0.6);
}
