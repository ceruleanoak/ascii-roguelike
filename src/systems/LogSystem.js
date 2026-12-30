import { getItemData } from '../data/items.js';

/**
 * LogSystem — the Log: the last few alerts the pickup box showed, newest
 * first, so one that was replaced before it could be read isn't lost.
 *
 * MenuSystem._showAlert records every alert as it shows it. The player reads
 * the Log in the TAB overlay: with TAB held, the left arrow opens it over the
 * inventory and the right arrow closes it (BottlesColumnSystem.stepArrow, which
 * owns the arrow keys there; InventoryOverlay draws it).
 */
export const LOG_LENGTH = 10;

export class LogSystem {
  constructor(game) {
    this.game = game;
    this.entries = [];   // { glyph, text, color }, newest first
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
    this.entries.unshift({ glyph, text: line, color });
    this.entries.length = Math.min(this.entries.length, LOG_LENGTH);
  }

  open() { this.isOpen = true; }

  close() { this.isOpen = false; }

  /** A new run has no alerts behind it. */
  clear() {
    this.entries = [];
    this.isOpen = false;
  }
}
