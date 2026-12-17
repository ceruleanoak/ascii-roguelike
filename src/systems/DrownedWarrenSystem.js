import { GRID } from '../game/GameConfig.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import { Ingredient } from '../entities/Ingredient.js';
import { GrumblingGoblin } from '../entities/GrumblingGoblin.js';
import { generateWarrenLayout, WATER, DRY } from './drownedWarrenLayout.js';
import { rollContents } from './SunkenGlintSystem.js';
import { PLANE_SURFACE } from './PlaneSystem.js';

/**
 * DrownedWarrenSystem: the Sounding in a green Lake and the Drowned Warren
 * beneath it.
 *
 * Every green water Lake has one Sounding, a deep tile a bubble rises from
 * now and then (seedSounding). Nothing else marks it. SPACE there, as a Frog
 * or wearing Flippers, dives into the Drowned Warren: a flooded cave network
 * shaped like an uneven starfish (drownedWarrenLayout.js). All of its water
 * is deep. Arms end either flooded, with a sea find lying at the end, or in
 * a Dry Pocket. The Dry Pockets hold, one each and never twice:
 *   - the Note from Thomas, in the first Warren of the run (`game.warrenNoteLaid`);
 *     SPACE beside it reads it in the DialogueBox. A Frog can't read.
 *   - a coin cache, like the Cavern goblin's gift.
 *   - the Grumbling Goblin, who takes a Fish for coins.
 * SPACE back on the surfacing point (the hub's middle) returns the player to
 * the Sounding.
 *
 * The Warren is an Interior (kind 'warren', a Freeze layer like the Aquifer):
 * built on first dive and cached on `room.warren`, so it lasts as long as the
 * Lake does. Loot left lying on its floor is abandoned on the way up, as in a
 * hut.
 */
const CS = GRID.CELL_SIZE;

const NOTE_TEXT = "From Thomas: Finding the X isn't enough. Like all things; you must find three.";
const NOTE_CHAR = '⎘';
const NOTE_COLOR = '#d8d0b0';
const WARREN_WATER_COLOR = '#24489a';
const DRY_COLOR = '#7a6a50';
const CAVE_FOG_RADIUS = 5;
// The coin cache: the same 2-5 coins the Cavern goblin hands over.
const CACHE_COINS = { min: 2, max: 5 };
// SPACE reach for the Sounding, the surfacing point and the Note.
const REACH = CS * 0.9;
const NOTE_REACH = CS * 1.5;
// The Sounding's bubble: one every few seconds, rising and gone. ASCII, per
// the particle encoding rule.
const BUBBLE_GAP = { min: 2.5, max: 4.5 };
const BUBBLE_COLOR = '#9fd6ff';

/**
 * Pick the Sounding in a freshly stamped green water Lake: a deep tile that
 * isn't the Sunken Glint's. Called by roomFeatures.generateLakeTerrain.
 */
export function seedSounding(room) {
  if (room.zone !== 'green') return;
  const deep = room.backgroundObjects.filter(o => o.deepWater && !o.destroyed && !o.sunkenGlint);
  if (!deep.length) return;
  const tile = deep[Math.floor(Math.random() * deep.length)];
  room.sounding = { x: tile.position.x, y: tile.position.y };
}

export class DrownedWarrenSystem {
  constructor(game) {
    this.game = game;
    this.bubbleTimer = BUBBLE_GAP.min;
    // The Warren is an Interior: the InteriorManager drives its SPACE press
    // and update, beside the hut, dungeon and maze. It must exist first.
    game.interiorManager.register(this);
  }

  /**
   * Below: the Warren's NPCs. Above: the Sounding's bubble, while the Lake's
   * surface is the live layer.
   * rest-parity: absent because REST has no Lakes.
   */
  update(dt) {
    const { game } = this;
    if (game.player?.inWarren) {
      for (const npc of game.activeFloor.npcs) npc.update(dt, game);
      return;
    }
    const sounding = game.currentRoom?.sounding;
    if (!sounding || game.interiorManager.isActive) return;
    this.bubbleTimer -= dt;
    if (this.bubbleTimer > 0) return;
    this.bubbleTimer = BUBBLE_GAP.min + Math.random() * (BUBBLE_GAP.max - BUBBLE_GAP.min);
    game.particles.push({
      x: sounding.x + CS / 2, y: sounding.y + CS / 2,
      vx: 0, vy: -14,
      life: 0.9, maxLife: 0.9,
      char: 'o',
      color: BUBBLE_COLOR,
    });
  }

  handleSpacePress() {
    const { game } = this;
    const p = game.player;
    const room = game.currentRoom;
    if (!p || !room) return false;
    if (p.inWarren) return this._spaceBelow(room, p);
    if (game.interiorManager.isActive || !room.sounding) return false;
    if (p.plane !== PLANE_SURFACE || !(p.polymorphed || p.deepWaterImmune)) return false;
    if (!this._within(p, room.sounding, REACH)) return false;
    this._dive(room, p);
    return true;
  }

  _spaceBelow(room, p) {
    const warren = room.warren;
    if (!warren) return false;
    if (this._within(p, warren.surfacingPoint, REACH)) {
      p.velocity.vx = 0;
      p.velocity.vy = 0;
      this.game.interiorManager.exitFloor(room.sounding);
      return true;
    }
    if (warren.note && !p.polymorphed && this._within(p, warren.note.position, NOTE_REACH)) {
      return this.game.dialogueSystem.open(warren.note, [NOTE_TEXT]);
    }
    return false;
  }

  _dive(room, p) {
    const warren = room.warren ?? this._build(room);
    p.velocity.vx = 0;
    p.velocity.vy = 0;
    this.game.interiorManager.enterFloor('warren', warren.floor, warren.surfacingPoint);
  }

  _within(p, point, reach) {
    return Math.hypot(p.position.x - point.x, p.position.y - point.y) < reach;
  }

  /**
   * Build the Warren's floor: deep `~` over every flooded cell, Sand over the
   * Dry Pockets, `}` cave wall over the rest. What lies in it is decided here
   * and handed to the floor, so a second dive finds the same Warren.
   */
  _build(room) {
    const { game } = this;
    const contents = [];
    if (!game.warrenNoteLaid) contents.push('note');
    contents.push('coins', 'goblin');
    const layout = generateWarrenLayout(contents.length);

    const backgroundObjects = [];
    for (let row = 1; row < GRID.ROWS - 1; row++) {
      for (let col = 1; col < GRID.COLS - 1; col++) {
        const x = col * CS, y = row * CS;
        const cell = layout.mask[row][col];
        if (cell === WATER) {
          const water = new BackgroundObject('~', x, y, { deepWater: true });
          water.color = WARREN_WATER_COLOR;
          backgroundObjects.push(water);
        } else if (cell === DRY) {
          const sand = new BackgroundObject('.', x, y);
          sand.color = sand.animationColor = DRY_COLOR;
          backgroundObjects.push(sand);
        } else {
          backgroundObjects.push(new BackgroundObject('}', x, y));
        }
      }
    }

    const ingredients = [];
    const npcs = [];
    let note = null;
    const pockets = [...layout.pockets].sort(() => Math.random() - 0.5);
    contents.forEach((kind, i) => {
      const pocket = pockets[i];
      if (!pocket) return;
      const x = pocket.col * CS, y = pocket.row * CS;
      if (kind === 'note') {
        note = this._layNote(backgroundObjects, x, y);
        game.warrenNoteLaid = true;
      } else if (kind === 'goblin') {
        npcs.push(new GrumblingGoblin(x, y));
      } else {
        const count = CACHE_COINS.min + Math.floor(Math.random() * (CACHE_COINS.max - CACHE_COINS.min + 1));
        const spots = pocket.cells.sort(() => Math.random() - 0.5);
        for (let c = 0; c < count; c++) {
          const spot = spots[c % spots.length];
          ingredients.push(new Ingredient('c', spot.col * CS, spot.row * CS));
        }
      }
    });
    // A sea find at the end of every flooded Arm (a coin, or what a Sunken
    // Glint hides).
    for (const end of layout.floodedEnds) {
      const find = new Ingredient(rollContents(), end.col * CS, end.row * CS);
      find.noGravitate = true;
      ingredients.push(find);
    }

    const surfacingPoint = { x: layout.surfacing.col * CS, y: layout.surfacing.row * CS };
    room.warren = {
      layout,
      note,
      surfacingPoint,
      floor: {
        type: 'WARREN',
        gridCols: GRID.COLS,
        gridRows: GRID.ROWS,
        collisionMap: layout.mask.map(r => r.map(cell => cell === 0)),
        backgroundObjects,
        enemies: [],
        npcs,
        items: [],
        ingredients,
        caveFogRadius: CAVE_FOG_RADIUS,
        spawnPoint: surfacingPoint,
        viewport: { offsetX: 0, offsetY: 0, gridCols: GRID.COLS, gridRows: GRID.ROWS, cellSize: CS },
      },
    };
    return room.warren;
  }

  _layNote(backgroundObjects, x, y) {
    const at = backgroundObjects.findIndex(o => o.position.x === x && o.position.y === y);
    if (at >= 0) backgroundObjects.splice(at, 1);
    const note = new BackgroundObject(NOTE_CHAR, x, y, {
      typeId: 'yard_prop',
      variantOverrides: { name: 'Note', color: NOTE_COLOR, solid: false },
    });
    note.color = note.animationColor = NOTE_COLOR;
    backgroundObjects.push(note);
    return note;
  }
}
