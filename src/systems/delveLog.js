// Delve Log — how far each Delve (one trip into a Dungeon, entry to climbing
// out or dying) reached, for the death ledger. The ledger's question is the
// mortality threshold: at what basement a player chose to go deeper or turn
// back. So every Delve of the run is kept, the ones the player climbed out of
// as much as the one that killed them.
//
// State lives on `game` (both registered in RESET_REGISTRY, run scope):
//   game.delve   — the Delve in progress, or null outside a Dungeon
//   game.delves  — finished Delves this run, oldest first
// Written by DungeonSystem (enter / floor activation / exit) and closed on a
// true death by DeathLedgerSystem.captureDeath.

function basementOf(game, floor) {
  const node = game.currentRoom?.dungeon?.interiorState?.graph?.nodes?.[floor?.nodeId];
  return node?.basement ?? 1;
}

export function beginDelve(game) {
  game.delve = {
    zone: game.zoneSystem?.currentZone ?? null,
    zoneDepth: game.getCurrentZoneDepth?.() ?? 0,
    basement: 1,
    deepestBasement: 1,
  };
}

// Called on every floor activation, down or up, so `basement` is where the
// player stands and `deepestBasement` the furthest they got.
export function noteDelveFloor(game, floor) {
  if (!game.delve) beginDelve(game);
  const basement = basementOf(game, floor);
  game.delve.basement = basement;
  game.delve.deepestBasement = Math.max(game.delve.deepestBasement, basement);
}

// outcome: 'climbedOut' (left by the Entrance stairs) | 'died'.
export function endDelve(game, outcome) {
  if (!game.delve) return null;
  const finished = { ...game.delve, outcome };
  game.delves.push(finished);
  game.delve = null;
  return finished;
}
