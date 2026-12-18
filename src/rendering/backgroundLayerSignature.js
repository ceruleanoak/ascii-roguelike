/**
 * Background-cache invalidation by comparison.
 *
 * The cached background layer (ExploreRenderer / NeutralRenderer
 * `renderBackground`) is repainted only when `renderer.backgroundDirty` is set.
 * Most systems that change what the cache shows mark it dirty themselves, but
 * for a long time the room world tick also marked it dirty on every frame, so
 * a missing mark never showed. That per-frame mark meant the cache never held:
 * every Background Object, collision cell and border cell was redrawn sixty
 * times a second, which is most of the cost of the U room and the dungeon
 * floors on a slow machine.
 *
 * `BackgroundLayerSignature` replaces the per-frame mark with a check. Each
 * frame it compares the fields the cached layer reads (every object's glyph,
 * colour, position and the flags that move it between the background and the
 * foreground, the collision map, the border and the room) against the copy it
 * took last frame, and reports whether anything differs. It doesn't allocate
 * and doesn't draw, so it costs a small fraction of the repaint it replaces.
 *
 * A system that changes a field the renderer bakes in and isn't listed here
 * still has to mark the background dirty itself.
 */

// The Background Object fields the cached layer reads. Keep in step with the
// static-object loops in ExploreRenderer.renderBackground and
// NeutralRenderer.renderBackground: a field drawn there but missing here leaves
// a stale copy in the cache until something else repaints it.
const OBJECT_FIELDS = [
  obj => obj, // a different object in the same slot
  obj => obj.char,
  obj => obj.color,
  obj => obj.position.x,
  obj => obj.position.y,
  obj => obj.destroyed,
  obj => obj.isCampfire,
  obj => obj.onFire,
  obj => obj.charged,
  obj => obj.compacted,
  obj => obj.vaultSwitch,
  obj => obj.animationChar,
  obj => obj.damageStage,
  obj => obj.crusherAxis,
  obj => obj.crusherFrame,
  obj => obj.coveredBy,
  obj => obj.renderOffsetX,
  obj => obj.renderOffsetY,
  obj => obj.data,
  obj => obj._variantData,
];
const FIELD_COUNT = OBJECT_FIELDS.length;

// Room-level values the cached layer reads, outside the object list and the
// collision map.
const ROOM_FIELDS = [
  game => game.currentRoom,
  game => game.currentRoom.zone,
  game => game.currentRoom.type,
  game => game.currentRoom.ravineRows,
  game => game.currentRoom.borderColor,
  game => game.currentRoom.recipeSign,
  game => game.currentRoom.spellSign,
  game => !!game.currentRoom.exits?.north,
  game => !!game.currentRoom.exits?.south,
  game => !!game.currentRoom.exits?.east,
  game => !!game.currentRoom.exits?.west,
  // The zone's blended ground colour and staging stripe follow the path taken.
  game => game.zoneSystem?.pathHistory?.length,
];

export class BackgroundLayerSignature {
  constructor() {
    this._objects = null;   // the list compared last frame
    this._values = [];      // FIELD_COUNT values per object, flattened
    this._collisionMap = null;
    this._cells = null;     // Uint8Array copy of the collision map
    this._roomValues = new Array(ROOM_FIELDS.length);
  }

  /**
   * True when anything the cached background layer draws differs from last
   * frame, and takes the new values as the copy for the next comparison.
   * @param {object} game
   * @param {Array<object>} objects  the Background Objects the cache draws
   */
  changed(game, objects) {
    // Every comparison runs even after a difference is found: each one also
    // updates its copy, and a copy left behind would report the same change
    // again next frame.
    let changed = this._roomChanged(game);
    if (this._collisionMapChanged(game.currentRoom.collisionMap)) changed = true;
    if (this._objectsChanged(objects)) changed = true;
    return changed;
  }

  _roomChanged(game) {
    let changed = false;
    for (let i = 0; i < ROOM_FIELDS.length; i++) {
      const value = ROOM_FIELDS[i](game);
      if (this._roomValues[i] !== value) {
        this._roomValues[i] = value;
        changed = true;
      }
    }
    return changed;
  }

  _collisionMapChanged(map) {
    if (!map) return false;
    const rows = map.length;
    const cols = map[0]?.length ?? 0;
    let changed = false;
    if (map !== this._collisionMap || !this._cells || this._cells.length !== rows * cols) {
      this._collisionMap = map;
      this._cells = new Uint8Array(rows * cols);
      changed = true;
    }
    const cells = this._cells;
    for (let y = 0; y < rows; y++) {
      const row = map[y];
      for (let x = 0; x < cols; x++) {
        const solid = row[x] ? 1 : 0;
        const i = y * cols + x;
        if (cells[i] !== solid) {
          cells[i] = solid;
          changed = true;
        }
      }
    }
    return changed;
  }

  _objectsChanged(objects) {
    let changed = false;
    if (objects !== this._objects || this._values.length !== objects.length * FIELD_COUNT) {
      this._objects = objects;
      this._values.length = objects.length * FIELD_COUNT;
      changed = true;
    }
    const values = this._values;
    let i = 0;
    for (const obj of objects) {
      for (let f = 0; f < FIELD_COUNT; f++, i++) {
        const value = OBJECT_FIELDS[f](obj);
        if (values[i] !== value) {
          values[i] = value;
          changed = true;
        }
      }
    }
    return changed;
  }
}
