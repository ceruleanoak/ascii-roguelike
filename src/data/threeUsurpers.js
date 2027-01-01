// The Three Usurpers: the Gray's Z room, a hand-authored map
// (src/systems/threeUsurpersRoom.js). It is the hint that the Mist Battle takes
// three heroes; nothing in it says so outright.
//
// A stone crown, far bigger than a head, has settled into the ground with its
// west side deepest. It had three points. The middle one still stands full
// height, the east one leans out, and the west one has snapped off and lies
// where it fell, its rubble between it and the break. Each point rose over a
// socket in the band, and every socket is empty.
//
// Three stone figures stand before it. The first is at the band, under the
// middle point, as near as anyone got. The second has gone round to the east.
// The third hangs back in the west, by the fallen point. The inscription is on
// the way in from the south, before any of them, a little east of the lane.
//
// Legend (one character per 16px cell, 30x30, row 0 at the top):
//   ' '  open ground (the room's own dressing may grow, outside the halo)
//   '^'  a point's tip (solid)       '#'  the crown's stone (solid)
//   'o'  an empty socket (solid)     '<'  the fallen point's tip (solid)
//   '.' ','  rubble                  ':'  a crack in the ground
//   '@'  a stone figure (solid)      'I'  the inscription
//   '-'  the court before the crown, kept bare so nothing grows between the figures
//
// The exit lanes (cols/rows 13-17, three cells in from each exit) stay ' '.

export const THREE_USURPERS_MAP = [
  '                              ', // 0
  '                              ', // 1
  '                              ', // 2
  '              ^               ', // 3
  '              #               ', // 4
  '             ###        ^     ', // 5
  '             ###       ##     ', // 6
  '             ####     ###     ', // 7
  '       .    #####    ###      ', // 8
  '      ##    ######  ####      ', // 9
  '     .####.#############      ', // 10
  '      ##################      ', // 11
  '    . ##o#####o#####o##       ', // 12
  '    ,: ###############  :     ', // 13
  '   , .  :#########  :         ', // 14
  '    ##. --:----@-------       ', // 15
  '   <###,------------:--       ', // 16
  '     #. -@------------@       ', // 17
  '      . ---------------       ', // 18
  '        ---------------       ', // 19
  '        ---------I-----       ', // 20
  '                              ', // 21
  '                              ', // 22
  '                              ', // 23
  '                              ', // 24
  '                              ', // 25
  '                              ', // 26
  '                              ', // 27
  '                              ', // 28
  '                              ', // 29
];

// Map character → the prop laid there.
export const THREE_USURPERS_TILES = {
  '^': { char: '☗', name: 'crown point', color: '#8d897c', solid: true },
  '#': { char: '〓', name: 'crown', color: '#6a675d', solid: true },
  'o': { char: '⬙', name: 'empty socket', color: '#3a3833', solid: true },
  '<': { char: '⬖', name: 'fallen point', color: '#8d897c', solid: true },
  '@': { char: '@', name: 'stone figure', color: '#77777c', solid: true },
  '.': { char: '▖', name: 'rubble', color: '#57544c' },
  ',': { char: '▗', name: 'rubble', color: '#57544c' },
  ':': { char: '⸽', name: 'crack', color: '#45433d' },
};

export const THREE_USURPERS_STONE = { char: '⎍', color: '#b8ae98' };

export const THREE_USURPERS_LINES = [
  'Three Usurpers',
  'The meaning of this inscription is unclear.',
];
