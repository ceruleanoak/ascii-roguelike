// The sounds of blows landing: on an enemy, a guard, a wall, a tree, a rock.
//
// One moment can land many times over: a sweep strikes three trees, a shotgun's
// pellets reach the wall together, a blade cuts eight cells of grass. Each of
// these is one sound, so every name here waits out a short gap before it plays
// again. A weapon's own swing is weaponSounds.js.

const VOLUME = {
  punch_swing: 0.35,
  punch_hit: 0.6,
  hit_blocked: 0.6,
  shot_wall: 0.3,
  tree_chop: 0.55,
  rock_mine: 0.55,
  grass_cut: 0.25,
  crystal_break: 0.5,
  wood_break: 0.6,
  heal: 0.5,
  heal_tick: 0.25,
};

// Crate and Barrel. Read from originalChar: a cracked one shows another glyph.
const WOODEN_CHARS = new Set(['#', 'p']);

const GAP_MS = 100;
// A heal that comes with every blow must not become a ticking.
const HEAL_GAP_MS = 1000;

// Per AudioSystem: when each name last played. Wall-clock, never game state:
// nothing in a run reads it, so it needs no reset.
const lastPlayed = new WeakMap();

function playSpaced(audio, name, gap = GAP_MS) {
  if (!audio?.playSFX) return;
  let times = lastPlayed.get(audio);
  if (!times) lastPlayed.set(audio, times = {});
  const now = performance.now();
  if (now - (times[name] ?? -Infinity) < gap) return;
  times[name] = now;
  audio.playSFX(name, VOLUME[name]);
}

export const playPunchSwing = audio => playSpaced(audio, 'punch_swing');
export const playPunchHit = audio => playSpaced(audio, 'punch_hit');

/** Every hit the player's guard stops floats BLOCK, whichever path it came by.
 *  A PARRY has its own sound, and a DEFLECTed charge ends in charge_wall. */
export function playGuardSound(audio, floatingText) {
  if (floatingText === 'BLOCK') playSpaced(audio, 'hit_blocked');
}

/** An arrow or bullet stopped by a wall. Magic bursts or fades its own way. */
export function playShotWallSound(audio, proj) {
  if (!proj.magic && (proj.type === 'arrow' || proj.type === 'bullet')) playSpaced(audio, 'shot_wall');
}

/** A melee blow a tree or a stone accepted (a refused one only floats its !). */
export function playHarvestBlow(audio, obj) {
  if (obj.char === 'Y') playSpaced(audio, 'tree_chop');
  else if (obj.char === '0' || obj.char === 'Q' || obj.data?.glitteringRock) playSpaced(audio, 'rock_mine');
}

/** What the frame's struck objects came to (CombatSystem's destroy queue). */
export function playObjectEffectSounds(audio, objectEffects) {
  for (const { obj, effect } of objectEffects) {
    if (effect === 'cutGrass') playSpaced(audio, 'grass_cut');
    else if (obj.char === '*') playSpaced(audio, 'crystal_break');
    else playWoodBreak(audio, obj);
  }
}

/** A Crate or Barrel comes apart, struck or opened by hand. */
export function playWoodBreak(audio, obj) {
  if (WOODEN_CHARS.has(obj.originalChar)) playSpaced(audio, 'wood_break');
}

/** HP won back by a passive (lifesteal, the Blood Robe). Call before the heal:
 *  at full health there is nothing to hear. */
export function playPassiveHeal(audio, body) {
  if (body.hp < body.maxHp) playSpaced(audio, 'heal', HEAL_GAP_MS);
}

/** HP coming back bit by bit: regen, a hot spring, healing grass. */
export const playHealTick = audio => playSpaced(audio, 'heal_tick');

/** Lifesteal: the blow's share of `damage` comes back as HP, never below
 *  standing Overheal. */
export function drinkLife(audio, body, damage, share) {
  const drunk = Math.round(damage * share);
  if (drunk > 0) playPassiveHeal(audio, body);
  body.hp = Math.min(body.hp + drunk, Math.max(body.hp, body.maxHp));
}
