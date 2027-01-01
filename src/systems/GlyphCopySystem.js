import { GlyphLog } from '../rendering/GlyphLog.js';

const MESSAGE_MS = 3000;
const KEYBOARD_NOTE = 'NOTE: Pure Rogue only accepts keyboard input';
const HIGHLIGHT_NAME = 'glyph-copy'; // ::highlight(glyph-copy) in assets/styles.css

function contains(rect, x, y) {
  return x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom;
}

/**
 * GlyphCopySystem — hover a glyph with the mouse and it lights up; click it and
 * it is on the clipboard.
 *
 * Canvas glyphs come from each layer's GlyphLog, topmost layer first. The
 * status bar and menus are HTML, so their characters are found with a Range.
 *
 * The mouse never plays the game, so this only runs while the mouse is the
 * thing being used: any key puts the highlight away until the mouse moves
 * again. A mouse left resting on the screen never lights up passing enemies.
 */
export class GlyphCopySystem {
  constructor(game) {
    this.game = game;
    this.mouse = null; // { x, y } in page space while the mouse is in use, else null
    this.messageTimer = null;
    this.messageBox = document.getElementById('glyph-copy-message');
    this.canvasClip = document.getElementById('canvas-clip');
    this.container = document.getElementById('game-container');

    window.addEventListener('mousemove', (e) => this._follow(e));
    window.addEventListener('mousedown', (e) => {
      this._follow(e);
      // Leave the focus where it is, so a glyph can be copied mid-sentence
      // into a text box beside the game.
      if (this._glyphAtMouse()) e.preventDefault();
    });
    window.addEventListener('click', (e) => {
      this._follow(e);
      const hit = this._glyphAtMouse();
      if (hit) this._copy(hit.glyph);
    });
    window.addEventListener('keydown', () => this._rest(), true);
    window.addEventListener('blur', () => this._rest());
    document.addEventListener('mouseleave', () => this._rest());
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

  _follow(e) {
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
    for (const { ctx } of this._layers) ctx.glyphLog.stop();
    this._lightText(null);
    this.game.renderer.fgCanvas.style.cursor = 'default';
  }

  _glyphAtMouse() {
    if (!this.mouse) return null;
    const { x, y } = this.mouse;
    const { ui } = this.game;
    if (this.game.launchButtonSystem.isOver(x, y)) return null; // that click starts the game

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
    const range = document.createRange();
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      let offset = 0;
      for (const glyph of node.data) {
        range.setStart(node, offset);
        offset += glyph.length;
        range.setEnd(node, offset);
        if (glyph.trim() && contains(range.getBoundingClientRect(), x, y)) return { glyph, range };
      }
    }
    return null;
  }

  _lightText(range) {
    const highlights = globalThis.CSS?.highlights;
    if (!highlights) return;
    if (range) highlights.set(HIGHLIGHT_NAME, new Highlight(range));
    else highlights.delete(HIGHLIGHT_NAME);
  }

  /** Light the glyph under the mouse. Runs after the whole frame is drawn. */
  render() {
    if (!this.mouse) return;
    const hit = this._glyphAtMouse();
    this._lightText(hit?.range ?? null);
    if (hit?.litOn) GlyphLog.drawHighlight(hit.litOn, hit);
    const clickable = hit || this.game.launchButtonSystem.isOver(this.mouse.x, this.mouse.y);
    this.game.renderer.fgCanvas.style.cursor = clickable ? 'pointer' : 'default';
  }

  async _copy(glyph) {
    try {
      await navigator.clipboard.writeText(glyph);
      this._say(`copied ${glyph} to clipboard\n${KEYBOARD_NOTE}`);
    } catch (err) {
      console.error('Glyph copy failed:', err);
      this._say(`could not copy ${glyph} to clipboard\n${KEYBOARD_NOTE}`);
    }
  }

  _say(text) {
    this.messageBox.textContent = text;
    this.messageBox.classList.remove('hidden');
    clearTimeout(this.messageTimer);
    this.messageTimer = setTimeout(() => this.messageBox.classList.add('hidden'), MESSAGE_MS);
  }
}
