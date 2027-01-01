import { GRID } from '../game/GameConfig.js';
import { CHARACTER_TYPES } from '../data/characters.js';
import { ZONES } from '../data/zones.js';
import { Captive, CAGE_COLOR } from '../entities/Captive.js';
import { HERO_CELL_CENTER } from './labyrinthFloors.js';
import { performCrossZoneWarp } from './CrossZoneWarp.js';
import { activeInteriorFloor, tagInteriorPlane } from './PlaneSystem.js';
import { drawContinuePrompt } from '../rendering/state/endingScreens.js';

const C = GRID.CELL_SIZE;
const HERO = 'gray';

const CLOSED_MIN = 1.5;  // seconds of mist before SPACE goes on, as on the death screen
const FRAMING_HOLD = 1.2; // seconds the Dungeon's exterior stands clear before the cut

const STRUGGLES_TO_BREAK = 14;
const CAGE_REACH = C; // the 3x3 hollow: one cell either way from the cage's center
const RATTLE_MIN = 1; // px the bars jump at the first struggle
const RATTLE_MAX = 4; // ...and at the last

/**
 * The breakout: what follows a mist-out while Feral Gray has never been met.
 *
 *   closed   only mist, until SPACE
 *   parting  the mist recedes from the Gray Dungeon's exterior, nobody there
 *   framing  the exterior stands clear for a beat, then the cut
 *
 * All three run as one PauseSystem modal, the world frozen behind it. The cut
 * puts the player in a cage in an empty cell of the Labyrinth as Feral Gray,
 * bare-handed, and the world runs again: every key pressed is a struggle, and
 * enough of them break the cage. From there they walk out by the stairs.
 *
 * The cage is a Captive with `holdsPlayer` on its floor's own list, so it
 * needs no state here and dies with the floor.
 */
export class BreakoutSystem {
  constructor(game) {
    this.game = game;
    this.stage = null;
    this.timer = 0;
  }

  /** Takes over a mist-out (GrayZoneSystem). False when Feral Gray is already found, fallen or taken. */
  begin() {
    const { game } = this;
    if (game.activeCharacterType === HERO) return false;
    if ([game.unlockedCharacters, game.deadCharacters, game.lostCharacters].some(list => list.includes(HERO))) return false;
    if (!game.pauseSystem.openModal(this)) return false;
    // The mist is still the tenth room's until it parts on the first.
    game.zoneDepths.gray = ZONES.gray.maxDepth;
    this._enter('closed');
    return true;
  }

  /** The framing shot is of the Dungeon alone (framePasses). */
  get hidesPlayer() {
    return this.stage !== null;
  }

  _enter(stage) {
    this.stage = stage;
    this.timer = 0;
  }

  // ─── PauseSystem modal contract ────────────────────────────────────────────

  handleKey(key, event) {
    if (this.stage !== 'closed' || key !== ' ' || event?.repeat || this.timer < CLOSED_MIN) return;
    this._openOnExterior();
    this._enter('parting');
  }

  update(dt) {
    const { game } = this;
    this.timer += dt;
    game.grayZoneSystem.update(dt);
    if (this.stage === 'parting' && !game.grayZoneSystem.mistOutActive) {
      this._enter('framing');
    } else if (this.stage === 'framing' && this.timer >= FRAMING_HOLD) {
      this.stage = null;
      this._wakeInCage();
      game.pauseSystem.closeModal();
    }
  }

  render(renderer, game) {
    if (this.stage !== 'closed') return;
    game.grayZoneSystem.renderMistGameOver(renderer.fgCtx);
    if (this.timer >= CLOSED_MIN) drawContinuePrompt(renderer.fgCtx, GRID.HEIGHT / 2);
  }

  // ─── The way in ────────────────────────────────────────────────────────────

  // A fresh Gray Dungeon at L1. The player stands below its door, unseen, which
  // is also where the way out will leave them.
  _openOnExterior() {
    const { game } = this;
    game.characterSystem.wakeAs(HERO);
    game.zoneDepths.gray = 1;
    performCrossZoneWarp(game, {
      zone: 'gray',
      roomType: 'DUNGEON',
      exitLetter: 'D',
      afterGenerate: room => {
        const { col, row } = room.dungeon.doorPosition;
        return { x: col * C, y: (row + 1) * C };
      }
    });
    game.cameraZoomSystem.reset();
    game.grayZoneSystem.recede();
  }

  _wakeInCage() {
    const { game } = this;
    const center = { x: HERO_CELL_CENTER.col * C, y: HERO_CELL_CENTER.row * C };
    const floor = game.dungeonSystem.wakeOnFloor(() => game.labyrinthSystem.emptyCell(), center);
    const cage = new Captive(HERO, center.x, center.y);
    cage.inLabyrinth = true;
    cage.holdsPlayer = true;
    cage.stand();
    floor.captives = [cage];
  }

  // ─── The cage ──────────────────────────────────────────────────────────────

  /** The cage around the player, or null. */
  get cage() {
    const captives = activeInteriorFloor(this.game)?.captives ?? [];
    return captives.find(captive => captive.holdsPlayer && !captive.cageDestroyed) ?? null;
  }

  /** The bars stop whatever moved the player: a step, a roll or a leap (CaptiveSystem.update). */
  confine(cage) {
    const { position } = this.game.player;
    for (const axis of ['x', 'y']) {
      const from = cage.position[axis];
      position[axis] = Math.max(from - CAGE_REACH, Math.min(from + CAGE_REACH, position[axis]));
    }
  }

  /** Every keydown. A held key is one struggle; the key still does what it always does. */
  struggle(event) {
    const { game, cage } = this;
    if (!cage || event.repeat) return;
    cage.strain++;
    if (cage.strain >= STRUGGLES_TO_BREAK) {
      game.captiveSystem.breakCage(cage);
      return;
    }
    const worn = cage.strain / STRUGGLES_TO_BREAK;
    cage.rattle(RATTLE_MIN + (RATTLE_MAX - RATTLE_MIN) * worn);
    this._chipBar(cage);
    game.renderController?.screenShake.trigger(1 + worn, 0.1);
    game.audioSystem.playSFX('cage_rattle');
  }

  _chipBar(cage) {
    const bars = cage.getCageBars();
    const bar = bars[Math.floor(Math.random() * bars.length)];
    for (const char of ['.', ',', "'"]) {
      this.game.particles.push(tagInteriorPlane(this.game, {
        x: bar.x, y: bar.y,
        vx: (Math.random() - 0.5) * 80, vy: -20 - Math.random() * 40, gravity: 220,
        life: 0.4, maxLife: 0.4, char, color: CAGE_COLOR
      }));
    }
  }

  /** The cage is apart, by struggle or by OPEN (CaptiveSystem.breakCage). */
  onCageBroken(cage) {
    const { game } = this;
    cage.freed = true;
    game.characterSystem.unlockCharacter(HERO);
    game.audioSystem.playSFX('character_join');
    game.showPickupMessage(`Acquired ${CHARACTER_TYPES[HERO].name}`);
    game.saveGameState();
  }
}
