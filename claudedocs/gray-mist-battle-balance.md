# Gray: Mist Battle balance tests (beta, 2026-12-29)

Branch `balance-testing-beta`, cut from main at `5049310`. Scope: the Mist Battle's Act 1 (warm-up waves, the Grasp's phases, the Gray King) against accepted boss rules 2, 4, 5 and 6 (Pure Rogue boss comparison doc), with timing counted on the 94 bpm heartbeat (one beat = 0.638 s). The zone bosses, the Hoardmaw and the five minibosses outside Gray are covered on the `balance-rules` branch.

Nothing in this file decides anything. Where a measurement raises a tuning or design question, it is listed under Open questions for Thomas.

**Focus (Thomas, after the first pass):** the warm-up waves are the biggest concern. The Gray King is a scenario more than a battle, and no loss is expected there. Of the Grasp, the Fingers being too easy is the concern. The second pass below fixed the bot's pathing so both could be measured.

## Tools

- **CheatMenu > TRINE** picks each body's character, three weapons, armor and consumable for the BOSSES Mist Battle and Grasp entries; anything not picked stays random. **TRINE > SET > LAST LOST** pins the run's last three mist-out snapshots (the death loadouts). **LAST BATTLE** pins the Trine of the last battle started, so a random roll can be fought again. The console line `[CHEAT] ✓ Mist Battle:` prints each body's character, slots, armor and consumable.
- **`node tools/mist-battle-probe.mjs timings`** prints every tell, window and pressure timer from live data, in seconds and beats.
- **`node tools/mist-battle-probe.mjs fight --fight king|grip|clutch|fingers|warmup|act1|act1-hands`** runs a scripted Primary through the real Game over N seeds. Input goes through the real keydown path, and the Flanks mirror the Primary as in play. Policies: `idle` (no input), `press` (walk at the nearest open target and attack), `roll` (press, plus a roll away from every visible tell). `--trine` pins a loadout, `--verbose` prints one line per run and `--trace` prints the run's state every 5 s. `act1` chains the warm-up through the Fingers and `act1-hands` starts at the Hands. `--revive 5,15,...` sets the Dormant time per run, and `--tune KEY=V,...` sets GRASP_TUNING values, both inside the probe process only. A "By stage" line shows how worn the Trine arrives at each stage. With `--verbose`, each run's line also gives the Fingers' time, arrival HP, damage, pool left, seconds with a tip at the floor or past the Trap Line, floor arrivals, the first one's time, the Primary's height while a tip is down, and the shadow mist's takes at four rise speeds. Each fight also reports damage taken by source (attacker glyph, and melee, shot or other) and the enemies met.

The bot walks a breadth-first path over walls, solid objects, climb rock and the Fingers. It answers a full-slot pickup prompt by keeping its loadout. It never Rotates, never swaps weapons, ignores the mist, and treats a bow as a tap weapon (a bow needs a held charge). Read its numbers as one policy against another, not as what a player will see.

## Timings in beats

From `mist-battle-probe.mjs timings`. The Grasp runs on real seconds, and the King on the doubled enemy clock, converted here.

| Stage | Timer | Seconds | Beats | Random? |
|---|---|---|---|---|
| Hands | flex tell before a reach | 0.70 | 1.10 | no: the reach goes for the free body nearest the palm |
| Hands | reach window (hittable) | up to 1.80 | 2.82 | |
| Hands | grip between reaches | 1.4–2.6 | 2.19–4.07 | yes |
| Hands | punch shiver before the lunge | 0.40 | 0.63 | no: lunges at the Primary's spot at the tell's end |
| Hands | squeeze tick while held | 2.00 | 3.13 | 2 damage through armor |
| Clutch | shiver before a dive | 0.30 | 0.47 | the diver and its target body are random |
| Clutch | between dive calls | 0.9–1.8 | 1.41–2.82 | yes |
| Fingers | none: tips press continuously | — | — | pace 0.8–1.2 per Finger, random |
| Fingers | stall after a hit | 1.00 | 1.57 | |
| King | melee windup | 0.50 | 0.78 | |
| King | between swings | 0.65 | 1.02 | |
| Summit | decel, then south open | 2.5 + 2.5 | 3.92 + 3.92 | |
| Trine | a Dormant body lies still | 15.0 | 23.5 | |

No timer lands on a whole beat. Only the Hands' flex is longer than one beat; the Clutch's tell is under half a beat.

## Bot fights

Second pass, bot with pathing. Median over 12 seeds (24 for the warm-up), each seed rolling its own Trine. "Hand-offs" counts times the Primary changed: a body going Dormant, or a Primary being held (a held Primary rotates).

| Stage | idle | press | roll |
|---|---|---|---|
| **Warm-up** (24 seeds) | 0/12 cleared, 8 wipes | **9/24** in 112 s, 13 wipes, 2 timeouts | **5/24** in 194 s, 16 wipes, 3 timeouts |
| **Great Hands** | 0/12, 16 damage | 9/12 in 63 s, 1 wipe, 21 damage | 11/12 in 72 s, 1 wipe, 19.5 damage |
| **Clutch** | 12/12 in 29 s, 4 damage | 12/12 in 28 s, 7.5 damage | 12/12 in 30 s, 10.5 damage |
| **Fingers** | 0/12, **0 wipes**, 171 damage in 180 s | **12/12 in 40 s, 0 wipes, 22.5 damage** | same as press (no tell to roll from) |
| **Gray King** | 0/12, 11 wipes | 12/12 in 6.2 s, 0 damage; 113 of 115 windups cut short | 12/12 in 11.2 s, 1.5 damage |

### Warm-up waves

The hardest part of Act 1 for the bot by a wide margin, and the only stage where both attacking policies wipe more often than they clear.

- **How it runs:** the arena opens with 3 enemies from Gray's depth-9 band (Necromancer N, Mourner A, Gravejumper J, Barrow Tyrant Y). When fewer than 3 stand, 4 more come 1.5 s later, 3 times. The Grasp rises only once every enemy is dead, including summoned ones.
- **Necromancers stretch it:** each raises a Skeleton every 4 s real (spawnCooldown 8 on the enemy clock), up to 3 alive and 6 in its life. Skeletons count toward the 3-enemy floor that holds back the next wave, and they all have to die. Across the 24 press runs the bot met 219 Skeletons against 76 Necromancers.
- **Shots do the damage:** for the press bot, Barrow Tyrant shots are 56% of all damage taken, Necromancer shots 18%, Mourner shots 11%, and melee 10%. Rolling didn't move the share much (Y 49%).
- **Big hits:** in the arena (depth 9 plus hardMode) a Barrow Tyrant has 26 HP and fires for 8 against bodies of 10 to 12 HP. Its windup is 0.65 s (1.02 beats) and can't be interrupted (`windupImmune`). Necromancer 17 HP / 5, Mourner 14 HP / 5, Gravejumper 8 HP / 5, Skeleton 9 HP / 3. None of them has `telegraph` data.
- **Spawn distance:** opening enemies stand 3 to 20 cells from the Primary. A Tyrant 3 to 8 cells away is already inside its 7-cell range on the first frame. 4 of 24 press runs wiped inside 30 s.
- **Rolling made it worse:** the roll bot rolls away from every windup and shot it can see, which pulls it off its target. It took more damage (75 against 49.5) and cleared less. A player who rolls with judgment may do far better; this only says the waves don't reward rolling on every warning.
- **Not in the bot:** Mourners pull the mist in by 2 cells each, and the Trine parts it 1.5× around every body. Ranged enemies firing from inside the mist is something only play can show.

### Warm-up against the revive cooldown

Thomas named the revive cooldown as the major balance lever for the waves. It is `DORMANT_TIME = 15` at `src/systems/MistBattleSystem.js:113`: a Primary that falls with an awake Flank left goes Dormant for that long, then wakes at full HP. The probe's `--revive` option overrides it for its own runs only; the game's value is unchanged.

`node tools/mist-battle-probe.mjs fight --fight warmup --runs 24 --policy press,roll --revive 5,10,15,20,30 --max 300`, the same 24 seeds at each value (20 s: 20 seeds, since the last four ran past the tool's time limit):

| Dormant time | press: cleared | press: wipes | press: median clear | press: median damage | roll: cleared | roll: wipes | roll: median clear |
|---|---|---|---|---|---|---|---|
| 5 s | **22/24** | 1 | 131 s | 77.5 | 19/24 | 2 | 208 s |
| 10 s | 14/24 | 8 | 118 s | 68 | 7/24 | 14 | 211 s |
| **15 s (today)** | 9/24 | 13 | 112 s | 49.5 | 4/24 | 17 | 157 s |
| 20 s | 9/20 | 11 | 141 s | 40 | 2/24 | 21 | 245 s |
| 30 s | 5/24 | 18 | 92 s | 30 | 1/24 | 21 | 194 s |

How to read it:

- **Clear rate tracks the cooldown steeply.** From 15 s down to 10 s the press clear rate goes from 9/24 to 14/24, and at 5 s to 22/24. Above 15 s it falls more slowly.
- **Damage taken rises as the cooldown falls.** This doesn't mean the fight is harder: bodies come back sooner and take more hits before the stage ends.
- **Median clear time isn't comparable across rows.** At long cooldowns only the fast runs survive, which pulls the median down (92 s at 30 s).
- **Roll trails press at every value.** The bot's roll-on-every-warning habit loses at every cooldown, so the cooldown changes how far it trails, not the order.
- **Repeat runs vary by about one run.** The same seeds without an override gave press 9/24 and roll 5/24 at 15 s. The press numbers are the steadier read.
- **The Dormant time is shared.** The same value covers every Act 1 stage, so it also sets how forgiving the Hands, the Clutch and the Fingers are. For the Fingers it is the whole threat (12 seeds, 180 s cap):

| Dormant time | Fingers, idle | Fingers, press |
|---|---|---|
| 15 s (today) | 0 wipes (171 damage absorbed) | 12/12 in 40 s |
| 20 s | **12/12 wipe** | 12/12 in 41 s |
| 25 s | 12/12 wipe | 9/12, 3 wipes |
| 30 s | 12/12 wipe | 9/12, 3 wipes |

So the two concerns pull this one lever in opposite directions. A shorter Dormant time makes the warm-up kinder and keeps the Fingers harmless. A longer one makes the Fingers able to end a run, from 20 s up, and the warm-up harder.

### Fingers

The first pass's stall was the bot, not the fight. A controlled test let the Fingers press to the floor with the Primary in god mode, then swung at the nearest Finger. A sword landed 8 of 20 blows (pool 120 → 104), a Rootstaff, Pearl Dagger and Kunai 3 or 4 each, and a gun hit from 97 px. Swollen Fingers keep taking damage. The bot had been treating the one-cell gaps between them as blocked.

With that fixed:

- **The Fingers can't end a run by themselves at today's 15 s Dormant time** (see the revive sweep above for longer ones). Touch damage is 1 a second per body and lands only on the Primary, so it drains at most 1 HP a second. A body of 10 to 12 HP lasts 10 to 12 s, and a Dormant body wakes at full HP after 15 s, so the first body is back before the third falls. An idle Trine took 171 damage over 180 s in every seed and never wiped.
- **Passing the Trap Line changes nothing but the room's shape:** the Fingers swell until the gaps are one cell wide. There's no extra damage and no failure state.
- **Fighting them is cheap:** pressing clears every seed in a median 40 s for 22.5 damage, about two bodies' worth, which the Dormant wake gives back.
- **No reading:** there is no tell and nothing to dodge, so the roll bot played exactly like the press bot. The only variables are each Finger's random pace (0.8–1.2) and the speed-up as the pool drains (up to ×2).

### Others

- **Gray King:** pressing interrupts the windup almost every time, because three mirrored swings land on one press, and the King never lands a hit. This matches the King being a scenario rather than a battle.
- **Clutch:** ends on a timer (three waves, a 10 s linger, a retreat), not on kills. Doing nothing gets through with the least damage.
- **Great Hands:** most seeds clear in about a minute. A roll slips the catch.

## Fingers as the last leg of a marathon

Thomas, relayed: "The fingers need refined features. Should feel like the last leg of a marathon rather than a skill check." This section maps today's code against that. It records findings only. No default was changed, and nothing below picks a design.

### What the Fingers are today

Source: `src/systems/grasp/fingers.js`, with tuning in `src/data/grasp.js`.

- Four Fingers, each 5 cells wide, come down their own lanes. They start staggered (tips 2, 7, 4 and 9 cells above the screen) and reach at 22 px/s × a random pace of 0.8–1.2 each. They speed up as the shared pool drains, up to ×2 when it's empty (FINGER_RAGE).
- A hit anywhere on a Finger draws from one shared pool of 120 HP. Mirrored Flank swings count too. A hit knocks the tip back 80 px and stalls it for 1 s.
- Touch: 1 damage, through armor, on a 1 s per-body cooldown. Only the Primary takes damage, so the Trine loses at most 1 HP a second however many Fingers touch it.
- Below the Trap Line (7 rows above the floor) the Fingers swell until the gaps between them are one cell wide. Swelling is the Trap Line's only effect: there's no damage, no timer and no failure state.
- There is no tell, and nothing to dodge. The pool empties, the Fingers withdraw and the Summit starts.

### Why they play as nothing, or as a check

- **As nothing:** a body has 10 to 12 HP and drains at 1 HP a second, so it lasts 10 to 12 s. A Dormant body wakes at full HP after 15 s. The first body is back before the third falls, so a Trine that does nothing never wipes (171 damage over 180 s in every seed). Only how long a body lasts against the Dormant time decides whether standing still can ever end the run.
- **As a check, but on gear rather than skill:** with no tell, the roll bot played the same as the press bot. The clear time is the pool divided by the Trine's damage output, so reach and damage per second (the loadout) set it, not reading or timing.
- **The one lever that bites makes a cliff:** at 2 touch damage the same fight wipes the press bot in 9 of 12 seeds, in about 28 s (table below). That's a sudden loss, not a slow drain.

### How worn the Trine arrives

The GRASP: FINGERS cheat entry starts a fresh Trine (97% HP, 3 awake), which hides the earlier stages' wear. Two chained runs, 12 seeds each, press bot, 15 s Dormant time:

| Run | Reached the Fingers | Arrive (awake, share of full HP) | Wiped in the Fingers | Fingers time / damage |
|---|---|---|---|---|
| Full Act 1 (warm-up → Hands → Clutch → Fingers) | 3/12 (9 wiped in the warm-up) | 3 awake, 34% | 1 of 3 | 52 s / 17 |
| From the Hands (Hands → Clutch → Fingers) | 8/12 (4 wiped in the Hands) | 3 awake, 53% | 2 of 8 | 27 s / 15.5 |
| Fresh (GRASP: FINGERS) | 12/12 | 3 awake, 97% | 0 of 12 | 40 s / 22.5 |

Per stage on the way in, for the from-the-Hands run: the Hands took a median 25 damage over 65 s with 12.5 hand-offs, and the Clutch took 5.5 over 30 s. In the full run the warm-up took 40 over 90 s. "Share of full HP" counts the awake bodies' current HP against the whole Trine's maximum.

So a worn Trine already loses to today's Fingers sometimes: 3 of the 11 that arrived wiped there, against none arriving fresh. The samples are small, 3 and 8 runs, because most bots die earlier. Read this as a direction, not a rate.

### Each lever, measured on a fresh Trine

*Measured before the elemental-damage fix (see "Built on this branch" below). Trines carrying status weapons dealt nothing to the Fingers with them. The warm-up waves are ordinary enemies and weren't affected.*

12 seeds. idle = no input, press = attack the nearest Finger. Each run changed one value inside the probe process only (`--tune` or `--revive`). The game's defaults are untouched.

| Lever (today → tested) | idle | press: clears, time, damage, hand-offs |
|---|---|---|
| Today | 0 wipes, 171 dmg in 180 s, 70 s with ≤1 awake | 12/12, 40 s, 22.5, 2 |
| Touch damage 1 → 2 | 12 wipes, in 32 s | 3/12 (9 wipes), 31 s, 30, 2 |
| Touch cooldown 1.0 → 0.5 s | same as today | same as today |
| Dormant time 15 → 20 s | 12 wipes, in 53 s | 12/12, 41 s, 23.5, 2 |
| Pool 120 → 240 | 0 wipes, 295 dmg in 300 s, 127 s with ≤1 awake | 12/12, 87 s, 56.5, 5 |
| Reach speed 22 → 11 px/s | 0 wipes, 151.5 dmg | 12/12, 50 s, 32.5, 2.5 |
| Reach speed 22 → 44 px/s | 0 wipes, 179 dmg | 12/12, 43 s, 22.5, 2 |
| Rage 1 → 0 (no speed-up) | same as today | 12/12, 45 s, 25.5, 2 |
| Knockback 80 → 40 px | same as today | 12/12, 46 s, 26.5, 2 |
| Stall 1.0 → 0.3 s | same as today | 12/12, 43 s, 28, 2 |
| Squeeze gap 1 → 0 cells | 0 wipes, 119.5 dmg, 12 s with ≤1 awake | 12/12, 40.5 s, 23, 2 |
| Trap Line 7 → 14 rows | not tested (see below) | not tested |

What the table shows:

- **Drain rate:** touch damage is the only lever that turns the drain into a loss, and at 2 it's a cliff for both bots. A shorter touch cooldown does nothing, because the Player's own 1.0 s invulnerability after any hit (`INVULNERABILITY_DURATION`, `src/entities/Player.js:13`) already caps contact damage at one hit a second. A faster drain would need more than one of these two values changed.
- **The 15 s Dormant time:** at 20 s the idle Trine wipes in every seed, but the press bot doesn't notice (41 s against 40 s). It decides whether doing nothing can lose, not how hard fighting is. The same constant sets the warm-up's clear rate, as the revive sweep above shows.
- **Length without a cliff:** only the pool size stretched the fight while keeping it winnable. Doubling the pool more than doubled the time (87 s) and the damage (56.5, about five bodies' worth, five hand-offs), with no wipes. Halving the reach speed added 10 s and 10 damage. For the press bot, those two were the closest to a longer grind.
- **Small effects:** rage, knockback, stall and a faster reach each moved the press bot by 3 to 6 s and up to 5.5 damage.
- **Swelling:** closing the gaps fully (squeeze gap 0) lowered the idle Trine's damage, 119.5 against 171, and its time at one awake body or none, 12 s against 70. I haven't traced why. One guess is that fully swollen Fingers push the body out of touch range instead of holding it in contact. The press bot didn't change.
- **What passing the Trap Line costs:** nothing beyond the swelling, so there's no cost to measure. The row count can't be tested with `--tune`: `TRAP_LINE_Y` is computed once when `fingers.js` loads (`fingers.js:16`, and again in `GraspDraw.js:23`), before the probe sets a tuning value. Testing it needs a module-level override, which I didn't add.

### For Thomas to play (Fingers as a last leg)

- The full MIST BATTLE through to the Fingers, then GRASP: FINGERS on its own with the same Trine (TRINE > SET > LAST BATTLE). Does arriving worn make the Fingers feel like the end of a long run, or are they still flat?
- Standing still in GRASP: FINGERS: does a 1 HP a second tick with no tell read as wear, or as noise in the background?
- Passing the Trap Line: does the squeeze read as "the room is closing", and should it read as a cost?
- Any length change. The bot shows that a bigger pool makes the fight last longer, but only play shows whether 80-odd seconds of hitting Fingers feels like a marathon's last leg or like a chore.

### Questions this raises

1. **Arrival wear:** should the Fingers be judged against a worn Trine (34–53% HP arriving, in the bot's chained runs) or a fresh one? Today's numbers say they're harmless fresh but already finish some worn Trines.
2. **Attrition or loss:** in the marathon framing, should standing still be able to lose? If so, by what: a faster drain, a longer Dormant time during the Fingers, or something the Trap Line does?
3. **Drain cap:** contact damage is capped at one hit a second by two values, the touch cooldown and the Player's invulnerability, and goes only to the Primary. Is this cap meant to hold?
4. **Length:** is the Fingers' length meant to come from the pool (today 120), from the Trine's output, or from something else?
5. **The Trap Line:** is it meant to cost something? Today it changes the room's shape and nothing else.

### Thomas's answers (2026-12-29)

1. **Arrival wear:** judge the Fingers against a worn Trine, not a fresh one.
2. **Attrition or loss:** "You have to fight or die." The Fingers can't reach the bottom without penalties.
3. **Drain cap:** unsure about the one-hit-a-second contact cap. Still open.
4. **Length:** length comes from the pool's HP, but how long the fight takes is the biggest risk.
5. **The Trap Line:** explained in Duet; no answer needed here.

### Pool HP from a worn arrival

*Measured before the elemental-damage fix (see "Built on this branch" below): 20 of 79 loadout weapons dealt nothing to the Grasp, which accounts for most of the long tail here.*

Per answers 1 and 4: worn arrivals only, with clear time as the headline. The runs start at the Hands (`--fight act1-hands`), since a full Act 1 sends only 3 of 12 bot runs to the Fingers. Settings: attacking bot, 24 seeds, today's 15 s Dormant time, and `--tune FINGERS_HP` inside the probe process only. The stages before the Fingers don't depend on the pool, so the same 20 of 24 seeds reach the Fingers at every value. They arrive with a median 48–50% of the Trine's full HP, all three awake in 15 of the 20.

| Pool HP | Cleared / reached | Median Fingers clear time | Fastest – slowest clear | Median damage taken (cleared) | Share of the fight with a tip at the floor | Past the Trap Line |
|---|---|---|---|---|---|---|
| 60 | 17 / 20 | 30 s | 12 – 61 s | 9 | 23% | 35% |
| 120 (today) | 16 / 20 | 43 s | 19 – 112 s | 17.5 | 46% | 55% |
| 180 | 14 / 20 | 53 s | 30 – 146 s | 23 | 54% | 62% |
| 240 | 17 / 20 | 76 s | 38 – 194 s | 34 | 65% | 71% |
| 360 | 14 / 20 | 98 s | 60 – 308 s | 61 | 74% | 79% |

The clear time runs from the Fingers' arrival to the start of the Summit, so it includes the short withdrawal. The floor and Trap Line shares are medians over the cleared runs, of the seconds with any Finger's tip there.

What it shows:

- **Clear time grows with the pool, but the spread grows faster.** At today's 120 the slowest Trine takes 6 times as long as the fastest (19 s against 112 s). At 360 the range is 60–308 s. The same seeds are slowest at every pool (20, 21, 22 and 4), and the seed fixes the Trine, so the loadout sets the tail. This is the length risk from answer 4: one pool value gives very different fight lengths to different Trines.
- **The pool doesn't decide most Fingers wipes.** Seeds 7, 14 and 23 wipe in every pool, within 2 to 26 s. Seed 14 arrives with 3% HP. Those losses come from arrival wear, not length. The extra wipes at 180 and 360 (seeds 2, 4 and 12) include one long grind loss: seed 4 at 180 went down after 163 s, with 9 of 180 pool left. Wipe counts move by 1 or 2 between neighbouring values (seed 12 wipes at 120 and 180 but not at 60 or 240). Read wipe differences of that size as noise.
- **Today's winning play already lets the Fingers reach the bottom.** At 120, a Finger's tip sits at the floor for 46% of a winning fight and below the Trap Line for 55%. The bot attacks the nearest Finger, so the other three keep reaching. Any penalty for reaching the bottom (answer 2) would land on today's winning play about half the time, more with a bigger pool. A player would have to spread hits across all four lanes to avoid it. Whether that reads as "fight or die" or as a sudden loss is for play.

### Where a bottom-reach penalty would hook in

Code only. Nothing here was changed, and this doesn't pick a penalty.

- **The moment a tip reaches the floor:** `src/systems/grasp/fingers.js`, `update()`. The line `f.tipY = Math.min(FLOOR_TOP, f.tipY + reach * f.pace * dt)` clamps the tip at the floor. Nothing is flagged or fired when the clamp first holds. The per-Finger object made in `spawn()` is fresh each stage, so a per-Finger flag or timer there needs no reset handling.
- **How far past the Trap Line a tip is:** the same file's `squeeze(finger)` already returns 0 at the Trap Line and 1 at the floor. It drives the swelling and could also drive a graded cost.
- **A per-frame check over all four Fingers:** `src/systems/GraspSystem.js`, `update()`, `case 'fingers'`, which already calls `fingers.update` and tests `fingersHp` for the move to the Summit. The phase clock `this.timer` resets in `_setPhase`, so time spent in the Fingers is available there. Any new field on GraspSystem itself would need adding to its reset, and `node tools/check-reset-parity.mjs` checks that.
- **Damage to the Trine:** `GraspSystem.hurt(body, damage, from, { cooldown, ignoresArmor })` → `MistBattleSystem.hurt`. The Fingers' touch damage and the climb's crush (`climb.resolveBlockers`, CRUSH_DAMAGE 1) both go this way. It carries the per-body cooldown (CONTACT_COOLDOWN 0.8 s by default), and each hit is also capped by the Player's 1.0 s invulnerability. A penalty sent through it inherits both caps unless it passes its own cooldown, and it reaches only the bodies passed to it.
- **Bodies in reach:** `grasp.bodies()` (`mist.livingBodies()`), as `fingers.resolveContact` uses it. Rock blocks a wider set, `mist.presentBodies()`, which includes Dormant bodies so none wakes inside rock.
- **Shown to the player:** `src/rendering/effects/GraspDraw.js:86` draws the Trap Line while the Fingers live. Its row is computed at load (`GraspDraw.js:23`), as in `fingers.js:16`.
- **Measuring it:** the probe now prints, per run with `--verbose`, the seconds any tip spends at the floor and past the Trap Line, plus the pool left when the Fingers stage ends. That gives a baseline for how often a penalty would fire.

### Thomas's idea: a rising mist as the bottom-reach penalty

Thomas, relayed (his words, 10:40 AM, 2026-12-29): "The trap line was meant for the fingers to squeeze togeth making them impossible to dodge. But what would be better is a burgeoning mist from the bottom that takes one member of the trine if enveloped."

The relay frames this as the penalty for the Fingers reaching the bottom (answer 2). Below are the code hooks and what such a mist would interact with. Nothing has been built and no default has changed.

#### Where it would hook in

- **When the mist rises:** the same trigger points as above. The floor clamp in `fingers.js` `update()` catches a tip arriving. `squeeze(finger)` gives a graded 0–1 past the Trap Line, which could set how high the mist has risen. The `'fingers'` case of `GraspSystem.update()` covers all four Fingers each frame. The Trap Line row (`TRAP_LINE_Y`, `fingers.js:16` and `GraspDraw.js:23`) already marks a height, and today it only drives the swelling.
- **Drawing it:** the gray mist is `GrayZoneSystem`'s field of `~` motes, built by `buildMistMotes` in `rendering/effects/MistMotes.js` and drawn in `renderMist()`. In the Mist Battle the field thins around every body and every Grasp part, through `_clearings()` → `MistBattleSystem.mistClearings()` → `GraspSystem.mistClearings()`. A rising band would be a new term there, the opposite of a clearing: mist that stays thick below some line whatever bodies stand in it. A closing mist already exists twice: the depth-10 mist-out (`mistOutPhase` grace → shrink) and the Act 2 ending (`grayZoneSystem.closeOver(callback)`). These are the game's existing "the mist takes someone" ceremonies.
- **"Enveloped":** a body test against the band's top edge. `mist.presentBodies()` covers awake and Dormant bodies, and `grasp.bodies()` (`mist.livingBodies()`) covers awake ones only. The Flanks stand 2 cells behind and 1.5 to the side of the Primary (`FLANK_BACK`, `FLANK_SIDE`), so the three bodies can sit at different heights, and one can be enveloped without the others.
- **"Takes one member":** two existing paths, with different results.
  - `MistBattleSystem._goDormant(member)` puts the body down for `DORMANT_TIME` (15 s), then it wakes at full HP. Taking a body this way is a 15 s loss.
  - `MistBattleSystem._fall(member)` bursts the body and removes it from physics for good. In Act 1 nothing brings it back. This path is closest to the depth-10 mist-out, where the mist takes a character.
  - Taking the Primary needs the hand-off that `_catchPrimaryDeath()` does (`rotate()` before the body goes). Otherwise `game.player` stays pointed at a removed body.
  - Today nothing hurts a Flank in Act 1: `hurt()` and `_applyDot` both skip Flanks. A mist that takes a Flank would be the first thing in Act 1 that can.

#### What it would interact with

- **The Dormant revive:** if a taken body goes Dormant, the 15 s wake gives it back. That's the loop that makes standing still safe today. If it falls for good, the Dormant wake can't undo it, and the Trine has one fewer body to hand off to. A Dormant body still stands in the arena (`presentBodies`), so whether the mist can take a Dormant body changes the cost: taking it gives up a body that was coming back anyway.
- **The wipe check:** the run ends in `_catchPrimaryDeath()` → `_extinguishOthers()` only when the Primary falls with no awake Flank left. Each body the mist takes for good brings that check one body closer. Two taken leaves a single body, and its next fall ends the run.
- **The stages after the Fingers:** the Summit, then the Gray King (6 a hit at the arena's depth). A Trine down a body or two reaches the King with fewer hand-offs. `startAct2()` rebuilds all three bodies from `this.snapshots`, using `old[i].body` positions. As written, a body taken in Act 1 comes back for Act 2 unless that changes.
- **Reset parity:** any new GraspSystem or MistBattleSystem field (the mist's height, which bodies it took) goes in their `reset()`, and `node tools/check-reset-parity.mjs` checks it. A per-Finger value can live on the Finger objects, which `spawn()` makes fresh each stage.

#### How often it would fire today

The probe now counts, per run, how many times a tip newly reaches the floor, when the first one arrives, and how high the Primary stands while a tip is down. I reran these from Hands starts at today's pool 120, attacking bot, 24 seeds. 19 reached the Fingers, one fewer than the earlier sweep's 20, which is seed noise. 14 cleared. An idle Trine on the fresh cheat entry was also run, 24 seeds.

| | Floor arrivals per fight | First arrival | Primary's height while a tip is down |
|---|---|---|---|
| Worn, attacking, cleared runs (14) | median 2, range 1–9 | median 21 s, range 16–26 s | median 27 rows above the floor (of 29) |
| Worn, attacking, all that reached (19) | median 2; 0 in 4 runs, all wipes inside 16 s | | |
| Fresh, idle (24) | 4 every time | median 22 s | median 3 rows above the floor |

- **Every winning fight lets at least one tip reach the bottom,** typically two. The first gets there about 21 s in, which is roughly how long an unhit Finger takes to come down. If each arrival took a body, the median winning Trine would lose two of its three and leave the Fingers with one.
- **Tips reaching the bottom and bodies being enveloped are different triggers.** The attacking bot fights from near the top of the screen, a median 27 rows up, while the tips that reach the floor are the ones it isn't hitting. A mist that takes only bodies it envelops would almost never reach the bot. One that rises with each arrival, or off the Trap Line, would have to climb most of the screen first. The idle Trine sits about 3 rows above the floor and would be enveloped early. So the mist's trigger and its height set who it punishes: the Trine that stands still, or the one that fights some Fingers and lets the others through. The bot standing near the top is its own pathing habit, and a player may stand elsewhere.
- **This links to answer 3:** a mist that takes a whole body skips the one-hit-a-second contact cap altogether, since it goes through `_goDormant` or `_fall`, not `hurt()`.

#### Questions the idea leaves open

1. **What sets it off:** a tip reaching the floor, a tip passing the Trap Line, time spent there, or several Fingers down at once?
2. **How high it rises:** does it rise only from the bottom row up, so only bodies that stand low are taken, or high enough to reach a Trine fighting near the top?
3. **What "takes" means:** Dormant for 15 s, gone for the rest of Act 1 like the depth-10 mist-out, or gone for Act 2 too?
4. **Which member:** the first body enveloped, the Primary, or a Flank? Taking a Flank would be the first Act 1 harm to one.
5. **How many:** one per arrival, or one per Fingers stage? Today's winning fights see a median of two arrivals.
6. **Telling the player:** what tells the player the mist is rising, under rules 2 and 4 (the warning is the hit, a beat before every window)?

#### Thomas's answers on the mist (2026-12-29)

1. **What sets it off:** a tip at the floor.
2. **How high:** up to halfway. It moves back down off the screen if the phase passes.
3. **What "takes" means:** gone gone.
4. **Which member:** whichever one is enveloped first, with 10 seconds of immunity afterward.
5. **How many:** it's a perpetual menace.
6. **Telling the player:** it moves in slow enough to anticipate and avoid.

#### The spec, measured with a shadow mist

*Since built for real (see "Built on this branch" below). The shadow mist was measured before the elemental-damage fix.*

The probe now runs a shadow mist through every Fingers stage. It exists only in the probe; the game has no such mist. It follows the answers above:
- It rises from the bottom edge while a tip is at the floor, up to half the screen (15 of 30 rows), and holds there for the rest of the stage.
- The first body whose top edge is inside it is taken, then 10 s of immunity follow. Dormant bodies count.

The shadow mist only marks takes. Taken bodies stay in the fight, and the bot neither sees the mist nor avoids it. So the numbers show how often today's play stands where the mist would reach, not how often a player who watches it would lose a body. The rise speed isn't set, so four were tried: 0.25, 0.5, 1 and 2 rows a second (half the screen in 60, 30, 15 and 7.5 s of a tip being down).

Counts are runs where the mist would take at least one body.

| Run | 0.25 rows/s | 0.5 | 1 | 2 | Bodies taken in the worst run |
|---|---|---|---|---|---|
| Worn (Hands start), attacking, 14 cleared runs | 2 | 3 | 5 | 5 | 3 |
| Fresh, attacking, 23 cleared runs | 5 | 6 | 6 | 6 | 3 |
| Fresh, idle, 24 runs | 24, all 3 bodies every time | 24, all 3 | 24, all 3 | 24, all 3 | 3 |

The first take lands a median 27–35 s into the stage for worn Trines, and 24–31 s for idle ones, depending on speed.

- **Fight or die holds against standing still.** An idle Trine loses all three bodies in every seed at every speed. Today it never wipes.
- **The bot's usual winning play is mostly out of reach.** It fights a median 27 rows above the floor, so a mist capped at half the screen never touches it in 9 to 12 of 14 worn wins. The takes it does see come from runs where the bot dropped low, with its Primary's median height at 1 to 17 rows. One worn win and one fresh win stood low enough to lose all three bodies, so with a real mist those would have been wipes.
- **Speed matters less than height.** Going from 1 to 2 rows a second changed nothing for the attacking bot, and 0.25 roughly halved its takes. The half-screen cap decides who is reachable.
- **For a player who watches the mist, these counts are upper bounds,** since it moves slowly enough to avoid (answer 6) and the bot never retreats upward. A player who chases the Fingers' tips down toward the floor would stand lower than the bot and could lose more.

#### What the answers leave for build time

These came up while modelling. None changes the answers above.

- **Rise rule:** does the mist rise only while a tip is at the floor and hold otherwise (as modelled), or keep rising once any tip has touched?
- **"Enveloped":** the body's top edge inside the mist (as modelled), its centre, or the whole cell?
- **Dormant bodies:** can the mist take a Dormant body lying low? It was counted in the model.
- **"Gone gone" past Act 1:** `startAct2()` rebuilds a body for every snapshot, so a taken body would need skipping there. That leaves Act 2 with two bodies, or one. One body would be crowned at once, since `_isOver()` ends the fight with a single living wearer.
- **All three taken:** the run ends, but through which path? `_extinguishOthers` and the existing wipe go through the Primary falling. The mist taking the last body would need its own route to the same end.
- **The Primary taken:** needs the hand-off `_catchPrimaryDeath()` does, so `game.player` never points at a removed body.
- **The 10 s immunity:** whether it covers the whole Trine or only the other bodies (modelled: the whole Trine, since it's one take, then 10 s).

#### For Thomas to play

Only a build can settle these. Watch, in today's GRASP: FINGERS, where you stand while a Finger you aren't hitting reaches the floor. Is the room's bottom a place you'd be at all, if a rising mist were there?

### Built on this branch (2026-12-30): the Rising Mist and an elemental-damage fix

Thomas said yes to building the mist with the modelled choices. Thomas also reported: "grasp phases are immune to most elemental damage, making the fight incredibly unfair for certain load outs." Both are on `balance-testing-beta` only, with no merge and no deploy.

#### The Rising Mist

"Rising Mist" is a working name, pending a glossary term.

- **Code:** `src/systems/grasp/risingMist.js`. Tuning lives in `src/data/grasp.js`:
  - `MIST_RISE_SPEED` 0.5 rows a second, a first guess for play.
  - `MIST_MAX_ROWS` 15, half the screen.
  - `MIST_TAKE_IMMUNITY` 10 s.
  - `MIST_SINK_SPEED` 4 rows a second.
- **How it behaves, per the answers above:**
  - It rises while any Finger's tip is at the floor, holds while none is, and sinks off the screen once the Fingers phase passes.
  - The first body whose top edge it envelops, awake or Dormant, is taken for good. `MistBattleSystem.takeByMist` bursts it and removes it from physics and every roster.
  - A Primary hands off first. With no awake Flank, it falls and the Trine ends the usual way; an equipped death save still gets its chance.
  - 10 s of immunity follow each take.
  - `startAct2()` rebuilds only the bodies the mist left.
- **Draw:** a dimmed band of `~` in the gray mist's colours over the Grasp's parts. Its top row is brighter, so the edge reads as it climbs.
- **Checked headless:**
  - Taking the Primary hands off to a Flank.
  - Three takes end the run (GAME_OVER).
  - One take leaves Act 2 with two bodies, and two takes leave it with one, with no errors.
  - The mist rises to about 9.6 rows over 40 s of Fingers at 0.5 and sinks to 0 after the phase.
  - `npm run build` and `node tools/check-reset-parity.mjs` pass.
- **Not checked:**
  - The draw hasn't been looked at in a browser.
  - A one-body Act 2 was only run without a crown wearer. In play, the single body left is the one wearing the crown, so `_isOver()` should end the fight at once.

#### Elemental hits on the Grasp (fixed)

`GraspUnit` listed every status under `elementalAffinity.immunity`. That list is the damage-immunity one: `getElementalModifierFor` returns 0 for it, and CombatSystem shows IMMUNE and deals nothing. So any weapon whose attack carries a status did no damage to any Grasp part, in every phase. That covered:
- 7 of 34 melee weapons: Flame Sword, Lava Sword, Thunder Axe, Flag, Hook Sword, Ice Axe, Stun Baton.
- 3 of 22 ranged: Plague Gun, Stun Gun, Chain Bow.
- 10 of 23 utility: Torch, Lantern, Maul, Ice Hammer, Cinder Hammer, and the Infused, Ruby, Sapphire and Topaz Whips.

That's 20 of the 79 weapons in the Mist Battle's loadout pools. The comment for #546 says the aim was only to refuse statuses. The codebase already has `statusImmunity` for that, used by the slimes' burn ("A Slime can't be set burning, but a fire sword still cuts it"). The fix moves the list there. Statuses are still refused, and the hit's damage now lands. A live check on a Finger: Ice Axe, Flame Sword and Stun Gun now have modifier 1, and none of their statuses apply.

**The earlier numbers in this doc were measured with this bug in.** That covers the warm-up sweeps (Grasp parts only), the Fingers lever table and the pool sweep. The pool sweep's long tail was mostly this bug. Its slowest seeds carried immune weapons: seed 20 had four (Ice Axe, Sapphire Whip, Infused Whip, Ice Hammer), and seeds 22, 4 and 21 carried Lava Sword, Chain Bow, Thunder Axe and Hook Sword.

Other bosses' single elemental immunities are a separate matter, for the zone-boss session: Ancient Shell's head to burn, Frosted Maw to freeze, Goo Dragon to poison. Those look authored, and a weapon of that element still deals 0 to them.

#### Measured after the fix

Hands start, today's pool 120, 24 seeds, the same seeds before and after. The mist rises at 0.5 unless noted.

| | Cleared from the Hands | Hands: damage taken / time | Arrive at the Fingers | Fingers: cleared / reached | Fingers clear time (median, range) |
|---|---|---|---|---|---|
| Before the fix, attacking | 13/24 | 17.5–25 / 65 s | 50% HP | 13 / 20 (7 wipes) | 40 s, 19–82 s |
| After the fix, attacking | 18/24 | 7.5–8 / 53–59 s | 63–65% HP | 18 / 19 (1 wipe) | 39 s, 19–55 s |
| After the fix, no mist (rise 0) | 18/24 | same | same | 18 / 19 | 39 s, 19–59 s |

Fresh Trine (GRASP: FINGERS), 24 seeds, after the fix:

| | Cleared | Mist takes |
|---|---|---|
| Idle | 0 (24 wipes) | 1–2 per run, then touch damage finishes the Trine |
| Attacking | 24 | none |
| Wary (attacks, keeps 4 rows above the mist) | 24 | none |

Worn wary bot after the fix, by rise speed: 0.25 → 1 take in 18 wins, 0.5 → 1, 1 → 2. The takes were a Flank and a Dormant body.

What this shows:
- **The fix is the bigger change.** It cut the Fingers' slowest clear from 82 s to 55 s and the Fingers wipes from 7 to 1. The Hands now cost about a third of the damage, so Trines arrive at the Fingers with more HP (65% against 50%).
- **Fight or die holds:** a Trine that stands still loses 1 or 2 bodies to the mist, then the touch drain ends it, in every seed. Before the mist it never wiped.
- **The mist rarely touches a Trine that fights.** With the fix, fights end a median 39 s in, about 18 s after the first tip reaches the floor. At 0.5 rows a second the mist reaches about 8 rows by then. The attacking bot stands near the top, so the mist took one body in 18 wins, and the wary bot did no better.
- **Before the fix, the mist's takes were mostly Dormant bodies.** Slow loadouts made long fights, bodies fell low, and the mist took them while they lay there. Five of the fresh attacking runs wiped that way. Bodies that fall low and can't move are the mist's main prey once a fight runs long.
- **Every bot can be read wrong here.** None of them fights low or chases a Finger's tip downward, so the mist's real bite depends on where players stand.

#### For Thomas to play

- GRASP: FINGERS, standing still and then fighting. Does the mist read as rising, and does it feel like a menace or a formality?
- A TRINE with an Ice Axe, a Flame Sword and a Topaz Whip, to confirm they now hurt the Hands, the Clutch and the Fingers. Their status shouldn't show on the parts.
- The rise speed. `MIST_RISE_SPEED` in `src/data/grasp.js` (0.5) is a first guess. The bot can't tell whether it is "slow enough to anticipate and avoid".
- A long fight where a body falls low. Does losing that Dormant body to the mist feel fair?

### For Thomas to play (pool length)

- The full MIST BATTLE with a slow Trine and a fast one (TRINE picks), to feel whether a 20 s and a 110 s Fingers stage at today's pool are both acceptable. The bot's spread at 120 is that wide.
- Watch how often a Finger touches the floor while you fight the others. Should that already count as reaching the bottom?

## Rules 2, 4, 5 and 6, read against the code

| Rule | Warm-up | Great Hands | Clutch | Fingers | Gray King |
|---|---|---|---|---|---|
| 2. The warning is the hit | No `telegraph` data on any of the five: legacy windup visuals | Flex shows the hand is coming, not where. The punch lunges at where the tell ended, with no line drawn | Glyph shows the swing side, not the target | No tell; the threat is in plain sight | No `telegraph` data: the legacy single-rect windup |
| 4. A beat before every window | Windups: Tyrant 1.02 beats, Mourner 0.94, Necromancer, Gravejumper and Skeleton 0.78 | Flex 1.1 beats before the reach window. The punch tell is 0.63 | Tell 0.47 | Touch damage starts on contact | Windup 0.78 |
| 5. Each phase changes the contract | Waves, then the Grasp | Grip → Clutch → Fingers → Summit → King: each one changes what to answer | | Speeds up as the pool drains (speed, not contract) | One phase |
| 6. Readable over random | Wave makeup drawn from the depth-9 band | Target = nearest free body (state). Grip gaps random | Diver and target random | Pace random per Finger | Stock chase |

Mechanics Thomas named that the code already rewards:

- **Dodge roll:** a rolling body slips the Hands' catch.
- **Aggression to cancel attacks:** it stops the King's windup, and decides that fight completely (above).
- **Punishing gaps:** the Hands can be hit only while reaching, gripping a body or pulling back.
- **Hazard avoidance:** the Clutch dives and the Fingers' lanes.
- **Distance strikes:** a Flank holding a bow or gun fires at its own nearest enemy.

Big hits: a Barrow Tyrant shot is 8 against 10 to 12 HP, close to a whole body, and can't be interrupted. The King's 6 is 50–60% of a body a swing. The Hands' squeeze is 2 every 2 s through armor, unavoidable once held. Every other Grasp source is 1 or 2 a touch.

## Trick or discovery

These are candidates seen in the code and the bot runs. Which ones count as the intended discovery is Thomas's call.

- **King:** constant pressure stunlocks it. A Trine that keeps swinging is never hit.
- **Hands:** a roll at the reach slips the catch. Three blows free a held body. Hits land only while a hand is out.
- **Clutch:** it ends on time, so staying back and dodging is safe, and killing only shortens it.
- **Warm-up:** the Necromancer's own description says "Kill it before its army grows". Killing Necromancers first stops the Skeletons that hold back the next wave. The bot doesn't prioritise, so this is untested.
- **Fingers:** nothing to discover. Standing still is never fatal, and hitting any Finger anywhere along its length works.

## Depends on the beta bug fixes

The bug-fix branch wasn't on the remote when this was written, so dependencies are named by bug number (open-beta-scope.md, section 4):

- **#321** frozen, stunned and asleep interrupts never fire. Any freeze or stun weapon against the King or the Grasp is untested until it lands. The King's "cut short" count above comes from hit interrupts, not from status effects.
- **#559** knockback speeds up an attack. The King's swing timing may change.
- **#166 / #597** burn, poison and slow do nothing to the player by some routes. This touches warm-up waves that carry statuses.
- **#102** Gray roster tuning (Risen, Mourner, Gravejumper, Barrow Tyrant) decides the warm-up's pressure. Rerun `--fight warmup` after it.

## For Thomas to play

1. Pick one Trine with TRINE, then play MIST: KING twice: once pressing, once rolling on every windup. Does pressing the King to death feel like the intended answer, or like a missing fight?
2. GRASP: FINGERS: once standing still and once fighting. Code and bot agree they can't wipe a Trine and are beaten in about 40 s for about two bodies' worth of damage. Does that feel too easy in play, and does passing the Trap Line feel like it should cost something?
3. GRASP: CLUTCH: stand back and only dodge, then play it again killing hands. Does the timed end read, and does killing feel rewarded?
4. GRASP: HANDS: does the flex read as "it's coming for the nearest body", and is the punch's 0.63-beat shiver readable?
5. The full MIST BATTLE with TRINE > SET > LAST LOST after a real three-character mist-out: do the death loadouts change the fight enough to matter?
6. The warm-up waves (MIST BATTLE, the first stage): the bot wipes in more than half its runs. Where do the deaths come from in play: Tyrant shots out of the mist, the opening spawn landing in range, or the Necromancers' Skeletons stretching the stage? Does killing Necromancers first read as the answer?
7. The same warm-up with a pinned ranged-heavy Trine and a pinned melee-heavy one (TRINE), to see whether the waves favour distance strikes.
8. The warm-up at a shorter and a longer Dormant time, if a test build is wanted: the bot shows the clear rate, but only play shows whether a fast revive makes the waves feel like a fight or a grind.

## Open questions for Thomas

Warm-up and Fingers first, per Thomas's focus.

1. **Warm-up, revive cooldown:** the sweep above gives the press bot's clear rate at each Dormant time (5 s 22/24, 10 s 14/24, 15 s 9/24, 20 s 9/20, 30 s 5/24). Which clear rate is the target? The Fingers become able to wipe an idle Trine from 20 s up, so a shorter value for the waves and a longer one for the Fingers can't both come from one shared constant. Should the Dormant time be the same for every Act 1 stage, or set per stage?
2. **Warm-up, ranged pressure:** Tyrant, Necromancer and Mourner shots are 85% of the damage the press bot takes, and a Tyrant shot (8, uninterruptible) is nearly a body. Is the warm-up meant to be a ranged-pressure fight?
3. **Warm-up, length:** Skeletons raised by Necromancers count toward the 3-enemy floor and must all die before the Grasp rises, so a living Necromancer stretches the stage (median clear 112 s for the press bot). Intended?
4. **Warm-up, opening spawn:** opening enemies can stand 3 cells from the Primary, inside a Tyrant's 7-cell range on the first frame, and 4 of 24 press runs wiped inside 30 s. Should the arena keep a spawn distance, as other rooms may?
5. **Fingers, too easy** (see also "Fingers as the last leg of a marathon" above for five more): their most a Trine can lose is 1 HP a second, which the 15 s Dormant wake always outpaces, and passing the Trap Line only narrows the gaps. Which of these is the lever you'd want looked at: touch damage, the wake, the Trap Line's consequence, or a tell to answer?
6. **Fingers:** they speed up as the pool drains (×2 at empty). Rule 5 calls a speed-only change weak. Is this an exception?
7. **Clutch:** the phase ends on a timer, and doing nothing is the safest way through. Is that intended?
8. **Rule 4 threshold:** the Clutch tell (0.47 beat), the punch tell (0.63) and the King windup (0.78) are each under one beat. How many beats should the fastest tell get (rule 3)?
9. **Rule 6:** the Clutch picks divers and target bodies at random, and grip gaps are random. Do these count as reading moments that rule 6 covers?
10. **Rule 2:** `src/game/Telegraph.js` says "The warning may be wider than the damage shape on purpose". Accepted rule 2 says the warning is drawn in the exact shape. Which one stands for future bosses?

Lower priority, since the Gray King is a scenario rather than a battle:

11. **King:** three mirrored swings interrupt nearly every windup (113 of 115 against the press bot). Is the King meant to be stunlockable by the Trine, or should its windup resist interruption the way `windupImmune` lets other enemies?
12. **King:** it has one phase and the legacy single-rect windup, no Telegraph Area. Does rule 2 or rule 5 apply to it?
13. **King:** a hit is 6 against 10 to 12 HP per body. Is that the big-hit balance you'd rather avoid?
14. **Mist Battle `GRAY_KING` comment:** it says 45 HP and 5 damage in the arena, and about 8 s to bring down. At depth 9 it measures 18 HP and 6 damage. Is the comment stale, or is the arena meant to scale it differently?
