# Dungeon Recipes — draft per zone

Status: **Yellow, Red, Cyan and Gray are drafts for you to revise** (dungeon rework plan, Phase 6). Green is the shipped design. The data lives in `src/data/dungeon/recipes/<zone>.json`, and `npm run check:graphs` checks 500 seeded graphs per recipe (all five pass today).

Each zone's recipe is built from the same vocabulary (GLOSSARY: Dungeon Recipe, Floor Kind, Reveal, Hidden Descent), so a recipe can only vary:

- the corridor count,
- the chain/triangle weight (a triangle's loop is the bypass around the Skull Key),
- which kind of floor the Trap Room hangs off,
- the chance of a Hidden Descent and which Reveals may open it,
- the chance the Skull Key's door gets a gate-rock alternative (`keyGate.pushChance`).

## Zone Branch puzzles, pressure and Trap Room rewards (2026-12-11)

- **`branchPuzzle`**: what opens the Branch's door to the Pyramid. `panels` (Green) is the floor-panel companion puzzle. `triggers` (Yellow: the `circuit` timed switches; Cyan: the `still_pond` Push Rocks) opens it once every trigger on the floor is active. `clear` (Gray: `ossuary`) opens it once the floor holds no enemies and no standing Spawn Vent. `attuned` (Red, on `forge_vents`) opens it only while the Attuned is with the player. A templated Branch draws from the templates tagged `kinds: ["branch"]` and its zone.
- **Floor templates** may name `zones` and `kinds`. Untagged templates fit every zone and the entrance, corridor and Trap Room. Zone templates: Red `lava_rivers`, Yellow `storm_drain`, Cyan `frozen_lanes`, Gray `chasm_walk`, Green `key_cache`.
- **`pressure`**: per Basement below B-1, `enemiesPerBasement` extra enemies (floored). Green/Yellow 0.5, Red 1, Cyan 0, Gray 1. Values are first guesses, to playtest. Enemy depth is not the recipe's: every floor takes its Delve Depth, 3 per Basement, whatever the zone depth outside (user, 2026-12-20).
- **`spurs`** (Spur, GLOSSARY): dead-end wings off the Entrance or a corridor. Green 0-1 × 1 floor, key bias 0.5; Yellow 1 × 1, 0.5; Red 0-1 × 1, 0.3 (stays linear); Cyan 1-2 × 1-2, 0.7 (the Scholar's dungeon rewards looking everywhere); Gray 1 × 2, 1 (the key always waits at the end of a long dead end). A Spur end without the Skull Key holds a Simple Key.
- **`hidingPlace`** (Hiding Place, GLOSSARY): each zone hides its keys one way, every visit; the solve is knowing what to look for. Green `bones` (the tutorial: a key-carrying bone pile among the Bones decor). Yellow `crystal` (one Crystal among the crystals — the conductive object). Red `pushRock` (a rock that gives to a lean among the stubborn Cavern Rocks; the key lies on the cell it left, the Ocean room's Flippers precedent; half of Red's floors also hide an ordinary drop this way, so items are often under movable rocks). Cyan `stillness` (nothing shows until the player stands still ~1.5s within 6 cells; half the floors also hide a drop — what the hurried miss). Gray `tomb` (three Tombs a floor, one holds the key; each opening still risks a ghost). A Spur end's Simple Key uses the same rule, so the secret is taught before the key needs it.
- **`heroCache`** (Hero Cache, GLOSSARY): a pocket whose prize the zone's own hero takes easily. Green `timed` (a Race Button 10-12 path cells from a Cache Door; the clock fits one held slide, which only the Ranger has), Yellow `sealed` (a wall ring with one Bombable Wall or a Chasm ring: the Mage blinks in), Cyan `watched` (two Sentry Eyes either side of an open prize: only the Rogue's hide gets by), each at chance 0.4 per Entrance/corridor floor. Gray `sealed`/`timed` with Sentry Eyes inside, chance 0.5, prize a Cache Blessing (+1 max HP and +1 armor or damage, for the run). Red has none. Measured (hero-cache check, 2026-12-12): the Ranger made the race in 1.17s armed and 0.77s empty against 1.43-1.64s clocks, no other hero did better than 1.82s; the Mage blinked into 10/10 sealed pockets and 0/10 timed ones; only the Rogue's hide took the watched prize (6/6, every other approach seen); a Mage took the Gray Blessing 10/10.
- **`crusherLane`** (Crusher Lane, GLOSSARY): `{ chance, crushers: [min, max] }`, Green and Gray (both chance 1, crushers [3, 6]). On an Entrance or corridor floor, a straight wall run between two reachable cells, walled on both sides, kept 3 cells from the stairs and the exit, and saving at least 8 cells of walking, becomes a tunnel of Crushers that close in a ripple, near mouth to far, each 2 frames (0.2s) after the one before. The beat is open frames sized for a walk against the ripple, (crushers + 1) cells at 80 px/s + (crushers − 1) × 0.2s + 0.4s, then ready ×2 and crush ×2 at 0.1s a frame (22+2+2 for a 5-cell lane). Simulated walking at 80 px/s: with the ripple about 4 in 5 start times cross unhurt; against it, a ~0.45s window to step in. Until 2026-12-13 the Crushers closed together on a beat sized to one Ranger slide; the crossing measurements below are from that version. Green's open templates rarely have walls that thick, so `crusher_hall` (a 5-thick wall with one gap at the east end; Green and Gray, weight 5) is the room made for it. Measured (lane count, 2026-12-12, 30 visits a zone, weight 5): a lane on 20/30 Green visits (24 lanes over 107 Entrance/corridor floors) and 25/30 Gray visits (46 over 180); at weight 2, Green had lanes on 9/70 floors. Crossing (crusher check, Green): the Ranger's slide crossed 5-cell lanes unhurt armed (0.55s) and empty (0.37s); every hero walking, and Red, Cyan and the default hero rolling armed, were hit and dizzied; the default, Red and Cyan heroes rolling empty-handed crossed (0.62-0.72s); Yellow's blink was not tested (the bot can't trigger it); a Goblin held in the jaws took 2 and was dizzied.
- **`crusherDoorway`** (a lone Crusher in a doorway, GLOSSARY Crusher): `{ chance, count: [min, max], minBasement }`, Green and Gray (both chance 1, count [1, 2], minBasement 2). A lone Crusher in a one-cell gap that has two cells of wall either side and reachable floor ahead and behind, kept off the descents and their landings, 3 cells from the stairs and the exit, and at least 3 cells from another doorway. No doorway above `minBasement` (B-1, the Entrance, never has one). Its own beat: open ×10, ready ×2, crush ×2 (1.4s). Measured (doorway check, 2026-12-12, 20 visits a zone): Green 13 doorways over 50 B-2..B-4 floors; Gray 51 over 100 B-2..B-6 floors, rising with depth; none on B-1. An armed walker who waited for a close to end got through 8/8 for the default, Red and Cyan heroes (Green), and one walking in at a random moment was hit 3 times in 8.
- **`spikedWall`** (Spiked Wall, GLOSSARY): `{ chance, runs: [min, max], length: [min, max] }`, all five zones (chance 1, runs [5, 7], length [2, 4]). Runs of existing wall on Entrance and corridor floors, each with 2 reachable cells in front of it, at least 4 cells from the next run, and clear of the stairs, the exit, the Hero Cache and the Basement label. Measured (2026-12-30, 25 floors a zone): every floor had some, about 20 cells on average, never fewer than 10. Denser runs ([12, 14], length [3, 6]) gave the test bots no clear gain (dungeon-hazard-findings.md).
- **Green's Branch** draws `hedge_court` (two panels in hedged bays and a Shutter cache) when it fits, and the bare panel floor otherwise.
- **`trapRoomRewards`**: the weapons a zone's Trap Room can give (`check:data` checks they are weapons). Gray draws from the other zones' pools.

## Placeholders (same in every draft)



- **`boss: "green"`**: every Vault still holds the Hoardmaw (ADR backlog row 61).

## Summary

| Zone | Corridors | Chain : triangle | Trap Room hangs off | Hidden Descent | Reveals that open it | Gate rock |
|------|-----------|------------------|---------------------|----------------|----------------------|-----------|
| Green (shipped) | 1-3 | 1 : 1 | Branch or corridor | 0.5 | clear, triggers | 0.33 |
| Yellow (draft) | 2-3 | 1 : 3 | corridor or Branch | 0.6 | triggers | 0.2 |
| Red (draft) | 1-2 | 3 : 1 | corridor | 0.5 | attuned | 0.5 |
| Cyan (draft) | 2-3 | 2 : 1 | Branch | 0.75 | triggers | 0.33 |
| Gray (draft) | 3 | chain only | corridor or Branch | 0 | — | 0 |

## Yellow — Storm / Channel

The draft reads chaos and energy through the routing:

- **Triangle-heavy (1 : 3).** The way through is a loop with more than one answer, so the route is co-created rather than set.
- **Hidden Descents open on `triggers` only.** A Mage's shortcut comes from working the room (its switches, panels and torches), not from emptying it.
- **A rare gate rock (0.2).** Brute force isn't the Mage's verb.

Sample (seed 29):

```
entrance ─E→ corridor1 ─E→ corridor2 ─E→ branch ─N/panels→ pyramid ─E/offering→ vault
             corridor1 ─N/key→ branch                (the triangle: the key is the shortcut)
             corridor1 ─W→ trapRoom
             corridor1 ─NE*/push→ branch             (gate rock beside the key door)
                         corridor2 ─N→ trial
                         corridor2 ─NW*/triggers→ trapRoom
```

## Red — Reaction / React

The draft is short and direct; the world comes at you:

- **Mostly a straight line (3 : 1), 1-2 corridors.** The fewest floors before the fight.
- **The Trap Room hangs off a corridor only.** The gauntlet sits on the way in, not tucked behind the Branch.
- **Hidden Descents open on `clear` only.** The shortcut is earned by winning the fight.
- **Gate rock at 0.5.** Red's Vault wall already "gives to brute force" (planning inbox, Push Rock solves), so shoving your way past the key fits.
- **Side effect:** a 1-corridor Red visit never rolls a Hidden Descent, because that corridor already leads to the Branch, the Trial and the Trap Room. Raise the corridor minimum to 2 if Red should always have a chance at one.

Sample (seed 3):

```
entrance ─E→ corridor1 ─E/key→ branch ─W/panels→ pyramid ─W/offering→ vault
             corridor1 ─N→ trial
             corridor1 ─W→ trapRoom
             corridor1 ─NE*/push→ branch
```

## Cyan — Stillness / Anticipate

The draft rewards seeing what the hurried miss:

- **The highest Hidden Descent chance (0.75), opened by `triggers` only.** The most secrets, and you find them by reading the room, not by fighting.
- **2-3 corridors, mostly a chain (2 : 1).** A longer walk where the payoff is the shortcut you noticed.
- **The Trap Room hangs off the Branch.** It's a deliberate choice deep in the dungeon, not something you stumble into.

Sample (seed 29):

```
entrance ─E→ corridor1 ─E→ corridor2 ─E→ branch ─N/panels→ pyramid ─E/offering→ vault
             corridor1 ─N/key→ branch
             corridor1 ─NE*/push→ branch
                         corridor2 ─N→ trial
                         corridor2 ─NW*/triggers→ trapRoom
                                                 branch ─W→ trapRoom
```

## Gray — Death / the terminus

The draft offers no way around anything:

- **Always 3 corridors in a chain.**
- **No Hidden Descent and no gate rock.** The only way past the Skull Key's door is the key.
- This matches Gray's "takes everything equally" and its `hardMode`/`noRest`. If it reads as plain tedium instead, the first knob to turn is a small `diagonals.chance` on `clear`.

Sample (seed 3):

```
entrance ─E→ corridor1 ─W→ corridor2 ─E→ corridor3 ─E/key→ branch ─W/panels→ pyramid ─N/offering→ vault
             corridor1 ─E→ trapRoom
                                         corridor3 ─N→ trial
```

`*` marks a Hidden Descent: drawn as bare floor until its Reveal fires. Unmarked edges are `open` unless a Reveal is named.
