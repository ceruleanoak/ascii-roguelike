# Storm Eye test plan

For the Storm Eye changes of 2026-12-30: the reworked Cyclone and Black Hole, Spike Balls
(`SpikeBallSystem.js`) and Mana Rocks (`ManaRock.js`). Delete this file and its pinboard row when
every section is settled.

## Already checked

Scripted headless runs, plus one browser screenshot of the arena. No need to repeat unless the code
changes:

- A finished Gale leaves one ball. Every form moves balls. A knock carries about 3 cells.
- A knock into the eye interrupts all four attacks: 3 damage, 6 charged.
- Contact costs 1 HP, with or without defense. A roll avoids it.
- A bolt charges a ball and throws it toward the player. A charged ball electrifies water.
- A Mana Rock gives 2 Mana, 4 charged, and refuses a blade.
- Build and reset parity pass.

Those runs placed balls and forced the boss's form by hand. Nobody has played a whole fight, and
every tuning number is a first guess.

## 1. Full fight, by hand

Setup: `npm run dev`, type `CHEAT` + SPACE, then BOSSES → STORM EYE. God mode off, or damage can't be
judged. Do three runs: a hammer (can break Mana Rocks), a blade (can't), a bow (can't knock balls).

| Check | Pass when |
|---|---|
| Cyclone | It can be outrun or sheltered from, and its edge is visible. |
| Gale debris | Seen in time to dodge, against the wind motes. |
| Black Hole | Running outward escapes from anywhere; no spot is hopeless. |
| Pools | The floor gets riskier over the fight but dry ground always remains. |
| Spike Ball at rest | Reads as a hazard, and as something to hit, with no words. |
| Knock | The arc and bounce read. Aiming at the eye works on purpose, not by luck. |
| Charged ball | The flicker is noticed before it is touched. The 1.5 s zap doesn't chain into unavoidable hits. |
| Lightning throw | It can be dodged after the bolt lands. |
| Mana Rock | Violet reads as Mana. The charged blink makes the player want to break it. |
| Charged rock | A hammer can break it within 4 s without being shocked. |

Repeat one run with each roll type that differs (Green Ranger's slide has no i-frames).

## 2. Balance risks to settle

Most likely to need a change, worst first:

1. **Black Holes that always cancel.** Any ball more than about 7 cells away interrupts the attack.
   Late in the fight, with balls everywhere, that may be nearly every Black Hole. Count them.
   Levers: `SWALLOW_SPEED`, or one lesson per fight.
2. **Interrupt loop.** An interrupt opens the calm, the damage window. Check whether a player with a
   ball at hand can keep the eye from ever finishing an attack. Levers: `KNOCK_LAUNCH`,
   `BOSS_DAMAGE`, a cooldown on interrupts.
3. **Ball count.** There is no cap: one per finished Gale. Note how many a long fight leaves, and
   whether the floor is still playable.
4. **Bow and other ranged loadouts.** Arrows don't move balls, so these players may get only the
   hazard. Decide whether that is intended.
5. **Mana income.** Seven rocks give 14 Mana, 28 if all are charged. Compare with what the player
   normally holds on arrival, and with the reward for the boss itself.

Record per run: time to kill, damage taken by source, balls at the end, interrupts by player and by
Black Hole, Mana gained.

## 3. Edge cases, headless

Write as one script in `tools/debug/` on `tools/lib/headless-game.mjs`. Seed it, and let the boss run
its own cycle instead of forcing forms.

- Leave the arena and come back, before and after the kill: balls, pools, rocks and boss are
  consistent, with no second set of rocks.
- Die in the arena, then start a new run and reach it again: nothing carries over.
- Kill the eye with a ball, and with a ball in flight: loot and exits still work.
- Two balls hitting the eye in one frame: one interrupt, no error.
- A ball against a pillar, a border corner, a Mana Rock: never stuck, never outside the room.
- Ten or more balls through a full Cyclone and Black Hole: positions stay finite, frame time holds.
- 200 arenas: every exit is reachable past the rocks, and no rock is in water or a pillar.
- 1000 yellow rooms: Mana Rocks in about 1 in 12, none in other zones.
- Rubber Boots worn: a charged ball costs its 1 HP but doesn't zap.
- Companions near balls and winds: no crash. Not being caught by the Cyclone or Black Hole is known
  bug #590, not a new one.

## 4. Sound

Five Spike Ball sounds are silent placeholders: `grep -n "spike_ball_" src/systems/AudioSystem.js`.
Once made, check that a knock, a landing and a hit on the eye can be told apart mid-fight.

## Order

Section 3 first, since a bug there would spoil the playtest. Then 1 and 2 together. Log confirmed
faults in `known-bugs.md`, tune constants one at a time, and rerun `npm run build` and
`node tools/check-reset-parity.mjs` after each change.
