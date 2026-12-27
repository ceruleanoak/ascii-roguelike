// Who the player's companions may fight. One rule, read by every companion
// that picks an enemy to attack (crows, tamed rats, golems and their fire
// bolts, the camp companion) and by the Attuned:
//
// - a tamed enemy is on the player's side;
// - a chained creature in Red's Pyramid (ChainedPairSystem) is the player's
//   own choice to make, so no companion touches either one, chained or freed.
//   The Attuned has its own exception: it plays to the raging one while it is
//   chained (ChainedPairSystem.isHarpAudience), and that is the tell.
//
// Alive/dying and plane checks stay with each caller, which each word them
// for their own kind of body.

/** True when companions may target `enemy`. */
export function isCompanionTarget(enemy) {
  return !!enemy && !enemy.tamed && !enemy.chainedCreature;
}
