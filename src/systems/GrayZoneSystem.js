/**
 * GrayZoneSystem — the Realm of the Dead's two defining mechanics.
 *
 * 1. Mist fog: a field of '~' glyphs covers the whole screen, each drifting
 *    independently (mild sinusoidal pixel idle). Glyphs near the player thin
 *    out — alpha drops with proximity inside the vision radius
 *    (ZONES.gray.mist.radius cells — "TEN STEPS AND THEN NOTHING.") but is
 *    never fully transparent. Living enemies with `data.mistThicken`
 *    (Mourners) pull the radius in tighter. In the Mist Battle the mist parts
 *    wider around every Trine body and around every part of the Grasp
 *    (MistBattleSystem.mistClearings). ExploreRenderer calls renderMist()
 *    once per frame.
 *
 * 2. Depth-10 finish line: gray has no zone boss. Entering the room at
 *    ZONES.gray.maxDepth arms the mist-out — a short grace, then the circle
 *    closes to black and the mist takes the character. Their loadout is
 *    snapshotted to game.graySnapshots, the character joins
 *    game.lostCharacters, and play resumes at REST with the next living
 *    character, or in the Labyrinth as Feral Gray, if never met before
 *    (BreakoutSystem). The third lost character opens the Mist Battle
 *    (MistBattleSystem.enterArena) instead; losing the last living character
 *    before that ends the run on the Mist Ending (EndingSystem). The closing
 *    fog is the ceremony; GAME OVER is the only text, after it.
 */

import { GRID } from '../game/GameConfig.js';
import { ZONES } from '../data/zones.js';
import { isInteriorActive } from './PlaneSystem.js';
import { MIST_BATTLE_LOST } from './MistBattleSystem.js';
import { livingCharacters } from './ZenithSystem.js';
import { ENDINGS } from './EndingSystem.js';
import { WarningSign } from '../entities/WarningSign.js';
import { buildMistMotes, motePosition, moteShimmer, prepareMoteFont } from '../rendering/effects/MistMotes.js';

// The L9 sign's place: how far in from the north wall, and how far off the lane.
const SIGN_ROW = 3;
const SIGN_ASIDE = 3;

const GRACE_DURATION = 1.0;   // See the tenth room before the mist moves
const SHRINK_DURATION = 5.0;  // Vision radius 10 → 0 cells
const PART_DURATION = 3.0;    // Vision radius 0 → 10 cells, as it recedes from the breakout
const HOLD_DURATION = 0.8;    // Full-mist hold before the cut to REST

// Death swallow (game over in gray): the vision hole lingers over the death
// site so the death effects play out, then the mist closes over it — only
// after that does the game-over text appear.
const DEATH_HOLD_DURATION = 1.2;
const DEATH_CLOSE_DURATION = 2.0;
const MIN_RADIUS_CELLS = 4;   // Mourners can never blind the player completely
const RADIUS_LERP_RATE = 6;   // Cells/sec toward target (Mourner thickening)

// Mist glyph field tuning (the motes themselves: rendering/effects/MistMotes.js)
const ALPHA_FAR = 0.92;         // Glyph alpha outside the vision radius (obscuring)
const ALPHA_NEAR = 0.15;        // Glyph alpha at the player's feet — thinned, never gone

// World-dimming veil: drawn under the glyphs, so everything already rendered
// (enemies, bg objects, items, exits) fades inversely to the mist — clear at
// the player, nearly swallowed beyond the vision radius. CELL-quantized: each
// 16px grid cell gets ONE alpha (10% steps) from its center's distance — the
// vision radius is logic only and never renders as a circle/light. t² falloff.
const VEIL_MAX = 0.9;           // World alpha far out ≈ 1 - VEIL_MAX (faint presence)

export class GrayZoneSystem {
  constructor(game) {
    this.game = game;
    this.baseRadiusCells = ZONES.gray?.mist?.radius ?? 10;
    this.currentRadiusCells = this.baseRadiusCells;

    // Mist-out sequence: null | 'grace' | 'shrink' | 'hold'
    this.mistOutPhase = null;
    this.mistOutTimer = 0;
    // closeOver's callback: when set, the mist-out's hold ends in it instead
    // of taking the walker (_finalizeMistOut).
    this.onMistClosed = null;

    // Death swallow (game over in gray): null | 'hold' | 'close' | 'closed'
    this.deathSwallowPhase = null;
    this.deathSwallowTimer = 0;
    this.deathCloseStartRadius = 0;

    this.mistField = null;  // Persistent '~' motes; rebuilt per gray room
    this.mistTime = 0;      // Drift clock for per-mote idle animation
  }

  /** Dispatch from enterGameOverState — arms the death swallow in gray. */
  onGameOver() {
    // The Mist and Crown Endings arrive with the mist already shut.
    if (this.game.endingSystem.closedInMist()) {
      this.deathSwallowPhase = 'closed';
      return;
    }
    if (this.game.currentRoom?.zone !== 'gray') return;
    this.deathSwallowPhase = 'hold';
    this.deathSwallowTimer = DEATH_HOLD_DURATION;
  }

  /** True while the mist is still closing over the death site. */
  isSwallowing() {
    return this.deathSwallowPhase === 'hold' || this.deathSwallowPhase === 'close';
  }

  // The '~' field over the whole Room (MistMotes).
  _buildMistField() {
    this.mistField = buildMistMotes();
  }

  get mistOutActive() {
    return this.mistOutPhase !== null;
  }

  /** Dispatch from enterExploreState after the room (and zone depth) is final. */
  onRoomEnter(zone, depth) {
    this.deathSwallowPhase = null;
    this.deathSwallowTimer = 0;

    if (zone !== 'gray') {
      this.mistOutPhase = null;
      this.mistOutTimer = 0;
      this.onMistClosed = null;
      return;
    }

    this.currentRadiusCells = this.baseRadiusCells;
    this._buildMistField();

    const maxDepth = ZONES.gray?.maxDepth;
    if (maxDepth && depth >= maxDepth && !this.mistOutActive) {
      this.mistOutPhase = 'grace';
      this.mistOutTimer = GRACE_DURATION;
    }
  }

  /**
   * Can three heroes still be taken by the mist? Those it has already taken,
   * plus those still playable. A hero lost at 0 HP counts for neither.
   */
  isMistBattlePossible() {
    const game = this.game;
    return game.lostCharacters.length + livingCharacters(game).length >= MIST_BATTLE_LOST;
  }

  /**
   * The Gray's last two rooms before the mist (L8 and L9), once cleared, lead
   * only north. L8's north is a Dungeon while too few heroes are left for the
   * Mist Battle: the way back is set in the player's path. Otherwise it keeps
   * the letter it rolled, and L9's north always does.
   */
  applyForcedNorth() {
    const game = this.game;
    const room = game.currentRoom;
    if (room?.zone !== 'gray') return;
    const depth = game.zoneDepths.gray || 0;
    const roomsLeft = ZONES.gray.maxDepth - depth;
    if (roomsLeft !== 1 && roomsLeft !== 2) return;

    const leadsToDungeon = roomsLeft === 2 && !this.isMistBattlePossible();
    const letter = leadsToDungeon ? 'D'
      : room.exits.north?.letter ?? game.exitSystem.selectExitLetter(depth, 'gray');
    room.exits.east = null;
    room.exits.west = null;
    room.exits.north = { letter, color: ZONES.gray.exitColor, gate: true };
    // The room may have raised a Barricade across this lane (as the boss gates
    // do, ZoneSystem.applyPreBossGate).
    game.barricadeSystem.liftForGate(room);
    if (roomsLeft === 1) this._raiseWarningSign(room);
  }

  // Beside the last north, clear of the lane itself: the nearest open cell to
  // either side of it. A restored room keeps the sign it already has.
  _raiseWarningSign(room) {
    const { neutralCharacters } = this.game;
    if (neutralCharacters.some(npc => npc instanceof WarningSign)) return;
    const held = new Set(room.backgroundObjects.filter(obj => !obj.destroyed).map(obj =>
      `${Math.round(obj.position.y / GRID.CELL_SIZE)},${Math.round(obj.position.x / GRID.CELL_SIZE)}`));
    const laneCol = Math.floor(GRID.COLS / 2);
    for (let row = SIGN_ROW; row < GRID.ROWS / 2; row++) {
      for (let aside = SIGN_ASIDE; aside < SIGN_ASIDE + 4; aside++) {
        for (const col of [laneCol + aside, laneCol - aside]) {
          if (room.collisionMap[row]?.[col] !== false || held.has(`${row},${col}`)) continue;
          neutralCharacters.push(new WarningSign(col * GRID.CELL_SIZE, row * GRID.CELL_SIZE));
          return;
        }
      }
    }
  }

  update(deltaTime) {
    const game = this.game;
    if (game.currentRoom?.zone !== 'gray') return;

    this.mistTime += deltaTime;

    if (this.mistOutActive) {
      this._updateMistOut(deltaTime);
      return;
    }

    if (this.deathSwallowPhase) {
      this._updateDeathSwallow(deltaTime);
      return;
    }

    // Mourner pressure: each living mistThicken enemy pulls the circle in.
    let target = this.baseRadiusCells;
    for (const enemy of game._activeEnemies()) {
      if (enemy.hp > 0 && !enemy.collapsed && enemy.data?.mistThicken) {
        target -= enemy.data.mistThicken;
      }
    }
    target = Math.max(MIN_RADIUS_CELLS, target);

    const step = RADIUS_LERP_RATE * deltaTime;
    if (this.currentRadiusCells < target) {
      this.currentRadiusCells = Math.min(target, this.currentRadiusCells + step);
    } else if (this.currentRadiusCells > target) {
      this.currentRadiusCells = Math.max(target, this.currentRadiusCells - step);
    }
  }

  _updateMistOut(deltaTime) {
    const game = this.game;

    // The mist takes the walker — the dead don't get to. Refresh iframes for
    // the whole sequence so there is no death race during the fade.
    if (game.player) {
      game.player.invulnerabilityTimer = Math.max(game.player.invulnerabilityTimer, 0.5);
    }

    this.mistOutTimer -= deltaTime;

    if (this.mistOutPhase === 'grace') {
      if (this.mistOutTimer <= 0) {
        this.mistOutPhase = 'shrink';
        this.mistOutTimer = SHRINK_DURATION;
        game.audioSystem?.playSFX('mist_take', 0.6);
      }
      return;
    }

    if (this.mistOutPhase === 'shrink') {
      // Ease-in close: slow drift at first, accelerating as it takes hold.
      const t = 1 - Math.max(0, this.mistOutTimer) / SHRINK_DURATION;
      this.currentRadiusCells = this.baseRadiusCells * Math.pow(1 - t, 1.5);
      if (this.mistOutTimer <= 0) {
        this.currentRadiusCells = 0;
        this.mistOutPhase = 'hold';
        this.mistOutTimer = HOLD_DURATION;
      }
      return;
    }

    if (this.mistOutPhase === 'part') {
      const t = 1 - Math.max(0, this.mistOutTimer) / PART_DURATION;
      this.currentRadiusCells = this.baseRadiusCells * Math.pow(t, 1.5);
      if (this.mistOutTimer <= 0) this.mistOutPhase = null;
      return;
    }

    if (this.mistOutPhase === 'hold' && this.mistOutTimer <= 0) {
      const onClosed = this.onMistClosed;
      if (!onClosed) {
        this._finalizeMistOut();
        return;
      }
      this.onMistClosed = null;
      this.mistOutPhase = null;
      this.mistOutTimer = 0;
      this.currentRadiusCells = this.baseRadiusCells;
      onClosed();
    }
  }

  /**
   * The mist-out's close (shrink → hold) over the current room, ending in
   * `onClosed` instead of taking the walker: the Mist Battle's end, the mist
   * closing over the victor.
   */
  closeOver(onClosed) {
    this.onMistClosed = onClosed;
    this.mistOutPhase = 'shrink';
    this.mistOutTimer = SHRINK_DURATION;
    this.game.audioSystem?.playSFX('mist_take', 0.6);
  }

  /** The close run backward over the current room: the breakout's first sight of the Gray Dungeon. */
  recede() {
    this.mistOutPhase = 'part';
    this.mistOutTimer = PART_DURATION;
    this.currentRadiusCells = 0;
  }

  _finalizeMistOut() {
    const game = this.game;
    const player = game.player;

    // Snapshot the loadout the character carried into the mist. Plain
    // descriptors, not live objects — the Mist Battle (three lost
    // characters) is built from them; MistBattleSystem.start takes snapshots
    // of this shape.
    game.graySnapshots.push({
      characterType: game.activeCharacterType,
      depth: game.zoneDepths.gray,
      quickSlots: (player?.quickSlots || []).map(slot =>
        slot ? { char: slot.char, name: slot.data?.name ?? slot.name ?? null } : null
      ),
      armor: game.inventorySystem.equippedArmor
        ? {
            char: game.inventorySystem.equippedArmor.char,
            name: game.inventorySystem.equippedArmor.data?.name
              ?? game.inventorySystem.equippedArmor.name ?? null
          }
        : null,
      consumables: (game.inventorySystem.equippedConsumables || []).map(c =>
        c ? { char: c.char, name: c.data?.name ?? c.name ?? null } : null
      )
    });

    // Lost, not dead — kept separate so the future ending can tell them apart.
    if (!game.lostCharacters.includes(game.activeCharacterType)) {
      game.lostCharacters.push(game.activeCharacterType);
    }

    this.mistOutPhase = null;
    this.mistOutTimer = 0;
    this.currentRadiusCells = this.baseRadiusCells;

    // The mist took this walker at the finish line; the next one walks gray
    // from the start. 0 = "not yet entered", so the next gray room lands at L1.
    game.zoneDepths.gray = 0;

    // The third lost character opens the Mist Battle, the three lost
    // characters' last fight. The arena pins its own depth, so the reset
    // above can stay.
    if (game.lostCharacters.length >= MIST_BATTLE_LOST) {
      game.mistBattleSystem.enterArena(game.graySnapshots.slice(-MIST_BATTLE_LOST));
      return;
    }

    // While Feral Gray has never been met, the next to wake is Feral Gray, in
    // the Labyrinth's cage instead of at REST.
    if (game.breakoutSystem.begin()) return;

    const living = game.unlockedCharacters.filter(
      type => !game.deadCharacters.includes(type) && !game.lostCharacters.includes(type)
    );

    if (living.length > 0) {
      // The next walker arrives at REST without having paid passage — no Charon.
      game.charonSystem.waiveNextVisit();
      game.characterSystem.switchToCharacterAtRest(living[0]);
    } else {
      // The mist took the last walker with fewer than three lost: the Mist
      // Ending, a GAME OVER that counts them.
      game.endingSystem.endInMist(ENDINGS.MIST);
    }
  }

  _updateDeathSwallow(deltaTime) {
    this.deathSwallowTimer -= deltaTime;

    if (this.deathSwallowPhase === 'hold') {
      // Vision hole lingers over the death site — let the death effects play.
      if (this.deathSwallowTimer <= 0) {
        this.deathSwallowPhase = 'close';
        this.deathSwallowTimer = DEATH_CLOSE_DURATION;
        this.deathCloseStartRadius = this.currentRadiusCells;
      }
      return;
    }

    if (this.deathSwallowPhase === 'close') {
      // Same ease-in close as the depth-10 mist-out — the mist swallows the site.
      const t = 1 - Math.max(0, this.deathSwallowTimer) / DEATH_CLOSE_DURATION;
      this.currentRadiusCells = this.deathCloseStartRadius * Math.pow(1 - t, 1.5);
      if (this.deathSwallowTimer <= 0) {
        this.currentRadiusCells = 0;
        this.deathSwallowPhase = 'closed';
      }
    }
  }

  /**
   * Death-screen mist. While the swallow runs, the normal field renders with
   * its (shrinking) vision hole around the body so the death effects stay
   * visible; once closed, the screen is only mist. An Interior death draws
   * the same field over the surface Room (GameOverRenderer puts it under the
   * PiP while the PiP holds), its hole at the door the player went in by
   * (_surfacePosition) — the outside shown after the hold still wears its mist.
   */
  renderMistDeath(ctx, game) {
    if (game.currentRoom?.zone !== 'gray') return;

    if (this.deathSwallowPhase === 'closed' || !this.deathSwallowPhase) {
      this.renderMistGameOver(ctx);
      return;
    }

    this.renderMist(ctx, game);
  }

  /**
   * Game-over backdrop: the mist outlives the walker. No proximity thinning —
   * the player is gone, so the field renders at full density over an opaque
   * veil ("only mist"). GameOverRenderer calls this before the death text.
   * Drift keeps animating via the update(dt) dispatch in updateGameOverState.
   */
  renderMistGameOver(ctx) {
    if (this.game.currentRoom?.zone !== 'gray') return;
    if (!this.mistField) this._buildMistField();
    const t = this.mistTime;

    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = ZONES.gray.environmentColors.background || '#050505';
    ctx.fillRect(0, 0, GRID.WIDTH, GRID.HEIGHT);

    prepareMoteFont(ctx);
    for (const m of this.mistField) {
      const { x: mx, y: my } = motePosition(m, t);
      ctx.globalAlpha = Math.min(0.95, ALPHA_FAR + moteShimmer(m, t));
      ctx.fillStyle = m.color;
      ctx.fillText('~', mx, my);
    }
    ctx.restore();
  }

  /**
   * Mist glyph field — surface Room scenery. ExploreRenderer draws it after
   * the surface's indicator passes (so the mist hangs in front of distant
   * enemies and exit letters) and before the Interior PiP: inside a hut,
   * dungeon or maze the mist stays outside, under the PiP panel, and never
   * over the interior. Gates internally: gray-zone room, surface plane only
   * (the cave fog owns plane 1 — the two can never double-apply).
   *
   * Every mote drifts on its own sinusoid; alpha falls toward ALPHA_NEAR
   * inside the vision radius (never fully transparent) and sits at ALPHA_FAR
   * beyond it. During the mist-out, a background veil ramps in underneath as
   * the radius closes, ending fully opaque for the cut to REST.
   */
  renderMist(ctx, game) {
    if (game.currentRoom?.zone !== 'gray' || !game.player) return;
    if ((game.player.plane ?? 0) !== 0) return;
    if (!this.mistField) this._buildMistField();

    const radius = this.currentRadiusCells * GRID.CELL_SIZE;
    const clearings = this._clearings(game, radius);
    const t = this.mistTime;
    const background = ZONES.gray.environmentColors.background || '#050505';

    // Gray Ascent mist exemption: plateau area is fog-free
    const ascentMist = game.currentRoom?.ascentMist;
    const plateauR = ascentMist?.mistExempt ? ascentMist.plateauRadius * GRID.CELL_SIZE : 0;
    const plateauCx = ascentMist?.mistExempt ? ascentMist.plateauCenterCol * GRID.CELL_SIZE + GRID.CELL_SIZE / 2 : 0;
    const plateauCy = ascentMist?.mistExempt ? ascentMist.plateauCenterRow * GRID.CELL_SIZE + GRID.CELL_SIZE / 2 : 0;

    ctx.save();

    // World-dimming veil (inverse of the glyph thinning), cell-quantized:
    // every grid cell takes a single 10%-step alpha from its center's
    // distance to the player — whole 16px blocks dim as units, so a wall
    // block at the vision edge is uniformly half-faded rather than sliced by
    // a per-pixel circle. No rendered radius, no light — just blocky falloff.
    // Cells are bucketed by alpha so each step is one batched fill.
    // Gray Ascent: skip veil over plateau area (fog-free zone).
    if (clearings.length > 0) {
      const CS = GRID.CELL_SIZE;
      const buckets = new Map(); // quantized alpha → flat [col,row,...] list
      for (let row = 0; row < GRID.ROWS; row++) {
        for (let col = 0; col < GRID.COLS; col++) {
          // Skip veil over Ascent plateau
          if (plateauR > 0) {
            const cellCx = col * CS + CS / 2;
            const cellCy = row * CS + CS / 2;
            if (Math.hypot(cellCx - plateauCx, cellCy - plateauCy) < plateauR) continue;
          }
          const tt = this._nearness(col * CS + CS / 2, row * CS + CS / 2, clearings);
          const a = Math.round(VEIL_MAX * tt * tt * 10) / 10;
          if (a < 0.1) continue;
          let cells = buckets.get(a);
          if (!cells) buckets.set(a, cells = []);
          cells.push(col, row);
        }
      }
      ctx.fillStyle = background;
      for (const [a, cells] of buckets) {
        ctx.globalAlpha = a;
        for (let i = 0; i < cells.length; i += 2) {
          ctx.fillRect(cells[i] * CS, cells[i + 1] * CS, CS, CS);
        }
      }
      ctx.globalAlpha = 1;
    }

    // Mist-out veil: the whole world fades out as the radius closes.
    if (this.mistOutActive) {
      const closed = 1 - this.currentRadiusCells / this.baseRadiusCells;
      ctx.globalAlpha = this.mistOutPhase === 'hold' ? 1 : Math.pow(Math.max(0, closed), 1.5);
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, GRID.WIDTH, GRID.HEIGHT);
      ctx.globalAlpha = 1;
    }

    prepareMoteFont(ctx);

    for (const m of this.mistField) {
      const { x: mx, y: my } = motePosition(m, t);

      // Skip mist motes that are within the Ascent plateau radius
      if (plateauR > 0) {
        const pDist = Math.hypot(mx - plateauCx, my - plateauCy);
        if (pDist < plateauR) continue;
      }

      // Proximity thinning: 0 at the player, 1 at/beyond the vision radius.
      const near = this._nearness(mx, my, clearings);
      let alpha = ALPHA_NEAR + (ALPHA_FAR - ALPHA_NEAR) * near * near
        + moteShimmer(m, t);

      ctx.globalAlpha = Math.min(0.95, Math.max(0.08, alpha));
      ctx.fillStyle = m.color;
      ctx.fillText('~', mx, my);
    }

    ctx.restore();
  }

  // Where the mist parts: around the player at the vision radius, or, in the
  // Mist Battle, around every Trine body and every part of the Grasp
  // (MistBattleSystem.mistClearings). Each is { x, y, r } in pixels; a
  // closed radius (r 0) parts nothing.
  _clearings(game, radius) {
    if (radius <= 0) return [];
    const scale = this.baseRadiusCells > 0 ? this.currentRadiusCells / this.baseRadiusCells : 0;
    const battle = game.mistBattleSystem?.mistClearings(radius, scale) ?? [];
    if (battle.length > 0) return battle;
    const at = this._surfacePosition(game);
    if (!at) return [];
    return [{ x: at.x + GRID.CELL_SIZE / 2, y: at.y + GRID.CELL_SIZE / 2, r: radius }];
  }

  // Where the player stands in the surface Room. Inside an Interior,
  // player.position is in the floor's own coordinates, so the mist (drawn
  // under the PiP, in Room coordinates) parts at the spot the player went in
  // from — the door they will come back out of. An Interior that keeps no
  // exit spot (the Aquifer, entered by the Whirlpool) parts nothing.
  _surfacePosition(game) {
    const p = game.player;
    if (!isInteriorActive(game)) return p.position;
    const exitSpot = { hut: p.hutExitPosition, dungeon: p.dungeonExitPosition, maze: p.mazeExitPosition };
    return exitSpot[p._activeInteriorKind] ?? null;
  }

  // 0 at the heart of the nearest clearing, 1 at or beyond every clearing's edge.
  _nearness(x, y, clearings) {
    let near = 1;
    for (const c of clearings) {
      const n = Math.hypot(x - c.x, y - c.y) / c.r;
      if (n < near) near = n;
    }
    return near;
  }
}
