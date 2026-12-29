# Gray: Mist Battle balance tests (beta, 2026-12-29)

Branch `balance-testing-beta`, cut from main at `5049310`. Scope: the Mist Battle's Act 1 (warm-up waves, the Grasp's phases, the Gray King) against accepted boss rules 2, 4, 5 and 6 (Pure Rogue boss comparison doc), with timing counted on the 94 bpm heartbeat (one beat = 0.638 s). The zone bosses, the Hoardmaw and the five minibosses outside Gray are covered on the `balance-rules` branch.

Nothing in this file decides anything. Where a measurement raises a tuning or design question, it is listed under Open questions for Thomas.

**Focus (Thomas, after the first pass):** the warm-up waves are the biggest concern. The Gray King is a scenario more than a battle, and no loss is expected there. Of the Grasp, the Fingers being too easy is the concern. The second pass below fixed the bot's pathing so both could be measured.

## Tools

- **CheatMenu > TRINE** picks each body's character, three weapons, armor and consumable for the BOSSES Mist Battle and Grasp entries; anything not picked stays random. **TRINE > SET > LAST LOST** pins the run's last three mist-out snapshots (the death loadouts). **LAST BATTLE** pins the Trine of the last battle started, so a random roll can be fought again. The console line `[CHEAT] ✓ Mist Battle:` prints each body's character, slots, armor and consumable.
- **`node tools/mist-battle-probe.mjs timings`** prints every tell, window and pressure timer from live data, in seconds and beats.
- **`node tools/mist-battle-probe.mjs fight --fight king|grip|clutch|fingers|warmup`** runs a scripted Primary through the real Game over N seeds. Input goes through the real keydown path, and the Flanks mirror the Primary as in play. Policies: `idle` (no input), `press` (walk at the nearest open target and attack), `roll` (press, plus a roll away from every visible tell). `--trine` pins a loadout, `--verbose` prints one line per run and `--trace` prints the run's state every 5 s. Each fight also reports damage taken by source (attacker glyph, and melee, shot or other) and the enemies met.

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
5. **Fingers, too easy:** their most a Trine can lose is 1 HP a second, which the 15 s Dormant wake always outpaces, and passing the Trap Line only narrows the gaps. Which of these is the lever you'd want looked at: touch damage, the wake, the Trap Line's consequence, or a tell to answer?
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
