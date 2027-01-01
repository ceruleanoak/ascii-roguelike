// Who the player's companions may fight. One rule, read by every companion
// that picks an enemy to attack (crows, tamed rats, golems and their fire
// bolts, the camp companion, Hex, the commanded warband) and by the Attuned:
//
// - a tamed enemy is on the player's side;
// - the Chained, Red's Dungeon Boss, is left alone by the player's real
//   companions (claudedocs/dungeon-boss-red.md, "The fight");
// - the Ent takes nothing but fire (Ent.js), so a companion would only waste
//   itself on it.
//
// The Attuned plays to the Chained anyway (AttunedSystem._enemies): the trick
// of Red's Vault.
//
// Alive/dying and plane checks stay with each caller, which each word them
// for their own kind of body.

/** True when companions may target `enemy`. */
export function isCompanionTarget(enemy) {
  return !!enemy && !enemy.tamed && !enemy.companionsLeaveAlone;
}
