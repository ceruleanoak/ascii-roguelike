// Legend of Three — per-zone pyramid content for the Dungeon's Floor 4.
//
// Source of truth for *what* goes in each zone's pyramid is
// claudedocs/legend-of-three.md — this file is the code-facing lookup, keyed
// by zone, of exactly one item char per register (Justice/Truth/Help). Not a
// pool: DungeonFloorGenerator deposits exactly these three chars into the
// pyramid's three slots for a given zone.
//
// A register left null is not authored yet: its Slot stays empty and never
// counts as named, so the Vault stays shut until it is (Red's
// armor and consumable — claudedocs/dungeon-boss-red.md).
//
// Zones with no entry get DungeonFloorGenerator's dormant/inert pyramid
// fallback (no crash, no content) — same shape as puzzles.js's
// DORMANT_PUZZLE for zones without an authored puzzle yet.

export const LEGEND_OF_THREE = {
  green: {
    justice: '↥', // Fortune Dagger — a weapon (Justice always is)
    truth:   '⌖', // Compass — armor
    help:    '⌬', // Bread — a consumable
  },
  red: {
    justice: '⊥', // Hammer — a weapon
    truth:   null, // armor: the Ember Cloak is only a placeholder (dungeon-boss-red.md, Open 1)
    help:    null, // Fire Berry ❋, not authored yet
  },
};

// The Engraved Stone beside the Pyramid's up-stairs (DungeonFloorGenerator.
// _generatePyramid). RETURN and ENTER are the keyboard's own names for the
// key that names a Slot (DungeonPuzzleSystem.onKeyDown).
export const ENGRAVED_STONE = {
  char: '⎍',
  color: '#8a8070',
  text: 'Those who seek a RETURN to the true path need only speak three truths with their hands, then they will ENTER.',
};

// The Engraved Stone in the Gray Dungeon's broken Pyramid (labyrinthFloors.js).
// Each line is one SPACE. The asterisks are the damage, and are meant to be
// read as they stand.
export const BROKEN_INSCRIPTION = [
  'Inside this **ly te****, the way to ****** is made clear.',
  'This inscription has been damaged.',
];

// Written on the Pyramid's floor in the Spectacles cipher once all three
// Slots are named: the zone's secret word, which points towards the pure
// ending (claudedocs/zone-cosmology.md, "The pure three").
// A zone with no entry writes nothing.
export const PYRAMID_FLOOR_WORDS = {
  green: 'CHARITY',
  red: 'JUDGMENT',
};

/** Returns { justice, truth, help } for a zone, or null if unauthored. */
export function getLegendOfThree(zone) {
  return LEGEND_OF_THREE[zone] || null;
}

/** Whether all three of a zone's registers are authored, so its Pyramid can be solved. */
export function isLegendFinished(zone) {
  const legend = getLegendOfThree(zone);
  return !!legend && [legend.justice, legend.truth, legend.help].every(Boolean);
}
