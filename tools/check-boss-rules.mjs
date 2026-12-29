// Holds every boss to the accepted boss rules, in the running game.
//
//   npm run check:boss-rules                 every boss
//   node tools/check-boss-rules.mjs hoardmaw one boss (or several)
//   ... --seed 7      another run     --maps   print the hit maps
//   ... --update      rewrite tools/boss-rules-baseline.json
//
// What is broken today is listed in the baseline, so the check fails on new
// breakage, and on a listed item that now holds (take it off the list). It
// never fails on an 'ask': those are Thomas's to settle.
// Each boss runs in its own process, side by side.

import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

const self = fileURLToPath(import.meta.url);
const BASELINE = new URL('./boss-rules-baseline.json', import.meta.url);
const args = process.argv.slice(2);
const flag = name => args.includes(name);
const seed = Number(args[args.indexOf('--seed') + 1]) || 1;
const only = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--seed');
const RULES = ['warning', 'window', 'contract', 'choice', 'hits'];

if (flag('--worker')) {
  const { PROBES } = await import('./lib/boss-probes.mjs');
  const { print } = await import('./lib/boss-harness.mjs');
  const R = await import('./lib/boss-rules.mjs');
  if (only[0] === 'list') { print(JSON.stringify(PROBES.map(p => ({ id: p.id, name: p.name })))); process.exit(0); }
  const probe = PROBES.find(p => p.id === only[0]);
  const seeds = [seed, seed + 1, seed + 2];
  const run = { warning: () => R.ruleWarning(probe, seed), window: () => R.ruleWindow(probe, seeds), contract: () => R.ruleContract(probe, seeds), choice: () => R.ruleChoice(probe), hits: () => R.hitsAsWritten(probe, seeds) };
  print(JSON.stringify(run[only[1]]()));
  process.exit(0); // the game leaves timers running
}

const worker = (...what) => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [self, '--worker', '--seed', String(seed), ...what], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '', err = '';
  child.stdout.on('data', d => { out += d; }); child.stderr.on('data', d => { err += d; });
  child.on('close', code => code === 0 ? resolve(JSON.parse(out)) : reject(new Error(`${what.join(' ')}: ${err.slice(-800)}`)));
});

const bosses = (await worker('list')).filter(b => !only.length || only.includes(b.id));
if (!bosses.length) { console.error(`no such boss: ${only.join(', ')}`); process.exit(1); }
const jobs = bosses.flatMap(b => RULES.map(r => [b.id, r]));
const results = [], errors = [];
await Promise.all(Array.from({ length: Math.max(2, Math.floor(availableParallelism() / 2)) }, async () => {
  while (jobs.length) { const job = jobs.shift(); try { results.push(...await worker(...job)); } catch (e) { errors.push(e.message); } }
}));

const NAMES = { 0: 'Hits', 2: 'Rule 2, warning', 4: 'Rule 4, window', 5: 'Rule 5, phase', 6: 'Rule 6, choice' };
const key = r => `${r.boss} | ${r.rule} | ${r.item}`;
for (const b of bosses) {
  console.log(`\n${b.name}`);
  for (const r of results.filter(x => x.boss === b.id).sort((x, y) => (x.rule || 9) - (y.rule || 9))) {
    console.log(`  ${r.verdict.toUpperCase().padEnd(5)} ${NAMES[r.rule]}: ${r.item}. ${r.detail}`);
    if (r.map && flag('--maps')) console.log(r.map.map(l => `          ${l}`).join('\n'));
  }
}
if (flag('--maps')) console.log('\n# struck inside the warning   X struck outside it   o safe inside it   1 a 0-damage effect took 1 HP   +/- on the edge, not judged');

const failing = results.filter(r => r.verdict === 'fail').map(key).sort();
if (flag('--update')) {
  if (only.length || errors.length) { console.error('--update needs a clean run of every boss'); process.exit(1); }
  writeFileSync(BASELINE, JSON.stringify({ note: 'Rules broken today. Remove a line when it is fixed; never add one to get a build through.', failing }, null, 2) + '\n');
}
let known = [];
try { known = JSON.parse(readFileSync(BASELINE, 'utf8')).failing; } catch { /* no baseline yet */ }
const ids = new Set(bosses.map(b => b.id));
const fresh = failing.filter(k => !known.includes(k));
const blank = results.filter(r => r.verdict === 'blank').map(key);
const fixed = known.filter(k => ids.has(k.split(' | ')[0]) && !failing.includes(k) && !blank.includes(k));
for (const k of fresh) console.error(`NEW      ${k}`);
for (const k of fixed) console.error(`HOLDS NOW, take it off the baseline: ${k}`);
for (const k of blank) console.error(`NOT SEEN ${k}`);
for (const e of errors) console.error(`ERROR    ${e}`);
console.log(`\n${results.length} checked: ${failing.length} fail (${failing.length - fresh.length} known), ${results.filter(r => r.verdict === 'ask').length} to settle, ${blank.length} not seen`);
process.exit(fresh.length || fixed.length || blank.length || errors.length ? 1 : 0);
