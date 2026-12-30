/**
 * RoomStatePersistence.js
 *
 * Free functions backing InventorySystem's EXPLORE<->REST room/ingredient
 * snapshot persistence (the anti room-cycling-cheat: a saved room is
 * restored verbatim rather than regenerated). They operate directly on an
 * InventorySystem instance's own fields (`inv`) — there is no other owner
 * of this state, so it stays a plain field on InventorySystem rather than
 * moving to `game`. Extracted purely to keep InventorySystem.js under its
 * architecture budget; InventorySystem.js's saveExploreRoom/
 * getSavedExploreRoomData/clearSavedExploreRoom/saveRestIngredients/
 * getSavedRestIngredients/clearSavedRestIngredients methods are thin
 * wrappers around these, so every external call site is unaffected.
 */

import { GAME_STATES } from '../game/GameConfig.js';

export function saveExploreRoomState(inv, currentRoom, items, ingredients, placedTraps, enemies = [], backgroundObjects = [], captives = []) {
  inv.savedExploreRoom = currentRoom;
  // What the player put down here is gone by the time they come back.
  // Anything on an Interior floor (hutPlane loot, interior traps) belongs to
  // that floor, not the surface: a death inside an Interior lands here with
  // the floor's loot still in the live lists, and the floor keeps its own
  // copy (DungeonSystem.stashActiveFloor / hut.interiorState).
  inv.savedExploreItems = items.filter(item => !item.droppedByPlayer && !item.hutPlane);
  inv.savedExploreIngredients = ingredients.filter(ing => !ing.hutPlane);
  inv.savedExplorePlacedTraps = placedTraps.filter(trap => trap.interior !== true);
  inv.savedExploreEnemies = [...enemies];
  inv.savedExploreBackgroundObjects = [...backgroundObjects];
  inv.savedExploreCaptives = [...captives];
}

export function getSavedExploreRoomState(inv) {
  if (!inv.savedExploreRoom) return null;

  return {
    room: inv.savedExploreRoom,
    items: [...inv.savedExploreItems],
    ingredients: [...inv.savedExploreIngredients],
    placedTraps: [...inv.savedExplorePlacedTraps],
    enemies: [...inv.savedExploreEnemies],
    backgroundObjects: [...inv.savedExploreBackgroundObjects],
    captives: [...inv.savedExploreCaptives]
  };
}

/**
 * captureExploreRoomForRest(game)
 *
 * Snapshots the current EXPLORE room — via saveExploreRoomState above, plus
 * the legacy game-level mirror fields (`savedExploreEnemies`/
 * `savedExploreBackgroundObjects`/`savedExploreCaptives`) enterExploreState's
 * restore branch actually reads — before the player leaves EXPLORE for REST.
 * Shared by every EXPLORE→REST exit that should resume the same room
 * verbatim rather than generate a new one on the way back in (the anti
 * room-cycling-cheat this file exists for): the voluntary south exit, and a
 * character-swap death (still others living) that returns to REST via
 * `CharacterSystem.switchToCharacterAtRest`. A full game-over (all
 * characters dead) skips
 * this — `_resetRunToRest` discards the whole run anyway.
 *
 * Call it at the moment the room is left, never earlier. The restore resumes
 * the live room object but rebuilds its enemy list from this snapshot, so any
 * change the room takes after the capture is half-kept. The south exit's warp
 * walk keeps the room ticking; a companion crow's dive landing in that window
 * split a Centipede whose struck segment was gone from its chain but still in
 * the snapshot, and it came back idle, unkillable and holding the exits shut.
 * So the south exit captures inside the warp's callback, as the player leaves.
 */
export function captureExploreRoomForRest(game) {
  if (game.currentRoom.scriptName) {
    captureEntryRoomForRest(game);
    return;
  }
  // A death inside an interior leaves with the surface still frozen: its real
  // enemies are in the freezeSurfaceRoom stash and the live list is empty
  // (#466). The snapshot takes over the stash, so the restored room must not
  // carry one: a later interior exit would thaw it over the live list.
  const enemies = game.currentRoom._frozenEnemies ?? game.currentRoom.enemies; // layer-guard-ok: surface contract
  game.currentRoom._frozenEnemies = null;
  saveExploreRoomState(
    game.inventorySystem,
    game.currentRoom,
    game.items,
    game.ingredients,
    game.placedTraps,
    enemies,
    game.currentRoom.backgroundObjects, // layer-guard-ok: surface contract
    game.captives
  );
  game.savedExploreEnemies = [...enemies];
  game.savedExploreBackgroundObjects = [...game.backgroundObjects]; // layer-guard-ok: surface contract
  game.savedExploreCaptives = [...game.captives];
}

/**
 * captureEntryRoomForRest(game)
 *
 * captureExploreRoomForRest's branch for a character-swap death inside a
 * scripted room (`room.scriptName`). The room to resume is not the
 * scripted room — those regenerate on entry — but the generated room it was
 * entered from, held in game.savedExploreState. That snapshot is handed to the
 * same REST capture, so the next hero walks back into the room the last one
 * left. A one-way arrival (`returnTo`) or a neutral room entered from REST has
 * no generated room to resume. The snapshot stays on game until the next hero
 * takes over (CharacterSystem.respawnNextCharacter): a wish-revive undoes the
 * swap, and the revived hero still walks out through it.
 */
function captureEntryRoomForRest(game) {
  const saved = game.savedExploreState;
  if (!saved || saved.returnTo || saved.returnState === GAME_STATES.REST) return;
  saveExploreRoomState(
    game.inventorySystem,
    saved.room,
    saved.items,
    saved.ingredients,
    saved.placedTraps,
    saved.enemies,
    saved.backgroundObjects,
    saved.captives
  );
  game.savedExploreEnemies = [...saved.enemies];
  game.savedExploreBackgroundObjects = [...saved.backgroundObjects];
  game.savedExploreCaptives = [...saved.captives];
}

export function clearSavedExploreRoomState(inv) {
  inv.savedExploreRoom = null;
  inv.savedExploreItems = [];
  inv.savedExploreIngredients = [];
  inv.savedExplorePlacedTraps = [];
  inv.savedExploreEnemies = [];
  inv.savedExploreBackgroundObjects = [];
  inv.savedExploreCaptives = [];
}

export function saveRestIngredientsState(inv, ingredients) {
  inv.savedRestIngredients = [...ingredients];
}

export function getSavedRestIngredientsState(inv) {
  return [...inv.savedRestIngredients];
}

export function clearSavedRestIngredientsState(inv) {
  inv.savedRestIngredients = [];
}
