// The Forge Room (GLOSSARY.md) — an authored, dressed floor of Red's Dungeon,
// built by DungeonFloorGenerator.generateForgeRoom.
//
// Provenance (rulebook I4). The Smith cut the hearth into the north wall and
// everything else follows from the heat: the bellows stand at the hearth's
// side, the anvil two steps south of it so hot metal travels least, the trough
// one more step on for quenching. Bars wait along the west wall, nearest the
// hearth; finished work hangs on the cool east wall. Sparks and scale lie
// where the hammer throws them, between hearth and trough. South, by the way
// out, stand the blades nobody came back for (rulebook S6).
//
// The room is smaller than the 24x24 floor: every '#' is wall. Row 20,
// column 12 is the way back up (footprintContract.json) and column 12 runs
// clear from it to the Smith.
export const FORGE_MAP = [
  '########################',
  '########################',
  '########################',
  '########################',
  '########################',
  '########################',
  '########HHHH############',
  '######.BHHHH...r.r.#####',
  '######..*.*........#####',
  '######i...S........#####',
  '######ii..A........#####',
  '######i.*..,.......#####',
  '######...,Q.......r#####',
  '######....,........#####',
  '######.............#####',
  '#######............#####',
  '########.........#######',
  '########......d..#######',
  '########..o....d.#######',
  '########.....d..########',
  '#########.......########',
  '##########.....#########',
  '########################',
  '########################',
];

// Props are `yard_prop` Background Object variants, as the Alchemy Lab's are
// (LAB_PROPS). All are dimmer than the Smith, who is what the player uses
// (rulebook G4). Solid ones stay out of the collision map (G6).
export const FORGE_PROPS = {
  H: { name: 'hearth',  char: '∷', color: '#c8501c', solid: true },
  B: { name: 'bellows', char: '⧓', color: '#8a5a34', solid: true },
  A: { name: 'anvil',   char: '⧗', color: '#8c8c9c', solid: true },
  Q: { name: 'trough',  char: '⊔', color: '#4a6a8a', solid: true },
  i: { name: 'bars',    char: '▰', color: '#6e5a54', solid: true },
  r: { name: 'rack',    char: 'ǂ', color: '#7a6248', solid: false },
  '*': { name: 'spark', char: '⁕', color: '#a04a24', solid: false },
  ',': { name: 'scale', char: '∴', color: '#54443e', solid: false },
  // Unclaimed blades, and the one bucket that never made it back to the trough.
  d: { name: 'blade',   char: '⏚', color: '#5e5a62', solid: false },
  o: { name: 'bucket',  char: 'Ʊ', color: '#5a5048', solid: false },
};

export const FORGE_SMITH_CHAR = 'S';
