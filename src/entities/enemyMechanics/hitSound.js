import { MAGIC_SFX_NAMES } from '../../data/enemies.js';

// The sound of an enemy taking damage and living. It pairs with the enemy's
// death: `death_10` is announced by `hit_10`, which is a short cut of the same
// sound (tools/sfx-editor/pair-hits.mjs) or was made to go with it. An enemy
// given a `death_…` sound in enemies.js needs a registered `hit_…` too.
//
// `sfx.hit` overrides the pair: most people share one grunt (`hit_humanoid`)
// and the casters another (`hit_17`), as animals share `beast_hit`. An enemy
// with neither falls back on its kind.
const PAIRED_DEATH = /^death_/;

// Under the death it announces, which plays at full volume.
const PAIRED_HIT_VOLUME = 0.6;
// Hits outside the pairs that sit at the same level.
const QUIET_HITS = new Set(['enemy_hit', 'boss_hit']);

export function resolveHitSfx(data) {
  if (data?.sfx?.hit) return data.sfx.hit;
  const death = data?.sfx?.death;
  if (typeof death === 'string' && PAIRED_DEATH.test(death)) return death.replace(PAIRED_DEATH, 'hit_');
  if (MAGIC_SFX_NAMES.has(data?.name)) return 'magic_hit';
  if (data?.affinities?.includes('beast')) return 'beast_hit';
  return 'enemy_hit';
}

export function playHitSound(enemy) {
  const name = resolveHitSfx(enemy.data);
  enemy.game?.audioSystem?.playSFX(name, name.startsWith('hit_') || QUIET_HITS.has(name) ? PAIRED_HIT_VOLUME : 1);
}
