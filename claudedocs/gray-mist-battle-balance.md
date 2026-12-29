# Gray: Mist Battle balance tests (beta, 2026-12-29)

Branch `balance-testing-beta`, cut from main at `5049310`. Scope: the Mist Battle's Act 1 (warm-up waves, the Grasp's phases, the Gray King) against accepted boss rules 2, 4, 5 and 6 (Pure Rogue boss comparison doc), with timing counted on the 94 bpm heartbeat (one beat = 0.638 s). The zone bosses, the Hoardmaw and the five minibosses outside Gray are covered on the `balance-rules` branch.

Nothing in this file decides anything. Where a measurement raises a tuning or design question, it is listed under Open questions for Thomas.

## Tools

- **CheatMenu > TRINE** picks each body's character, three weapons, armor and consumable for the BOSSES Mist Battle and Grasp entries; anything not picked stays random. **TRINE > SET > LAST LOST** pins the run's last three mist-out snapshots (the death loadouts). **LAST BATTLE** pins the Trine of the last battle started, so a random roll can be fought again. The console line `[CHEAT] ✓ Mist Battle:` prints each body's character, slots, armor and consumable.
- **`node tools/mist-battle-probe.mjs timings`** prints every tell, window and pressure timer from live data, in seconds and beats.
- **`node tools/mist-battle-probe.mjs fight --fight king|grip|clutch|fingers|warmup`** runs a scripted Primary through the real Game over N seeds. Input goes through the real keydown path, and the Flanks mirror the Primary as in play. Policies: `idle` (no input), `press` (walk at the nearest open target and attack), `roll` (press, plus a roll away from every visible tell). `--trine` pins a loadout, `--verbose` prints one line per run and `--trace` prints the run's state every 5 s.

The bot uses no pathfinding, never Rotates and never swaps weapons. Read its numbers as one policy against another, not as what a player will see.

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

Median over 10 to 40 seeds, each seed rolling its own Trine. "Hand-offs" counts times the Primary changed: a body going Dormant, or a hold that forced a rotate.

| Stage | idle | press | roll |
|---|---|---|---|
| **Gray King** (20 seeds) | 0/20 cleared, 18 wipes, 40 damage | 20/20 in 5.0 s (7.9 beats), 0 damage | 20/20 in 11.1 s, 2 damage |
| King windups | 399 started, 398 swung | 170 started, **164 cut short**, 5 swung | 109 started, 58 cut short, 51 swung |
| **Great Hands** (10) | 0/10, 16 damage, 3 hand-offs | 6/10 in 44 s, 1 wipe, 9.5 damage | 10/10 in 55 s, 14.5 damage, 13 hand-offs |
| Great Hands, press (40) | | 24/40 cleared (33–85 s, median 51 s), 10 wipes, 6 timeouts | |
| **Clutch** (10) | 10/10 in 29 s, 4 damage | 10/10 in 20 s, 8 damage | 10/10 in 25 s, 11 damage |
| **Fingers** (10) | 0/10, 139 damage, 13 hand-offs, no wipe | 0/10, 77 damage | 0/10, 77 damage |
| **Warm-up** (10) | 0/10, 6 wipes | 0/10, 5 wipes | 0/10, 4 wipes |

The King has 18 HP and hits for 6 at the arena's depth, after Gray's hardMode. Each body has 10 to 12 HP.

What the bot can and can't show:

- **King:** the result is clear. Pressing interrupts its windup almost every time (three mirrored swings land on one press), so aggression alone wins with no damage taken. Rolling away gives the windup time to finish. 2 of 40 press seeds stalled for 150 s: the King and the Trine stood still about 3 cells apart and nothing landed. The cause isn't isolated; leftover climb rock blocking both is likely but unconfirmed.
- **Clutch:** the phase ends on a timer (three waves, then a 10 s linger and a retreat), not on kills. A Trine that does nothing gets through with the least damage. Pressing ends it sooner but costs more.
- **Fingers:** inconclusive. In every run the pool stopped dropping once the tips pressed to the floor, and the idle Trine never wiped: 1 damage a second against bodies that wake every 15 s. Whether a player can beat swollen Fingers back is a play check below.
- **Warm-up:** inconclusive. The traces show the bot stuck against rocks while four enemies sit out of its reach for 30 s or more, so no stage reached the tremble. The idle wipes (6/10) show the waves can end a Trine that doesn't fight.

## Rules 2, 4, 5 and 6, read against the code

| Rule | Warm-up | Great Hands | Clutch | Fingers | Gray King |
|---|---|---|---|---|---|
| 2. The warning is the hit | stock enemies | Flex shows the hand is coming, not where. The punch lunges at where the tell ended, with no line drawn | Glyph shows the swing side, not the target | No tell; the threat is in plain sight | No `telegraph` data: the legacy single-rect windup |
| 4. A beat before every window | n/a | Flex 1.1 beats before the reach window. The punch tell is 0.63 | Tell 0.47 | Touch damage starts on contact | Windup 0.78 |
| 5. Each phase changes the contract | Waves, then the Grasp | Grip → Clutch → Fingers → Summit → King: each one changes what to answer | | Speeds up as the pool drains (speed, not contract) | One phase |
| 6. Readable over random | | Target = nearest free body (state). Grip gaps random | Diver and target random | Pace random per Finger | Stock chase |

Mechanics Thomas named that the code already rewards:

- **Dodge roll:** a rolling body slips the Hands' catch.
- **Aggression to cancel attacks:** it stops the King's windup, and decides that fight completely (above).
- **Punishing gaps:** the Hands can be hit only while reaching, gripping a body or pulling back.
- **Hazard avoidance:** the Clutch dives and the Fingers' lanes.
- **Distance strikes:** a Flank holding a bow or gun fires at its own nearest enemy.

Big hits: the King's 6 against 10 to 12 HP is 50–60% of a body a swing. The Hands' squeeze is 2 every 2 s through armor, unavoidable once held. Every other Grasp source is 1 or 2 a touch.

## Trick or discovery

These are candidates seen in the code and the bot runs. Which ones count as the intended discovery is Thomas's call.

- **King:** constant pressure stunlocks it. A Trine that keeps swinging is never hit.
- **Hands:** a roll at the reach slips the catch. Three blows free a held body. Hits land only while a hand is out.
- **Clutch:** it ends on time, so staying back and dodging is safe, and killing only shortens it.

## Depends on the beta bug fixes

The bug-fix branch wasn't on the remote when this was written, so dependencies are named by bug number (open-beta-scope.md, section 4):

- **#321** frozen, stunned and asleep interrupts never fire. Any freeze or stun weapon against the King or the Grasp is untested until it lands. The King's "cut short" count above comes from hit interrupts, not from status effects.
- **#559** knockback speeds up an attack. The King's swing timing may change.
- **#166 / #597** burn, poison and slow do nothing to the player by some routes. This touches warm-up waves that carry statuses.
- **#102** Gray roster tuning (Risen, Mourner, Gravejumper, Barrow Tyrant) decides the warm-up's pressure. Rerun `--fight warmup` after it.

## For Thomas to play

1. Pick one Trine with TRINE, then play MIST: KING twice: once pressing, once rolling on every windup. Does pressing the King to death feel like the intended answer, or like a missing fight?
2. GRASP: FINGERS: let the Fingers pass the Trap Line, then try to beat them back. Can a Trine recover once they swell, and does the squeeze read?
3. GRASP: CLUTCH: stand back and only dodge, then play it again killing hands. Does the timed end read, and does killing feel rewarded?
4. GRASP: HANDS: does the flex read as "it's coming for the nearest body", and is the punch's 0.63-beat shiver readable?
5. The full MIST BATTLE with TRINE > SET > LAST LOST after a real three-character mist-out: do the death loadouts change the fight enough to matter?
6. The warm-up waves: is it a fight or a wait? The bot couldn't tell.

## Open questions for Thomas

1. **King:** three mirrored swings interrupt nearly every windup (164 of 170 against the press bot). Is the King meant to be stunlockable by the Trine, or should its windup resist interruption the way `windupImmune` lets other enemies?
2. **King:** it has one phase and the legacy single-rect windup, no Telegraph Area. Does rule 2 or rule 5 apply to it?
3. **King:** a hit is 6 against 10 to 12 HP per body. Is that the big-hit balance you'd rather avoid?
4. **Rule 4 threshold:** the Clutch tell (0.47 beat), the punch tell (0.63) and the King windup (0.78) are each under one beat. How many beats should the fastest tell get (rule 3)?
5. **Rule 6:** the Clutch picks divers and target bodies at random, and grip gaps are random. Do these count as reading moments that rule 6 covers?
6. **Rule 2:** `src/game/Telegraph.js` says "The warning may be wider than the damage shape on purpose". Accepted rule 2 says the warning is drawn in the exact shape. Which one stands for future bosses?
7. **Clutch:** the phase ends on a timer, and doing nothing is the safest way through. Is that intended?
8. **Fingers:** they speed up as the pool drains (×2 at empty). Rule 5 calls a speed-only change weak. Is this an exception?
9. **Mist Battle `GRAY_KING` comment:** it says 45 HP and 5 damage in the arena, and about 8 s to bring down. At depth 9 it measures 18 HP and 6 damage. Is the comment stale, or is the arena meant to scale it differently?
