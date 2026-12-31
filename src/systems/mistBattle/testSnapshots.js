// Test snapshots for the Mist Battle's CheatMenu entries: three lost
// characters built from the CheatMenu TRINE picks, any part not picked rolled
// at random (MistBattleSystem.rollTestSnapshots).
//
// A Test Pick is a partial `game.graySnapshots` entry, one per Trine body
// (MistBattleSystem.testPicks). Each field reads the same way:
//   undefined → rolled at random from the loadout pools
//   null      → empty (no weapon in that slot, no armor, no consumable)
//   { char }  → that item
// so a real mist-out snapshot copied in whole (pinSnapshots) plays back
// exactly, empty slots included, and a pick the tester never touched stays
// random.

export const TEST_PICK_SLOTS = ['melee', 'ranged', 'utility'];

/** A pick with nothing chosen: every part random. */
export function emptyPick() {
  return { characterType: undefined, quickSlots: [undefined, undefined, undefined], armor: undefined, consumables: [undefined] };
}

/** Whether a pick has any part chosen. */
export function isPinned(pick) {
  return pick.characterType !== undefined
    || pick.armor !== undefined
    || pick.quickSlots.some(s => s !== undefined)
    || pick.consumables.some(c => c !== undefined);
}

// A real snapshot as a pick: every field chosen, nulls kept as empty.
function pickFromSnapshot(snap) {
  const slot = (s) => (s ? { char: s.char } : null);
  return {
    characterType: snap.characterType,
    quickSlots: [0, 1, 2].map(i => slot(snap.quickSlots?.[i])),
    armor: slot(snap.armor),
    consumables: (snap.consumables?.length ? snap.consumables : [null]).map(slot),
  };
}

/** Pin three snapshots (the last mist-out's, or a battle already fought) as the picks. */
export function picksFromSnapshots(snapshots) {
  return snapshots.slice(0, 3).map(pickFromSnapshot);
}

/**
 * Three snapshots from `picks`, rolling every part left undefined. Characters
 * stay distinct: a random one is drawn from the types no pick holds.
 * `random` is the generator (Math.random in play, seeded in tools).
 */
export function fillSnapshots(picks, pools, characterTypes, random = Math.random) {
  const draw = (list) => list[Math.floor(random() * list.length)];
  const held = new Set(picks.map(p => p.characterType).filter(Boolean));
  const free = characterTypes.filter(t => !held.has(t));
  for (let i = free.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [free[i], free[j]] = [free[j], free[i]];
  }
  const part = (chosen, pool) => (chosen === undefined ? { char: draw(pool) } : chosen);
  return picks.map(pick => ({
    characterType: pick.characterType ?? free.shift(),
    quickSlots: TEST_PICK_SLOTS.map((kind, i) => part(pick.quickSlots[i], pools[kind])),
    armor: part(pick.armor, pools.armor),
    consumables: pick.consumables.map(c => part(c, pools.consumables)),
  }));
}
