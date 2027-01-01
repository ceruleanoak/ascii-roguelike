// The Labyrinth's two authored rooms, built by labyrinthFloors.js: the cell a
// lost hero is held in, and the broken Pyramid. Every '#' is wall, every other
// mark not in the room's props table is bare floor. Both rooms keep the four
// staircase footprints (footprintContract.json) open and joined to the middle,
// because the Dungeon Graph decides which of them holds the stairs.

// Hero cell. Provenance (rulebook I4): whoever was held here counted the days
// on the wall their cage faced, top to bottom, until the marks ran out. Food
// was pushed in from the south-west, where the bowl still lies in its spill.
// The chain that lowered the cage hangs off the opposite wall. Cells (10-14,
// 10-14) stay clear: the Cage stands there.
export const HERO_CELL_MAP = [
  '########################',
  '########################',
  '########################',
  '##########.....#########',
  '#########......#########',
  '#######t.......h.#######',
  '######tt........hh######',
  '#####tt...........h#####',
  '####.t..............####',
  '####................####',
  '###..................###',
  '###.................####',
  '###.................####',
  '####................####',
  '####...............#####',
  '####...............#####',
  '#####..s...........#####',
  '#####.sob.........######',
  '######.s.........#######',
  '#######.........########',
  '########.......#########',
  '##########....##########',
  '########################',
  '########################',
];

export const HERO_CELL_PROPS = {
  t: { name: 'Tally',  char: '卌', color: '#6f6b62' },
  h: { name: 'Chain',  char: '⫘', color: '#5c5a58' },
  b: { name: 'Bowl',   char: '⌣', color: '#8a6f4d' },
  o: { name: 'Spill',  char: '∘', color: '#5a4a38' },
  s: { name: 'Straw',  char: '⸬', color: '#6e6238' },
};

// Broken Pyramid. It was built like every other Pyramid: three Slots, one above
// two. The roof came in from the north-east, took the top Slot's right bracket
// and the lower right Slot's whole face, and its rubble lies in the line it
// fell. The lower left Slot only lost its left bracket, to the crack that runs
// up from it. None of the three shows what it held.
export const BROKEN_PYRAMID_MAP = [
  '########################',
  '########################',
  '#################..#####',
  '#######........r.rr#####',
  '######.........rqrr#####',
  '#####.........rqr..#####',
  '#####.........q.r...####',
  '####.........qr......###',
  '####.......[.q.......###',
  '####........q].......###',
  '###..................###',
  '###...c............q.###',
  '###....c............####',
  '####...c.........q..####',
  '####....c]....[.r...####',
  '####............qr..####',
  '####...........]..q.####',
  '#####...............####',
  '#####..............#####',
  '#####.............######',
  '#######..........#######',
  '##########....##########',
  '########################',
  '########################',
];

const SLOT_STONE = '#554f3d'; // SLOT_CHROME.STONE, kept import-free like the other room maps

export const BROKEN_PYRAMID_PROPS = {
  '[': { name: 'Broken Slot', char: '[', color: SLOT_STONE },
  ']': { name: 'Broken Slot', char: ']', color: SLOT_STONE },
  r: { name: 'Rubble', char: '▖', color: '#6a6250' },
  q: { name: 'Rubble', char: '▗', color: '#4f4a3c' },
  c: { name: 'Crack',  char: '⸽', color: '#48443a' },
};
