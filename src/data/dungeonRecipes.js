// Dungeon Recipes (GLOSSARY.md) — each zone's rules for rolling a Dungeon
// Graph at the start of a visit. One JSON file per zone under
// src/data/dungeon/recipes/, registered automatically by file name (the same
// import.meta.glob convention as the floor and puzzle templates). A zone with
// no recipe of its own uses Green's.
//
// Recipe fields (all read by src/systems/dungeonGraphBuilder.js):
//   boss          which dungeonBosses/<zone>.js spec guards the Vault
//   corridors     [min, max] corridors between the Entrance and the Branch
//   shapes        { chain: weight } — how the corridor layer connects
//   branchPuzzle  the Reveal on the Branch → Pyramid edge (the zone's
//                 sub-solve): 'panels' (Green's floor-panel NPC puzzle),
//                 'triggers' (every trigger on a Branch template made
//                 active) or 'clear' (a Branch template's Spawn Vents
//                 broken and its enemies beaten)
//   sideRooms     { trial: host kind, trapRoom: [host kinds] } — which floor
//                 kind each side room hangs off, rolled per visit
//   diagonals     { chance, reveals } — the per-visit chance of one Hidden
//                 Descent, and the Reveals that may open it
//   keyGate       { pushChance } — the per-visit chance of a gate rock
//                 beside the Skull Key's door (a hidden 'push' edge)
//   trapRoomRewards  the weapons a Trap Room may leave for clearing it
//                 (item chars; npm run check:data checks each is a weapon)
//   pressure      { enemiesPerBasement, depthPerBasement } — how much
//                 harder each Basement below B-1 gets: extra enemies per
//                 Basement (fractions accumulate) and zone depths added to
//                 the enemy pick (DungeonFloorGenerator._enemyCount/_enemyDepth)
//   spurs         { count, depth, keyBias } — how many Spurs (0-2) a visit
//                 hangs off the Entrance or a corridor, how many floors
//                 each runs (1-2), and the chance the Skull Key lies at a
//                 Spur's end (dungeonGraphBuilder, DungeonSystem.rollVisit)
//   hidingPlace   the zone's Hiding Place: how its floors hide the Skull
//                 Key and a Spur's Simple Key — bones | crystal | pushRock |
//                 stillness | tomb (dungeonHidingPlaces.js)
//
// Yellow, Red, Cyan and Gray are drafts awaiting the user's revision
// (claudedocs/dungeon-recipes.md). Their `boss` ('green') is a placeholder
// until each zone's own boss is designed.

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
