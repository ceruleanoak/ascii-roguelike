import { getItemData } from '../data/items.js';

/**
 * LogSystem — the Log: the last few alerts the pickup box showed, newest
 * first, so one that was replaced before it could be read isn't lost; and
 * among them what the player did to Background Objects (objectLog.js), which
 * no box shows.
 *
 * MenuSystem._showAlert records every alert as it shows it. The player reads
 * the Log in the TAB overlay: with TAB held, the left arrow opens it over the
 * inventory and the right arrow closes it (BottlesColumnSystem.stepArrow, which
 * owns the arrow keys there; InventoryOverlay draws it).
 *
 * The same lines are kept as text in the page (#log-text), unseen, because the
 * canvas can't be read by a screen reader or an AI playtester.
 */
export const LOG_LENGTH = 10;

export class LogSystem {
  constructor(game) {
    this.game = game;
    this.entries = [];   // { glyph, text, color, interaction, times }, newest first
    this.isOpen = false; // the Log is showing in place of the inventory
  }

  /**
   * Record an alert as it is shown. The box leaves out a known item's name
   * (it shows a bare glyph, or glyph and ×N), but the Log is read later and
   * out of context, so the name goes back in. An alert identical to the
   * newest entry isn't written twice: mashing SPACE at an empty Press would
   * otherwise push everything else out.
   */
  record({ glyph, text, color, count = null }) {
    const line = glyph && (count !== null || !text)
      ? [(getItemData(glyph)?.name ?? glyph).toUpperCase(), count !== null ? `×${count}` : ''].join(' ').trim()
      : text;
    const newest = this.entries[0];
    if (newest && newest.glyph === glyph && newest.text === line) return;
    this._write({ glyph, text: line, color });
  }

  /**
   * Record something the player did to a Background Object. Doing the same
   * again counts up on the line already there (CUT TALL GRASS ×6).
   */
  recordInteraction({ glyph, text, color }) {
    const newest = this.entries[0];
    if (newest?.interaction === text) {
      newest.times++;
      newest.text = `${text} ×${newest.times}`;
      this._mirror();
      return;
    }
    this._write({ glyph, text, color, interaction: text, times: 1 });
  }

  // When the Log is full the oldest interaction makes room before any alert does: a
  // walk through the bushes must not push out what the player was told.
  _write(entry) {
    this.entries.unshift(entry);
    if (this.entries.length > LOG_LENGTH) {
      const oldestInteraction = this.entries.findLastIndex((e, i) => i > 0 && e.interaction);
      this.entries.splice(oldestInteraction === -1 ? LOG_LENGTH : oldestInteraction, 1);
    }
    this._mirror();
  }

  _mirror() {
    document.getElementById('log-text').textContent = this.entries.map(e => e.text).join('\n');
  }

  open() { this.isOpen = true; }

  close() { this.isOpen = false; }

  /** A new run has no alerts behind it. */
  clear() {
    this.entries = [];
    this.isOpen = false;
    this._mirror();
  }
}
