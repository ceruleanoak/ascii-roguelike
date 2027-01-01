// Dungeon Recipes (GLOSSARY.md) — each zone's rules for rolling a Dungeon
// Graph at the start of a visit. One JSON file per zone under
// src/data/dungeon/recipes/, registered automatically by file name (the same
// import.meta.glob convention as the floor and puzzle templates). A zone with
// no recipe of its own uses Green's.
//
// Recipe fields (all read by src/systems/dungeonGraphBuilder.js):
//   shape         'labyrinth' (Gray only): the graph is a Labyrinth
//                 (src/systems/labyrinthGraph.js), which takes the
//                 fields that fill a floor (pressure, hidingPlace, heroCache,
//                 crusherLane, crusherDoorway, spikedWall), and none of the
//                 fields that wire a descent: no corridors, shapes, Branch,
//                 side rooms, keys or boss
//   boss          which Dungeon Boss guards the Vault: 'green' (the
//                 Hoardmaw) or 'red' (the Chained, claudedocs/dungeon-boss-red.md)
//   corridors     [min, max] corridors between the Entrance and the Branch
//   shapes        { chain: weight } — how the corridor layer connects
//   branchPuzzle  the Reveal on the Branch → Pyramid edge (the zone's
//                 sub-solve): 'panels' (Green's floor-panel NPC puzzle),
//                 'triggers' (every trigger on a Branch template made
//                 active), 'clear' (a Branch template's Spawn Vents
//                 broken and its enemies beaten) or 'attuned' (Red: the
//                 harp is with the player; needs an attunedPedestal)
//   sideRooms     { trial: host kind, trapRoom: [host kinds],
//                 forgeRoom: [host kinds] } — which floor kind each side
//                 room hangs off, rolled per visit. forgeRoom is optional
//                 (Red only): the Smith's floor, always behind an open door
//   attunedPedestal  { basement } — optional (Red only): the Basement whose
//                 corridor or Branch holds the Attuned's pedestal
//   dark          { basement } — optional (Red only): every floor on this
//                 Basement or deeper is dark, except the Pyramid and the Vault
//   diagonals     { chance, reveals } — the per-visit chance of one Hidden
//                 Descent, and the Reveals that may open it
//   keyGate       { pushChance } — the per-visit chance of a gate rock
//                 beside the Skull Key's door (a hidden 'push' edge)
//   trapRoomRewards  the weapons a Trap Room may leave for clearing it
//                 (item chars; npm run check:data checks each is a weapon)
//   pressure      { enemiesPerBasement, enemies } — `enemies` ([min, max],
//                 optional) replaces every Floor Kind's own B-1 count: Gray's
//                 rooms are many, so each holds few. enemiesPerBasement: how many extra enemies each
//                 Basement below B-1 adds (fractions accumulate;
//                 DungeonFloorGenerator._enemyCount). A floor's enemy depth
//                 is its Delve Depth, set by the Basement, not by the recipe
//   spurs         { count, depth, keyBias } — how many Spurs (0-2) a visit
//                 hangs off the Entrance or a corridor, how many floors
//                 each runs (1-2), and the chance the Skull Key lies at a
//                 Spur's end (dungeonGraphBuilder, DungeonSystem.rollVisit)
//   spikedWall    { chance, runs, length } — the Spiked Walls of an Entrance
//                 or corridor floor: how many runs [min, max], and how many
//                 cells each is [min, max] (dungeonSpikedWalls.js)
//   hidingPlace   the zone's Hiding Place: how its floors hide the Skull
//                 Key and a Spur's Simple Key — bones | crystal | pushRock |
//                 stillness | tomb (dungeonHidingPlaces.js)
//
// Yellow, Red and Cyan are drafts awaiting the user's revision
// (claudedocs/dungeon-recipes.md). Yellow's and Cyan's `boss` ('green') is a
// placeholder until each zone's own boss is designed. Gray has none: its
// Labyrinth holds the lost heroes instead (claudedocs/gray-dungeon.md).

import { validateRecipe } from '../systems/dungeonGraphBuilder.js';

const RECIPE_FILES = import.meta.glob('./dungeon/recipes/*.json', { eager: true, import: 'default' });
const recipeNameOf = filePath => filePath.split('/').pop().replace(/\.json$/, '');

export const DUNGEON_RECIPES = Object.fromEntries(
  Object.entries(RECIPE_FILES)
    .map(([filePath, data]) => [recipeNameOf(filePath), data])
    .filter(([name, data]) => {
      const errors = validateRecipe(data);
      if (errors.length) console.warn(`[dungeonRecipes] "${name}" left out: ${errors[0]}`);
      return errors.length === 0;
    })
);

/** The Dungeon Recipe a zone's D-rooms roll their graphs from. */
export function getDungeonRecipe(zone) {
  return DUNGEON_RECIPES[zone] ?? DUNGEON_RECIPES.green;
}
