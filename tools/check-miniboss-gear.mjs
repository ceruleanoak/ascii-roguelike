// Can each miniboss be beaten on basic gear? A scripted fighter with one
// weapon from the zone's own pool of tier-1 finds, 10 HP, no armor, no
// consumables, nothing crafted, fights the real miniboss room.
//
//   npm run check:miniboss-gear                       every miniboss
//   node tools/check-miniboss-gear.mjs sniper --seeds 8
//
// The fighter walks in, swings, backs off, and rolls 0.2 s after it sees a
// windup or a shot coming. It tries each STYLE on each seed. It can't die: it counts the HP a fight costs, and a
// fight that costs under 10 is a win. So a win proves the miniboss can be
// beaten with that weapon. A loss proves nothing: a person plays better.
// Fails when a miniboss has no winning weapon that isn't in KNOWN.

import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

const HP = 10, LIMIT = 120;
// back: seconds of stepping away after a swing. berth: px it keeps from every foe
// it isn't swinging at.
const STYLES = [{ name: 'pressing', back: 0.35, berth: 0 }, { name: 'hit and run', back: 0.9, berth: 30 }, { name: 'wary', back: 0.6, berth: 55 }];
const args = process.argv.slice(2);
const SEEDS = Number(args[args.indexOf('--seeds') + 1]) || 3;
const only = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--seeds');

if (args.includes('--worker')) {
  const { Fight, ZONES, Item, C, DT, print } = await import('./lib/boss-harness.mjs');
  const { MINIBOSSES } = await import('./lib/boss-probes.mjs');
  if (only[0] === 'list') { print(JSON.stringify(MINIBOSSES.map(m => ({ ...m, weapons: ZONES[m.zone].l1WeaponPool.map(ch => ({ ch, name: new Item(ch, 0, 0).data.name })) })))); process.exit(0); }
  const boss = MINIBOSSES.find(m => m.id === only[0]);
  const runs = [];
  for (let seed = 1; seed <= SEEDS; seed++) for (const style of STYLES) runs.push(fight(boss, only[1], seed, style));
  print(JSON.stringify(runs));
  process.exit(0);

  function fight(m, char, seed, style) {
    const f = new Fight(seed);
    f.enterMiniboss(m.zone, m.encounter);
    f.immortal();
    const g = f.game, p = g.player;
    p.pickupItem(new Item(char, 0, 0));
    const w = p.heldItem;
    if (w?.char !== char) throw new Error(`the fighter holds ${w?.char}, not ${char}`);
    const ranged = w.data.weaponType === 'BOW' || w.data.weaponType === 'GUN';
    const reach = ranged ? 90 : Math.max(18, (w.data.range ?? 20) * 0.9);
    const foes = () => g._activeEnemies().filter(e => e.hp > 0 && !e.isCompanion && !e.friendly);
    let held = 0, danger = 0, back = 0;
    const press = down => { if (down && !held) { held = DT; g.keys.space = true; g.spacePressed = true; g.handleSpacePress(); } else if (!down && held) { held = 0; g.keys.space = false; g.spacePressed = false; g.handleSpaceRelease(); } };
    f.hits.length = 0;
    const from = f.t;
    f.tick(LIMIT, () => {
      const all = foes();
      if (!all.length || f.hits.reduce((s, h) => s + h.took, 0) >= HP * 3) return false; // lost three times over
      const px = p.position.x + C / 2, py = p.position.y + C / 2;
      const off = e => { const b = e.getHitbox?.() ?? { ...e.position, width: C, height: C }; return [b.x + b.width / 2 - px, b.y + b.height / 2 - py]; };
      const target = all.reduce((a, b) => Math.hypot(...off(a)) <= Math.hypot(...off(b)) ? a : b);
      const [dx, dy] = off(target), d = Math.hypot(dx, dy) || 1;

      // Danger: a windup close by, or a shot on its way in
      const winding = all.find(e => (e.windupTimer > 0 || e.telegraphing) && Math.hypot(...off(e)) < 60);
      const shot = g.combatSystem.enemyProjectiles.find(s => {
        const sx = px - s.position.x - C / 2, sy = py - s.position.y - C / 2, v = Math.hypot(s.velocity.vx, s.velocity.vy) || 1;
        const ahead = (sx * s.velocity.vx + sy * s.velocity.vy) / v;
        return ahead > 0 && ahead < 70 && Math.abs(sx * s.velocity.vy - sy * s.velocity.vx) / v < 14;
      });
      danger = winding || shot ? danger + DT : 0;
      if (danger > 0.2 && !p.dodgeRoll.active) {
        const [ax, ay] = shot ? [-shot.velocity.vy, shot.velocity.vx] : off(winding).map(v => -v);
        const n = Math.hypot(ax, ay) || 1;
        press(false);
        p.startDodgeRoll({ x: ax / n, y: ay / n }, all);
        danger = 0;
      }

      // Move: close to reach, step away for a moment after each swing
      let mx = 0, my = 0;
      back = Math.max(0, back - DT);
      const want = back > 0 || (ranged && d < 60) ? -1 : d > reach ? 1 : 0;
      if (want) { mx = dx / d * want; my = dy / d * want; }
      else if (ranged) { // line up on one of the eight aims
        if (Math.abs(dx) < Math.abs(dy)) mx = Math.abs(dx) > 5 ? Math.sign(dx) : 0; else my = Math.abs(dy) > 5 ? Math.sign(dy) : 0;
      }
      if (style.berth) for (const e of all) { // and give everything else room
        const [ex, ey] = off(e), n = Math.hypot(ex, ey) || 1;
        const room = e === target ? Math.min(style.berth, reach * 0.7) : style.berth;
        if (n < room) { mx -= ex / n * (1 - n / room) * 2; my -= ey / n * (1 - n / room) * 2; }
      }
      g.keys.a = mx < -0.38; g.keys.d = mx > 0.38; g.keys.w = my < -0.38; g.keys.s = my > 0.38;

      // Swing, facing one of eight ways like a player
      const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4;
      if (held) {
        held += DT;
        const charge = (w.data.weaponType === 'BOW' || w.data.batCharge) ? 1.3 : (w.data.windup ?? 0.2) / 2 + 0.15;
        if (held > charge) { press(false); if (!ranged) back = style.back; }
      } else if (d <= reach + (ranged ? 60 : 4)) press(true);
      if (held || d <= reach + 60) { p.facing.x = Math.round(Math.cos(a)); p.facing.y = Math.round(Math.sin(a)); }
      return true;
    });
    const cleared = !foes().length;
    const lost = f.hits.reduce((s, h) => s + h.took, 0);
    const r = { style: style.name, cleared, time: f.t - from, lost, biggest: Math.max(0, ...f.hits.map(h => h.took)) };
    f.end();
    return r;
  }
}

const self = fileURLToPath(import.meta.url);
const worker = (...what) => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [self, '--worker', '--seeds', String(SEEDS), ...what], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '', err = '';
  child.stdout.on('data', d => { out += d; }); child.stderr.on('data', d => { err += d; });
  child.on('close', code => code === 0 ? resolve(JSON.parse(out)) : reject(new Error(`${what.join(' ')}: ${err.slice(-500)}`)));
});

// No basic weapon has won these for the fighter yet; a person's play decides them.
const KNOWN = ['goblin-army', 'centipede'];

const bosses = (await worker('list')).filter(m => !only.length || only.includes(m.id));
const jobs = bosses.flatMap(m => m.weapons.map(w => ({ m, w })));
const queue = [...jobs];
let broken = 0;
await Promise.all(Array.from({ length: Math.max(2, Math.floor(availableParallelism() * 0.6)) }, async () => {
  while (queue.length) { const j = queue.shift(); try { j.runs = await worker(j.m.id, j.w.ch); } catch (e) { broken++; console.error(`ERROR ${e.message}`); } }
}));

let unbeaten = 0;
for (const m of bosses) {
  console.log(`\n${m.name} (${m.zone})`);
  let best = 0;
  for (const { w, runs } of jobs.filter(j => j.m === m && j.runs)) {
    const wins = runs.filter(r => r.cleared && r.lost < HP).length;
    best = Math.max(best, wins);
    const least = runs.filter(r => r.cleared).sort((a, b) => a.lost - b.lost)[0];
    console.log(`  ${w.name.padEnd(13)} ${`${wins} of ${runs.length} won`.padEnd(13)} ${least ? `best: ${least.style}, ${Math.round(least.time)} s, ${least.lost} HP lost` : `never cleared before losing ${HP * 3} HP or ${LIMIT} s`}; biggest hit ${Math.max(...runs.map(r => r.biggest))}`);
  }
  if (!best) { console.log(`  NOT PROVEN: no basic weapon won for the scripted fighter${KNOWN.includes(m.id) ? ' (known, needs a person)' : ''}`); if (!KNOWN.includes(m.id)) unbeaten++; }
  else if (KNOWN.includes(m.id)) { console.log('  PROVEN NOW: take it out of KNOWN'); unbeaten++; }
}
process.exit(unbeaten || broken ? 1 : 0);
