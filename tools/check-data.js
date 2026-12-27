#!/usr/bin/env node
// Data-integrity gate for the static registries in src/data/.
//
// The bug corpus keeps producing a silent-lookup family that is always
// statically checkable and never noticed until play:
//   - #162  duplicate `ITEMS` key (`∿` Ruby Whip shadowed by Primal Potion)
//   - #124  gem `(` shadowed by Remote Bomb via the two-tier getItemData check
//   - #133  enemy affinity 'aberration' not an AFFINITY_POOLS key → empty drops
//   - #90   dropTable 'basic' not an AFFINITY_POOLS key → dead crystal drops
//   - #114  crafted intermediate in ITEMS but absent from INGREDIENTS → "Unknown"
//   - #65   rarity weight arithmetic zeroing an entire tier out
//
// This gate fails the build on any new instance of those shapes, so the family
// can only regress by editing this file's allowlists (each with a bug reference).
//
// Run directly: `node tools/check-data.js` — also wired into `npm run build`
// alongside check:arch.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ITEMS, INGREDIENTS, AFFINITY_POOLS, RARITY, RARITY_PROFILES, ITEM_TYPES, getItemData }
  from '../src/data/items.js';
import { ZONES } from '../src/data/zones.js';
import { RECIPES } from '../src/data/recipes.js';
import { ENEMIES } from '../src/data/enemies.js';
import { BACKGROUND_OBJECTS } from '../src/game/GameConfig.js';
import { SECRET_PATTERNS } from '../src/data/exitLetters.js';
import { normalizeOfferSteps } from '../src/systems/ExitSystem.js';
import { pickWeaponTutorial } from '../src/data/dungeon/weaponTutorials.js';
import { proveTemplate } from '../src/data/dungeon/progressionSolver.js';
import { validateTemplateFixtures } from '../src/data/dungeon/fixtureSchema.js';
import { reservedFootprintCells } from '../src/data/dungeon/footprints.js';
import { SPELLS } from '../src/data/spells.js';
import * as LOOK_HERE from '../src/data/lookHereLines.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const itemsSource = readFileSync(join(root, 'src/data/items.js'), 'utf8');
const ingredientsSource = readFileSync(join(root, 'src/data/ingredients.js'), 'utf8');
const enemiesSource = readFileSync(join(root, 'src/data/enemies.js'), 'utf8');

let failed = false;
function fail(msg) { failed = true; console.error(`  FAIL  ${msg}`); }
function warn(msg) { console.log(`  warn  ${msg}`); }

// ── Source scan: literal duplicate keys inside one object literal ──────────
// A duplicate key in a JS object literal silently keeps the last definition
// (#162), so it is invisible to any runtime inspection of the resulting
// object — it can only be caught by reading the source text.
function scanLiteralKeys(sourceText, varName) {
  // Strip comments conservatively; data files don't put comment markers or
  // braces inside string literals in practice, and the scanner validates its
  // own output by requiring a sane entry count before reporting duplicates.
  const stripped = sourceText.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
  const start = stripped.search(new RegExp(`(?:export const|const)\\s+${varName}\\s*=\\s*\\{`));
  if (start === -1) return null;
  let i = stripped.indexOf('{', start);
  let depth = 0;
  let expectKey = true;
  const keys = [];
  for (; i < stripped.length; i++) {
    const ch = stripped[i];
    if (ch === '{') { depth++; continue; }
    if (ch === '}') {
      depth--;
      if (depth === 0) break;
      continue;
    }
    if (depth !== 1) continue;
    if (ch === ',') { expectKey = true; continue; }
    if (!expectKey || /\s/.test(ch)) continue;
    const m = stripped.slice(i).match(/^(?:'([^']*)'|"([^"]*)"|([A-Za-z_$][\w$]*))\s*:/);
    if (m) keys.push(m[1] ?? m[2] ?? m[3]);
    expectKey = false;
  }
  return keys;
}

function reportDuplicates(keys, label, allowlist = {}) {
  if (!keys || keys.length < 10) {
    warn(`${label}: source scan found ${keys ? keys.length : 0} keys — scanner may have mis-parsed; duplicate check skipped`);
    return;
  }
  console.log(`  ok    ${label}: ${keys.length} literal keys scanned`);
  const seen = new Map();
  for (const k of keys) seen.set(k, (seen.get(k) ?? 0) + 1);
  for (const [k, n] of seen) {
    if (n === 1) continue;
    if (allowlist[k]) { warn(`${label}: duplicate key '${k}' (${n}x): ${allowlist[k]}`); continue; }
    fail(`${label}: duplicate literal key '${k}' defined ${n}x — last definition silently wins (#162 pattern)`);
  }
}

// Pre-existing duplicates stay visible as warns with their bug reference until
// resolved; any NEW duplicate still fails the gate.
reportDuplicates(scanLiteralKeys(itemsSource, 'ITEMS'), 'ITEMS', {
  '∿': '#162 open — Ruby Whip needs re-keying to a free char (authorial call)',
});
reportDuplicates(scanLiteralKeys(ingredientsSource, 'INGREDIENTS'), 'INGREDIENTS');

// Every ingredient's `value` feeds pawn payouts and shop coin cost — a missing
// or non-numeric value would silently price every recipe using it at 0.
const RARITY_VALUES = new Set(Object.values(RARITY));
for (const [char, ingredient] of Object.entries(INGREDIENTS)) {
  if (!Number.isFinite(ingredient.value) || ingredient.value < 0) {
    fail(`INGREDIENTS['${char}'] (${ingredient.name}) has no valid value — pawn and shop pricing read it`);
  }
  if (!RARITY_VALUES.has(ingredient.rarity)) {
    fail(`INGREDIENTS['${char}'] (${ingredient.name}) has no valid rarity — padding and tier read it`);
  }
}
// Items' rarity drives recipe-input value, shop treasure count and tier.
for (const [char, item] of Object.entries(ITEMS)) {
  if (!RARITY_VALUES.has(item.rarity)) {
    fail(`ITEMS['${char}'] (${item.name ?? '?'}) has no valid rarity — shop pricing and tier read it`);
  }
  // `zones` restricts Home Zone to the listed zone keys; an unknown key or an
  // empty list would silently strand the item (never stocked).
  if (item.zones !== undefined) {
    if (!Array.isArray(item.zones) || item.zones.length === 0) {
      fail(`ITEMS['${char}'] (${item.name ?? '?'}) zones must be a non-empty array of zone keys`);
    }
    for (const zone of item.zones ?? []) {
      if (!(zone in ZONES)) fail(`ITEMS['${char}'] (${item.name ?? '?'}) zones lists unknown zone '${zone}'`);
    }
  }
}
reportDuplicates((scanLiteralKeys(enemiesSource, 'ENEMIES') ?? []).map(String), 'ENEMIES');

// ── ITEMS ∩ INGREDIENTS overlap ────────────────────────────────────────────
// getItemData resolves alnum chars as ingredients first, everything else as
// ITEMS first — so overlaps split into two classes:
//   - Sanctioned dual registration: a crafted intermediate deliberately lives
//     in BOTH tables under one identity (#114's fix shape, ADR-backlog
//     2026-06-19). Detected by matching names + ITEMS type INGREDIENT.
//   - Shadowing: two different things share a char; non-alnum resolves as the
//     ITEM and the ingredient silently vanishes from getItemData paths (#124).
const SHADOWED_CHARS_ALLOWLIST = {};
for (const ing of Object.keys(INGREDIENTS)) {
  const itemDef = ITEMS[ing];
  if (!itemDef) continue;
  if (/^[a-zA-Z0-9]$/.test(ing)) {
    warn(`'${ing}' exists in both ITEMS and INGREDIENTS — alnum chars resolve as ingredient first`);
    continue;
  }
  const dualRegistration = itemDef.type === ITEM_TYPES.INGREDIENT
    && itemDef.name === INGREDIENTS[ing].name;
  if (dualRegistration) continue;
  if (SHADOWED_CHARS_ALLOWLIST[ing]) {
    warn(`'${ing}' shadowed (${SHADOWED_CHARS_ALLOWLIST[ing]})`);
    continue;
  }
  fail(`'${ing}' exists in both ITEMS (${itemDef.name ?? '?'}) and INGREDIENTS (${INGREDIENTS[ing].name}) with different identities — non-alnum resolves as ITEM first, silently shadowing the ingredient (#124 pattern)`);
}

// ── AFFINITY_POOLS referential integrity ───────────────────────────────────
// Every pooled char must resolve somewhere, or drops silently vanish (#90's
// empty-yield shape at the pool level).
const knownChars = new Set([...Object.keys(ITEMS), ...Object.keys(INGREDIENTS)]);
const poolNames = new Set(Object.keys(AFFINITY_POOLS));
for (const [pool, categories] of Object.entries(AFFINITY_POOLS)) {
  for (const [category, rarities] of Object.entries(categories)) {
    for (const [rarity, chars] of Object.entries(rarities)) {
      for (const ch of chars) {
        if (!knownChars.has(ch)) fail(`AFFINITY_POOLS.${pool}.${category}.${rarity}: '${ch}' resolves to nothing (not in ITEMS or INGREDIENTS)`);
      }
    }
  }
}

// ── Enemy affinities ⊆ AFFINITY_POOLS ──────────────────────────────────────
// mergeAffinityPools silently skips unknown affinity names, so a typo'd
// affinity means "this enemy drops nothing" with no error anywhere (#133).
const AFFINITY_ALLOWLIST = {
  // '#218 — Sniper ('1') declares 'frost'; whether the elite drops loot at all
  // is an open design call, not a typo fix.
  frost: '#218',
};
for (const [key, enemy] of Object.entries(ENEMIES)) {
  for (const affinity of enemy.affinities ?? []) {
    if (poolNames.has(affinity)) continue;
    if (AFFINITY_ALLOWLIST[affinity]) { warn(`ENEMIES['${key}'] affinity '${affinity}' unresolved: ${AFFINITY_ALLOWLIST[affinity]}`); continue; }
    fail(`ENEMIES['${key}'] affinity '${affinity}' is not an AFFINITY_POOLS key — all its drops resolve to empty (#133 pattern)`);
  }
}

// ── Recipe inputs/results resolve ─────────────────────────────────────────
for (const recipe of RECIPES) {
  for (const slot of ['left', 'right', 'result']) {
    const ch = recipe[slot];
    if (typeof ch === 'string' && ch.length > 0 && !knownChars.has(ch) && !isIngredientChar(ch)) {
      fail(`recipe '${recipe.name ?? '?'}': ${slot} char '${ch}' resolves to nothing`);
    }
  }
}
function isIngredientChar(ch) { return Boolean(getItemData(ch)); }

// ── Crafted-intermediate dual registration (#114) ──────────────────────────
// A recipe result typed INGREDIENT must also exist in INGREDIENTS — display
// lookups resolve through INGREDIENTS[char] only and render "Unknown" otherwise.
const recipeResults = new Set(RECIPES.map(r => r.result));
for (const [key, def] of Object.entries(ITEMS)) {
  if (def.type === 'INGREDIENT' && recipeResults.has(key) && !INGREDIENTS[key]) {
    fail(`ITEMS['${key}'] (${def.name ?? '?'}) is an INGREDIENT-typed recipe result but has no INGREDIENTS entry — crafting-menu display renders "Unknown" (#114 pattern)`);
  }
}

// ── dropTable literals ⊆ AFFINITY_POOLS ────────────────────────────────────
// generateEnemyDrops treats a plain string as an AFFINITY_POOLS lookup; an
// unknown value yields nothing, silently (#90). Scanned across src/ because
// the values are authored next to room/zone content, not in one file.
const DROP_TABLE_ALLOWLIST = {
  basic: '#90 — default mineral-formation rocks; pool choice is an open design call',
};
const srcDirFiles = [];
import { readdirSync, statSync } from 'node:fs';
(function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full);
    else if (entry.endsWith('.js')) srcDirFiles.push(full);
  }
})(join(root, 'src'));
const dropTableRe = /dropTable:\s*'([^']+)'/g;
const declaredDropTables = new Set();
for (const file of srcDirFiles) {
  const src = readFileSync(file, 'utf8');
  let m;
  while ((m = dropTableRe.exec(src))) declaredDropTables.add(m[1]);
}
for (const name of declaredDropTables) {
  if (poolNames.has(name)) continue;
  if (DROP_TABLE_ALLOWLIST[name]) { warn(`dropTable '${name}' unresolved: ${DROP_TABLE_ALLOWLIST[name]}`); continue; }
  fail(`dropTable '${name}' is not an AFFINITY_POOLS key and not allowlisted — every roll against it yields nothing (#90 pattern)`);
}

// ── Rarity-weight arithmetic (#65 regression guard) ────────────────────────
// getWeightedRandomFromPool multiplies RARITY_WEIGHTS[rarity] × profile[rarity]
// and skips tiers whose product is <= 0. Mirrored here (RARITY_WEIGHTS is not
// exported); if the real table drifts from this copy the check degrades to a
// false negative, never a false positive.
const RARITY_WEIGHTS_MIRROR = { [RARITY.COMMON]: 100, [RARITY.UNCOMMON]: 30, [RARITY.RARE]: 10, [RARITY.EPIC]: 2 };
for (const [tierName, profile] of Object.entries(RARITY_PROFILES)) {
  for (const [rarity, profileWeight] of Object.entries(profile)) {
    const product = (RARITY_WEIGHTS_MIRROR[rarity] ?? 1) * profileWeight;
    // weak.RARE = 0.02 is deliberate post-#65 (cumulative selection keeps it
    // meaningful); flag only exact-zero products, which no profile should ship.
    if (product <= 0 && profileWeight > 0) {
      fail(`RARITY_PROFILES.${tierName}.${rarity}: weight ${profileWeight} zeroes out under base weights — every ${rarity} drop for '${tierName}' enemies becomes impossible (#65 pattern)`);
    }
  }
}

// ── Enemy glyph collisions with background objects ─────────────────────────
// Same glyph in ENEMIES and BACKGROUND_OBJECTS reads as either in play (#102
// 'Y' stump vs Barrow Tyrant). Known mitigations exist (distinct colors), so
// this warns rather than fails.
const bgChars = new Set(Object.keys(BACKGROUND_OBJECTS));
// The glyph that reads in play is the drawn one (`displayChar`), not the key.
for (const key of Object.keys(ENEMIES)) {
  const glyph = ENEMIES[key].displayChar ?? key;
  if (bgChars.has(glyph)) warn(`enemy glyph '${glyph}'${glyph !== key ? ` (enemy '${key}')` : ''} is also a BACKGROUND_OBJECTS char — ensure color/shape disambiguates in play (#102)`);
}

// ── Room-letter sequence data (SECRET_PATTERNS.sequence) ───────────────────
// A sequence's offerSteps must have exactly one entry per non-head letter
// (letters[1..end]), and no head letter may start more than 2 distinct
// sequence-bearing patterns — the Path Amulet can only ever track/display
// one in-progress sequence at a time, so a 3rd option off the same head
// letter would be undiscoverable/unofferable noise.
const sequenceHeadCounts = {};
for (const [pattern, data] of Object.entries(SECRET_PATTERNS)) {
  if (!data.sequence) continue;
  const letters = pattern.split('-');
  const expectedSteps = letters.length - 1;
  const offerSteps = normalizeOfferSteps(data.sequence.offerSteps, expectedSteps);
  if (!Array.isArray(offerSteps) || offerSteps.length !== expectedSteps) {
    fail(`SECRET_PATTERNS['${pattern}'].sequence.offerSteps has ${Array.isArray(offerSteps) ? offerSteps.length : 'invalid'} entries, expected ${expectedSteps} (one per letter after the head)`);
  }
  const head = letters[0];
  sequenceHeadCounts[head] = (sequenceHeadCounts[head] || []);
  sequenceHeadCounts[head].push(pattern);
}
for (const [head, patterns] of Object.entries(sequenceHeadCounts)) {
  if (patterns.length > 2) {
    fail(`Head letter '${head}' starts ${patterns.length} sequence-bearing patterns (${patterns.join(', ')}) — cap is 2 per head letter`);
  }
}

// ── Puzzle-room pedestal weapons ───────────────────────────────────────────
// A pedestal whose weaponChar pickWeaponTutorial can't resolve is skipped at
// runtime with only a console.warn — the Whip Trial's pedestal silently
// vanished this way when its recipe was retired (#347). Read the template
// JSON straight off disk (dungeonPuzzleTemplates.js imports it through Vite).
const puzzleTemplateDir = join(root, 'src/data/dungeon/puzzleTemplates');
for (const file of readdirSync(puzzleTemplateDir).filter(f => f.endsWith('.json'))) {
  const { pedestal } = JSON.parse(readFileSync(join(puzzleTemplateDir, file), 'utf8'));
  if (pedestal && !pickWeaponTutorial(pedestal.weaponChar)) {
    fail(`puzzle template ${file}: pedestal weaponChar '${pedestal.weaponChar}' is not a weapon in ITEMS — the pedestal never appears (#347 pattern)`);
  }
}

// ── Dungeon templates pass the Progression Solver ──────────────────────────
// The softlock contract (bug #401, category [softlock]) is a data invariant:
// a floor template whose staircases need a tool, or a Puzzle Room that can't
// be solved with what it supplies, fails the build here rather than being
// quietly dropped from the random pool at load (dungeon*Templates.js).
const footprintContract = JSON.parse(readFileSync(join(root, 'src/data/dungeon/footprintContract.json'), 'utf8'));
// Known failures, each tied to a bug: they stay out of the random pool at
// runtime, and the gate warns instead of failing until the bug closes.
const SOLVER_ALLOWLIST = {
  'floor/bombable.json': '#467',  // draft: no Bombable Walls yet, the up-stairs box is sealed
  'floor/separated.json': '#467', // only the West descent connects; valid once footprints reserve per direction
};
for (const [mode, dir] of [['floor', 'floorTemplates'], ['puzzle', 'puzzleTemplates']]) {
  const templateDir = join(root, 'src/data/dungeon', dir);
  for (const file of readdirSync(templateDir).filter(f => f.endsWith('.json'))) {
    const data = JSON.parse(readFileSync(join(templateDir, file), 'utf8'));
    // The fixture lists the editor validates on save (fixtureSchema.js), so a
    // hand-edited fixture — a stale item char, a rock on a staircase — fails
    // here too instead of being skipped at runtime with a console.warn.
    const fixtureErr = validateTemplateFixtures(data, {
      rows: data.grid.length,
      cols: [...data.grid[0]].length,
      reservedCells: mode === 'floor' ? reservedFootprintCells(footprintContract) : [],
      isItemChar: char => !!ITEMS[char],
    });
    if (fixtureErr) fail(`${mode} template ${file}: ${fixtureErr}`);
    const { ok, errors, warnings } = proveTemplate(data, mode, footprintContract, ITEMS);
    const allowed = SOLVER_ALLOWLIST[`${mode}/${file}`];
    if (!ok && allowed) warn(`${mode} template ${file} fails the Progression Solver: ${allowed}`);
    else if (!ok) fail(`${mode} template ${file} fails the Progression Solver: ${errors.join(' ')}`);
    for (const w of warnings) warn(`${mode} template ${file}: ${w}`);
  }
}

// ── Floor triggers can always all be made active ───────────────────────────
// A floor whose way on opens on 'triggers' (a Hidden Descent, or a Yellow or
// Cyan Branch's Pyramid door) falls back to 'clear' only when it drew no
// triggers at all. A template that stands triggers it can't all activate,
// under any diagonal set it hosts, would leave that door shut for good.
const floorTemplateDir = join(root, 'src/data/dungeon/floorTemplates');
const floorTemplates = Object.fromEntries(readdirSync(floorTemplateDir).filter(f => f.endsWith('.json'))
  .map(f => [f, JSON.parse(readFileSync(join(floorTemplateDir, f), 'utf8'))]));
for (const [file, data] of Object.entries(floorTemplates)) {
  if (!(data.triggers ?? []).length) continue;
  for (const dirs of [[], ['NW'], ['NE'], ['NW', 'NE']]) {
    const proof = proveTemplate(data, 'floor', footprintContract, ITEMS, dirs);
    if (dirs.length && !proof.ok) continue; // doesn't host these diagonals
    if (!proof.regions.triggersSolvable) {
      fail(`floor template ${file}: its triggers can't all be made active${dirs.length ? ` with ${dirs.join('+')} descents` : ''} — a 'triggers' door on it never opens`);
    }
  }
}

// ── Every zone's Branch can stand its puzzle ───────────────────────────────
// A templated Branch draws from templates tagged kinds:["branch"] for its
// zone: 'triggers' needs one whose triggers are solvable, 'clear' and
// 'attuned' one that stands Spawn Vents, 'panels' one pair of floor panels. Without one the
// Branch goes bare.
const branchCandidates = zone => Object.values(floorTemplates)
  .filter(t => (t.kinds ?? []).includes('branch') && (!t.zones || t.zones.includes(zone)));
for (const file of readdirSync(join(root, 'src/data/dungeon/recipes')).filter(f => f.endsWith('.json'))) {
  const recipe = JSON.parse(readFileSync(join(root, 'src/data/dungeon/recipes', file), 'utf8'));
  const zone = file.replace('.json', '');
  const pool = branchCandidates(zone);
  // 'panels' needs exactly two triggers, both floor panels (the panel pair
  // DungeonFloorGenerator._generateTemplatedBranch hands to the companion tick).
  const fits = recipe.branchPuzzle === 'triggers' ? pool.filter(t => (t.triggers ?? []).length)
    : ['clear', 'attuned'].includes(recipe.branchPuzzle) ? pool.filter(t => (t.spawners ?? []).length)
    : pool.filter(t => (t.triggers ?? []).length === 2 && t.triggers.every(tr => tr.kind === 'panel'));
  if (!fits.length) {
    fail(`dungeon recipe ${file}: branchPuzzle '${recipe.branchPuzzle}' but no Branch template for ${zone} stands it`);
  }
}

// ── Dungeon Recipe rewards name real weapons ───────────────────────────────
// A Trap Room's reward (trapRoomRewards) is spawned by char; a stale char
// would spawn nothing where the player was promised a weapon.
const recipeDir = join(root, 'src/data/dungeon/recipes');
for (const file of readdirSync(recipeDir).filter(f => f.endsWith('.json'))) {
  const recipe = JSON.parse(readFileSync(join(recipeDir, file), 'utf8'));
  for (const char of recipe.trapRoomRewards ?? []) {
    if (ITEMS[char]?.type !== ITEM_TYPES.WEAPON) fail(`dungeon recipe ${file}: trapRoomRewards '${char}' is not a weapon in ITEMS`);
  }
  // guaranteedTrial: a stale template name would silently fall back to the
  // Whip Trial, and a stale char would never end the guarantee.
  const trial = recipe.guaranteedTrial;
  if (trial) {
    if (!existsSync(join(root, 'src/data/dungeon/puzzleTemplates', `${trial.template}.json`))) {
      fail(`dungeon recipe ${file}: guaranteedTrial template '${trial.template}' does not exist`);
    }
    for (const char of trial.untilHeld ?? []) {
      if (!ITEMS[char]) fail(`dungeon recipe ${file}: guaranteedTrial untilHeld '${char}' is not in ITEMS`);
    }
  }
  // excludedTrials: a stale name would quietly let the Trial back in.
  for (const name of recipe.excludedTrials ?? []) {
    if (!existsSync(join(root, 'src/data/dungeon/puzzleTemplates', `${name}.json`))) {
      fail(`dungeon recipe ${file}: excludedTrials template '${name}' does not exist`);
    }
  }
}

// ── Spells are never item or ingredient names ──────────────────────────────
// The pickup box teaches the player every item's and ingredient's name; a
// Spell keyed to one of those words would make the name a command (and TAKE
// <name> a thing the player tries). Compared letters-only, uppercase, as the
// keystroke buffer spells them.
const spellWord = name => name.toUpperCase().replace(/[^A-Z]/g, '');
const lootNames = new Map();
for (const def of [...Object.values(ITEMS), ...Object.values(INGREDIENTS)]) {
  if (def?.name) lootNames.set(spellWord(def.name), def.name);
}
for (const key of Object.keys(SPELLS)) {
  if (lootNames.has(key)) fail(`Spell '${key}' is the name of '${lootNames.get(key)}' — item and ingredient names are never Spells`);
}

// ── Wish Spells carry a known Wish Kind ────────────────────────────────────
// claudedocs/three-voice-plan.md §8: every Wish Spell is POWER, INFLUENCE or
// GAIN; the Three's comments, GIVE and the cursed Spell Sign pool all read it.
const WISH_KINDS = new Set(['power', 'influence', 'gain']);
for (const [key, spell] of Object.entries(SPELLS)) {
  if (spell.wish !== undefined && !WISH_KINDS.has(spell.wish)) {
    fail(`Spell '${key}' has unknown wish kind '${spell.wish}' — use power, influence or gain`);
  }
}

// ── LOOKHERE line limit ────────────────────────────────────────────────────
// Every authored LOOKHERE line keeps LOOK_HERE_LINE_LIMIT letters (spaces are
// free); enemy lines are built to the limit at runtime (lookHere.js).
const lookHereAuthored = [
  ...Object.values(LOOK_HERE.LOOK_HERE_OBJECT_LINES),
  ...Object.values(LOOK_HERE.LOOK_HERE_STRUCTURE_LINES),
  ...LOOK_HERE.LOOK_HERE_NPC_LINES.values(),
  LOOK_HERE.LOOK_HERE_UNNAMED_SPEAKER, LOOK_HERE.LOOK_HERE_LOOT,
  LOOK_HERE.LOOK_HERE_CAN_CRAFT, LOOK_HERE.LOOK_HERE_CAN_EQUIP,
  LOOK_HERE.LOOK_HERE_UNNAMED_ENEMY,
];
for (const line of lookHereAuthored) {
  const letters = LOOK_HERE.lookHereLetters(line);
  if (letters > LOOK_HERE.LOOK_HERE_LINE_LIMIT) {
    fail(`LOOKHERE line '${line}' has ${letters} letters — the limit is ${LOOK_HERE.LOOK_HERE_LINE_LIMIT} (lookHereLines.js)`);
  }
}

// ── Every bottle-shaped consumable is a Bottle ─────────────────────────────
// Bottles live in their own uncapped inventory (inventorySystem.bottles), so an
// item that leaves a bottle, is a bottle, or fills a cauldron must carry
// data.bottle or it silently routes to the slot pile instead.
for (const [key, def] of Object.entries(ITEMS)) {
  const bottleShaped = def.leavesBottle === true || def.effect === 'emptyBottle' || def.effect === 'cauldronInput';
  if (bottleShaped && def.bottle !== true) {
    fail(`ITEMS['${key}'] (${def.name ?? '?'}) is bottle-shaped but lacks bottle: true — it routes to the consumable slots instead of Bottles`);
  }
}

if (failed) {
  console.error('\nData integrity violated.');
  console.error('Fix the referenced registry entry, or extend an allowlist above only with a bug reference.');
  process.exit(1);
}
console.log('Data integrity ok.');
