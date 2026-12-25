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

// Empty while no enemy has a death in question.
export const ENEMY_DEATHS = [];
