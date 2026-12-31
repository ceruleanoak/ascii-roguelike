// Boss probes — what tools/check-boss-rules.mjs needs to know to watch a boss.
// One entry per boss. A new boss gets one here; the rules themselves live in
// boss-rules.mjs and never name a boss.
//
//   id, name        how reports and the baseline name it
//   enter(f)        put the Fight in this boss's arena
//   boss(f)         the live entity (hp/maxHp)
//   phases          [{ name, set(f) }] — set() moves a fresh fight into the phase
//   verb            its zone's ratified verb
//   reads           true when beating it means reading what comes next. Rule 6
//                   only fails these (the comparison names the Maw and the
//                   Storm Eye)
//   attacks         every attack that can cost the player HP:
//     name, phase   phase is an index into phases
//     launches      pattern for the launches (attackLabel) this attack makes
//     bait          [x, y] or f => [x, y] — where the player stands to draw it
//     warning(f)    true while a warning is on screen (leave out: it has none)
//     draw(r, f, ctx)  the REAL renderer call that draws it (leave out: a
//                   warning with no danger shape)
//     strikeFor     seconds the strike stays dangerous after the warning ends
//   follows       the warning aims at the player's live position
//   before        ticks to stand on the cell before the hit (default 3); more
//                 for a warning that blinks
//   landed(f)     for a grab: it has the player (default: HP was lost)
//     lands         'end' (default) the hit comes when the warning ends;
//                   'during' the warning stays up while it is hitting, and
//                   struck(f) says when that starts
//   windows         every opening to damage it:
//     name, phase, by 'boss' | 'player' (who causes it)
//     open(f)       can be hurt now
//     tell(f)       the visible slowdown or sign that comes first
//     act(f)        optional, each tick: what the player does to earn it
//   contract(f)     strings naming what the player must answer right now
//   choices         [{ what, phase, count, value(f) }] — value is null between
//                   decisions; the first `count` of them are compared

import { C, DRAWS_CLAMP, MAW_PHASE25_HP } from './boss-harness.mjs';

const strikes = f => f.game.lightningStrikeSystem.getStrikes();
const near = (v, step = 2 * C) => Math.round(v / step);
const at = (x, y) => () => [x, y];

const dragon = f => f.game.bossSystem.dragon;
const shell = f => f.game.bossSystem.turtleShell;
const head = f => f.game.bossSystem.turtleHead;
const maw = f => f.game.bossSystem.lakeBoss;
const eye = f => f.game.bossSystem.stormEye;
const hoard = f => f.game.dungeonBossSystem.hoardmaw;

/** Every sole-form phase: hp down to a share of max, then let the boss notice. */
const hpTo = (boss, share) => f => { const b = boss(f); b.hp = Math.floor(b.maxHp * share); f.tick(0.1); };

const eyeForm = form => f => { const e = eye(f); e.form = form; e.cycleStep = 'windup'; e._enterStep('windup'); };

const freezeOver = f => { // The Freeze-Over takes a slam with the player over the lake
  const b = maw(f); b.hp = 30; f.tick(0.1);
  for (let i = 0; i < 60 * 60 && b.phase !== 2; i++) {
    if (b.state === 'surfaced' && b.hammerCountdown === null) b.hammerCountdown = 0.1;
    f.hold(b.position.x, b.position.y + C); f.tick();
  }
  if (b.phase !== 2) throw new Error('the Freeze-Over never came');
  // Its freezing ring deletes the Maw's own shots while it spreads
  while (f.game.bossSystem._iceShockwave) f.tick();
};

export const PROBES = [
  {
    id: 'goo-dragon', name: 'Goo Dragon', verb: 'Acquire',
    enter: f => f.enterZoneBoss('green'), boss: dragon,
    phases: [{ name: '1' }, { name: '2', set: hpTo(dragon, 0.6) }, { name: '3', set: hpTo(dragon, 0.3) }],
    attacks: [
      { name: 'cone', phase: 0, launches: /^shot dmg 3 /, bait: at(240, 360) },
      { name: 'head spit', phase: 2, launches: /^shot dmg 2 /, bait: at(240, 360) },
    ],
    windows: [
      { name: 'stun after a reflected shot', phase: 0, by: 'player',
        open: f => dragon(f).bossStunTimer > 0, tell: () => false,
        act: f => { if (f.t > 3 && !f.acted) { f.acted = true; f.game.bossSystem.applyStun(6.0); } } },
    ],
    contract: f => [f.game.gooBlobs.length ? 'goo on the floor' : null, f.game.bossSystem.heads.some(h => h.detached) ? 'loose heads' : null],
    choices: [{ what: 'which shots can be reflected', count: 1, value: f => { const s = f.launches.filter(l => l.atk.damage === 3).slice(0, 15); return s.length === 15 ? s.map(l => +!!l.atk.reflectable).join('') : null; } }],
  },
  {
    id: 'ancient-shell', name: 'Ancient Shell', verb: 'React',
    enter: f => f.enterZoneBoss('red'), boss: shell,
    phases: [{ name: '1' }, { name: '2', set: hpTo(shell, 0.45) }],
    attacks: [
      { name: 'flame stream', phase: 0, launches: /^shot dmg 1 burn/, bait: at(240, 400), strikeFor: 1.1,
        warning: f => shell(f).shellState === 'charging', draw: (r, f, ctx) => r._renderFlameChargeCone(ctx, shell(f), head(f), C),
        lands: 'during', struck: f => f.launches.some(l => /^shot dmg 1 burn/.test(l.label)) },
      { name: 'ricochet rocks', phase: 1, launches: /^enemy_projectile dmg 1 /, bait: at(240, 400) },
      { name: 'head burst', phase: 1, launches: /^shot dmg 2 burn/, bait: at(240, 400) },
    ],
    windows: [
      { name: 'head out', phase: 0, by: 'boss', open: f => head(f).headState === 'extended',
        tell: f => { const { x, y } = shell(f).position; const last = f.last ?? { x, y }; f.last = { x, y }; // real movement, whatever drives it
          const v = Math.hypot(x - last.x, y - last.y); f.cruise = Math.max(f.cruise ?? 0, v); return v < f.cruise * 0.9; } },
    ],
    contract: f => [shell(f).shellState === 'charging' ? 'head out, body stopped' : null, shell(f).bossPhase === 2 ? 'body open, head orbits' : null],
    choices: [
      { what: 'which way it rolls off', count: 2, value: f => { const s = shell(f); if (s.shellState === 'charging') { f.stopped = true; return null; } return f.stopped ? near(Math.atan2(s.ricochetVy, s.ricochetVx), Math.PI / 4) : null; }, once: true },
    ],
  },
  {
    id: 'frosted-maw', name: 'Frosted Maw', verb: 'Anticipate', reads: true,
    enter: f => f.enterZoneBoss('cyan'), boss: maw,
    phases: [
      { name: '1' },
      { name: '2', set: freezeOver },
      ...(MAW_PHASE25_HP ? [{ name: '2.5', set: f => {
        freezeOver(f); maw(f).hp = MAW_PHASE25_HP;
        while (maw(f).phase !== 2.5) { f.hold(240, 380); f.tick(); }
      } }] : []),
    ],
    attacks: [
      { name: 'ice shots', phase: 0, launches: /^shot dmg 3 freeze/, bait: at(240, 400) },
      { name: 'jaw clamp', phase: 0, launches: /^(shot dmg 5 |area .*box)/, strikeFor: 0.4,
        bait: f => { const b = maw(f); return b.state === 'surfaced' || b.state === 'slamming' ? [b.position.x, b.position.y - C / 4] : [240, 400]; },
        warning: f => maw(f).state === 'slamming', ...(DRAWS_CLAMP ? { draw: (r, f) => r._drawClampTelegraph(maw(f)) } : {}) },
      { name: 'breach', phase: 1, launches: /^(shot dmg 7 |area .*disc)/, strikeFor: 0.4, bait: at(240, 240),
        warning: f => maw(f).state === 'breaching', draw: (r, f) => r._drawBreachTelegraph(maw(f)) },
      ...(MAW_PHASE25_HP ? [{ name: 'breach at the ice', phase: 2, launches: /^(shot dmg 7 |area .*disc)/, strikeFor: 0.4, bait: at(240, 240),
        warning: f => maw(f).state === 'breaching' && maw(f).iceBreachesLeft > 0, draw: (r, f) => r._drawBreachTelegraph(maw(f)) }] : []),
    ],
    windows: [
      { name: 'surfaced', phase: 0, by: 'boss', open: f => maw(f).state === 'surfaced', tell: () => false },
      { name: 'surfaced after a breach', phase: 1, by: 'boss', open: f => maw(f).state === 'surfaced', tell: f => maw(f).state === 'breaching' },
      ...(MAW_PHASE25_HP ? [{ name: 'surfaced in phase 2.5', phase: 2, by: 'boss', open: f => maw(f).state === 'surfaced', tell: f => maw(f).state === 'breaching' }] : []),
    ],
    contract: f => [maw(f).state === 'breaching' ? (maw(f).iceBreachesLeft > 0 ? 'the deep ice around you breaks' : 'the floor under you breaks') : null, maw(f).state === 'slamming' ? 'room-wide slam' : null],
    choices: [
      { what: 'where it surfaces', count: 3, value: f => maw(f).state === 'surfaced' ? `${near(maw(f).position.x)},${near(maw(f).position.y)}` : null },
      { what: 'where it breaches', phase: 1, count: 2, value: f => maw(f).state === 'breaching' ? `${near(maw(f).position.x)},${near(maw(f).position.y)}` : null },
      ...(MAW_PHASE25_HP ? [{ what: 'where it breaches in phase 2.5', phase: 2, count: 3, value: f => maw(f).state === 'breaching' ? `${near(maw(f).position.x)},${near(maw(f).position.y)}` : null }] : []),
    ],
  },
  {
    id: 'storm-eye', name: 'Storm Eye', verb: 'Channel', reads: true,
    enter: f => f.enterZoneBoss('yellow'), boss: eye,
    phases: [{ name: '1' }, { name: '2', set: hpTo(eye, 0.6) }, { name: '3', set: hpTo(eye, 0.25) }],
    attacks: [
      { name: 'lightning strike', phase: 0, launches: /^strike dmg 3/, bait: at(240, 360), setup: eyeForm('thundercloud'),
        warning: f => strikes(f).some(s => s.warningTimer > 0), strikeFor: 0.15, solo: f => { eye(f).cadenceTimer = 99; },
        draw: (r, f, ctx) => { for (const s of strikes(f)) if (s.warningTimer > 0) { ctx.beginPath(); ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2); ctx.stroke(); } } },
      { name: 'gale debris', phase: 0, launches: /^shot dmg 1 slime cell/, bait: at(240, 360), setup: eyeForm('gale'),
        warning: f => eye(f).cycleStep === 'windup' && eye(f).form === 'gale' },
      { name: 'cyclone core', phase: 0, bait: at(240, 300), setup: eyeForm('cyclone'), warning: f => eye(f).cycleStep === 'windup' && eye(f).form === 'cyclone', strikeFor: 1 },
      { name: 'black hole core', phase: 0, bait: at(240, 300), setup: eyeForm('blackHole'), warning: f => eye(f).cycleStep === 'windup' && eye(f).form === 'blackHole', strikeFor: 1 },
    ],
    windows: [
      { name: 'calm', phase: 0, by: 'boss', open: f => eye(f).cycleStep === 'calm', tell: () => false,
        setup: eyeForm('gale') },
      { name: 'calm after a black hole catch', phase: 0, by: 'player', setup: eyeForm('blackHole'),
        open: f => eye(f).cycleStep === 'calm', tell: f => eye(f).catchPending !== null,
        act: f => { const e = eye(f); if (e.cycleStep === 'attack' && e.form === 'blackHole') f.hold(e.root.x - C / 2, e.root.y - C / 2); } },
    ],
    contract: f => [eye(f).form],
    choices: [{ what: 'which storm comes next', count: 3, value: f => eye(f).form }],
  },
  {
    id: 'hoardmaw', name: 'Hoardmaw', verb: 'Acquire',
    enter: f => { f.enterVault('green'); hoard(f).dormant = false; f.tick(0.1); f.clearShots(); }, boss: hoard,
    phases: [
      { name: '1' },
      { name: '2', set: f => { hoard(f).scales.clear(); hoard(f).pendingPhaseTransition = 2; f.tick(0.1); } },
      { name: '3', set: f => { hoard(f).scales.clear(); hoard(f).pendingPhaseTransition = 2; f.tick(0.1); hoard(f).hp = 6; f.tick(0.2); } },
    ],
    attacks: [
      { name: 'slam', phase: 0, strikeFor: 0.2, bait: f => [hoard(f).mouthX() - C / 2, hoard(f).mouthY() + 7 * C],
        warning: f => hoard(f).attackState === 'slamTele', draw: (r, f) => r.hoardmaw._drawSlamTelegraph(hoard(f)) },
      { name: 'tongue', phase: 0, strikeFor: 1.2, bait: f => [hoard(f).mouthX() - C / 2, hoard(f).mouthY() + 3.4 * C],
        setup: f => { const h = hoard(f); h.slamCooldown = 60; h.tongueCooldown = 0.2; },
        warning: f => hoard(f).attackState === 'tongueTelegraph', follows: true, before: 20,
        landed: f => !!hoard(f).tongue?.grabbedPlayer, damage: 3, draw: (r, f) => r.hoardmaw._drawTongueTelegraph(hoard(f)) },
      { name: 'scale fan', phase: 0, launches: /^shot dmg 1 .*2x2/, bait: f => [hoard(f).mouthX() - C / 2, hoard(f).mouthY() + 7 * C],
        setup: f => { const h = hoard(f); h.slamCooldown = h.tongueCooldown = h.hoardRevealCooldown = 60; h.fanCooldown = 0.2; },
        warning: f => hoard(f).attackState === 'fanWindup' },
    ],
    windows: [
      { name: 'last scale off', phase: 0, by: 'player', tell: () => false,
        open: f => hoard(f).bossPhase === 2 && hoard(f).enduranceState === 'vulnerable',
        act: f => { if (f.t > 2 && !f.acted) { f.acted = true; hoard(f).scales.clear(); hoard(f).pendingPhaseTransition = 2; } } },
      { name: 'coin sent back', phase: 1, by: 'player', tell: () => false,
        open: f => hoard(f).enduranceState === 'vulnerable',
        act: f => { const h = hoard(f); if (h.enduranceState === 'endurance' && h.enduranceCoins.length) h.breakEndurance(); } },
    ],
    contract: f => { const h = hoard(f); return [h.enduranceState ? `shield ${h.enduranceState}` : null, h.bossPhase === 1 ? h.attackState.replace(/^idle$/, '') : null, h.bossPhase === 3 ? 'spares you, dares you to loot' : null]; },
    choices: [{ what: 'which attack comes next', count: 4, value: f => { const s = hoard(f).attackState; return /^(slamTele|tongueTelegraph|hoardLean|fanWindup)$/.test(s) ? s : null; } }],
  },
];

export const MINIBOSSES = [
  { id: 'giant-slime', name: 'Giant Slime', zone: 'green', encounter: 'giant_slime' },
  { id: 'goblin-army', name: 'Goblin Army', zone: 'green', encounter: 'goblin_army' },
  { id: 'centipede', name: 'Centipede', zone: 'red', encounter: 'centipede' },
  { id: 'sniper', name: 'Sniper', zone: 'cyan', encounter: 'sniper' },
  { id: 'imbue-slime', name: 'Purple Giant Slime', zone: 'yellow', encounter: 'imbue_slime' },
];
