import { GRID } from '../game/GameConfig.js';

/**
 * A per-cell lookup of Background Objects for PhysicsSystem.
 *
 * PhysicsSystem checks every moving entity against Background Objects in
 * several places each tick (terrain underfoot, the movement sweep, solid-object
 * ejection, tunnel walls, crow blockers). Scanning the whole list each time is
 * cheap in a room of 250 objects and expensive in a U room of ~870 with five
 * enemies on the move. The index buckets each object by the cells its hitbox
 * covers, so a check reads only the objects near the entity.
 *
 * Two promises keep it a drop-in for the full scan:
 * - `near()` returns objects in their list order, so a loop that stops at the
 *   first match or lets a later object win behaves as it did.
 * - It holds no object that wasn't in the list at its last `build()`, and a
 *   list that changed length or last element since is rebuilt on the next
 *   `near()` (the last element catches a splice and a push in one frame,
 *   which keeps the length but shifts every position). Objects moving between
 *   builds (a rolling boulder) are covered by `near()`'s margin.
 *
 * Small lists skip the buckets: `near()` hands back the list itself.
 */

// Under this many objects a full scan costs less than a lookup.
const MIN_INDEXED = 64;

export class BackgroundObjectIndex {
  constructor() {
    this._source = null;
    this._length = -1;
    this._last = null;      // the list's last element at build()
    this._buckets = null;   // Array<Array<number>> of list positions, per cell
    this._originX = 0;
    this._originY = 0;
    this._cols = 0;
    this._rows = 0;
    this._seen = new Int32Array(0);
    this._positions = new Int32Array(0); // near()'s scratch list of hit positions
    this._stamp = 0;
    this._deepSnow = [];    // the deep-snow tiles of the list, in list order
  }

  /** True when `objects` is not the list the buckets were built from. */
  _stale(objects) {
    return objects !== this._source || objects.length !== this._length
      || (this._length > 0 && objects[this._length - 1] !== this._last);
  }

  /** The deep-snow tiles of `objects` (the ones that compact), in list order. */
  deepSnowIn(objects) {
    if (this._stale(objects)) this.build(objects);
    return this._deepSnow;
  }

  /** Re-buckets `objects` from their current hitboxes. */
  build(objects) {
    this._source = objects;
    this._length = objects?.length ?? 0;
    this._last = this._length ? objects[this._length - 1] : null;
    this._deepSnow = [];
    for (const obj of objects ?? []) {
      if (obj.char === '█' && obj._variantData?.compactColor) this._deepSnow.push(obj);
    }
    if (!objects || objects.length < MIN_INDEXED) {
      this._buckets = null;
      return;
    }

    const cs = GRID.CELL_SIZE;
    const boxes = new Array(objects.length);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < objects.length; i++) {
      const box = objects[i].getHitbox();
      boxes[i] = box;
      if (box.x < minX) minX = box.x;
      if (box.y < minY) minY = box.y;
      if (box.x + box.width > maxX) maxX = box.x + box.width;
      if (box.y + box.height > maxY) maxY = box.y + box.height;
    }
    this._originX = Math.floor(minX / cs);
    this._originY = Math.floor(minY / cs);
    this._cols = Math.floor(maxX / cs) - this._originX + 1;
    this._rows = Math.floor(maxY / cs) - this._originY + 1;
    const buckets = new Array(this._cols * this._rows);
    for (let b = 0; b < buckets.length; b++) buckets[b] = [];

    for (let i = 0; i < objects.length; i++) {
      const box = boxes[i];
      const c0 = Math.floor(box.x / cs) - this._originX;
      const r0 = Math.floor(box.y / cs) - this._originY;
      // A zero-size hitbox still sits in its own cell.
      const c1 = Math.floor((box.x + Math.max(box.width, 0.001) - 0.001) / cs) - this._originX;
      const r1 = Math.floor((box.y + Math.max(box.height, 0.001) - 0.001) / cs) - this._originY;
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) buckets[r * this._cols + c].push(i);
      }
    }
    this._buckets = buckets;
    if (this._seen.length < objects.length) this._seen = new Int32Array(objects.length);
    if (this._positions.length < objects.length) this._positions = new Int32Array(objects.length);
  }

  /**
   * The objects of `objects` whose hitbox may overlap the rect (x, y, w, h)
   * grown by `margin` on every side, in list order. Returns `objects` itself
   * when the list is too small to index.
   */
  near(objects, x, y, w, h, margin = GRID.CELL_SIZE) {
    if (this._stale(objects)) this.build(objects);
    if (!this._buckets) return objects;

    const cs = GRID.CELL_SIZE;
    const c0 = Math.max(0, Math.floor((x - margin) / cs) - this._originX);
    const r0 = Math.max(0, Math.floor((y - margin) / cs) - this._originY);
    const c1 = Math.min(this._cols - 1, Math.floor((x + w + margin) / cs) - this._originX);
    const r1 = Math.min(this._rows - 1, Math.floor((y + h + margin) / cs) - this._originY);
    if (c0 > c1 || r0 > r1) return [];

    // The stamp marks which positions this lookup has already taken; start
    // over well before it could overflow.
    if (this._stamp > 0x3fffffff) {
      this._seen.fill(0);
      this._stamp = 0;
    }
    const stamp = ++this._stamp;
    const seen = this._seen;
    // Positions gather in a reused typed array: its numeric sort needs no
    // comparator call per step, which was most of a lookup's cost.
    const positions = this._positions;
    let n = 0;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const bucket = this._buckets[r * this._cols + c];
        for (let k = 0; k < bucket.length; k++) {
          const i = bucket[k];
          if (seen[i] === stamp) continue;
          seen[i] = stamp;
          positions[n++] = i;
        }
      }
    }
    if (n > 1) positions.subarray(0, n).sort();
    const hits = new Array(n);
    for (let k = 0; k < n; k++) hits[k] = objects[positions[k]];
    return hits;
  }
}
