import { GRID, COLORS } from '../game/GameConfig.js';
import { GlyphLog } from './GlyphLog.js';

// ── Retro alpha quantization ─────────────────────────────────────────────────
// Game-wide policy: every alpha value renders in hard 10% increments — fades
// and falloffs band instead of blending, like fixed-palette hardware. One
// chokepoint: instance-level accessors installed on each game context catch
// every `globalAlpha` write and every rgba()/hsla() fillStyle/strokeStyle
// string. Gradient objects bypass this (their stops interpolate internally) —
// anything that wants a smooth alpha ramp must draw stepped bands instead
// (see GrayZoneSystem mist veil).

const quantizeAlpha = (v) => Math.round(v * 10) / 10;

// rgba()/hsla() alpha component: last numeric before ')', preceded by ',' or '/'.
// Only matches 0/1/decimal forms, so rgb() blue components can't false-match.
const STYLE_ALPHA_RE = /([,/]\s*)(0?\.\d+|[01](?:\.0+)?)(\s*\))/g;
const styleCache = new Map();

function quantizeStyleAlpha(style) {
  if (typeof style !== 'string' || !(style.includes('rgba') || style.includes('hsla'))) {
    return style; // Plain colors, gradients, patterns pass through
  }
  let out = styleCache.get(style);
  if (out === undefined) {
    out = style.replace(STYLE_ALPHA_RE, (_, pre, a, post) => pre + quantizeAlpha(parseFloat(a)) + post);
    if (styleCache.size < 1000) styleCache.set(style, out);
  }
  return out;
}

export function installRetroAlphaQuantization(ctx) {
  const proto = CanvasRenderingContext2D.prototype;
  const ga = Object.getOwnPropertyDescriptor(proto, 'globalAlpha');
  Object.defineProperty(ctx, 'globalAlpha', {
    configurable: true,
    get() { return ga.get.call(this); },
    set(v) { ga.set.call(this, quantizeAlpha(v)); }
  });
  for (const prop of ['fillStyle', 'strokeStyle']) {
    const desc = Object.getOwnPropertyDescriptor(proto, prop);
    Object.defineProperty(ctx, prop, {
      configurable: true,
      get() { return desc.get.call(this); },
      set(v) { desc.set.call(this, quantizeStyleAlpha(v)); }
    });
  }
}

export class ASCIIRenderer {
  constructor(backgroundCanvas, foregroundCanvas, uiCanvas) {
    this.bgCanvas = backgroundCanvas;
    this.fgCanvas = foregroundCanvas;
    this.uiCanvas = uiCanvas;
    this.bgCtx = backgroundCanvas.getContext('2d');
    this.fgCtx = foregroundCanvas.getContext('2d');
    this.uiCtx = uiCanvas.getContext('2d');

    for (const ctx of [this.bgCtx, this.fgCtx, this.uiCtx]) {
      installRetroAlphaQuantization(ctx);
      new GlyphLog(ctx); // lives on as ctx.glyphLog
    }
    this.syncCanvasResolution();

    // Waking a laptop from sleep can discard the canvas backing stores
    // (WebKit), which resets every context's transform/font/alignment — the
    // game then draws unscaled into the top-left corner. Moving the window to
    // a display with a different pixel ratio stales the buffer size the same
    // way. Re-sync on every wake/visibility/display signal.
    const resync = () => this.syncCanvasResolution();
    window.addEventListener('pageshow', resync);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') resync();
    });
    for (const canvas of [this.bgCanvas, this.fgCanvas, this.uiCanvas]) {
      canvas.addEventListener('contextrestored', resync);
    }
    this._watchPixelRatio(resync);
  }

  /**
   * Size the canvas buffers to physical device pixels so pixel fonts render
   * at 1:1 device pixels instead of being upscaled and blurred by the OS, and
   * (re)apply each context's drawing state. All game coordinates remain in
   * logical (480px) space via the context transform. Idempotent — safe to
   * call any time the backing store may have been lost.
   */
  syncCanvasResolution() {
    const dpr = window.devicePixelRatio || 1;
    this.dpr = dpr;
    for (const canvas of [this.bgCanvas, this.fgCanvas, this.uiCanvas]) {
      // Assigning width/height clears the buffer even when unchanged, so
      // only touch it when the size actually differs.
      if (canvas.width !== GRID.WIDTH * dpr) canvas.width = GRID.WIDTH * dpr;
      if (canvas.height !== GRID.HEIGHT * dpr) canvas.height = GRID.HEIGHT * dpr;
      canvas.style.width  = GRID.WIDTH  + 'px';
      canvas.style.height = GRID.HEIGHT + 'px';
    }

    this.setupContext(this.bgCtx);
    this.setupContext(this.fgCtx);
    this.setupContext(this.uiCtx);

    this.backgroundDirty = true;
  }

  // A `resolution` media query only matches the ratio it was built for, so
  // re-arm it with the new ratio after each change.
  _watchPixelRatio(onChange) {
    if (!window.matchMedia) return;
    const mq = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    mq.addEventListener?.('change', () => {
      onChange();
      this._watchPixelRatio(onChange);
    }, { once: true });
  }

  setupContext(ctx) {
    // setTransform (not scale) so a re-sync never compounds the scale.
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.font = `${GRID.CELL_SIZE}px 'Unifont', monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.imageSmoothingEnabled = false;
  }

  // Create checkerboard dither pattern for tunnel plane rendering
  createDitherPattern() {
    if (this.ditherPattern) return this.ditherPattern;

    // Create a 4x4 canvas for checkerboard pattern (2x2 pixel blocks)
    const patternCanvas = document.createElement('canvas');
    patternCanvas.width = 4;
    patternCanvas.height = 4;
    const patternCtx = patternCanvas.getContext('2d');

    // Draw checkerboard (2x2 pixel blocks)
    patternCtx.fillStyle = 'rgba(0, 0, 0, 1)'; // Opaque
    patternCtx.fillRect(0, 0, 2, 2); // Top-left block
    patternCtx.fillRect(2, 2, 2, 2); // Bottom-right block

    patternCtx.fillStyle = 'rgba(0, 0, 0, 0)'; // Transparent
    patternCtx.fillRect(2, 0, 2, 2); // Top-right block
    patternCtx.fillRect(0, 2, 2, 2); // Bottom-left block

    this.ditherPattern = this.fgCtx.createPattern(patternCanvas, 'repeat');
    return this.ditherPattern;
  }

  clearBackground(backgroundColor = COLORS.BACKGROUND) {
    this.bgCtx.fillStyle = backgroundColor;
    this.bgCtx.fillRect(0, 0, GRID.WIDTH, GRID.HEIGHT);
  }

  clearForeground() {
    this.fgCtx.clearRect(0, 0, GRID.WIDTH, GRID.HEIGHT);
  }

  // Zoom-exempt layer: spell response text, swap menu, cheat menu
  clearUI() {
    this.uiCtx.clearRect(0, 0, GRID.WIDTH, GRID.HEIGHT);
  }

  // Draw grid-aligned cell (background layer)
  drawCell(x, y, char, color = COLORS.TEXT) {
    const pixelX = x * GRID.CELL_SIZE + GRID.CELL_SIZE / 2;
    const pixelY = y * GRID.CELL_SIZE + GRID.CELL_SIZE / 2;

    this.bgCtx.fillStyle = color;
    this.bgCtx.fillText(char, pixelX, pixelY);
  }

  // Erase one grid cell (background layer). For cells redrawn every frame
  // outside the backgroundDirty gate: fillText onto an uncleared cell stacks
  // the glyph's anti-aliased edges into a heavier, outlined copy (bug #472).
  clearCell(x, y) {
    this.bgCtx.clearRect(x * GRID.CELL_SIZE, y * GRID.CELL_SIZE, GRID.CELL_SIZE, GRID.CELL_SIZE);
  }

  // Draw filled cell (background layer)
  drawFilledCell(x, y, color) {
    this.bgCtx.fillStyle = color;
    this.bgCtx.fillRect(x * GRID.CELL_SIZE, y * GRID.CELL_SIZE, GRID.CELL_SIZE, GRID.CELL_SIZE);
  }

  // Draw pixel-positioned entity (foreground layer)
  drawEntity(x, y, char, color = COLORS.TEXT) {
    this.fgCtx.fillStyle = color;
    this.fgCtx.fillText(char, x, y);
  }

  drawEntityScaled(x, y, char, color = COLORS.TEXT, scale = 1.0) {
    this.fgCtx.save();
    this.fgCtx.translate(x, y);
    this.fgCtx.scale(scale, scale);
    this.fgCtx.fillStyle = color;
    this.fgCtx.fillText(char, 0, 0);
    this.fgCtx.restore();
  }

  // Draw pixel-positioned entity (zoom-exempt UI layer — see clearUI)
  drawUIEntity(x, y, char, color = COLORS.TEXT) {
    this.uiCtx.fillStyle = color;
    this.uiCtx.fillText(char, x, y);
  }

  drawUIEntityScaled(x, y, char, color = COLORS.TEXT, scale = 1.0) {
    this.uiCtx.save();
    this.uiCtx.translate(x, y);
    this.uiCtx.scale(scale, scale);
    this.uiCtx.fillStyle = color;
    this.uiCtx.fillText(char, 0, 0);
    this.uiCtx.restore();
  }

  // Draw entity using VentureArcade pixel font (for zone exit letters)
  drawEntityVA(x, y, char, color = COLORS.TEXT) {
    this.fgCtx.save();
    this.fgCtx.font = `${GRID.CELL_SIZE}px 'VentureArcade', monospace`;
    this.fgCtx.fillStyle = color;
    this.fgCtx.fillText(char, x, y);
    this.fgCtx.restore();
  }

  // Draw a pixel-positioned entity rotated by angle (radians) around its center
  // (zoom-exempt UI layer — see clearUI)
  drawUIEntityRotated(x, y, char, color, angle, scale = 1.0) {
    this.uiCtx.save();
    this.uiCtx.translate(x, y);
    this.uiCtx.rotate(angle);
    if (scale !== 1.0) this.uiCtx.scale(scale, scale);
    this.uiCtx.fillStyle = color;
    this.uiCtx.fillText(char, 0, 0);
    this.uiCtx.restore();
  }

  // Draw a pixel-positioned entity rotated by angle (radians) around its center
  drawEntityRotated(x, y, char, color, angle, scale = 1.0) {
    this.fgCtx.save();
    this.fgCtx.translate(x, y);
    this.fgCtx.rotate(angle);
    if (scale !== 1.0) this.fgCtx.scale(scale, scale);
    this.fgCtx.fillStyle = color;
    this.fgCtx.fillText(char, 0, 0);
    this.fgCtx.restore();
  }

  // Rotated draw with checkerboard dithering (for tunnel plane)
  drawEntityRotatedDithered(x, y, char, color, angle, scale = 1.0) {
    this.fgCtx.save();
    this.fgCtx.translate(x, y);
    this.fgCtx.rotate(angle);
    if (scale !== 1.0) this.fgCtx.scale(scale, scale);

    this.fgCtx.fillStyle = color;
    this.fgCtx.fillText(char, 0, 0);

    this.fgCtx.globalCompositeOperation = 'destination-out';
    this.fgCtx.fillStyle = this.createDitherPattern();
    const size = GRID.CELL_SIZE;
    this.fgCtx.fillRect(-size / 2, -size / 2, size, size);

    this.fgCtx.restore();
  }

  // Draw entity with checkerboard dithering (for tunnel plane)
  drawEntityDithered(x, y, char, color = COLORS.TEXT) {
    this.fgCtx.save();

    // Draw the character normally first
    this.fgCtx.fillStyle = color;
    this.fgCtx.fillText(char, x, y);

    // Apply checkerboard mask using destination-out composition
    // This will "cut out" half the pixels in a checkerboard pattern
    this.fgCtx.globalCompositeOperation = 'destination-out';
    this.fgCtx.fillStyle = this.createDitherPattern();

    // Fill a rectangle around the character position with the pattern
    const size = GRID.CELL_SIZE;
    this.fgCtx.fillRect(x - size/2, y - size/2, size, size);

    this.fgCtx.restore();
  }

  // Draw a set of Background Objects with checkerboard dithering in one pass:
  // every glyph first, then a single destination-out fill over all their cells.
  // Matches drawEntityDithered per object (the cut also thins whatever was
  // already drawn in those cells) without a save/composite/restore per object.
  // `include(obj)` picks which objects to draw.
  drawObjectsDithered(objects, include) {
    const ctx = this.fgCtx;
    const size = GRID.CELL_SIZE;
    const half = size / 2;
    ctx.save();
    ctx.beginPath();
    let any = false;
    for (const obj of objects) {
      if (!include(obj)) continue;
      const x = obj.position.x + half;
      const y = obj.position.y + half;
      ctx.fillStyle = obj.color ?? COLORS.TEXT;
      ctx.fillText(obj.char, x, y);
      ctx.rect(x - half, y - half, size, size);
      any = true;
    }
    if (any) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = this.createDitherPattern();
      ctx.fill();
    }
    ctx.restore();
  }

  // Draw text with both alpha and dithering (for tunnel plane with transparency)
  drawTextWithAlphaDithered(x, y, char, color, alpha) {
    this.fgCtx.save();

    // Draw the character with alpha — multiply into any outer globalAlpha
    // so external fades (e.g. tall-grass concealment) compose correctly.
    this.fgCtx.globalAlpha = this.fgCtx.globalAlpha * alpha;
    this.fgCtx.fillStyle = color;
    this.fgCtx.fillText(char, x, y);

    // Apply checkerboard mask
    this.fgCtx.globalCompositeOperation = 'destination-out';
    this.fgCtx.globalAlpha = 1.0; // Reset alpha for mask
    this.fgCtx.fillStyle = this.createDitherPattern();

    // Fill a rectangle around the character position with the pattern
    const size = GRID.CELL_SIZE;
    this.fgCtx.fillRect(x - size/2, y - size/2, size, size);

    this.fgCtx.restore();
  }

  // Draw text with word-wrap. Returns the total height used (lineHeight * numLines).
  // ctx must already have font/textAlign/textBaseline/fillStyle set before calling.
  // Word-wraps `text` to `maxWidth` in ctx's current font; returns the lines.
  wrapLines(ctx, text, maxWidth) {
    const words = text.split(' ');
    let line = '';
    const lines = [];
    for (const word of words) {
      const testLine = line ? `${line} ${word}` : word;
      if (ctx.measureText(testLine).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = testLine;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  drawWrappedText(ctx, text, x, y, maxWidth, lineHeight) {
    const lines = this.wrapLines(ctx, text, maxWidth);
    const totalHeight = lines.length * lineHeight;
    const startY = y - (totalHeight - lineHeight) / 2;
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], x, startY + i * lineHeight);
    }
    return totalHeight;
  }

  // Draw text with alpha transparency (foreground layer). Multiplies into any
  // outer globalAlpha so external fades (e.g. tall-grass concealment) compose
  // with the per-call alpha rather than being clobbered by it.
  drawTextWithAlpha(x, y, text, color, alpha) {
    this.fgCtx.save();
    this.fgCtx.globalAlpha = this.fgCtx.globalAlpha * alpha;
    this.fgCtx.fillStyle = color;
    this.fgCtx.fillText(text, x, y);
    this.fgCtx.restore();
  }

  // Draw border (grid-based, background layer). An optional stripeColor
  // alternates with borderColor cell-by-cell around the perimeter — used in
  // staging rooms to show the zone the player is drifting toward.
  drawBorder(exits = { north: false, south: false, east: false, west: false }, borderColor = COLORS.BORDER, stripeColor = null) {
    const centerX = Math.floor(GRID.COLS / 2);
    const centerY = Math.floor(GRID.ROWS / 2);
    const cs = GRID.CELL_SIZE;
    const extra = 2; // extra pixels to widen each exit gap on each side
    const colorAt = (x, y) => (stripeColor && (x + y) % 2 === 1) ? stripeColor : borderColor;

    // Top and bottom borders
    for (let x = 0; x < GRID.COLS; x++) {
      // Create gap in top border for north exit
      if (!(exits.north && x === centerX)) {
        this.drawFilledCell(x, 0, colorAt(x, 0));
      }
      // Create gap in bottom border for south exit
      if (!(exits.south && x === centerX)) {
        this.drawFilledCell(x, GRID.ROWS - 1, colorAt(x, GRID.ROWS - 1));
      }
    }

    // Left and right borders
    for (let y = 0; y < GRID.ROWS; y++) {
      // Create gap in left border for west exit
      if (!(exits.west && y === centerY)) {
        this.drawFilledCell(0, y, colorAt(0, y));
      }
      // Create gap in right border for east exit
      if (!(exits.east && y === centerY)) {
        this.drawFilledCell(GRID.COLS - 1, y, colorAt(GRID.COLS - 1, y));
      }
    }

    // Widen each gap by erasing extra pixels on the sides of adjacent cells.
    this.bgCtx.fillStyle = COLORS.BACKGROUND;
    if (exits.north) {
      this.bgCtx.fillRect(centerX * cs - extra, 0, extra, cs);
      this.bgCtx.fillRect((centerX + 1) * cs,   0, extra, cs);
    }
    if (exits.south) {
      this.bgCtx.fillRect(centerX * cs - extra, (GRID.ROWS - 1) * cs, extra, cs);
      this.bgCtx.fillRect((centerX + 1) * cs,   (GRID.ROWS - 1) * cs, extra, cs);
    }
    if (exits.west) {
      this.bgCtx.fillRect(0, centerY * cs - extra, cs, extra);
      this.bgCtx.fillRect(0, (centerY + 1) * cs,   cs, extra);
    }
    if (exits.east) {
      this.bgCtx.fillRect((GRID.COLS - 1) * cs, centerY * cs - extra, cs, extra);
      this.bgCtx.fillRect((GRID.COLS - 1) * cs, (centerY + 1) * cs,   cs, extra);
    }
  }

  // Draw grid lines (optional, background layer)
  drawGrid() {
    this.bgCtx.strokeStyle = COLORS.GRID;
    this.bgCtx.lineWidth = 1;

    for (let x = 0; x <= GRID.COLS; x++) {
      this.bgCtx.beginPath();
      this.bgCtx.moveTo(x * GRID.CELL_SIZE, 0);
      this.bgCtx.lineTo(x * GRID.CELL_SIZE, GRID.HEIGHT);
      this.bgCtx.stroke();
    }

    for (let y = 0; y <= GRID.ROWS; y++) {
      this.bgCtx.beginPath();
      this.bgCtx.moveTo(0, y * GRID.CELL_SIZE);
      this.bgCtx.lineTo(GRID.WIDTH, y * GRID.CELL_SIZE);
      this.bgCtx.stroke();
    }
  }

  // Highlight grid cell (background layer)
  highlightCell(x, y) {
    this.bgCtx.fillStyle = COLORS.HIGHLIGHT;
    this.bgCtx.fillRect(x * GRID.CELL_SIZE, y * GRID.CELL_SIZE, GRID.CELL_SIZE, GRID.CELL_SIZE);
  }

  // Draw rectangle (foreground layer)
  drawRect(x, y, width, height, color, filled = false) {
    this.fgCtx.strokeStyle = color;
    this.fgCtx.fillStyle = color;

    if (filled) {
      this.fgCtx.fillRect(x, y, width, height);
    } else {
      this.fgCtx.strokeRect(x, y, width, height);
    }
  }

  // Draw rectangle (zoom-exempt UI layer — see clearUI)
  drawUIRect(x, y, width, height, color, filled = false) {
    this.uiCtx.strokeStyle = color;
    this.uiCtx.fillStyle = color;

    if (filled) {
      this.uiCtx.fillRect(x, y, width, height);
    } else {
      this.uiCtx.strokeRect(x, y, width, height);
    }
  }

  // Draw line (foreground layer)
  drawLine(x1, y1, x2, y2, color) {
    this.fgCtx.strokeStyle = color;
    this.fgCtx.beginPath();
    this.fgCtx.moveTo(x1, y1);
    this.fgCtx.lineTo(x2, y2);
    this.fgCtx.stroke();
  }

  // Draw circle (foreground layer)
  drawCircle(x, y, radius, color, filled = false, alpha = 1.0) {
    this.fgCtx.save();
    this.fgCtx.globalAlpha = alpha;
    this.fgCtx.strokeStyle = color;
    this.fgCtx.fillStyle = color;
    this.fgCtx.lineWidth = 2;

    this.fgCtx.beginPath();
    this.fgCtx.arc(x, y, radius, 0, Math.PI * 2);

    if (filled) {
      this.fgCtx.fill();
    } else {
      this.fgCtx.stroke();
    }

    this.fgCtx.restore();
  }

  // Convert grid coordinates to pixel coordinates
  gridToPixel(gridX, gridY) {
    return {
      x: gridX * GRID.CELL_SIZE + GRID.CELL_SIZE / 2,
      y: gridY * GRID.CELL_SIZE + GRID.CELL_SIZE / 2
    };
  }

  // Convert pixel coordinates to grid coordinates
  pixelToGrid(pixelX, pixelY) {
    return {
      x: Math.floor(pixelX / GRID.CELL_SIZE),
      y: Math.floor(pixelY / GRID.CELL_SIZE)
    };
  }

  markBackgroundDirty() {
    this.backgroundDirty = true;
  }
}
