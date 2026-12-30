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

1. **Black Holes that cancel too often.** Tuned 2026-12-30, see the figures below. Levers:
   `SWALLOW_SPEED`, or one lesson per fight.
2. **Interrupt loop.** An interrupt opens the calm, the damage window. Check whether a player with a
   ball at hand can keep the eye from ever finishing an attack. Levers: `KNOCK_LAUNCH`,
   `BOSS_DAMAGE`, a cooldown on interrupts.
3. **Ball count.** There is no cap: one per finished Gale. Note how many a long fight leaves, and
   whether the floor is still playable.
4. **Bow and other ranged loadouts.** Arrows don't move balls, so these players may get only the
   hazard. Decide whether that is intended.
5. **Mana income.** Seven rocks give 14 Mana, 28 if all are charged. Compare with what the player
   normally holds on arrival, and with the reward for the boss itself.

### Figures from a scripted player, 2026-12-30

`node tools/debug/storm-eye-fight.mjs 16` (local, gitignored). The script never dies, gets stripped
gear straight back and dodges crudely, so compare its columns with each other, not with a person.
12 fights each:

| Loadout | Time to kill | Black Holes cancelled by a loose ball | Interrupts by player | Balls at end |
|---|---|---|---|---|
| Hammer, ignores balls | 147 s | 45 of 67 | 0.1 a fight | 4.8 |
| Hammer, knocks balls | 100 s | 21 of 48 | 2.8 of 12.9 attacks | 2.5 |
| Sword, ignores balls | 180 s | 54 of 77 | 0 | 6.8 (most seen: 13) |
| Sword, knocks balls | 117 s | 17 of 40 | 3.0 of 15 attacks | 3.8 |
| Bow, then fists | 206 s (1 of 12 not done at 300 s) | 61 of 90 | 0 | 7.1 |

1. **Tuned.** The table is from `SWALLOW_SPEED` 120, where about 8 in 10 Black Holes with a ball in
   the room cancelled if the player left balls alone. The user wants it seen often enough to learn from
   but not common, so it is now 140: 69 of 256 cancel (27%) for players who leave balls alone, 26 of
   151 (17%) for players who knock them (24 fights per loadout). Balls top out at 150 px/s, so small changes matter.
   Still to confirm by hand: that it teaches, and that the Black Hole now feels like a threat.
2. **Not seen.** The script broke about one attack in five. A better player may do more.
3. **No runaway.** Ends at 3 to 7 balls, 13 at worst.
4. **Bow.** It has 10 arrows a room, so it runs dry with the eye near 64 of 90 HP. The rest is
   Punches, and a Punch does knock balls.
5. **Mana.** Not measured. Each Mana is worth 2 on the meter, so 14 fill almost three slots of 10.

Record per run: time to kill, damage taken by source, balls at the end, interrupts by player and by
Black Hole, Mana gained.

## 3. Edge cases, headless: done 2026-12-30

All pass, no faults to log. Seeded runs, with the boss on its own cycle: leaving and coming back (before
and after the kill, and with a pool on the floor), dying and starting a new run, a kill by ball, two
balls in one frame, 783 throws at pillars, corners and rocks, 14 to 22 balls for 120 s, 200 arenas,
Rubber Boots, companions. Frame time was measured on the update only, not on drawing. Mana Rocks turn
up in 1 yellow room in 10 (5000 rooms), none in other zones.

## 4. Sound

Made and wired 2026-12-30. The eye's voice was remade and approved the same day, but for the Gale windup (`sound-backlog.md`, To replace). Check that a knock, a landing and a hit on the eye
can be told apart mid-fight, that each windup names its Storm Form, and that the wind doesn't tire over
a whole fight (`WIND_SOUNDS` in `StormEye.js` sets its volume).

## Order

Section 3 is done. Next, 1 and 2 together. Log confirmed
faults in `known-bugs.md`, tune constants one at a time, and rerun `npm run build` and
`node tools/check-reset-parity.mjs` after each change.
