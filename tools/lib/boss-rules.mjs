// Boss rules — the accepted rules from the boss comparison, as measurements any
// boss can be held to. Reads a probe (boss-probes.mjs) and reports what
// happened in the running game, in beats.
//
//   Rule 2  The warning is the hit: drawn in the exact shape and timing.
//   Rule 4  A beat before every window: none opens in the frame of its cause.
//   Rule 5  Each phase changes the contract, not only the speed.
//   Rule 6  Readable over random where the verb is reading.
//
// Each result is { rule, boss, item, verdict, detail }. Verdicts:
//   pass   the rule holds as written
//   fail   the rule as written is broken
//   ask    measured, but what counts is Thomas's call
//   blank  the check never saw it happen, so it proves nothing

import { Fight, recordDraw, distanceTo, beats, DT, C } from './boss-harness.mjs';

// How close an edge has to be. The player is drawn one cell wide, so while the
// line is within a cell's half-diagonal of its centre it visibly touches them,
// and that spot is not judged either way.
export const EDGE = C * 0.75;
const STILL = [240, 380]; // where a player who does nothing stands
const WATCH = 45;   // seconds to wait for an attack or window before giving up
const b1 = s => `${beats(s).toFixed(1)} beats (${s.toFixed(2)} s)`;

const start = (probe, seed, phase = 0, setup = null) => {
  const f = new Fight(seed);
  probe.enter(f);
  probe.phases[phase]?.set?.(f);
  setup?.(f);
  f.hits.length = 0; f.launches.length = 0;
  f.t0 = f.t;
  return f;
};
const baitAt = (f, bait) => { if (bait) f.hold(...bait(f)); };

// ── Rule 2 ──────────────────────────────────────────────────────────────────

/** Watch an attack once: how long its warning runs, and the tick it lands. */
function scout(probe, attack, seed) {
  const f = start(probe, seed, attack.phase, attack.setup);
  let began = null, tick = 0, out = null;
  f.tick(WATCH, () => {
    tick++;
    baitAt(f, attack.bait);
    const on = attack.warning ? attack.warning(f) : false;
    if (on && began === null) began = tick;
    const landed = attack.lands === 'during' ? (began !== null && attack.struck(f))
      : attack.warning ? (began !== null && !on)
      : f.launches.some(l => attack.launches.test(l.label));
    if (!landed) return true;
    out = { tick, warned: began === null ? 0 : (tick - began) * DT };
    return false;
  });
  f.end();
  return out;
}

/** Replay to just before the strike, stand the player on one cell, and see. */
function strikeCell(probe, attack, seed, at, [x, y], bare) {
  const f = start(probe, seed, attack.phase, attack.setup);
  let tick = 0, shapes = null;
  const before = attack.before ?? 3;
  const place = at.tick - before;
  f.tick(place * DT, () => { tick++; baitAt(f, attack.bait); });
  attack.solo?.(f);
  if (bare) f.clearObjects();
  f.hits.length = 0;
  f.game.player.invulnerabilityTimer = 0;
  const stand = () => { f.hold(x - C / 2, y - C / 2); };
  const strikeTicks = Math.ceil((attack.strikeFor ?? 0.2) / DT) + before;
  stand();
    f.tick(strikeTicks * DT, () => {
    tick++;
    if (attack.draw && tick <= at.tick && attack.warning(f) && (attack.lands !== 'during' || !shapes)) {
      // Blinking warnings: keep the last one that was on. Past the strike, a
      // warning on screen belongs to the next one.
      const s = recordDraw((r, ctx) => attack.draw(r, f, ctx));
      if (s.length) shapes = s;
    }
    if (attack.landed?.(f)) { f.hits.push({ amount: attack.damage, took: attack.damage }); }
    if (f.hits.length) return false;
    stand();
    return true;
  });
  const hit = f.hits[0];
  f.end();
  return { shapes, amount: hit?.amount ?? null, took: hit?.took ?? 0 };
}

export function ruleWarning(probe, seed) {
  const out = [];
  for (const attack of probe.attacks) {
    const item = `${attack.name}`;
    const add = (verdict, detail, extra = {}) => out.push({ rule: 2, boss: probe.id, item, verdict, detail, ...extra });
    const seen = scout(probe, attack, seed);
    if (!seen) { add('blank', `never came in ${WATCH} s`); continue; }
    if (!attack.warning) { add('fail', 'no warning: the first sign is the shot itself', { beats: 0 }); continue; }
    if (!attack.draw) { add('ask', `${b1(seen.warned)} of pose or mood first, but no danger shape is drawn`, { beats: beats(seen.warned) }); continue; }

    const f0 = strikeCell(probe, attack, seed, seen, attack.follows ? baitPoint(probe, attack, seed, seen) : [C * 1.5, C * 1.5], true);
    if (!f0.shapes) { add('blank', 'the warning drew nothing'); continue; }
    const xs = f0.shapes.flat().map(p => p[0]), ys = f0.shapes.flat().map(p => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const reach = Math.max(Math.max(...xs) - cx, Math.max(...ys) - cy) + 4 * C;
    const step = reach > 7 * C ? 1.5 * C : C;
    const count = { bare: tally(), arena: tally() };
    const map = [];
    for (let y = cy - Math.floor(reach / step) * step; y <= cy + reach; y += step) {
      let row = '';
      for (let x = cx - Math.floor(reach / step) * step; x <= cx + reach; x += step) {
        if (x < 1.5 * C || y < 1.5 * C || x > 28.5 * C || y > 28.5 * C) { row += ' '; continue; }
        const bare = strikeCell(probe, attack, seed, seen, [x, y], true);
        const d = distanceTo(bare.shapes ?? f0.shapes, x, y);
        row += mark(count.bare, bare, d);
        if (d < -EDGE) mark(count.arena, strikeCell(probe, attack, seed, seen, [x, y], false), d);
      }
      map.push(row);
    }
    const { bare, arena } = count;
    const bad = [];
    if (bare.out) bad.push(`${bare.out} of ${bare.outAll} cells outside it are struck, up to ${(bare.far / C).toFixed(1)} cells away`);
    if (bare.safe) bad.push(`${bare.safe} of ${bare.in} cells inside it are safe`);
    if (bare.scraps) bad.push(`${bare.scraps} cells inside it take a 0-damage scrap that lands as 1 HP and shields the real hit`);
    if (arena.in - arena.safe - arena.scraps < (bare.in - bare.safe - bare.scraps)) {
      bad.push(`with the arena's own objects in place ${arena.in - arena.safe - arena.scraps} of ${arena.in} cells inside it are struck`);
    }
    add(bad.length ? 'fail' : 'pass', `${b1(seen.warned)} of warning; ${bad.join('; ') || 'shape and hit agree'}`, { beats: beats(seen.warned), map });
  }
  return out;
}

function baitPoint(probe, attack, seed, seen) {
  const f = start(probe, seed, attack.phase, attack.setup);
  f.tick((seen.tick - 3) * DT, () => baitAt(f, attack.bait));
  const p = f.game.player.position;
  f.end();
  return [p.x + C / 2, p.y + C / 2];
}

const tally = () => ({ in: 0, safe: 0, scraps: 0, out: 0, outAll: 0, far: 0 });
function mark(t, r, d) {
  const struck = r.amount !== null && r.amount > 0;
  if (Math.abs(d) <= EDGE) return struck ? '+' : '-';
  if (d < 0) {
    t.in++;
    if (struck) return '#';
    if (r.amount === 0) { t.scraps++; return '1'; }
    t.safe++; return 'o';
  }
  t.outAll++;
  if (struck) { t.out++; t.far = Math.max(t.far, d); return 'X'; }
  return r.amount === 0 ? '1' : '.';
}

// ── Rule 4 ──────────────────────────────────────────────────────────────────

export function ruleWindow(probe, seeds) {
  const out = [];
  for (const w of probe.windows) {
    const leads = [], lengths = [];
    for (const seed of seeds) {
      const f = start(probe, seed, w.phase, w.setup);
      let toldAt = null, wasOpen = w.open(f), opened = null;
      f.tick(WATCH, () => {
        f.hold(...STILL);
        w.act?.(f);
        const open = w.open(f), told = !!w.tell(f);
        if (told && toldAt === null) toldAt = f.t;
        if (open && !wasOpen) { leads.push(toldAt === null ? 0 : f.t - toldAt); opened = f.t; }
        if (!open && wasOpen && opened !== null) { lengths.push(f.t - opened); return false; }
        if (!told && !open) toldAt = null;
        wasOpen = open;
        return true;
      });
      f.end();
    }
    const add = (verdict, detail) => out.push({ rule: 4, boss: probe.id, item: w.name, verdict, detail, by: w.by });
    if (!leads.length) { add('blank', `never opened in ${WATCH} s`); continue; }
    const least = Math.min(...leads);
    const open = lengths.length ? `, then open for ${[...new Set([Math.min(...lengths), Math.max(...lengths)].map(b1))].join(' to ')}` : '';
    const sameFrame = least <= DT * 1.5;
    if (sameFrame) add(w.by === 'player' ? 'ask' : 'fail', `opens in the same frame as its cause${w.by === 'player' ? ", which is the player's own act" : ''}${open}`);
    else add(beats(least) >= 0.99 ? 'pass' : 'ask', `${b1(least)} of lead-in${open}`);
  }
  return out;
}

// ── Rule 5 ──────────────────────────────────────────────────────────────────

export function ruleContract(probe, seeds) {
  const seen = probe.phases.map((_, i) => {
    const asks = new Set();
    for (const seed of seeds) {
      const f = start(probe, seed, i);
      f.tick(100, () => { f.hold(...STILL); for (const c of probe.contract(f)) if (c) asks.add(c); });
      for (const l of f.launches) {
        const known = probe.attacks.find(a => a.launches?.test(l.label));
        asks.add(known?.name ?? (l.atk.owner?.isBossEntity ? `unlisted: ${l.label}` : 'its helpers'));
      }
      f.end();
    }
    return asks;
  });
  const unlisted = [...new Set(seen.flatMap(s => [...s]).filter(a => a.startsWith('unlisted: ')))]
    .map(item => ({ rule: 5, boss: probe.id, item, verdict: 'blank', detail: 'the boss makes an attack its probe does not list' }));
  return unlisted.concat(seen.slice(1).map((now, i) => {
    const before = seen[i];
    const added = [...now].filter(x => !before.has(x)), gone = [...before].filter(x => !now.has(x));
    const same = !added.length && !gone.length;
    return { rule: 5, boss: probe.id, item: `phase ${probe.phases[i].name} to ${probe.phases[i + 1].name}`, verdict: same ? 'fail' : 'pass',
      detail: same ? `same attacks and openings (${[...now].join(', ')}): only the speed changes` : [added.length && `adds ${added.join(', ')}`, gone.length && `drops ${gone.join(', ')}`].filter(Boolean).join('; ') };
  }));
}

// ── Rule 6 ──────────────────────────────────────────────────────────────────

const SPOTS = [[120, 380], [360, 380], [240, 300], [100, 200]];

export function ruleChoice(probe) {
  return probe.choices.map((choice) => {
    const pick = (spot, dice) => {
      const f = start(probe, 1, choice.phase);  // same room, same opening state every time
      f.reseed(dice);                           // only what the boss rolls from here differs
      const seq = [];
      let last = null;
      f.tick(90, () => {
        f.hold(...spot);
        const v = choice.value(f);
        if (v !== null && v !== last) seq.push(v);
        last = v;
        return seq.length < choice.count;
      });
      f.end();
      return seq.length === choice.count ? seq.join(' > ') : null;
    };
    const dice = [11, 22, 33, 44, 55, 66];
    const byDice = dice.map(d => pick(SPOTS[0], d));
    const bySpot = SPOTS.map(s => pick(s, dice[0]));
    const n = list => new Set(list.filter(v => v !== null)).size;
    const base = { rule: 6, boss: probe.id, item: choice.what };
    if (!n(byDice)) return { ...base, verdict: 'blank', detail: 'never chose' };
    const random = n(byDice) > 1, player = n(bySpot) > 1;
    const detail = `${n(byDice)} outcomes from ${dice.length} dice with the player still; ${n(bySpot)} from ${SPOTS.length} player spots with the dice fixed`;
    // Random and blind to the player breaks the rule; random but steered by the
    // player, or in a fight that isn't about reading, is a judgement.
    const verdict = !random ? 'pass' : probe.reads && !player ? 'fail' : 'ask';
    return { ...base, verdict, detail };
  });
}

// ── Not rules: does each hit do what it was written to do? ──────────────────

/** An effect written as 0 damage must cost nothing, and an attack must be able to land. */
export function hitsAsWritten(probe, seeds) {
  let zero = 0;
  const out = [];
  for (const attack of probe.attacks) {
    let made = 0, landed = 0, amount = 0;
    if (!attack.launches) continue;
    for (const seed of seeds) {
      const f = start(probe, seed, attack.phase, attack.setup);
      f.tick(40, () => { f.hold(...attack.bait(f)); });
      const mine = f.launches.filter(l => attack.launches.test(l.label));
      made += new Set(mine.map(l => l.t)).size;
      amount = mine[0]?.atk.damage ?? amount;
      landed += f.hits.filter(h => h.amount === amount).length;
      zero += f.hits.filter(h => h.amount === 0).length;
      f.end();
    }
    out.push({ rule: 0, boss: probe.id, item: `${attack.name} can land`, verdict: made < 3 ? 'blank' : landed ? 'pass' : 'fail', detail: `${amount} damage; fired ${made} times at a player standing in its way, landed ${landed}` });
  }
  out.push({ rule: 0, boss: probe.id, item: '0-damage effects cost nothing', verdict: zero ? 'fail' : 'pass', detail: `${zero} took 1 HP from a still player` });
  return out;
}
