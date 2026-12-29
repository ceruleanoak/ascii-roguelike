// The CheatMenu TRINE folder: picks the three lost characters and their gear
// for the BOSSES Mist Battle entries (MistBattleSystem.testPicks; the pick
// shape is in testSnapshots.js). Anything left unpicked stays random.
//
//   TRINE
//     BODY 1 / BODY 2 / BODY 3 — CHARACTER, MELEE, RANGED, UTILITY, ARMOR,
//                                CONSUMABLE: one list each, RANDOM first,
//                                then NONE (empty), then the pool
//     SET — LAST LOST (the run's last three mist-out snapshots), LAST BATTLE
//           (the Trine of the last Mist Battle started), ALL RANDOM
//
// The current pick of a list carries a ● after its name, and a body folder's
// label names its character.
import { ITEMS } from '../../data/items.js';
import { CHARACTER_TYPES } from '../../data/characters.js';
import { TEST_PICK_SLOTS, isPinned } from './testSnapshots.js';
import { MIST_BATTLE_LOST } from '../MistBattleSystem.js';

const PICK_TYPE = 'trine_pick';
const SET_TYPE = 'trine_set';
const DIM = '#555555';
const MARK = ' ●';

// A pick value and a list value are the same choice: undefined, null or the char.
const sameChoice = (value, char) => (value === undefined || value === null ? value === char : value.char === char);

function choiceEntries(body, field, index, chars, current) {
  const entry = (char, glyph, name, color) => ({
    char: glyph, name: name + (sameChoice(current, char) ? MARK : ''), color,
    type: PICK_TYPE, body, field, index, value: char,
  });
  return [
    entry(undefined, '?', 'RANDOM', '#aaaaaa'),
    entry(null, '·', 'NONE', '#888888'),
    ...chars.map(char => entry(char, char, ITEMS[char]?.name ?? char, ITEMS[char]?.color ?? '#ffffff')),
  ];
}

function characterEntries(mist, body) {
  const picks = mist.testPicks;
  const current = picks[body].characterType;
  const heldElsewhere = new Set(picks.filter((_, i) => i !== body).map(p => p.characterType).filter(Boolean));
  const random = { char: '?', name: 'RANDOM' + (current === undefined ? MARK : ''), color: '#aaaaaa',
    type: PICK_TYPE, body, field: 'characterType', value: undefined };
  return [random, ...Object.entries(CHARACTER_TYPES).map(([type, data]) => ({
    char: '@',
    name: data.name + (current === type ? MARK : ''),
    // Three distinct characters, as the mist takes them: one another body
    // holds is shown dim and can't be picked.
    color: heldElsewhere.has(type) ? DIM : data.color,
    disabled: heldElsewhere.has(type),
    type: PICK_TYPE, body, field: 'characterType', value: type,
  }))];
}

function bodyFolder(mist, body) {
  const pick = mist.testPicks[body];
  const pools = mist.loadoutPools();
  const character = CHARACTER_TYPES[pick.characterType];
  const folders = [
    { name: 'CHARACTER', char: '@', color: character?.color ?? '#aaaaaa', items: characterEntries(mist, body) },
    ...TEST_PICK_SLOTS.map((kind, i) => ({
      name: kind.toUpperCase(),
      items: choiceEntries(body, 'quickSlots', i, pools[kind], pick.quickSlots[i]),
    })),
    { name: 'ARMOR', items: choiceEntries(body, 'armor', null, pools.armor, pick.armor) },
    { name: 'CONSUMABLE', items: choiceEntries(body, 'consumables', 0, pools.consumables, pick.consumables[0]) },
  ];
  return {
    name: `BODY ${body + 1}: ${character ? character.name.toUpperCase() : isPinned(pick) ? 'SET' : 'RANDOM'}`,
    char: character ? '@' : '?',
    color: character?.color ?? '#aaaaaa',
    children: folders,
  };
}

/** The TRINE folder, as CheatMenu.buildTree adds it. */
export function buildTrineFolder(game) {
  const mist = game.mistBattleSystem;
  const lost = game.graySnapshots ?? [];
  const set = [
    { char: '△', name: `LAST LOST (${Math.min(lost.length, MIST_BATTLE_LOST)}/${MIST_BATTLE_LOST})`, type: SET_TYPE, set: 'lost',
      color: lost.length >= MIST_BATTLE_LOST ? '#888888' : DIM },
    { char: '▽', name: 'LAST BATTLE', type: SET_TYPE, set: 'battle', color: mist.lastBattleSnapshots ? '#888888' : DIM },
    { char: '?', name: 'ALL RANDOM', type: SET_TYPE, set: 'random', color: '#aaaaaa' },
  ];
  return {
    name: 'TRINE',
    char: '△',
    color: '#888888',
    children: [0, 1, 2].map(body => bodyFolder(mist, body)).concat({ name: 'SET', char: '△', color: '#888888', items: set }),
  };
}

/**
 * Apply a TRINE entry (CheatMenu._activateItem). Returns true when the entry
 * was one of this folder's, so the menu rebuilds in place.
 */
export function activateTrineEntry(game, entry) {
  const mist = game.mistBattleSystem;
  if (entry.type === PICK_TYPE) {
    if (entry.disabled) return true;
    const pick = mist.testPicks[entry.body];
    const value = entry.value === undefined || entry.value === null ? entry.value : { char: entry.value };
    if (entry.field === 'characterType') pick.characterType = entry.value;
    else if (entry.field === 'armor') pick.armor = value;
    else pick[entry.field][entry.index] = value;
    return true;
  }
  if (entry.type === SET_TYPE) {
    const lost = game.graySnapshots ?? [];
    if (entry.set === 'lost' && lost.length >= MIST_BATTLE_LOST) mist.pinTestSnapshots(lost.slice(-MIST_BATTLE_LOST));
    else if (entry.set === 'battle' && mist.lastBattleSnapshots) mist.pinTestSnapshots(mist.lastBattleSnapshots);
    else if (entry.set === 'random') mist.clearTestPicks();
    return true;
  }
  return false;
}
