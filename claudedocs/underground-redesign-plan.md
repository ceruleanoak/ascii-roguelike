# U Room (Underground) Redesign: Spec (approved 2026-12-20)

## Context
The U room was one of the first letter templates and has hardly changed since. In every zone it is the same room:
- Plane 0 is an obsidian field with four identical clearings and four identical 3-cell ramps (`^v<>`).
- Plane 1 is a cellular-automata cave blob with a `+` of corridors carved from the centre.
- Plane 1 holds 5–10 glittering rocks `5`, one secret vein `⊙` with a hidden false-obsidian trail, a Lantern 25% of the time, and mud in red only.

It has no zone verb, no layered discovery and no reason to explore beyond crossing. It also blocks Barricades (#602).

Decisions so far (user, 2026-12-19):
- **Green base plus three zone augments.** U is Green's archetype. Red, Yellow and Cyan each add their zone's verb as the gate to a sealed deeper chamber, as `zone-cosmology.md` "Overlaps as room augmentations" lays out.
- **Structured procedural layout.** The cave is built from named parts and varies each visit, on the model of `drownedWarrenLayout.generateWarrenLayout`. It replaces the CA blob and the Manhattan `+`.
- **Reshaped surface.** Plane 0 stays mostly impassable but gets terrain, bigger uneven clearings that fit a Barricade, and readable tells of what lies below (removed 2026-12-21: see Phases 3-4).
- **Discoveries:** a sealed alcove, cave water and a cave dweller NPC.
- **Clearings and ramps.** There is still one exit clearing beside each of the four exits. They are no longer symmetrical or capped at 5×4. Each ramp into plane 1 has its own width and placement.

## Anatomy (schematic §1)
| Part | Job | Next to |
|---|---|---|
| **Exit clearings** ×4 | Surface ground at each exit. Each one is irregular and 4–8 wide by 3–6 deep. Some are offset along their edge. | The exit and its ramp |
| **Ramps** ×4 (`^v<>`) | The only way down. Each is 1–4 cells wide and sits anywhere on the clearing's inner edge. Cap rocks flank both ends. | A clearing and a gallery mouth |
| **Rock shelf** (plane 0) | Bounds the room. Obsidian with variation, such as a few non-obsidian crags. | Clearings |
| **Surface tells** | Cracks or a vent over the sealed alcove, and a damp patch over the cave water. They show the player that something is below without any text. | The rock shelf |
| **Galleries** (plane 1) | Main passages from each ramp to the hub. They are uneven in length and width, and none run straight. | Ramps and the hub |
| **Hub chamber** | A wide central space where the enemies rest. | The galleries |
| **Side pockets** 2–4 | Dead ends that hold the glittering rocks, the Lantern and foraging. | The galleries |
| **Cave water** | A pool or short stream in one pocket or in the hub. It supports bottle fill and fishing, and something sinks in it. | A pocket or the hub |
| **Dweller's nook** | One pocket where a neutral NPC gives one line and one trade. | A gallery |
| **Sealed Alcove** | A chamber holding chests behind a seal. The seal breaks to the zone's verb (Green: the existing vein/trail mining). | The deepest pocket |

## Layout generator
New file `src/systems/undergroundLayout.js` (catalogue-style, pure). `generateUndergroundLayout(rng, zone)` returns:
- `clearings[]`: each with `{side, cells}`, a cell set rather than a rect.
- `ramps[]`: each with `{side, cells[], direction}`.
- `landings`: per ramp, the plane-1 cells just inside it.
- `caveGrid`.
- `galleries`, `hub`, `pockets[]`, `water`, `nook` and `alcove {cells, sealCells}`.

How it builds the room:
1. **Clearings.** For each side, pick a width, a depth and an offset along the edge. Add a ragged edge by trimming corner cells at random. Keep the exit lane clear and stay out of the REST corridor rows on the south side.
2. **Ramps.** Pick a width from 1 to 4. Place the ramp on the clearing's inner boundary, anywhere along it that is at least 1 cell from the corners. Add cap rocks at both ends.
3. **Cave.** Start from solid wall.
   - Carve meandering galleries (random-walk with bias, 2 wide) from each landing to the hub.
   - Carve the hub as a blob of radius 3–4 near the centre with jitter.
   - Bud 2–4 pockets off the galleries.
   - Run one or two CA smoothing passes so the walls look organic, without reopening blocked cells.
4. **Alcove.** Put it in the pocket farthest from the hub, behind 1–3 seal cells. Per zone, the alcove must sit next to the space the zone's gate needs (see Zone augments).
5. **Validate** with BFS:
   - Every ramp reaches every other ramp on plane 1.
   - The hub, water, nook and alcove seal are reachable.
   - Landings are open.
   - The alcove is unreachable until its seal breaks.
   - On failure, reroll, up to N times, then fall back to a known-good seed layout.

`RoomGenerator.generateUndergroundRoom` becomes a placer. It converts the layout into BackgroundObjects (obsidian fill, caps, ramp glyphs, `}` walls, contents), enemies, spawn zones and `room.underground`. Contents keep their current logic, moved onto pockets:
- glittering rocks
- the vein/trail
- the Lantern
- red mud
- the pickaxe in a clearing
- `injectSinkholeLake`

## Hard-coded geometry to make data-driven (must change)
- `roomFeatures.js` `CAVE_ENTRANCE_LANDING_KEYS` / `isCaveEntranceLanding`. The landing cells are a fixed set shared with the bat belfry. Change it to a lookup against `room.underground.landings` and keep the fixed set as the belfry's data. Grep every call site first (RoomGenerator, `injectSinkholeLake`, the belfry).
- `undergroundVein.js` `carveFalseObsidianTrail`: replace the hard-coded `clearingEdges` with the nearest clearing cell from the layout.
- `room.spawnZones`: compute each zone from the centre of the opposite clearing. Check against `CheatWarpSystem.js:211`.
- `injectSinkholeLake` already reads `underground.clearings` as rects. Move it to the cell-set form, or add an `isInClearing` helper on the layout.
- `PhysicsSystem.updatePlane` already groups gate cells by direction into a bounding box, so it works with variable-width ramps as long as each side has one contiguous ramp. Keep one ramp per side.
- `BarricadeSystem.raiseForRoom` (`:121`) exempts `room.underground`. Once the clearings fit a plug, drop the exemption and close #602. That needs `_fits` to treat obsidian as structural, or the clearing to fit the plug without carving obsidian.

## Discoveries (Green base)
- **Cave water.** The Cave Pool is shallow (user, 2026-12-20), no deep centre. Shipped as ordinary shallow `~` water, not `≈`: the Cave River glyph is decorative and not wired into bottle fill or the water states, and the Yellow Charged Pool needs the electrified state. Bottles fill there through the existing water-tile path (checked in 200 rooms). The Sunken Glint sits only on deep `~`, so no glint: and the surface gives no sign of it (the damp-patch tell was removed 2026-12-21). What lies there is a Forgotten Memento, still to be decided (planning inbox).
- **Cave dweller: the Troglodyte** (user, 2026-12-20). One neutral NPC in the nook. It teaches food as a resource (user, 2026-12-20): the trade is food for a hint, one line per interaction (`getDialogueLines`, DialogueSystem), in the plain in-world voice the Weapons Master keeps. The hints cover bombs, the Onyx Hammer, rolling rocks, Moss, feeding animals, trapping animals and hunting where it snows. Each hint is picked at random from the set. Glyph `&` and any Feed, as defaults (Phase 5).
- **Sealed Alcove.** Chests inside. The Green seal is cave wall the pickaxe breaks (Phase 4 replaced the hidden surface trail with it). The vein marker `⊙` and the Crystal Maul payoff move inside. Plane-1 cave lighting (`caveFogRadius`) stays.
- **Alcove chests teach a mechanic** (user, 2026-12-20). They hold Bombs, or sometimes the Onyx Hammer, and the cave gives each a place to be used:
  - **Bombable rocks** (the existing `bombable_rock`, broken by `CavernSystem.bombBlast`) close off parts of the cave on purpose: a side pocket, a short cut between Galleries. Whatever lies behind them is optional, never the only way between Ramps.
  - **Cave-in rubble** (Red) is bombable, not new permanent wall, so the same Bombs clear it.
  - The **Onyx Hammer** knocks a Cavern Rock loose into a rolling rock, and a rolling rock already breaks what a bomb breaks (`bombBlast`), so it answers the same obstacles. Each blocked place needs a Cavern Rock in line with it for the Hammer's answer to exist; check `bombable_rock` breaks to a rolling rock as a Bombable wall does.

## Zone augments (applied by the placer from `room.zone`; new code in `src/systems/UndergroundZoneSystem.js` or per-zone mechanic files, not in RoomGenerator)

### Red: Raider / React, Cave-ins
- **Cave-ins** are a live hazard on plane 1. Their rubble is bombable (see Alcove chests), so the Alcove's Bombs reopen what a cave-in closed.
  - **Triggers:** a timer while the player is in the cave, boosted by loud events (bombs, hammer strikes, boulder impacts).
  - **Telegraph:** dust and pebbles fall in the target area for about 0.7 s of visible tell, per the reaction-window baseline. Red zone is about reaction, so the tell must be readable.
  - **Effect:** the area collapses. It does damage, then stamps new cave-wall `}` cells, so the cave path changes shape during the visit. It also drops 1 or 2 boulders that roll down the nearest gallery.
- **Boulders** use `BoulderSystem`. A blunt hit (`attack.canSmash`) still deflects and empowers them, and the deflector elbows `7 r L J` still bend them.
  - BoulderSystem has no plane handling today. Cave boulders need `plane = 1`, and their collision and contact must be plane-gated through `PlaneSystem`.
  - `_hasRockfall` keeps excluding U. Surface rockfall is a different hazard.
- **Connectivity rule:** a cave-in may close a cell only if a BFS still connects every ramp, landing and the hub afterwards. Otherwise it opens a new cell or a passage instead, so the reshaping never traps the player. Landings, clearings and ramps are never targets.
- **Alcove gate:** the seal's HP breaks only to an empowered boulder (cosmology Phase 3/4). The boulders a cave-in drops are the ammunition, so the hazard becomes the key.

### Yellow: Artificer / Channel, "bring lightning here"
- **Charged Rocks** are a new cave object. A charged rock holds a permanent charge and is a continuous source in `ElectricitySystem` (an `obj.charged` object, like the Ascent spire, through `isLiveAt`). Any water it touches becomes a **charged pool** that keeps re-seeding as its tail decays, so the player always has a reliable source of electricity.
- **Bottles are findable** in the cave: 1–2 Empty Bottles in pockets. Filling one at a charged pool gives the existing Bottle of Electrified Water (`items.js`, thrown as a Liquid Splash).
- **"Bring lightning here" targets.** There are several per room, and each wants charge delivered by a thrown Electrified Water bottle, a shock weapon, or a chain through conductive objects (`*`, `B`):
  - the alcove seal, which cracks when charged;
  - a dead conductor chain that lights a dark gallery or opens a side pocket;
  - water near the enemies, which electrifies them.
  - Final target list is set in implementation, with at least 2 besides the seal.
- The Sinkhole arrival lake still goes in yellow and can sit next to a charged rock.

### Cyan: Treasure-Hunter / Anticipate, the Ice Golem
- **The cave has one enemy: an Ice Golem.** Cyan U rooms skip the normal enemy roll.
- **It is disturbed by a fast-moving player.** Its detection radius is very small, about 2 cells. Moving inside that radius wakes it. Holding still inside it does not.
- **Mining wakes it too.** Mining anywhere in the room sets a memory mark on the Golem at the mined cell, using the existing `aggroMemoryActive` / `lastKnownPosition`. The Golem slowly walks to the mark (speed 14 already) and attacks if the player is there.
- **Implementation:** a rework of the Ice Golem itself, not a variant (user, 2026-12-20). The `'I'` entry gains the small detection radius and the motion-gated waking (an Enemy State spine check: the waking condition must live inside its one state machine), and keeps the reflect shield and death blast. It leaves the explore spawn bands (cyan L9 and the legacy depth 11/15 bands) and spawns only in Dungeons and the U room (user, 2026-12-20). Dungeon floors roll from the same `ZONE_SPAWN_TABLES` as explore rooms (`DungeonFloorGenerator._spawnEnemies` → `getZoneRandomEnemy`), so this needs a dungeon-only roster added to the zone's band, which the Canon Overlay's Disabled Enemies and the CLI's editable set must also read.
- **Alcove:** the seal is mined, so the reward costs a memory mark. The player chooses when to mine, which is the Anticipate verb.

### Gray
No augment. U in gray keeps the Green base under gray mist rules. Confirm this during implementation.

## Phasing (one commit each, `npm run build` green before each)
1. Layout generator and placer refactor: asymmetric clearings, variable ramps, structured cave, all existing contents preserved. Data-driven landings, trail and spawn zones.
2. Barricade fit, removing the exemption (#602). Shipped 2026-12-20. The surface tells moved to the phases they point to: a tell over nothing would mislead.
3. Cave water and the damp-patch tell over the Cave Pool. Shipped 2026-12-20, with a bigger cave (user: the caves felt small): Hub radius 3.2-4.4, 3-5 pockets of radius 1.6-2.6 on 2-4 cell stubs, and nearly half of them branch to a second chamber. Open cave floor went from ~129 cells to ~173 a room. The Forgotten Memento waits on its planning session.
4. Sealed Alcove (Green) with chests, and the cracks tell over it. Vein moved in. Shipped 2026-12-21. The Alcove (5+ cells) lies past the deepest pocket behind a 1-3 cell Alcove Seal (`alcove_seal`, pickaxe only). The surface trail of false obsidian is gone: the seal is the Green door, and the cracked obsidian `ø` over about half the Alcove is the tell. Inside: the vein (the `'@'` rock drawn as a red `⊙`, Crystal Maul) and two Chests, Bomb + Bomb or Onyx Hammer (25%). One other pocket (never the pool's, the Alcove's or their parents) is closed at its stub by 1-3 Bombable rocks on plane 1, a glittering rock always behind them and never an enemy. `CavernSystem.bombBlast` now breaks only rocks on the blast's plane. Every zone gets the Green seal until its own phase. Deferred to Phase 6: the Hammer's answer, since BoulderSystem has no plane handling yet, so no Cavern Rock stands in line with the plug. 500 layouts: 0 failures, seal lengths 1/2/3 at ~40/35/25%, Alcove ~8.9 cells, ~11.5 cells closed off. Both surface tells (the damp patch, the cracked `ø`) were removed 2026-12-21 (user: "it's not a great idea"; rulebook S12): the surface no longer maps the cave.
5. Cave dweller: the Troglodyte. Shipped 2026-12-21. He sits on the far cell of a pocket that holds nothing else (the nook; 455/500 layouts, otherwise the Hub's edge), on plane 1. Any Feed (Bread, Forest Berry, Sandwich, Lembas) thrown or dropped within 2.5 cells is eaten and buys one random hint, no repeats until all seven are told (`src/data/troglodyteHints.js`). Unfed: "Hungry." Glyph `&` in `#b08a6a`: every letter is an enemy's and `v` is a Ramp, and `&` (surface vegetation) never grows in the cave. Glyph and foods were chosen without the user; both are one-line changes.
6. Red: plane-1 boulders, then cave-ins (telegraph, damage, reshape with BFS guard, boulder drop), then the empowered-boulder seal. Plane-1 boulders shipped 2026-12-21 (0f29747): rocks carry a plane, bounce off cave walls, clearings and Ramps, and touch only their own plane. Cave-ins shipped 2026-12-21 (`CaveInSystem`, GLOSSARY "Cave-in"): 500 forced cave-ins over 25 rooms, 0 landings cut off, 0 Alcove breaches, every dropped rock on plane 1; Bombs and rolling rocks clear Cave-in Rubble, plane-gated. Rolling rocks now pass into anything they break (bombable, rockBreakable, puzzle-signal objects) instead of bouncing off it, so the Hammer's rock clears the Bombable rocks too. The empowered-boulder seal shipped 2026-12-21 (`alcove_seal_red`): over 40 red rooms, plain rocks bounced 36/36 and an empowered rock broke the whole seal on every approach from inside the room (33/33); green keeps the pickaxe seal. Phase 6 done.
7. Yellow: Charged Rocks and charged pools, then findable bottles, then the bring-lightning targets and the seal. Charged Rock, Charged Pool and bottles shipped 2026-12-21 (`undergroundCharge.js`, GLOSSARY "Charged Rock"/"Charged Pool"): over 30 yellow rooms every room had a rock touching the pool (7 on Hub floor, off the core), the pool was live at every 0.25 s sample for 60 s, a Bottle filled to ε at the rock's tile 30/30, 1-2 Empty Bottles in pockets; bottle fill and charged-object contact are now plane-gated, so the surface neither fills from nor is shocked by the cave. Bring-lightning targets and the seal shipped 2026-12-21: `alcove_seal_yellow` breaks to current (`ElectricitySystem.currentReaches`, now shared with the circuit Barricade's dead pole, and `receiveCurrent` from an electric hit); a thrown ε lands on the cave plane (`LiquidSplash`) and charges standing water it lands on; shallow water lies under the Hub's shockable resting enemies (`placeHubWater`); the pocket floor before every seal is kept clear (`alcove.front`). Over 20 yellow rooms the seal held 10 s idle and a plain hit, then broke to a thrown ε 20/20 and to a shock hit 20/20; a cave splash lands only plane-1 tiles. Over 30 rooms 20 had Hub water (0-7 tiles), and a thrown ε shocked the pack 19/19; no electric enemy stood in it.
8. Cyan: the Ice Golem rework (small radius, motion gate, mining memory mark), alone in the U cave, then the mined seal. Shipped 2026-12-21 (GLOSSARY "Ice Golem"). `I` itself is reworked: Dormant wakes on a target moving ≥60 px/s within 2 cells (`wake.onMotion`), a hit, or a mining mark (`wake.onMark`, `miningMark.js`: a pickaxe blow on stone marks every `hearsMining` Enemy on that plane); awake it has 2-cell aggro and 3-cell sight, and losing the target it goes back to sleep (Search → zero-length Withdraw → Dormant). Cyan U spawns the Golem alone in the Hub, `uncounted`, so the exits are open: it is a beast to get past, not a fight (a call made without the user; one line to reverse). The cyan seal is the Green pickaxe seal, so the Alcove costs a memory mark. Over 20 cyan rooms: one Golem each, exits open 20/20; a still player 1 cell off left it asleep 20/20 over 2 s; walking toward it woke it 16/20 (the 4 had the player boxed in by wall and never reached 60 px/s); mining a stone 5+ cells off woke it to Search 20/20 with the mark on the stone, it walked toward the stone 18/20, and was back asleep 20/20. Phase 8 done.

## Glossary / ADR
New terms need the user to ratify them before they go into code. Proposed:
- **Exit Clearing**
- **Ramp** (for the existing entrance)
- **Gallery**
- **Hub** (note that the Warren already uses "hub" informally)
- **Sealed Alcove**
- **Alcove Seal**
- **Cave Pool**
- **Cave-in**
- **Charged Rock**
- **Charged Pool**
- the dweller's name

Write the GLOSSARY entries in the same commit that introduces each term. Add an Underground entry describing the planes. No ADR seems warranted, because this is room content. Check `docs/adr/BACKLOG.md` anyway.

Per the rulebook, add a set-dressing scorecard row for U in the Phase 1 commit.

## Open items for the user (before Phase 3–5)
- Answered 2026-12-20: Alcove chests hold Bombs or the Onyx Hammer; the dweller trades food for hints; the Cave Pool is shallow; the Ice Golem is reworked, not varied.
- Answered 2026-12-20: the dweller is the Troglodyte, hints at random; the sunk find is a Forgotten Memento (to decide); the Ice Golem spawns only in Dungeons and the U room; Alcove chests are the same in every zone, and each zone changes the room's overall design instead.
- Troglodyte: glyph `&` and any Feed, chosen 2026-12-21 as defaults; the user may override.
- Forgotten Memento: what it is (planning inbox).

## Verification
- `npm run build` runs check:arch, data, frames, warps and canon.
- `node tools/check-reset-parity.mjs` covers any new run-scoped state.
- **Headless layout script** (`tools/debug/u-layout.mjs`, using `tools/lib/headless-game.mjs`):
  - Generate 200 U rooms per zone.
  - BFS on plane 1: every ramp connects to every other ramp; landings are open; water, nook and alcove seal are reachable; the alcove is sealed.
  - Clearing widths and ramp widths are spread across the range.
  - Barricade fits.
  - Delete the script after use, or promote it to `tools/check-underground.mjs` if it proves durable.
- **Screenshots per schematic §8** (warp via `g.enterExploreState('north', { letter: 'U' })`), for each zone:
  - surface
  - descending a narrow ramp and a wide one
  - the hub
  - the alcove opened
  - plus a cell map
- **Zone mechanics, headless:**
  - Red: 500 forced cave-ins. After each one, BFS still connects every ramp, landing and the hub. Boulders stay on plane 1.
  - Yellow: a charged pool stays live for 60 s. Filling a bottle there gives Electrified Water.
  - Cyan: a player standing still at 1.5 cells doesn't wake the Golem, moving at 1.5 cells does, and mining sets `lastKnownPosition`.
- **Plane transitions**: walk down and up each ramp width (1 to 4), including diagonally, and confirm the plane flip (`updatePlane`).
- **Reviewers**: run the two-reviewer pass (rules, then art) from schematic §9 on the Phase 1 layout.
