// What the review page says about each enemy whose death sound is still being worked on, and
// why each candidate sounds the way it does. Read by make-review.mjs.
//
//   key     the enemy's ENEMIES key
//   does    how it behaves, read from its data and mechanics
//   doubt   what is uncertain about who it is
//   takes   candidate -> why this waveform. `<slug>-<letter>` is a template in
//           templates/candidates/enemies/. One with `from` is an approved death
//           played at `rate`: below 1 it is lower and longer, 1 is the same sound.
//
// Delete an enemy's entry (and its templates) once its sound is in the game.

export const ENEMY_DEATHS = [
  { family: 'Remade from your notes. These play in the game now, both takes in turn', enemies: [
    { key: 'W', slug: 'wizard', does: 'Keeps far back, waits, backs away while casting, then fires three missiles.',
      doubt: 'None left: you asked for a rattle, then a burst.',
      takes: {
        c: { why: 'Six uneven ticks closing up, then a burst of noise with weight under it.' },
        d: { why: 'A held tone shaking between two notes, then three bright notes falling out of the burst, one for each missile.' } } },
    { key: 'D', slug: 'frozen_duelist', does: 'Fences at mid range with a parry raised on all sides, and counters.',
      doubt: 'None left: its parry is the clash you approved, and it dies as a person.',
      takes: {
        c: { why: 'A wail: two voices a half step apart rise, then sink together.' },
        d: { why: 'A caught breath, then one voice falling a long way.' } } },
    { key: 's', slug: 'sea_snake', does: 'Only in the Ocean, and never out of the water. Spits fire from it.',
      doubt: 'The noise pops were the footsteps. A bubble is a quick rising chirp, so these have no noise at all.',
      takes: {
        c: { why: 'Five bubbles, uneven, getting smaller and higher.' },
        d: { why: 'Five bubbles, slow to fast, starting deeper.' } } },
    { key: 'X', slug: 'ice_wraith', does: 'Invisible until it is close. Lunges in a line of frost, then clings to you and drains HP.',
      doubt: 'You asked for more chilling and grave.',
      takes: {
        c: { why: 'Two voices a half step apart that drift further apart as they sink, under a thin wind.' },
        d: { why: 'The lowest note the palette has, with the interval that never sits right over it, and one faint high voice.' } } },
    { key: 'x', slug: 'steam_specter', does: 'Dives in, bursts into steam that scalds and slows, and hides in its own cloud.',
      doubt: 'Its death makes no steam burst, so the release is longer.',
      takes: {
        c: { why: 'Full pressure at once, running out over 1.3 s.' },
        d: { why: 'Opens over a tenth of a second, then 1.4 s of softer steam.' } } },
  ] },
];
