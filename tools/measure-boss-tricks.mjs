// What each boss's trick is worth: how much of a fight the boss can be hurt,
// left alone and with the trick. No pass or fail; the numbers are for tuning.
//
//   node tools/measure-boss-tricks.mjs [boss id]
//
// A trick lives here beside its boss: base/trick are each tick's play, open(f)
// is when hits count. The play is perfect, so read the gain as a ceiling.

import { Fight, C, DT, beats, print } from './lib/boss-harness.mjs';
import { PROBES } from './lib/boss-probes.mjs';

const stand = f => f.hold(240, 380);
const eye = f => f.game.bossSystem.stormEye, maw = f => f.game.bossSystem.lakeBoss, hoard = f => f.game.dungeonBossSystem.hoardmaw;

const TRICKS = [
  { boss: 'goo-dragon', phase: 0, trick: 'send back every shot that can be reflected (counts the stun, when it cannot answer)', open: f => f.game.bossSystem.dragon.bossStunTimer > 0, base: stand,
    play: f => { stand(f); const s = f.game.combatSystem.enemyProjectiles.find(p => p.reflectable && !p.reflected && p.owner === f.game.bossSystem.dragon); if (s) { f.used = (f.used ?? 0) + 1; s.reflected = true; s.velocity.vx *= -1; s.velocity.vy *= -1; } } },
  { boss: 'ancient-shell', phase: 0, trick: 'none found that opens the head sooner or longer', open: f => f.game.bossSystem.turtleHead.headState === 'extended', base: stand, play: null },
  { boss: 'frosted-maw', phase: 0, trick: 'hit it as soon as it surfaces', open: f => maw(f).state === 'surfaced', base: stand,
    play: f => { stand(f); const b = maw(f); if (b.state === 'surfaced' && !f.up) { f.used = (f.used ?? 0) + 1; b.takeDamage(0); } f.up = b.state === 'surfaced'; } },
  { boss: 'storm-eye', phase: 0, trick: 'step into every black hole for its early calm (4 HP each)', open: f => eye(f).cycleStep === 'calm', base: stand,
    play: f => { const e = eye(f); if (e.cycleStep === 'attack' && e.form === 'blackHole') { if (e.catchPending === null) f.used = (f.used ?? 0) + DT; f.hold(e.root.x - C / 2, e.root.y - C / 2); } else stand(f); } },
  { boss: 'hoardmaw', phase: 1, trick: 'send the first coin back every time', open: f => hoard(f).enduranceState === 'vulnerable', base: stand,
    play: f => { stand(f); const h = hoard(f); if (h.enduranceState === 'endurance' && h.enduranceCoins.length) { f.used = (f.used ?? 0) + 1; h.breakEndurance(); } } },
];

const only = process.argv[2];
for (const t of TRICKS.filter(x => !only || x.boss === only)) {
  const probe = PROBES.find(p => p.id === t.boss);
  const run = (play) => {
    let open = 0, spells = 0, total = 0;
    const won = [];
    for (const seed of [1, 2, 3, 4]) {
      const f = new Fight(seed);
      probe.enter(f); probe.phases[t.phase].set?.(f);
      let was = false;
      f.start = f.t;
      f.tick(90, () => { play(f); if (!probe.boss(f)?.hp) { won.push(f.t - f.start); return false; } const o = t.open(f); if (o) open += DT; if (o && !was) spells++; was = o; total += DT; return true; });
      f.end();
    }
    return `open ${Math.round(open / total * 100)}% of the time, ${(spells / total * 60).toFixed(1)} openings a minute, ${beats(open / Math.max(1, spells)).toFixed(1)} beats each${won.length ? `; beaten by the trick alone in ${won.length} of 4 runs, ${Math.round(Math.min(...won))} to ${Math.round(Math.max(...won))} s` : ''}`;
  };
  print(`\n${probe.name}, phase ${probe.phases[t.phase].name}\n  left alone: ${run(t.base)}\n  trick: ${t.trick}${t.play ? `\n              ${run(t.play)}` : ''}`);
}
process.exit(0);
