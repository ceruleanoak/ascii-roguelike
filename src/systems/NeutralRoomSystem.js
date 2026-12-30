import { GRID, ROOM_TYPES, GAME_STATES } from '../game/GameConfig.js';
import { NEUTRAL_ROOMS } from '../data/neutralRooms.js';
import { seedZonePath } from './CrossZoneWarp.js';
import { findSafeSpawnPosition } from './safeSpawn.js';
import { Ingredient } from '../entities/Ingredient.js';

// The edge a neutral room is left through, given the exit taken to reach it.
// 'south' entry (REST → the Graveyard) is the only one that puts the door home
// on the north wall; every other neutral room is entered walking away from REST.
const RETURN_EDGE = { north: 'south', south: 'north', east: 'west', west: 'east' };

// Half-width of the warp band, in cells either side of the edge's midpoint.
const RETURN_BAND_HALF = 1;
// How deep into the room the band reaches from its edge, in cells.
const RETURN_BAND_DEPTH = 2;

/**
 * Apply a permanent blessing buff (Leshy Grove) to the player, track it in
 * the caller's blessingsCollected array, and return the pickup message.
 * Lives here rather than InventorySystem because the blessing item itself
 * is Leshy Grove content — this system already owns that script's lifecycle.
 *
 * @param {Player} player - Player entity to buff
 * @param {Item} blessingItem - Blessing item picked up
 * @param {Array} blessingsCollected - Caller's collected-blessing tracker
 * @returns {string|null} Pickup message, or null for an unknown effect type
 */
export function applyBlessing(player, blessingItem, blessingsCollected) {
  const blessing = blessingItem.data;
  blessingsCollected.push(blessing.char);

  switch (blessing.effect.type) {
    case 'damageBuff':
      player.damageBuff = (player.damageBuff || 0) + blessing.effect.value;
      return `${blessing.name} (+${blessing.effect.value} damage)`;

    case 'hpBuff':
      player.maxHp += blessing.effect.value;
      player.heal(blessing.effect.value); // Heal to new max
      return `${blessing.name} (+${blessing.effect.value} HP)`;

    case 'speedBuff':
      player.speed += blessing.effect.value;
      return `${blessing.name} (+${blessing.effect.value} speed)`;

    default:
      console.warn(`[Blessing] Unknown effect type: ${blessing.effect.type}`);
      return null;
  }
}

/**
 * NeutralRoomSystem - Script executor for the scripted, non-combat rooms,
 * which run on EXPLORE like any other room (`room.scriptName` marks one)
 * Handles lifecycle management for neutral room scripts (Leshy Grove, future shops/puzzles)
 */
export class NeutralRoomSystem {
  constructor() {
    this.currentScript = null;
    this.state = {}; // Script-specific state (cuts remaining, inventory, etc.)
  }

  /**
   * Generate a neutral room from script
   * @param {string} scriptName - Name of script in NEUTRAL_ROOMS
   * @param {string} entryDirection - Exit direction taken to reach the room
   *                                  ('north' | 'east' | 'west'); the return
   *                                  exit sits on the edge the player entered
   *                                  through (north→south, east→west, west→east)
   * @param {RoomGenerator} [roomGenerator] - passed through to onGenerate for
   *   scripts that need terrain helpers (e.g. Oasis's stampWaterBlobs) but
   *   have no `game` reference of their own.
   * @returns {object} - Room object with exits, backgroundObjects, state
   */
  generateNeutralRoom(scriptName, entryDirection = 'north', roomGenerator = null) {
    const script = NEUTRAL_ROOMS[scriptName];
    if (!script) {
      console.error(`[NeutralRoomSystem] Script not found: ${scriptName}`);
      return null;
    }

    this.currentScript = script;
    this.state = {}; // Reset state for new room

    // Return exit mirrors the entry: the door home is the edge you walked in from.
    const returnExit = RETURN_EDGE[entryDirection] || 'south';

    const room = {
      type: ROOM_TYPES.DISCOVERY, // Neutral rooms use discovery room type
      depth: 0, // Neutral rooms don't count toward depth
      zone: 'neutral',
      borderColor: '#00ff00',
      collisionMap: this.createCollisionMap(),
      enemies: [],
      items: [],
      backgroundObjects: [],
      exits: { north: false, east: false, west: false, south: false, [returnExit]: true },
      returnExit,
      // Kept so an Inner Room can rebuild this room when the player walks back.
      scriptName,
      entryDirection,
      exitsLocked: false,
      cleared: true // Always cleared (no enemies)
    };

    // Call script's onGenerate hook
    if (script.onGenerate) {
      script.onGenerate(room, this.state, roomGenerator);
    }

    return room;
  }

  /** Arrival from outside (never an Inner Room hop): the music settles. */
  onEnter(game) {
    // No bassline in a peaceful room.
    game.audioSystem.setLayer2Enabled(false);
    // The Three Room takes the music over; no-ops in every other room.
    game.threeRoomSystem.onRoomEnter(game);
  }

  /**
   * The scripted part of the EXPLORE frame, ahead of the shared world tick:
   * the room script, then the systems that own one scripted room each. A no-op
   * in every generated room.
   * @returns {boolean} false when it ended the run (Death's touch), so the
   *   frame must stop
   */
  updateScriptedRoom(game, deltaTime) {
    if (!game.currentRoom.scriptName) return true;
    const state = game.stateMachine.getCurrentState();
    this.update(deltaTime, game.currentRoom, game.player);
    game.sunkenShipSystem.update(deltaTime); // no-op outside the Sunken Ship
    game.seaSerpentSystem.update(deltaTime); // no-op outside the Sunken Hold
    game.threeRoomSystem.update(deltaTime, game); // Death homing once its door is open
    if (game.stateMachine.getCurrentState() !== state) return false;
    game.undeadSystem.update(deltaTime, game); // inert until a slot cracks
    return true;
  }

  /**
   * SPACE on an object the room's script put there.
   * @returns {boolean} true when it took the press
   */
  handleSpacePress(game) {
    if (!game.currentRoom.scriptName) return false;
    const object = game.findNearbyBackgroundObject();
    if (object?.leshyGrass && object.char === '|') {
      this.cutLeshyGrass(game, object);
      return true;
    }
    // The shut way north. ThreeRoomSystem refuses it while a slot is empty.
    if (object?.threeDoor) {
      game.threeRoomSystem.handleDoorPress(game);
      return true;
    }
    // An empty slot opens the globe of offerings; a filled one is refused.
    if (typeof object?.threeSlot === 'number') {
      game.threeRoomSystem.handleSlotPress(game, object);
      return true;
    }
    return false;
  }

  /**
   * A scripted room's exits: into an Inner Room and back out of one, or
   * through the return exit to the room it was entered from.
   * @returns {boolean} true in any scripted room — the ordinary exits, which
   *   lead deeper or home to REST, never apply here
   */
  handleExits(game) {
    const room = game.currentRoom;
    if (!room.scriptName) return false;
    if (this.tryInnerRoomExit(game)) return true;
    if (game.animationSystem.isAnimating(game.player)) return true;
    if (!this.isInReturnExit(room, game.player)) return true;

    this.onExit(room, game.player);
    // A Cursed run is not given its room back (ThreeRoomSystem).
    if (game.threeRoomSystem.takeCursedRetreat(game, room)) return true;
    this.returnToSavedRoom(game);
    // After the restore, so the zone read is the room being returned to.
    game.threeRoomSystem.onRoomExit(game, room);
    game.cursedRunSystem.onRoomExit(game, room);
    return true;
  }

  /**
   * Is the player inside the return exit's warp band — the strip of floor
   * against whichever edge they entered through?
   *
   * The band is 3 cells wide, centered on the edge's midpoint, and reaches
   * RETURN_BAND_DEPTH cells in from the wall.
   *
   * No "crossed the boundary this frame" test is needed: having crossed
   * inward strictly implies being inside. Any of the four edges can be the
   * one, since the Graveyard is reached by walking south out of REST.
   */
  isInReturnExit(room, player) {
    const edge = room?.returnExit || 'south';
    return this._isInExitBand(room, player, edge);
  }

  // The warp-band test for any open edge of a neutral room.
  _isInExitBand(room, player, edge) {
    if (!room?.exits?.[edge]) return false;

    const grid = player.getGridPosition();
    const near = RETURN_BAND_DEPTH - 1;      // last cell of a band on a low edge
    const farSide = RETURN_BAND_DEPTH;       // first cell of a band on a high edge

    switch (edge) {
      case 'south':
        return Math.abs(grid.x - Math.floor(GRID.COLS / 2)) <= RETURN_BAND_HALF
          && grid.y >= GRID.ROWS - farSide;
      case 'north':
        return Math.abs(grid.x - Math.floor(GRID.COLS / 2)) <= RETURN_BAND_HALF
          && grid.y <= near;
      case 'west':
        return Math.abs(grid.y - Math.floor(GRID.ROWS / 2)) <= RETURN_BAND_HALF
          && grid.x <= near;
      case 'east':
        return Math.abs(grid.y - Math.floor(GRID.ROWS / 2)) <= RETURN_BAND_HALF
          && grid.x >= GRID.COLS - farSide;
      default:
        return false;
    }
  }

  /**
   * Handle player interaction with object in neutral room
   * @param {object} target - The object/entity being interacted with
   * @param {object} player - Player instance
   * @param {object} room - Current room
   * @returns {object|null} - Interaction result (e.g., spawnedItems)
   */
  /**
   * Walk back out of a neutral room into the room that was saved on the way in.
   *
   * Room CONTENTS only — the ingredient pile survives room transitions on its
   * own. The saved state also carries where the return leads: almost always
   * EXPLORE, but the Graveyard is the one neutral room entered by walking out
   * of REST, and it goes back to REST.
   *
   * The state machine is set directly rather than transitioned, because the
   * registered handler for either target rebuilds its room from scratch.
   * enterExploreState would read this as a fresh arrival from REST and
   * generate over the room just reinstated, stranding the player somewhere
   * unrelated; enterRestState would rebuild the hub and hand out a free heal
   * for the round trip.
   *
   * Bypassing them is also why the background is invalidated by hand here:
   * those handlers are the only places that do it, and the background layer is
   * cached, so the room being left would otherwise keep painting underneath
   * the room being restored.
   */
  returnToSavedRoom(game) {
    const saved = game.savedExploreState;

    // A one-way arrival (the Aquifer Current's yellow branch into the Oasis)
    // has no room to go back to: the saved room is dropped and the exit opens
    // into a fresh room of the named zone instead, as an ordinary room
    // transition through the exit edge.
    if (saved?.returnTo) {
      const exitEdge = game.currentRoom.returnExit;
      game.savedExploreState = null;
      seedZonePath(game, saved.returnTo.zone);
      game.zoneSystem.forceNextZone(saved.returnTo.zone);
      game.stateMachine.currentState = GAME_STATES.EXPLORE;
      game.enterExploreState(exitEdge, null);
      return;
    }

    if (saved) {
      game.currentRoom = saved.room;
      game.items = [...saved.items];
      game.ingredients = [...saved.ingredients];   // floor entities, not the pile
      game.placedTraps = [...saved.placedTraps];
      // The surface mirror main.js keeps beside currentRoom. Marked
      // layer-guard-ok because this is a room-swap restore, not a combat
      // spawn: no interior is ever live on this path, since a neutral room
      // has no hut, dungeon or maze to have been standing inside of.
      game.backgroundObjects = [...saved.backgroundObjects];   // layer-guard-ok
      game.captives = [...saved.captives];
      game.neutralCharacters = [...saved.neutralCharacters];

      // The center of the restored room, not the saved edge-of-room position,
      // which sits in the warp band that was just walked out of — nudged to
      // the nearest open cell, since the room can have a wall, rock or water
      // standing on the exact center.
      const spawn = findSafeSpawnPosition(saved.room);
      game.player.position.x = spawn.x;
      game.player.position.y = spawn.y;

      game.savedExploreState = null;

      // The neutral room's physics and combat lists go with it; the restored
      // room's entities take their place.
      game.registerRoomWorld(saved.room);
      // The way in disarmed the gray mist and spent the entry grace: both
      // belong to the room now stood in again.
      game.grayZoneSystem.onRoomEnter(saved.room.zone, game.zoneDepths[saved.room.zone] || 0);
      if (saved.room.enemies.some(e => e._savedAggroRange !== undefined)) game.roomEntryGraceTimer = 2.0;
    }

    game.updateExitCollisions();
    game.renderer.markBackgroundDirty();
    game.stateMachine.currentState = saved?.returnState || GAME_STATES.EXPLORE;
  }

  /**
   * Inner Rooms — a neutral room reached from inside another neutral room
   * (the Sunken Hold, through the Sunken Ship's secret south). The outer room
   * declares the way in as `room.innerExits = { <edge>: '<script>' }`; this
   * returns the one the player is standing in, if any.
   */
  innerExitAt(room, player) {
    for (const [edge, script] of Object.entries(room?.innerExits || {})) {
      if (this._isInExitBand(room, player, edge)) return { edge, script };
    }
    return null;
  }

  /**
   * Step from a neutral room into one of its Inner Rooms. The room saved on
   * the way into the outer room (savedExploreState) is left alone — it is
   * still where the outer room's own return exit leads — and the inner room
   * remembers how to rebuild the outer one, since neutral rooms are generated
   * fresh on every entry and keep what matters in run-scoped state.
   */
  enterInnerRoom(game, scriptName, edge) {
    const outer = game.currentRoom;
    const outerRoom = { scriptName: outer.scriptName, entryDirection: outer.entryDirection };
    game.transitionToNeutralRoom(scriptName, edge, { inner: true });
    game.currentRoom.outerRoom = outerRoom;
  }

  /**
   * Per-frame from handleExits: standing in an Inner Room's way in
   * (or, from inside one, its way back out) starts the exit warp to it.
   * True when a warp started, so the frame's own return-exit check is skipped.
   */
  tryInnerRoomExit(game) {
    const room = game.currentRoom, player = game.player;
    if (game.animationSystem.isAnimating(player)) return false;
    const innerExit = this.innerExitAt(room, player);
    if (innerExit) {
      game.animateExitWarp(innerExit.edge,
        () => this.enterInnerRoom(game, innerExit.script, innerExit.edge));
      return true;
    }
    if (room.outerRoom && this.isInReturnExit(room, player)) {
      game.animateExitWarp(room.returnExit, () => this.returnToOuterRoom(game));
      return true;
    }
    return false;
  }

  /** Walk back out of an Inner Room into a rebuilt outer room. */
  returnToOuterRoom(game) {
    const { scriptName, entryDirection } = game.currentRoom.outerRoom;
    game.transitionToNeutralRoom(scriptName, entryDirection, { inner: true });
  }

  /**
   * SPACE on a Leshy grass blade: the room script cuts it, and whatever the
   * cut turns up joins the world — ingredients to game.ingredients, anything
   * else to game.items, each into physics. The background redraws after any
   * cut (cutAllRemaining included).
   */
  cutLeshyGrass(game, blade) {
    const result = this.handleInteraction(blade, game.player, game.currentRoom);
    if (!result) return;
    for (const entity of result.spawnedItems ?? []) {
      (entity instanceof Ingredient ? game.ingredients : game.items).push(entity);
      game.physicsSystem.addEntity(entity);
    }
    game.renderer.markBackgroundDirty();
  }

  handleInteraction(target, player, room) {
    if (!this.currentScript || !this.currentScript.onInteract) {
      return null;
    }

    return this.currentScript.onInteract(target, player, room, this.state);
  }

  /**
   * Update neutral room logic (called each frame)
   * @param {number} deltaTime - Time since last frame
   * @param {object} room - Current room
   * @param {object} player - Player instance
   */
  update(deltaTime, room, player) {
    if (!this.currentScript || !this.currentScript.onUpdate) {
      return;
    }

    this.currentScript.onUpdate(deltaTime, room, player, this.state);
  }

  /**
   * Called when exiting neutral room (cleanup)
   * @param {object} room - Current room
   * @param {object} player - Player instance
   */
  onExit(room, player) {
    if (this.currentScript && this.currentScript.onExit) {
      this.currentScript.onExit(room, player, this.state);
    }

    // Reset script and state
    this.currentScript = null;
    this.state = {};
  }

  /**
   * Create collision map for neutral room (empty 30x30 grid with walls)
   */
  createCollisionMap() {
    const map = [];
    for (let y = 0; y < GRID.ROWS; y++) {
      const row = [];
      for (let x = 0; x < GRID.COLS; x++) {
        // Walls on edges
        const isWall = x === 0 || x === GRID.COLS - 1 || y === 0 || y === GRID.ROWS - 1;
        row.push(isWall ? 1 : 0);
      }
      map.push(row);
    }
    return map;
  }
}
