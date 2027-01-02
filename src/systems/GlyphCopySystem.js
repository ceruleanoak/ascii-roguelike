import { GAME_STATES } from '../game/GameConfig.js';
import { GlyphLog } from '../rendering/GlyphLog.js';
import { nearestGlyph, runTo } from '../rendering/glyphText.js';

const MESSAGE_MS = 3000;
const KEYBOARD_NOTE = 'NOTE: Pure Rogue only accepts keyboard input';
const DRAG_PX = 4;        // the mouse moves this far before a press is a drag
const GRAB_REACH = 1.5;   // a drag may start this many glyph heights beside the text
const SHOWN_MAX = 40;     // characters of a copied string the message repeats
const HIGHLIGHT_NAME = 'glyph-copy'; // ::highlight(glyph-copy) in assets/styles.css

function contains(rect, x, y) {
  return x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom;
}

/**
 * GlyphCopySystem — hover a glyph with the mouse and it lights up; click it and
 * it is on the clipboard. Drag over text and the whole string is.
 *
 * Canvas glyphs come from each layer's GlyphLog, topmost layer first. The
 * status bar and menus are HTML, so their characters are found with a Range.
 *
 * The mouse never plays the game, so this only runs while the mouse is the
 * thing being used: any key puts the highlight away until the mouse moves
 * again. A mouse left resting on the screen never lights up passing enemies.
 *
 * It waits for the game proper: on the title, and the demo that plays behind
 * it, the mouse only works the launch button.
 */
export class GlyphCopySystem {
  constructor(game) {
    this.game = game;
    this.pointer = null; // { x, y } where the mouse last was, in use or not
    this.mouse = null; // { x, y } in page space while the mouse is in use, else null
    this.press = null; // { x, y, dragging } from mousedown to mouseup over the game
    this.dragged = false; // the click that ends a drag is not a click on a glyph
    this.messageTimer = null;
    this.messageBox = document.getElementById('glyph-copy-message');
    this.canvasClip = document.getElementById('canvas-clip');
    this.container = document.getElementById('game-container');

    window.addEventListener('mousemove', (e) => this._follow(e));
    window.addEventListener('mousedown', (e) => {
      this.dragged = false;
      this._follow(e);
      if (e.button !== 0 || !this.mouse) return;
      this.press = { ...this.mouse, dragging: false };
      // Leave the focus where it is, so a glyph can be copied mid-sentence
      // into a text box beside the game.
      if (this._glyphAtMouse() || this._grabbed()) e.preventDefault();
    });
    window.addEventListener('mouseup', (e) => {
      if (!this.press) return;
      this._follow(e);
      const run = this.press.dragging ? this._dragRun() : null;
      this.dragged = this.press.dragging;
      this.press = null;
      if (run) this._copy(run.text);
    });
    // Ahead of every other click handler.
    window.addEventListener('click', (e) => {
      if (!this.dragged) return;
      this.dragged = false;
      e.stopImmediatePropagation();
    }, true);
    window.addEventListener('click', (e) => {
      this._follow(e);
      const hit = this._glyphAtMouse();
      if (hit) this._copy(hit.glyph);
    });
    window.addEventListener('keydown', () => this._rest(), true);
    window.addEventListener('blur', () => this._rest());
    document.addEventListener('mouseleave', () => { if (!this.press) this._rest(); });
  }

  get _layers() {
    const r = this.game.renderer;
    // bg and fg share one camera transform, so a background glyph can be lit on
    // the foreground, which is wiped every frame. The background is not.
    return [
      { ctx: r.uiCtx, litOn: r.uiCtx },
      { ctx: r.fgCtx, litOn: r.fgCtx },
      { ctx: r.bgCtx, litOn: r.fgCtx },
    ];
  }

  get _gameRunning() {
    const state = this.game.stateMachine.getCurrentState();
    return state !== GAME_STATES.TITLE && state !== GAME_STATES.ARCADE_DEMO;
  }

  _follow(e) {
    this.pointer = { x: e.clientX, y: e.clientY };
    if (!this._gameRunning) { this._rest(); return; }
    if (this.press) { // a drag keeps the mouse wherever it goes
      this.mouse = { x: e.clientX, y: e.clientY };
      if (Math.hypot(e.clientX - this.press.x, e.clientY - this.press.y) >= DRAG_PX) this.press.dragging = true;
      return;
    }
    // Anything laid over the game (the page's own panels) keeps its mouse. The
    // status bar ignores pointer events, so over it the target is the page.
    const onGame = this.container.contains(e.target) ||
      e.target === document.body || e.target === document.documentElement;
    if (!onGame) { this._rest(); return; }
    if (!this.mouse) {
      for (const { ctx } of this._layers) ctx.glyphLog.start();
      this.game.renderer.markBackgroundDirty(); // painted before the log was on
    }
    this.mouse = { x: e.clientX, y: e.clientY };
  }

  _rest() {
    if (!this.mouse) return;
    this.mouse = null;
    this.press = null;
    for (const { ctx } of this._layers) ctx.glyphLog.stop();
    this._lightText([]);
    this.game.renderer.fgCanvas.style.cursor = 'default';
  }

  _glyphAtMouse() {
    if (!this.mouse) return null;
    const { x, y } = this.mouse;
    const { ui } = this.game;

    if (contains(ui.menu.getBoundingClientRect(), x, y)) return this._textGlyphAt(ui.menu, x, y);
    if (!contains(this.canvasClip.getBoundingClientRect(), x, y)) return this._textGlyphAt(ui.overlay, x, y);

    let faintHit = null;
    for (const { ctx, litOn } of this._layers) {
      // The on-screen rect already includes camera zoom and shake.
      const rect = ctx.canvas.getBoundingClientRect();
      const { hit, covered } = ctx.glyphLog.at(
        (x - rect.left) * ctx.canvas.width / rect.width,
        (y - rect.top) * ctx.canvas.height / rect.height
      );
      if (hit && !hit.entry.faint) return { ...hit, litOn };
      if (hit) faintHit ??= { ...hit, litOn };
      if (covered) break;
    }
    return faintHit;
  }

  // The character of an HTML element's text under the mouse.
  _textGlyphAt(root, x, y) {
    if (!contains(root.getBoundingClientRect(), x, y)) return null;
    return this._textGlyphs(root).find(g => contains(g, x, y)) ?? null;
  }

  // Every character an HTML element shows, as glyphText.js describes them.
  _textGlyphs(root) {
    const glyphs = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      let index = 0;
      for (const glyph of node.data) {
        if (glyph.trim()) {
          const range = document.createRange();
          range.setStart(node, index);
          range.setEnd(node, index + glyph.length);
          const { left, top, right, bottom } = range.getBoundingClientRect();
          if (right > left) glyphs.push({ glyph, range, left, top, right, bottom, source: node, index, text: node.data });
        }
        index += glyph.length;
      }
    }
    return glyphs;
  }

  // Every glyph a canvas layer shows, as glyphText.js describes them.
  _canvasGlyphs({ ctx, litOn }) {
    const rect = ctx.canvas.getBoundingClientRect();
    const sx = rect.width / ctx.canvas.width;
    const sy = rect.height / ctx.canvas.height;
    return ctx.glyphLog.glyphs().map(({ box, ...hit }) => ({
      glyph: hit.glyph, hit, litOn,
      left: rect.left + box.left * sx, right: rect.left + box.right * sx,
      top: rect.top + box.top * sy, bottom: rect.top + box.bottom * sy,
      source: hit.entry, index: hit.index, text: hit.entry.text,
    }));
  }

  // The glyph a press took hold of, and all those on show with it. Looked up
  // afresh each time, since the canvas is redrawn under the drag.
  _grabbed() {
    const { x, y } = this.press;
    const { ui } = this.game;
    const pick = (glyphs) => {
      const start = nearestGlyph(glyphs, x, y, GRAB_REACH);
      return start && { glyphs, start };
    };
    if (contains(ui.menu.getBoundingClientRect(), x, y)) return pick(this._textGlyphs(ui.menu));
    if (!contains(this.canvasClip.getBoundingClientRect(), x, y)) return pick(this._textGlyphs(ui.overlay));
    for (const layer of this._layers) {
      const grabbed = pick(this._canvasGlyphs(layer));
      if (grabbed) return grabbed;
      const { canvas, glyphLog } = layer.ctx;
      const rect = canvas.getBoundingClientRect();
      if (glyphLog.at((x - rect.left) * canvas.width / rect.width, (y - rect.top) * canvas.height / rect.height).covered) return null;
    }
    return null;
  }

  // The text dragged over so far (see runTo), or null if the drag began on nothing.
  _dragRun() {
    const grabbed = this._grabbed();
    return grabbed && runTo(grabbed.glyphs, grabbed.start, this.mouse.x, this.mouse.y);
  }

  _lightText(ranges) {
    const highlights = globalThis.CSS?.highlights;
    if (!highlights) return;
    if (ranges.length) highlights.set(HIGHLIGHT_NAME, new Highlight(...ranges));
    else highlights.delete(HIGHLIGHT_NAME);
  }

  /** Light the glyph under the mouse. Runs after the whole frame is drawn. */
  render() {
    if (!this._gameRunning) {
      this._rest(); // the run ended under the mouse
      const onLaunch = this.pointer && this.game.launchButtonSystem.isOver(this.pointer.x, this.pointer.y);
      this.game.renderer.fgCanvas.style.cursor = onLaunch ? 'pointer' : 'default';
      return;
    }
    if (!this.mouse) {
      this.game.renderer.fgCanvas.style.cursor = 'default';
      return;
    }
    if (this.press?.dragging) {
      const run = this._dragRun()?.glyphs ?? [];
      this._lightText(run.filter(g => g.range).map(g => g.range));
      for (const { litOn, hit } of run) if (litOn) GlyphLog.drawHighlight(litOn, hit);
      this.game.renderer.fgCanvas.style.cursor = 'text';
      return;
    }
    const hit = this._glyphAtMouse();
    this._lightText(hit?.range ? [hit.range] : []);
    if (hit?.litOn) GlyphLog.drawHighlight(hit.litOn, hit);
    this.game.renderer.fgCanvas.style.cursor = hit ? 'pointer' : 'default';
  }

  async _copy(text) {
    const line = text.replace(/\n/g, ' ');
    const shown = line.length > SHOWN_MAX ? `${line.slice(0, SHOWN_MAX).trimEnd()}\u2026` : line;
    try {
      await navigator.clipboard.writeText(text);
      this._say(`copied ${shown} to clipboard\n${KEYBOARD_NOTE}`);
    } catch (err) {
      console.error('Glyph copy failed:', err);
      this._say(`could not copy ${shown} to clipboard\n${KEYBOARD_NOTE}`);
    }
  }

  _say(text) {
    this.messageBox.textContent = text;
    this.messageBox.classList.remove('hidden');
    clearTimeout(this.messageTimer);
    this.messageTimer = setTimeout(() => this.messageBox.classList.add('hidden'), MESSAGE_MS);
  }
}
