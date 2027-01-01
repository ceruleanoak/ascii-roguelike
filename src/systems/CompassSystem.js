import { GRID } from '../game/GameConfig.js';
import { getExitSlotPosition, mutateExitLetter } from './ExitSystem.js';
import { ITEMS } from '../data/items.js';
import { mazeCenterPosition } from './MazeSystem.js';

const COMPASS_CHAR = '⌖';

// Compass (⌖) — dungeon behavior lives in DungeonPuzzleSystem.updateCompassBeep;
// this system owns the two Explore-mode behaviors (Legend of Three green-zone
// "Truth" item, see claudedocs/legend-of-three.md):
//
// 1. Secret-reveal beep — one-shot SFX the instant a room's hidden find
//    actually becomes real. SecretEventSystem.applySecretEvents only ever
//    runs at the room-clear checkpoint (ExitSystem.updateRoomClearState), so
//    "on entry" isn't accurate — onSecretRevealed is called right alongside
//    that hook and fires only for the three findable-by-searching events.
//    fairy_grass is excluded — the fairy already has its own discovery path.
//
// 2. Dungeon-finding arrow — marks one of the room's three lettered exits
//    (which one is arbitrary) on every Explore room entry. Taking the marked
//    exit 3 *consecutive* times force-generates a guaranteed 'D' (Dungeon)
//    exit into the room reached on the 3rd follow, via the same
//    mutateExitLetter surface the Sword of the Letter and Fairy dust use —
//    a real generation-time contract, not a passive reveal of an outcome the
//    'D' letter weight might produce on its own. Any deviation from the
//    marked exit resets the streak to 0.
//
// 3. Maze needle — inside a Maze the needle points to the Maze's center,
//    where the Spectacles appear. The Compass's word floats once, the moment
//    it starts pointing (on entry if worn, or when put on inside).
//
// CompassIndicator (the bottom-right HUD widget) reads getNeedleTarget()
// each frame to aim its needle.
const SECRET_BEEP_EVENTS = new Set(['key_glitter', 'leshy_chase', 'chi_grass']);
const STREAK_TO_FORCE_DUNGEON = 3;
const MARKABLE_DIRECTIONS = ['north', 'east', 'west']; // south returns to REST — never a target

export class CompassSystem {
  constructor(game) {
    this.game = game;
    this.markedDirection = null;
    this._streak = 0;
    this._pendingForceD = false;
    this._pointingInMaze = false; // the Maze needle has floated its word this Maze visit
  }

  // The Compass is armor: it works only while worn.
  isWorn() {
    return this.game.inventorySystem?.equippedArmor?.char === COMPASS_CHAR;
  }

  // Every Compass beep, here and in the dungeon (DungeonPuzzleSystem
  // .updateCompassBeep): the beep, and the Compass's Passive Indicator
  // floated over the player the way an Armor Flavor word floats.
  announceFind() {
    const game = this.game;
    game.audioSystem?.playSFX?.('compass_beep', 0.4);
    const player = game.player;
    if (!player) return;
    const data = ITEMS[COMPASS_CHAR];
    game.combatSystem?.createDamageNumber?.(
      data.passiveIndicator, player.position.x, player.position.y - GRID.CELL_SIZE, data.color, 1, 1.2
    );
  }

  // Called once per Explore room generation (enterExploreState), after the
  // room object exists and its exits are populated. Picks (or re-picks) the
  // marked exit for this room and, if a guaranteed-D contract is pending
  // from the previous room's 3rd consecutive follow, consumes it here.
  onRoomEntered(room) {
    if (!this.isWorn()) { this.markedDirection = null; return; }

    const candidates = MARKABLE_DIRECTIONS.filter(dir => room?.exits?.[dir]?.letter);
    if (candidates.length === 0) { this.markedDirection = null; return; }

    // A D room never offers D (ExitSystem.generateExits): the contract waits
    // for the next room.
    if (room.exitLetter === 'D') {
      this.markedDirection = candidates[Math.floor(Math.random() * candidates.length)];
      return;
    }

    // A room offers one D. Where it already has one, that one pays the contract.
    const openD = candidates.find(dir => room.exits[dir].letter === 'D');
    if (this._pendingForceD && openD) {
      this._pendingForceD = false;
      this.markedDirection = openD;
      return;
    }

    // The forced 'D' never takes an east exit owed to the Ocean (the third
    // east in a row, ExitSystem._eastOwesOcean) — the cardinal rule wins.
    const dCandidates = this._pendingForceD ? candidates.filter(d => !room.exits[d].oceanOwed) : candidates;
    const pool = dCandidates.length ? dCandidates : candidates;
    const dir = pool[Math.floor(Math.random() * pool.length)];
    if (this._pendingForceD && !room.exits[dir].oceanOwed) {
      mutateExitLetter(room.exits[dir], 'D', { source: 'compass' });
      this._pendingForceD = false;
    }
    this.markedDirection = dir;
  }

  // Called at the moment the player commits to a direction (north/east/west
  // exit branches in main.js), before the destination room is generated.
  onExitTaken(direction) {
    if (!this.isWorn()) { this._streak = 0; return; }

    if (this.markedDirection && direction === this.markedDirection) {
      this._streak++;
      if (this._streak >= STREAK_TO_FORCE_DUNGEON) {
        this._pendingForceD = true;
        this._streak = 0;
      }
    } else {
      this._streak = 0;
    }
  }

  // Called from ExitSystem right after SecretEventSystem.applySecretEvents —
  // the moment a room's single secret event (if any) actually gets marked.
  onSecretRevealed(room) {
    if (!SECRET_BEEP_EVENTS.has(room?.activeSecretEvent)) return;
    if (!this.isWorn()) return;
    this.announceFind();
  }

  // A new Maze visit: the needle hasn't pointed yet (MazeSystem._enterMaze).
  onMazeEntered() {
    this._pointingInMaze = false;
  }

  // Each Maze frame (MazeSystem.update): float the word when the needle
  // starts pointing to the center.
  updateMaze() {
    const worn = this.isWorn();
    if (worn && !this._pointingInMaze) this.announceFind();
    this._pointingInMaze = worn;
  }

  // Where the HUD needle aims: the Maze's center inside a Maze, the portal tree
  // in a Forest that has one (ForestSystem), the marked
  // exit's slot otherwise. Null when not worn or nothing is marked.
  getNeedleTarget() {
    if (!this.isWorn()) return null;
    // The mark belongs to the room left behind; it waits there.
    if (this.game.currentRoom?.scriptName) return null;
    if (this.game.player?.inMaze && this.game.mazeInterior) return mazeCenterPosition();
    // A Forest's portal, unseen in its tree, outranks the marked exit.
    return this.game.forestSystem.portalPosition() ?? this.getMarkedTargetPosition();
  }

  // World-pixel position of the currently marked exit's slot, for the HUD
  // needle to aim at. Null when nothing is marked (not holding, dead-end
  // room, etc.) — CompassIndicator skips drawing in that case.
  getMarkedTargetPosition() {
    if (!this.markedDirection) return null;
    const slot = getExitSlotPosition(this.markedDirection);
    if (!slot) return null;
    return {
      x: slot.col * GRID.CELL_SIZE + GRID.CELL_SIZE / 2,
      y: slot.row * GRID.CELL_SIZE + GRID.CELL_SIZE / 2
    };
  }
}
