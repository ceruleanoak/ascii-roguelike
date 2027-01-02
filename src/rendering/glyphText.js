/**
 * Turning scattered glyphs back into the text a reader sees, for dragging over
 * it with the mouse. The game draws a text box as many strings, often one
 * character at a time, so what belongs together is read off the screen: glyphs
 * side by side make a line, and lines stacked close make a block.
 *
 * A glyph here is a box in page space plus where it came from:
 *   { glyph, left, top, right, bottom, source, index, text }
 * `text` is the whole drawn string it is part of (`source` says which drawing),
 * and `index` its place in it, so blanks inside one string are kept as written.
 */

const SAME_LINE = 0.5;    // share of the smaller height two glyphs on one line overlap by
const WORD_REACH = 1.6;   // widest gap inside a line, in glyph heights
const LINE_REACH = 1.0;   // widest gap between lines, in glyph heights
const SIZE_RATIO = 1.5;   // text of clearly different sizes is not one block
const BLANK = 0.4;        // a gap wider than this, in glyph widths, was a space

const heightOf = (g) => g.bottom - g.top;
const widthOf = (g) => g.right - g.left;
const gap = (a0, a1, b0, b1) => Math.max(a0, b0) - Math.min(a1, b1); // negative: they overlap

function belongTogether(a, b) {
  const small = Math.min(heightOf(a), heightOf(b));
  const big = Math.max(heightOf(a), heightOf(b));
  if (big > small * SIZE_RATIO) return false;
  const across = gap(a.left, a.right, b.left, b.right);
  const down = gap(a.top, a.bottom, b.top, b.bottom);
  if (down <= -small * SAME_LINE) return across <= big * WORD_REACH;
  return down <= big * LINE_REACH && across <= big * SAME_LINE;
}

/** The glyph nearest a point, or null if none is within `reach` glyph heights. */
export function nearestGlyph(glyphs, x, y, reach) {
  let best = null;
  let bestDistance = Infinity;
  for (const g of glyphs) {
    const dx = Math.max(g.left - x, 0, x - g.right);
    const dy = Math.max(g.top - y, 0, y - g.bottom);
    const distance = Math.hypot(dx, dy);
    if (distance < bestDistance && distance <= reach * heightOf(g)) {
      best = g;
      bestDistance = distance;
    }
  }
  return best;
}

/** Every glyph of the text block `start` is in, as lines in reading order. */
function linesAround(glyphs, start) {
  const block = [start];
  let rest = glyphs.filter(g => g !== start);
  for (let i = 0; i < block.length; i++) {
    const apart = [];
    for (const g of rest) (belongTogether(block[i], g) ? block : apart).push(g);
    rest = apart;
  }
  const middle = (g) => (g.top + g.bottom) / 2;
  block.sort((a, b) => middle(a) - middle(b));
  const lines = [];
  for (const g of block) {
    const line = lines[lines.length - 1];
    if (line && middle(g) - middle(line[0]) < heightOf(g) * SAME_LINE) line.push(g);
    else lines.push([g]);
  }
  for (const line of lines) line.sort((a, b) => a.left - b.left);
  return lines;
}

function textOfLine(line) {
  return line.map((g, i) => {
    const before = line[i - 1];
    if (!before) return g.glyph;
    if (before.source === g.source && before.index < g.index) {
      return g.text.slice(before.index + before.glyph.length, g.index).replace(/\s+/g, ' ') + g.glyph;
    }
    return (g.left - before.right > widthOf(before) * BLANK ? ' ' : '') + g.glyph;
  }).join('');
}

/**
 * One string wrapped over several rows, rather than a list: the rows share a left
 * edge, and none but the last had room for the next row's first word.
 */
function isWrapped(lines) {
  const edge = Math.max(...lines.map(line => line[line.length - 1].right));
  return lines.slice(0, -1).every((line, i) => {
    const next = lines[i + 1];
    const wide = widthOf(next[0]);
    const brk = next.findIndex((g, k) => k > 0 && g.left - next[k - 1].right > wide * BLANK);
    const word = next[brk < 0 ? next.length - 1 : brk - 1];
    return Math.abs(next[0].left - line[0].left) < wide &&
      line[line.length - 1].right + wide + (word.right - next[0].left) > edge;
  });
}

/**
 * The run of glyphs from `start` to the point (x, y), in reading order like a
 * text selection. Above the block reaches its first glyph, below it the last.
 * @returns {{glyphs: object[], text: string}} the run, and what it says
 */
export function runTo(glyphs, start, x, y) {
  const lines = linesAround(glyphs, start);
  const flat = lines.flat();
  let end;
  const last = lines[lines.length - 1];
  if (y < lines[0][0].top) end = flat[0];
  else if (y > last[0].bottom) end = flat[flat.length - 1];
  else {
    const off = (line) => Math.max(line[0].top - y, 0, y - line[0].bottom);
    const line = lines.reduce((best, l) => (off(l) < off(best) ? l : best));
    end = line.reduce((best, g) =>
      (Math.abs((g.left + g.right) / 2 - x) < Math.abs((best.left + best.right) / 2 - x) ? g : best));
  }
  const [from, to] = [flat.indexOf(start), flat.indexOf(end)].sort((a, b) => a - b);
  const run = new Set(flat.slice(from, to + 1));
  const picked = lines.map(line => line.filter(g => run.has(g))).filter(line => line.length);
  return { glyphs: picked.flat(), text: picked.map(textOfLine).join(isWrapped(lines) ? ' ' : '\n') };
}
