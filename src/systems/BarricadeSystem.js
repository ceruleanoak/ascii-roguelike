import { GRID, ROOM_TYPES } from '../game/GameConfig.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import { BARRICADE_FAMILIES, FAMILY_BY_COLOR } from '../data/barricades.js';
import { tickTriggers, setTriggerVisual, readTrigger, overlapsCell } from './triggerMachine.js';
import { isExitLetterTile } from './ExitSystem.js';
import { createBurstParticles } from './WorldEffectsSystem.js';
import { isCellProtected } from './roomFeatures.js';
import { isUndergroundClearing, isRampClearance } from './undergroundLayout.js';
import { createPushRock } from './PushRock.js';
import { createWatcherEye, eyeClouds } from './WatcherEye.js';
import { markDeepLava } from './DeepLava.js';

// Barricades stay out of the first two depths of a zone: the shape has to be
// met somewhere it can be answered, and a run two rooms deep is still finding
// its first weapon.
const ORGANIC_MIN_DEPTH = 3;

// Per room, per eligible exit set — often enough to read as a rule of the
// world, rare enough that meeting one is still an event.
const ORGANIC_CHANCE = 0.25;

// Directions a Barricade can be raised across. South is the way back to REST
// and is never gated; a run always keeps its retreat.
const BARRICADEABLE = ['north', 'east', 'west'];

// Insisting on one direction is what the world answers. The first traversal is
// a choice and stays unanswered; the second is insistence, and the room it
// lands in raises a Barricade across that same way out. Turning aside starts
// the count over — the streak is about one direction, not about depth.
const INSISTENCE_TO_BARRICADE = 2;

// The Race Flag lands at random among this many of the open cells farthest from
// the player, so it can't be waited at and its corner can't be learned.
const FLAG_CELL_POOL = 12;
// How many cells of walk nearer the player the Race Flag lands than the farthest open cell.
const FLAG_CLOSER_CELLS = 3;

/**
 * BarricadeSystem — raises and owns Barricades: the things stamped across an
 * exit lane that ask what the run is carrying and answer by opening or not.
 *
 * Lifted out of ThreeRoomSystem, which raised the only two that existed and
 * said in its own comment that a second caller was the trigger to give the
 * shape a system. It named specific materials for specific norths; that
 * hardcoding is gone. What raises a Barricade now is insistence in any
 * direction, and what it raises is whatever the exit's colour asks for.
 *
 * ThreeRoomSystem still owns the north streak, because the source room is its
 * business; the insistence counted here is a separate, general thing and knows
 * nothing about the Three.
 *
 * Barricade state lives on `room.barricade`, never on `game`: it dies with the
 * room, so there is no run-scoped field for a reset path to forget. The one
 * exception is the insistence count below, which is about the run rather than
 * any room — it is cleared by hardReset() on death and title.
 */
export class BarricadeSystem {
  constructor(game) {
    this.game = game;
    // How many times in a row the run has left by the same way out. Run-scoped;
    // see hardReset().
    this._insisted = { direction: null, count: 0 };
  }

  /**
   * Record an Explore traversal. Called from main.js for every north, east and
   * west exit taken — dispatch only; what the count means is this system's.
   *
   * South is deliberately not recorded and does not break the count: it is the
   * trip home to REST, not a turn aside, and a run that restocks and comes back
   * has not stopped insisting (same reading as the north streak's).
   */
  recordTraversal(direction) {
    if (!BARRICADEABLE.includes(direction)) return;
    this._insisted.count = (direction === this._insisted.direction)
      ? this._insisted.count + 1
      : 1;
    this._insisted.direction = direction;
  }

  /** Full run-scoped reset — death/title. Insistence dies with the run. */
  hardReset() {
    this._insisted = { direction: null, count: 0 };
  }

  /**
   * The direction the run has insisted on hard enough to be answered, or null.
   * True from the second traversal onward: once a way out has earned a
   * Barricade, every further room reached that same way raises one too.
   */
  _insistedDirection() {
    return this._insisted.count >= INSISTENCE_TO_BARRICADE ? this._insisted.direction : null;
  }

  /**
   * Raise a Barricade in a freshly generated room, if anything asks for one.
   * Called unconditionally from enterExploreState for every room the world
   * builds, so the call site stays free of the conditions; everything that
   * decides whether to place anything is here.
   *
   * A Cursed run is never barricaded. Insistence still counts there, but the
   * world has stopped answering it — asking for a tool to open a door that no
   * longer leads anywhere would be a cruelty with nothing on the far side.
   */
  raiseForRoom(room) {
    const { game } = this;
    if (!room) return;
    room.barricade = null;
    if (game?.cursedRun) return;

    // A Ridge is already a gate, and it is the only one this room is making.
    // Its north lane is the far lip of the ravine — a plug raised there would
    // stand out over the painted drop with nothing to stand on, and the room
    // has stripped its own combat out (noCombat) precisely because crossing is
    // the whole ask. Whatever the run is carrying, the bridge is the answer.
    if (room.type === ROOM_TYPES.RIDGE) return;

    // A cave without Exit Clearings (the Bat Belfry, a Sinkhole cave) has no
    // surface floor mapped out for a plug to stand on. The U room has: there
    // _isStructureCell keeps a Barricade inside its clearings.
    if (room.underground && !room.underground.clearingKeys) return;

    // An insisted direction takes that exit and outranks any roll: a way out
    // the run keeps choosing is answered whether or not the room felt like it.
    // It outranks ORGANIC_MIN_DEPTH too — that floor exists so an unearned
    // Barricade never lands on a run still finding its first weapon, and a
    // Barricade the player walked into twice on purpose is not unearned.
    const insisted = this._insistedDirection();
    const direction = insisted || this._rollDirection(room);
    if (!direction) return;

    const exit = room.exits?.[direction];
    if (!this._isBarricadeable(exit)) return;

    // The exit letter's colour picks the family; the family picks the
    // Barricade. A colour with no family (gray, blue) raises nothing at all —
    // insistence included. What the world asks for is
    // the colour's question, and a colour with no question stays silent rather
    // than borrowing another one's.
    const descriptor = this._pickFromFamily(exit.color, room, direction);
    if (!descriptor) return;

    this._raise(room, direction, descriptor);
  }

  // Nothing to barricade without a way out in that direction. Never the gray
  // zone's own '3' exit: that is the inevitable path, and it stays inevitable.
  _isBarricadeable(exit) {
    return !!exit?.letter && !exit.threeRoom;
  }

  // The unearned Barricade: one roll for the room, then one of its eligible
  // exits at random — so a room never raises two, and which way is blocked is
  // not something the player can predict from the letter alone.
  _rollDirection(room) {
    const { game } = this;
    if ((game?.getCurrentZoneDepth?.() ?? 0) < ORGANIC_MIN_DEPTH) return null;
    if (Math.random() >= ORGANIC_CHANCE) return null;
    const open = BARRICADEABLE.filter(dir => this._isBarricadeable(room.exits?.[dir]));
    if (open.length === 0) return null;
    return open[Math.floor(Math.random() * open.length)];
  }

  // Only a member whose whole layout fits the room is eligible. The long
  // layouts (the Boomerang Lock's switches run eight cells deep) reach well
  // into the room, and a room built around a structure — the Maze shell, a
  // hut — has no floor there to stand a fixture on. Stamping anyway used to
  // clear the structure's own glyphs out from under a switch that then sat
  // inside a wall. A family with no member that fits raises nothing here:
  // what the room can't hold, it doesn't ask.
  _pickFromFamily(color, room, direction) {
    const family = BARRICADE_FAMILIES[FAMILY_BY_COLOR[color]];
    if (!family?.length) return null;
    const fitting = family.filter(d => this._fits(room, direction, d));
    if (fitting.length === 0) return null;
    return fitting[Math.floor(Math.random() * fitting.length)];
  }

  // Every cell the descriptor would claim — plug footprint, fixtures, decoys
  // and poles — lies on open floor.
  _fits(room, direction, descriptor) {
    const cells = [
      ...laneFootprint(direction, descriptor.deep, descriptor.spread),
      ...[...(descriptor.triggers || []), ...(descriptor.decoys || []), ...(descriptor.poles || []),
          ...(descriptor.rollables || [])]
        .map(spec => laneCell(direction, spec.depth, spec.across))
    ];
    // A Foot Race needs a run. The Race Flag lands on the floor walked from the
    // player, and in an Underground that floor is one Exit Clearing: a few cells
    // of finish line, a race that asks nothing.
    if (descriptor.shape === 'footrace' && room.underground?.clearingKeys) return false;
    return cells.every(({ col, row }) => !this._isStructureCell(room, col, row));
  }

  // A cell that belongs to something built into the room rather than
  // scattered across it: off the grid, walled in the collision map, inside a
  // structure's protected region, or holding one of its structural objects.
  // Scatter (grass, rocks, bushes) doesn't count — _clearCell sweeps that.
  //
  // In the Underground the surface floor is only its Exit Clearings: every
  // other cell is obsidian over the cave, and a Barricade is a plane-0 thing.
  // Inside a clearing, the Ramp, its caps and the row it is taken from stay
  // clear, so a plug or a fixture never shuts the way down.
  _isStructureCell(room, col, row) {
    if (col < 0 || col >= GRID.COLS || row < 0 || row >= GRID.ROWS) return true;
    const underground = room.underground;
    if (underground?.clearingKeys &&
        (!isUndergroundClearing(underground, col, row) || isRampClearance(underground, col, row))) return true;
    if (room.collisionMap?.[row]?.[col]) return true;
    if (isCellProtected(room, col, row)) return true;
    const cs = GRID.CELL_SIZE;
    return (room.backgroundObjects || []).some(o =>
      o.structural &&
      Math.floor(o.position.x / cs) === col &&
      Math.floor(o.position.y / cs) === row);
  }

  // Stamp a descriptor across one exit lane and record it on the room. The whole
  // footprint is cleared, the notch included: the plug does not stand on the
  // letter's tile, but nothing generation scattered there gets to stand on it
  // either, so a barricaded lane always reads its letter.
  _raise(room, direction, descriptor) {
    const objects = [];
    for (const { col, row } of laneFootprint(direction, descriptor.deep, descriptor.spread)) {
      this._clearCell(room, col, row);
      if (isExitLetterTile(col, row)) continue;
      const obj = this._buildPlug(descriptor, col, row);
      room.backgroundObjects.push(obj);
      objects.push(obj);
    }
    // A hazard plug is a lava body like any other: its heart runs deep.
    if (descriptor.shape === 'hazard') markDeepLava(room.backgroundObjects);
    room.barricade = {
      id: descriptor.id,
      shape: descriptor.shape,
      direction,
      objects,
      triggers: [],
      poles: [],
      // Only a 'circuit' Barricade uses this; declared here so every Barricade
      // record has the same shape whatever raised it.
      liveColor: descriptor.liveColor || null,
      // 'circuit' only: an electric hit landed on the dead pole (receiveCurrent).
      poleStruck: false,
      // 'footrace' only: the Race Button, the standing Race Flag, the seconds
      // left to reach it, and the px/s that sets those seconds.
      button: null,
      flag: null,
      raceTimer: 0,
      clearSpeed: descriptor.clearSpeed || 0,
      cleared: false
    };
    if (descriptor.shape === 'trigger') this._placeTriggers(room, direction, descriptor);
    if (descriptor.shape === 'circuit') this._placePoles(room, direction, descriptor);
    if (descriptor.shape === 'footrace') this._placeRaceButton(room, direction);
    if (descriptor.rollables) this._placeRollables(room, direction, descriptor);
  }

  // The plug itself. A 'material' plug is ordinary breakable Background
  // Objects, so the tool that opens it is whatever InteractionSystem's smash
  // rules already say breaks that material, and breaking them IS the clearing.
  // A 'trigger' plug is a Barricade Wall tinted its family's colour — a solid
  // block, the same thing the room's perimeter is drawn as, because no tool
  // touches it and the room in front of it is where the answer is.
  _buildPlug(descriptor, col, row) {
    const cs = GRID.CELL_SIZE;
    // A 'hazard' plug does not block the lane at all — it is terrain laid
    // across it, and the cost of crossing is the damage. Nothing lifts it; the
    // answer is a state the player arrives already carrying.
    if (descriptor.shape === 'hazard') {
      const obj = BackgroundObject.createVariant(descriptor.typeId, col * cs, row * cs);
      obj.structural = true;
      return obj;
    }
    if (descriptor.shape === 'trigger' || descriptor.shape === 'circuit' || descriptor.shape === 'footrace') {
      const obj = BackgroundObject.createVariant('barricade_wall', col * cs, row * cs);
      obj.color = descriptor.plugColor;
      obj.animationColor = descriptor.plugColor;
      obj.structural = true;
      return obj;
    }
    const obj = descriptor.typeId
      ? BackgroundObject.createVariant(descriptor.typeId, col * cs, row * cs)
      : new BackgroundObject(descriptor.char, col * cs, row * cs);
    // Part of a placed structure, not scatter — the same exemption the hut
    // walls and the Graveyard Divider carry, so roomFeatures' stray-object
    // sweep leaves it alone.
    obj.structural = true;
    return obj;
  }

  // Scatter a trigger Barricade's fixtures into the room in front of its plug.
  // A concealed fixture is not built yet — only its cover is, carrying the flag
  // that routes the uncovering back here (see revealTrigger).
  _placeTriggers(room, direction, descriptor) {
    for (const spec of descriptor.triggers) {
      const { col, row } = laneCell(direction, spec.depth, spec.across);
      this._clearCell(room, col, row);
      if (spec.conceal === 'grass') {
        this._buildCover(room, spec, col, row);
        continue;
      }
      if (spec.kind === 'push') {
        const rock = createPushRock(col, row);
        room.backgroundObjects.push(rock);
        room.barricade.triggers.push(rock);
        continue;
      }
      if (spec.kind === 'eye') {
        const eye = createWatcherEye(col, row);
        room.backgroundObjects.push(eye);
        room.barricade.triggers.push(eye);
        continue;
      }
      this._buildTrigger(room, spec, col, row);
    }
    // The decoys go down last and are the same object minus the fixture, so a
    // concealed layout reads as a stand of grass rather than as one tile with
    // something obviously under it. A layout whose fixture is itself the
    // disguise (a Push Rock) names its look-alike with `decoyTypeId` instead.
    for (const spec of descriptor.decoys || []) {
      const { col, row } = laneCell(direction, spec.depth, spec.across);
      this._clearCell(room, col, row);
      if (descriptor.decoyTypeId) {
        this._buildDecoy(room, descriptor.decoyTypeId, col, row);
      } else {
        this._buildCover(room, null, col, row);
      }
    }
  }

  // The rocks a Rubble Wall plug is answered with, staged in the lane in front
  // of it. Cavern Rocks like any other, except they are left non-structural:
  // that is the one thing that lets the Onyx Hammer knock them loose
  // (BoulderSystem.isHammerRollable). Raising runs after generation's stray
  // sweep, so nothing comes along afterwards to clear them away.
  _placeRollables(room, direction, descriptor) {
    const cs = GRID.CELL_SIZE;
    for (const spec of descriptor.rollables) {
      const { col, row } = laneCell(direction, spec.depth, spec.across);
      this._clearCell(room, col, row);
      room.backgroundObjects.push(BackgroundObject.createVariant('cavern_rock', col * cs, row * cs));
    }
  }

  // A look-alike that is only ever scenery — for a Push Rock, the Cavern Rocks
  // it hides among.
  _buildDecoy(room, typeId, col, row) {
    const cs = GRID.CELL_SIZE;
    const decoy = BackgroundObject.createVariant(typeId, col * cs, row * cs);
    decoy.structural = true;
    room.backgroundObjects.push(decoy);
    return decoy;
  }

  // A concealing cover: the tile a fixture hides under, and — with `spec` null —
  // the identical tile hiding nothing. Only `barricadeTrigger` tells them apart,
  // and only InteractionSystem's cut ever asks.
  _buildCover(room, spec, col, row) {
    const cs = GRID.CELL_SIZE;
    const cover = new BackgroundObject('|', col * cs, row * cs);
    cover.structural = true;
    if (spec) cover.barricadeTrigger = spec;
    room.backgroundObjects.push(cover);
    return cover;
  }

  // A trigger fixture, built to the same contract as a dungeon Puzzle Room's:
  // a switch is a puzzleSignal object (struck without being destroyed, pulsing
  // glitterHit) and carries `kind = 'switch'`, which is also what makes a
  // thrown boomerang chain between them; a panel is inert scenery that reads
  // occupancy. triggerMachine drives both from there.
  _buildTrigger(room, spec, col, row) {
    const cs = GRID.CELL_SIZE;
    const isSwitch = spec.kind === 'switch';
    const obj = new BackgroundObject(isSwitch ? '○' : '▭', col * cs, row * cs);
    obj.kind = spec.kind;
    setTriggerVisual(obj, false);
    if (isSwitch) {
      obj.puzzleSignal = true;
      obj.indestructible = false;
      obj.hp = 1;
      obj.maxHp = 1;
    }
    obj.structural = true;
    obj.activation = spec.activation;
    obj.neutralizeSeconds = spec.neutralizeSeconds;
    obj.active = false;
    obj._timer = 0;
    obj.pulseTimer = 0;
    room.backgroundObjects.push(obj);
    room.barricade.triggers.push(obj);
    return obj;
  }

  // The Race Button replaces the block in the middle of the plug's face, where
  // the lane meets it. It stays part of the plug: as solid as the block it
  // replaced, and lifted with the rest. kind 'switch' is what lets the
  // triggerMachine read its strikes and a boomerang bounce off it.
  _placeRaceButton(room, direction) {
    const barricade = room.barricade;
    const cs = GRID.CELL_SIZE;
    const { col, row } = laneCell(direction, 2, 0);
    this._clearCell(room, col, row);
    const button = BackgroundObject.createVariant('race_button', col * cs, row * cs);
    button.kind = 'switch';
    button.puzzleSignal = true;
    button.structural = true;
    setTriggerVisual(button, false);
    barricade.objects = barricade.objects.filter(o => room.backgroundObjects.includes(o));
    barricade.objects.push(button);
    barricade.button = button;
    room.backgroundObjects.push(button);
  }

  // A strike on the Race Button starts the race. While one runs, further strikes
  // are spent on nothing: the clock is not restarted by pressing again.
  _tickRace(room, barricade, deltaTime) {
    const player = this.game.player;
    const struck = readTrigger(barricade.button, deltaTime, player);
    if (!barricade.flag) {
      if (struck) this._raiseFlag(room, barricade);
      return;
    }
    if (overlapsCell(player, barricade.flag.position.x, barricade.flag.position.y)) {
      this._lowerFlag(room, barricade);
      this._lift(room, barricade);
      return;
    }
    barricade.raceTimer -= deltaTime;
    if (barricade.raceTimer <= 0) this._lowerFlag(room, barricade);
  }

  _raiseFlag(room, barricade) {
    const cs = GRID.CELL_SIZE;
    const player = this.game.player;
    const { col, row, dist } = this._pickFlagCell(room);
    const flag = BackgroundObject.createVariant('race_flag', col * cs, row * cs);
    flag.structural = true;
    room.backgroundObjects.push(flag);
    barricade.flag = flag;
    barricade.raceTimer = dist / barricade.clearSpeed;
    setTriggerVisual(barricade.button, true);
    createBurstParticles(this.game, this.game.particles, player.position.x + cs / 2, player.position.y + cs / 2, 4, flag.color);
    this.game.renderer?.markBackgroundDirty?.();
  }

  _lowerFlag(room, barricade) {
    const objs = room.backgroundObjects;
    const i = objs.indexOf(barricade.flag);
    if (i !== -1) objs.splice(i, 1);
    barricade.flag = null;
    setTriggerVisual(barricade.button, false);
    this.game.renderer?.markBackgroundDirty?.();
  }

  // Measured from the player rather than the button, so a shot from across the
  // room doesn't stand them beside the finish. Walks the floor from the player's
  // cell, so the flag is never behind a wall, then takes the far end of it.
  // Falls back to any floor reached if every far cell holds something. The
  // distance returned is the walk, not the straight line: the race clock
  // (_raiseFlag) runs against the way the player has to go.
  _pickFlagCell(room) {
    const cs = GRID.CELL_SIZE;
    const player = this.game.player;
    const px = player.position.x + cs / 2;
    const py = player.position.y + cs / 2;
    const start = { col: Math.floor(px / cs), row: Math.floor(py / cs) };
    const occupied = new Set();
    const solid = new Set();
    for (const o of room.backgroundObjects || []) {
      const key = `${Math.floor(o.position.x / cs)},${Math.floor(o.position.y / cs)}`;
      occupied.add(key);
      if (o.data?.solid || o.data?.bulletInteraction === 'block') solid.add(key);
    }
    // Cell -> steps walked from the player's cell.
    const walked = new Map([[`${start.col},${start.row}`, 0]]);
    const queue = [start];
    for (let i = 0; i < queue.length; i++) {
      const { col, row } = queue[i];
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const next = { col: col + dc, row: row + dr };
        const key = `${next.col},${next.row}`;
        // Border cells are skipped along with the walls: an exit gap is floor
        // the collision map leaves open, and the room's way out is no finish.
        const onBorder = next.col < 1 || next.row < 1 || next.col > GRID.COLS - 2 || next.row > GRID.ROWS - 2;
        if (onBorder || walked.has(key) || solid.has(key) || this._isStructureCell(room, next.col, next.row)) continue;
        walked.set(key, walked.get(`${col},${row}`) + 1);
        queue.push(next);
      }
    }
    const measured = queue.map(({ col, row }) => ({
      col, row, dist: walked.get(`${col},${row}`) * cs
    }));
    const empty = measured.filter(c => !occupied.has(`${c.col},${c.row}`) && !isExitLetterTile(c.col, c.row));
    const pool = (empty.length > 0 ? empty : measured);
    // The landing reach stops FLAG_CLOSER_CELLS short of the farthest open cell,
    // so the finish sits that much nearer the player (and the race that much shorter).
    const farthest = Math.max(...pool.map(c => c.dist));
    const reach = pool.filter(c => c.dist <= farthest - FLAG_CLOSER_CELLS * cs);
    const far = (reach.length > 0 ? reach : pool).sort((a, b) => b.dist - a.dist);
    return far[Math.floor(Math.random() * Math.min(FLAG_CELL_POOL, far.length))];
  }

  /**
   * Stand a circuit Barricade's two poles out past either edge of its plug, one
   * of them already live. Which one is live is recorded on the Barricade rather
   * than flagged on the object: the pole is ordinary scenery that a wire may
   * bite, and the circuit is the Barricade's business, not the pole's.
   */
  _placePoles(room, direction, descriptor) {
    const cs = GRID.CELL_SIZE;
    const barricade = room.barricade;
    for (let i = 0; i < descriptor.poles.length; i++) {
      const spec = descriptor.poles[i];
      const { col, row } = laneCell(direction, spec.depth, spec.across);
      this._clearCell(room, col, row);
      const pole = BackgroundObject.createVariant('electric_pole', col * cs, row * cs);
      pole.structural = true;
      // A real conductor, so a lightning strike nearby charges it
      // (StormAscentSystem.chargeNearby reads `conductive`).
      pole.conductive = true;
      if (i === 0) {
        pole.color = descriptor.liveColor;
        pole.animationColor = descriptor.liveColor;
      }
      room.backgroundObjects.push(pole);
      barricade.poles.push(pole);
    }
  }

  /**
   * Has current reached the dead pole? Any route counts: a tripline strung
   * between the two poles, or electricity arriving at the dead pole itself —
   * an electric weapon or shot striking it, a lightning charge, electrified
   * water or slime trail touching it, or a body carrying current against it.
   */
  _circuitClosed(room, barricade) {
    const [a, b] = barricade.poles || [];
    if (!a || !b) return false;
    return this._triplineBetween(room, a, b) || this._poleEnergized(barricade, b);
  }

  /**
   * Has a tripline been strung between the two poles? Measured geometrically
   * rather than by asking the wire what it bit: an end anchored onto a pole
   * records that pole's exact centre, and an end thrown against one comes to
   * rest beside it, so one cell of tolerance accepts both ways of placing a
   * wire. The wire's own type is deliberately not checked — the live pole
   * runs its current down any line.
   */
  _triplineBetween(room, a, b) {
    const reach = GRID.CELL_SIZE;
    const at = (x, y, pole) =>
      Math.hypot(x - (pole.position.x + GRID.CELL_SIZE / 2),
                 y - (pole.position.y + GRID.CELL_SIZE / 2)) <= reach;
    for (const seg of room.triplines || []) {
      const oneWay = at(seg.x1, seg.y1, a) && at(seg.x2, seg.y2, b);
      const other  = at(seg.x1, seg.y1, b) && at(seg.x2, seg.y2, a);
      if (oneWay || other) return true;
    }
    return false;
  }

  /** Is electricity arriving at the dead pole by any route but a tripline? */
  _poleEnergized(barricade, pole) {
    if (barricade.poleStruck || pole.charged) return true;
    const C = GRID.CELL_SIZE;
    const cx = pole.position.x + C / 2;
    const cy = pole.position.y + C / 2;
    // Electrified water or slime in the pole's own cell or touching it.
    const es = this.game.electricitySystem;
    if (es) {
      for (const [dx, dy] of [[0, 0], [C, 0], [-C, 0], [0, C], [0, -C]]) {
        if (es.isLiveAt(cx + dx, cy + dy, 0, C / 2)) return true;
      }
    }
    // A body carrying current against it: the same carriers ElectricitySystem
    // treats as live (zap pip 2+, or electric affinity).
    const bodies = [...(this.game._activeEnemies?.() ?? []), this.game.player];
    for (const e of bodies) {
      if (!e || e.isDying || e.hp <= 0) continue;
      const zap = e.statusEffects?.zap;
      const live = (zap?.active && zap.stacks >= 2) || e.data?.affinities?.includes('electric');
      if (!live) continue;
      if (Math.hypot(e.position.x + C / 2 - cx, e.position.y + C / 2 - cy) <= C * 1.3) return true;
    }
    return false;
  }

  /**
   * An electric weapon or shot struck a conductor (ElectricConduction). If it
   * was this room's dead circuit pole, the current has reached it.
   */
  receiveCurrent(obj) {
    const barricade = this.game?.currentRoom?.barricade;
    if (barricade?.shape !== 'circuit' || barricade.cleared) return;
    if (obj === barricade.poles?.[1]) barricade.poleStruck = true;
  }

  /**
   * A concealed fixture's cover has been removed — build the fixture in its
   * place. Called from InteractionSystem's grass-cut resolution, the same route
   * the χ grass reveal takes.
   */
  revealTrigger(cover) {
    const room = this.game?.currentRoom;
    if (!room?.barricade || room.barricade.cleared) return;
    const cs = GRID.CELL_SIZE;
    const col = Math.floor(cover.position.x / cs);
    const row = Math.floor(cover.position.y / cs);
    const obj = this._buildTrigger(room, cover.barricadeTrigger, col, row);
    obj.spawnImmunityTimer = 1.0;
    this.game.renderer?.markBackgroundDirty?.();
  }

  /**
   * Poll the current room's Barricade. Only a 'trigger' Barricade has anything
   * to poll — a material plug is answered by breaking it, which needs no ticker.
   *
   * rest-parity: absent because Barricades only exist across Explore-room exit
   * lanes; REST has no exits to gate.
   */
  update(deltaTime) {
    const room = this.game?.currentRoom;
    const barricade = room?.barricade;
    if (!barricade || barricade.cleared) return;
    if (barricade.shape === 'footrace') {
      this._tickRace(room, barricade, deltaTime);
      return;
    }
    if (barricade.shape === 'trigger') {
      const world = {
        collisionMap: room.collisionMap,
        backgroundObjects: room.backgroundObjects,
        isReserved: isExitLetterTile,
        onMove: () => this.game.renderer?.markBackgroundDirty?.(),
        clouds: eyeClouds(this.game)
      };
      if (tickTriggers(barricade.triggers, deltaTime, this.game.player, this.game.companionSystem.companions(), world)) {
        this._lift(room, barricade);
      }
      return;
    }
    if (barricade.shape === 'circuit' && this._circuitClosed(room, barricade)) {
      // The dead pole comes up live as the current reaches it — the one beat of
      // feedback that says the current, not the wall, was the thing that mattered.
      for (const pole of barricade.poles) {
        pole.color = barricade.liveColor;
        pole.animationColor = barricade.liveColor;
      }
      this._lift(room, barricade);
    }
  }

  /**
   * A room's north exit can be retrofitted into a forced boss/miniboss 'B'
   * gate (ExitSystem's pre-boss gate, ZoneSystem's pre-miniboss gate) well
   * after the room was generated — and raiseForRoom runs at generation time,
   * before either gate exists to consult, so a Barricade can already be
   * standing across that same lane when the retrofit lands (bug #298). The
   * letter change already told the player this direction is now the only one
   * and always was going to be; a plug the run has no more chances to answer
   * would make that a lie. Call this right after the exit mutation.
   */
  /**
   * Does a Barricade still stand across `direction`'s lane? `cleared` alone
   * can't answer it: a material plug is cleared by breaking its blocks one at
   * a time and never flips the flag, and a hazard plug (the lava moat) never
   * lifts at all — so the question is whether any piece of the plug is still
   * in the room. Passive and solid plugs both count as standing.
   *
   * @param {object} room
   * @param {'north'|'east'|'west'|'south'} direction
   * @returns {boolean}
   */
  standsAcross(room, direction) {
    const barricade = room?.barricade;
    if (!barricade || barricade.cleared || barricade.direction !== direction) return false;
    const objs = room.backgroundObjects || [];
    return barricade.objects.some(plug => objs.includes(plug));
  }

  /**
   * A rolling rock ran into a Rubble Wall (BoulderSystem._strikeFixtures), or
   * a Punch landed on a Brick Wall (PunchSystem._land). If the block is part of
   * this room's plug, the whole plug comes down. A Punch on a Race Button is a
   * press like any other strike, not a blow to the plug.
   */
  strikePlug(obj) {
    const room = this.game?.currentRoom;
    const barricade = room?.barricade;
    if (!barricade || barricade.cleared || !barricade.objects.includes(obj)) return;
    if (obj === barricade.button) {
      obj.takeDamage(1);
      return;
    }
    this._lift(room, barricade);
  }

  liftForGate(room) {
    const barricade = room?.barricade;
    if (!barricade || barricade.cleared || barricade.direction !== 'north') return;
    this._lift(room, barricade);
  }

  // The plug gives way. Objects are spliced out in place rather than filtered
  // into a new array, for the same aliasing reason _clearCell is.
  _lift(room, barricade) {
    const { game } = this;
    const objs = room.backgroundObjects || [];
    for (const plug of barricade.objects) {
      const i = objs.indexOf(plug);
      if (i !== -1) objs.splice(i, 1);
      createBurstParticles(
        game, game.particles,
        plug.position.x + GRID.CELL_SIZE / 2,
        plug.position.y + GRID.CELL_SIZE / 2,
        4, plug.color
      );
    }
    barricade.cleared = true;
    game.audioSystem?.playSFX?.('barricade_lift');
    game.renderer?.markBackgroundDirty?.();
  }

  /**
   * Whatever generation already left in a Barricade cell gives way to it.
   * Spliced in place rather than filtered into a new array, because the room's
   * list is aliased onto the surface mirror once the swap lands.
   */
  _clearCell(room, col, row) {
    const cs = GRID.CELL_SIZE;
    const objs = room.backgroundObjects || [];
    for (let i = objs.length - 1; i >= 0; i--) {
      const o = objs[i];
      if (Math.floor(o.position.x / cs) === col && Math.floor(o.position.y / cs) === row) {
        objs.splice(i, 1);
      }
    }
  }
}

/**
 * The footprint: two cells deep into the room, three cells wide across the
 * lane, centred on the exit gap — minus the exit letter's own tile, which is
 * restricted and belongs to the letter (ExitSystem.isExitLetterTile). The
 * letter is the only thing the room says about where that way out leads, and a
 * Barricade that covered it would be refusing to answer a question it had also
 * hidden.
 *
 * Notching that one cell costs nothing, because the lane is sealed in front of
 * it and beside it: the depth-2 row closes the way in, and the depth-1
 * shoulders close the way around. What is left on the letter tile is a pocket
 * with no approach, so the letter stays readable and the exit stays shut.
 *
 * That argument only holds for a plug at least 2 deep — a 1-deep plug notched
 * this way is a doorway — so `deep` is floored at 2 rather than trusted. The
 * width matters for the same reason the depth does: plug materials tend to
 * carry narrow hitboxes (a round rock; a tree's trunk), so a lone cell would
 * leave room to slide past one and still read as standing in the gap (see
 * ExitSystem.isPressingIntoExitGap, which only asks that the player's box
 * overlap the lane at all).
 */
export function laneCells(direction, deep = 2, spread = 1) {
  return laneFootprint(direction, deep, spread)
    .filter(({ col, row }) => !isExitLetterTile(col, row));
}

/**
 * The same block before the notch is cut — every cell the Barricade claims,
 * whether or not it builds there. What the plug fills and what the plug clears
 * are different sets by exactly one tile, and _raise needs both.
 */
export function laneFootprint(direction, deep = 2, spread = 1) {
  const cells = [];
  const reach = Math.max(2, deep);
  for (let depth = 1; depth <= reach; depth++) {
    for (let across = -spread; across <= spread; across++) {
      cells.push(laneCell(direction, depth, across));
    }
  }
  return cells;
}

/**
 * One cell in an exit's own frame of reference, so a Barricade layout can be
 * authored once and raised across any exit. `depth` counts cells inward from
 * the wall the exit is in (1 = the row/column the exit letter sits on);
 * `across` counts sideways from the exit's own column/row, negative one way and
 * positive the other. Which real compass direction "positive across" points is
 * deliberately not fixed — a layout is a shape, and its mirror is the same ask.
 */
export function laneCell(direction, depth, across) {
  const centerX = Math.floor(GRID.COLS / 2);
  const centerY = Math.floor(GRID.ROWS / 2);
  switch (direction) {
    case 'north': return { col: centerX + across, row: depth };
    case 'south': return { col: centerX + across, row: GRID.ROWS - 1 - depth };
    case 'west':  return { col: depth,                row: centerY + across };
    case 'east':  return { col: GRID.COLS - 1 - depth, row: centerY + across };
    default:      return { col: centerX, row: depth };
  }
}
