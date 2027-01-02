/**
 * GlyphLog — what one canvas layer currently shows, as text instead of pixels.
 *
 * Every glyph in the game reaches the screen through fillText on one of three
 * contexts, so this wraps that one call (and the rect calls that erase or cover
 * glyphs) rather than asking dozens of renderers to report what they drew.
 * GlyphCopySystem reads it to find the glyph under the mouse.
 *
 * Entries are kept in paint order and searched newest first, so whatever was
 * painted last at a point answers for it. A full-layer clear empties the log.
 *
 * An object drawn as a shape instead of its character (a fence rail, a
 * deflector) reports the character itself, through noteShapeGlyph.
 *
 * Off by default: it records only between start() and stop(), so a player on
 * the keyboard pays nothing for it.
 */

import { GRID } from '../game/GameConfig.js';

// A rect at least this opaque hides the glyphs beneath it.
const COVER_ALPHA = 0.5;
// A glyph fainter than this (mist, blown sand) gives way to a solid one beneath it.
const SOLID_ALPHA = 0.5;
// A smaller rect is a particle or a bar, and doesn't take the mouse from the
// glyph it floats over.
const COVER_MIN_PX = 8;
// The background layer erases single cells without a full clear, so its log
// would grow every frame. Past this many entries repeats are dropped.
const COMPACT_AT = 6000;

function styleAlpha(style) {
  if (typeof style !== 'string') return 0; // gradients and patterns never count as cover
  const rgba = /^rgba\(.*,\s*([\d.]+)\)$/.exec(style);
  return rgba ? parseFloat(rgba[1]) : 1;
}

// Canvas-buffer point → the local space an entry was drawn in.
function toLocal(m, px, py) {
  const det = m.a * m.d - m.b * m.c;
  if (!det) return null;
  const dx = px - m.e;
  const dy = py - m.f;
  return { x: (m.d * dx - m.c * dy) / det, y: (m.a * dy - m.b * dx) / det };
}

function topOf(entry) {
  switch (entry.baseline) {
    case 'top':
    case 'hanging': return entry.y;
    case 'bottom':
    case 'ideographic': return entry.y - entry.size;
    case 'alphabetic': return entry.y - entry.size * 0.85;
    default: return entry.y - entry.size / 2; // middle
  }
}

function leftOf(entry, width) {
  if (entry.align === 'center') return entry.x - width / 2;
  if (entry.align === 'right' || entry.align === 'end') return entry.x - width;
  return entry.x;
}

/**
 * For a renderer that draws `glyph` as a shape filling its cell: call it after
 * the shape, with the cell's center, so the mouse still finds the glyph there.
 */
export function noteShapeGlyph(ctx, glyph, cx, cy) {
  ctx.glyphLog?.noteShape(glyph, cx, cy);
}

export class GlyphLog {
  constructor(ctx) {
    this.ctx = ctx;
    this.recording = false;
    this.entries = [];
    this.compactAt = COMPACT_AT;

    const { fillText, fillRect, clearRect } = ctx;
    ctx.fillText = (text, x, y, ...maxWidth) => {
      if (this.recording) this.noteText(text, x, y, ...maxWidth);
      fillText.call(ctx, text, x, y, ...maxWidth);
    };
    ctx.fillRect = (x, y, w, h) => {
      if (this.recording && w >= COVER_MIN_PX && h >= COVER_MIN_PX && ctx.globalCompositeOperation === 'source-over' &&
          ctx.globalAlpha * styleAlpha(ctx.fillStyle) >= COVER_ALPHA) this._noteRect('cover', x, y, w, h);
      fillRect.call(ctx, x, y, w, h);
    };
    ctx.clearRect = (x, y, w, h) => {
      if (this.recording) this._noteRect('clear', x, y, w, h);
      clearRect.call(ctx, x, y, w, h);
    };
    // For text that reaches this layer as an image (PixelatedDissolve).
    ctx.glyphLog = this;
  }

  start() { this.recording = true; }

  stop() {
    this.recording = false;
    this.entries = [];
  }

  /**
   * Record `text` as drawn at (x, y) with the context's current font, alignment
   * and transform. Text wider than `maxWidth` was squeezed to fit it.
   */
  noteText(text, x, y, maxWidth = Infinity) {
    const ctx = this.ctx;
    if (!this.recording || ctx.globalAlpha <= 0) return;
    this._push({
      kind: 'text',
      text: String(text),
      x, y, maxWidth,
      faint: ctx.globalAlpha < SOLID_ALPHA,
      font: ctx.font,
      size: parseFloat(/([\d.]+)px/.exec(ctx.font)?.[1] ?? 16),
      align: ctx.textAlign,
      baseline: ctx.textBaseline,
      m: ctx.getTransform(),
    });
  }

  /** Record a whole cell centered on (x, y), drawn as a shape, as `glyph`. */
  noteShape(glyph, x, y) {
    const ctx = this.ctx;
    if (!this.recording || ctx.globalAlpha <= 0 || !glyph?.trim()) return;
    const size = GRID.CELL_SIZE;
    this._push({
      kind: 'shape', text: glyph, x, y, w: size, h: size, size,
      faint: ctx.globalAlpha < SOLID_ALPHA,
      font: `${size}px 'Unifont', monospace`,
      baseline: 'middle',
      m: ctx.getTransform(),
    });
  }

  _noteRect(kind, x, y, w, h) {
    const m = this.ctx.getTransform();
    const { width, height } = this.ctx.canvas;
    const fillsLayer = !m.b && !m.c &&
      m.a * x + m.e <= 0 && m.d * y + m.f <= 0 &&
      m.a * (x + w) + m.e >= width && m.d * (y + h) + m.f >= height;
    if (fillsLayer) this.entries = [];
    if (!fillsLayer || kind === 'cover') this._push({ kind, x, y, w, h, m });
  }

  _push(entry) {
    this.entries.push(entry);
    if (this.entries.length >= this.compactAt) this._compact();
  }

  // Keep only the last of each identical entry. Re-inserting moves it to its
  // latest place in the paint order, so what hides what is unchanged.
  _compact() {
    const last = new Map();
    for (const entry of this.entries) {
      const { m } = entry;
      const key = [entry.kind, entry.text, entry.x, entry.y, entry.w, entry.h, entry.font, m.a, m.b, m.c, m.d, m.e, m.f].join('|');
      last.delete(key);
      last.set(key, entry);
    }
    this.entries = [...last.values()];
    this.compactAt = Math.max(COMPACT_AT, this.entries.length * 2);
  }

  /**
   * What shows at a canvas-buffer point.
   * @returns {{hit: ?{glyph: string, entry: object, left: number, top: number, width: number}, covered: boolean}}
   *   `hit`: the glyph and its box in the entry's local space, or null.
   *   `hit.entry.faint` means a solid glyph on a layer below should win.
   *   `covered`: something opaque here hides the layers below.
   */
  at(px, py) {
    let faintHit = null;
    for (let i = this.entries.length - 1; i >= 0; i--) {
      const entry = this.entries[i];
      const p = toLocal(entry.m, px, py);
      if (!p) continue;
      if (entry.kind === 'text' || entry.kind === 'shape') {
        const hit = entry.kind === 'text' ? this._glyphIn(entry, p) : this._shapeAt(entry, p);
        if (hit && !entry.faint) return { hit, covered: false };
        faintHit ??= hit;
      } else if (p.x >= entry.x && p.x < entry.x + entry.w && p.y >= entry.y && p.y < entry.y + entry.h) {
        return { hit: faintHit, covered: entry.kind === 'cover' };
      }
    }
    return { hit: faintHit, covered: false };
  }

  _shapeAt(entry, p) {
    const hit = this._shapeHit(entry);
    if (p.x < hit.left || p.x >= hit.left + entry.w || p.y < hit.top || p.y >= hit.top + entry.h) return null;
    return hit;
  }

  // The single character of a drawn string under local point `p`. Blanks are not glyphs.
  _glyphIn(entry, p) {
    const top = topOf(entry);
    if (p.y < top || p.y >= top + entry.size) return null;
    this.ctx.save();
    const hit = this._glyphsOf(entry).find(h => p.x >= h.left && p.x < h.left + h.width) ?? null;
    this.ctx.restore();
    return hit;
  }

  /**
   * Every solid glyph that shows on this layer, newest first, each as a hit
   * (see `at`) with its `index` in the drawn string and its `box` in buffer space.
   */
  glyphs() {
    const found = [];
    const hidden = []; // boxes of whatever was painted over older glyphs
    const boxOf = (m, x, y, w, h) => {
      const xs = [m.a * x + m.c * y, m.a * (x + w) + m.c * y, m.a * x + m.c * (y + h), m.a * (x + w) + m.c * (y + h)];
      const ys = [m.b * x + m.d * y, m.b * (x + w) + m.d * y, m.b * x + m.d * (y + h), m.b * (x + w) + m.d * (y + h)];
      return {
        left: m.e + Math.min(...xs), right: m.e + Math.max(...xs),
        top: m.f + Math.min(...ys), bottom: m.f + Math.max(...ys),
      };
    };
    const ctx = this.ctx;
    ctx.save();
    for (let i = this.entries.length - 1; i >= 0; i--) {
      const entry = this.entries[i];
      if (entry.kind === 'cover' || entry.kind === 'clear') {
        hidden.push(boxOf(entry.m, entry.x, entry.y, entry.w, entry.h));
        continue;
      }
      if (entry.faint) continue;
      const mine = [];
      for (const hit of entry.kind === 'text' ? this._glyphsOf(entry) : [this._shapeHit(entry)]) {
        const box = boxOf(entry.m, hit.left, hit.top, hit.width, entry.size);
        const x = (box.left + box.right) / 2;
        const y = (box.top + box.bottom) / 2;
        if (hidden.some(b => x >= b.left && x < b.right && y >= b.top && y < b.bottom)) continue;
        mine.push({ ...hit, box });
      }
      found.push(...mine);
      // The same text painted again beneath (a shadow, last frame's copy) is one glyph to a reader.
      hidden.push(...mine.map(g => g.box));
    }
    ctx.restore();
    return found;
  }

  _shapeHit(entry) {
    return { glyph: entry.text, entry, index: 0, left: entry.x - entry.w / 2, top: entry.y - entry.h / 2, width: entry.w };
  }

  // The glyphs of a drawn string, left to right. Leaves the font set on the context.
  _glyphsOf(entry) {
    const ctx = this.ctx;
    ctx.font = entry.font;
    const natural = ctx.measureText(entry.text).width;
    const squeeze = Math.min(1, entry.maxWidth / natural);
    const left = leftOf(entry, natural * squeeze);
    const top = topOf(entry);
    const hits = [];
    let index = 0;
    let start = left;
    for (const glyph of entry.text) {
      const end = left + ctx.measureText(entry.text.slice(0, index + glyph.length)).width * squeeze;
      if (glyph.trim()) hits.push({ glyph, entry, index, left: start, top, width: end - start });
      index += glyph.length;
      start = end;
    }
    return hits;
  }

  /** Draw a hit in reverse video on `ctx`, a layer that shares this one's space. */
  static drawHighlight(ctx, { glyph, entry, left, top, width }) {
    const { m } = entry;
    const log = ctx.glyphLog;
    const wasRecording = log.recording;
    log.recording = false; // the highlight is not part of the picture
    ctx.save();
    ctx.setTransform(m.a, m.b, m.c, m.d, m.e, m.f);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(left, top, width, entry.size);
    ctx.font = entry.font;
    ctx.textAlign = 'center';
    ctx.textBaseline = entry.baseline;
    ctx.fillStyle = '#000000';
    ctx.fillText(glyph, left + width / 2, entry.y, Math.ceil(width));
    ctx.restore();
    log.recording = wasRecording;
  }
}
