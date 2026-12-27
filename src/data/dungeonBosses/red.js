/**
 * Red-zone Dungeon Boss spec: the Chained (claudedocs/dungeon-boss-red.md).
 *
 * Tuning lives on the entity (src/entities/TheChained.js); this file carries
 * what it looks like. Red departs from the Green template: one phase, no
 * temptation finale. The Attuned's free damage is the temptation, and
 * refusing it means breaking the chains (slice 3).
 *
 * Art is ASCII, like every enemy (CLAUDE.md, Character Encoding Rule), drawn
 * one glyph per cell around the face's middle.
 */

export const RED_CHAINED_SPEC = {
  id: 'red_chained',
  zone: 'red',

  // The grotesque face, after the Cyan zone boss (LakeBoss): one bulging eye
  // and one small one, a nose, and a mouth of teeth. Every row is the same
  // width; a space is no glyph. The eyes are drawn on their own (`eyes`) so
  // they can look at what the Chained hates.
  face: [
    ' _.---._ ',
    '/       \\',
    '|   ^   |',
    '|<VVVVV>|',
    '\\_^^^^^_/',
  ],
  // [row, col, glyph] — row 1 is left open in `face` for these.
  eyes: [[1, 2, 'O'], [1, 6, 'o']],

  // Each fist, around its middle: a massive two-row block.
  fist: ['nMn', '(#)'],

  // The chains, link by link: a round link, then one seen edge-on, which
  // takes the glyph of the way the chain runs there. The staple each is
  // driven into is a fixture in the wall (TheChainedSystem).
  chainLink: 'o',
  chainEdge: { flat: '-', steep: '|', down: '\\', up: '/' },
  staple: 'O',

  colors: {
    face:  '#c25a3c',
    teeth: '#e8dcc0',
    eyes:  '#ffe9a0',
    arm:   '#9c4a34',
    fist:  '#b85a40',
    cuff:  '#8a8a92',
    chain: '#6e6e78',
    staple: '#4e4e58',
    hpBar: '#c25a3c',
  },
};
