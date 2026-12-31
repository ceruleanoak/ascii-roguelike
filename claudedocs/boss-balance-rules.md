# Boss balance rules: checks and first results

Measured 2026-12-29 on `main` at 50493106, in the real game running headless. Nobody played these fights. No game code was changed. Gray and the Mist Battle are on `balance-testing-beta` (`gray-mist-battle-balance.md`).

A beat is 60/94 s = 0.64 s.

## Holding a boss to the rules

| Command | Does |
|---|---|
| `npm run check:boss-rules` | Every boss against rules 2, 4, 5, 6 (about 30 s). Add a boss id for one boss, `--maps` for hit maps, `--seed 7` for another run |
| `npm run check:miniboss-gear` | Fights each miniboss with each weapon in its zone's `l1WeaponPool` (about 40 s) |
| `node tools/measure-boss-tricks.mjs` | What each boss's trick is worth in opening time |

None is part of `npm run build`.

**What is checked**

- **Rule 2, the warning is the hit.** Records what the renderer draws, then replays the strike with the player on each cell around it. Fails if there is no warning, if a cell outside is struck, or if a cell inside is safe. Edges within 3/4 of a cell are not judged.
- **Rule 4, a beat before every window.** Times the visible slowdown before the boss can be hurt. Fails only when a boss-caused window opens in the same frame. Under one beat is reported as a question.
- **Rule 5, each phase changes the contract.** Compares the attacks and openings seen in each phase. Fails if they are the same, so only speed changed.
- **Rule 6, readable over random.** Replays with other dice, then with the player elsewhere. Fails when a reading boss's choice follows only the dice. Reading bosses are the two the comparison names, the Maw and the Storm Eye.
- **Hits as written.** Not one of the rules. An attack must be able to land on a player standing in its way, and a 0-damage effect must cost nothing.

The 3/4-cell edge, the same-frame limit and the one-beat line for a question are my working values, not decisions.

**Adding a boss.** Add one entry to `tools/lib/boss-probes.mjs`; the header lists the fields. The rules never name a boss. An attack the entry doesn't list, or one that never happens, fails the run.

**The Maw's phase 2.5** is on branch `maw-phase-2-5`. Its probe entries switch on only when the game code has that phase, so the same checker runs on both. That branch also fixes the Breach and the jaw clamp; when it merges, delete `frosted-maw | 0 | breach can land`, `frosted-maw | 0 | jaw clamp can land` and `frosted-maw | 2 | breach` from the baseline.

**The baseline.** `tools/boss-rules-baseline.json` lists what is broken today. The check fails on anything new, and on a listed line that now holds, so fixing a boss means deleting its line.

## Zone bosses and the Hoardmaw

| Boss | Rule 2 | Rule 4 | Rule 5 | Rule 6 |
|---|---|---|---|---|
| Goo Dragon | Fail: cone (3 dmg) and head spit (2) have no warning | Reflect stun starts in the frame of the hit (player-caused) | Pass | Question: which shots reflect is random |
| Ancient Shell | Fail: flame drawn about ±36°, much of it safe; head burst and ricochet rocks have no warning | Fail: head is out in the frame it stops | Pass | Question: roll direction is random |
| Frosted Maw | Fail: breach (below); ice shots (3) have no warning | Phase 1 surfacing fails; phase 2 passes at 1.9 beats | Pass | Phase 2 breach passes; phase 1 surfacing is random but shifts with the player |
| Storm Eye | Lightning passes at 0.9 beats; other storms have a 3.8-beat mood but no drawn danger shape | Fail: calm opens in the frame the storm ends | Fail twice: same four storms, faster | Fail: next storm is random |
| Hoardmaw | Slam passes at 1.7 beats; tongue fails, reaching up to 1.4 cells past its lane | Both windows open in the frame of the player's act | Pass | Pass: fixed order |

### Frosted Maw: its two biggest hits almost never land

- **Breach (7 dmg): 0 of 36** on a player standing still at the lake's centre, on each of two sets of runs. In separate traces with the player also at other spots or moving, it landed 3 times in 269.
  - The hit box counts as a bullet, so any Hummock, Tree or Boulder it touches destroys it, and phase 2 rings the lake with Hummocks.
  - With the scenery removed, the hit square sits about 3 cells up and left of the cracks. `checkProjectileCollisionWithPlayer` centers wide boxes a second time.
  - Its debris is written as 0 damage but costs 1 HP (the damage floor), and the i-frames then block the 7.
- **Jaw clamp (5 dmg): 0 of 26 and 0 of 28.** The slam's ice ring deletes every shot the Maw owns in the frame the clamp appears (`BossSystem`, "Destroy boss ice projectiles").
- The breach warning is 1.2 s (1.9 beats). The comparison's 2.4 s is the enemy clock, which runs double.

Both are fixed on `maw-phase-2-5`, where each does 5: two hits kill an armorless player at 10 HP, three in Leather (defense 1), four in Chain (2). The clamp draws its box for the whole 0.6 s jump (0.9 beats). Standing still, it hit 27 of 27; walking out, 1 of 27. Thomas, 2026-12-29: armor upgrades are expected by a zone boss, and an armorless player should be heavily punished. So a zone boss's hit is judged against an armored player.

## Tricks

Perfect play, so each gain is a ceiling. "Open" means it can be hurt; for the Dragon, stunned.

| Boss | Trick | Left alone | With it |
|---|---|---|---|
| Goo Dragon | Hit the yellow shots back | never stunned | stunned 49% of the time; dies to its own shots alone in 68 to 78 s |
| Ancient Shell | None found that opens the head sooner | open 46% | |
| Frosted Maw | Burn weapons double: a Lantern (tier 1) does 2 a hit, same as a Sword | | |
| Frosted Maw | Hitting it as it surfaces **shortens** the phase 1 opening | open 77% | open 32% |
| Storm Eye | Step into the black hole (4 HP) for an early calm | open 28% | open 31% |
| Hoardmaw | Send the first coin back at once (phase 2) | open 5% | open 94% |

The Shell's head is written to take double from water, but a source search found nothing that deals water damage. Burn weapons do nothing to it.

## Minibosses on basic gear

A scripted fighter: 10 HP, no armor, no consumables, three styles on three seeds. A win proves it can be done. A loss proves nothing, since a person plays better.

| Miniboss | Result | Wins of 9, by weapon | Biggest hit |
|---|---|---|---|
| Giant Slime | Beatable | Staff 7, Hammer 6, Sling 6, Sword 5, Dagger 4, Bow 4 | 3 |
| Sniper | Beatable | Sling 6, Spear 5, Fishing Pole 4, Dagger 3, Bow 0 | 4 |
| Purple Giant Slime | Beatable | Gun 9, Spear 9, Thick Staff 8, Staff 7, Whip 7 | 4 |
| Goblin Army | **Not proven** | none; closest cost 18 HP (Hammer, Staff) | 6 |
| Centipede | **Not proven** | none; one clear, costing 27 HP (Pickaxe) | 3 |

This covers zone-pool weapons only, not shop stock.

## What depends on the beta bug fixes

The same checks on a copy of `beta-bug-fixes` at 960da333:

- **#213/#214:** the Shell's head gets 1.6 beats of lead-in and passes rule 4. Delete `ancient-shell | 4 | head out` from the baseline when it merges.
- No other boss verdict changed, and no miniboss changed between beatable and not proven. Some win counts moved; the Sniper's Bow went from 0 to 3.
- None of the Maw problems is fixed there.

## Questions for Thomas

1. ~~**Maw clamp:** should its damage land?~~ Yes, with a play test (2026-12-29). Built on `maw-phase-2-5`.
2. **Maw phase 1:** should hitting it early cut its opening short?
3. **Rule 2, wider warnings:** `src/game/Telegraph.js` says a warning may be wider than the damage on purpose. Does rule 2 replace that? It decides whether the safe cells in the Shell's cone count.
4. **Rule 2, plain shots:** does every shot need a drawn warning, or is a pose enough (Dragon cone, Maw ice, Shell burst and rocks, scale fan)?
5. **Rule 2, storms:** is the Storm Eye's mood enough, or should the cyclone and black hole cores be drawn?
6. **Rule 4, player-caused windows:** do they need the beat too (Dragon stun, last scale, coin, black hole at 0.6)?
7. **Rule 4, length:** is a beat the minimum, or just "not the same frame"?
8. **Rule 5:** what should change for the Storm Eye at 66% and 33%?
9. **Rule 6:** what should pick the next storm, and is the Maw's half-random surfacing acceptable?
10. **Shell water weakness:** what should deliver water?
11. **Storm Eye trick:** is 28% to 31% worth 4 HP?
12. **Basic gear:** does it include tier 2 and 3 shop stock?

## For Thomas to play

- Goblin Army and Centipede on one basic weapon.
- Maw phase 2, standing still on the cracks: does it feel broken or merciful?
- **Maw jaw clamp, on `maw-phase-2-5`.** Cheat menu, BOSSES, FROSTED MAW. In phase 1, stand right against the Maw when it surfaces; it jumps within about 1.5 s, and a blinking box marks where the jaws land.
  1. Stay in the box. Expect to lose 5 HP bare, 4 in Leather, 3 in Chain.
  2. Next jump, walk out as soon as the box shows. Expect no clamp damage; the ice rings can still cost 1 HP.
  3. Next jump, dodge roll late instead. In the simulation a roll 0.4 s in was still hit 8 times in 25.
  4. Judge: did you see the box under the Maw's body, was 0.6 s enough, and did the hit look like the jaws?
- Whether the Dragon's yellow shots read as "hit me back".
- Whether the Hoardmaw coin is as easy to return as the numbers assume.
- The Shell's slowdown on the bug-fix branch.
- Whether each phase change feels like a new question.
