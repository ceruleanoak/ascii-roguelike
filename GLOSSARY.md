# Glossary — Ubiquitous Language

> One term, one meaning, used everywhere: design notes, code, UI, commits.
> AI assistants must use these exact terms (see CLAUDE.md). New concept → propose a term,
> don't invent silently. No synonyms, no generic substitutes.

This is a **seed**, not a finished dictionary. It codifies vocabulary already established in
the codebase. Grow it deliberately — when a genuinely new concept appears, the AI assistant
proposes a name, the user ratifies it, and the assistant writes and maintains the entry (the
user does not write this file). Keep it lean: define the concepts that carry the game's
identity, not standard programming terms.

## Domain concepts

### Zone
- **Definition:** A color-coded region of the world with its own identity, danger level, and
  independently tracked Depth. Green → Yellow → Red = increasing danger; Cyan and Gray are the
  off-axis / secret zones.
- **In code:** keyed by color string — `'green'`, `'yellow'`, `'red'`, `'cyan'`, `'gray'`.
  Definitions in `src/data/zones.js`; logic in `ZoneSystem`. Each has a flavor name (Verdant
  Wilds, Scorched Wastes, Frozen Peaks, Stormlands, Realm of the Dead).
- **Not:** "level", "world", "area", "biome", "stage".

### Depth
- **Definition:** How deep the player has descended within a Zone. Tracked **per Zone**,
  independently. N/E/W exits go deeper; S returns toward REST.
- **In code:** `ZoneSystem` depth tracking; `bossDepth` is the per-Zone boss threshold.
- **Not:** "floor" (reserved — see Floor), "level", "stage".

### Home Zone
- **Definition:** The (Zone, Depth) at which an item first becomes obtainable — the zone whose
  world first supplies that item's entire recipe chain, at the deeper of the supplying spawn
  band and the item's value tier floor. It is what "the player has progressed far enough to be
  offered this" means, and the Settlement Shop's stock gate is its first consumer.
- **In code:** `src/data/homeZone.js` — `getHomeZone(char)` returns `{ zone, depth }` or `null`.
  Wholly **derived** from existing data (spawn tables, affinities, rarity profiles, terrain drop
  effects, recipes), so it can't go stale as content is added. Two optional authored fields sit
  beside it: `zones` on an ITEMS entry restricts which zones may claim the item (an item tied to
  specific places), and `shopHome` is the escape hatch for items the supply model can't see. An
  item with no Home Zone is one the world cannot produce.
- **Not:** "unlock level", "item tier" (see value tier — one of Home Zone's two inputs),
  "native zone", "origin".

### Game State
- **Definition:** The top-level mode the game is in. The two play modes are **REST** (safe
  hub: crafting, prep, no enemies) and **EXPLORE** (every room outside it, scripted ones
  included). Plus `TITLE`, `COMBAT`, `GAME_OVER`, `ARCADE_DEMO`. "Neutral" is a planning word for
  a scripted, non-combat room, never a Game State: such a room (`room.scriptName`, built by
  `NeutralRoomSystem` from `neutralRooms.js`) runs on EXPLORE exactly like a generated one. Only
  its contents, its script hooks and where its exits lead are its own.
- **In code:** `GAME_STATES` enum in `GameConfig.js`; values are the SCREAMING strings
  (`'EXPLORE'`). State-specific rendering lives in `src/rendering/state/`.
- **Not:** "screen", "scene", "mode" (as a code identifier).

### Floor
- **Definition:** The space of the Interior the player currently occupies (hut, Cavern, dungeon
  floor, or Aquifer). Carries `type` + `viewport` metadata, its own collision map, Background
  Objects and NPCs.
- **In code:** `game.activeFloor` (renamed from the older `hutInterior`); read it through
  `activeInteriorFloor(game)` (PlaneSystem), which is null outside an Interior and in a Maze.
- **Not:** "interior slot" as a variable, "level", or Depth.
### Interior
- **Definition:** A self-contained space entered from a surface Room — Hut (incl. Cavern),
  Dungeon, Maze, or Aquifer — during which the **surface Room is frozen** and the Interior owns
  the frame through a PiP panel. A layer is an Interior when **combat does not span the
  layers**; when it does, the layer is a Plane swap instead (see Plane). Every Interior gets the
  same render and interaction separation with no per-kind wiring.
- **In code:** `InteriorManager` (ADR-0001) + `HutSystem` / `DungeonSystem` / `MazeSystem` /
  `AquiferSystem`. Membership is the single field `player._activeInteriorKind`, with `inHut` /
  `inDungeon` / `inMaze` / `inAquifer` as derived accessors. Floor Interiors enter and leave
  through `InteriorManager.enterFloor` / `exitFloor` (freeze/thaw, collision map, floor loot);
  "is the player inside?" is `isInteriorActive(game)`, the live floor is
  `activeInteriorFloor(game)`, the NPCs in reach are `InteriorManager.activeNpcs()`. Overlays
  dispatch through `InteriorOverlay` (shared frame in `interiorFrame.js`). An Interior's own
  state lives on its host Room (`hut.interiorState`, `room.dungeon.interiorState`) and lasts as
  long as that Room — a REST round trip restores both; `InteriorManager.reset()` only detaches
  the live one.
- **Not:** "room" (an Interior contains its own space; a Room is the surface unit); a Plane
  (the other layer keeps simulating there); a hand-listed `inHut || inDungeon || inMaze` check
  (the layer-leak anti-pattern — bug #107); the Frozen status effect.
### Shed
- **Definition:** The tiny 3×3 Hut that can stand in a Settlement (50% of them), with a Frog
  Coin inside. Its door (`▄`, Shed Door) only lets small things through: frog form or a tamed
  rat. Anyone else pressing SPACE at it gets "LOCKED", unless they hold the Shed Key, which
  turns the small door into a full Hut Door (`∩`) for good.
- **In code:** `hutKind: 'shed'`, stamped by `stampShedFootprint` (`src/systems/roomFeatures.js`);
  the hut record's `unlocked` marks a Shed opened by the key. Entry gate in
  `HutSystem._findNearbyHut`, key/LOCKED handling in `HutSystem._tryShedDoor`, door swap in
  `BackgroundObject.becomeHutDoor`. The `▄` entry keeps the generic `smallDoor` physics flag.
- **Not:** "frog hut" or "small hut" (retired names); a Cavern (also a Hut record, but
  revealed by a bomb, not a key).
### Maze
- **Definition:** An Interior built from a single continuous DFS-generated corridor. Loot hides
  behind cipher-covered breakable objects; one blinks a warning at a time, and letting it
  expire spawns a Ghost. Clearing every object and collecting every dropped Ingredient without
  ever spawning a Ghost grants Spectacles at the maze center. A deep Maze (zone Depth ≥ 6) adds
  traps: the Wellspring and its Torch, Flood Panels and the flood they raise, and Rat Nests
  that release Maze Rats. The camera holds a tight frame on the player the whole way through; a
  worn Compass's needle points to the maze center, where the Spectacles appear.
- **In code:** `MazeSystem` (`generateMazeInterior`, `MazeObject`, `MazeGhost`); interior state
  on `game.mazeInterior` (a deliberate exception to the `activeFloor` convention — see Floor).
  It holds real `backgroundObjects` and `enemies` lists, which
  `InteriorManager.activeBackgroundObjects()`/`activeEnemies()` return while the player is
  inside, so deep water and Maze Rats run through the shared pipelines; Ghosts stay on
  `mazeInterior.ghosts`, ticked by `MazeSystem`. Traps: `MazeTrapSystem` (`MAZE_TRAP_MIN_DEPTH`).
  Rendered via `MazeInteriorOverlay`.
- **Not:** the Aquifer or a generic combat Room; re-entry is permanently sealed after exit.

### Ghost
- **Definition:** An immune enemy spawned inside a Maze when a blinking cover object's warning
  expires. Deals contact damage on touch; cannot be fought. Torch light destroys it: a Ghost
  inside the player's own light (a carried Torch or a Fire Berry's glow) or a lit Maze Torch's
  light is gone for good, though it still counted as spawned. Once 2 Ghosts have
  spawned in one Maze, every remaining cover object Blinks at once and all Ghosts (existing and
  future) pass through walls.
- **In code:** `MazeGhost` class in `MazeSystem.js` — bespoke, not built on the shared `Enemy`/
  `Mechanic` composition system. Torch light: `MazeSystem._banishLitGhosts` (inside a light =
  `torchLightBand` 2).
- **Not:** a regular Enemy (immune to damage, no drops); the "ghostly" flavor-text adjective
  used elsewhere in `src/data/enemies.js`.

### Blink
- **Definition:** The warning state of a Maze cover object about to convert into a Ghost —
  it toggles red, and every 3 red blinks spend one of its ticks (the 3 HP pips a hit also
  spends). It converts when a blink takes the last tick, so a cover already hit and left
  blinks for less time. Breaking it cancels the threat and starts a cooldown before a
  different object begins blinking.
- **In code:** `MazeObject.blinking`/`blinkOn`/`blinkCount` fields (ticks are `MazeObject.hp`,
  `BLINKS_PER_TICK`); state machine in
  `MazeSystem._selectBlinkCandidate` / `_tickBlink` / `_convertToGhost`.
- **Not:** the on/off toggle used for UI cooldown indicators (`BowChargeIndicator.js`); the
  Yellow Mage's teleport-dash (`WarpSystem.resolveBlinkTeleport`) — unrelated naming collision.

### Wellspring
- **Definition:** The open cell of a deep Maze (zone Depth ≥ 6) furthest from its entrance,
  measured along the corridors. Every dead end is a solid tomb, so it sits beside the furthest
  tomb. A Torch (`♨`) lies there.
- **In code:** `mazeInterior.wellspring` (`{ col, row }`, null below Depth 6), found by
  `MazeTrapSystem._findWellspring` (BFS from the spawn cell, `mazePath.bfsOrder`). The Torch is
  Maze-plane loot flagged `wellspringTorch`, which `MazeSystem._checkMazeCleared` skips, so
  Spectacles never wait on it.
- **Not:** a Well (the W Room); the Fountain.

### Flood Panel
- **Definition:** A dark floor plate in a deep Maze, all but invisible until torch light (a
  carried Torch or a lit Maze Torch fixture) reaches it. Each fires once when the player steps on
  its middle (the centre half of the cell); a dodge roll passes over it. The first one fired opens the Wellspring and the flood
  rises there — never at the panel — spreading cell by cell along the corridors as deep water
  until the Maze is full; each later one speeds the spread. The flood snuffs every Maze Torch
  fixture it reaches and, being deep water, DOUSES a carried Torch.
- **In code:** `FloodPanel` (`col`/`row`/`triggered`) in `MazeTrapSystem.js`, on
  `mazeInterior.floodPanels`; the flood is `mazeInterior.flood` (`open`, `rate`, a BFS `order`
  from the Wellspring) and each flooded cell a `BackgroundObject('~', …, { deepWater: true })` in
  `mazeInterior.backgroundObjects`. Drawn by `MazeInteriorOverlay` in stepped shades (dark → rim →
  lit) from `MazeSystem.torchLightBand`.
- **Not:** the Dungeon Branch floor's paired panels (`▭`, a companion puzzle,
  `DungeonPuzzleSystem`), though it shares their glyph.

### Rat Nest
- **Definition:** A nest (`%`) set into a wall cell of a deep Maze where the wall divides two
  corridors. It is a wall to the player, the Ghosts and the flood, and a passage to Maze Rats, who
  run through it between the two corridors. It shakes while the player stands near it on either
  side; lingering there releases three Maze Rats, once. SPACE breaks it in three hits, like a
  tomb, and a broken nest is plain wall to everything, rats included.
- **In code:** `RatNest` (`col`/`row`/`linger`/`released`/`hp`/`destroyed`) in `MazeTrapSystem.js`,
  on `mazeInterior.ratNests`; placed by `_placeRatNests`, released by `_releaseRats`, chipped by
  `hitRatNest` (from `MazeSystem.handleSpacePress`). Rats walk `mazeInterior.ratCollisionMap` —
  the Maze's `collisionMap` with every standing nest opened; breaking a nest closes its cell
  there. Tunables `RAT_NEST_*`.
- **Not:** a Maze object (tomb) — it holds no loot and never blinks into a Ghost; not a spawner
  that refills.

### Cracked Wall
- **Definition:** A wall cell of the Maze, split by a visible crack, that divides two corridors
  far apart along the maze's own path. Every Maze has one or two. It is a wall to everything until
  a hammer's hit breaks it (any hammer, one hit); then it is open floor, a shortcut. Any other hit
  only flashes it.
- **In code:** `CrackedWall` (`col`/`row`/`broken`) in `src/systems/MazeCrackedWalls.js`, on
  `mazeInterior.crackedWalls`; placed by `placeCrackedWalls` in `MazeSystem.generateMazeInterior`,
  broken by `checkCrackedWallHits` (a melee attack with `weaponSubtype === 'hammer'`), drawn by
  `MazeInteriorOverlay`. Rat Nests are never placed on one.
- **Not:** a Rat Nest (a passage to rats, broken by SPACE); a tomb (holds loot); the Dungeon's
  Lock Block (spends a key).

### Maze Rat
- **Definition:** The rat a Rat Nest releases: a poison bite, it swims (the flood doesn't drown
  or slow it), and it runs the Maze cell by cell along the corridors — and through Rat Nests —
  rather than straight at the player. Drawn as the Rat family's `r` in water-blue.
- **In code:** `ENEMIES['7']` (`displayChar: 'r'`, `onHit: 'poison'`, `swimAffinity`,
  `mazePathing`); a real Enemy in `mazeInterior.enemies`, ticked by the shared enemy pipeline.
  `mazePathing` is `enemyMechanics/MazePathingMechanic` (BFS via `mazePath.bfsPath` over the
  enemy's own collision map while its spine State is `approach` or `search`; it also sets
  `slipsCorners`). On no zone spawn table.
- **Not:** the Rat (`r`, the coin thief) or the Plague Rat (`P`) — no thief or bread-taming
  mechanics; not a Ghost.

### Pond
- **Definition:** The small round body of shallow water in a Quagmire whose center tile is the
  Whirlpool — plain-looking water until the Quagmire's rounds are cleared.
- **In code:** shaped by `roomFeatures.placeWhirlpool` (disc of `~` objects; the center is tagged
  `whirlpool` and stored as `room.whirlpool`).
- **Not:** the Aquifer below it, nor a Lake (an open-water Room).

### Lake
- **Definition:** The `L` letter Room: open water with a shore, a new shape every visit. A
  basin plus 1-3 lobes, deep in their middles; an inflow stream from a wall with wet mud spilled
  at its mouth; reeds thick on the lee shore opposite the inflow, and lily pads on the shallows
  there. A Shore Fisherman may stand on its shore with his dock; when none does, it hides a Rod
  Chest. A green Lake also has a Sounding, the way down to the Drowned Warren. In red it is a lava
  lake, in gray it is Mire; both take the shape and none of the shore.
- **In code:** template `L` in `letterTemplates.js` (`lakeZone.seeded`);
  `roomFeatures.generateLakeTerrain` stamps the water from `lakeShape.generateLakeNodes`, stores
  the nodes on `room.lakeNodes` (every later reader takes them from there) and dresses the shore
  with `lakeShape.dressLakeShore`. Reeds are Tall Grass (`|`) named `Reeds` in a reed colour; a
  lily pad is a water tile with `lilyPad` set (it draws `◔` and stays water); dock planks are
  `⊟` yard props (`lakeShape.placeFishermanDock`).
- **Not:** a Pond (the Quagmire's small Whirlpool pool), an Ocean (`O`), or an Oasis.

### Mire
- **Definition:** The gray zone's lake liquid: gray `~` that the Lake Room fills with in
  place of water. Wading it climbs wet pips the way deep water does (1→3 in 6s); Deep
  Mire climbs twice as fast. It is inert: it never freezes, conducts or takes poison, gives
  no bottle of water, but still puts out burn and washes off goo. Floating Boots cross it.
  Fishing it pulls up a Mire Toad.
- **In code:** `BACKGROUND_OBJECT_VARIANTS.mire` (`typeId: 'mire'`); Deep Mire is the
  `deepWater` flag on it. `MireLake.js` owns `isMireTile`, `makeMire` and
  `spawnMireToad`; the Lake sets `room.mireLake` from its template's `mireInZones`.
- **Not:** water (`isWater()` is false for it, which is what makes it inert), nor mud.
### Submerged
- **Definition:** The player's look while wading Mire: only the top half of the glyph is
  drawn, as if sunk to the waist.
- **In code:** `player.inMire` (per-frame, set by PhysicsSystem, cleared by float);
  `PlayerGlyphDraw` clips the glyph while it is set.
- **Not:** drowning or Deep Water; enemies are never drawn Submerged.
### Aquifer
- **Definition:** The underwater Interior below a Quagmire, entered by stepping onto the
  **Whirlpool** (the Pond's center, active once the rounds clear; any form). The **Aquifer
  Current** carries the player to the **Confluence** at the room center, which splits into three
  non-touching branches tinted by destination — yellow (Oasis, then a fresh yellow Room), red
  (Caldera), cyan (the Maw's lake). One-way: the only ways out are the branch ends. A Frog nearly
  swims against the current and can enter the narrow **Offshoots** that hold the loot.
- **In code:** `AquiferSystem` (kind `'aquifer'`; Floor cached on `room.aquifer.floor`, drawn by
  the shared hut overlay with cave-fog lighting); layout from `aquiferLayout.js`; the current is
  `player.aquiferCurrent` (displacement applied in `PhysicsSystem`); branch warps via
  `CrossZoneWarp.js`.
- **Not:** the Pond (its surface entrance); a Plane (combat doesn't span the layers, so it is an
  Interior); an electric current (water/slime electricity).

### Drowned Warren
- **Definition:** The flooded cave network under a green Lake, entered by SPACE on the Lake's
  Sounding as a Frog or wearing Flippers. It is shaped like an uneven starfish: a flooded hub
  (the surfacing point, where SPACE goes back up to the Sounding) with 4-6 **Arms** of different
  lengths and angles. All its water is deep, so only those who can swim deep water get in or
  last. Each Arm ends either flooded, with a sea find lying at the end (a coin or what a Sunken
  Glint hides), or in a **Dry Pocket**: a sand chamber holding one thing, never repeated in a
  Warren — the Note from Thomas (in the first Warren of a run only; a Frog can't read it), a
  coin cache like the Cavern goblin's, or the Grumbling Goblin. Built on the first dive and kept for the Lake's life;
  loot left on its floor is lost on the way up, as in a hut.
- **In code:** `DrownedWarrenSystem` (kind `'warren'`, `player.inWarren`; registers itself with
  `InteriorManager`; Floor cached on `room.warren.floor`, drawn by the shared hut overlay with
  cave-fog lighting); layout from `drownedWarrenLayout.generateWarrenLayout` (`arms`, `pockets`,
  `floodedEnds`, `surfacing`); the Note's once-per-run flag is `game.warrenNoteLaid`.
- **Not:** the Aquifer (a one-way current under a Quagmire); a Cavern (a hut kind); a Plane.

### Sounding
- **Definition:** The one deep-water tile of a green Lake that leads down to the Drowned Warren.
  Its only tell is a bubble (`o`) that rises from it every few seconds. Never the Sunken
  Glint's tile.
- **In code:** `room.sounding` (`{x, y}` in px), picked by `DrownedWarrenSystem.seedSounding`
  from `roomFeatures.generateLakeTerrain`; the bubble is `DrownedWarrenSystem.update`.
- **Not:** a Sunken Glint (a find you bring up, not a way down); the Whirlpool (the Aquifer's
  entrance, which any form can step into).

### Arm
- **Definition:** One of the Drowned Warren's flooded spokes, running from the hub to its end
  (flooded or a Dry Pocket).
- **In code:** `layout.arms` (`{angle, cells, end, dry}`) from `generateWarrenLayout`.
- **Not:** an Aquifer branch or Offshoot; a Dungeon corridor.

### Dry Pocket
- **Definition:** The sand chamber at the end of some of the Drowned Warren's Arms, the only
  ground in it that isn't deep water. Each holds one of the Warren's contents.
- **In code:** `layout.pockets` (`{col, row, cells}`), cells `DRY` in the mask; contents chosen in
  `DrownedWarrenSystem._build`.
- **Not:** a Dungeon room; an island (`I`).

### Grumbling Goblin
- **Definition:** The goblin in a Dry Pocket of every Drowned Warren. He only ever says
  `GRUMBLE, GRUMBLE.`; each time he speaks to a player carrying a Fish (∝), he takes one and
  drops 3 coins at his feet. A Frog hears only his Frog Line and trades nothing.
- **In code:** `src/entities/GrumblingGoblin.js` (a `NeutralCharacter`, 'G'); the trade runs in
  `getDialogueLines` through `InventorySystem.removeOneConsumable('∝')`; placed on the Warren's
  floor `npcs` by `DrownedWarrenSystem._build`, ticked by `DrownedWarrenSystem.update`.
- **Not:** the Cavern's goblin (`FriendlyGoblin`, a one-time gift); the hostile Goblin enemy; a
  fisherman (who buys Clams and Fish for 1 coin each, all at once).
### Metal Platform
- **Definition:** The 2×2 steel plate that ferries across a red Island Room's lava lake, shuttling
  along one straight channel between a dock on the outer shore (on the player's entry side) and a
  dock on the island, pausing at each end. Riders (player or enemy) move with it and stand on
  metal, not lava; stepping off mid-lake is stepping into lava. A lava Island's lake is the only
  lava in its Room.
- **In code:** `MetalPlatformSystem` (state on `room.metalPlatform`, so Room-scoped; seeded by
  `seedMetalPlatform` from `RoomGenerator.generateIslandTerrain`); `PhysicsSystem` skips lava it
  covers (`metalPlatformCovers`) and clears lava contact for riders (`isOnMetalPlatform`); drawn by
  the `metalPlatform` ground Frame Pass.
- **Not:** the dungeon Platform plank (a carried key item); a bridge (fixed); Floating Boots.
### Sinkhole
- **Definition:** A concealed hole in a Grass (`G`) Room, disguised as ordinary tall grass
  until a majority of the grass tiles touching it have been cut. Once revealed, SPACE dives
  the player to that Room's own plane-1 cave — a guaranteed river leads to a one-way shortcut
  into a freshly generated Room in another Zone, arriving already on plane 1 inside the river's
  trail. SPACE on the hole from inside the cave climbs back out to the same Room's surface;
  the descent is spent once taken, so the hole is then ordinary scenery. At most one Sinkhole
  exists per Room — its cave is carved into that Room's own grid, so a second would overlay
  the first.
- **In code:** `SinkholeSystem`; `room.sinkholes[]` (site + adjacency-cut tracking); reveal
  glyph `⬤`, plane-1 water glyph `≈`.
- **Not:** the Pond (a fixed, always-visible Quagmire entrance) or the Aquifer (the Interior
  below the Whirlpool); the Sinkhole is concealed until earned by cutting
  grass, is entered by the player directly (no Polymorph required), and its plane-1 space is a
  one-way cross-Zone shortcut rather than a self-contained interior loop. Also not a Burrow
  (an enemy hiding mechanic, not a player-enterable space).

### Underground
- **Definition:** The U Room. Its surface (plane 0) is an obsidian shelf the player can't cross,
  except for the four Exit Clearings. Its cave (plane 1) is the only way between them: from each
  clearing a Ramp leads down, a Gallery runs on to the Hub, and side pockets open off the
  Galleries as dead ends, some branching on to a second chamber. The cave holds the Cave Pool,
  the glittering rocks, the enemies (resting round the Hub), the Sealed Alcove past its deepest
  pocket, one other pocket closed off by Bombable rocks, the Troglodyte in a pocket of his own,
  and sometimes a Lantern. Every
  visit is laid out anew. Exits stay locked until the room is cleared.
- **In code:** `ROOM_TYPES.UNDERGROUND`; geometry from `undergroundLayout.generateUndergroundLayout`
  (pure), placed by `RoomGenerator.generateUndergroundRoom`; `room.underground` (`clearings`,
  `clearingKeys`, `landingKeys`, `hub`, `galleries`, `pockets` (a branch has `parent`, its
  pocket's index), `cavePool`, `alcove`, `bombableRocks`, `nook`, `entrances`, `entranceAxis: 'all'`,
  `caveFogRadius`, `caveGrid`); the Alcove and the Bombable rocks are placed by
  `undergroundAlcove.js`, the red zone's Wet Mud by `undergroundMud.js`, the pickaxe, Lantern
  and Troglodyte by `undergroundFinds.js`. Spec:
  `claudedocs/underground-redesign-plan.md`.
- **Not:** the Bat Belfry (it shares the two-plane cave but keeps the old fixed clearings); a
  Sinkhole cave (carved under a Grass Room); the Tunnel (`T`, one-axis); an Interior (both planes
  are live).

### Exit Clearing
- **Definition:** The open surface ground at one of the Underground's four exits, cut out of the
  obsidian shelf. Every clearing differs from the others in width (5-9), depth (4-6), offset along its edge and
  ragged corners. The exit lane always runs through it. Its innermost row carries the Ramp. Its
  lane is always kept whole, three cells across and two deep, so it can hold a Barricade.
- **In code:** `layout.clearings[]` (`{side, cells, ramp, caps, landing, spawn}`);
  `isUndergroundClearing(underground, col, row)`. A room's spawn zone for a direction is the
  `spawn` of the clearing opposite it.
- **Not:** a letter template's `clearingZone` (its keep-clear area); the Bat Belfry's clearings
  (fixed 5×4 rectangles).

### Ramp
- **Definition:** The way down from an Exit Clearing to the Underground's cave, 2-4 cells wide,
  anywhere along the clearing's innermost row, between two cap rocks. Its glyph points to the
  surface (`^` north, `v` south, `>` east, `<` west). Crossing it away from the exit takes the
  player down; crossing it back takes them up. There is one Ramp to a side.
- **In code:** `clearing.ramp` cells, stamped as `room.underground.entrances` (`{col, row,
  direction}`, `RAMP_DIRECTION`); the plane flip is `PhysicsSystem.updatePlane` (`entranceAxis
  'all'`, one gate per direction). The cave cells just inside it are its landing
  (`clearing.landing`, `isUndergroundLanding`), which nothing is placed on.
- **Not:** a Tunnel entrance (horizontal/vertical only); a Stair (a Dungeon floor change); the Bat
  Belfry's entrances, which keep their fixed landings (`roomFeatures.isCaveEntranceLanding`).

### Gallery
- **Definition:** One of the Underground's four winding passages, from a Ramp's landing to the
  Hub. Mostly two cells wide, with bulges in places. Its core path is kept clear of anything
  solid, so every Ramp always reaches every other.
- **In code:** `layout.galleries[]` (`{side, cells, core}`), carved by a cheapest path over value
  noise (`windingPath`); glittering rocks and enemies keep off `core`.
- **Not:** a Drowned Warren Arm (flooded, ends in a pocket); a Dungeon corridor.

### Hub
- **Definition:** The rough chamber near the middle of the Underground's cave, where its four
  Galleries meet and its enemies rest.
- **In code:** `layout.hub` (`{center, cells}`); enemy placement clusters round `hub.center`.
- **Not:** the Drowned Warren's flooded hub (its surfacing point); REST (the safe hub of a run).

### Cave-in
- **Definition:** The red Underground's hazard. While the player is in the cave, the roof comes
  down near them every 9-15 seconds, and sooner after a loud event (a Bomb, a rolling rock
  striking stone, a hammer knocking a rock loose). For 0.8 s dust and pebbles fall on the 1-3
  cells about to collapse; then whatever stands there is hurt, the empty cells fill with
  **Cave-in Rubble** (`%`), and 1 or 2 rocks drop loose and roll off down the cave, where a blunt
  blow still turns them. The cave changes shape during the visit, but a cell fills only if every
  Ramp landing still reaches the Hub; otherwise a Cave Wall beside it gives way instead.
  Clearings, landings, the Hub's centre, the Cave Pool, the Sealed Alcove, the Troglodyte's nook
  and the pocket behind the Bombable rocks are never struck, and an opening never breaks into
  the Alcove or that pocket. Rubble is bombable, and a rolling rock breaks it too.
- **In code:** `CaveInSystem` (`src/systems/CaveInSystem.js`; `rumble()` is the loud-event hook,
  called from `detonateBomb`, the Bomb trap, and BoulderSystem's burst, strike and cave-wall
  bounce); the rubble is `cave_in_rubble` (`bombable`, `renderOnlyOnPlane: 1`); the loose rocks
  are `BoulderSystem.dropCaveRock`; the tell is the `caveInTells` Frame Pass; death cause
  `DEATH_CAUSES.caveIn`. All its state is the current room's.
- **Not:** Rockfall (the surface red-zone hazard, `_hasRockfall`, which excludes U), or a Barricade.

### Cave Pool
- **Definition:** The Underground's patch of shallow water (4-9 cells) on plane 1, in its
  largest side pocket or, one visit in four, the Hub. It is ordinary shallow water: a Bottle
  fills there, it wets whoever wades it, and it takes the water states (frozen, electrified).
  Nothing is placed on it, and the surface above gives no sign of it.
- **In code:** `layout.cavePool` (`{home: 'pocket' | 'hub', pocketIndex, cells, cellKeys}`,
  `buildCavePool` in `undergroundLayout.js`); `isCavePool(underground, col, row)`; stamped as `~`
  `typeId: 'water'` with `renderOnlyOnPlane: 1`. A Gallery's core never runs under it.
- **Not:** deep water (`deepWater`, no Sunken Glint here); the Cave River `≈` (the Sinkhole and
  Aquifer's decorative water, not wired into the water states); a Puddle left by rain.

### Charged Rock
- **Definition:** The yellow Underground's lightning source: one cave wall cell against the Cave
  Pool that holds its charge for good, blinking live. The water it touches is charged again each
  time the old charge there decays, so the pool beside it is a **Charged Pool**. If the pool lies
  out in the Hub and touches no wall, the rock stands on the floor beside it, off every Gallery's
  core.
- **In code:** `charged_rock` (`chargedRock: true`, `renderOnlyOnPlane: 1`); stood by
  `placeChargedRock` in `src/systems/undergroundCharge.js`, which sets `charged` with an endless
  `chargeTimer`; the re-seeding is `ElectricitySystem._seedFromChargedRocks`, part of its ambient
  scan.
- **Not:** the Ascent's Lightning Spire (struck by lightning, its charge runs out), or a
  `conductive` object (charged only while current reaches it).

### Charged Pool
- **Definition:** A Cave Pool kept electrified by the Charged Rock beside it, for as long as the
  rock stands: water that shocks whoever wades it and fills a Bottle as a Bottle of Electrified
  Water (`ε`). Yellow's U room also leaves 1-2 Empty Bottles in its side pockets, so the charge
  can be carried off and thrown: at the yellow Alcove Seal, at the shallow water lying under the
  Hub's resting enemies (shocking the pack where it stands), or up to a circuit Barricade's dead
  pole.
- **In code:** no object of its own: the Cave Pool's `~` water tiles, kept in `waterState
  'electrified'` by `ElectricitySystem._seedFromChargedRocks`; the bottles are
  `placeCaveBottles` and the Hub water `placeHubWater` (`undergroundCharge.js`; never under an
  electric-affinity enemy, which would charge it itself).
- **Not:** water electrified for a moment by a strike, a shock weapon or a thrown `ε`, which
  decays and stays out.

### Sealed Alcove
- **Definition:** The Underground's hidden chamber (5 cells or more), on plane 1 past the far wall
  of its deepest side pocket, shut off behind an Alcove Seal. It holds two Chests, one a Bomb and
  the other a Bomb or, one time in four, the Onyx Hammer, so what it teaches is what opens the
  Bombable rocks. Its deepest cell holds the secret vein, a red `⊙` the pickaxe mines for the
  Crystal Maul. Nothing else is placed inside, and the surface above gives no sign of it.
- **In code:** `layout.alcove` (`{pocketIndex, seal, mouth, cells, cellKeys, sealKeys}`,
  `buildSealedAlcove` in `undergroundLayout.js`); `isSealedAlcove(underground, col, row)` (cells
  and seal); filled by `placeSealedAlcove` (`undergroundAlcove.js`), the vein being the `'@'`
  Background Object drawn as `⊙`. The layout check fails any visit where the Alcove can be
  reached, even diagonally, with its seal standing.
- **Not:** the `ALCOVE` Dungeon floor pattern; the Shopkeeper's alcove; a Cavern (behind a
  Bombable rock, in the surface rooms); a Vault.

### Troglodyte
- **Definition:** The Underground's cave dweller, a neutral NPC (`&`, earth brown) who sits in a
  side pocket of his own on plane 1, or at the Hub's edge when no pocket is free. He trades
  food for hints: Feed thrown or dropped within his reach is eaten, and each meal buys one hint,
  drawn at random and not repeated until all have been told. The hints teach what the world
  never explains: Bombs, the Onyx Hammer, rolling rocks, Moss, feeding animals, trapping
  animals, hunting where it snows. Unfed, he says only that he is hungry. Fed with the player
  near, he tells the hint at once; otherwise SPACE beside him tells it, and keeps telling it
  until he eats again.
- **In code:** `src/entities/Troglodyte.js` (a `NeutralCharacter`, `plane = PLANE_TUNNEL`); the
  lines are `TROGLODYTE_HINTS` / `TROGLODYTE_HUNGRY_LINE` (`src/data/troglodyteHints.js`); his
  nook is `layout.nook` (`{pocketIndex, home, cellKeys}`, `buildTroglodyteNook`),
  `isTroglodyteNook(underground, col, row)`, kept clear of rocks and enemies; placed as
  `room.troglodyte` (`placeTroglodyte`, `undergroundFinds.js`) and seated by
  `spawnRoomNeutralCharacters`. What he has told lives on the instance, so each U room's
  Troglodyte starts over.
- **Not:** an enemy; a Companion; the Miner (`k`, an enemy); a shop (nothing is sold).

### Alcove Seal
- **Definition:** The 1-3 cells of cave wall that shut the Sealed Alcove. It looks like the wall
  around it, a shade lighter, and only the pickaxe breaks it (an explosive shot or spell does
  too, as it does any glittering rock; a Bomb does not). In red it is a redder stone that
  neither the pickaxe nor a Bomb touches: a plain rolling rock bounces off it, and only an
  empowered rock (one a hammer has struck) brings it down, the whole seal at once. The rocks a
  Cave-in drops are the ammunition. In yellow it is a dull stone with dead metal in it, broken
  only by current arriving: a shock weapon's hit, a charged body against it, or electrified water
  touching it (a Bottle of Electrified Water from the Charged Pool, thrown at it). It too goes
  all at once. In cyan it is the Green seal, but mining it is heard: every pickaxe blow on it
  leaves the Ice Golem a memory mark there. In every zone the pocket floor just before the seal
  is kept clear.
- **In code:** the `alcove_seal` Background Object variant (`GameConfig.js`, char `}`,
  `glitteringRock` with no `minHammerLevel`, `renderOnlyOnPlane: 1`), placed on `alcove.seal`;
  red's is `alcove_seal_red` (`breaksToEmpoweredRock`, `BoulderSystem._breakEmpoweredSeal`);
  yellow's is `alcove_seal_yellow` (`breaksToCurrent`, `conductivity: 'metal'`, broken by
  `ElectricitySystem._breakToCurrent` when `currentReaches` it or `receiveCurrent` is handed it),
  chosen by `SEAL_BY_ZONE` in `undergroundAlcove.js`. The kept-clear cell is `alcove.front`
  (`isAlcoveFront`).
- **Not:** a Bombable rock; a Lock Block; the Pyramid's seal.

### Headland
- **Definition:** The rocky point an Ocean (`O`) Room's coast pushes out into the sea, in the
  north or south third (rolled per Room; the Cove takes the other). An unbroken rampart of
  boulders lines its sea edge, doubled at the tip, and its tip drops straight to deep water, so
  it has no beach. A Shore Fisherman stands on its tip; 1–2 Tide Pools lie among its rocks.
- **In code:** `generateOceanShape` (`headland`, per-row `headlandBy`) and `dressHeadland` in
  `oceanShape.js`; stored on `room.oceanShape` (`headlandRow`, `fishingSpots`).
- **Not:** the Reef (the sea stacks beyond the tip, out in the water); a Ridge (the `R` Room's
  ravine).

### Cove
- **Definition:** The stretch of an Ocean Room's coast bitten back into the land, in the third
  opposite the Headland: sheltered, with the widest beach, wide shelving shallows, a doubled
  Wrack Line and Dune Grass behind it. The Flippers' Push Rock lies on its beach.
- **In code:** `generateOceanShape` (`cove`, per-row `coveBy`) in `oceanShape.js`;
  `room.oceanShape.flipperCells`.
- **Not:** a Lake shore; the beach in general (the Cove is one part of it).

### Reef
- **Definition:** The 2–3 sea stacks (boulders standing in deep water) that run on diagonally from
  the Headland's tip out into an Ocean Room's sea, a gap of water between each: the point carried
  on under the sea. In a cyan Ocean the Low Tide's Sandbar runs along it to the Chest beyond its
  last stack.
- **In code:** `placeReef` in `oceanShape.js`; the stacks' cells on `room.oceanShape.reef`,
  the Headland's end first.
- **Not:** the Headland's rampart (boulders on land).

### Tide Pool
- **Definition:** A single cell of shallow water caught among the Headland's rocks, 1–2 per Ocean
  Room, never on its edge.
- **In code:** `dressHeadland` in `oceanShape.js` (shallow `~`).
- **Not:** a Pond or a puddle (a Room's own puddles near the beach are cleared by the Ocean).

### Wrack Line
- **Definition:** The high-tide mark on an Ocean Room's beach: a broken line of Seaweed with
  Driftwood caught in it, partway up the sand, with a second strand above it in the Cove.
- **In code:** `layWrackLine` in `oceanShape.js`; `isBeachCell` treats its props as sand that
  other features may build over.
- **Not:** a wall or barrier (its props are not solid).

### Seaweed
- **Definition:** The Wrack Line's dark green strands (`⸗`) left on the sand by the tide.
- **In code:** `SEAWEED` in `oceanShape.js`, a `yard_prop` Background Object, not solid.
- **Not:** Reeds (they grow; Seaweed is washed up); an ingredient.

### Driftwood
- **Definition:** Pale wood (`⸺`) caught in the Wrack Line, about one strand in five.
- **In code:** `DRIFTWOOD` in `oceanShape.js`, a `yard_prop` Background Object, not solid.
- **Not:** a Stick or a log; nothing harvests from it.

### Dune Grass
- **Definition:** Sandy-gold grass growing in 2–3 patches behind the Cove's beach, where the wind
  piles the sand, grown the way Tall Grass swaths grow.
- **In code:** `growDunes` in `oceanShape.js` through `growGrassPatch` (`grassPatch.js`), named
  `DUNE_GRASS_NAME`.
- **Not:** Tall Grass in general (Dune Grass is its Ocean colouring and placement); Reeds.

### Sea Urchin
- **Definition:** Two things share the name. On a yellow Ocean's beach, a spiny Background Object
  (`✳`) on the wet sand at the waterline, about 8 a Room. Its spines hurt whatever touches it. A
  storm bolt landing near it, or charged sea beside it, charges it; a charged urchin zaps on
  contact instead, and only a charged one breaks when hit, dropping a loose Sea Urchin (`V`), a
  one-shot consumable that keeps the charge and stacks in one quick slot. The next hit the player survives sets it off,
  stunning and hurting every enemy close by, and one is spent.
- **In code:** Background Object `'✳'` (`GameConfig.js`, `breaksWhenCharged`, `spines`), laid by
  `seedOceanStorm` and pricked/charged in `OceanSystem._updateStorm`; charge through
  `StormAscentSystem.charge`/`chargeAround`; item `'V'` (`items.js`, effect `urchinShock` in
  `ConsumableTriggerSystem`/`ConsumableWindupEffects`); death cause `urchin`.
- **Not:** Tall Grass or other brush (an urchin is brush that hurts); a Storm Ascent charged rock
  (the same charge, but only an urchin breaks off a carryable piece).

### Tidal Wave
- **Definition:** The red Ocean's weather, over and over while the player is in the Room. The
  **Ebb**: the sea pulls back, baring the shore to wet sand, and the waves fall silent, the only
  warning. The **Surge**: a wave runs the width of the Room from the east, the bared sand filling
  back in as it reaches it, carrying whatever it catches west and slamming it into the first rock
  or wall (2 damage), and leaving the land and the shallows under deep water. The **Backwash**:
  the flood drains back to the sea along a ragged edge, pulling whatever stands in it east, out
  across the shallows to the deep sea, faster than the edge drains; the deep water drowns
  on the ordinary clock. The few cells in the lee of a rock or wall are never reached. Lava in a
  red Ocean is already obsidian.
- **In code:** `oceanTide.js` (`seedOceanTide`, `updateOceanTide`, phases `calm`/`ebb`/`surge`/
  `backwash`), state `room.oceanTide`, ticked by `OceanSystem`; crest drawn by the `tidalWave`
  Frame Pass (`TidalWaveDraw.js`); death cause `tidalWave`; lava quenched in
  `resolveLavaHazards`.
- **Not:** the Low Tide (the cyan Ocean's sea going out, which asks for waiting and never
  attacks); a Current (the Aquifer's push).

### Low Tide
- **Definition:** The cyan Ocean's secret. A player who stands on one cell for 7s watches the sea
  go out over 5s: the shallows bare to wet sand, then a Sandbar rises from the land along the
  Reef to a Chest lying under the deep past the last sea stack, bared last of all. The waves fall silent. After
  18s the waves come back, then the sea, outermost first, so a player still at the Chest swims
  home through deep water. Waiting again brings it again. At high tide the Chest is a Sunken Glint,
  so a swimmer wearing Goggles can also see it and bring up what it holds. The Chest holds one crafted item from
  the ice pool.
- **In code:** `oceanLowTide.js` (`seedOceanLowTide`, `updateOceanLowTide`, phases `high`/
  `ebbing`/`low`/`flooding`), state `room.oceanLowTide`, ticked by `OceanSystem`; the Chest is
  the `sunkenChest` flag on a glinting deep tile, and a `⊞` with `chestContents` while bared. Ocean Rooms carry no `huntableGame`, so no Hunt competes for the
  stillness.
- **Not:** the Tidal Wave's Ebb (a warning, not a reward); a Hunt (also stillness-triggered, but
  not in an Ocean).

### Sandbar
- **Definition:** The ridge of wet sand the Low Tide bares from the land to the Chest, hugging the
  Reef's stacks, one or two cells wide. It goes back under deep water when the tide returns.
- **In code:** `sandbarPath` in `oceanLowTide.js`; its cells live in `room.oceanLowTide.cells`
  with the shallows.
- **Not:** the beach (always dry); a bridge or path object.

### Wreckage
- **Definition:** A ship's ribs and planks (`╪` `╧`) thrown up on a green Ocean's Wrack Line in the
  middle rows: the wreck whose hull lies out east as the Sunken Ship. Ground, not an obstacle;
  the Pearl pedestal can rise through it.
- **In code:** `WRECKAGE` and `wreckAshore` in `oceanShape.js`; a `yard_prop` Background Object named
  `'Wreckage'`, counted by `isBeachCell`.
- **Not:** Driftwood (any zone's loose wood on the Wrack Line); the Sunken Ship itself.

### Message in a Bottle
- **Definition:** A bottle (`δ`) washed up beside the Wreckage in about half of green Oceans. SPACE
  beside it unrolls a map with no words: this coast, the Pearl on its pedestal, dots east through
  the wall, and a ship past it. It stays where it lies and can be read again.
- **In code:** the `messageBottle` flag on a `yard_prop` Background Object; `MessageBottle` in
  `oceanBottle.js` (a PauseSystem modal, owned by `OceanSystem`); drawn by
  `rendering/ui/BottleMapOverlay.js`.
- **Not:** an Empty Bottle (`B`) or anything in the Bottles store; it is never picked up.

### Sunken Glint
- **Definition:** A twinkle out on the deep water of a green-Zone Ocean (`O`) Room, the same
  "something is hidden here" sparkle that loot in tall grass gives off. Reaching it means
  swimming deep enough to risk drowning. What it hides (a coin 80% of the time, otherwise a sea
  find: Pearl Shard) is rolled when the glint is seeded, and only shows, as a
  darkened glyph in place of the twinkle, through Goggles. Only with Goggles equipped does
  SPACE in range bring it up; without them the glint can't be collected. Every
  green Ocean Room holds 1–2, in the outer half of the deep band. A discovered glint is spent.
  The Sunken Ship's hold holds seven more, one of them the Slow Glint. In a cyan Ocean the Low
  Tide's Chest is one too: Goggles show the Chest, not its contents, and no fishing line lifts it.
- **In code:** `SunkenGlintSystem` (`seedSunkenGlints` from `generateOceanTerrain`, both it and
  SunkenShipSystem flag tiles through `flagSunkenGlints`; `handleSpacePress` from the EXPLORE and
  EXPLORE SPACE dispatch, gated by `wearsGoggles`); flag `BackgroundObject.sunkenGlint` on a
  deep `~` tile, contents `BackgroundObject.sunkenContents`; drawn by `drawSunkenGlints`
  (SparkleEffects) at `GRASS_SPARKLE_SPEED`, or as the darkened contents glyph under Goggles.
- **Not:** a Glittering Rock (a harvestable rock that advertises itself at double sparkle speed);
  loot hidden in tall grass (a real dropped entity, concealed by the grass rather than by water);
  fishing (a catch from the Fisherman's rod, not a fixed spot).

### Sunken Ship
- **Definition:** The neutral Room behind the Pearl pedestal's east exit in a green Ocean (`O`)
  Room. A strip of beach on the west wall, then deep sea, with a wreck listing in the middle. The
  sea drowns anyone without Flippers; the Room supplies none (they lie under the Ocean's Push
  Rock). The flooded hold holds seven Sunken Glints, one of them the Slow Glint. The Room is
  rebuilt on every entry, but what the run did there (glints spent, south open) holds for the
  run. The secret south leads down into the Sunken Hold.
- **In code:** neutral script `sunkenShip` (`neutralRooms.js`), laid out and ticked by
  `SunkenShipSystem` (`build`, `update` from `NeutralRoomSystem.updateScriptedRoom`); `room.isSunkenShip`; hull
  pieces are the `ship_hull` Background Object variant; run record `game.sunkenShip` (Reset
  Registry, run scope). Reached through PearlSystem's `neutralScript: 'sunkenShip'` exit.
- **Not:** the retired blue Zone (Tidefall), which this Room replaces as what lies past the
  Pearl pedestal; a Zone (it has no depth and no exits deeper).

### Slow Glint
- **Definition:** The one Sunken Glint in the Sunken Ship's hold that blinks five times less
  often than the others (same visible window, a cycle five times as long). It hides no find,
  so it keeps blinking even through Goggles (which are still needed to discover it).
  Discovering it opens the ship's secret south exit, with a shockwave and no message.
- **In code:** `BackgroundObject.slowGlint` (set by `SunkenShipSystem._placeGlints`); drawn with
  `SLOW_GLINT_CYCLE` (SparkleEffects); `SunkenShipSystem.update` opens `room.exits.south` when its
  flag clears.
- **Not:** a separate entity or object kind (it is a Sunken Glint with one more flag).

### Sunken Hold
- **Definition:** The Sunken Ship's Inner Room, through the secret south the Slow Glint opens: the
  flooded underside of the wreck. Every cell is deep water and the Room is near-totally dark — the
  player sees about a cell around themself, five with a Lantern, and a Torch gives no light. SPACE
  only swings and picks up; nothing in the Room can be interacted with. Its north exit climbs back
  into the Sunken Ship.
- **In code:** neutral script `sunkenHold` (`neutralRooms.js`), laid out by
  `SunkenShipSystem.buildHold`; `room.isSunkenHold`, `room.underwater` (read by
  `torchLight.underwaterFogRadius`), `room.interactionsOff` (ground pickup and Sunken Glints refuse SPACE).
- **Not:** the ship's hold — the flooded inside of the hull in the Sunken Ship itself, where the
  glints lie; an Interior (the Sunken Ship is not frozen behind it — it is rebuilt on return).

### Sea Serpent
- **Definition:** The Sunken Hold's twin hidden boss — two of them, the red zone's Centipede
  miniboss carried underwater. Each is a head (`S`) and a tail of ten segments (`o`). They circle
  the Hold on opposite sides of one slowly wandering, breathing orbit in a long, readable sway, and
  every few seconds one stops, shivers and brightens for over a second (Anticipate), then dashes straight along the line it locked onto the
  player (Strike) and eases back onto its orbit (Recover); the two never strike together. The tail
  drags behind the head on a distance constraint, swinging rather than tracing the head's path. Any
  segment can be struck, and every blow spends the serpent's one HP pool (one HP bar per serpent,
  over its head); one swing across several segments lands once. Touching any part hurts. Both dead → the Moon Pearl, and they stay dead for the Run.
- **In code:** `SeaSerpentSystem` (`room.seaSerpents`, States `orbit`/`anticipate`/`strike`/
  `recover`, `spawnPair` from `SunkenShipSystem.buildHold`, `handleUnitHit`); `SeaSerpentUnit`
  (`isSeaSerpentUnit`, `isHead`, `serpentId`) in `room.enemies`; `game.sunkenShip.serpentsSlain`;
  bars drawn by `drawSeaSerpentHealthBars` (`SeaSerpentHealthBars.js`).
- **Not:** the Sea Snake (`s`, the green Ocean template's ordinary enemy); a Boss (no boss loot — the Moon Pearl is the whole reward).

### Moon Pearl
- **Definition:** The key item the two Sea Serpents leave in the Sunken Hold. Held, never equipped
  or spent. A Moon Pearl left on the floor is put back on the next visit until it is picked up.
- **In code:** `ITEMS['☾']` (`ITEM_TYPES.KEY`), placed by `SeaSerpentSystem._placeMoonPearl`;
  `game.sunkenShip.moonPearlTaken`.
- **Not:** the Pearl (`●`) that opens the Sunken Ship at the O room pedestal.

### Inner Room
- **Definition:** A neutral Room reached from inside another neutral Room rather than from
  EXPLORE or REST. Stepping in and out of it never touches the Room saved on the way into the outer
  Room, so the outer Room's own return exit still leads where it did. The outer Room is rebuilt
  from its script on the way back, like any neutral Room on entry.
- **In code:** the outer Room declares `room.innerExits = { <edge>: '<script>' }`;
  `NeutralRoomSystem.innerExitAt` / `enterInnerRoom` / `returnToOuterRoom`, dispatched from
  `NeutralRoomSystem.handleExits`; the inner Room carries `room.outerRoom = { scriptName, entryDirection }`;
  `transitionToNeutralRoom(..., { inner: true })` skips the `savedExploreState` save.
- **Not:** an Interior (no PiP, no frozen surface); the `savedExploreState.returnTo` handshake
  (which drops the saved Room for a fresh one in another Zone).

### Plane
- **Definition:** Which layer of a **live** Room an entity is on — surface (0) or tunnel/cave
  (1). A Plane swap keeps the other plane simulating, because combat spans the layers (T-room
  tunnel, U-room cave, Sinkhole cave). Plane
  membership decides combat, vision, pickup, and collision eligibility.
- **In code:** `PlaneSystem` (`PLANE_SURFACE` / `PLANE_TUNNEL`,
  `inSamePlane`, `objectOnPlane`); route new combat/vision/pickup/collision checks through it.
- **Not:** an Interior (there the surface is frozen and the layer owns the frame); ad-hoc
  per-frame guards (the layer-leak anti-pattern — bug #107).
### Frame Owner
- **Definition:** The one space that owns the frame on a given tick, meaning the place the player
  currently is: the surface Room, a Floor's PiP, the Maze's PiP, or REST. There is exactly
  one each frame. A scripted Room is a surface Room like any other. A Frame Owner tells you who draws the frame. A Plane tells you which layer of a
  live Room an entity is on, and Planes can share one owner's frame.
- **In code:** `FRAME_OWNERS` (`'surface' | 'floor' | 'maze' | 'rest'`),
  `resolveFrameOwner(game)` and `ownsFrame(game, owner, reason)` in
  `src/rendering/framePasses.js`. The resolver mirrors InteriorOverlay's dispatch.
- **Not:** a Plane; a Game State (EXPLORE has two to three owners); "scene"; the `!playerInInterior`
  gate it replaces.
### Frame Pass
- **Definition:** A shared draw pass for something that can appear wherever the player is (loot,
  projectiles, particles, the player glyph and its overlays). Every pass declares every Frame
  Owner: it either draws there or gives a written reason why it doesn't. A missing scenario is
  then a load-time error, not a silent gap.
- **In code:** `FRAME_PASSES` (grouped by `FRAME_LAYERS`: ground / combat / player / indicators)
  and `drawFramePasses(rc, game, owner, layer)` in `src/rendering/framePasses.js`.
  `npm run check:frames` (`tools/check-frame-passes.js`) enforces the registry as the only path.
- **Not:** owner content (the scenery of one owner only, such as surface enemies or the Maze
  ghosts, which gate with `ownsFrame`); a hand-kept per-renderer call list (the #376/#385 shape).
### Room
- **Definition:** One procedurally generated surface space in EXPLORE. Has a type
  from the room-type registry.
- **In code:** `ROOM_TYPES` in `GameConfig.js`; `RoomGenerator`; `game.currentRoom`. Combat
  spawns route through `game.activeRoom` / `_activeBackgroundObjects()`, never raw
  `currentRoom.backgroundObjects`.
- **Not:** "Interior", "Floor", "Zone".

### North (N)
- **Definition:** The exit letter `N`, a Room named for a direction it does not face. The Compass
  Rose's red herring: one of the four letters its cycle ring turns the north letter through (it
  never becomes `R`), and what an `R` reads on any side but north. Never rolled (weight 0). Its
  Room is undesigned and borrows the Crossroads (`X`) layout, without X's crow flock.
- **In code:** `EXIT_LETTERS.N` (`src/data/exitLetters.js`); `LETTER_TEMPLATES.N`, spread from
  `LETTER_TEMPLATES.X` (`src/data/letterTemplates.js`).
- **Not:** the north exit itself (that is a direction, written lowercase `north` in exit code); the
  Ridge (`R`), which is what the north exit leads toward.

### Ridge (R)
- **Definition:** The exit letter `R` and its Room, a ravine crossed by a bridge the player pays
  an errand to build; the bridge's far side, the Ridge's own north, climbs into the gray zone.
  `R` is always north and always reads Gray: the letter is drawn gray wherever it shows. A Ridge
  may stand on any north of a north streak, so the third north can carry its bridge to the Three
  Room instead. It is refused only where a pre-boss or pre-miniboss gate would overwrite its north
  with a forced `B` (#284).
- **In code:** `EXIT_LETTERS.R`; `ROOM_TYPES.RIDGE`; `RidgeSystem` (the bridge, the gray north's
  `forceZone`); the gray letter in `ExitLetters.js`; the refusals in `ExitSystem._slotRefuses`.
  The `R` exit's own `color` stays the zone it is in. Only its signage is gray, because
  `recordExit` counts that color toward the color streaks.
- **Not:** the Ridge's north exit (that is the gray-colored crossing itself); North (`N`).

### Compass Rose
- **Definition:** The green P (Puzzle) Room, and the Compass's source. Two stone circles and a
  diamond around the room's center, each with one gap. A lean on a ring stone off its cardinal line
  turns that ring a quarter (the lean's torque picks the direction), and the player walks the turn
  with it. Each settled turn rewrites the letters of the room's own exits; their colors stay as
  rolled. The circles are plain stone: what they hold shows only on the exits. The **outer**
  (letter) circle sets which letter each exit shows and is solved with `S` south, the side that
  never shows a letter. The **middle** (cycle) circle gives every letter but `S` four letters to
  cycle through, and each turn changes all of them at once. The letter opposite `S` cycles `R` (the
  solve), its rolled letter, `N` (North, the red herring: it never becomes `R`) and one more; `R`
  reads `N` anywhere but north. The **inner** (symbol) diamond is the only ring with glyphs: its
  corners hold each direction's meaning, north `▲` the pyramid (Ridge, toward Gray), east `~` the
  sea (Ocean), south `❀` the flower (REST), west `◫` the open book (Canon, its meaning still open).
  It is solved when every symbol faces its own way. With all three rings solved, the rings stop,
  every stone turns yellow, and the Compass `⌖` lies at the center. No enemies, and the exits never
  close. P is green-only.
- **In code:** `PUZZLES.green` (`type: 'compass_rose'`) in `src/data/puzzles.js`; `PuzzleSystem`
  (`_generateCompassRose`, `_updateCompassRose`, `_writeCompassExits`), with state on
  `room.puzzle`. It reads leans through `pushDirection` (`PushRock.js`) and rewrites exits through
  `mutateExitLetter` with source `'compass_rose'`. P's green-only gate is its `zoneBoosts` in
  `src/data/exitLetters.js`.
- **Not:** the Compass itself (the item `⌖` it grants); a Push Rock (a ring stone never leaves
  its ring); the dungeon Puzzle Rooms (`PUZZLE_ROOM_TEMPLATES`); the retired Listening Stones and
  Three Conductors that P used to hold.

### Fortune Dagger
- **Definition:** The Dagger `↥` that a green-zone Well gives back for a Lucky Coin (`★`), and
  green's Justice item in the Legend of Three. While held in the quick slots it carries the luck
  blessing a raw coin in a green Well grants (more and extra drops, lucky exit weighting), and it
  raises every kill's Coin chance from 10% to 25%. It is a weapon, as every Justice item is.
- **In code:** `ITEMS['↥']` (`luckBlessing: true`, `coinDropChance`) in `src/data/items.js`;
  `hasLuckBlessing` / `coinDropChance` in `src/systems/luck.js`, read by `LootSystem` and
  `ExitSystem`; given by `WellSystem._completeRitual`.
- **Not:** the Lucky Coin (the full-power passive it is traded for); the well's raw-coin blessing
  (`player.luckBlessed`, a run flag that needs nothing held).

### Overheal
- **Definition:** HP standing above max HP. Only a heal that carries an Overheal cap makes it:
  the Sandwich, eaten at or near full HP, keeps what would spill over, up to +5 above max. A hit
  takes Overheal first and it never grows back; an ordinary heal can't add to it or take it away.
- **In code:** `player.overhealHp`. Granted by `overheal()` in `ConsumableTriggerSystem` for a heal
  item whose data has `overheal: <cap>`. `Player.heal` caps at `maxHp + overhealHp`, and
  `EquipmentEffectsSystem` shrinks it every frame to the HP still above max.
- **Not:** a max-HP bonus (hearts, fountain blessing, Boss kills raise `maxHp` itself); not a
  shield or a second HP bar. The HP readout just shows the higher number.

### Passive Indicator
- **Definition:** The floating word unique to one passive item, shown over the player each time
  that passive acts. No two passives share one. The Compass's is `!`, with every beep.
- **In code:** `passiveIndicator` on the item's `ITEMS` entry, drawn with
  `combatSystem.createDamageNumber` (Compass: `CompassSystem.announceFind`).
- **Not:** an Armor Flavor word (said once, on equip, for an armor family); a pickup message;
  narrator text.

### Wings
- **Definition:** A slot-holding passive (`∞`, Wing + Wing) that dodges the first damage that
  would land in each room. A hit already stopped by a dodge roll, a Guard or an immunity does not
  spend it. Its Passive Indicator is `FLUTTER`.
- **In code:** `ITEMS['∞']` (`roomDodge`, `passiveIndicator`) in `src/data/items.js`, projected to
  `player.wingsDodge` by `EquipmentEffectsSystem`; `PlayerDamageSystem.applyDamage` spends it
  (`player.wingsDodgeSpent`, room-scoped); `WingsSystem.update` floats the word.
- **Not:** a Wing (`w`, the raw ingredient); Floating Boots (crafted from Wings, they cross liquid).

### Enemy
- **Definition:** Any autonomous hostile actor. Behaviors are composed, not subclassed.
- **In code:** `Enemy` base in `src/entities/`; data in `src/data/enemies.js`.
- **Not:** "foe", "hostile", "mob", "monster", "NPC" (an NPC is non-hostile and distinct).

### Motif
- **Definition:** An Enemy type's own 2- or 4-bar musical phrase. It loops over the music while
  the camera is zoomed in and an Enemy of that type is in the zoomed frame, and it cuts the
  moment the last one leaves the frame or the zoom releases. A Motif comes in at the next bar
  line, in phase with the music (at the music's bar 3, a 4-bar Motif enters at its own bar 3).
  Several types in frame layer their Motifs.
- **In code:** `motif: { name, bars }` on an `ENEMIES` entry → bounce at
  `public/assets/audio/motif-<name>.mp3`. `bars` is authored, not read from the bounce: only
  that many bars ever play, so a 2-bar Motif bounced as 4 bars repeats twice per 4-bar phrase
  and its bars 3–4 are never heard. `EnemyMotifSystem`
  decides which Motifs are wanted each frame; `AudioSystem.startMotif`/`stopMotif`/`tickMotifs`
  play them on the music clock (`_musicPass`).
- **Not:** an SFX (a one-shot `data.sfx` cue), and not a Beat (the combat term).

### Enemy State
- **Definition:** The AI State spine — a single closed, named set of behavioral States
  (Dormant, Alert, Approach, Anticipate, Strike, Recover, Search, Withdraw, Flee, Lookback,
  Use Trap) that every Enemy walks, one State current at a time. An Enemy declares only the
  States it uses; an
  undeclared State is **skipped**, not an error — the runner walks a fallback chain forward until
  it reaches one the Enemy does declare. Movement archetypes (`chaser`/`keeper`/`kiter`/`jumper`/
  `ambusher`) are not Enemy States — they are an authoring preset that expands into a default
  `states` block naming a movement verb (`close`/`hold`/`orbit`/`back`/`still`/`wander`) per
  State, so the archetype survives only as shorthand, not as a behavior of its own. `flee` and
  `dance` are verbs in that same vocabulary, but State-only — no movement archetype defaults to
  them, so they only appear where an Enemy's own `states` block names them.
- **In code:** `EnemyStateMachine` (`src/entities/EnemyStateMachine.js`) is the runner; `STATES`
  maps ids to the files in `src/entities/enemyStates/`; `FALLBACK` is the skip-forward chain.
  An Enemy's declared block is `data.states`, defaulted from `movementStyle`/`movementConfig`
  by `stateDefaults.js#defaultStates` when absent. Live behind `SPINE.enabled`; parity with the
  legacy ladder it replaces is certified by `tools/debug/fsm-parity.mjs`.
- **Not:** Game State (the top-level game mode — REST/EXPLORE; unrelated concept despite
  the shared word); a free-form per-enemy state graph (explicitly rejected — the named set is
  closed, and extending it is authorial, never data-only); a Mechanic (composable behavior
  layered on top of whichever State is current, not a State itself).

### Dormant
- **Definition:** Asleep until something wakes it — damage, or the target coming within a wake
  radius. The one State an interrupt (stun, freeze, knockback, etc.) does not knock an Enemy
  out of, so a stunned ambusher stays asleep instead of the interrupt destroying the ambush.
- **In code:** `src/entities/enemyStates/dormant.js`; wake condition is
  `data.states.dormant.wake` (`onDamage`, `radius`); declared by default only by the `ambusher`
  movement-style preset, and per instance by an Asleep Enemy. `Enemy.takeDamage` reports a hit
  through `EnemyStateMachine.noteDamage()` (`machine.wounded`, cleared each frame). Two more
  wake options: `onMotion` (px/s) lets only a target moving at least that fast wake it inside the
  radius, so one standing still goes unnoticed; `onMark` wakes it into Search when mining heard
  leaves it a memory mark (`miningMark.js` → `EnemyStateMachine.noteMark()`, `machine.marked`).
  Both are the Ice Golem's.
- **Not:** the REST Game State (unrelated); the Sniper's private `hidden` sub-state or the
  Flock's `perch` (candidates to fold in later, not yet migrated).

### Asleep
- **Definition:** An Enemy that spawned Dormant by chance, not by design: an uncommon roll
  (8%) for ordinary random spawns in rooms and on Dungeon floors. It breathes Z's (a small `z`
  that drifts up and aside and grows as it fades), wakes when struck or when the player comes
  within 2.5 cells, and wakes plain (no ambush burst or rage). A hidden Cyan Rogue passes
  unheard. Until it wakes it counts as undetected, so stealth crits and backstabs land.
- **In code:** `src/entities/enemySleep.js` (`rollAsleep`, `SLEEP_CHANCE`, `ASLEEP_DORMANT`) →
  `EnemyStateMachine.fallAsleep()`, which copies a Dormant config (`asleep: true`) onto the one
  machine; the Z's come from `enemyStates/dormant.js` via `createDamageNumber`'s `driftX`/`growTo`.
  Rolled in `RoomGenerator`'s random spawn loop and `DungeonFloorGenerator._spawnEnemies`; never for
  bosses, flocks, phalanxes, set pieces, or an Enemy that already declares Dormant.
- **Not:** the `sleep` Status Effect (Drowse Oil, the Sleep spell, the Sleep Bomb), which an awake
  Enemy is put into and which shows Pips, not Z's; an ambusher's Dormant (by design, wakes enraged).

### Alert
- **Definition:** Aware the target may be nearby but not committed to engaging it — the
  "listening" half of what the legacy `'idle'` state id conflated with "wandering." Holds
  position if the target is within aggro range but undetected; wanders otherwise. Exits toward
  Approach on sight inside aggro range, or toward Search two ways: on sight from the band
  between aggro range and vision length (noticed, not engaged), and on proximity-only detection
  by an Enemy that has never seen the target. An Alert authored `listen: false` never holds: it
  wanders even with the target in range (the Phalanx, so a member that rolled wander wanders).
  A spawn may give one Enemy a longer first Alert (`enemy.alertDuration`, double-seconds), which
  holds every exit shut until it runs out and is cleared when that Alert ends (Giant Slime split
  children hold off the player for 3 seconds).
- **In code:** `src/entities/enemyStates/alert.js`; must be declared by every Enemy — it is the
  only State Approach can hand back to when the target leaves aggro range.
- **Not:** the legacy `'idle'` state id, which this and Approach's holding behavior jointly
  replace; Dormant (nothing wakes an Enemy toward Alert — waking is Dormant's own transition).

### Approach
- **Definition:** Closing on, holding a preferred band from, or orbiting the target — whichever
  movement verb (`close`/`hold`/`orbit`) the Enemy's data names. The State every movement
  archetype used to be a property of; now the archetype is only which verb Approach defaults to.
  `dance` is the one Approach verb no archetype defaults to: closes like `close` until within
  attack range, then steps side to side across the target's line, flipping every
  `movementConfig.danceStep` seconds, until the attack comes off cooldown (the Duelist).
  `dance` and `orbit` fill the attack cooldown, so Recover hands back to them at its own
  `duration` rather than holding through the cooldown.
  Losing sight with a mark, Approach goes to Search; `searchChance` below 1 makes that a roll,
  and a failed roll drops the mark and goes back to Alert (wander) instead.
- **In code:** `src/entities/enemyStates/approach.js`; verb comes from
  `data.states.approach.movement`, defaulted per archetype by `stateDefaults.js#APPROACH_VERB`.
  Commits to Anticipate (or straight to Strike, if Anticipate is undeclared) once in range and
  off cooldown.
- **Not:** a movement archetype itself — `chaser`/`keeper`/`kiter`/`jumper`/`ambusher` are
  presets that configure Approach, not States of their own.

### Anticipate
- **Definition:** A visible hesitation before committing to Strike — the tell. Undeclared by
  default, so an un-re-authored Enemy skips straight to Strike, unchanged from today's
  behavior. Not committed by default, so the hesitation is punishable unless an Enemy
  explicitly authors otherwise.
- **In code:** `src/entities/enemyStates/anticipate.js`; `data.states.anticipate.tell` names
  the visual cue, `breakIf` lets the tell be aborted, `requirePack` gates it on packmate
  readiness (the Frost Wolf's use case).
- **Not:** `attackWindup` / the Windup phase of Weapon Timing — that is Strike's own opening
  beat, not a separate hesitation before Strike begins. Conflating the two would change
  behavior across the whole roster.

### Decision Frame
- **Definition:** The one frame per `decisionInterval` on which an Enemy may decide something:
  notice or lose a target, or commit to an attack, a spawn or a buff. It is the Enemy's
  reaction time. Only one thing is decided per frame, and while an attack is underway the clock
  holds at a full interval, so the next attack is decided no sooner than one interval after the
  last one ends; no attack chains straight into another. Each packmate decides on its own frame.
- **In code:** `src/entities/enemyDecision.js` — `tickDecision` (top of `Enemy.update`),
  `commitAttack` (every attack/spawn/buff commit site), `attackUnderway`; perception reads
  `ctx.decisionFrame` in the State spine. `data.decisionInterval` (double-seconds, default 0.5).
- **Not:** Reaction Time (the Act 2 Mist Battle bodies' perception lag); an attack's windup or
  cooldown, which still run on their own timers after the commit; Anticipate, the visible tell
  after a commit.

### Patience
- **Definition:** How long a kiter will circle with its attack ready before it commits anyway.
  It runs down only while the attack is off cooldown and nothing is underway, and refills the
  moment any attack (a Strike, a leap, any committed mechanic) starts. When it runs out the
  kiter dives in even if it never dives otherwise, so keeping a kiter at bay never stops it
  attacking.
- **In code:** `moveKiter` in `src/entities/enemyMovement.js`; `enemy.patienceTimer`,
  `movementConfig.patience` (double-seconds, default 6.0 = 3s).
- **Not:** a Decision Frame (`decisionTimer`/`decisionInterval`, the reaction-time beat on
  which any commit happens); Anticipate (the tell after a commit); a State.

### Falter
- **Definition:** A chance beat, rolled on an Enemy's decision frames while it is in Approach
  or Flee, during which it stands still and will not commit to Anticipate/Strike (or a
  cornered bite). It puts natural pauses into an approach or a flight. Every Enemy has it by
  default except bosses; leaving the State ends it.
- **In code:** `src/entities/enemyStates/falter.js` (`updateFalter` / `isFaltering` /
  `clearFalter`, `enemy.falterTimer`), called from `approach.js` and `flee.js`. Authored per
  State as `data.states.<approach|flee>.falter`: `false` turns it off, `{ chance, duration }`
  overrides the defaults (15%, one `decisionInterval`).
- **Not:** Anticipate (a declared tell that always comes before a Strike, while a Falter is a
  roll that comes before nothing in particular); a State of its own, or a sub-state beside the
  machine.

### Strike
- **Definition:** The attack itself, from its opening beat through its last — collapses the
  legacy `'windup'` and `'attack'` state ids, two ids for one event. The opening beat (the
  windup) breaks on damage — the Enemy drops back to Approach and the swing never lands —
  unless the Enemy, or the picked band, is `windupImmune` (stun, freeze and the other hard
  interrupts still break it). Once the swing is live it is committed: only a hard
  interrupt (stun, freeze, etc.) can cut it short, not damage. `bands` lets the
  attack vary by distance, generalizing the bespoke per-enemy distance checks several bosses
  hardcoded.
- **In code:** `src/entities/enemyStates/strike.js`; the swing's cost (cooldown) is charged by
  `Enemy.resolveStrike()`, called only on the path where the swing actually connects or
  completes — never on exit, so a Strike the target walks out of costs nothing.
- **Not:** Anticipate (the tell that may precede it); the legacy `'windup'`/`'attack'` state ids
  it replaces, still surfaced to renderers via `LEGACY_STATE`'s translation layer.

### Recover
- **Definition:** The window after a Strike where the Enemy is not yet dangerous again — a
  real, timed vulnerability window, unlike the legacy ladder's melee back-off (a positional
  correction with no timer, not a vulnerability window, and never applied to ranged Enemies at
  all). Six named variants (`retreat`, `stationary`, `jumpBack`, `knockback`, `lockPlayer`,
  `hide`) cover everything from a plain backpedal to briefly rooting the player or vanishing.
- **In code:** `src/entities/enemyStates/recover.js`; variant selected by
  `data.states.recover.variant` (default `retreat`); declared by default for
  `chaser`/`keeper` archetypes and any melee attacker (the fix for the Chase-state waggle),
  opt-in for any archetype via `data.recover`. Holds until the attack cooldown is spent, except
  `holdCooldown: false` (the default when Approach's verb is `dance` or `orbit`) ends at
  `duration` and leaves the rest of the cooldown to Approach.
- **Not:** Recovery, the Weapon Timing phase (`items.js` `recovery` field — a weapon-data
  cooldown-after-impact value). Two different domains — weapon data vs. Enemy State — one
  letter apart; kept distinct on purpose, since the contexts never overlap and neither is a
  code identifier the other could be confused with.

### Search
- **Definition:** Pursuing the target's last known position after losing contact. Leads the
  mark by the target's velocity at the moment contact was lost, then holds at the mark once
  reached rather than resuming any other behavior. Abandons after `abandonAfter` marks
  investigated — a count, not a fixed timeout.
- **In code:** `src/entities/enemyStates/search.js`; sets `enemy.aggroMemoryActive`, which also
  widens vision to omnidirectional (`hasVision` skips the cone check) for the hunt's duration.
- **Not:** Alert (which carries no mark); a fixed 5-second timeout (the literal the legacy
  ladder wrote at six separate sites — replaced by a mark count).

### Withdraw
- **Definition:** Disengaging on purpose, visibly — the answer to "what happens when a Search
  is abandoned," instead of the Enemy just stopping and idling on the spot. Optional:
  undeclared, abandonment resolves straight to Alert, which is every Enemy's current behavior.
- **In code:** `src/entities/enemyStates/withdraw.js`; re-engages back to Approach if the
  target reappears mid-withdrawal.
- **Not:** Search (still actively hunting); permanent disengagement — withdrawal ends at
  `cfg.to ?? 'alert'`.

### Flee
- **Definition:** Running from a memory mark rather than pursuing one — the wildcard State a
  coward Enemy opts into by declaring `flee` and omitting both Approach and Search, so both of
  Alert's transition doors (sight, proximity) resolve through to it instead of hunting. The mark
  is frozen at the position of whatever detection triggered flight, not led by target velocity
  like Search's, and holds until the target is sighted again. Deliberately keeps the detection
  cone active rather than widening to omnidirectional — an Enemy that has turned its back on the
  target should only re-notice it by chance, the point of running rather than hunting.
- **In code:** `src/entities/enemyStates/flee.js`; `moveFlee` (`enemyMovement.js`) is its verb —
  projects a point beyond the Enemy on the far side of the mark and routes to it via the same
  wall-aware navigation Approach uses, so it turns its back and runs rather than strafing. Two
  distinct mechanisms, kept deliberately separate because they answer different questions:
  - **Barrier-seeking** — a *decision*, not a per-frame roll: `moveFlee` holds a locked heading
    (`enemy.fleeHeadingAngle`) and only re-rolls it once per `enemy.decisionInterval`
    (`enemy.fleeHeadingTimer`), matching the cadence `updateVectorNavigation` recalcs on. Fans out
    candidate headings around the (jittered) away direction, but a candidate is only eligible at
    all if it first clears a short self-position `hasVisionBarrier` probe — can the Enemy actually
    step that way, not just "does the mark's view of it happen to be blocked" — before preferring
    the narrowest-deviation candidate that also puts terrain (a wall, tree, or other
    vision-blocking background object, via the pure-geometry `hasVisionBarrier` in
    `enemyVision.js`) between the mark and the Enemy. Falls back to the nearest merely-clear
    candidate when no cover is available, and to the raw jittered heading only when every scanned
    angle is blocked (boxed in). Re-rolling every frame instead of once per decision was the
    original corner-sticking/thrashing bug: a fresh random jitter could get locked in by
    `updateVectorNavigation` at an unrelated instant, and the old scan never checked the Enemy's
    own immediate footing, so near a corner it could readily lock onto a heading aimed straight
    into an adjacent wall. This only steers; it doesn't know whether the steering actually worked.
  - **Lookback** — its own State now, entered on `flee.lookbackInterval` (default 2 dbl-sec ≈
    every ~1 real second); see the **Lookback** entry below.
  - **Scatter** — the away heading `moveFlee` computes gets random angular jitter before
    barrier-seeking or trap-avoidance run, widest right when the flight starts and narrowing over
    `enemy.fleeElapsedTime` (fed each frame from `machine.timer`). Several Enemies fleeing the
    same spot fan out into a scramble instead of stacking on one reciprocal line, settling toward
    straight-away as the flight continues.

  Also sets `enemy.fleeing` (the re-entry guard, playing `aggroMemoryActive`'s role without the
  vision side effect). `FALLBACK.approach` and `FALLBACK.search` both lead with `'flee'` in
  `EnemyStateMachine.js`.
- **Not:** Search (which pursues a led mark with omnidirectional hearing); Withdraw
  (disengagement after a hunt ends, not a reaction to sighting the target); a movement archetype
  — no archetype defaults to declaring it, an Enemy must author it explicitly.

### Lookback
- **Definition:** A deliberate glance back while fleeing, reached only from Flee's own `next()`
  on its `lookbackInterval`. Checks whether the target can *actually* still see the Enemy right
  now, through the real vision system (`hasVision` with the cone ignored) against the target's
  live current position — not the frozen mark, and not a raw line check, so both "obstructed"
  and "simply out of vision range" count as "lost me." Holds still; if the target can still see
  the Enemy, resolves straight back to Flee. If not, holds a `pause` beat — laying a trap should
  read as a decision the Enemy visibly stops for, not an instant reflex the moment sight
  breaks — then resolves to Use Trap.
- **In code:** `src/entities/enemyStates/lookback.js`; sets `enemy.fleeReachedBarrier`
  (the confirmed-lost-sight flag) and `enemy.fleeLookbackFired` (a one-frame edge a reactive
  Mechanic, e.g. `RipenMechanic`, can key off). `FALLBACK.lookback` leads with `'flee'` in
  `EnemyStateMachine.js` — declaring Flee without also declaring Lookback is not a safe
  omission: the fallback resolves back to Flee's own already-current state, which
  `transition()` treats as a no-op, so the glance-back silently never fires. Not
  engine-guarded; the enemy-editor schema warns at authoring time instead (`fleeNotes` in
  `tools/enemy-editor/src/schema.js`).
- **Not:** the continuous barrier-seeking `moveFlee` already does every frame while running
  (that only steers; it doesn't know whether the steering actually worked) — Lookback is the
  discrete sensory check of the result.

### Use Trap
- **Definition:** The cornered beat once Lookback confirms a barrier separates the Enemy from
  its target — holds still and waits. Placing the trap itself is not this State's job: a State
  has no return value the outside world can read, so a reactive Mechanic (`TrapLayerMechanic`)
  watches for this State becoming current and is the one thing that can actually spawn
  something, since only a Mechanic's `{suspend, result}` contract reaches `TrapSystem`. Resolves
  onward once the Mechanic's `clearAfter` beat elapses, or on a `timeout` safety net if no trap
  ever gets placed.
- **In code:** `src/entities/enemyStates/useTrap.js`; paired data lives on
  `data.trapLayerMechanic`. `FALLBACK.useTrap` leads with `'withdraw'` — a confirmed-lost coward
  settles rather than loops, since Lookback's fallback to Use Trap resolves to a State genuinely
  different from Lookback's own current one, so an Enemy with Flee + Lookback but no Use Trap
  (Bomb) gives up and settles into `alert` the same way Trap Goblin's own `useTrap.to: 'withdraw'`
  does once its trap is down — the plain wildcard archetype is that same chain with the
  trap-laying beat skipped, not a different ending.
- **Not:** Lookback (the sensory check that leads here); a general escape-and-hide State — this
  is specifically the trap-laying beat, named for its one shipped user.

### Sprung
- **Definition:** A Trap Goblin that has heard the player walk into a Trap Goblin's trap. Every
  Trap Goblin in the room turns Sprung at once, whoever laid the trap. A Sprung goblin stops
  running away and runs at the player for one bite, then flees again. It lasts until the bite
  commits or a short window runs out. A trap set off by an enemy, a weapon, electricity or its
  fuse springs no one.
- **In code:** `enemy.sprungTimer` (> 0 while Sprung; window `data.trapLayerMechanic.sprungDuration`,
  double-seconds). Set by `TrapLayerMechanic.springAll`, called from `TrapSystem.updatePlacedTraps`'s
  player-proximity trigger. `TrapLayerMechanic.updateSprung` ticks it and pulls the goblin into
  Flee from any uncommitted State on a Decision Frame. `flee.js` runs at the target while Sprung,
  skips Lookback and the give-up timer, and clears it when the cornered bite commits.
- **Not:** a State (it is a flag Flee reads, like a weapon left to retrieve); Enraged (provoked
  into hunting for good); Use Trap (laying the trap, not answering one).

### Smitten
- **Definition:** A wild rat or crow drawn to the Feed the player is carrying. While any equipped
  consumable slot holds Feed it eats (`isFeed` for a rat, `isCrowFeed` for a crow) and the player is near,
  it follows at a cell or two and floats a ♥ now and then. It does not bite, steal or flee. Stop
  carrying the Feed and it is a wild thing again. Dropping the Feed still tames it as before.
  For a rat it is an Enemy State, declared by every Enemy that can be tamed with Feed.
- **In code:** Enemy: `src/entities/enemyStates/smitten.js` (the State; never leads to Strike),
  declared via `tameableByBread` in `src/data/stateDefaults.js`, entered by `SmittenMechanic.update`
  (`src/entities/enemyMechanics/SmittenMechanic.js`) from any uncommitted State. A thief running
  off with coin is never drawn. Crow: the `'smitten'` state in `Crow.update`, fed the
  `feedCarrier` position by `CompanionSystem.updateCrows`. Shared pieces (`carriesFeed`, the
  heart particles) live in `src/systems/smitten.js`.
- **Not:** tamed (a Companion has eaten Feed; a Smitten creature has only seen it); a follower
  crow (joined the flock after another crow ate); "charmed" or "lured" (Lure is the Charm Lure trap).

### Heartbroken
- **Definition:** A rat or crow hurt while Smitten. Any damage or status counts, except being
  Wet (water soaks, it doesn't hurt). A grey,
  sinking ♡ marks the moment. It is never Smitten again, and Feed never tames it: it will not
  go for Feed the player puts down. A rat may still eat Feed lying on the floor. Hurting a rat or
  crow that wasn't Smitten does not break its heart.
- **In code:** the `heartbroken` field on Enemy (`SmittenMechanic.onHurt`, called from
  `Enemy.takeDamage` and `Enemy.applyStatusEffect`) and on Crow (`CompanionSystem.breakCrowHeart`,
  on weapon contact or a snare). Never cleared. Checked by `CompanionSystem` bread taming and
  follower recruitment.
- **Not:** Enraged (provoked into attacking); the Thief's cowardly flip.

### Mechanic
- **Definition:** A composable enemy behavior added by data, not by branching in `Enemy.js`.
  New enemy behaviors are authored as Mechanics.
- **In code:** files in `src/entities/enemyMechanics/` (e.g. `ChargeMechanic`,
  `PackBehaviorMechanic`); selected via enemy `data`.
- **Not:** a `switch` on enemy type inside `Enemy.js`; a one-off meta-state.

### Telegraph
- **Definition:** The projected warning shape of an incoming enemy attack — what the player
  *reads* — as distinct from what actually deals damage. For an Animation with a travelling
  strike, what damages is the mark itself, tested where it is on the frame; the shapes are the
  ground it crosses, and standing on that ground costs nothing until the mark arrives. `blink` is
  the exception that proves the rule: with no travelling mark, its hit shape damages by
  containment on release.
- **In code:** enemy data block `telegraph: { area, size, animation, attackShape, beatDamage }`
  naming an Area and a Telegraph Animation, or `{ warnShape, hitShape, pulses }` written out
  longhand when no Area fits; shared module `src/game/Telegraph.js` (shape descriptors
  `rect`/`trapezoid`/`cone`/`ring`/`circle`, `attackHitsBox` / `strikeHitsBox`, `drawTelegraph`)
  consumed by CombatSystem, ExploreRenderer, and the enemy-editor sandbox.
- **Not:** "windup" (the timing phase of Weapon Timing — a Telegraph is the projected *shape*
  shown during a windup); the legacy single-rect windup visual (which is both warning and
  hitbox at once).

### Area
- **Definition:** The named region a Telegraph warns about — the ground the player is being told
  to leave. The three basic Areas are **box**, **circle**, and **trapezoid** (which widens away
  from the enemy, so its far edge threatens ground its near edge does not). Each comes in two
  **Sizes**: **small** is one cell, the default, and is what an enemy that simply swings at you
  should say; **big** is the AoE, and has to be asked for by name so reaching for it is a
  decision rather than what happens if nobody chooses. The slices and the ring carry fixed
  dimensions instead of Sizes — a specific reach and thickness is their whole identity. An Area
  is always drawn filled and never outlined: the strike is the only line a Telegraph draws.
- **In code:** `AREA_PRESETS` in `src/game/TelegraphAnimation.js`, named in data as
  `telegraph.area` + `telegraph.size`; `resolveArea` / `areaIsSized` / `SIZES` / `DEFAULT_SIZE`
  expand a name into the warn/hit pair. Each Animation lists the Areas it is choreographed for
  in its own `areas`, which is what the editor's Animation dropdown filters on.
- **Not:** "shape" — that word is reserved for the geometric descriptor an Area expands into
  (`warnShape.kind`). Not a hitbox: an Area is the danger *zone*, the ground the strike will
  cross, and being inside one is not by itself being hit.

### Telegraph Animation
- **Definition:** The named choreography of a Telegraph, in two halves: the **tell** — the Area,
  still and blinking in place, which says *where* — and the **strike**, a thin stroke sweeping
  through that Area, which says *now*. Motion belongs to the strike alone. The two halves never
  share the screen: the tell ends the instant the strike begins, because the warning has already
  been read and leaving it up buries the one moving mark that matters. The strike is also the
  hitbox, so a Beat only lands if its pass actually crosses the player: `doubleSweep` damages
  twice only when both passes catch them. Choosing an Animation is therefore a balance decision,
  not an art decision.
- **In code:** the `ANIMATIONS` catalog in `src/game/TelegraphAnimation.js` (`blink`, `clap`,
  `vertical`, `slap`, `bloom`, `sweep`, `doubleSweep`, `thrust`, `recoil`, `radiate`,
  `closeIn`, `revolve`), named in data as `telegraph.animation`; `strikeGeometry` reports the
  stroke in the shape's local frame, `strikeMarks` reduces it to the mark(s) that carry the
  glyph, and `Telegraph.drawTelegraph` draws each half in its phase.
- **Not:** decoration layered over a separately authored rhythm — declaring `pulses` alongside
  an Animation is an authoring conflict, and the Animation wins. Not "sweep" as a generic word
  for Telegraph motion (`sweep` is one specific Animation).

### Beat
- **Definition:** One damage hit within a Telegraph Animation. Beat 0 lands on release; each
  later Beat re-arms the attack after its gap. Beats are the authored rhythm and compile
  directly into the pulses combat resolves against, so what the player watches and what
  connects cannot drift apart.
  A `reverse` Beat is the return trip of the Beat before it, so it also draws its Attack Shape
  mirrored — `doubleSweep` comes home as the same swing turned around, not as a second identical
  one. An Animation whose *base* direction is reversed (`recoil`, `closeIn`) is not returning
  from anywhere and is not mirrored.
- **In code:** `animation.beats[]` (`gap` in double-seconds, `reverse` to flip that Beat's
  direction); `compilePulses` turns them into `attack.telegraphPulses`; per-Beat damage via
  `telegraph.beatDamage[]`; live state `attack.beatIndex` / `attack.beatElapsed`. The mirror
  keys on `beat.reverse` alone (`strikeGeometry`'s `mirrorAll`), never on the animation/beat XOR
  that sets travel direction.
- **Not:** "pulse" — that is the compiled runtime form a Beat becomes; Beat is the authoring
  term. Not a frame or a timer tick.

### Attack Shape
- **Definition:** A single character an enemy's strike carries instead of the default hairline
  stroke — the swing drawn as a glyph rather than as a line. It rides the same path, at the same
  timing, turned to face the swing, so a `/` is the same stroke whichever way the enemy is aimed,
  and **stretched to span the whole mark**, because the mark is the hitbox and a one-cell glyph
  floating in the middle of a strike that damages end to end would be a picture of the wrong
  thing. Where an Animation's marks are mirror halves of each other (`clap`), the far one is
  drawn flipped, so a pair reads as jaws closing rather than as two copies sliding the same way;
  a return-trip Beat (`doubleSweep`'s second stroke) is flipped for the same reason, and the two
  reasons compose — a returning far half is the unflipped glyph again.
  Optional and per-enemy: absent, the strike is the hairline. Two modifiers, both optional: a
  **turn** — a quarter-turn of the character within the mark, for glyphs whose meaning points
  somewhere — and a **count** — how many copies the strike carries, which is what makes a ring
  read as a ring of teeth rather than as one glyph on a spoke. A count never shrinks the glyph:
  on `revolve` it repeats the whole travelling arc around the ring, so five is five full-size
  teeth going round together and all five damage.
- **In code:** `telegraph.attackShape` in enemy data → `attack.attackShape`; drawn by
  `Telegraph.drawAttackShape` / `stampGlyph` along each mark `strikeMarks` reports (its `angle`,
  `length`, and `mirror`), in Unifont. `telegraph.attackShapeTurn` (`0|90|180|270`) rotates the
  character underneath the stretch, so a turned glyph still spans its mark; `attackShapeCount`
  multiplies `strikeGeometry`'s arcs (so the extra teeth are hitboxes, not decoration) and sets
  how densely an already-continuous circle is sampled, and 0 leaves each animation at its own
  natural reading. On `blink` (which has nowhere to travel) it plants at `shapeCenter` over the
  lit area, or spreads round the shape via `spreadMarks` when a count is authored.
- **Not:** the enemy's own char, or an item char — an Attack Shape is a combat cue and is exempt
  from the two-tier Character Encoding Rule. Not a sprite or an animation frame sequence.

### Rage
- **Definition:** A Mechanic state in which an Enemy becomes dramatically more dangerous after
  taking its first hit (or crossing an HP threshold) — punishing reckless engagement and
  rewarding tactical first strikes.
- **In code:** `RageMechanic` gated by `data.rageMechanic`; active state field `rageActive`.
- **Not:** `enraged` (the pre-existing aggro/alert flag on Enemy — an awareness state, not a
  power-up).

### Sprint
- **Definition:** A Mechanic where an alerted Enemy ramps to a sustained speed the player
  cannot outrun — once engaged, disengaging is no longer free. Contests gun/bow self-root and
  reload windows.
- **In code:** `SprintMechanic` gated by `data.sprintMechanic`; continuous ramp, no discrete
  dash state.
- **Not:** Charge (`ChargeMechanic`'s telegraphed straight-line dash FSM).

### Crowder
- **Definition:** A Mechanic where an Enemy deliberately holds sub-melee distance — pressing
  inside the player's weapon minimum range to deny spear-tip crits and the whip band.
- **In code:** `CrowderMechanic` gated by `data.crowderMechanic`; velocity-override, not a
  movement style.
- **Not:** a chaser (which closes to attack range and stops); the Crowder's goal is denial of
  the player's spacing, held continuously.

### Bomb Carrier
- **Definition:** An urgency Mechanic: the Enemy carries a fused bomb with a visible countdown
  overhead and chases the player; on zero it detonates. Forces target prioritization.
- **In code:** `BombCarrierMechanic` gated by `data.bombCarrierMechanic`; detonation reuses
  `deathExplosion` plumbing.
- **Not:** a suicide bomber triggered by proximity — the fuse is time-driven and readable.

### Thief
- **Definition:** An urgency Mechanic: the Enemy steals from the player on contact (Monkey by
  leaping onto them, its bite stays a plain bite) and permanently flips to cowardly flight the moment it succeeds (or is struck first). Rat/
  Plague Rat take every coin on hand; Monkey ejects up to three ingredients (keeping one,
  scattering the rest) plus knocks away the held weapon (3 cells, pickup-cooldown gated).
  Either way, whatever the thief keeps is carried visibly — its glyph above the head plus
  one white pip per item held — and dropped back if it's killed before it escapes; gone
  for good only if it survives.
- **In code:** `ThiefMechanic` gated by `data.thiefMechanic`; `steals: 'satchel'` selects
  the ingredient+weapon variant, unset defaults to coin. `leapAttack.steal` routes the steal
  through `LeapAttackMechanic`.
- **Not:** Looter (an Enemy that picks items up off the ground; it never takes from the
  player). Not despawn-on-success — the thief flees and can recover, it doesn't vanish.

### Quiver Recharge
- **Definition:** A Mechanic for an archer Enemy: when its equipped bow runs out of arrows
  (enemy-held bows share the player's per-room magazine), it flips to cowardly flight until a
  recharge clock fills (Goblin: 10 real seconds), then the bow refills and it hunts again.
  Picking up another weapon mid-flight ends the flight early. A disarmed archer flips the same
  way with no clock: it shoots only what it holds, so it runs at a weapon on the floor
  anywhere in the room (`weaponToRetrieve`), or just runs with none, until it holds one again.
- **In code:** `QuiverRechargeMechanic` gated by `data.quiverRecharge` (`rechargeTime` in
  double-seconds). The flip itself is the shared `enterCowardice`/`leaveCowardice`
  (`enemyMechanics/cowardice.js`), the same one Thief uses.
- **Not:** Thief's flip — a recharging archer still counts toward room-clear and never bites
  back when cornered.

### Watcher
- **Definition:** A Mechanic for a wide-vision alarm Enemy: on spotting the player it marks
  them — clearing backstab eligibility — and alerts its roommates. Contests the
  burst-from-stealth economy.
- **In code:** `WatcherMechanic` gated by `data.watcherMechanic`; marking acts through the
  `detectionIndicatorTimer` gate that backstabs check.
- **Not:** a sentry turret or a damage threat in itself; the Watcher's weapon is information.

### Water-Bound
- **Definition:** A Mechanic: the Enemy never leaves the room's water. Movement that would
  carry it ashore is stopped; one spawned on sand starts in the nearest water, and one
  knocked ashore swims straight back. The player chooses whether to come to the shoreline.
- **In code:** `WaterBoundMechanic` gated by `data.waterBound`. "Water" is PhysicsSystem's
  water: a `~` tile that isn't lava/mud/hot water and isn't frozen or crystallized. Mire
  counts. A bigger body (Body Cells) stops with its edge, not its center, at the shore.
- **Not:** a swimmer that merely prefers water, and not a clamp on knockback — a hit can
  still throw it onto the beach.

### Lava-Shy
- **Definition:** A Mechanic, the mirror of Water-Bound: the Enemy never walks onto lava.
  Its route-finding treats lava as a wall, so it paths around a lava river. Movement that
  would step onto lava is stopped at the shore. One already in lava (thrown, spawned, or
  flooded in) walks to the nearest safe cell. Lava becomes the player's refuge from it.
- **In code:** `LavaShyMechanic`. It is on by default for every Enemy lava would hurt
  (not `lavaImmune`, no fire affinity, not `data.float`); `data.lavaShy` overrides that
  default either way. The Bumper is lava-immune but sets `lavaShy: true`. It is consulted
  by `enemyVision.hasLineOfSight` for navigation. "Lava" is `LavaContact.isLavaTile`: a
  `~` tile whose typeId is `lava`, or an untyped damaging `~`.
- **Not:** lava immunity. Taking no lava damage is the separate `lavaImmune` flag. It is
  also not a clamp on knockback, so a hit can still throw it into the lava.

### Grapple Tongue
- **Definition:** A Mechanic: a sticky tongue shot at a player in mid range. It hooks them
  and reels them in to the mouth, where it bites. Any damage the Enemy takes lets go. The
  Mimic's (only once revealed) and the Mire Toad's.
- **In code:** `GrappleTongueMechanic` gated by `data.grappleTongue` (`minRange`, `maxRange`,
  `extendSpeed`, `pullSpeed`, `damage`, `cooldowns`); the live tongue is `enemy.grappleTongue`,
  the hooked player carries `player.hookedByTongue`; drawn by the `grappleTongues` Frame Pass.
- **Not:** the Enemy's melee attack, which still runs on its own.

### Body Cells
- **Definition:** How many cells along each edge an Enemy's body is. One by default; the
  glyph and the hitbox both grow with it.
- **In code:** `data.bodyCells` sets `enemy.width`/`height`; `BodyCellsDraw` draws the larger
  glyph. Aim, reach, sight and the shore check measure from the body's center cell.
- **Not:** a sprite scale on a one-cell hitbox.

### Mire Toad
- **Definition:** A giant, slow, heavily armored Frog that lives in Mire and never leaves
  it. One waits in each gray Lake, and every fish caught there is another. It reels the
  player in with a Grapple Tongue and bites anyone at its edge: a long still windup, then
  a wide trapezoid snap.
- **In code:** `ENEMIES.p` (`displayChar: 'g'`, trueName PALUSTRIS): `bodyCells: 2`,
  `waterBound`, `grappleTongue`, `resistance.physical`. Injected by the Lake's
  `mireLakeInjection`; fishing spawns it through `MireLake.spawnMireToad`.
- **Not:** the Frog (`g`) it is drawn as, and not in any zone spawn table.

### Physical Resistance
- **Definition:** An Enemy's armor against the blow itself: the multiplier on damage from a
  weapon's melee hit or projectile.
- **In code:** `elementalAffinity.resistance.physical`, read through
  `enemy.getElementalModifier('physical')` at CombatSystem's melee and projectile sites.
- **Not:** a resistance to spells or status ticks, which never read it.

### Bump
- **Definition:** A Mechanic for contact without damage: touching the Enemy flings the
  player hard, on a per-Enemy cooldown. A dodge roll passes through it. The body is the
  threat, and the danger is wherever the shove lands the player.
- **In code:** `BumpMechanic` gated by `data.bump = { force, duration, cooldown }`. It is
  resolved in `EnemyUpdateSystem._runEnemyLoop` beside charge contact. The shove starts a
  **Bump Flight** (`player.bumpFlightTimer`, `duration` real seconds): `Player.updateInput`
  drops input acceleration and the walk-speed cap for its length, so friction alone decays
  the throw. Without it the cap would clip the shove to a single step. A Bumper shoves a
  Companion it touches the same way (one body per cooldown, the player first); the
  Companion's own `bumpFlightTimer` makes its owner skip steering (`inBumpFlight`) until it
  runs out.
- **Not:** a Charge (no windup, no rush), and not an attack, since it never deals damage.
  It is also not `knockbackTaken`, which scales how far the player's weapon hits shove an
  Enemy (`src/entities/knockbackTaken.js`).

### Hammer Flip
- **Definition:** A Mechanic that lets a hammer blow tip a shelled Enemy (the Tortoise) onto
  its back. The Enemy is knocked out of its shell and stunned for a fixed time. During that
  time it can't launch, charge, or strike, and it doesn't re-tuck when hit, so every weapon
  lands. It rights itself when the stun ends.
- **In code:** `HammerFlipMechanic` is gated by `data.hammerFlip = { duration }` (real seconds),
  and its state is `enemy.flipped`. `Enemy.takeDamage` calls `tryFlip` before the shell-form
  immunity check, so a blow on a tucked shell still flips it. It is drawn upside down.
- **Not:** the Ancient Turtle boss's `TurtleShell.flipped` (its P2 phase change, driven by HP).

### Close Quarters
- **Definition:** A Mechanic for a carried melee weapon held in reserve: the Enemy keeps
  its native attack, movement, and range, and switches to the weapon only while the player
  is inside the weapon's reach. A Sea Snake shoots fire, and stabs with a Trident up close.
- **In code:** `CloseQuartersMechanic` gated by `itemUsage.closeQuarters`; hooks
  `Enemy.equipWeapon` (skips melee conversion) and picks `attackType` outside Strike.
- **Not:** Weapon Conversion, the default pickup, which turns the Enemy into a melee chaser for good.

### Weapon Conversion
- **Definition:** What equipping a weapon does to an item-using Enemy (Goblins). A melee
  weapon converts it into a chaser: it closes to the weapon's reach (Approach verb `close`),
  moves faster, leaps with the swing, and uses the weapon's own windup as its telegraph.
  A ranged weapon restores its native spacing and windup.
- **In code:** `WeaponConversion` (`enemyMechanics/weaponConversion.js`), called from
  `Enemy.equipWeapon`; `syncApproachToWeapon` also runs after `leaveCowardice`, and
  `holdStrikeForWeapon` keeps `attackTimer` from expiring before the weapon is ready.
- **Not:** Close Quarters, which skips the melee conversion and holds the weapon in reserve.

### Scorned Ingredient
- **Definition:** An Ingredient Charon considers beneath him — Stick, Rock, Fur, Goo. His
  toll takes them only once nothing else takeable is left.
- **In code:** `SCORNED_INGREDIENTS` in `CharonSystem.js`.
- **Not:** an ingredient he refuses outright; scorned ones still settle the toll last.

### Ingredient
- **Definition:** A raw drop from enemies/environment. Never crafted. Carries an explicit `value`
  (fractional worth of one unit) that prices the items built from it; never pawned directly.
- **In code:** rendered as a **letter** (`a–z`, `A–Z`) or **digit** (`0–9`). Records live in
  `src/data/ingredients.js` (`INGREDIENTS`, re-exported from `items.js`); `value` is read by
  `shopPricing.js` for pawn payouts and shop coin cost.
  Its `rarity` field (`common`/`uncommon`/`rare`/`epic`) sets the padding and tier it contributes to
  shop listings. Shop padding draws raw Ingredients (no recipe of their own) whose rarity matches the
  zone's depth progress.
- **Not:** a Crafted item; never a Unicode symbol.

### Clam
- **Definition:** A raw Ingredient (`C`) found by scooping Sand, with no recipe yet. A scoop
  finds a Clam 2% of the time and a Pearl Shard (`p`) 1% of the time, apart from the Sand itself.
- **In code:** the `finds` list on the Sand object in `src/game/GameConfig.js`, rolled in
  `InteractionSystem.handleObjectEffect`.

### Crafted item
- **Definition:** A recipe output — weapon, armor, or consumable.
- **In code:** rendered as a **Unicode symbol** (non-letter, non-digit, no emoji, no pure
  box-drawing, literal glyphs only). Recipes in `src/data/recipes.js`.
  Its `rarity` field on its `ITEMS` entry sets a shop listing's padding and Treasure lane; an epic
  Item is never stocked. Its worth is accumulated down its recipe chain (`shopPricing.js`). Shop code
  never reads rarity from the drop tables (`AFFINITY_POOLS`); those stay the source for drops only.
- **Not:** an Ingredient; never a letter/digit char.

### Spawned Items
- **Definition:** The run's no-repeat list for world item spawns. The Camp (C), the Discovery
  Room (?), the depth-1 weapon offer and the dungeon Trap Room reward all skip an item any of
  them already placed this run. An item counts as soon as it is placed, picked up or not.
  When a pool has nothing left, it opens up again in full.
- **In code:** `game.spawnedItemChars` (Reset Registry, `run` scope);
  `pickUnspawnedItem` / `markItemSpawned` in `src/systems/spawnedItems.js`.
- **Not:** enemy drops or the unarmed safety net in `offerL1Weapon` (neither reads nor writes
  the list); `announcedItemChars` (items whose name the pickup box has already shown).

### Armor Flavor
- **Definition:** The material family a worn piece belongs to, and the feel that family gives.
  **fur** (Fur / Leather) is light, quick, and slips blows. **metal** is slow and heavy.
  **block** (the shields and Chain Mail) catches the blow rather than slipping it. **bone** is
  sturdy but can Splinter against weapons. Putting a piece on floats its family's word
  ('SPEED+' / 'HEAVY' / 'BLOCK+' / 'STURDY') above the player in the family's color. The word conveys a
  feeling, not a stat.
- **In code:** `ARMOR_FLAVORS` in `src/data/items.js`, referenced per entry as
  `flavor: ARMOR_FLAVORS.<family>`. `ArmorEffectsSystem.announceFlavor(item)` floats the word,
  fired from `InventorySystem.equipArmor` via `onArmorEquipped`.
- **Not:** a stat readout or tooltip. Robes, crowns, and mantles have no family and float nothing.

### Sturdy Grip
- **Definition:** The bone Armor Flavor's passive: while a bone piece is worn, nothing is knocked
  or snatched out of the player's hands. A zap/stun disarm or a Thief's weapon snatch leaves the
  held item in hand, and a Monkey's satchel grab takes no ingredient. Its Passive Indicator is
  `HELD`, in the bone family's color.
- **In code:** `gripIndicator` on `ARMOR_FLAVORS.bone` (`src/data/items.js`);
  `ArmorEffectsSystem.holdsGrip()`, checked by `disarmPlayer` (`StatusEffectSystem.js`) and
  `ThiefMechanic._resolveSatchelTheft`.
- **Not:** the Armor Flavor word 'STURDY' (said once, on equip); a Rat's coin theft (coins are
  not held), which Sturdy Grip does not stop.

### Splinter
- **Definition:** Bone armor breaking outright when a melee hit lands on the player. The piece is
  destroyed, not returned to inventory, and 'SPLINTER' floats in its Armor Flavor color. Padded
  Bone is more durable than Bone Armor but can still Splinter.
- **In code:** per-piece `splinterChance` in `src/data/items.js` (Bone Armor 𐤔 0.12, Padded Bone
  𐤊 0.06), projected onto `player.splinterChance` by EquipmentEffectsSystem. `PlayerDamageSystem`
  rolls it on an `isMelee` hit and sets `player.splinterPending`.
  `ArmorEffectsSystem.updateSplinter()` consumes the flag and removes the armor.
- **Not:** the Bat's shatter or the frozen-enemy Shatter. Ranged hits never Splinter.

### Dismantle
- **Definition:** Breaking a Crafted item back into its recipe pair at the REST station. Placing
  the item in the centre slot *stages* it: the pair appears in the side slots and the item
  shows in the centre. Taking a side slot commits the Dismantle. Walking away cancels it and
  hands the item back. One raw ingredient Dismantles too: a Diamond breaks into two Diamond
  Dust, and never goes back together.
- **In code:** `findDismantlePair()` / `RAW_DISMANTLES` in `src/data/recipes.js`;
  `CraftingSystem.stageDismantle()` / `cancelDismantle()`, with `dismantleItem`
  holding the live staged Item. `MenuSystem.returnCraftingSlotsWhenAway()` cancels. The same
  verb is the DISMANTLE option in SlotReplacementOverlay and the SHIFT label.
- **Not:** a craft (the reverse direction).

### Diamond Dust
- **Definition:** Half a Diamond, the ingredient a Diamond Longsword takes. It never drops;
  Dismantling a Diamond is the only way to get it.
- **In code:** `⁛` in `INGREDIENTS`; `RAW_DISMANTLES` in `src/data/recipes.js`.
- **Not:** Dust (`d`), the raw drop; a crafted item (no recipe makes it).

### Forge Recipe
- **Definition:** A recipe with Scale as an input. It crafts only at the Dragon Forge. At the
  REST station the pair shows an ember tell in the centre slot: a dim `*` that can't be
  claimed and is recorded as neither discovered nor failed. Dismantling a Scale item at REST
  still works.
- **In code:** `requiresForge(recipe)` / `FORGE_INGREDIENT` in `src/data/recipes.js`; derived
  from the input, so every future Scale recipe is gated with no per-recipe field.
  `CraftingSystem.emberTell` raises the tell.
- **Not:** a failed pair; a cursed recipe; a per-recipe `station` tag.

### Dragon Forge
- **Definition:** The station where Forge Recipes are crafted. It rises in the green zone boss
  room when the Goo Dragon falls and belongs to that room alone. It comes back with the room
  after a REST round-trip and is gone once the player moves on. Its three slots
  (`[left][centre][right]`) take only carried items; the REST chest is out of reach.
- **In code:** `ForgeSystem` (`src/systems/ForgeSystem.js`) with its own
  `CraftingSystem(game, { forge: true })`; `room.dragonForge = { col, row }`; drawn by
  `rendering/effects/DragonForgeDraw.js`.
- **Not:** the REST Combine Station; the Fireplace or other hut stations; the Forge Room, where the
  Smith does the work and no recipe is crafted.

### Tinder
- **Definition:** A Stick lying on the ground that a blade swing has split into a small pile
  (`⋀`). It sits in its cell until fire touches it (a torch or fire-weapon hit, a Fire Trap,
  a Firecracker going off nearby, spreading flames), and then it becomes a campfire that is always lit and works as a Fireplace,
  the same as the C-room campfire.
- **In code:** `TinderSystem` (`src/systems/TinderSystem.js`); `BACKGROUND_OBJECTS['⋀']`. Once
  lit, the object becomes `'!'` with `isCampfire` + `burning`, which `FireplaceSystem` reads.
- **Not:** the Stick ingredient (`|`) itself; a Fire Trap; kindling fed to a Fireplace.

### Stick Bundle
- **Definition:** Three Sticks tied together (`/`) lying on the floor of most Huts. SPACE beside
  it bursts it and the three Sticks fly out; weapons and shots leave it alone.
- **In code:** `BACKGROUND_OBJECTS['/']` (`acceptsInteractions: ['spacebar']`,
  `dropEffect: 'spawnMultiple:|:3'`), opened by `InteractionSystem.openContainer`; placed by
  `HutSystem.generateHutInterior` (`STICK_BUNDLE_CHANCE`, not in shopkeeper Huts or Sheds).
- **Not:** the Satchel (REST's starter bundle, `ට`); Tinder; loose Sticks.

### Lantern
- **Definition:** A Torch in a metal cage (`♁`, Torch + Metal). It does everything a Torch does
  (its swing lights Maze torches and dungeon torch triggers, as any fire attack does — see
  `torchIgnition.js`; burns on hit, glows while carried, counts at a
  Fireplace) and one thing more: it stays lit underwater, where a Torch goes out. Carried in any
  quick slot, it widens an underwater Room's dark from about one cell to five. Deep water, which
  destroys a Torch (DOUSED), leaves it alone.
- **In code:** `ITEMS['♁']` (`weaponSubtype: 'torch'`, `lightsUnderwater: true`, and no
  `dousedByDeepWater`); every torch
  read checks `weaponSubtype === 'torch'`, never the name. The underwater radius is
  `underwaterFogRadius` / `isLightingUnderwater` in `torchLight.js`, for a Room flagged
  `underwater`.
- **Not:** a light source of its own kind (no Lantern-only mechanic outside underwater); the
  Fire Berry's passive glow.

### DOUSED
- **Definition:** The word that floats over the player when deep water destroys a Torch (`♨`),
  and the rule behind it. A Torch carried in any quick slot is lost the moment the player stands
  in deep water (one DOUSED however many it took); one lying on the ground in deep water is
  gone. A global rule: every deep-water tile, in any Room or Interior. The Lantern is exempt.
- **In code:** `ITEMS['♨'].dousedByDeepWater`; `TorchDousing.js` (`isDousedByDeepWater`,
  `douseCarriedTorches`), called from `PhysicsSystem.applyLiquidResults` on a deep-water frame.
- **Not:** a lit Maze Torch fixture going out (a Ghost's touch or the flood does that, with no
  word); the wet status washing an Oil off (DISSOLVED, `ConsumableSlotBreaks.destroyWetOils`).

### Quick slot
- **Definition:** A persistent equipped-item slot shown in the top status bar. Persists across
  REST.
- **In code:** the QUICK SLOTS segment of the single-line status bar.
- **Not:** "hotbar", "inventory slot" (Inventory is the full bag, lost on death in EXPLORE).

### Starter Weapon
- **Definition:** The weapon an unlocked character's loadout starts with in quick slot 1,
  granted once per run, the first time that character becomes active. Every Starter Weapon
  must have a crafting upgrade path. The Gold Hero has none: a run still opens unarmed.
- **In code:** `CHARACTER_TYPES[type].starterWeapon` (item char); seeded by
  `createCharacterLoadout()` in `characterLoadout.js`.
- **Not:** "default weapon", "starting item", "loadout" (a Loadout is all three quick slots).

### Satchel
- **Definition:** The bundle of starter ingredients (`ට`) lying in REST at the start of a run.
  SPACE beside it bursts it and scatters what was inside; TAKE and TAKEALL burst it from anywhere in REST
  and take what was inside. LOOKHERE lists it (YOU SEE A SATCHEL) until it is opened. When the last
  of what it held is in hand the pickup box says so and points at TAB.
- **In code:** `game.restBundle` (`{char, position, chars}`); burst by
  `LootSystem.scatterRestBundle()` (SPACE, range-checked) or `LootSystem.burstRestBundle()`
  (any range; TAKE and TAKEALL via `TakeAllSystem`).
- **Not:** "rest bundle", "starter pack". Not the Monkey's stolen satchel (ThiefMechanic loot).

### Double-seconds
- **Definition:** The timing unit for weapon data. Held items tick at `WEAPON_TIMER_RATE`
  (= 2), so a weapon's effective cooldown/windup/reload in real seconds is its data value ÷ 2.
- **In code:** `PHYSICS.WEAPON_TIMER_RATE`; the playtesting simulator reads raw values (÷2 to
  compare to real-game TTK).
- **Not:** real seconds. Don't strip the multiplier without halving all timing data in the
  same pass.

### Power of Three
- **Definition:** The top cosmology layer — the design lens of experience/instinct/convention,
  the three Zones / three endings / three pillars, plus the hidden canon. The decision filter
  for all new content.
- **In code:** not a runtime construct; lives in `claudedocs/zone-cosmology.md`.
- **Not:** surfaced in-world text (the hidden canon is never spoken in-game).

### Mist Battle
- **Definition:** The false ending, triggered when the third character is lost to the gray
  mist. Two acts: Act 1 is a controlled final battle in which the player fights mixed waves
  with all three lost characters at once as the Trine, ending on the Gray King; when a body
  takes the Gray Crown the King drops, then after a brief delay Act 2 has the three fight each
  other over it with no player input; the last one standing, crowned, disappears into the gray.
  There are no credits; the run closes on the Crown Ending.
- **In code:** `MistBattleSystem`, entered through `enterArena(snapshots)`: by the third gray
  mist-out (`GrayZoneSystem._finalizeMistOut` once `lostCharacters` reaches `MIST_BATTLE_LOST`,
  passing the last three `graySnapshots`), or from the CheatMenu BOSSES entries
  (`CheatWarpSystem.handleMistBattleTest`), which build test snapshots from the CheatMenu TRINE
  folder's picks (`testPicks`, `mistBattle/testSnapshots.js`, `mistBattle/trineCheatFolder.js`):
  each body's character, three weapons, armor and consumable, random where nothing is picked;
  TRINE > SET pins the run's last three mist-outs or the last battle started
  (`lastBattleSnapshots`). Act 1 runs warm-up waves, then the Grasp
  (`GraspSystem`), whose Summit zoom brings the Gray King (`startKing()`); a body taking the
  crown holds every body still for `CROWN_HOLD` (`_updateCrownHold`, input swallowed through
  `holdsTrine()`), then `startAct2()`. Act 2 rebuilds the three as fresh bodies (full HP,
  snapshotted gear), each standing where its Act 1 body stood, swallows all input
  (`handleKeydown`), and ticks under a generator seeded from the snapshots (`runTick`). Each
  body's AI is in `src/systems/mistBattle/autoBattle.js`. Act 2 ends once no body stands or the
  one left wears the Gray Crown (`_isOver`): it holds a moment, then the gray mist closes over
  it (`GrayZoneSystem.closeOver`) and the run closes on the Crown Ending (`EndingSystem`),
  whose SPACE leads to title. A stalemate cap
  (`STALEMATE_TIME`) ends Act 2 anyway, crowning the wearer, else the highest HP share.
- **Not:** a Boss fight; the mist-out itself (the per-character loss at gray depth 10).

### Gray King
- **Definition:** The `@` in gray, wearing the Gray Crown, that comes at the Summit as Act 1's
  last foe. It comes white and fades into its gray. A coward: it runs from the Trine and
  strikes only when cornered, so the three must hem it in. Its fall drops the crown.
- **In code:** data `GRAY_KING` in `src/data/enemies.js` (outside the `ENEMIES` registry, where
  `'@'` is the Training Dummy; `noLoot`, `knockbackResistance: 1`), spawned by
  `MistBattleSystem._spawnKing()` from `startKing()` (`KING_DISTANCE` cells north of the Primary,
  nearest free cell) and held as `mistBattleSystem.king`. The fade is `_fadeKing` (`KING_FADE_TIME`,
  `KING_FADE_STEPS` bands on the instance's `color`); the coward is its `states` (Flee with
  `cornered`, Lookback, Strike, no Approach). Like any Act 1 enemy it targets and
  hurts the Primary only.
- **Not:** a Boss in `BossSystem`; the Training Dummy; a character.

### Gray Crown
- **Definition:** What the Mist Battle's Act 2 is fought over. The Gray King wears it; when the
  King falls it drops, and the first Trine body to reach it wears it and turns gray. Its taking
  ends Act 1: a still beat (`CROWN_HOLD`), then Act 2, the wearer still crowned. The
  others go for the wearer; a wearer that falls drops it where it fell. The last one standing
  wears it into the gray. While it is out it is the only glyph drawn above a head.
- **In code:** `mistBattleSystem.crown` (`{ x, y, wearer }`; `_updateCrown`, `_crown`,
  `crownSpot()`), drawn as `♛` in `ZONE_COLORS.gray` by `TrineDraw` (which then skips the
  swap-flash weapon glyphs). The bodies make for it on the ground through autoBattle's `seek`.
- **Not:** an item: it is never picked up into an inventory and has no ITEMS entry.

### Ending
- **Definition:** The way a run closed, shown as its GAME OVER. Every Ending says GAME OVER;
  they differ by ground, color and a line of their own under them. Text only, no glyphs.
  Only the plain Fallen has no line, so the line itself marks a unique Ending:
  - **Fallen** — the last living character died. Red, over the room it happened in.
  - **Mist** — the mist took the last living character at gray depth 10 with fewer than three
    lost, so no Mist Battle. Gray, over the closed mist; `One Hero Taken` / `Two Heroes Taken`.
  - **Crown** — the Mist Battle's crowned victor went into the gray. White, over the closed
    mist; `Inheritor Found`. SPACE leads to title.
  - **Death Fulfilled** — Death reached the player in the Death Fight's Fulfillment. White on
    black; `The Crown Calls`.
  - **Death Fallen** — the Death Fight ended before Fulfillment (its enemies, or Death caught
    the player early). Red on black; `There is more to learn`.
  Every Ending but the Crown's leads to the next run at REST.
- **In code:** `game.ending` (run scope, Reset Registry), one of `ENDINGS` in
  `src/systems/EndingSystem.js`. `markDeath()` names a death's Ending (main.js's last-character
  death, `ThreeRoomSystem._resolveContactDeath`) from `deathFightSystem.fight.phase`;
  `endInMist()` ends the run with no death (`GrayZoneSystem._finalizeMistOut`, the Mist Battle's
  `runTick`); `leave()` is SPACE out of GAME OVER. Screens: `ENDING_SCREENS` in
  `src/rendering/state/endingScreens.js` (`line` is the text under GAME OVER), drawn by
  `GameOverRenderer`.
- **Not:** the cosmology's endings (false / true / pure, `claudedocs/zone-cosmology.md`), which
  are what a run reached, not how its GAME OVER looks; a character death with others still
  living (`[name] lost`), which is not an Ending.

### Grasp
- **Definition:** Mist Battle Act 1's foe after the warm-up waves: a mountain climb in three
  phases (Great Hands, then the Clutch, then Fingers) that ends at the Summit.
- **In code:** `GraspSystem` (`src/systems/GraspSystem.js`; phase machine `warmup → tremble →
  grip → flee → clutch → fingers → summit → zoom → done`), mechanic files in
  `src/systems/grasp/`, data and tuning in `src/data/grasp.js`, draw in
  `src/rendering/effects/GraspDraw.js`. Its hitboxes are `GraspUnit` proxies in `room.enemies`;
  a blow's damage number rises from a Finger's tip, a Great Hand's palm or a Clutch hand's
  middle (`GraspUnit.damageNumberAnchor`, which `CombatSystem` asks of any enemy).
- **Not:** a Boss (it is not in `BossSystem` and drops nothing); the Mist Battle as a whole.

### Great Hands
- **Definition:** The Grasp's first phase: two huge multi-glyph hands gripping the North Barrier
  that flex and reach for a Trine body. Any body within a cell of a reaching hand's palm is
  caught and Held, and the rest of the Trine is knocked back down; the hand stays still, neither
  letting go nor pulling back, until three blows have landed on it since the catch. They can be hurt only while out over the arena
  (reaching, holding or pulling back), and only where their art is drawn (each row from its
  first glyph to its last), and share one HP pool. They are armored: each blow loses
  `HANDS_DEFENSE` before it reaches the pool, at least 1 getting through (the player's defense
  rule), and its number shows what got through. A reaching hand stays inside the side walls;
  pressed against one, it catches a body by the wall with the fingers on that side and draws
  it into the fist. At 0 they flee.
- **In code:** `src/systems/grasp/greatHands.js`; `GraspSystem.hands`, pool `handsHp` (armor
  applied in `GraspSystem.handleUnitHit`); art
  `HAND_ART` (mirrored for the right hand); hit area `handOverlapsBox` (via `GraspUnit.overlapsBox`).
- **Not:** the Clutch (small single-glyph hands); a GooHead-style boss grab (it borrows the shape
  but grabs any Trine body, not only `game.player`).

### North Barrier
- **Definition:** The rock lip under the top border that the Great Hands grip. It crumbles when
  they flee, which opens the climb.
- **In code:** `climb.raiseBarrier` / `climb.breakLoose` (`src/systems/grasp/climb.js`);
  `BARRIER_ROWS` collision rows; `climb.barrier`.
- **Not:** the room's north border wall (that stays solid collision throughout; only its drawing
  opens).

### Climb Scenery
- **Definition:** Rock that rides down through the arena during the climb, so the world appears
  to move north. It blocks the Trine, and a body pinned against the south edge by it is crushed.
- **In code:** `climb.scenery` (pixel-space rects), moved in `climb.update`, resolved by
  `climb.resolveBlockers` (not the collision map); shapes in `SCENERY_SHAPES`.
- **Not:** background objects (the room's own are shattered when the climb starts); a camera
  scroll (the room never moves).

### Clutch
- **Definition:** The Grasp's second phase: small hands in Galaga-style formations that stream in,
  sway, and dive at Trine bodies. Each glyph shows what the hand is doing: ☝☟☜☞ for heading, ☝
  holding formation, ☚/☛ diving. A hand about to dive shivers in its slot for `CLUTCH_TELL_TIME`,
  already showing its dive glyph; one swinging back up from a dive is spent and harmless. A wave that finds the formation too full waits
  `CLUTCH_WAVE_WAIT`, then enters into whatever slots are free; after the last wave the survivors
  linger `CLUTCH_LINGER`, then retreat, so the phase ends whether or not a hand is struck.
- **In code:** `src/systems/grasp/clutch.js`; `GraspSystem.clutch.members`, each with its own `hp`;
  `CLUTCH_WAVES`, `CLUTCH_FORMATION`, `CLUTCH_GLYPHS`.
- **Not:** ordinary enemies (they are `GraspUnit` proxies, not `ENEMIES` entries); the Great Hands.

### Fingers
- **Definition:** The Grasp's third phase: four massive nailed fingers reaching down their lanes
  while the climb runs fast. Any blow drives one far back up, where it stalls a moment and lilts
  idly in its lane before it comes on again; all four share one HP pool. Touching one costs 1 HP,
  armor or not, once a second. One that reaches past the Trap Line presses.
- **In code:** `src/systems/grasp/fingers.js`; `GraspSystem.fingers`, pool `fingersHp`;
  `FINGER_LANES`, `FINGER_ART`, `FINGER_KNOCKBACK`.
- **Not:** the Great Hands; Climb Scenery (a Finger blocks the Trine but is part of the foe).

### Trap Line
- **Definition:** The row `TRAP_LINE_ROWS` cells above the south edge. A Finger whose tip passes it
  is pressing: it swells sideways as it nears the floor, until at full reach the gaps between
  Fingers are `FINGER_SQUEEZE_GAP` (1) cell wide.
- **In code:** `TRAP_LINE_Y` / `squeeze` (`src/systems/grasp/fingers.js`); drawn as a dotted row
  by `drawGraspScenery`.
- **Not:** a trap (`TrapSystem`); a collision row.

### Summit
- **Definition:** The end of the climb and of Act 1. The scroll stops, the north wall builds back,
  the south stays open for `SOUTH_EXPOSED_TIME`, then closes, and the camera zooms in on the
  Trine. When the zoom settles, the Gray King comes. The zoom holds through the King's fight
  and Act 2, fitted to the bodies still standing (and the King or the crown on the ground): as tight as `ZOOM_SCALE` while they and `ZOOM_FIT_MARGIN` around them fit the
  screen, opening toward 1 as they spread, and closing back in on the lone victor.
- **In code:** the `summit` / `zoom` phases of `GraspSystem`; `CameraZoomSystem.holdZoom` with a
  scale function (`GraspSystem._trineFitScale`, eased by `_scriptedScale`); ends in
  `MistBattleSystem.startKing()`.
- **Not:** the Gray King's fight or Act 2; a Mountain room or the Ridge.

### Trine
- **Definition:** The three-body formation the player controls in the Mist Battle's Act 1: the
  Primary at the apex, pointing where the Primary faces, with a Flank behind on each side. The
  three attack on one press (each Flank aimed at its own nearest enemy), swap weapons together,
  and roll together. Only the Primary (and a Held body) takes damage. A body brought to 0 HP goes Dormant
  rather than dying. A Primary falling with no free Flank but a body still Held has that body
  let go to take the apex. The Trine dies only when the Primary falls with no body left awake
  (the others Dormant): every body goes to 0 HP and goes out, and the run ends.
- **In code:** `MistBattleSystem.members` (clockwise ring; `primaryIndex` is the apex), formation
  slots `FLANK_BACK` / `FLANK_SIDE`; drawn by `drawTrine` (`src/rendering/effects/TrineDraw.js`).
- **Not:** a party or companion group (every body is a full `Player`); "triad" (that word
  belongs to the Power of Three's experience/instinct/convention).

### Primary
- **Definition:** The Trine body the player is directly controlling, at the apex. Only the
  Primary throws, drops, picks up, or uses consumables, and the HUD and equipped gear are its.
- **In code:** `game.player` points at the Primary's `Player`; `MistBattleSystem.primary`.
  Global gear (`inventorySystem.equippedArmor` / `equippedConsumables`) mirrors it.
- **Not:** "Lead" (a Lead is the hole a Breach punches in the frozen lake); "leader".

### Flank
- **Definition:** Either of the two Trine bodies behind the Primary. A Flank mirrors the
  Primary's attacks and rolls with its own weapons and roll type, always facing its own nearest
  enemy, and drifts back to its formation slot. Enemies don't target a Flank and nothing
  damages it; it takes hits again only once Rotated to the apex, or once Held.
- **In code:** `MistBattleSystem.flanks()` (living non-Primary members); aim in
  `MistBattleSystem._aimFlank`; `MistBattleSystem.hurt` passes over Flanks.
- **Not:** a Companion or NPC; a follower that acts on its own.

### Rotate
- **Definition:** Changing the Primary: triple-tap SPACE and the Trine turns one step
  clockwise, so the back-left Flank becomes the Primary at the apex. A Primary that goes
  Dormant or Held is replaced the same way, automatically. Rotate skips Dormant and Held bodies.
- **In code:** `MistBattleSystem.tryRotate()` (`ROTATE_TAPS` presses, each within `ROTATE_TAP_WINDOW`), `rotate()`,
  `_promote()` (repoints `game.player`, swaps gear).
- **Not:** a character switch at REST; turning to face a new direction (the apex follows facing
  without a Rotate).

### Held
- **Definition:** A Trine body in a Great Hand's grip. It is out of the Trine: it doesn't mirror
  the Primary or hold its corner, can't be Rotated to, and takes 2 HP through armor every 2
  seconds. The holding hand still fights as a fist: it shivers, then lunges at the Primary, and
  its touch hurts and knocks the Primary back instead of catching it. A caught Primary hands the
  apex to the next free body. The third blow on the holding
  hand since the catch lets it go (any body's: the Primary, a Flank, or the Held Primary's own)
  and it runs back to its slot. So does the grip slipping 5 seconds after the catch, a death
  save that revives it, the Primary falling with no free Flank (the Trine needs the body), or
  the Great Hands fleeing; one that drops goes Dormant. Two hands, so at most two are
  Held at once.
- **In code:** `body.grabbedBy` is a hand's `GraspUnit`; `MistBattleSystem.isHeld(body)`,
  `onHeld(body)`; `greatHands.grab`, `GraspSystem.releaseHeld` (death save, the Trine's need), tuning `HAND_GRAB_RADIUS` / `HAND_HOLD_HITS` (hand
  `holdHits`) / `HAND_HOLD_MAX_TIME` (hand `timer`) / `HAND_SQUEEZE_DAMAGE` / `HAND_SQUEEZE_TICK`; the fist's lunge is
  `greatHands.updatePunch` (hand `punchStage`, tuning `HAND_PUNCH_*`).
- **Not:** Dormant (a Held body is awake); a GooHead or Hoardmaw grab (those hold `game.player`
  and leave it the Primary).

### Dormant (Trine)
- **Definition:** A Trine body brought to 0 HP in Act 1. Instead of dying it hands the apex
  to the next awake body, rides along in its corner doing nothing, and wakes at full HP
  after 15 seconds as a Flank. Its Status Effects end when it goes Dormant, so it wakes clean. A Primary falling while no
  Flank is free first has a Held body let go to take the apex; with every other body Dormant it
  dies, and every body goes out with it.
- **In code:** `member.dormant` (seconds left; 0 = awake) on `MistBattleSystem.members`,
  set by `_goDormant` (the Trine's fall: `_catchPrimaryDeath` → `_extinguishOthers`), counted down by `_updateDormant` (`DORMANT_TIME`). A Dormant body has
  `hp` 0, so `flanks()`, `livingBodies()`, `rotate()` and the Grasp's targeting skip it;
  `presentBodies()` includes it (mist clearing, Climb Scenery blocking). Drawn faint and
  brightening by `drawTrine`.
- **Not:** the enemy Dormant State (`enemyStates/dormant.js`); a Flank (it doesn't attack,
  aim or roll); Act 2, where a body at 0 HP falls for good.

### Reaction Time
- **Definition:** How far behind an Act 2 body's eyes run: it turns, lines up and swings at
  where its rival stood a beat ago (0.1–0.2s, fixed per body for the fight), not where the
  rival stands now. A rival that steps aside as a swing starts gets away with it. A rival's
  incoming shot or wind-up is still seen at once.
- **In code:** `brain.reaction` (seconds), drawn from the seeded generator on the body's first
  driven frame (`driveBody`, `REACTION_MIN` + `REACTION_SPREAD`); `perceive()` reads the
  rival's center out of `brain.seen` in `src/systems/mistBattle/autoBattle.js`.
- **Not:** the think interval (`THINK_INTERVAL`, how often a body re-decides its target, slot
  and goal); an enemy's windup; anything in Act 1, where the Trine follows the player.

### Dragon Spirit
- **Definition:** The passive consumable (Fire Essence + Scale, either order) that calls up
  the Echo while it is equipped in a consumable slot. It never triggers and is never spent;
  unequipping it sends the Echo away.
- **In code:** `ITEMS['ᛝ']` (`passive: true`, `dragonSpirit: true`), read by
  `DragonSpiritSystem.isEquipped()` from `inventorySystem.equippedConsumables`.
- **Not:** a drunk or timed buff; the Fire Essence or Scale ingredients themselves.

### Echo
- **Definition:** The player's twin, called up by an equipped Dragon Spirit: it stands one cell to
  the side of the player's facing and fires every mirrorable weapon a second time from its own
  spot. It shares the player's HP: an enemy attack landing on it hurts the player and breaks
  it, and a broken Echo returns when the player enters REST. Enemies never target it.
- **In code:** `DragonSpiritSystem` (`isEquipped()` / `broken` / `present`, the `carrier` its attacks
  are built from); drawn by `drawEcho` (`src/rendering/effects/EchoDraw.js`). Mirrors through
  `src/systems/mirroredWeapon.js` (`canMirror`), the same shape as a Flank.
- **Not:** a Flank (no body or HP of its own, never part of the Trine); a Companion.

### NPC
- **Definition:** A non-hostile character that inhabits rooms and interacts with the
  player through dialogue or errands. Each NPC has a unique archetype and role.
- **In code:** base class `NeutralCharacter` in `src/entities/NeutralCharacter.js`; subclasses
  include `Leshy`, `Rusalka`, `Witch`, `Fisherman`, `WiseFellow`, `Fairy`, and others. Defined
  in `src/data/neutralRooms.js`; spawned via `NeutralRoomSystem`.
- **Not:** an Enemy (NPCs are non-hostile); not a Companion (NPCs don't follow the player).

### Jeweler
- **Definition:** The NPC (`J`) who makes Gem Necklaces and the Rainbow Necklace from the
  player's gems and coins, without a String. First found collapsed in the J Room, begging
  for water. A Bottle of Water or a Health Potion refreshes them for the rest of the run, and
  from then on they sit beside the Shopkeeper in every Settlement.
- **In code:** `Jeweler` (`src/entities/Jeweler.js`, a `NeutralCharacter`). The water hand-off
  and wares modal are in `JewelerSystem`; the wares are `JEWELER_WARES` and the accepted drinks
  `JEWELER_DRINKS` (`src/data/jewelerWares.js`); the overlay is `JewelerOverlay`. Run flag
  `game.jewelerRefreshed` (Reset Registry, `run` scope). Settlement seat: the `shopkeeper`
  branch of `HutSystem.generateHutInterior` (`behindCounter: true`).
- **Not:** the Shopkeeper (fixed necklace wares that never sell out, paid partly in gems); not a
  Gravejumper, which is the enemy that shares the `J` glyph.

### The Attuned
- **Definition:** The harp (`⍦`) of Red's Dungeon. It waits on a pedestal on Basement 3, joins the
  player who comes near (it can't be refused), and floats at their shoulder from floor to floor. It
  can't leave the Dungeon: climbing out gets "Too bright!", and it is found on its pedestal again. The
  harp and its music show through a dark floor. The Branch's door to the Pyramid opens only while it
  is with the player. Near enemies it leaves the shoulder, floats from one to the next, and plays three
  parallel sine waves of notes at each: they pass through enemies, stop at walls, and hurt each enemy
  once. It never plays to a hidden enemy, and nothing can hurt it. It is a false companion, the twin of the Chained and the true boss: every chain broken, it turns its music on the player, until the Chained breaks it apart. Either ending of the Chained's fight leaves it gone for the run, its pedestal empty.
- **In code:** `AttunedSystem` (`src/systems/AttunedSystem.js`), drawn by `drawAttuned`
  (`src/rendering/effects/AttunedDraw.js`); its attack is `src/systems/attunedMusic.js`. `interiorState.attuned` holds its floor and whether it has
  joined; `attunedPedestal.basement` in the Dungeon Recipe chooses the Basement. Design:
  `claudedocs/dungeon-boss-red.md`.
- **Not:** an item (it is never in a slot or the inventory); a companion in `CompanionSystem`.

### The Chained
- **Definition:** Red's Dungeon Boss, fought in Red's Vault. A grotesque face and two massive arms,
  each chained to a staple in the Vault's side wall. It strains toward the Attuned with slow,
  weighted steps and swings wildly at it, never at the player; on the player's shoulder that looks
  the same, and a swing hurts a player standing in its way. It has no eyes. The harp's
  music and the player's hits both hurt it; it has one phase. It is bound low in the Vault, and its
  chains keep the top nine rows, by the way in, out of reach. The player's companions leave it alone. Each chain is driven into a
  staple, and only the Cinder Hammer breaks one, struck at its staple; any other weapon glances off
  with `!`. A broken chain's arm hangs still. It looks like the boss; the Attuned is the true one.
  Its fight ends one of two ways, once per run. Killed (by the harp, the player or both), the Attuned
  disappears and the Vault holds nothing. Every chain broken, the pure ending: it sinks and waits,
  untouchable, while the Attuned plays at the player for 20 seconds; then it rises, holds the harp
  overhead in both arms until it breaks apart, and drops Sacred Alloy. Design:
  `claudedocs/dungeon-boss-red.md`.
- **In code:** `TheChained` (`src/entities/TheChained.js`; its pure ending is `ending`), its encounter
  `TheChainedSystem` (held by `DungeonBossSystem` as `theChained`), drawn by `TheChainedRenderer`;
  look in `RED_CHAINED_SPEC` (`src/data/dungeonBosses/red.js`). `companionsLeaveAlone` keeps
  companions off it (`isCompanionTarget`). The staples are `TheChainedSystem.staples` (wall
  fixtures, struck through `onStapleHit`); the Cinder Hammer's `breaksChains` flag is what breaks a
  chain. Run flag `game.chainedEndingThisRun`, `'killed'` or `'pure'` (Reset Registry, `run`
  scope). Gate: `tools/check-dungeon-bosses.mjs`.
- **Not:** the Hoardmaw (Green's).

### Sacred Alloy
- **Definition:** The ingredient the Chained drops in Red's pure ending, once it has broken the
  Attuned apart. The Smith forges it with the Cinder Hammer into the Holy Hammer.
- **In code:** `A` in `INGREDIENTS` (`src/data/ingredients.js`); dropped by
  `TheChainedSystem._harpBroken`.
- **Not:** the Mourner, the gray enemy that shares the `A` glyph; Metal (`M`).

### Holy Hammer
- **Definition:** JUDGMENT's pure item, one of the pure three (`zone-cosmology.md`). The Smith
  forges it from the Cinder Hammer and the Chained's Sacred Alloy, and it comes from nowhere else.
  A hit on an undead enemy does double damage, and `SMITE` floats over it (Proposed).
- **In code:** `⫧` in `ITEMS` (`src/data/items.js`), `forgedOnly`, `slaysAffinity: 'undead'`; the
  bonus is `applyAffinityDamageBonus` (`src/systems/affinityDamageBonus.js`), called from
  `CombatSystem`'s melee hit. `HOLY_HAMMER` in `SmithSystem`.
- **Not:** the Cinder Hammer (`⫪`, fire) or the Onyx Hammer (`⬢`), the True 3's Instinct items it
  is made from.

### Smith
- **Definition:** The NPC (`S`) who works the Forge Room in Red's Dungeon. For an Onyx Hammer and one
  gem of any kind they forge the Cinder Hammer, which comes from nowhere else. They take the
  cheapest gem carried. PERSUADE waives the gem, never the hammer. For the Cinder Hammer and
  Sacred Alloy they forge the Holy Hammer; a player carrying the Cinder Hammer is offered that
  first. PERSUADE waives none of it.
- **In code:** `Smith` (`src/entities/Smith.js`, a `NeutralCharacter`). The trade is in `SmithSystem`
  (`src/systems/SmithSystem.js`), one entry per forge in `SMITH_FORGES`; the overlay is
  `SmithOverlay`. `forgedOnly: true` on `⫪` in
  `ITEMS` keeps it out of weapon tiers, transmutation and Canon recipes.
- **Not:** the Jeweler or Shopkeeper (they sell wares); the Dragon Forge, which has no one at it;
  the Weapons Master.

### J Room
- **Definition:** The yellow-only exit letter `J`: an enemy-free clearing where the parched
  Jeweler lies. Once the Jeweler is refreshed, J is retired for the run. It is never rolled
  again, and the Sword of the Letter skips it.
- **In code:** `EXIT_LETTERS.J` (`roomType: 'JEWELER'`), `ROOM_TYPES.JEWELER`,
  `generateJewelerRoom` (`src/systems/roomFeatures.js`), template `LETTER_TEMPLATES.J`.
  Retirement is `isLetterRetired` (`src/systems/ExitSystem.js`), read by
  `getLetterWeightsForZone` and `cycleExitLetter`.
- **Not:** a Settlement (S); the J Room has no huts.

### Dig
- **Definition:** A tamed rat with no target walks to a nearby mud tile and digs it for 3s.
  The dig has a 20% chance to unearth one plant Ingredient (Root, Leaf, Herb, Stick, Sap).
  Each tile can be dug once. A hostile coming into range ends the dig.
- **In code:** `NPCRat` state `'dig'` (`_updateDig`, `DIG_*` constants);
  `BackgroundObject.ratDug` marks a dug tile; `CompanionSystem.updateTamedRats` spawns the find.
- **Not:** a harvest (no tool, no player action); not an Enemy State (NPCRat has its own FSM).

### Captive
- **Definition:** The unlockable character a zone's first Miniboss room gives up: an `@` in that
  character's color, held in a 5x5 Cage that lands near the room's center when the room clears. It
  paces inside, leaning toward the player. The first SPACE breaks the Cage; the second recruits the
  character. The room's exits stay open while the Cage stands, shut when it breaks, and open again
  once the character is recruited.
- **In code:** `Captive` (`src/entities/Captive.js`); `CaptiveSystem` places it and resolves both
  interactions; `game.captives` holds the room's Captives.
- **Not:** a Companion (a Captive joins the playable roster); a Neutral Room NPC.

### Feral Gray
- **Definition:** The sixth, hidden hero, a gray `@` held in one of the Gray Dungeon's cells. The
  stairs that lead there are marked in a gray that barely differs from an unmarked stair's. Feral
  Gray has 20 max HP, where the others start at 10, and no dodge roll. Holding the roll direction charges a leap and letting go launches it; an
  uncharged one still flies. Nothing stops it in the air, and damage still lands. The first enemy it
  touches is pinned the way a Trident pins and struck three times for 1 HP, whatever is equipped; a
  Boss is struck but not pinned. In that hold, damage or losing control lets the enemy go. Every
  weapon does 1 less damage for Feral Gray, down to 0. With no weapon in hand the Punch is a scratch
  at twice its pace, left hand then right, repeated while SPACE is held, and the hand stays on its
  empty slot. In the Mist Battle a Flank leaps uncharged where others would roll.
- **In code:** `CHARACTER_TYPES.gray` (`src/data/characters.js`); `LeapSystem` (the charge, flight
  and hold; `player.leap`, `src/systems/leap.js`); `PunchSystem` (`SCRATCH_*`, `punch.scratch`) and
  `drawScratch` (`MeleeAttackDraw.js`); `weakenWeaponHit` (`src/systems/weaponWeakness.js`,
  `player.weaponDamagePenalty`).
- **Not:** the Gray King; a Captive (a Cage in a cell holds one until rescued).

### Forest
- **Definition:** The F room, in the green, cyan and gray zones. The bottom half is a clearing
  with an Axe in a stump; the top half is a wood that thickens toward the north wall. Wolves and one
  Falcon live in it. One tree glints and drops the Snipe Charm when it falls, and one holds the
  Forest Portal. Felling fifteen trees, or setting one alight, brings the Ent.
- **In code:** `ROOM_TYPES.FOREST`; zones in `forestGrowsIn` (`src/data/exitLetters.js`); laid out
  and run by `ForestSystem`, state on `room.forest` (Room-scoped); the glint and the portal are
  drawn by the `forestTrees` Frame Pass (`src/rendering/effects/ForestDraw.js`).
  `tools/check-forest.mjs` plays it through.
- **Not:** the Fairy Fountain, which also takes the letter F but only behind an exit a fairy
  has dusted (`exit.fountain`, `ROOM_TYPES.FOUNTAIN`).

### Forest Portal
- **Definition:** The way through one tree in a Forest. Walked into from below, the green and cyan
  ones lead to a Forest in the Gray, and the Gray's leads to a Forest in Cyan. Nothing shows it but
  the Spectacles; the Compass points at it. It is gone once its tree is felled or burned, and a
  Cursed Run grows none.
- **In code:** `room.forest.portalTree`; `ForestSystem.portalPosition` and `_warp`
  (`performCrossZoneWarp`).
- **Not:** an exit; a fairy-dusted exit; the exit-warp animation.

### Ent
- **Definition:** What a Forest sends after whoever harms it. It pursues the player in large, delayed
  steps: it stands, lifts a leg while a line shows where the step will land, then comes down hard.
  Nothing interrupts a step, and everything but fire deals it 0. It never holds the exits shut, so
  leaving is an answer. Companions leave it alone.
- **In code:** `Ent extends Enemy` (`src/entities/Ent.js`, `'2'` in `src/data/enemies.js`);
  raised by `ForestSystem._raiseEnt`; `room.forest.ent`. A hit counts as fire through
  `opts.fire` on `takeDamage`, which CombatSystem sets from `isFire` (`torchIgnition.js`); burn
  also hurts it. A blast is not fire.
- **Not:** the Leshy; a Boss.

### Snipe Charm
- **Definition:** What a Forest's glinting tree drops (❧). Once the player has tossed it (SPACE or SHIFT), a wild
  crow, a Falcon or a Thunder Hawk comes to it and joins the player as a Companion. The charm is spent.
- **In code:** `birdLure` on its ITEMS entry, tested with `isBirdLure` (`src/systems/feed.js`);
  `CompanionSystem` for crows and Falcons, `src/systems/snipeCharm.js` for the Thunder Hawk.
- **Not:** Feed (nothing eats it, and rats ignore it); the charm status; the Charm Lure trap.

### Falcon
- **Definition:** A wild bird found only in the Forest. It is no enemy, ignores Feed, and joins the
  player only for a Snipe Charm. As a Companion its dive is faster, harder and surer than a
  crow's, and much rarer.
- **In code:** a `Crow` with `kind: 'falcon'`; each bird's look and dive are in `BIRDS`
  (`src/data/birds.js`).
- **Not:** the Thunder Hawk, which is an enemy until charmed (`kind: 'hawk'` after).

### Zenith
- **Definition:** Green's Z room (the Gray's Z opens onto a room of its own). A mountain summit with no enemies: five
  Zenith Platforms, one in each character's color, climb its trail in zone order (the Gold Hero at
  the head of the south steps, Cyan on the summit), each tied to the summit cairn by a line of pennants.
  The south steps are the only way up. From below, the top inside the foot cliff is unseen
  (black, whoever stands there included); once the player is above the steps, mist (the Gray's
  motes) sinks the low ground round the mountain instead. Rare, and more common the more characters are living; once
  the Zenith Gathering is done the letter is never offered again that run.
- **In code:** `ROOM_TYPES.ZENITH`; `EXIT_LETTERS.Z` (weight × living characters in
  `ExitSystem.getLetterWeightsForZone`, retired by `isLetterRetired` on `game.zenithGathered`);
  laid out by `ZenithSystem.generateZenithRoom` from `ZENITH_SUMMIT_MAP` (`src/data/zenithSummit.js`),
  state on `room.zenith` (Room-scoped). The levels are `room.zenith.above` / `clouds` / `cloudCover`,
  drawn by the `zenithLevels` Frame Pass with the shared `src/rendering/effects/MistMotes.js`.
- **Not:** a Neutral Room; the Settlement's "gathering" (S's spell text); the Gray's mist (the same
  motes, but it obscures; here it only marks height).

### Zenith Platform
- **Definition:** One of the Zenith's five stations on the summit trail, marked by a spot glyph in
  one character's color (filled when that character is there, hollow while it waits). Every
  living character not being played stands on their own while the player is in the room;
  the played character's platform waits empty for the player. While they wait, energy runs up
  each present character's pennant line in turn: only the pennants at the pulse light, in that
  character's color, and the cairn flashes that color as each pulse arrives. A missing
  character's line stays dark.
- **In code:** `room.zenith.platforms` (`ZenithSystem`), drawn by the `zenithPlatforms` (ground)
  and `zenithGathering` (combat) Frame Passes (`src/rendering/effects/ZenithDraw.js`).
- **Not:** the Metal Platform; the dungeon Platform plank; a solid object (the standing
  characters are drawn, not bodies).

### Zenith Gathering
- **Definition:** What happens when the player stands on their own Zenith Platform with all four
  other characters on theirs: a mote climbs each platform's pennant line to the summit cairn, they
  meet in a burst of the five colors, the cairn turns gold for the rest of the run, and every character gains +5 max HP for the rest of the run.
- **In code:** `ZenithSystem.update` (`'waiting'` → `'converging'` → `'gathered'`);
  `game.zenithGathered` (Reset Scope `run`); each loadout's `zenithMaxHp`, applied as
  `player.zenithMaxHpBonus` by `EquipmentEffectsSystem`.
- **Not:** a Boss reward (`bossMaxHp`, one character); a Passive.

### Cage Drop
- **Definition:** A Captive's arrival. The Cage appears five cells above its landing spot, already
  moving down, accelerates, and slams into the floor with a dust cloud and a screen shake. It can't
  be interacted with until it lands.
- **In code:** `Captive.updateFall` (`falling`, `fallOffset`, `fallVelocity`);
  `CaptiveSystem._onCageLanded`.
- **Not:** a Boss's Telegraph; the Cage does no damage and stays non-solid.

### Boss
- **Definition:** An Enemy that appears at a zone-specific depth threshold and must be defeated
  to progress deeper. Bosses have enhanced drops (guaranteed Mana) and special behavior.
- **In code:** `isBoss` flag read off the instance first, shared data second
  (`enemy.isBoss || enemy.data?.isBoss` — #215). Set on the instance by the roomFeatures boss
  spawn paths; the Centipede head ships its own data object with the flag. Checked via
  `ZoneSystem.isBossReady(zone, depth)`; room type `BOSS_ROOM` generated when conditions are
  met. Boss-spawned enemies carry `isBossEntity` flag. Every rule that treats a Boss (or a part
  of one) differently asks one predicate, `countsAsBoss(enemy)` (`src/entities/bossTest.js`):
  true for `isBoss` on the instance or its data, `isBossEntity`, or `tier: 'boss'` in its data.
  Defeating a zone Boss gives the character who did it +3 max HP for the rest of the run
  (`BossSystem._grantBossMaxHp` → the loadout's `bossMaxHp`, applied as `player.bossMaxHpBonus`
  by `EquipmentEffectsSystem`), on top of the boss's own reward.
- **Not:** just a difficult Enemy; a Boss is a gated milestone tied to zone depth. Not a
  Dungeon Boss (interior encounter, own system) or a Miniboss (`BOSS_ENCOUNTERS` B-room
  variant).

### Boss Phase
- **Definition:** A Boss's HP-threshold escalation tier. Every zone Boss has one or more; the
  Storm Eye's three phases run the same patterns, faster each time.
- **In code:** `bossPhase` (1-based) on the Boss entity, mirrored on `BossSystem.bossPhase`. The
  Storm Eye crosses at 66% / 33% HP (`StormEye._checkPhase`), grants 0.6s i-frames, and scales
  every step's timer by `PHASE_TIME_SCALE` and field spin by `PHASE_REVOLUTION`.
- **Not:** an Enemy State (Bosses run their own cycle outside the State spine), and not the
  Mist Battle's Acts.

### Storm Eye
- **Definition:** The yellow zone Boss (⛯, a Kracko reference): an eye inside a living storm
  that cycles through Storm Forms. Its glyph carries the personality — an impatient sine wobble
  around its root, a mood windup per form, and ⛭ (pupil turned white) while it channels.
- **In code:** `src/entities/StormEye.js` (Enemy subclass, `state = 'boss'`, `isBossEntity`);
  `BossSystem.stormEye`; arena from `roomFeatures.stampStormEyeArena` (`room.calmWind`).
  Cycle step is `cycleStep` = `'windup' | 'attack' | 'calm'`. It flies (`data.float`: water,
  electrified or not, never touches it) and its own lightning passes it by; other electricity
  hurts it as usual.
- **Not:** Pandora's Box (the affinity-rotating yellow boss it replaced, 2026-10-08), and not
  the ambient Sandstorm.

### Spike Ball
- **Definition:** The iron ball (✸) that ends every Gale and stays in the Storm Eye's arena for
  good. Touching one costs exactly 1 HP, armor or not; a dodge avoids it. Wind Fields blow it
  about, lightning or live water charges it (a bolt also throws it once at the player), and any
  melee blow knocks it a few cells in a low arc. Knocked into the Storm Eye it breaks the windup
  or attack and hurts the eye. A Black Hole that sucks one in fast enough breaks itself,
  unhurt; a slower one is held against the eye, ready to be struck.
- **In code:** `src/systems/SpikeBallSystem.js`, owned by `BossSystem.spikeBallSystem`; the balls
  are `room.spikeBalls`; `StormEye.interrupt()`; drawn by the `spikeBalls` Frame Pass.
- **Not:** the Gale's debris (ordinary projectiles), and not a rolling rock (BoulderSystem).

### Storm Form
- **Definition:** One of the Storm Eye's four attack identities, drawn at random with no
  immediate repeat: **Cyclone** (swirl; core contact strips all equipped gear and the wind
  carries it), **Gale** (sweeping gust cone; pillars cast a wind shadow), **Thundercloud** (the
  eye rises, trails the player, and strikes underneath), **Black Hole** (suction a dodge roll
  doesn't escape, at one steady speed anywhere in the arena; core contact hits and flings; each
  one leaves a permanent pool of shallow water, `roomFeatures.stampStormPool`).
- **In code:** `stormEye.form` = `'cyclone' | 'gale' | 'thundercloud' | 'blackHole'`
  (`StormEye._pickForm`).
- **Not:** a Boss Phase — every form appears in every phase.

### Calm
- **Definition:** The Storm Eye's vulnerable window after each Storm Form's attack, when its
  wind dies. The only time it takes damage; each form signals it in its own way.
- **In code:** `stormEye.cycleStep === 'calm'`; `StormEye.vulnerable` (calm, not `aloft`, no
  i-frames) gates `takeDamage`.
- **Not:** Recover (the Enemy State) — Calm is the boss-cycle analogue, outside the State spine.

### Wind Field
- **Definition:** A local, transient force source — swirl, gust, or suction — that pushes the
  player, enemies, floor items and projectiles, drawn as motes that follow the same shape.
  Simplified analytic forces, not a fluid sim.
- **In code:** `src/systems/WindFieldSystem.js`, owned by `BossSystem.windFieldSystem`
  (`setField(id, spec)` / `forceAt` / `pushProjectile`); motes drawn by the `windField` Frame
  Pass. A `rollProof` field still pushes a rolling player. A field with `carrySpeed` moves the
  player at that fixed speed (`player.windCarry`) instead of forcing them. Entities flagged `aloft` (the
  Thundercloud) are over shots and swings.
- **Not:** the Sandstorm (`SandstormSystem` — one room-global direction, pushes only player and
  enemies); a `calmWind` room switches the Sandstorm off.

### Freeze-Over
- **Definition:** The one-shot event that flips the cyan boss arena into its second phase. The
  Frosted Maw runs its own ice-hammer thaw backwards, freezing every water tile on the lake
  permanently and raising a closed ring of Hummocks around the shoreline. The player is left
  standing on the sheet with no exit.
- **In code:** armed at `LAKE_BOSS_PHASE2_HP_THRESHOLD` (40% HP) by
  `BossSystem._checkLakePhaseTransition()`; carried as the payload of the next hammer slam
  (`LakeBoss.pendingFreezeOver`). Fires the existing ice shockwave with `mode: 'freeze'`, then
  `_raiseHummocks()` and `LakeBoss.transitionToPhase(2)`.
- **Not:** an ordinary freeze status effect, and not reversible — the sheet never thaws on its
  own. Declines to fire if the player is standing on land (that would cage them out of the
  arena); the boss stays armed and tries again.

### Stalk
- **Definition:** The Frosted Maw's phase-2 pursuit. The boss tracks the player's live position
  from beneath the frozen sheet, visible only as a shadow under the ice. Replaces phase 1's
  random surfacing — you cannot Anticipate a coin flip.
- **In code:** `LakeBoss` state `'stalking'`, `_updateStalking()`. Moves at `STALK_SPEED`
  toward the player each frame; ends on proximity (`BREACH_RANGE_SQ`), after `STALK_LIMIT`
  from where it dove, or on `STALK_TIMEOUT`. In phase 2.5 the first `ICE_BREACHES` Stalks of
  each round go for the deep ice near the player instead (`_iceQuarry()`), and it stays under
  after each.
  Untargetable throughout, via `LakeBoss.isSubmerged()` — the one predicate the renderer (no
  body, just a shadow), `getHitbox()` (nothing to connect with), and the i-frames all read, so
  they cannot drift apart.
- **Not:** an Enemy State. `LakeBoss` is a bespoke entity that does not run
  `EnemyStateMachine`, so `stalking` does not extend the closed State set below.

### Frost Lunge
- **Definition:** How the Ice Wraith closes on a player it could never catch at float speed.
  From 2–6 cells away, with the player in its vision cone (or from any facing once it has been
  hit), it holds still for a beat with a windup line drawn toward the player (the Charge's tell),
  then locks its heading, looses a **Frost Line** along it (the Wraith's damage plus one freeze
  pip) and rushes straight down it. Stepping off the line dodges it. Reaching attack range
  mid-rush latches it through the ordinary sap.
- **In code:** `src/entities/enemyMechanics/FrostLungeMechanic.js`, configured by
  `ENEMIES['X'].frostLunge`. `frostLungePhase` is `'idle'`, `'windup'` or `'lunge'`;
  `frostLungeAngle` is the heading locked when the lunge begins, and `drawFrostLungeTelegraph`
  (`LungeTelegraphDraw.js`) draws the windup line. The Frost
  Line is an `enemy_projectile` carrying `statusOnHit: 'freeze'`, which CombatSystem applies.
  Stun, freeze, zap, sleep and knockback call `FrostLungeMechanic.interrupt()`.
- **Not:** an Enemy State; the phases run inside the mechanic and suspend the rest of the AI.
  Not a Charge either: it ends in a latch, not a hit, and never stuns on a wall.

### Invisible
- **Definition:** An Enemy that is not drawn at all. It is still there: still hittable, still
  counted toward room clear. Anything that points the player at enemies passes it over —
  offscreen arrows, LOOKHERE, the camera zoom, and a keen weapon's aim. Its death is always
  drawn. The Sniper is Invisible while it relocates. The Ice Wraith is Invisible while it closes
  in and shows itself to attack: it is visible while any attack is under way (a Frost Lunge, a
  sap latch, a Strike or its windup) and while its target is within its reveal range, so its tell
  is always seen before its attack, and it deals no damage while Invisible.
- **In code:** `enemy.invisible`, written only by the mechanic that owns the enemy's
  concealment (`SniperMechanic`'s `hidden` sub-state, `InvisibleApproachMechanic`). Read by
  `ExploreRenderer.renderEnemy` (fades through `stepConcealmentAlpha`) and `isConcealedEnemy`
  (`src/systems/enemyConcealment.js`), which `KeenAim`, `OffscreenEnemyIndicators`,
  `lookHere` and `CameraZoomSystem` consult. Replaces the Sniper-only `sniperHidden`. The Ice Wraith's rule is `InvisibleApproachMechanic`, configured by
  `data.invisibleApproach` (`enabled`, `revealRange` in px, default 6 cells) and updated from
  `EnemyUpdateSystem._runEnemyLoop` right after the enemy's tick, before CombatSystem consumes
  the tick's result, so a damaging tick always leaves the enemy visible.
- **Not:** intangible (hits land); a disguise (a mimic or a shelled turtle is drawn, as
  something else); tall-grass stealth (a fade from where the enemy stands, not a property of
  the enemy) — though all of these are concealed, the wider `isConcealedEnemy` set.

### Dart
- **Definition:** A rapid attack and retreat. The enemy holds still for a short tell, darts at
  the target much faster than it moves, and its body is the hitbox for as long as the dart
  lasts. Touching the target (or running out of dart time) turns it straight around into a
  retreat, then it waits out a cooldown. The Cursed-run Fairy (`'*'`) is the first user.
- **In code:** `src/entities/enemyMechanics/DartMechanic.js`, configured by `data.dart`.
  `dartPhase` is `'idle'`, `'tell'`, `'dart'` or `'retreat'`. Contact is resolved by
  `DartMechanic.resolveContact()` from `EnemyUpdateSystem`. Stun, freeze, zap, sleep and
  knockback call `DartMechanic.interrupt()`.
- **Not:** an Enemy State; the phases run inside the mechanic and suspend the rest of the AI.
  Not a Frost Lunge: there is no projectile, and it always turns back after contact.

### Dash Interrupt
- **Definition:** What ends every dash an Enemy commits to (a Charge's windup or rush, a Leap's
  windup, a Frost Lunge, a Dart): full sleep, stun, zap, freeze, knockback, and a Tortoise ducking
  into its shell. The dash stops and its cooldown is paid, so it never resumes once the Enemy
  recovers. A Leap already in the air is committed and lands.
- **In code:** `interruptDashes(enemy)` (`src/entities/enemyMechanics/dashInterrupt.js`), which
  calls each dash mechanic's `interrupt()`. Called from `Enemy.update` (before the leap updates,
  while the AI is halted), `PhysicsSystem` knockback and `ShellFormMechanic.onDamaged`. A new dash
  mechanic is added to that one function.
- **Not:** a melee interrupt (`ChargeMechanic.onMeleeInterrupted`, a Strike windup cut short).

### Merge
- **Definition:** Two Slimes whose glyphs touch become one Slime holding both their HP and max HP,
  the way a Giant Slime's split children re-merge with it. The one absorbed is gone, not killed,
  and drops nothing. A split child still tied to its living Giant Slime merges only with it, and
  a Slime in iframes (just struck) waits.
- **In code:** `src/entities/enemyMechanics/MergeMechanic.js`, opted in by `data.mergeOnContact`
  (the Slime `'o'`); contact is `glyphsTouch`. The absorbed Slime takes `absorbedByParent = true`
  and `hp = 0`, the same no-drop path `ReformMechanic` uses.
- **Not:** Reform (`ReformMechanic`, a split child returning to its Giant Slime); not a Giant Slime
  (a merged Slime stays a Slime, only tougher).

### Breach
- **Definition:** The Frosted Maw crashing up through the ice at the player's feet — its whole
  bulk erupting through the floor the player is standing on. Crushes everything within
  `BREACH_RADIUS` (the boss's own half-width plus a cell) for heavy damage, throwing shattered
  sheet outward. A held telegraph precedes it: this is the anticipation window the zone's verb
  asks for, and the attack is meant to be avoided rather than absorbed.
- **In code:** `LakeBoss` state `'breaching'`, `_updateBreaching()` / `_fireBreach()`.
  `BREACH_TELEGRAPH` counts down while `BossRenderer._drawBreachTelegraph` spreads cracks over
  the exact disc, then `BossSystem._landCrush()` deals `BREACH_DAMAGE` once to a player on
  that disc (scenery doesn't block it), alongside two staggered rings of harmless debris, and a Lead opens across the same radius. Leaves the
  boss Surfaced, enraged, and vulnerable across the water it just opened.
- **Not:** the phase-1 hammer slam, which lands where the boss surfaced rather than where the
  player is standing, and which is a narrow jaw clamp rather than a disc.

### Lead
- **Definition:** The hole a Breach punches in the frozen lake (the polar term for a fissure in
  pack ice). Opens across the full `BREACH_RADIUS`, so it is exactly as wide as the destruction
  the player just watched. Leads never close, so every Breach permanently removes floor — the
  depleting sheet is phase 2's clock. Because a Breach lands on the player, the player authors
  the erosion pattern.
- **In code:** `BackgroundObject.isLead`, set by `BossSystem._openLead()`. Permanence is
  enforced in `BackgroundObject.setWaterState`, which refuses `'frozen'` on a Lead — freezing
  has seven entry points, including the boss's own ice stream, and the guard has to sit at the
  funnel or the boss repairs the floor it is destroying. Thawing a Lead is still allowed.
- **Not:** a Pond or an Aquifer; a Lead is combat-time damage to a frozen surface, cleared with
  the rest of the arena when the boss dies.

### Hummock
- **Definition:** A wall of piled broken ice (the polar term). Raised along the whole shoreline
  by the Freeze-Over to cage the player on the lake for the rest of the fight.
- **In code:** Background Object `'"'` in `BACKGROUND_OBJECTS`; solid and indestructible.
  Placed by `BossSystem._raiseHummocks()`, which replaces any non-solid shoreline decoration
  standing in the ring so the cage is closed, and torn down by `_clearLakeArena()` on defeat.
- **Not:** a Ridge — that name belongs to `RidgeSystem.js`. Not permanent terrain either; a
  Hummock exists only for the duration of the encounter.

### Maw Shadow
- **Definition:** The Frosted Maw seen only as darkness moving beneath water or ice. Two rooms
  show it: the Aquifer's cyan lake arena, where it drifts until a fishing cast wakes the real
  Boss, and the cyan Ascent, where it drifts under the frozen pond and erupts every few seconds:
  the ice above it shakes, breaks to open water, and a cone of freeze shots flies at the player.
  It vanishes when the Ascent is cleared.
- **In code:** Drawn by `drawSubmergedShadow()` (`AscentRenderHelpers.js`), the same darkening
  the submerged Lake Boss uses. Aquifer arena: `room.mawShadow`, driven by `MawShadowSystem`.
  Ascent: `room.ascentIce.mawShadow`, driven by `IceAscentSystem`. The Ascent's Shadow is kept
  off `room.mawShadow` on purpose, because that field is what `FishingSystem` wakes into the
  Boss fight.
- **Not:** an enemy; it has no hitbox and cannot be damaged. The holes it breaks are not Leads.
  They are plain water that any freeze can close again.

### Slope
- **Definition:** A terrain cell that pushes anything standing on it downhill in one cardinal
  direction, drawn as an arrow glyph (`ʌ v < >`). Slopes are how the Ascent reads height: a belt
  of Slopes facing outward is a plateau, and a ring of Slopes facing inward is a Pit.
- **In code:** `BackgroundObject.slope` + `slopeDirection`, built by
  `roomFeatures.makeSlopeTile()`. The push is a constant `SLOPE_ACCEL` in `PhysicsSystem`.
  `stampSlopeBelt()` lays the plateau belt, and `stampPit()` lays a Pit's ring.
  `SlopeFlightSystem` bends what flies over a Slope: flying downhill, arrows gain speed, bullets
  gain range and thrown weapons slow less; uphill is the reverse, and crossing it does nothing.
- **Not:** the yellow zone's river Current, which also pushes but is water.

### Pit
- **Definition:** Low ground ringed by inward Slopes. Projectiles in flight pass over anyone
  standing in a Pit, so a Pit is cover: drop in to let a volley pass, then step out to shoot
  back. The cover works both ways, so an enemy in a Pit is also safe from the player's shots.
  It does not apply to a shot fired from inside the same Pit as its target, and melee always
  reaches into one. A shot's height is fixed when it is fired: moving after the trigger does
  not change what it sails over. The cyan Ascent has three; the Sniper fight is meant to
  reuse them as bunkers.
- **In code:** `room.pits = [{ col, row, radius }]`, stamped by `roomFeatures.stampPit()`.
  Membership and the pass-over rule live in `src/systems/pits.js` (`pitAt`, `pitOf`,
  `tagLaunchPit`, `projectileSailsOver`). Every launch site stamps `proj.launchPit`;
  `CombatSystem` consults the rule in both projectile-hit loops.
- **Not:** a Sinkhole or any hole you fall into. A Pit is walkable floor; it is only lower.

### Dungeon Boss
- **Definition:** A Layer-2 boss encounter fought inside a Dungeon interior — the delve-capper,
  not a depth-gated surface Boss. The green one is a three-phase fight whose windows key
  to its zone's Legend-of-Three triad, capped by a temptation finale won by refusing, carrying
  one Game Changer. Red's, the Chained, is one phase, which projects the bad ending (user,
  2026-12-27), and ends killed or in the pure ending. New zones author data + art, not new systems. The green Dungeon Boss is
  the Hoardmaw.
- **In code:** `DungeonBossSystem` (orchestrator) + per-zone spec in
  `src/data/dungeonBosses/*.js`; composite body entity + dedicated renderer, like the zone
  bosses. The body rides `floor.enemies`, so the Dungeon interior loop is its sole driver and
  CombatSystem hit-tests it like any other enemy; the orchestrator is a pure consumer and
  never ticks the body itself (bug #216). That loop runs on double-seconds, so the entity
  converts once at its own `update()` boundary and its constants stay authored in real
  seconds.
- **Not:** a Boss (surface, `BossSystem`, depth-gated) or a Miniboss (`BOSS_ENCOUNTERS`
  B-room encounter).

### Toss
- **Definition:** Throwing the armed consumable as a ground pickup: keys 4–8 arm a slot, SHIFT
  press begins the throw charge, release flings the item. The staging gesture — pre-laying
  coins beside a seam or bread along a lane before a fight. Tossed items persist on dungeon
  floors for as long as that Dungeon lasts — its D-room, REST round trips included — and wipe
  when a new room replaces it (staging is per-Dungeon effort; the no-persistence law holds).
- **In code:** `TossSystem.startToss()`; charge rides TrapSystem's drop-throw pipeline ('drop'
  mode extended with a source descriptor carrying the Armed Consumable's Bottle Ref — a slot
  or a Bottle in Bottles). Lands via the standard
  pickup path with its cooldown. Weapon-held SHIFT behavior (drop) is unchanged — the Toss
  exists only with hands free. SPACE tosses an armed Snipe Charm the same way, since being put
  down is its only use. In the Alchemy Lab an armed potion neither tosses nor fires
  (`AlchemySystem.armedPotionInLab`); the Condenser reads it instead.
- **Not:** the held-item SHIFT drop; a trap deploy (that's SPACE); the Gold Breath coin
  discharge (which reuses the same gesture while cursed).

### Bottle
- **Definition:** Any consumable that is a bottle: the Empty Bottle, the liquid bottles
  (Water, Hot Water, Electrified Water, Magma, Mud, Fairy/Ember/Frost/Blight Water), the starter
  and finished potions, Steam Vial, Tonic, Venom Vial, Fairy in a Bottle,
  Fairy King in a Bottle and Fish in a Bottle. What the Alchemy Lab brews with and fills.
- **In code:** `bottle: true` on the ITEMS entry (`src/data/items.js`);
  `InventorySystem.isBottle(item)`. `npm run check:data` fails any `leavesBottle`,
  `emptyBottle` or `cauldronInput` item that isn't flagged.
- **Not:** a slot consumable by nature — a Bottle sits in a slot only when equipped there.

### Bottles
- **Definition:** The player's store of every carried Bottle not equipped in a consumable
  slot. Uncapped; never the slot-choice prompt. A Bottle that comes to hand (pickup, craft,
  bake) takes a free consumable slot first, unless a twin or its Exclusive Group already holds
  one; Bottles holds the rest. A picked-up Empty Bottle comes to hand armed, ready to fill.
  A Bottle in Bottles is used directly (arm it, SPACE drinks/throws/fills, SHIFT tosses) but
  never auto-fires — equipping it into a slot is
  what buys the emergency triggers (heal threshold, ⚱ revive, ♔ heal-on-hit). Run-scoped:
  rides REST↔EXPLORE, cleared on death.
- **In code:** `inventorySystem.bottles` (cleared in `handleGameOver`). Operations in
  `src/systems/BottlesSystem.js` — `trigger` (drink/throw with `slotIndex: null` on the
  windup), `replaceAt`/`putAt` (fill or brew in place), `findRef`/`emptyBottleRef`/`refOf`,
  `allRefs` (every carried Bottle, slots included), `coolHotWater`. Free-slot routing:
  `BottlesSystem.stow` / `equipIntoFreeSlot`; a picked-up Empty Bottle comes to hand armed
  (`pickUp`). A Bottle Ref names one Bottle wherever it sits: `{ source: 'bottles', item }` or `{ source: 'slot', index }`.
  Routing helpers on InventorySystem (`stashUnequipped`, `removeUnequipped`,
  `allUnequippedConsumables`) pick Bottles or `consumableInventory` per item. A reusable Bottle's
  cooldown in Bottles is `item.bottleCooldown`.
- **Not:** `consumableInventory` (the unequipped non-Bottle consumables); not a slot.

### Bottles column
- **Definition:** The `↕ BOTTLES` column of the TAB overlay, under the run timer: one glyph per
  stack of every carried Bottle — Bottles and equipped slot Bottles alike (stacked by glyph; Hot
  Water by rooms left) — a label under the title naming the highlighted stack, wrapping into a
  second column when long. While TAB is held the arrow keys walk it, and nothing moves or dodges the player;
  releasing TAB arms the highlighted stack: an equipped one arms its slot, otherwise the Bottle
  moves into a free consumable slot first when one can take it (that slot is armed), else it is
  armed from Bottles. A TAB peek with no
  arrow press arms nothing. No equip menu.
- **In code:** `src/systems/BottlesColumnSystem.js` (`rows`, `begin`/`stepArrow`/`commit`,
  cursor only); drawn by `InventoryOverlay._renderBottlesColumn`.
- **Not:** the slot equip menu; not a Frame Pass (HUD on the UI layer).

### Log
- **Definition:** The last 10 lines of what this run told the player and what the player did to
  Background Objects, newest first. The first kind are the alerts the pickup box showed. The pickup box
  shows only the newest alert, replacing the one before it; the Log is where a replaced one can
  still be read. While TAB is held, the left arrow opens it over the inventory (from the second
  Bottles column, left steps back to the first instead) and the right arrow closes it. An item's
  line always carries its name, even where the box showed a bare glyph or `×N`; an alert identical
  to the newest line isn't written twice. The second kind are the player's own blows, shots, touches
  and openings (SEARCHED A SHRUB, BROKE A BUSH, CUT TALL GRASS ×6, HIT A ROCK), which no box shows. They use LOOKHERE's
  names, so they tell no more than the glyph does; repeats count up on one line, and when the Log
  is full the oldest of them goes before any alert does. The lines are also in the page as unseen text, for
  screen readers and AI playtesters.
- **In code:** `src/systems/LogSystem.js` (`record`, called by `MenuSystem._showAlert`;
  `recordInteraction`, called by `objectLog.js`; `isOpen`; page text `#log-text`);
  arrows in `BottlesColumnSystem.stepArrow`; drawn by `InventoryOverlay._renderLog`.
- **Not:** floating words over the player, NPC speech or the narrator's text, none of which it
  records; not saved between runs.

### AI Play
- **Definition:** The game in turns, for an AI playtester that sees screenshots instead of motion.
  The world stands still until a turn is sent with `.`; keys pressed meanwhile are saved, then
  played back in order, and the world stands still again. A turn is cut short when the player is
  hurt, changes room or dies. On the title and after a death nothing pauses. F2 or the Beta
  Notebook turns it on; `AI_BRIEF` tells an AI how.
- **In code:** `beta/ai-play.js` (holds `performance.now()` still); status line `#ai-play-status`;
  brief in `beta/questions.js`.
- **Not:** a modal pause (`PauseSystem`); not the demo, which plays a recording.

### Armed Consumable
- **Definition:** What SPACE uses next instead of the weapon: a consumable slot armed with keys
  4–8, or a Bottle armed from Bottles. Arming one disarms the other; a weapon key disarms both.
  SPACE fires it (or fills an armed Empty Bottle at a liquid source, or catches a fairy in it);
  SHIFT tosses it.
- **In code:** `player.selectedConsumableIndex` (slot, -1 = none) and `player.armedBottle`
  (a Bottle in Bottles, or null). Every reader goes through
  `ConsumableTriggerSystem.armed()` → `{ item, source: 'slot'|'bottles', index }`;
  `armBottle`, `selectSlot`, `disarm`, `replaceArmed`.
- **Not:** the held weapon (`activeSlotIndex`); not an equip.

### Armed Glyph
- **Definition:** The Armed Consumable's glyph hovering over the player's head, bobbing — what
  SPACE will use is always in view, whichever source armed it.
- **In code:** the `armedGlyph` Frame Pass (`src/rendering/framePasses.js`, every owner) →
  `drawArmedGlyph` (`src/rendering/effects/ArmedGlyphDraw.js`).
- **Not:** a HUD slot highlight (the blinking slot box still marks an armed slot).

### Held Glyph
- **Definition:** A newly held weapon's glyph hovering over the player for a moment, at the Armed
  Glyph's spot. It ends early when the weapon does anything else, and an Armed Glyph hides it.
- **In code:** `HeldGlyphSystem` (`src/systems/HeldGlyphSystem.js`) → the `heldGlyph` Frame Pass →
  `drawHeldGlyph` (`src/rendering/effects/ArmedGlyphDraw.js`).
- **Not:** the Armed Glyph (always shown while a consumable is armed).

### Scripted Event
- **Definition:** A short scene an NPC plays out in front of the player — RPG Maker style. An
  actor, a condition, and a list of Event Commands run one after another, started by SPACE
  beside the actor while the condition holds. While it runs the player is locked: SPACE only
  closes the dialogue box so the next line can be told. It ends where it stands if the actor
  leaves the room or interior. The first is the Alchemist's Hot Water demo
  (`alchemist_hot_water_demo`).
- **In code:** `SCRIPTED_EVENTS` (`src/data/scriptedEvents.js`) — `{ id, actor, when,
  commands }`; run by `ScriptedEventSystem` (`src/systems/ScriptedEventSystem.js`), the
  running one is `scriptedEventSystem.run`. The lock is `isInputCaptured` +
  `ScriptedEventSystem.handleKeydown`; a room change cancels it (Reset Registry, `room`).
- **Not:** dialogue (an event's `say` is told through DialogueSystem, by its rules); not
  the arcade demo (DemoSystem's recorded attract mode); not the Fisherman's paid lesson
  (FishermanDemoSystem, bespoke).

### Event Command
- **Definition:** One step of a Scripted Event: `say` (the actor speaks, one line per SPACE),
  `moveTo` (walk to a cell, or beside the player), `wait`, `take` (a carried Bottle leaves the
  player), `give` (an item dropped at the player's feet), `hold` (the actor shows a glyph above
  its head), `call` (anything a system owns), `setFlag`. Commands only sequence; rules stay in their systems.
- **In code:** `{ type, ... }` objects in an event's `commands`; executed by
  `ScriptedEventSystem._execute`.
- **Not:** an AnimationSystem step (`moveTo` compiles onto one).

### Event Flag
- **Definition:** A named switch a Scripted Event sets — something that has happened this run,
  for events (and anything else) to read. Run-scoped: death clears them.
- **In code:** `game.eventFlags` (a Set; Reset Registry `run`) via
  `scriptedEventSystem.setFlag` / `hasFlag`. `alchemistPath` = the Alchemist's Hot Water demo
  paid.
- **Not:** a Canon Edit (never persists); not per-NPC state fields (`AlchemistNPC.pathUnlocked`
  stays the Alchemist's own).

### Gold Breath
- **Definition:** The Hoardmaw's one-shot curse, exhaled at the Scaled→Glinting transition and
  lasting until the kill. Every consumable quick slot renders `c` wired to the coin tally —
  the slots become coins. SPACE and SHIFT each discharge one coin (throw arc, lands as a
  pickup); consumable use is suspended — your remedies are hoarded too. Stated consequence,
  deliberate.
- **In code:** `game.goldBreathCurseActive` — the contract flag quick-slot rendering
  (`MenuSystem`) and the input consumers (`ConsumableTriggerSystem.fireSelected`,
  `DungeonSystem.handleShiftPress`) read; `DungeonBossSystem.dischargeCoin()` performs the
  discharge. Cleared on defeat and on delve reset.
- **Not:** a damage effect; it gilds nothing itself (companion Gilding triggers on vault
  arrival — one theme, two faces of Greed).

### Gilded
- **Definition:** The HP-less companion state granted on vault arrival: damage intake is
  skipped, death checks are bypassed, and the render turns gold-tinted. Lasts the rest of the
  delve only and reverts on dungeon exit; the surface taming economy is untouched. In-fight,
  gilded companions elevate: the crow dive-pecks the true glint, the rat gnaws the tongue
  root. Solo arrival stays fully viable — a soft bonus, never a gate.
- **In code:** `gilded` flag on companion entities, set at vault floor activation, reverted on
  dungeon exit alongside the collision-map restore; contributions cadence-limited in
  `DungeonBossSystem._tickCompanionElevation`. Pets descend mortal — Gilding is earned by
  escorting them to the vault alive.
- **Not:** player invincibility; a permanent state; a scope beyond dungeon floors (hut/maze
  unchanged — the maze Ghost economy is deliberately pet-free).

### Game Changer
- **Definition:** The rule-bending state each Dungeon Boss earns: the delve itself pays for it,
  reshaping the fight's contract. Green's is twofold — mortal→Gilded escorts, and the
  slot-cursing Gold Breath. Yellow/red/cyan changers are Open (each zone authors its own).
- **In code:** no shared field by design — each changer is its own mechanism under the
  `DungeonBossSystem` template spine (ambush, registers, refusal finale, payout, companion
  hooks).
- **Not:** a power-up or a phase transition; it bends a rule of the run, it doesn't make the
  numbers bigger.

### Status Effect
- **Definition:** A temporary condition applied to a character (player or enemy) that modifies
  behavior, movement, or damage. Effects have a duration and wear off over time.
- **In code:** one model for both sides — `STATUS_EFFECTS` in `src/systems/StatusEffects.js`
  declares every effect and which carrier (player/enemy) can hold it; `createStatusEffects`,
  `applyStatusEffect`, `tickStatusEffects`, `clearStatusEffect` are shared. Entry point is
  `applyStatusEffect(name, duration, pips?)` on Player and Enemy; carrier-specific layers are
  `StatusEffectSystem.js` (player) and `EnemyStatusEffects.js` (enemy). Examples: `'burn'`,
  `'poison'`, `'wet'`, `'freeze'`, `'stun'`, `'dizzy'`, `'goo'`. Every stackable effect is a
  Pip track, with the same stages on the player and enemies (see Pip).
- **Not:** permanent attributes (like health or stats); a temporary modifier only.

### Pip
- **Definition:** One unit of a Status Effect's strength, capped at 3, and the dot that
  shows it above the character. A Pip track is a Status Effect whose pips escalate it: each pip
  is a stronger tier, and pip 3 is its extreme. Wet: pip 1 = wet, deep water fills pips 2–3,
  pip 3 drowns, and each pip slows harder in water. Freeze: pips 1–2 slow, pip 3 = Frozen.
  Blind (player): each pip closes vision in tighter (6 / 4.5 / 3 cells).
  Zap: pips 1–2 slow, pip 3 = no movement + disarm; the pips are a cooldown (see Zap).
  Poison: each pip ticks faster, and pips drain one at a time. Sleep: pips 1–2 slow, pip 3
  sleeps. Goo: each pip slows harder, never to a stop, and pips drain one at a time.
  Everything else (burn, stun, dizzy, charm) has the default stage: each pip
  multiplies the duration (pip 2 lasts twice as long, pip 3 three times).
  A discrete hit adds one pip; a per-frame source (ice puddle) or an all-at-once hit (freeze
  trap) raises the track to a level instead, so lingering never stacks by itself — except
  goo, where every 2s of unbroken slime contact adds a pip (stepping off restarts the count). Electric
  current is all-at-once: a full-strength source lands at zap pip 3, and each chain link or
  imbued hop lands one pip lower.
- **In code:** `statusEffects[x].stacks` on both sides (`MAX_PIPS = 3`, `StatusEffects.js`);
  wet's deep-water fill is `wetPips`, read through `wetPipCount()` (`StatusEffectSystem.js`); drawn
  by `StatusPipEffects.js` from `computePipRows` / `computePlayerPipRows`.
- **Not:** a resource the player spends or banks; the duration (pips are tiers, the timer is
  separate).

### Frozen
- **Definition:** Pip 3 of freeze: full immobilization (no moving, attacking, or rolling)
  that outlasts every other player status. The player breaks out early by mashing: each fresh
  key press chips time off, a dodge-roll press chips much more, and red's roll press chips
  double. Breaking out clears the whole freeze track. Freeze is cyan, on both sides.
- **In code:** `StatusEffectSystem.isPlayerFrozen` / `struggleLock` (`FROZEN` constants — the
  same struggle frees the player from a zap pip 3 or stun), struggle input read in
  `CharacterSystem._struggleLock`; red's multiplier is
  `frozenRollChipMult` in `characters.js`. Enemy side: `Enemy.isFrozen` (freeze pip 3,
  `isEnemyFrozen` / `FROZEN_DURATION` in `EnemyStatusEffects.js`) and the `frozen` hard
  interrupt in `EnemyStateMachine.INTERRUPTS`. Enemies can't struggle, so they thaw on the timer.
- **Not:** the freeze slow tier (pips 1–2); an Enemy State (it's an interrupt that preempts
  the current State without replacing it); Freeze-Over (the Lake Boss's permanent sheet).

### Zap
- **Definition:** The electric Status Effect, on the player and enemies alike — like stun, but
  its own debuff. A Pip track: pips 1–2 slow, pip 3 stops the body and disarms it (the held item
  is knocked loose). The pips are a cooldown: once zapped, a body can't be zapped again until
  they drain — the hit's pip lasts its duration, then one pip drains per second, and effects
  follow the current pip (3 → 2 → 1 → clear). Full-strength current —
  an electric weapon hit, the Stun Trap, the Tesla Coil, a charged object, electrified water, the
  electric wire — lands at pip 3; a chain carries one pip less per link (chain lightning 3 → 2 →
  1, then damage only; water conduction from a struck object lands at 2). Wet holds zap's timer:
  as long as the body stays wet out of the water, zap endures. Standing in water grounds it — the
  zap drains normally there. A zapped body is not a source: it doesn't electrify the water it
  stands in or shock what touches it. The player
  struggles out of zap pip 3 the same way as Frozen (down to pip 2, still draining); enemies wait
  it out. Zap is yellow, on both sides.
- **In code:** `statusEffects.zap` (`StatusEffects.js`, `ZAP_PIP_SPEED`, `ZAP_PIP_DECAY`, the
  slot's `cooldown` flag); enemy `Enemy.isZapped`
  + `shouldDropItems`, player `Player.isZapped` / `isLocked` + `StatusEffectSystem.applyPlayerDisarm`
  / `disarmPlayer`. Item data spells an electric weapon `onHit: 'stun'` + `electric: true`; the
  hit applies `'zap'`. Electric-affinity enemies are immune (they generate current).
- **Not:** plain stun (no electricity, no pips, not held by wet); the Stun Trap
  (a source of zap, named for its effect).

### Imbue
- **Definition:** A timed element — electric, ice, or fire — an enemy takes from its surroundings
  and holds for a fixed duration (10s), then loses. Only the purple slimes take one — yellow's
  Purple Giant Slime and the Purple Slimes it splits into; green slimes freeze instead. While
  imbued the enemy takes the element's affinity, recolors, and its contact lands that element's
  pip 1 in place of its normal contact effect. A zap, freeze or burn on the body is absorbed as the
  electric, ice or fire Imbue instead of the status (the hit's damage still lands); ice and fire
  also come from landing in an Imbue Pool. An Imbue never refreshes and never swaps element until
  it runs out.
- **In code:** opt-in via enemy data `imbue: { enabled, duration }`; per-instance
  `enemy.imbue = { element, timer }`; `applyImbue` / `absorbsStatus` (and `absorbsZap`) in
  `src/systems/ImbuePoolSystem.js`, intercepted in `Enemy.applyStatusEffect`; the purple slimes
  are enemies `'8'` and `'9'` (`displayChar` `'M'` / `'o'`); the element joins affinities through `Enemy.getAffinities()`.
- **Not:** a zap (a status on the body, not an element it holds); an affinity (permanent, authored on
  the enemy's data).

### Imbue Pool
- **Definition:** One of the three pools in yellow's Purple Giant Slime B room — electric (a lightning
  rod on bare ground, no water; the room is always a thunderstorm), ice, and lava. Every leap of an
  un-imbued Giant Slime goes into a random intact pool (its own leaps and the counter-leap a hit
  forces), and the fight opens with one before the player can reach it; landing there grants the
  pool's Imbue. The ice pool breaks under the landing and freezes over again shortly after; it can't be
  picked while broken.
- **In code:** `room.imbuePools = [{ element, tiles, center, brokenTimer }]` and
  `room.lightningRod`, seeded by `seedImbuePools` (`roomFeatures.js`); pool choice and landing in
  `ImbuePoolSystem` (`leapPoolTarget` → `LeapAttackMechanic`); the opening leap is
  `room.imbueOpeningLeap`.
  The electric pool has no tiles (`tiles: []`): only the strike imbues, and there's no water to
  soak the slime. The ice pool's tiles carry `imbuePoolIce`: broken, their water doesn't soak an
  Imbue-capable slime (PhysicsSystem), though it still wets anyone else.
- **Not:** ordinary water, ice, or lava tiles elsewhere (they don't grant an Imbue by landing).

### Companion
- **Definition:** A persistent non-player character that follows the player across rooms and
  states. Companions offer passive support and interact with the environment.
- **In code:** managed by `CompanionSystem`; currently crows (`companionCrows`, `followerCrows`);
  a charmed Falcon or Thunder Hawk rides in `companionCrows` too (Snipe Charm);
  also the hired Camp NPC or a commanded NPC (`game.companion`, `CampNPCSystem`);
  also tamed rats (`tamedRats`, fed via Feed); also golems (`golems`, summoned by
  combining an ingredient with Mana at the REST Combine Station — see `src/data/golems.js`).
  State lives on `game`; logic in `src/systems/CompanionSystem.js`.
  `CompanionSystem.companions()` is the one roster of walking companions — the Camp NPC,
  tamed rats, golems and the commanded warband (`commandedEnemies`, on the surface and
  Dungeon floors) — read wherever "a companion" is needed, e.g. pressing trigger panels.
  Crows fly, so they never press. A companion sent somewhere carries a `commandTarget`
  point (the Branch panel puzzle sends one to the free panel); it holds there until the
  room is left or the puzzle solves (`clearCommandTargets()`), enemies still first.
  The Fire Elemental golem is the one ranged golem (see Fire Elemental (golem)).
  A hurt tamed rat walks to Feed within six cells and a hurt golem to Mana (𝑚), whoever put
  it there, and eating it heals them to full (a rat's hit count too); `feedTarget` holds what
  it is walking to (`src/systems/companionFeed.js`). Golems and crows leave a fresh drop alone
  for 2 seconds so the player can reach it first (`src/systems/firstLook.js`). Every Companion also heals to full on
  room entry (`onRoomEnter`), but not between Dungeon floors (`snapPetsIntoFloor`).
- **Not:** an Enemy; not an NPC (Companions don't initiate dialogue).

### Fire Elemental (golem)
- **Definition:** The ranged golem, summoned from Fire Essence (F) + Mana (𝑚) at the Combine
  Station (or by the Wizard). It keeps its distance, backing off when an enemy closes, and throws
  Fire Bolts. Each bolt that lands may shake a Mana loose at the enemy it struck (15%).
- **In code:** `GOLEM_TYPES.fire` (`src/data/golems.js`, the `ranged` block); recipe result `♝`.
  Its ranged branch lives in `GolemCompanion` (`_chaseAndAttack` back-off, `_continueWindup`
  launch); the bolts themselves are in `src/entities/golemFireBolt.js`.
- **Not:** the hostile Fire Elemental enemy (`ENEMIES.F`, trueName FLAMMA), which shares its
  name, affinity and flame range but is an Enemy.

### Fire Bolt
- **Definition:** The Fire Elemental golem's thrown attack: a straight-flying '·' that dies on a
  wall or at the end of its range and lands on the first hostile enemy it touches. 1 damage,
  burn, and the Mana roll.
- **In code:** `golem.fireBolts`; `launchFireBolt` / `advanceFireBolts` (`golemFireBolt.js`),
  drawn by `CompanionRenderers.drawGolems`.
- **Not:** a player or enemy projectile (`CombatSystem` attacks). It never passes through
  `createAttack`, so it gets no crit, lifesteal or Green penalty.

### Magic Attack
- **Definition:** An attack made of magic: a staff's missile or bolt, a gem staff's spell, a
  caster Enemy's magic missile. Whoever casts it, it passes through scenery (trees, rocks,
  crates, furniture) and leaves it untouched. Walls stop it, and things built to be struck by a
  shot still answer it: puzzle signals, Barricade Targets, Race Buttons, Spawn Vents, Crystals.
- **In code:** `magic: true` on the projectile, set where it is built; `magicPassesThrough()`
  and `objectsMagicStrikes()` (`src/systems/magicPassage.js`).
- **Not:** elemental breath, fire arrows, thrown potions or death explosions, which meet scenery
  as any shot does; not a typed Spell.

### Steering
- **Definition:** How a Companion, an NPC or a Spell-driven player (FIGHT, CHOP/MINE/HARVEST) moves toward a point. It
  walks straight while the line there crosses only open ground. Otherwise it takes the
  cheapest route over the ground, weighing each cell the way PhysicsSystem slows a body in it
  (trees, grass, mud, water, snow) and going around walls and solid objects. A hazard (lava,
  unless the body is lava-immune or floats; deep water, unless it can't drown) is a wall to
  the route, as Lava-Shy makes it for an Enemy. A target only reachable through a hazard is
  waited for at the nearest safe cell (the shore). Stuck detection commits to a short detour
  when something the ground doesn't show holds the body in place. Every Companion movement
  steers: following, chasing, backing off, fleeing and digging.
- **In code:** `src/systems/npcSteering.js` — `steerToward()` (writes velocity),
  `steerHeading()` (heading only, for a body whose velocity comes from elsewhere: a driven
  player's held keys, turned into WASD by `HeldKeySteering` in `src/systems/heldKeySteering.js`,
  which also eases a stalled player onto the cell grid). The ground is `src/systems/steeringTerrain.js` — `buildTerrainGrid()` (cell costs,
  `BLOCKED`, `HAZARD`), `lineWithin()` (swept-box line test), `planRoute()` (A*).
- **Not:** Enemy navigation (`EnemyPathfinding.computeNodePath` + `enemyVision`); not a
  Beeline (which phases through everything).

### Spell
- **Definition:** A word the player types and confirms with SPACE (or Shift/Enter) that the
  THREE answers or acts on. Adventure-style verbs are compound words with no spaces (GOWEST,
  LOOKHERE), at most 9 letters; when one typed word ends in several Spells, the longest wins.
  A Spell either answers in the THREE's voice, acts silently, or refuses with a terse line.
  Some are discovered through gameplay (`knownSpells`; each prompts over the player until its
  first cast, tracked in `castSpells`); most are always available. Release
  scope and grammar (including glyph targets such as LOOKR): `claudedocs/spell-catalogue.md`.
- **In code:** `SPELLS` registry in `src/data/spells.js` (`response` string/fn/`null` for a
  silent cast, optional `action`, `followUps`, `followUpsActive`); matched by `SpellSystem`
  against `game.keyBuffer`, scanning suffixes longest-first. Learned Spells tracked in the
  `game.knownSpells` Set. Each Spell routes to the system that owns the action (e.g. GO/HEAD →
  `BeelineSystem`).
- **Not:** a Crafted item; never equipped. Not a "command" — that word belongs to
  `CommandSystem` (the CALL/COMMAND true-name charm). Not gem-wand magic (`MagicSystem`).

### Recipe Sign
- **Definition:** A Recipe written in dark gray in the earth as `X + Y = Z`, hidden inside a
  grass cluster and only seen once the grass is cut. Plain glyphs, no cipher. 13% of rooms
  with grass, never a zone boss's.
- **In code:** `room.recipeSign = { recipe, characters }`, written by `generateRecipeSign`
  (`src/systems/roomSigns.js`), drawn on the background layer by `ExploreRenderer`.
- **Not:** a BackgroundObject (water, fire and physics never touch it), and not a Spell Sign.

### Spell Sign
- **Definition:** A Spell word written in dark gray in the earth in the Greek cipher, hidden in
  grass the same way as a Recipe Sign. Wearing the Spectacles (⊙) shows it in English. It names
  the Spell outright. Rolls on its own at half the Recipe Sign's chance (6.5%), so it never
  changes how often a Recipe Sign appears, and the two never share a cell. Never in a zone boss's
  room either.
- **In code:** `room.spellSign = { spell, characters }` (glyphs stored Greek), written by
  `generateSpellSign` (`src/systems/roomSigns.js`) from `SPELL_SIGN_SPELLS`
  (`src/data/spells.js`: LOOKHERE, TAKEALL, GOREST, HARVEST, FIGHT). `ExploreRenderer` decodes
  it through `spectaclesTransform` and repaints the background when the Spectacles go on or
  off.
  On a Cursed Run every Spell Sign writes a Wish Spell's name instead of the standard pool, for
  the whole run (same cipher, same Spectacles): the curse teaches the words it made the player
  pay for. `generateSpellSign(…, { cursed })`, passed `game.cursedRun` by `RoomGenerator`; that
  pool is `wishSpellNames()` (`src/data/spells.js`).
- **Not:** a maze cover (one ciphered ingredient letter). Never holds EXITGAME, CLOSEGAME or
  CLOSE.

### Cursed Coin
- **Definition:** A Cursed Run craft (Coin + Bone, ¢), worn as a passive. While it is worn,
  every kill's Coin chance is doubled and each Gemstone a kill drops falls twice. Its Passive
  Indicator is TWOFOLD.
- **In code:** `'¢'` in `ITEMS` with `dropRateMultiplier: 2`; recipe in `CURSED_RECIPES`
  (`src/data/recipes.js`); read by `CursedRunSystem.dropRateMultiplier()` in
  `LootSystem.spawnLoot`.
- **Not:** the Lucky Coin (★), which raises every drop's odds on any run.

### Wish
- **Definition:** The run's currency of three. Spending one permanently destroys a quick slot
  (the first wish slot 0, then 1, then 2) — holding-power traded for power. The first one
  spent, of any kind, begins the Cursed Run. Knowing a Wish
  Spell is free; casting it spends a Wish.
- **In code:** `game.wishesUsed` (0–3, run-scoped); `WishSystem.spend(game)` is the one place a
  Wish is consumed (bumps the count, destroys the slot, moves its item, clears the REST-saved
  copy). `MAX_WISHES` in `src/systems/WishSystem.js`. The broken slot flashes and shakes on the
  HUD as it breaks (`MenuSystem.animateBrokenSlot`, CSS `slot-breaking`).
- **Not:** "charge", "token", "life".

### Wish Spell
- **Definition:** A Spell whose cast spends a Wish. Each has one Wish Kind. Most ask
  `USE NTH WISH?` and act on YES; REVIVE / CONTINUE act at once on the death screen.
- **In code:** a `SPELLS` entry with a `wish` field, built by `wishSpell(kind, { refusal,
  granted, effect })` in `src/data/spells.js` (PURGE / CLEANSE, HEAL / UNCURSE, TWOCROWS — two crow Companions via
  `CompanionSystem.grantCrows` — and MANAFLOW — `game.manaFlow`, the meter refilling itself for
  the rest of the run in `MagicSystem._updateManaFlow`); REVIVE,
  CONTINUE and BRIDGE carry the field by hand. `npm run check:data` fails an unknown kind.
  Design: `claudedocs/three-voice-plan.md`.
- **Not:** an ordinary Spell (no cost); not gem-wand magic.

### Wish Kind
- **Definition:** What a Wish Spell is for — **Power** (combat: PURGE, REVIVE, HEAL, TWOCROWS, MANAFLOW),
  **Influence** (bending NPCs and enemies), **Gain** (completing a room). CONSUME is Power.
  Each Gain spell is tied to one room letter: cast in that room, it completes the room's goal
  outright, skipping the chain the room normally asks for. BRIDGE builds the Ridge's bridge;
  XCAVATE brings the χ-blade up out of the Crossroads. Outside its room it answers `...NOTHING.`
  and asks no wish.
- **In code:** the `wish` field's value: `'power'`, `'influence'` or `'gain'`. A Gain spell's
  `refusal` asks the owning system whether the room can be completed and its `effect` completes
  it there (`ChiBladeSystem.canExcavate` / `excavate`; `RidgeSystem` for BRIDGE). The full
  per-letter table is `claudedocs/three-voice-plan.md` §8.
- **Not:** "category", "school", "type".

### Persuade
- **Definition:** The first Influence Wish Spell. It acts on the nearest NPC in talking range,
  and that NPC answers before any wish is asked for. An NPC with something to sell or teach
  accepts: on YES the THREE says `AS YOU WISH.` and the transaction happens without its cost —
  the Weapons Master trains, the hut Fisherman gives his lesson, the shore Fisherman sets his
  rod down, the Shopkeeper spills every unsold ware onto the floor, the Jeweler's next ware is
  free, Charon leaves without his toll. Every other NPC refuses with a line of its own (default
  `I HAVE NOTHING.`; the Wise Fellow and the Witch fear the Three), and no wish is spent. No
  NPC near: `NO ONE.`.
- **In code:** `SPELLS.PERSUADE` → `InfluenceSystem.persuadeRefusal()` / `persuade()`. Per NPC,
  data on `NeutralCharacter`: `persuadeOwner` (the game system implementing
  `persuadeRefusal(npc)` / `persuade(npc)`) or `persuadeRefusal` (the line).
- **Not:** "bribe", "haggle"; not a discount — the whole cost goes.

### Command
- **Definition:** The word that makes something serve. Typed away from NPCs, COMMAND (or CALL)
  asks `COMMAND WHOM?` and the true name typed next permanently charms the nearest enemy that
  bears it, for free — only a weak-tier name serves; any stronger one answers
  `IT WILL NOT BEND.`. One enemy answers at a time: a new name frees the one already commanded,
  hostile again where it stands. A commanded enemy runs its full AI (approach, Strike, a Frog's
  tongue) against the enemies it fights, and their blows land on it. Typed beside an NPC, COMMAND is an Influence Wish Spell: the wish question,
  then YES and the NPC leaves its room or floor to follow as the Companion. With a Companion
  already following, the NPC answers `ONE FOLLOWS.` and no wish is spent. Charon can't be
  commanded.
- **In code:** `SPELLS.COMMAND` (`COMMAND_SPELL`, `src/data/spells.js`); the enemy path is
  `CommandSystem.commandNearest` (`game.commandedEnemies`), the NPC path
  `InfluenceSystem.commandTarget` / `commandRefusal` / `command` → `CampNPCSystem.hireFollower`
  (an unarmed Camp NPC wearing the NPC's glyph and color, as `game.companion`).
- **Not:** "recruit", "hire" (hiring is the Camp NPC's coin trade); not a charm status (CHARM).

### Consume
- **Definition:** The true-name word that eats instead of binding. CONSUME asks `CONSUME WHOM?`;
  the true name typed next takes the nearest bearer of any tier but boss (`IT WILL NOT YIELD.`).
  The enemy leaves the room at once — no loot, no corpse, not a kill — its glyph is pulled into
  the player, and its remaining HP heals them on arrival. On an uncursed run the first CONSUME is
  a Power Wish Spell: the wish question, and YES spends the wish, consumes the enemy and begins
  the Cursed Run. Once the run is Cursed, CONSUME is free, silent and unlimited.
- **In code:** `SPELLS.CONSUME` (`CONSUME_SPELL`, `src/data/spells.js`); `ConsumeSystem.cast` /
  `confirm` (`src/systems/ConsumeSystem.js`), the curse through `CursedRunSystem.begin`.
- **Not:** COMMAND (binds a weak enemy, keeps it); PURGE (clears the room, a wish every cast);
  a kill (nothing drops, nothing is counted).

### Charm (spell)
- **Definition:** The Influence Wish Spell that turns a room against itself. After the wish
  question, YES and every enemy in the room (or floor) is charmed: each fights the nearest other
  enemy, and none turns on the player even once no foe is left. Leaving the room releases them.
  With no enemy near, the THREE answers `...NOTHING.` and no wish is spent. Charm-immune enemies
  stay hostile.
- **In code:** `SPELLS.CHARM` (`src/data/spells.js`) → `InfluenceSystem.charmRoom` (the `charm`
  status at full pips, `Infinity` duration, plus `Enemy.wishCharmed`, which spares the player in
  `effectiveTargetDistance` and pulls the enemy's aggro memory to its foe in `applyTargetOverrides`,
  both `src/systems/enemyTargeting.js`); `InfluenceSystem.reset` (room scope, Reset Registry)
  clears both.
- **Not:** COMMAND (one enemy, by true name, for good); the Garnet Staff / Charm Lure's timed charm.

### Sleep (spell)
- **Definition:** The Influence Wish Spell that puts a room to sleep. After the wish question, YES
  and every enemy in the room (or floor) falls fully asleep until struck. With no enemy near, the
  THREE answers `...NOTHING.` and no wish is spent. Sleep-immune enemies stay awake.
- **In code:** `SPELLS.SLEEP` (`src/data/spells.js`) → `InfluenceSystem.sleepRoom` (the `sleep`
  status at full pips, `Infinity` duration; `Enemy.takeDamage` wakes it).
- **Not:** the Sleep Bomb, or Drowse tiers 1–2 (a slow, not sleep).

### Chaos (spell)
- **Definition:** The Influence Wish Spell that hexes a room. After the wish question, YES and
  every enemy in the room (or floor) takes its own random Hex from the HEX spell's roll. It
  ignores HEX's 5-second cooldown, has no range limit and never backfires on the caster. Enemies
  on the player's side and those not yet revealed are spared, and bosses never become Frogs. With
  no enemy to hex, the THREE answers `...NOTHING.` and no wish is spent.
- **In code:** `SPELLS.CHAOS` (`src/data/spells.js`) → `HexSystem.chaosRoom`, which lands
  `SPELL_HEXES` through the same `_landSpellHex` as `HexSystem.cast`.
- **Not:** the Chaos Wand or Chaos Blade; HEX (one enemy, free, can backfire).

### Hex (Witch companion)
- **Definition:** What the hut Witch does as a companion. On a Cursed Run she doesn't curse the
  player; talking to her once is her offer (`YOU CARRY IT. LET ME COME.`), and talking to her again
  takes her up on it, unless another companion already follows. Following, she casts the Hex
  Witch's curse at enemies instead of the player: the nearest enemy within the Hex Witch's curse
  range becomes a Frog, once per Hex Witch attack cycle. Bosses, Frogs, and enemies commanded or
  charmed to the player's side are never hexed.
- **In code:** `Witch.getDialogueLines` → `CampNPCSystem.takeFollower`, which carries the Witch's
  `hexesAsCompanion` onto the follower's `CampNPC.hexes`; `HexSystem.update` (called from the
  companion's tick, `hexCooldown` on the companion) → `HexSystem.frog`. Range and interval read
  from `ENEMIES.H`.
- **Not:** Hex (spell), which rolls a random Hex and works in any run; not Polymorph (the player's
  own frog curse); not Transmutation (the wand's random outcome).

### Hex (spell)
- **Definition:** The Spell learned by killing a Hex Witch. It lands one random Hex on the nearest
  enemy within 6.6 cells that it hasn't touched in the last 5 seconds: burn, poison, goo, dizzy,
  blind, stun, sleep, freeze or charm at full pips, or, rarely, a Frog. Rolls skip what the enemy
  is immune to, and bosses and Frogs never become Frogs. With no enemy in reach, or one immune to
  every Hex, the THREE answers `...NOTHING.`. One cast in 20 turns on the caster instead: the
  cursed Polymorph, `YOU BECOME A FROG.` (never while already a frog).
- **In code:** `SPELLS.HEX` (`src/data/spells.js`) → `HexSystem.cast`; the roll is `SPELL_HEXES`,
  the range `ZOOM.TRIGGER_RANGE_CELLS`. The 5-second cooldown is the enemy-only `hexed` Status
  Effect, which does nothing else and draws nothing; a Frog result carries it onto the new Frog.
- **Not:** Hex (Witch companion); FROG (the Spell that toggles the player's own frog form,
  uncursed); Transmutation (the wand's random outcome).

### Beeline
- **Definition:** An invulnerable rapid run, leaving a trail, from where the player stands to an
  open exit, cast by GO/HEAD <direction> and by ESCAPE/FLEE; ENTER (nearest door of any kind), EXIT (out of the current hut, Cavern or Maze),
  ENTERHUT/EXITHUT,
  ENTERCAVE/EXITCAVE and ENTERMAZE/EXITMAZE run it to a hut, Cavern or Maze door and go through
  on arrival (ENTERHUT picks the nearest hut that would let the player in, or an opened Cavern
  when the room has no hut); OPENCAVE runs it to the Bombable Rock hiding a Cavern and breaks it
  with a carried Sledgehammer, Onyx Hammer or bomb; TALK runs it beside the nearest speaker
  and tells their next line on arrival. It runs in one straight line,
  phasing through walls and Background Objects alike, and ends in the exit lane so the normal
  exit warp takes over.
  Refused when the exit is shut or a Barricade still stands across that exit's lane, solid or
  passive (lava). ESCAPE/FLEE first drops every weapon at the player's feet, which opens the
  way back to REST, then Beelines south; going to REST deletes whatever the player dropped or had knocked loose
  (`Item.droppedByPlayer`, filtered out in `saveExploreRoomState`).
- **In code:** `src/systems/BeelineSystem.js` — `cast(direction)`, `escape()`, `enter()`, `exit()`, `enterHut()`/`exitHut()`
  (via `HutSystem.roomHuts`/`canEnter`/`enterHut`/`exitHut`), `enterMaze()`/`exitMaze()` (via
  `MazeSystem.exteriorDoorCell`/`enterMaze`/`exitMaze`), `enterCave()`/`exitCave()`/`openCave()` (via
  `CavernSystem.hiddenDoorCell`/`openingForce`/`openHiddenDoor`), `isActive()`
  (drives the dodge trail in main.js), `reset()` (Reset Registry, room scope). Exit openness
  via `ExitSystem.isExitOpen`; Barricade check via `BarricadeSystem.standsAcross`; the drop via
  `TrapSystem.dropLoadout`; the run is an `AnimationSystem` sequence (`_animLock` = no damage).
- **Not:** a dodge roll (player-steered, brief, no pathing); not a "dash" or "auto-run".

### Punch
- **Definition:** The attack SPACE makes in EXPLORE with no weapon held, or with a spent one
  in hand (a trap with no charges left, a gun or bow out of ammo that never reloads): 1 damage that
  never misses, in yellow: a short jab with no windup, landing on the press as a
  sub-cell box just ahead (it reaches what is pressed against the player, not an area), with a
  small forward step of the thrower into it, and ready again 0.3 seconds later. It holds a weapon's priority on SPACE: a Background Object in reach is
  touched by the same press but never takes the Punch's place (only a Maze cover object still
  recovering from a hit swallows the press). It shoves what it hits straight along the thrower's
  facing, so an enemy with its back near a wall is knocked into it: 1 damage and dizzy, and on a
  Dungeon floor 2 damage, or 3 on a Spiked Wall. Its hit skips Background Objects and a Maze's cover
  objects, except a Brick Wall and a dead Centipede segment's husk, which it always brings down. An empty slot may be selected while another slot can fight, but the first SPACE there
  Punches once and returns the hand to that slot, a weapon first. So the Punch stays the attack
  only when no slot can fight. Not thrown at REST. Armor can harden it:
  the Dragon Gauntlets (𐤕, Scale + Scale at the Dragon Forge) raise its damage and its knockback.
- **In code:** `src/systems/PunchSystem.js` — `handleEmptyHandedPress()` (the SPACE entry), `tryPunch()` (spent check: `Item.isSpent()`), `update(dt)` (the cooldown and
  the jab's flash on the enemy-melee clock: `PUNCH_COOLDOWN`, `PUNCH_SHAPE`; the shove `PUNCH_KNOCKBACK`; the step is the attack's
  `lunge`, `PUNCH_LUNGE_SPEED`), `reset()` (Reset Registry, room scope).
  The landed blow is a player melee hitbox via `CombatSystem.createAttack` with no `accuracy`
  (so no miss roll), `telegraphDrawn` and `isPunch` (MazeSystem's cover-object
  hit pass skips it). Damage/knockback come from the equipped armor's `punchDamage`/`punchKnockback`
  when authored (`ITEMS` armor fields), else 1 / `PUNCH_KNOCKBACK`, read off the thrower's armor when the Punch
  starts. Each body has its own Punch and cooldown (`tryPunch(body)`, `isPunching(body)`,
  `isCoolingDown(body)`): an empty-handed Mist Battle Act 2 body throws it too
  (`autoBattle.attack` → `MistBattleSystem._punch`). Drawn by the `punches` Frame Pass.
- **Not:** a weapon or Item; not "unarmed attack" / "fist" / "melee strike".

### Fight
- **Definition:** The auto-combat cast by the FIGHT Spell: the player is driven toward the
  nearest fightable enemy (alive, revealed, not aloft, not charmed, same plane) and attacks it
  with whatever is held (the Punch when nothing is), re-targeting as enemies fall, until none
  are left or the player next presses a letter, SPACE, Shift or Enter. A hand holding one of
  the player's bodies is fought before anything else. It aims at the nearest point it can
  strike on a many-part foe (a Great Hand's art, a Finger), not its middle, and while every
  foe is shut (a Grasp part that can't be hurt yet) it holds and waits rather than ending. A gun or bow shoots from range and moves between shots: a dodge roll
  across the line of fire when the target is within 3 cells, a sidestep otherwise, and a
  back-away to shooting range while the weapon reloads. When the player stops making progress
  (beside a one-cell gap) it is eased onto the cell grid. Damage still lands. EXPLORE only.
- **In code:** `src/systems/FightSystem.js` — `cast()`, `heldKeys()` (Steering via
  `HeldKeySteering` → held WASD, fed to `PlayerInputSystem.heldMoveInput`, so the player walks at
  its own speed), `rollDirection()` (the roll, read by `Game.getDodgeRollDirection` so every
  character's roll applies), `update()` (face + attack, then the move between ranged shots),
  `onPlayerInput()` (main.js keydown), `reset()` (Reset Registry, room scope).
- **Not:** a Beeline (not invulnerable, no animation); not "auto-battle" (that is the Mist
  Battle's Act 2); not a Companion command.

### Harvest (Spell)
- **Definition:** The CHOP, MINE, OPEN and HARVEST Spells: the player is driven, as in a Fight, to
  the open cell beside each farmable object in turn and swings at it with the tool it takes,
  until none are left or the player next presses a letter, SPACE, Shift or Enter. CHOP fells Trees with an axe; MINE breaks
  Rocks (anything with the rock harvest) with the pickaxe or a hammer; OPEN opens each Barrel,
  Chest, Crate and Metal Box by hand from the cell beside it, as SPACE does (no tool, no swing;
  a Tomb is left shut); HARVEST opens the containers first, then does trees, rocks, Brush,
  Boulders (pickaxe or a level 2+ hammer) and the forage (Stumps, Bushes, Ember Bushes,
  Mushrooms, Bones, Crystals and Ice, to any melee weapon but a blunt one) and crops (a Yard's
  sprouts, cut once with any blade for Grain), working the material the held tool serves before swapping tools, then cuts the room's Tall
  Grass with any blade, densest cell first, until every blade is cut, then scoops its Sand with
  any melee weapon but a blunt one. Tools come from the quick
  slots. Barricade material, obsidian, indestructible and yield-nothing objects and other
  planes are skipped; a target the player neither nears nor damages for 4 seconds is given up.
  Enemies are not fought; damage still lands. EXPLORE only; `...NOTHING.` with no tool or
  nothing to farm.
- **In code:** `src/systems/HarvestSystem.js` — `cast(materials)` (`container`/`tree`/`rock`/`grass`/`sand`; `brush`, `boulder`, `crop` and `forage` join through `grass`),
  `heldKeys()` (`HeldKeySteering`), `update()` (tool swap via `handleSelectSlot`, swing via
  `CombatSystem.tryUseHeldWeapon`, a container opened via `InteractionSystem.openContainer`), `onPlayerInput()`, `reset()` (Reset Registry, room scope).
- **Not:** the harvest drop itself (`destroyObject:rockHarvest`, the Tree's Stick roll), which is
  the ordinary result of each swing; not a Fight.

### Craft (Spell)
- **Definition:** The CRAFT Spell: crafts one Recipe chosen at random from every Recipe the
  player can make with what is on hand right now: the ingredient pile, coins, meter Mana,
  carried weapons/armor/consumables, and the Item Chest in REST only. The pair is spent and the
  result is claimed as at the REST station; the pair joins the station's pair memory. Forge
  Recipes are never chosen; golem Recipes are skipped at the golem cap. REST and EXPLORE only;
  `...NOTHING.` when nothing on hand makes anything.
- **In code:** `src/systems/CraftSpellSystem.js` — `cast()`; spends inputs via
  `MenuSystem.takeFromInventory` and claims through a scratch `CraftingSystem` sharing the REST
  station's `pairMemory`, then `MenuSystem.claimCenter`.
- **Not:** a tier-up cycle (duplicate-weapon pairs are not Recipes and never roll); not the
  Dragon Forge.

### Take All (Spell)
- **Definition:** The TAKEALL Spell: once the room is safe (no counted enemy, exits open; REST
  always is), every ingredient and item on the player's layer flies to the player and is taken
  on arrival; in REST the Satchel bursts and what was inside flies too. Where a pickup would ask for a slot choice it stows instead: armor and
  consumables into the carried inventory, a weapon or trap into the Item Chest (deferred in
  the field). Unreachable loot stays put: another plane or layer, vault coins (`noGravitate`),
  a full pile, a Cursed scroll. `NOT YET.` while enemies remain or the exits are shut;
  `...NOTHING.` when there is nothing to take.
- **In code:** `src/systems/TakeAllSystem.js` — `cast()`, `update()` (the pull, ticked beside
  `LootSystem.updateIngredientSeparation`); ingredients via `LootSystem.collectIngredient`,
  items via `InventorySystem.tryPickupItem` on a one-item array, then `settlePickup`
  (`src/systems/pickupSettlement.js`, shared with SPACE pickup).
- **Not:** ingredient attraction (the always-on short-range pull); never opens the slot-choice
  prompt.

### Get (Spell)
- **Definition:** The GETLAVA, GETWATER, GETMUD and GETFAIRY Spells: take that liquid or a fairy
  from anywhere in the room the player could walk to, without touching it (lava doesn't burn,
  water doesn't wet). The liquids fill an Empty Bottle — one in Bottles first, else an equipped
  one; GETWATER takes the best
  water in reach: a hot spring or Heated Water, then the fountain's pool, then the hut trough
  or plain water,
  then electrified water. GETFAIRY needs no bottle: with one carried the fairy is caught,
  without one it heals the player, or blesses them (+1 max HP) at full health. "Could walk to"
  is a flood over the player's steering terrain: walls, solid objects, lava and deep water stop
  it, so an islet or the far side of a lava moat is out of reach. REST or EXPLORE;
  `NO BOTTLE.` (a liquid, no Empty Bottle carried), `...NOTHING.` (nothing in reach).
- **In code:** `src/systems/GetSpellSystem.js` — `cast(kind)`; fills through
  `AlchemySystem.fillLiquidBottle` / `fillHotWaterBottle` / `fillBottle` and
  `FountainSystem.poolBottleChar`; fairies through `InteractionSystem.bottleFairy` /
  `healFromFairy` / `blessFromFairy`; reach from `buildTerrainGrid` (`steeringTerrain.js`).
- **Not:** a walk — the player stays put.

### Consumable
- **Definition:** A single-use Crafted item that can be equipped in a consumable slot or used
  directly, applying an instant or temporary effect to the player.
- **In code:** `type: ITEM_TYPES.CONSUMABLE` in `src/data/items.js`; subtypes include roles
  (heal, buff, movement, defensive, throwable, utility, oil). Used via `InventorySystem`;
  removed from inventory on consumption.
- **Not:** an Ingredient (raw drop) or an equipped weapon/armor. Consumables are crafted via
  recipes.

### Fish
- **Definition:** The whole catch (∝) a fishing line lands. Every fish-type catch grants it
  on SPACE; a blade cut opens its table drops instead. A carried Consumable with no effect of
  its own; a lit fireplace bakes it into Cooked Fish (⍟).
- **In code:** `ITEMS['∝']` (`src/data/items.js`); `directPickupItem` on each fish entry in
  `src/data/fishingTables.js`; baked in `FireplaceSystem.commitSelection` (`FISH_CHAR`).
- **Not:** a Fishing Table name or a rendered label (every fish is just "Fish"); Fish in a
  Bottle (⍾), which is the catch taken into an armed Empty Bottle.

### Cooked Fish
- **Definition:** The fireplace bake of a Fish (⍟). Stackable, heals 3 when eaten.
- **In code:** `ITEMS['⍟']` (`effect: 'heal'`, `amount: 3`); `COOKED_FISH_CHAR` in
  `FireplaceSystem`.
- **Not:** Cooked Clam (⌓, heals 1, baked from a raw Clam); a raw Fish, which is never eaten.

### Bandage
- **Definition:** Cloth + Herb (✚). The Mending Brew's effect, healing over time, without a
  potion base: easier to make and weaker (3 HP over 5 seconds against the Brew's 6). Stackable;
  not a Bottle, so nothing is left behind when it is used.
- **In code:** `ITEMS['✚']` (`effect: 'regen'`, `regenInterval: 2.0`); its recipe is in
  `src/data/recipes.js`.
- **Not:** Mending Brew (`z`, a potion: always a base potion + Herb); "poultice", "medkit".

### Exclusive Group
- **Definition:** A set of Consumables that can't be equipped side by side, so only one member
  sits in the consumable slots at a time. Boots, Floating Boots and Rubber Boots form the
  `boots` group: one pair at a time. Equipping a second member (explore pickup, crafting,
  REST slot equip) opens the slot-replace prompt, which offers only the conflicting slot plus
  STORE IN CHEST. The other slots show dimmed.
- **In code:** `data.exclusiveGroup` in `src/data/items.js`.
  `InventorySystem.conflictingConsumableSlot(item, exceptIdx)` finds the clash, and
  `SlotReplacementSystem.lockedSlots` restricts the prompt. REST equip goes through
  `openFromInventory`.
- **Not:** a stack (Stackable consumables merge counts into one slot). It is also not a
  mana-reserved slot.

### Feed
- **Definition:** A Consumable that crows and rats seek out and eat once it lies on the ground.
  Throwing (SHIFT) or dropping Feed is how crows are befriended and rats tamed into
  Companions. A wild rat tames only on Feed the player put down (`droppedByPlayer`), and only
  within six cells of it; berries a Shrub shakes loose don't tame. Feed the player didn't put
  down is just food: a rat that hasn't noticed the player goes and eats it and stays wild,
  breaking off the moment it spots the player. Carried in a quick slot, Feed makes wild rats
  and crows Smitten. Feed can also have its own SPACE effect: Bread (⌬) heals 2 when eaten, the Sandwich
  (☰, Bread + Meat) heals 5. The Forest Berry (⁖) is Feed for rats alone: a 1-in-10
  Shrub holds three of them, and crows pass them by.
- **In code:** the `feed: true` flag on the item's data in `src/data/items.js`; test it with
  `isFeed(item)` (`src/systems/feed.js`), or `isCrowFeed(item)` for what a crow will eat
  (`crowsRefuse` opts out). Never compare against a Bread char. Consumers:
  `CompanionSystem` (rat bread-seek and floor-food foraging, crow targeting, crow loot
  exclusion), `carriesFeed` (`src/systems/smitten.js`, Smitten), `companionFeed.js`
  (a hurt tamed rat eats it),
  `Crow._closestPickable` exclusion, and `CampNPC.acceptsHeal`.
- **Not:** "bread" as a category (Bread is one Feed item); "bait" or "lure" (Lure is the
  Charm Lure trap).

### Lembas
- **Definition:** The green bread (⏣) a burning fireplace or campfire bakes from Slurry. It is
  Feed, heals 2 when eaten, and auto-eats at low HP. Slurry is Goo + Fur, both of which the
  Satchel can hold, so Lembas is the heal a run can cook from its starting ingredients.
- **In code:** `ITEMS['⏣']` (`effect: 'heal'`, `feed: true`); baked through `FIRE_BAKES` in
  `FireplaceSystem` (Slurry `⚗` → `⏣`).
- **Not:** Bread (⌬, baked from Grain, no SPACE effect); "green bread" as a category.

### Heated Water
- **Definition:** Water that fire has struck. A fire hit (melee or projectile) on a water tile
  puffs one steam cloud and leaves the tile Heated Water for 10 seconds. While it stays hot it
  fills a Bottle of Hot Water (🜊), but it does not heal and it does not steam again. After that
  it cools back to plain water. Fire heats the Alchemy Lab's trough the same way, all four of
  its cells at once, and the trough never cools. It drives out the trough's poison.
- **In code:** `waterState === 'heated'` on a water tile (`HEATED_WATER_DURATION`,
  `WATER_COLORS.heated` in GameConfig); `troughState === 'heated'` on the trough cells
  (`typeId: 'water_trough'`, `isTrough`). Set by `WaterLavaHitMechanic.burnWater`, which both
  burn paths call. Bottled by AlchemySystem (`LIQUID_TILE_TO_BOTTLE.heated`,
  `fillTroughBottle`) and GETWATER.
- **Not:** the Caldera's Hot Water (`typeId: 'hot_water'`, which heals); not electrified or
  poisoned water (fire steams those but leaves their state alone).

### Poisoned Water
- **Definition:** Water a Poison Jar has landed on, the only thing that poisons water: weapon
  hits, oils and enemy poison don't. Every water tile in the jar's radius is poisoned for 4
  seconds. While it lasts, the tile poisons what stands in it and fills a Bottle of Poisoned
  Water (🜋). A jar that reaches the Alchemy Lab's trough poisons all four cells at once and for
  good, until fire heats it again: the last thing to reach it decides what water the trough
  holds. Any ingredient brewed in a Bottle of Poisoned Water at the Cauldron makes an Unstable
  Potion.
- **In code:** `waterState === 'poisoned'` on a water tile (`POISONED_WATER_DURATION`,
  `WATER_COLORS.poisoned` in GameConfig); `troughState === 'poisoned'` on the trough cells. Both
  set by `WaterLavaHitMechanic.poisonWaterInRadius`, called when a Poison Jar lands
  (`ConsumableWindupEffects`, effect `'poison'`). `ITEMS['🜋']`, `POISONED_WATER_CHAR` (`src/data/alchemy.js`).
  Bottled by AlchemySystem (`LIQUID_TILE_TO_BOTTLE.poisoned`, `fillTroughBottle`) and GETWATER.
  Brewed in `AlchemySystem._commitStarter`.
- **Not:** the Venom Vial (a weapon Oil: it poisons what it hits, never water).

### Poison Jar
- **Definition:** A reusable thrown consumable (⊍), Unstable Potion + Slurry. SPACE only. Like
  the Jolt Jar it flies to the nearest live enemy, or along the player's facing when there is
  none. Where it lands it poisons every enemy in its radius and makes the water there Poisoned
  Water. It is the only thing that poisons water.
- **In code:** `ITEMS['⊍']`, `effect: 'poison'`, `radius`, `cooldown`. Aimed by
  `jarThrowTarget` in `ConsumableTriggerSystem`; lands in `ConsumableWindupEffects`, which calls
  `WaterLavaHitMechanic.poisonWaterInRadius`.
- **Not:** the Venom Vial (an Oil that poisons what a weapon hits); a Bottle of Poisoned Water
  (a Liquid Splash that lays new poisoned tiles rather than poisoning water already there).

### Liquid Splash
- **Definition:** A thrown liquid Bottle (Water, Hot Water, Poisoned Water, Electrified Water,
  Magma, Mud). It
  is SPACE only and never fires on its own. It flies four cells along the player's facing and
  lands as a plus of its liquid: the landing cell and the four beside it, each only on open
  floor (no wall, no background object). Hot Water lands as Heated Water, Poisoned Water lands
  poisoned, and Electrified Water charges its patch and any water it touches. The Bottle leaves an Empty Bottle. Fountain waters
  don't splash.
- **In code:** `splash` on the ITEMS entry (`'water'|'heated'|'poisoned'|'electrified'|'lava'|'mud'`, with
  `oneShot`, `manualOnly`, `leavesBottle`). `ConsumableTriggerSystem` `cauldronInput` case →
  `'liquidSplash'` windup with a `targetX/targetY`. The landing is `splashLiquid` in
  `src/systems/LiquidSplash.js`, onto `game.activeRoom`.
- **Not:** the Water Balloon (soaks enemies, places nothing). Throwing is separate from
  brewing: the same Bottles are still picked at the cauldron menu.

### Water Balloon
- **Definition:** A thrown consumable (◒, Bottle of Water + Goo) that bursts over the Bomb's
  radius without a blast: every enemy in the burst gets wet (pip 1, burn put out) and slimes
  take 2 damage. A wet Giant Slime can't leap, not even its counter-leap, and dissolves: each
  wet damage tick is shed as a 1 HP slime that re-merges with it unless killed.
- **In code:** `ITEMS['◒']` (`effect: 'waterBalloon'`, `radius`, `slimeDamage`); thrown through
  `ConsumableTriggerSystem` → `ConsumableWindupEffects` `'waterBalloon'`. Slimes are enemies
  with `data.wetDot`. The leap gate is `LeapAttackMechanic.tryTrigger` (`isWet()`); the
  dissolve is `SplitOnDamageMechanic.onStatusTicks`.
- **Not:** a Bomb (no damage to non-slimes, opens nothing); not a trap.

### Goggles
- **Definition:** A passive consumable (⚇, Empty Bottle + Goo) worn in a consumable slot. While
  equipped, what each Sunken Glint hides shows through the water as a darkened glyph, and the
  glint can be collected; without them it is only a twinkle. Worn alongside Flippers.
- **In code:** `ITEMS['⚇']` (`passive: true`, `goggles: true`); tested by `wearsGoggles(game)`
  (`SunkenGlintSystem`); read by `SunkenGlintSystem.handleSpacePress` and `drawSunkenGlints`.
- **Not:** Flippers (those let the player swim deep water; Goggles only let them see into it).

### Shore Fisherman
- **Definition:** The Fisherman standing on the bank of a peaceful Lake or Ocean Room. Once his
  tips have been heard, two coins buy his one Fishing Pole, or a Pearl when the wallet is short;
  he sets it down beside him. He won't sell it to a player already carrying one. Whenever a catch
  that needs a blade lands by the player, he walks over, cuts it open, and walks back to his
  spot. He leaves a Fish alone (the player grabs it whole). The hut Fisherman instead sells
  the cutting demonstration. Every fisherman, hut or shore, buys carried Clams (`C`) and Fish
  (∝) at one coin each, everything in one press, once the tips have been heard.
- **In code:** `room.lakeFisherman` (a `Fisherman` with `sellsRod`, placed by
  `roomFeatures.spawnShoreFisherman`); `ShoreFishermanSystem` (`trySpacePress` from the EXPLORE
  SPACE dispatch, `update` from `updateExploreState`); the cut is
  `FishingSystem.cutRewardObject`, shared with the player's blade; the coin or Pearl arc is the
  `shoreFishermanCoin` Frame Pass. The sale is `sellCatchToFisherman`
  (`src/systems/fishermanTrade.js`), called from both this and `FishermanDemoSystem`.
- **Not:** the hut Fisherman (`FishermanDemoSystem`, a paid demonstration, no rod). A Lake he
  is missing from hides a Rod Chest instead.

### Rod Chest
- **Definition:** The Chest (⊞) a water Lake hides in its grass when no Shore Fisherman stands
  there. One tall-grass blade near the shore is marked; cutting or burning it turns up the Chest,
  and breaking the Chest drops a Fishing Pole (ߒ) and nothing else. It is the dependable way to a
  rod without buying one. A lava or Mire Lake has none.
- **In code:** `src/systems/rodChest.js`: `seedRodChest` (from `RoomGenerator` after the
  peaceful-fishing roll) sets `rodChestGrass` on one blade; `revealRodChest` (from the grass cut in
  `InteractionSystem` and the burn in `FireSystem`) pushes the Chest with `chestContents: 'ߒ'`,
  once per room (`room.rodChestRevealed`). `destroyObject:spawnChestLoot` spawns `chestContents`
  in place of the generic roll.
- **Not:** a Shore Fisherman's sale; the grass-drop chest (a random drop from cut grass, ordinary
  loot).

### Bomb Bag
- **Definition:** A consumable-slot item (⊟) that throws Bombs (⊗) and is never spent itself.
  It holds one free Bomb, refilled on every room exit, and throws that first; after that it
  throws the Bombs in the consumable list. With the bag equipped, a Bomb you pick up or craft
  goes into the consumable list (its stock) instead of asking for a slot.
- **In code:** `ITEMS['⊟']` (`bombBag: true`); `BombBagSystem` owns the throw
  (`throwFrom`), stock (`stockCount` = Bombs in `consumableInventory`), pickup claim
  (`claimsPickup`) and the refill (`refillForNewRoom`, beside `resetTrapsForNewRoom`). Free
  charge is `Item.freeCharge`. Throws go through `InventorySystem.startConsumableWindup`, so the
  explosion is the Bomb's own.
- **Not:** a Key Item (it takes a slot and is lost on death), and not a stack counter — the
  stock has no number of its own; it is the Bombs you can see in the list.

### Key Item
- **Definition:** A unique, run-scoped item that unlocks progression and enables access to
  new areas or mechanics. Persists across death within a single run.
- **In code:** held items of type `KEY` live in `inventorySystem.keyItemInventory`, read through
  `hasKeyItem` and spent through `consumeKeyItem` (`src/systems/keyItems.js`) (Vault Key, Skull Key, Shed Key, Simple Key). Some older
  ones are still a flag on `game` (e.g. `spectaclesObtainedThisRun`). Spectacles (⊙)
  are obtained by clearing a Maze — breaking every cover object and collecting every dropped
  Ingredient — without ever letting a Ghost spawn; granted via `MazeSystem._checkMazeCleared`.
- **Not:** a regular Ingredient or Crafted item; not persistent across runs.

### Loot Table
- **Definition:** A zone/enemy-specific definition of what Ingredients drop on enemy defeat and
  at what frequency.
- **In code:** `ZONE_SPAWN_TABLES` per zone in `src/data/enemies.js`; individual enemy data
  references spawn tables. Populated by weighted drop chance (`dropChance` property) and item
  ID. Used by `LootSystem` on death.
- **Not:** inventory (player's bag). Loot is what enemies distribute; Inventory is what the
  player carries.

### Shed Key
- **Definition:** The Key Item the Errand traveler gives once every trade tier is done: it
  drops beside the reward of the first final-stage (Stage 2) trade, once per run. Opens every
  Shed's door into a full door and is never spent.
- **In code:** `SHED_KEY_CHAR` (`⟜`) in `src/data/items.js`; granted by
  `ErrandSystem.checkGive` / `_spawnReward` (run flag `shedKeyGiven`, cleared by
  `resetOnDeath`); read with `inventorySystem.hasKeyItem(SHED_KEY_CHAR, game)`.
- **Not:** the Vault Key or Skull Key (both are spent on their lock).

### Death / Permadeath
- **Definition:** The core roguelike reset mechanic — when the player dies, all Inventory,
  Quick slots (except crafting knowledge), and position are lost. Only run-scoped Key Items
  and mental knowledge (recipes, zone layout) persist.
- **In code:** death triggers `enterGameOverState()` → full game reset via `createNewGame()`;
  `PersistenceSystem` is permanently disabled to enforce full reset. Design philosophy in
  `claudedocs/zone-cosmology.md`.
- **Not:** soft-lock or save-scumming. Death is final and intentional; mental progression is
  the reward, not inventory accumulation. Not the Death behind the Three Room's north door —
  that figure is Death (the Three's Figure).

### Death Save
- **Definition:** A lethal hit that something catches before it becomes a Death: HP is
  restored and the run goes on. The equipped saves are spent in a fixed order — Fairy in a
  Bottle (restores the flat fairy heal) before Phoenix Feather (half of max HP) — and each is
  used up by the save. A wish revive is a death save too. Anything marked to break on death
  (Heart `♥`, Dragon Heart `♦`) shatters on every lethal hit, saved or not, before the save
  restores HP, so its max-HP bonus never carries through.
- **In code:** `tryDeathSave(game)` walks `DEATH_SAVES` (`src/systems/DeathSaveSystem.js`),
  called from main.js's death check; `breakOnDeathPassives` (`ConsumableSlotBreaks.js`) runs
  first for every `breaksOnDeath` item. The ledger records a save as `event: 'revive'`.
- **Not:** a Death — no reset happens. Not a heal-on-hit (Fairy King in a Bottle heals hits
  the player survives; it never catches a lethal one).

### Fairy King
- **Definition:** A rare Fairy (1 in 100), deeper pink, that talks instead of healing.
  Touching it does nothing; SPACE in range speaks its one line, pointing the player to the
  fountain's gem offering. It appears wherever wild fairies spawn (fairy grass, fishing,
  Oasis), where it flutters without leaving so it can be found and heard, and as an ambient
  fairy at the Fairy Fountain, where it only talks. An armed Empty Bottle catches a wild one as
  **Fairy King in a Bottle** `♔`: a reusable consumable that heals 3 HP on any hit the player
  survives, then waits out a 20s cooldown; a fairy orbits the player while it is ready.
- **In code:** `FairyKing extends Fairy` (`src/entities/FairyKing.js`; `FAIRY_KING_ODDS`,
  `createWildFairy`, `getDialogueLines`); the bottle catch is in
  `InteractionSystem.tryBottleFairy`. `♔` is `healOnHit: true` in `src/data/items.js`, fired by
  `player.hurtPending` (set by `PlayerDamageSystem`) in `ConsumableTriggerSystem`; the ready orbit is
  `drawFairyKingOrbit` (`src/rendering/effects/FairyKingOrbit.js`).
- **Not:** a Fairy in a Bottle — the King's bottle heals on surviving a hit and is never a
  Death Save. Not a blessing source: touching it grants nothing.

### Reset Registry
- **Definition:** The declare-once table of every run/title/room-scoped `game.*`/`player.*` field
  and how it's cleared. Replaces scattered ad hoc clears duplicated across separate reset
  functions — a field's reset behavior is declared exactly once, at its narrowest correct Reset
  Scope, and every reset path gets it for free through the scope cascade.
- **In code:** `RESET_REGISTRY` in `src/game/resetRegistry.js` — an array of `{path, scope,
  value|fresh|call, covers?, why}` entries. `applyReset(game, scope)` applies every entry at or
  below a scope; `initRegisteredState(game)` seeds the `Game` constructor from it once.
  `enterTitleState()`, `_resetRunToRest()`, and `applyRoomSwap()`'s `resetEntities` block all
  consume it. `tools/check-reset-parity.mjs` hard-fails on any entry whose path doesn't resolve
  (`checkRegistryPathsResolve`) or any live field missing from the registry/allowlist
  (`checkRegistryCoverage`).
- **Not:** the pre-registry shape — clearing a field by hand in up to four separate functions,
  one of which could be missed. That drift is how bug family #198/#196/#100/#86/#13/#307 happened.

### Reset Scope
- **Definition:** How narrow or wide a Reset Registry entry's lifetime is, as one of three tiers
  that cascade narrowest-to-widest: **room** (dies on every room transition), **run** (also dies
  on death/game over — includes everything room clears), **title** (also dies returning to the
  title screen — includes everything run clears). A field declares its narrowest correct scope
  once; wider resets get it automatically through the cascade, never by duplicating the entry.
- **In code:** `RESET_SCOPES` and `scopeIncludes(scope)` in `src/game/resetRegistry.js`; the
  `scope` field on each `RESET_REGISTRY` entry.
- **Not:** Game State (REST/EXPLORE/TITLE) — an unrelated top-level-mode concept that
  happens to share the word "state" informally; a Reset Scope is a lifetime tier, not a mode.

### Quagmire
- **Definition:** A rare green-zone Room (exit letter Q): a water-dispersed arena. Mostly not
  generic combat; when combat occurs it runs in escalating rounds, and a Rusalka may appear
  after the final clear. Holds a Pond whose Whirlpool opens into the Aquifer. Variants may instead present the
  Witch as a roaming enemy or a witch's hut.
- **In code:** exit letter `'Q'` in `src/data/exitLetters.js` (green-only weighting); template
  in `letterTemplates.js`; built via `RoomGenerator`. (Phase 1+, planned.)
- **Not:** a Lake (L — open water + fishing), a generic combat Room, or a Hut (H).

### Game (Animal)
- **Definition:** A huntable, non-hostile wild animal — Moose or Rabbit — that appears in a
  huntable-game-eligible Room (see `letterTemplates.js` `huntableGame: true`) once a Hunt
  triggers. Never attacks; flees, or Burrows (Rabbit only), once it detects the player.
- **In code:** `MOOSE` / `RABBIT` non-registry entries in `src/data/enemies.js` (`data.gameAnimal`
  config, EEL-style — not in the letter/digit `ENEMIES` registry); behavior in
  `GameAnimalMechanic`.
- **Not:** an Enemy in the combat sense (zero damage, zero aggro range for attack); not a
  Companion.

### Hunt
- **Definition:** The encounter in a huntable-game-eligible Room: as soon as the room has no live
  enemies (never had any, or just cleared), one Game animal spawns immediately, already idling in
  the open — it flees or hides only once it gets line of sight on the player. One Hunt resolves
  per room visit. Not restricted to any single zone or letter — any Room whose letter template
  sets `huntableGame: true` qualifies.
- **In code:** `HuntingSystem`; eligibility gated on `LETTER_TEMPLATES[exitLetter]?.huntableGame`
  plus zero live enemies; resolution tracked via `currentRoom.huntResolved` (same shape as
  `fairySpawned`). The player-stillness timer (grid-cell diffed via `player.getGridPosition()`)
  no longer gates the spawn — it only feeds the Rabbit's post-Burrow re-emergence check.
- **Not:** a fixed/guaranteed spawn or a Boss encounter; the animal flees/hides on sight
  regardless of whether the player is moving.

### Burrow
- **Definition:** The Rabbit's pre-damage evasion: on detecting the player it runs directly
  away for one second, then digs in and disappears at that spot, re-emerging there once the
  player is still again. Dug in under cover (a Shrub, Bush or Tall Grass), it shakes that cover
  every few seconds, the way a Leshy's bush shakes. Ends permanently the first time the Rabbit takes damage — from then on
  it flees toward an exit like a Moose instead.
- **In code:** `GameAnimalMechanic._updateRabbitBurrow` / `_fleeFromPlayer`; the cover is
  `enemy.gaBurrowCover` (`_coverAt`), shaken through `BackgroundObject.isShaking`; hidden via
  `enemy.plane = 1` (see Plane); reappearance gated on `HuntingSystem.stillnessTimer`.
- **Not:** death or despawn — the rabbit persists, just hidden and non-interactable.

### Room Type
- **Definition:** The category of surface room that determines its
  procedural layout, enemy spawn, and mechanics.
- **In code:** `ROOM_TYPES` enum in `src/GameConfig.js` (COMBAT, BOSS, DISCOVERY, CAMP,
  TUNNEL, ASCENT, UNDERGROUND, BAT_BELFRY, RIDGE, WELL, FOUNTAIN, PUZZLE, etc.). Generated
  by `RoomGenerator` based on zone/depth/special conditions.
- **Not:** Interior (which are Hut, Dungeon, Maze) or game State.

### Set Dressing
- **Definition:** The authored visual arrangement of a space: what a building looks like from
  outside, and the props, glyphs and colours placed in a room to make it feel like somewhere. Set
  Dressing is judged by the rules in `claudedocs/set-dressing-rulebook.md`.
- **In code:** no single owner. It's built from Background Objects placed by the room's generator
  (`stampHutFootprint`, `generateDungeonRoom`, the `neutralRooms.js` entries, `dressYards`, `dressCrossroads`). Dungeon floors get
  random decor from `DungeonFloorGenerator._addDecor`, which doesn't meet the rulebook.
- **Not:** a Background Object (the unit it's made from), or a Floor (the traversable space it
  sits on). Random decor scatter alone isn't Set Dressing.

### Silhouette
- **Definition:** The outline of a thing when every one of its cells is a single flat colour. It's
  the main measure of Set Dressing quality: readable, with interest.
- **In code:** no representation. It's a property of the authored cells, tested with a solid-fill
  view (rulebook S4).
- **Not:** the collision shape or footprint, though they often overlap. A hull can have the same
  footprint and a far better Silhouette.

### Exterior
- **Definition:** The outside of a building, as seen in the room it stands in, including its
  door. A distinct Exterior per building kind is a Set Dressing goal.
- **In code:** `stampHutFootprint` (`src/systems/roomFeatures.js`) for huts and Sheds;
  `generateDungeonRoom` and `generateMazeRoom` (`src/systems/RoomGenerator.js`) for Dungeons and
  Mazes.
- **Not:** an Interior (the space entered through the door).

### Yard
- **Definition:** The dressing outside a hut that shows who lives there: the Press hut's woodpile
  and splitting block, the Alchemy Lab's spills, the Weapons Master's target and rack, claw marks at
  an enemy hut's door. A lone Hut shows a few of its Yard's props; a Settlement hut shows them all.
  The same marks stand beside the Settlement's sign, which names the occupant, so a player can later
  read a lone Hut, which has no sign, from its Yard alone. The Errand hut is bare on purpose.
- **In code:** `YARDS` (per hut kind) and `YARD_PROPS` in `src/data/yards.js`, placed by
  `dressYards` (`src/systems/yardDressing.js`) from `generateHutRoom` and `generateSettlementRoom`.
  Every prop is a `yard_prop` Background Object variant; solid props block through `data.solid`,
  never `collisionMap`. Fence rails, posts and palisade stakes are drawn as custom sprites
  (`src/rendering/sprites/fenceSprite.js`).
- **Not:** the Exterior (the building's own outline, which the Yard doesn't change), or the room's
  random scatter, which is cleared from round a Settlement's huts so the Yard reads.

### Footpath
- **Definition:** The worn track from a hut's door: toward the south exit from a lone Hut, to the
  Commons in a Settlement. It wanders like a real track instead of turning in right angles, and
  thins out as it leaves the yard. Every hut has one, so a path never gives away what lives inside:
  a hostile hut's Footpath has gone to ruin (broken, with something cut across it), and the Wise
  Fellow's is stepping stones.
- **In code:** `YardPlacer.layFootpaths` in `src/systems/yardDressing.js`; `footpath` and `step`
  in `YARD_PROPS`. Walkable. The Crossroads' roads are laid with the same `footpath` prop
  (`src/systems/crossroadsDressing.js`), which is why they share its colour and rhythm.
- **Not:** the Zenith's Trail (`zenith_trail`), which is part of the summit's authored map.

### Commons
- **Definition:** The trampled patch where a Settlement's Footpaths meet, between the huts and the
  south exit, with one zone mark at its edge (a crate, a lightning rod, cinders, a lantern). It's
  what makes the huts read as one place.
- **In code:** `YardPlacer.findCommons` and `placeCommonsMark` in `src/systems/yardDressing.js`;
  `COMMONS_MARK` in `src/data/yards.js`. Settlements only.
- **Not:** a room or an interactable. Nothing happens there.

### Background Object
- **Definition:** A non-entity environmental object that occupies a room tile, can be destroyed
  (by fire, water, impact), and may have interactive effects or drop items.
- **In code:** class `BackgroundObject` in `src/entities/BackgroundObject.js`; the
  `BACKGROUND_OBJECTS` catalogue in `src/game/GameConfig.js`. Properties include flammability,
  conductivity, interaction type, drop chance/table. Managed by collision and elemental
  systems (FireSystem, ElectricitySystem, WorldEffectsSystem).
- **Not:** an Enemy or Ingredient. Objects are static/semi-static environmental features, not
  autonomous or droppable initially.

### Brush
- **Definition:** A kind of Background Object, low growth that clears to anything. SPACE
  (armed or not), every melee weapon including blunt ones, and projectiles all destroy it.
  Projectiles stop on it instead of passing over. A blunt or axe strike always clears it in
  one hit. Members: Shrub (`%`) and Brambles (`+`).
- **In code:** `kind: 'brush'` on the `BACKGROUND_OBJECTS` entry, set by spreading the
  `BRUSH` rule set in `src/game/GameConfig.js` (which also carries
  `bulletInteraction: 'interact-destroy'` and `acceptsInteractions: ['all']`). Code asks
  `obj.data.kind === 'brush'`, never a char check. Hp, drop, and `dropChance` stay
  per-entry.
- **Not:** Grass (`|`, `cuttable`, which is choosy about its cutters), Bush (`&`), or
  Stump (`ŋ`). Those may share a look or a placement group in `RoomGenerator`, but not
  Brush's rules.

### Lightweight
- **Definition:** A Background Object light enough that a Rolling rock crushes it and rolls on
  without stopping. Members: Shrub (`%`), Bush (`&`), Brambles (`+`), Mushroom (`n`) and Tall
  Grass (`|`, which is flattened to cut grass rather than destroyed). A crushed object gives
  its usual drop.
- **In code:** `lightweight: true` on the `BACKGROUND_OBJECTS` entry
  (`src/game/GameConfig.js`), read by `BoulderSystem._crushLightweight`.
- **Not:** Brush (a separate rule set about which weapons clear it; the two overlap in
  members only), or anything a bomb breaks (which spends the rock instead).

### Weapon Timing
- **Definition:** The multi-phase cycle of a melee/ranged weapon attack: Windup (startup delay
  before damage), Recovery (cooldown after impact), and optional Reload/Charge phases for
  certain weapon types. All values are in Double-seconds.
- **In code:** weapon data fields: `windup`, `recovery`, `reload`, `charge` in `src/data/items.js`.
  Weapon ticks at `PHYSICS.WEAPON_TIMER_RATE` (= 2). Compare to playtesting simulator by ÷2.
- **Not:** just damage or accuracy. Timing defines weapon feel and combat rhythm.

### Parry
- **Definition:** A cooldown-gated window in which a melee hit is turned aside: windup, then the
  window open (a `]` over the holder), then cooldown. A hit from within the holder's arc while it
  is open does no damage to the holder. A catch spends the window: it closes on the hit it turned
  aside and the cooldown starts, so a second swing straight after lands. A stun or knockback on
  the holder cancels a window winding up or open the same way. Holders: the Duelist
  (`data.parryMechanic`, counter-attacks) and the player in a Buckler (`◍`, reflects half the
  blow). The player's catch also stuns the attacker one pip and knocks it back (the riposte).
  A **Held Parry** (`parryMechanic.held`, the Phalanx) has no cycle and no spending: its owner
  raises it (after `parryWindup`) and lowers it, it faces the holder's `guardAngle` instead of the
  attacker, and it is down whenever the holder is stunned, zapped, asleep, frozen or knocked back.
  Every catch, held or not and the Parry Lesson's too, plays the `parry` SFX.
- **In code:** `src/entities/enemyMechanics/ParryMechanic.js` — `tickParry` (the cycle),
  `holdParry` / `isHeldParryUp` (the Held Parry), `playParrySound`,
  `parryCatches`, `expendParry` (a catch), `cancelParry` (called from the status core
  `applyStatusEffect` on stun/knockback and from `PhysicsSystem._applyKnockbackForce`),
  `PlayerParry.riposte` (called from `PlayerDamageSystem.resolveGuard`).
- **Not:** the staff block (held SPACE, stops arrows, no window); Weapon Timing's Recovery.

### Phalanx
- **Definition:** Red zone Enemy `4` (VIER) that spawns as a squad of two to four, each carrying a Spear
  behind a Held Parry. Only a melee blow from behind lands; projectiles, traps, magic and the Red
  Warrior's roll land from any side. The squad forms up into a Formation on sight.
- **In code:** `src/data/enemies.js` `'4'` (`data.phalanx`), `src/entities/enemyMechanics/PhalanxMechanic.js`;
  spawned by `roomFeatures.js#spawnPhalanx`, which links the members with `createSquad`.
- **Not:** a Leader/Follower group (no leader; the squad thinks through its first member able to act).

### Formation
- **Definition:** How a Phalanx squad stands once it has seen the player, rolled at each form-up:
  `line` (side by side across the heading, every guard toward the player) or `ring` (back to back
  around a centre, guards outward; the shape follows the number left — two back to back, three a
  triangle, four a square). The squad re-decides every `thinkInterval`, its heading and each
  guard turn at a capped rate, and one member's thrust holds the others' for `strikeStagger`.
  It never forms while a member is stunned or asleep and breaks the moment one is, or when no
  member is engaged any more.
- **In code:** `PhalanxMechanic` — `squad.formation`, `_formUp`, `_assignSlots`, `_slotFor`.
- **Not:** a bat flock's swirl (FlockMechanic), which never guards or holds slots.

### Parry Lesson
- **Definition:** What the Weapons Master offers for one coin, once per run, when there is
  nothing left to train: the held weapon is melee and already trained (never with a bow, gun,
  wand or empty hands). He raises his own Parry on a steady cycle; a swing that meets it does no
  damage and knocks the player back, stunned (without the stun's disarm). A swing that lands
  while it is down counts, and two end the lesson. After it he offers a Buckler, once per run,
  asking for a gem if the player carries one, else 2 coins, else an Artifact. Both are asked
  about and bought from his ASK ABOUT menu: the LESSON row, which becomes BUCKLER once the
  lesson is taken.
- **In code:** `src/systems/ParryLesson.js`, owned by `WeaponsMasterSystem` (`parryLesson`;
  `resetRunState` is in the Reset Registry). His offer line comes from `offerLine()`, the
  purchases from `buyLesson()` / `buyBuckler()`;
  `NeutralCharacter.talkSuspended` keeps SPACE a swing while the lesson runs.
- **Not:** weapon training (the permanent +1 damage or technique per category); PERSUADE does
  not give either away.

### Armor Training
- **Definition:** What the Weapons Master sells under ASK ABOUT → ARMOR (TRAIN DODGE and TRAIN
  DEFENSE, beside CHECK, his remark on the worn armor). Each has three levels per character,
  per run: a dodge level adds a 15% chance to avoid a hit, a defense level takes 1 off every
  hit. Both stack on the worn armor's own and, like it, don't apply to a hit that ignores
  armor. Level 1 costs 2 coins, level 2 five coins or a gem, level 3 a Diamond or three gems
  (cheapest gems taken first). As with every row of his, the first pick hears the price and
  the next pays it.
- **In code:** `src/systems/ArmorTraining.js`, owned by `WeaponsMasterSystem`
  (`armorTraining`); levels on the character's loadout (`characterLoadout.armorTraining`,
  pointed at by `player.armorTraining`), prices and per-level values in `ARMOR_TRAINING`
  (`items.js`), applied at the hit by `PlayerDamageSystem` (`armorTrainingBonus`).
- **Not:** weapon training (WEAPON → TRAIN: +1 damage, or the category's technique — a gun's
  is accuracy, halving its spread); armor's own `dodgeChance` / `defense`; Luck's dodge.

### Impact Size
- **Definition:** How much ground a shockwave hammer's blow covers: the side, in cells, of the
  square it strikes, centered on the carrier. Everything inside is hit once, at the instant
  of impact. The ring the blow sends out afterwards deals no damage; it only shakes the
  background and knocks back the enemies it sweeps past. The default is 3 (the carrier's
  cell plus one cell all round); Bone Crusher swings 5.
- **In code:** `data.impactSize` (default `DEFAULT_IMPACT_SIZE` in `Item.js`), read by
  `Item.createMeleeShockwave()`, which returns one hit with `triggerShockwave`. The ring is
  `game.playerShockwave` (started by `WeaponEffectsSystem.startShockwave`, advanced by
  `InteractionSystem.update`). Its knockback is `shockwaveKnockback` (default
  `SHOCKWAVE_KNOCKBACK`), and a ring with `knockback: 0` (the Pearl and Sunken Ship reveals) is
  visual only.
- **Not:** a timed AoE. The old three delayed damage rings are gone. Not `range`, which says what
  a weapon can be swung at. Not `explodeRadius`, the burst an `explode` hit adds where it lands.

### Gemstone
- **Definition:** A special Ingredient that crafts with a base weapon to produce a gem-infused
  Crafted item with enhanced effects (Gem Staves, Gem Whips, etc.).
- **In code:** Gems (Sapphire, Ruby, Topaz, Onyx, Emerald, Garnet, Force Wand) defined in
  `src/data/items.js` as Ingredients; recipes in `src/data/recipes.js` combine gem + base
  weapon.
- **Not:** a regular Ingredient or Crafted item; a special upgrade path for weapons.

### Rainbow Necklace
- **Definition:** The four Gem Necklaces in one: a passive consumable (`ᑚ`) that takes −1 off
  burn, freeze and electric damage and halves poison and goo slow. Only the Jeweler makes it,
  from Ruby, Sapphire, Topaz and Emerald plus 3 coins.
- **In code:** `ITEMS['ᑚ']` (`src/data/items.js`): `elementReduction` + `poisonResist` /
  `slimeResist`, summed by `EquipmentEffectsSystem`. No recipe. Sold as the last row of
  `JEWELER_WARES`.
- **Not:** the Rainbow Stone (the forged form with magic damage; unbuilt, see planning inbox).

### Errand
- **Definition:** An NPC-initiated task that the player can accept and complete (e.g., fetch
  an item, defeat an enemy type). Completion may unlock new zones or grant rewards.
- **In code:** managed by `ErrandSystem`; NPC data includes errand definitions; state tracked
  on `game.activeErrand`. NPCs spawn errand offer messages in their rooms.
- **Not:** a dialogue choice (errands are transactional); not automatic (player must accept).

### Fishing
- **Definition:** An alternative gameplay mode where the player casts a line (Bobber) into
  water, catches fish, and may encounter special NPCs (Rusalka).
- **In code:** triggered in rooms with water; `FishingSystem` handles Bobber physics
  and catch mechanics. Uses `fishingSpots` data per zone.
- **Not:** combat. Fishing is a non-violent, skill-based mini-game.

### Rusalka's Call
- **Definition:** The lethal Rusalka's voice before she surfaces: "Come to me.", "Oh, come to
  me.", "Come and see." rise one after another from the water where she will appear, then she
  appears. Called by standing in a quiet, fished-out Lake's water (at once if a Rusalka has
  already appeared this run); stepping out of the water ends that call and she doesn't come. A
  call from a fishing catch or the Quagmire's last round always ends in her arrival.
- **In code:** `beginRusalkaCall` / `updateRusalkaCall` in `src/systems/RusalkaCall.js`; state
  on `fishingSystem.rusalkaCall` (`needsWater` marks a call the water can end) and
  `fishingSystem.lakeWaterTime`. The words are floating combat text (`createDamageNumber`) in her
  color — never the THREE's center-screen voice.
- **Not:** the Cure Rusalka (PolymorphSystem's healer, which arrives without a call).

### Polymorph
- **Definition:** A special mechanic that temporarily transforms the player or enemies into a
  different form with altered stats, movement, and abilities.
- **In code:** `PolymorphSystem` in `src/systems/PolymorphSystem.js`; transformation state
  tracked on entity. Can be applied by spells or consumables.
- **Not:** a permanent stat change. Polymorph effects wear off or are explicitly reversed.

### Warp
- **Definition:** A mechanic that teleports the player or enemies to a different location
  (room, zone, or special area) instantly, bypassing normal movement.
- **In code:** `WarpSystem` in `src/systems/WarpSystem.js`; triggered by spells, special tiles,
  or NPC interactions. Updates player position and triggers room entry logic.
- **Not:** normal movement or pathfinding. Warp is instantaneous spatial displacement.

### Three Room
- **Definition:** The source-head of the game — a Neutral Room holding one carved object with
  three slots in it and a shut door to the north. Found only by travelling north three times
  in a row (a zone boss room's north never counts, and it breaks the streak), or through a
  Gray zone `'3'` room. What is placed in the slots decides how the run
  can end.
- **In code:** `threeRoom` script in `src/data/neutralRooms.js`; `room.isThreeRoom`;
  `ThreeRoomSystem` owns the offerings, the music, the door and the Death cinematic;
  `DeathFightSystem` owns the Death Fight that follows; `ThreeRoomRenderer` draws the
  frames, the darkness and Death. Carrying torch light (`hasTorchLight`) colors each frame
  with its slot's REST role color — apex red, left cyan, right yellow (`FRAME_TORCHLIT_COLORS`).
  Inside it the Three answers for itself (`ThreeVoiceSystem`): talk words (TALK, SPEAK,
  HELLO, GREET) get its own line, and a Wish Spell is not granted but named by its Wish Kind
  (`FOR ENEMIES.` / `FOR GLORY.` / `FOR CONTROL.`), except REVIVE on the death screen.
  While the Death Fight runs, Death answers first (`DeathFightSystem.answer`).
- **Not:** "Triangle Room" (the superseded cosmology name), "puzzle room" (reserved — that is
  the dungeon side-room authoring pathway), "altar", "shrine".

### Offering
- **Definition:** A symbol placed into one of the Three Room's three slots. Placement is
  one-shot: an offering can never be changed once made.
- **In code:** `ThreeRoomSystem.placeOffering()`; stored on the slot Background Object.
- **Not:** "sacrifice", "sacrifice item", "insert", "deposit".

### Globe of Offerings
- **Definition:** The menu the Three Room's slots are fed from — a slowly turning sphere with
  the run's symbols on its surface, back face never drawn. It offers back only glyphs the run
  actually touched, so the puzzle is unsolvable on some runs by design.
- **In code:** `ThreeSlotGlobeSystem` (state, input, selection) + `ThreeSlotGlobeOverlay`
  (render only); opened through the PauseSystem modal hook.
- **Not:** "symbol menu", "item wheel", "carousel", "picker".

### Power Trio
- **Definition:** The set that satisfies the Three Room by **form** — a weapon in the apex
  slot (Instinct), armor in the left (Experience), a consumable in the right (Convention).
  It opens the north door, and behind the north door is the Death Fight.
- **In code:** `SLOT_FORMS` in `ThreeRoomSystem`.
- **Not:** "the three powers", "correct set", "win condition".

### True 3
- **Definition:** The one exact set of offerings the room is looking for — `⫧` Holy Hammer
  (not the Onyx or Cinder Hammer it is forged from), `⊙` Spectacles, `🜛` Mana Potion, in the Instinct / Experience / Convention slots. It is
  spared the north door and instead liberates South of Rest: an ending by permission.
- **In code:** `TRUE_THREE` in `ThreeRoomSystem`. Because those three items are themselves a
  weapon, an armor and a consumable, the True 3 also satisfies the Power Trio's form rule —
  identity is therefore tested first and form is the fallback.
- **Not:** "the right answer", "solution", "correct combination".

### Cracked Slot
- **Definition:** A Three Room slot that broke: either its offering was the wrong form for it
  (the slot goes gray and keeps the wrong glyph — the mistake stays visible), or GIVE cracked
  it empty. Cracking is what curses the run, and a set with a cracked slot never opens the
  north door: only a Power Trio or the True 3 does, so the Death Fight is always met uncursed.
- **In code:** `threeCracked` flag on the slot Background Object, set by
  `ThreeRoomSystem._crack` (from `placeOffering` or `crackSlot`); `FRAME_CRACKED_COLOR`,
  `CRACK_COLOR` and `_drawCracks` in `ThreeRoomRenderer`.
- **Not:** "failed slot", "invalid placement".

### Give
- **Definition:** The Three Room's trade. Typing GIVE there, the Three asks which Wish Kind,
  naming only the kinds whose slot is still empty (`POWER, INFLUENCE, OR GAIN?`, then fewer).
  Answering an open kind spends a Wish, flashes the screen white, cracks that kind's slot
  (Power the apex, Gain the left, Influence the right) and the Three tells the name of a random
  Wish Spell of that kind. A kind not offered, or no wish left, gets `NO.`. The crack curses
  the run like any other.
- **In code:** `GIVE` in `src/data/spells.js`; `ThreeVoiceSystem.giveQuestion` / `give`
  (`GIVE_KINDS`); the crack is `ThreeRoomSystem.crackSlot`.
- **Not:** an Offering (nothing is placed); not a Wish Spell itself (it carries no `wish`
  field, so the Three Room's wish comments never swallow it).

### Death (the Three's Figure)
- **Definition:** The Three's own figure, `☠` drawn three cells tall, met behind the Three
  Room's north door. Its voice is the Three's voice. It takes no damage — a blow only throws
  it back, and each blow takes a little off its top speed for the rest of the fight. Its touch,
  which reaches only the middle of the skull, ends the run outright: no Death Save catches it.
  Enemies and Death never touch each other.
- **In code:** a `BackgroundObject` with `isDeath` (`ThreeRoomSystem._releaseDeath`), moved
  by hand by `DeathFightSystem`; the touch is `ThreeRoomSystem._resolveContactDeath`; drawn
  by `ThreeRoomRenderer.renderDeath`.
- **Not:** an Enemy (it is not in `ENEMIES` and has no State), a boss, "the Reaper". Not
  Death / Permadeath, the run ending it causes.

### Death Fight
- **Definition:** What follows the north door: less a battle than a recruitment — Death's
  invitation to take the Cursed Run on the way to the Gray Crown. It runs through the Death
  Fight Phases in order and ends with Death killing the player: FULFILLMENT NEARS, SEEK THE
  CROWN. Taking the offered CONSUME is the recruitment accepted. Any revive
  sends Death back to the far corner from a standstill. After a kill by an enemy the fight goes
  on where it stood; after Death's touch it starts over from Death's arrival.
  Through every phase but Fulfillment Death says, at random, `END OF LINE`, `RETURN` or
  `ENTER`, the words for the key no one taught, and while the fight runs the ENTER key flashes
  the screen white. Once a run, a player who dies after the Weak phase hears Death say
  `CONTINUE` over the body, and the fight goes on where it stood. That costs a wish (and a quick
  slot) when one is left, as the word always does, and nothing when none is.
- **In code:** `DeathFightSystem` (`src/systems/DeathFightSystem.js`), ticked from
  `ThreeRoomSystem.update` once the cinematic reaches `chasing`; `fight` is its state, reset
  per room (Reset Registry). `game.deathSpokeConsume` is the run-scoped once-a-run flag for
  the CONSUME line. Every revive goes through `ThreeRoomSystem.onRevive`.
  Death's CONTINUE: `onPlayerDeath` keeps the fight (`fight.down`), `updateDeathScreen` says
  the word and revives (`WishSystem.executeRevive`, `free` with no wish left), `resume`
  picks it up again; `game.deathContinueGiven` is its run-scoped once-a-run flag. The ENTER words are
  `_tickEnterWords`, the flash `onEnterKey`.
- **Not:** a boss fight (nothing in it can be won), "the Death chase" (the chase is only its
  first phase), "Death battle".

### Death Fight Phase
- **Definition:** One stage of the Death Fight, in order:
  - **Hunt** — Death comes, faster and faster; a talk word stops it once for `DO YOU FEAR US?`.
    After 15s: `FIGHT`.
  - **Weak** — three weak-tier enemies drawn at random, one at a time, Death still hunting. On the second spawn
    Death says `CONSUME` (once a run). **Watch**: a nameless CONSUME takes the enemy free of
    a wish and curses the run; Death says its true name, then `GOOD.`, and stands watching
    until the weak tier is spent.
  - **Live Forever** — `LIVE FOREVER`; the hunt again, slower than the player's walk. Three
    normal-tier enemies drawn at random, one at a time.
  - **Horde** — every weak and normal entry at once. With a wish left Death says
    `PURGE!`, and PURGE then clears the room with no wish question, breaking a quick slot.
    With none, the horde is fought down.
  - **Dash** — three elites drawn at random, then every boss. Death hovers, then every 5s a dark silhouette runs the
    locked line ahead of it and Death crosses the room on that line.
  - **Fulfillment** — the queue is spent; the closing lines, then Death arrives.
- **In code:** `fight.phase` in `DeathFightSystem`: `'hunt'`, `'weak'` (Watch is
  `fight.watching`), `'forever'`, `'horde'`, `'dash'`, `'fulfillment'`.
- **Not:** a Telegraph or an Enemy State — Death has no State machine.

### Library Queue
- **Definition:** The ordered list the Death Fight spawns from: every enemy with a true name,
  weak → normal → elite → boss, registry order inside a tier. Pacifists and water-bound
  enemies are left out. The horde brings its weak and normal entries whole; the single spawns
  are three drawn at random from each tier but boss, then every boss. Every Death Fight spawn rises next to a border wall, away from the
  player.
- **In code:** `buildLibraryQueue()` in `DeathFightSystem`; `fightQueue()` draws `fight.queue` from it.
- **Not:** a zone spawn table (it ignores Zone and Depth).

### Cursed Run
- **Definition:** The state a run enters the moment its first Wish is spent, of any kind, or
  a Three Room slot cracks, or the first CONSUME lands. Every way in looks the same: a Wish is
  spent if one is left (a Wish Spell, GIVE and CONSUME have spent theirs already), the screen shakes and flashes white, every sound goes muffled, and the player is held still
  while power streams into them, turning them gray before the gray fades and they can move
  again. The Three Room can no
  longer be found for the rest of the run, the Graveyard fills as rooms are explored, and REST
  eventually turns gray, stops healing, and starts admitting undead from the south. Charon
  meets it with a cursed line, then stops coming; once REST has given way he returns once to
  say farewell, and from then on EXPLORE's way back to REST is shut, its door gray.
- **In code:** `game.cursedRun`, set only by `CursedRunSystem.begin(game, { spendWish })` —
  called from `WishSystem.spend` (every spent Wish), `ThreeRoomSystem._beginCurse`, `ConsumeSystem.confirm` and the Death Fight's
  nameless CONSUME (`DeathFightSystem._consume`); the hold is an
  AnimationSystem lock, the draws are `CurseMarkDraw.js`, the muffle is `AudioSystem.muffle`. Everything the flag
  changes outside the Three Room is owned by `CursedRunSystem`, including when REST itself
  gives way (`isRestDecayed`), how Charon meets each REST visit (`charonVisit`), and whether
  his farewell has shut the way back (`isRestSealed`).
  The hut Wise Fellow rolls from the zone's `cursedSayings` (`zones.js`) instead of its
  `wiseSayings` (`WiseFellow.setHint`). Most NPCs meet it once and are then Forsaken.
- **Not:** "cursed mode", "bad ending", "hard mode".

### Forsaken
- **Definition:** An NPC kind that has met the player on a Cursed Run. Each kind gets one
  interaction with its own cursed line: the Camp NPC joins as companion, the Fisherman leaves a
  fish, the Bridge Worker rises as a Risen, the Jeweler waives her coin, and the Storyteller
  tells Cursed.md. After that, no NPC of that kind is met again for the rest of the run. The
  visit that Forsook it still finishes, so a menu opened from that interaction works as normal.
- **In code:** `CursedRunSystem.forsake(game, npc)` records `npc.constructor`;
  `isForsaken(game, Kind)` gates every spawn site (HutSystem `_isForsaken`, roomFeatures,
  RidgeSystem, RoomGenerator's camp, `ErrandSystem.createTraveler`, `StorytellerSystem`);
  `greet(game, npc, line)` is the one-line greeting for menu NPCs (Weapons Master, Wizard,
  Shopkeeper, Jeweler). A Forsaken NPC that turns hostile goes through `turnToRisen`. Run state:
  cleared in `hardReset`.
- **Not:** "banished", "cursed NPC", "dismissed", per-NPC (it is per kind).

### Curse Clock
- **Definition:** The second timer, drawn in gray beside the run timer in the Tab inventory
  overlay, that starts the moment a Cursed Run begins and counts how long the curse has been
  carried. Bare digits, no label, like the run timer.
- **In code:** `CursedRunSystem._curseStartedAt` (set by `begin` when the curse lands),
  drawn from `CursedRunSystem.formatCurseClock(game)` by `InventoryOverlay`; shares
  `formatElapsed` with `RunTimerSystem`.
- **Not:** "curse timer", "doom clock", "second run timer".

### Misfire
- **Definition:** The player turning on themselves on a Cursed Run: the next dodge or attack is
  dropped or goes off late, or the player wanders on their own toward lava, poisoned water or
  deep water. Rolled per minute of play, at a rate that grows with rooms explored since the curse
  began × slots broken this run: unnoticed at first, more than once a minute at the cap. A broken
  slot is either kind: a Cracked Slot, or a quick slot destroyed by a Wish (so wishes spent
  before the curse began count); at most six, three of each.
- **In code:** `CursedRunSystem` — `updateCurse` rolls it (`_rollMisfire`); `gateDodge`
  (`CharacterSystem.updateDodge`) and `gateAttack` (`CombatSystem.tryUseHeldWeapon`) take the
  press; a wander holds the movement keys through `heldKeys` (main.js's held-keys chain). The
  rate is `misfireRate(game)`: `MISFIRES_PER_MINUTE_AT_CAP` × min(`curseDepth(game)`,
  `CURSE_DEPTH_CAP`) / cap, where `curseDepth` is rooms × `brokenSlots(game)`
  (`_crackedThreeSlots`, counted by `recordCrack` from `ThreeRoomSystem._crack`, +
  `game.wishesUsed`; the quick-slot half is `game.destroyedSlots`). 0 on an uncursed run.
- **Not:** "fumble", "glitch", "confusion" (Dizzy is its own status effect).

### Undead
- **Definition:** The risen figures a Cursed Run fills the world with — around a cracked slot,
  through the Graveyard, and finally inside REST. They shamble and crowd; they do not attack,
  take damage, or drop anything. They borrow the gray zone's letters (`S` Skeleton, `Z` Risen
  and up) because the curse is bending the world toward gray.
- **In code:** `UndeadSystem` (`src/systems/UndeadSystem.js`), drawn by `drawUndead`
  (`src/rendering/ui/UndeadRenderer.js`). Not `Enemy` instances — see the system's header.
- **Not:** "ghosts", "spirits", "mobs", "wanderers".

### Graveyard
- **Definition:** The room south of REST, opened by a Cursed Run — undead milling below a hard
  divider between its top third and its lower two thirds. It fills further with every newly
  explored room.
- **In code:** the `graveyard` Neutral Room script (`src/data/neutralRooms.js`); population and
  growth in `CursedRunSystem`. Reached by REST's south exit, and its return exit goes back to
  REST rather than EXPLORE.
- **Not:** "cemetery", "boneyard", "crypt".

### Graveyard Divider
- **Definition:** The unbroken wall across the Graveyard separating the top third the player
  stands in from the lower two thirds the undead mill in. It has no gap — the point is that the
  crowd can be seen and not reached. Once REST has given way it lies shattered: rubble along the
  same row, broken on the first visit after the decay, still solid.
- **In code:** the `graveyard_divider` Background Object variant (`GameConfig.js`), stamped a
  cell at a time across `room.graveyardDividerRow` by the `graveyard` script; shattered by
  `CursedRunSystem._shatterDivider` (from `populateGraveyard`) while `isRestDecayed`.
- **Not:** "fence", "barrier", "gate", "partition".

### Barricade
- **Definition:** Something stamped across an exit lane that asks what the run is carrying and
  answers by opening or not. Unlike the Graveyard Divider it is meant to be cleared — by force,
  by tool, by sacrifice, or by neutralizing what it is made of. A room raises at most one, never
  across its south exit, and never before the third room of a zone unless the Three Room approach
  is what raised it. In the Underground it stands only on an Exit Clearing, never over the
  obsidian, and leaves the Ramp, its cap rocks and the row in front of it clear; a Foot Race is
  never raised there, because a clearing has no run for it.
- **In code:** `BarricadeSystem`, with the `barricades` catalogue holding every one that exists
  and `laneCell`/`laneCells` giving a layout an exit's own frame of reference so it can be
  authored once and raised any direction. Live state is `room.barricade` and never `game.*` — it
  dies with the room. Its objects are flagged `structural` so roomFeatures' stray-object sweep
  leaves them alone.
- **Not:** "gate", "blocker", "wall", "plug", "obstacle". ("Gate" survives only inside the
  authored family names below — a Barricade is never *a* gate on its own. "Plug" stays a
  descriptive word for the part that fills the lane, as in the definition above; it is never a
  name for the Barricade itself.)

### Barricade Family
- **Definition:** The set of Barricades one exit-letter colour can raise, and the kind of question
  they all ask. The colour a player already reads for "where does this go" doubles as "what will
  this ask me for": **craft gates** (green) want a tool used a particular way; **mastery gates**
  (red) want a combo — something the run owns used together with a move or with the room; **sacrifice gates** (cyan) want meaningful progress
  given away; **mage gates** (yellow) want the run's relationship to affinities and the elements.
  Gray has no family and raises nothing — gray is the Three Room's own signage.
- **In code:** `BARRICADE_FAMILIES` keyed by family name, `FAMILY_BY_COLOR` mapping a `ZONE_COLORS`
  value onto one. A family that is empty raises nothing rather than borrowing another family's
  question. Red's members: the Rubble Wall (`hammer_lock`), the Watcher Eye
  (`eye_lock`), the Chasm the Pole Vault crosses (`gap_lock`), the Brick Wall (`punch_lock`) and
  the Foot Race (`foot_race`). Cyan's only member so far is the Barricade Target, which asks for a gun or a
  bow rather than a sacrifice.
- **Not:** "barricade type", "gate category", "tier", "colour group".

### Petrified Tree
- **Definition:** Wood already turned to stone — the Barricade plug on the third north.
  Gray, impassable, and openable only by an axe over several swings. It does not burn, so fire
  is not a way around the axe.
- **In code:** the `petrified_tree` Background Object variant (`GameConfig.js`). Shares the
  ordinary Tree's `'Y'` char deliberately, because CombatSystem keys the axe requirement on the
  char; the variant keeps that gate while dropping the Tree's flammability and `slowing`.
- **Not:** "gray tree", "stone tree", "dead tree", "fossil tree".

### Rubble Wall
- **Definition:** The red hammer Barricade's plug: a heap of fallen stone (`%`) that only a
  rolling rock brings down, and it brings the whole plug down at once. Swings and bombs bounce off
  it. Two loose Cavern Rocks wait in the lane in front of it for the Onyx Hammer to set rolling.
- **In code:** the `rubble_wall` Background Object variant (`GameConfig.js`), raised by the
  `hammer_lock` entry in `barricades.js`. Its `rockBreakable` flag is what
  `BoulderSystem._strikeFixtures` looks for, and the hit goes to `BarricadeSystem.strikePlug`,
  which lifts the plug. The staged rocks are the descriptor's `rollables`, placed by
  `_placeRollables` and left non-structural so `isHammerRollable` accepts them. Not `bombable`.
- **Not:** "rubble", "rock wall", "debris", "rock plug".

### Brick Wall
- **Definition:** The red fist Barricade's plug: a red wall of hands (`☛`) that only a Punch opens.
  One landed Punch brings the whole plug down, with no accuracy roll. Weapons, shots and bombs
  bounce off it, so a run has to fight with an empty hand or a spent weapon to pass.
- **In code:** the `brick_wall` Background Object variant (`GameConfig.js`), raised by the
  `punch_lock` entry in `barricades.js`. `PunchSystem._strikeBrickWall` looks for its
  `punchBreakable` flag in the active layer's objects, and the hit goes to
  `BarricadeSystem.strikePlug`. `indestructible` is what turns everything else away.
- **Not:** the Rubble Wall (a rolling rock's), the Barricade Wall (answers only to its fixtures).

### Foot Race
- **Definition:** A red Barricade: a sealed plug with a Race Button set in its face. Striking the
  button raises a Race Flag on open floor far from the player, and touching it in time lifts the
  plug. Walking or chaining rolls with a weapon in hand can't get there; an empty hand's sprint
  can. If time runs out the flag vanishes and the button can be struck again.
- **In code:** the `foot_race` entry in `barricades.js` (shape `footrace`, `clearSpeed` in px/s),
  run by `BarricadeSystem._tickRace`, with the `race_button` and `race_flag` Background Object
  variants. The allowance is the straight-line distance over `clearSpeed`. The race lives on
  `room.barricade` (`button`, `flag`, `raceTimer`).
- **Not:** the Flag weapon (`⚑`, a crafted item with the same glyph).

### Watcher Eye
- **Definition:** The red roll Barricade's trigger: an eye in the lane in front of a sealed plug.
  It shuts when it sees the player come within three cells on its own plane (a player in the
  Underground's cave below it is out of sight), and a melee blow on it while it is
  open is the only thing that lifts the plug. It does not see a player who is rolling, hidden by
  the Cyan roll or wearing the Moss Cloak, nor one behind a sight-blocking cloud (steam, the
  Smoke Bomb's smoke, Bloom Mantle pollen). So the dagger's roll-end stab is the answer, and so is
  walking up unseen. Once shut, it opens again only after the player has been out of its sight
  for a second. Shots, thrown weapons, bombs and rolling rocks leave no mark on it.
- **In code:** trigger kind `'eye'` (`triggerMachine.readTrigger` → `readWatcherEye`), built by
  `createWatcherEye()` (`src/systems/WatcherEye.js`) as the `watcher_eye` Background Object
  variant; raised by the `eye_lock` entry in `barricades.js`. CombatSystem's melee loop hands a
  blow to `strikeWatcherEye()`. Glyphs: `o` open, `-` shut, `*` struck.
- **Not:** "eye switch", "sentinel", "watcher", "eyeball", "eye trigger".

### Pole Vault
- **Definition:** The spear's crossing move. Thrust a spear, then roll the same way while the
  thrust is still out, and the roll carries the player over one cell of Chasm and lands on the far
  side. The roll keeps its ordinary effects, such as i-frames, hide and cooldown; only its path
  changes. If the cell past the Chasm is not open, the vault does not happen and the roll is an
  ordinary one. It answers the red `gap_lock` Barricade, a Chasm in front of the exit letter. The
  yellow mage's Blink crosses the same Chasm.
- **In code:** `tryPoleVault()` (`src/systems/PoleVault.js`), called by CharacterSystem right
  after a roll starts. It sets `player.dodgeRoll.vault` (`{fromX, fromY, toX, toY}`) and
  `player.ignoreBackgroundCollision`. PlayerDodgeRollSystem eases the body along the jump
  (`stepPoleVault`), and `endPoleVault` lands it. Only Chasm objects (`data.chasm`) count. A
  dungeon Gap is a collision-map cell, so it cannot be vaulted.
- **Not:** the Vault (the V Room's locked chamber) or the Dungeon's Vault floor; "pole jump",
  "spear jump", "leap".

### Vault
- **Definition:** The locked chamber in a V Room. Each zone guards it its own way. In green, a
  key rock beside it gives up the Vault Key. Gray asks for the Skull Key. In red, brute force
  breaks its wall: the Red Warrior's roll, a boulder, a bomb, or the room's Push Rock. In cyan, a
  switch is buried in a snow field away from it: treading the snow uncovers it, and SPACE on it
  opens the Vault. Yellow has no lock, so only Blink gets in. Every Vault but
  yellow's can also be bombed open.
- **In code:** `room.vaultInfo` (built in `RoomGenerator`), with `unlockMethod` taken from
  `VAULT_UNLOCK_BY_ZONE` (`roomFeatures.js`) and opened through InteractionSystem
  (`unlockVault`, `tryBreakVaultWall`, `tryBombVaultWall`, `activateVaultSwitch`,
  `openVaultByPush`); the cyan switch is placed by `buryVaultSwitch`.
- **Not:** the Dungeon's Vault floor kind (the boss floor; see Floor Kind), which shares the name;
  the Pole Vault.

### Barricade Target
- **Definition:** The cyan Barricade plug: a block of bullseyes (`◎`), each broken by one bullet
  from a gun or one arrow from a bow, and by nothing else. Swings, bombs, rolls, boulders, a
  staff's missile, a boomerang and enemy shots all bounce off it.
- **In code:** the `barricade_target` Background Object variant (`GameConfig.js`), raised by the
  `targets` entry in `barricades.js`. Its `shotOnly` flag is the gate: `BackgroundObject.takeDamage`
  refuses any hit not marked `{ shot: true }`, and `handleBulletCollision` marks only a gun or bow
  shot (`isGunOrBowShot`). Shares `◎` with the hut's Looking Glass; the variant swaps the data.
- **Not:** "target block", "bullseye", "shooting gallery", "target wall".

### Cavern
- **Definition:** Like layer 1 in the U room, but a smaller, hut-sized area meant for secrets.
  Its hidden entrance sits inside a large, conspicuous cluster of unbreakable rocks; Bombs reveal
  it (or OPENCAVE, which breaks the rock the same way with a carried Sledgehammer, Onyx Hammer
  or bomb). On a push-seal Cavern (a quarter of them) the sealing rock is also a Push Rock with a
  hollow behind it, so leaning on it from the front opens the entrance too. It always has 2 lit torches that can be destroyed. The friendly Goblin (`G`) inside says
  "It's a secret to everybody." and drops between 2 and 5 coins.
- **In code:** `room.cavern` (a hut record with `hutKind: 'cavern'`), seeded by `seedCavern()`
  (`roomFeatures.js`) in any room letter where wall structures can spawn, never on top of one.
  Entered and exited through HutSystem; the interior comes from
  `CavernSystem.generateCavernInterior()`. The rocks are Cavern Rocks; the torches are
  `cavern_torch`. The Goblin is `FriendlyGoblin`. A push-seal Cavern (`CAVERN_PUSH_SEAL_CHANCE`)
  builds from `CAVERN_PUSH_SEAL_PATTERN`: its seal is `createPushRock(col, row, 'bombable_rock')`
  on `room.pushRocks` with `answer: 'cavern'`, and either way in ends at
  `CavernSystem.revealDoorAt()`.
- **Not:** "cave", "grotto", "secret room", "hidden hut".

### Cavern Rock
- **Definition:** The unbreakable rock a Cavern's mound is piled from. Bombs, hammers and pushes
  do nothing to one; it is the rock every Bombable rock and Push Rock is made to look like. Only
  where it is set down loose (not part of a structure) can the Onyx Hammer roll it.
- **In code:** the `cavern_rock` Background Object variant (`GameConfig.js`, `indestructible`,
  `hammerRollable: true`); placed by `seedCavern()` (`structural`, so never rollable), as the
  `push_lock` Barricade's decoys, the `hammer_lock` Barricade's rollables, the Hammer Trial's rocks and the rocks scattered on dungeon
  Entrance and Corridor floors (`DungeonFloorGenerator._scatterUnbreakableRocks`).
- **Not:** "boulder", "unbreakable rock" as a name, "stone".

### Bombable rock
- **Definition:** A rock that can technically be destroyed, but only by bombs. It hides a
  Cavern's entrance among the Cavern Rocks and looks the same as them. On a push-seal Cavern it
  is also a Push Rock.
  In the Underground's cave, a plug of 1-3 of them closes one side pocket off at its stub, with a
  glittering rock always waiting behind.
- **In code:** the `bombable_rock` Background Object variant (`GameConfig.js`, `bombable: true`),
  broken by `CavernSystem.bombBlast()` from the Bomb consumable, the Remote Bomb trap and a rolling
  rock, only on the blast's plane (the player's by default). The Underground's plug is
  `layout.bombableRocks` (`{pocketIndex, cells, closedKeys}`, `buildBombableRocks`;
  `isBombableClosed`), placed with `renderOnlyOnPlane: 1` by `placeBombableRocks`.
- **Not:** "cracked rock", "weak wall", "breakable rock".

### Push Rock
- **Definition:** A rock that looks identical to the unbreakable rocks around it but slides one
  cell when the player leans into it from a side with room. It is never a secret on its own,
  only the answer to a locked thing (in every green Ocean (`O`) Room the lock is the deep sea,
  and the Flippers lie under the rock; in a red V Room the lock is the Vault, whose wall gives
  to brute force, and an unassuming rock somewhere in the room is one). Moving it is a trigger. It cannot be moved back and never
  moves again.
- **In code:** the `push_rock` Background Object variant (`GameConfig.js`), built by
  `createPushRock()` and read by `readPushRock()` (`src/systems/PushRock.js`) as triggerMachine
  kind `'push'`, always `activation: 'permanent'`. The caller's `world` (`collisionMap`,
  `backgroundObjects`, `isReserved`, `onMove`) decides which cells it may slide into. It is placed
  by the `push_lock` Barricade (among `cavern_rock` decoys, via `decoyTypeId`), by floor and
  Puzzle Room templates (dungeon editor Push Rock tool; on a numbered floor `isReserved` keeps it
  off every staircase and landing cell, `floorAnchorCells`), as a Dungeon's gate rock (the
  Skull Key's alternative: `floor.gateRock`, set on the footprint of the floor's `push` descent
  by `DungeonFloorGenerator._buildScaffold` among the `cavern_rock`s scattered on every
  Entrance and Corridor floor, ticked by `DungeonPuzzleSystem._updateGateRock`, which emits
  the `push` Reveal once it is shoved off), and as a Room Push Rock: an entry on
  `room.pushRocks` (`{ rock, col, row, answer }`, `PushRockSystem`) whose `answer` names its
  lock — `flippers` on every Ocean Room's sand (`placeOceanPushRock` from
  `generateOceanTerrain`), `vault` anywhere in a red V Room outside the Vault
  (`placeVaultPushRock`, opening the wall through `InteractionSystem.openVaultByPush`).
- **Not:** "pushable block", "movable rock", "push block", "boulder".

### Bombable wall
- **Definition:** A dungeon wall cell (Puzzle Room or numbered floor) that only a bomb opens.
  It looks like the ordinary dungeon wall around it, but shakes when struck; a bomb blast breaks
  it and leaves the cell walkable. The Bomb Trial hides its triggers behind them; on a numbered
  floor, whatever one hides is optional (Progression Solver). Every bombable V room Vault (all
  zones but yellow) has a row of them as its bottom wall.
- **In code:** template grid glyph `B` (`src/data/dungeon/tiles.js`, stamped solid by
  `applyPuzzleTemplateToCollisionMap` / `applyTemplateToCollisionMap`) plus a `bombable_wall`
  Background Object variant on each such cell (`GameConfig.js`, `bombable: true`), placed by
  `DungeonFloorGenerator._placeBombableWalls`.
  `CavernSystem.bombBlast()` (a bomb, or a Rolling rock) breaks it and clears the cell's collision. Painted with the
  dungeon editor's Bombable Wall tool. On a Vault, `buildVaultUnlockExtras` places the row
  (`vaultInfo.wallObjects`, `structural`), and `InteractionSystem._openVaultWall` cracks the
  whole row, whichever unlock method opened it.
- **Not:** "cracked wall", "weak wall", "breakable wall", "secret wall".

### Bomb Trial
- **Definition:** The dungeon Puzzle Room that grants the Bomb Bag. A Bomb sits on the pedestal,
  whose flank slots show the Bomb recipe, and the bag sits on the dais. The room's floor panels
  are walled off behind Bombable walls; the stairs out unlock once every panel has been stood on.
  The alcoves are spaced so that each one needs its own bomb.
- **In code:** `src/data/dungeon/puzzleTemplates/bomb_trial.json` (`bomb_trial` in
  `PUZZLE_ROOM_TEMPLATES`, `weight: 1`). It uses the generic Puzzle Room fields: `B` cells,
  `panel` triggers, a `pedestal` with `weaponChar: '⊗'` and a `dais`.
- **Not:** "bomb room", "bomb puzzle", "Bomb Bag room".

### Mossy Rock
- **Definition:** A plain green-zone Rock that carries Moss, drawn moss-green. About one in five
  green Rocks is mossy. The player gets the Moss by interacting with the rock (SPACE), poking
  it with a shot, hitting it with any melee blow, or breaking it, whether or not it breaks; the
  Moss comes off once, and the rock turns back to rock color. Moss doesn't roll at random from
  green rocks any more: a rock with no Moss on it has none to give.
- **In code:** `BackgroundObject.mossy`, set at room generation by `seedMossyRocks(room)` in
  `src/systems/MossyRock.js` (called at the end of `RoomGenerator.generateRoom`). `shedMoss(game,
  obj)` drops it and is called from `InteractionSystem.interactWithObject`, the rock poke, the
  `rockHarvest` break and `CombatSystem`'s melee object hit.
- **Not:** a zone mineral roll (green's `ZONE_MINERALS` Moss is skipped by the poke and harvest
  rolls); "moss rock", "mossy boulder".

### Mana Rock
- **Definition:** A Rock with Mana (𝑚) in it, drawn in Mana's violet. It breaks to whatever breaks a
  Rock and gives 2 Mana; broken while lightning's charge is still in it, 4. The charge blinks, lasts
  a few seconds and shocks whoever touches the rock. Very rare in yellow rooms (about one in
  twelve); seven are scattered through the Storm Eye's arena.
- **In code:** `src/systems/ManaRock.js`; `BackgroundObject.manaRock`, set by `seedManaRocks(room)`
  (end of `RoomGenerator.generateRoom`) and `scatterArenaManaRocks(room)` (`BossSystem`).
  `chargeManaRocks` is called from `LightningStrikeSystem`, `dropRockMana` from the `rockHarvest`
  break in `InteractionSystem`.
- **Not:** a Mana Gem (the indestructible gems of the boss room), and not the yellow U room's
  Charged Rock.

### Mana Spike
- **Definition:** A Lightning Rod with Mana (𝑚) in it (⟒, Lightning Rod + Mana), drawn in Mana's
  violet once placed. It is a Lightning Spire that calls its own lightning only in the
  yellow zone; elsewhere it waits for a strike from another source. When lightning strikes it, a **Mana
  Aura** reaching three cells lights the floor around it for four seconds and fills the player's meter
  by one mana a second while they stand in it. It gives no Mana to pick up.
- **In code:** `src/systems/ManaSpike.js`; `manaSpike` on the ITEMS entry and on the placed spire,
  `manaAuraTimer` on the spire. Woken by `LightningSpire.spireStruck`, run by `tickManaAuras`
  (`StormAscentSystem.update`), drawn by the `manaAuras` Frame Pass.
- **Not:** a Mana Rock (broken for Mana to pick up), and not a Mana Gem.

### Rolling rock
- **Definition:** A rock rolling along one cardinal axis. It hurts whatever it hits, players
  and enemies alike, and it is spent on anything a bomb breaks (a Bombable Rock or Bombable
  wall, a bombable Vault wall) or on a Puzzle Room switch. It crushes Lightweight objects
  in its path and keeps rolling. It bounces back off walls along the
  same axis and turns at a Deflector. The red zone's rockfall drops them. The Onyx Hammer knocks
  an unbreakable rock loose into one, and any hammer hitting one that is already rolling sends
  it back the way the strike points; both hammer cases give a hammer-rolled rock, with the same
  damage and twice the speed. The red Warrior's roll turns one away too, at its own speed, and
  the roller takes no damage or knockback from it. It works the same way on the surface and on
  dungeon floors. A rolling rock that meets another rolling rock or a plain breakable Rock
  explodes: both rocks are destroyed (the struck Rock drops nothing), and a ring of rock
  fragments flies out about two cells, dealing 3 damage once to the player or any non-boss
  enemy a fragment touches. Obsidian, Cavern, Push and Bombable rocks and structural rock don't
  set it off.
- **In code:** a rock record in `BoulderSystem` (`src/systems/BoulderSystem.js`). Each one
  carries its `space` (the room or a dungeon floor) and only moves while the player is in that
  space. `empowered` = hammer-rolled (×2 speed, not ×2 damage). Rocks are started by
  `rollFromRest(attack, obj)` (the weapon flag `rollsRock`; the target must pass
  `isHammerRollable`, i.e. obsidian or `data.hammerRollable` and not `structural`/`surfaceOnly`).
  `_strikeFixtures` handles what they break, `_crushLightweight` what they flatten, and
  `redirectProjectile` handles Deflector turns. `_explodeOnRock` finds the rock it meets
  (`isPlainRock` names the breakable kind) and `_burst` throws the fragments, which
  `_updateFragments` moves and `activeFragments()` hands to the draw.
  Drawn by the `rollingRocks` Frame Pass (`src/rendering/effects/RollingRockDraw.js`).
- **Not:** a Push Rock (which slides one cell and ignores the hammer). "Boulder" is the
  code name only.

### Hammer Trial
- **Definition:** The dungeon Puzzle Room that grants the Onyx Hammer. One unbreakable rock sits
  at the end of a channel. Struck east, it rolls down a lava hallway, turns north at a Deflector
  and strikes the switch, which is otherwise out of reach, and that unlocks the exit. A second rock at the foot of a
  one-wide neck, struck south, breaks the Bombable wall in front of the exit. Each rock can only
  be reached from the side that sends it the right way.
- **In code:** `src/data/dungeon/puzzleTemplates/hammer_trial.json` (`weight: 1`,
  `solverExempt: true`). It uses `=` Lava cells (`tiles.js`, puzzle mode only),
  `unbreakableRocks` (placed as `cavern_rock`), `deflectors` (`{ row, col, char }`), one
  `switch` trigger, a `pedestal` with `weaponChar: '⬢'` and a `B` cell. Layout and the
  reasoning behind it: `claudedocs/hammer-trial-layout.md`.
- **Not:** "hammer room", "boulder puzzle", "rock room".

### Dais
- **Definition:** A Puzzle Room fixture: a slot frame on the floor that holds the Bomb Trial's
  Bomb Bag. While the Trial is unsolved, every Bomb that explodes there puts a fresh Bomb back
  on the pedestal, so the room stays solvable without crafting, and a player who brings their
  own bag never has to spend its stock.
- **In code:** template marker `dais: { row, col }` (`getPuzzleTemplateDais`) → `floor.dais`.
  `DungeonFloorGenerator.generatePuzzleRoom` places the Bomb Bag (`BOMB_BAG_CHAR`) on it.
  An explosion calls `DungeonPuzzleSystem.onBombExploded` (sets `floor.bombRestockPending`) and
  `_restockBomb` drops the Bomb on the pedestal. Nothing drops while a Bomb is winding up or
  already lying on the floor. `HutInteriorOverlay` draws the `[ ]` frame. Placed with the
  dungeon editor's Dais tool.
- **Not:** a pedestal (which grants a weapon once and has recipe flanks), and not a "spawner"
  or "refill station".

### Lock Block
- **Definition:** A solid dungeon block that a key opens. SPACE beside it (any of the 8 cells
  around it) while holding a Simple Key opens it and spends the key; a universal key
  (`opensAnyLock`, e.g. the χ-blade) opens it without spending anything. Once open, the cell is
  walkable for the rest of the visit.
- **In code:** template grid glyph `L` (`src/data/dungeon/tiles.js`, `opensWith: 'key'`), stamped
  solid and topped by a `lock_block` Background Object variant (`GameConfig.js`, `▣`,
  `coversWall`) placed by `DungeonFloorGenerator._placeLockBlocks`; opened by
  `DungeonPuzzleSystem._tryOpenLockBlock`. Painted with the dungeon editor's Lock Block tile.
- **Not:** a locked staircase (a descent footprint's `locked` state, opened by the Skull Key);
  "locked door", "key block", "key door".

### Simple Key
- **Definition:** The Key Item a dungeon template places for its Lock Blocks. Each one opens a
  single Lock Block and is spent doing it. The Skeleton Key, found later in the game, is a
  different item.
- **In code:** `SIMPLE_KEY_CHAR` (`⚩`) in `src/data/items.js`; template grid glyph `K`, a real
  `Item` placed by `DungeonFloorGenerator._placeSimpleKeys`; spent by
  `DungeonPuzzleSystem._tryOpenLockBlock`.
- **Not:** the Skull Key (opens the Corridor's West descent), the Skeleton Key, or a universal
  key (`opensAnyLock`).

### Arrow Bundle
- **Definition:** A bundle of arrows lying on a Dungeon floor. Dungeon floors don't refill the
  quiver the way a new room does, so on most Entrance and corridor floors one waits. Walked
  over it is always taken: it tops up each bow that is short of arrows, and with none short it
  does nothing but is gone all the same. It is never carried.
- **In code:** `ARROW_BUNDLE_CHAR` (`➶`) in `src/data/items.js`, `refillsArrows: 5`; placed by
  `DungeonFloorGenerator._placeArrowBundle`, collected by `QuiverRefill.collectArrowBundles`
  (ticked from `DungeonPuzzleSystem.update`); `InventorySystem.tryPickupItem` skips it.
- **Not:** the Fletch of Arrows (a worn passive that overfills the quiver on room entry); a
  stuck arrow picked back up (+1, the bow's own shot).

### Shutter
- **Definition:** A solid dungeon block that opens for good once its floor has no live enemies
  and no standing Spawn Vent. Every Shutter on the floor opens at the same moment. It is the
  "clear the room to go on" gate.
- **In code:** template grid glyph `S` (`src/data/dungeon/tiles.js`, `opensWith: 'clear'`),
  stamped solid and topped by a `shutter` Background Object variant (`GameConfig.js`, `+`);
  opened by `DungeonPuzzleSystem._updateShutters`. The Progression Solver requires every Spawn
  Vent to be reachable before the Shutters it holds shut.
- **Not:** a Lock Block (opened with a key) or a Barricade; "door", "gate", "clear wall".

### Trigger Block
- **Definition:** A solid block on a numbered dungeon floor that opens for good once every
  trigger on its floor (switch, floor panel, torch or Push Rock) is active at the same time.
  Every Trigger Block on the floor opens at once. What it walls off is always optional reward,
  never the way on; the same solve can also fire the floor's `triggers` Reveal.
- **In code:** template grid glyph `T` (`src/data/dungeon/tiles.js`, `opensWith: 'triggers'`,
  floor templates only), stamped solid and topped by a `trigger_block` Background Object variant
  (`GameConfig.js`, `▥`, `coversWall`) placed by `placeTemplateFixtures`
  (`src/systems/dungeonFixtures.js`, the fixture placement numbered floors and Puzzle Rooms
  share); opened by `DungeonPuzzleSystem._updateFloorTriggers`. The reward is template-authored:
  a `K` Simple Key or an entry in the template's `items` list (`{ row, col, char }`, any
  `ITEMS` key). The fixture lists are checked by `validateTemplateFixtures`
  (`src/data/dungeon/fixtureSchema.js`), shared by the dungeon editor and `check:data`.
- **Not:** a Shutter (opened by clearing the floor), a Lock Block, or a Puzzle Room's Exit
  (which the room's triggers open instead).

### Dungeon Band
- **Definition:** The enemies a zone adds to its spawn band only for a Dungeon floor's own
  enemies, from a Delve Depth on. It lists only additions, never a whole roster, so the zone's
  band still spawns beside it. Its enemies are lone finds rather than a room's crowd: the Ice
  Golem is cyan's, from depth 9 (Basement B-3 down), and outside a Dungeon it lives only in the
  Underground's cave.
- **In code:** `DUNGEON_BANDS` in `src/data/enemies.js` (zone -> depth threshold -> chars), read by
  `getDungeonRandomEnemy()` from `DungeonFloorGenerator._spawnEnemies`. A Spawn Vent rolls the
  zone's band alone. The CLI can edit its enemies and switch them off (`spawnTableEnemies`,
  `disableEnemies` in `CanonOverlay.js`).
- **Not:** a zone's spawn band (`ZONE_SPAWN_TABLES`), a Dungeon recipe, an `E` Enemy Spawn mark.

### Ice Golem
- **Definition:** The `I` Enemy: a slow glacier that sleeps until disturbed. It wakes only to a
  target *moving* within 2 cells (standing still, or creeping in short steps, goes unnoticed), to
  a hit, or to mining: every pickaxe blow on stone on its plane leaves it a memory mark at the
  stone, and it walks there at a glacier's pace. Its senses stay small awake (2-cell aggro,
  3-cell sight), and when it loses the target it settles back to sleep where it stands. Its
  frozen shell reflects every projectile but drops for the strike, and it dies in a freezing
  blast. It lives only in Dungeons (cyan's Dungeon Band) and alone in the cyan Underground's cave,
  where the exits do not wait on it.
- **In code:** `ENEMIES['I']` (`src/data/enemies.js`): `states` with Dormant
  `wake: { radius, onMotion, onDamage, onMark }`, no Alert, Search abandoning to a zero-length
  Withdraw `to: 'dormant'`; `hearsMining` read by `src/systems/miningMark.js` (called from
  CombatSystem's melee object loop). The cyan U spawn is `RoomGenerator.generateUndergroundRoom`
  (`loneGolem`, `uncounted`).
- **Not:** an Ice Golem variant: the rework is of `I` itself, everywhere it spawns. Not Asleep
  (a chance roll on any Enemy; the Golem sleeps by design).

### Spawn Vent
- **Definition:** A breakable dungeon fixture that keeps producing enemies on its own cell, with
  at most `maxAlive` of its enemies alive at once and one new enemy every `interval` seconds.
  Breaking it stops the spawning; a standing Vent keeps its floor's Shutters shut.
- **In code:** the `spawners` fixture list on floor and puzzle templates
  (`{ row, col, enemyChar|null, maxAlive, interval }`, `null` = a random zone enemy), a
  `spawn_vent` Background Object variant (`GameConfig.js`, `&`), driven by
  `src/systems/SpawnVentSystem.js` from the records in `floor.spawnVents`.
- **Not:** an `E` Enemy Spawn mark (a one-time placement hint for the floor's initial enemies),
  a Nest, or a "spawner"/"generator".

### Progression Solver
- **Definition:** The static proof that a dungeon template cannot softlock. On a numbered floor
  every staircase and landing must connect without tools or keys, so anything behind a
  Bombable wall, Lock Block or Trigger Block is optional, and must stay connected after any
  shove of its Push Rocks and any hook-post pull. In a Puzzle Room the exit must be solvable with only
  what the room supplies, from every state the player can reach: a Push Rock shoved the wrong
  way, a hook taken too early or a Simple Key spent on the wrong Lock Block must not cut it off.
- **In code:** `solveTemplate()` in `src/data/dungeon/progressionSolver.js` (pure).
  `proveTemplate()` beside it supplies the Puzzle Room's tool kit and the `solverExempt`
  skip, and is the one entry point for all three callers: `dungeonFloorTemplates.js` /
  `dungeonPuzzleTemplates.js` keep templates that fail it out of the random pools,
  `npm run check:data` fails the build on one (allowlisted debt carries a bug ref), and the
  dungeon editor refuses to save one. A Puzzle Room the solver can't model (the Hammer
  Trial's rolls) sets `solverExempt: true` and is hand-checked instead. `proveTemplate`'s
  `gateRock` option adds a gate rock on a footprint and requires it can be shoved off from the
  staircases' side; `proveFloorLayout` (`dungeonFloorTemplates.js`) re-proves a floor with the
  generator's scattered `cavern_rock`s added, and a rock that fails it is not placed. The
  shared fixture schema (`fixtureSchema.js`) also refuses any two interactive elements that
  touch, diagonals included (`tooClose`), and the generator spaces what it places at runtime
  by the same rule. The one runtime net:
  `generatePuzzleRoom` seals the player in only behind a template in the proven pool
  (`isPuzzleTemplateProven`), so a CheatMenu warp into a failing one leaves the way back open.
- **Not:** the editor's old advisory reachability check; a per-frame runtime check.

### Dungeon Recipe
- **Definition:** A zone's rules for laying out its Dungeon: how many corridors stand between
  the Entrance and the Branch and how they connect, which floor each side room (the Trial, the
  Trap Room) hangs off, which puzzle on the Branch opens the way to the Pyramid (the zone's
  sub-solve), and which Dungeon Boss waits in the Vault. Every zone's Dungeon is built from the
  same Floor Kinds; the Recipe is what makes each zone's flow chart its own.
- **In code:** one JSON file per zone in `src/data/dungeon/recipes/<zone>.json`, loaded and
  shape-checked by `src/data/dungeonRecipes.js` (`getDungeonRecipe(zone)`, falling back to
  Green's). Fields: `boss` (`green`, the Hoardmaw, or `red`, the Chained; the Vault floor carries it
  as `floor.boss`, and only a `green` Vault gilds arriving pets); `corridors: [min, max]` (1-3); `shapes` (weights for `chain` —
  corridors in a row, the last one's Branch door taking the Skull Key — and `triangle` — the
  last two corridors both lead into the Branch and to each other, the first one's Branch door
  keyed and the long way round open, so the loop is the key's bypass); `branchPuzzle` (`panels`,
  the floor-panel companion puzzle; `triggers`; `clear`; or `attuned`, Red's harp — the Reveal on the Branch's Pyramid
  door, the Branch drawing a template tagged for its zone and the `branch` Floor Kind);
  `sideRooms` (`trial: 'corridor'`, `trapRoom`: the Floor Kinds it may hang off);
  `guaranteedTrial` (`{ template, untilHeld }` — the Trial's Puzzle Room is always this
  template while no living hero holds one of those items; Red: the Hammer Trial, for `⬢` or `⫪`.
  Lost with a dead hero, it is offered again, even in a Dungeon already rolled); `dark`
  (`{ basement }` — every floor on that Basement or deeper gets a `caveFogRadius`, except the
  Pyramid and the Vault; Red: 3); `excludedTrials`
  (Puzzle Room templates the zone's Trial never draws; Red: the Torch Trial); `diagonals`
  (`{ chance, reveals }` — the per-visit chance of one Hidden Descent, and the Reveals that may
  open it); `keyGate` (`{ pushChance }` — the per-visit chance that the Skull Key's door gets a
  Push Rock alternative: a hidden `push` edge from the same floor to the same floor, on another
  footprint, under a gate rock); `spurs` (`{ count, depth, keyBias }` — see Spur); `pressure` (`{ enemiesPerBasement, enemies }` — what
  each Basement below B-1 adds to a floor's enemy count, and optionally the B-1 count every floor
  starts from (Gray: 1 to 2, fewer than any other Dungeon); its enemy depth is its Delve Depth); `trapRoomRewards` (the
  weapons the Trap Room may give). Every recipe
  is batch-checked by `npm run check:graphs` (`tools/check-dungeon-graphs.mjs`).
- **Not:** a Dungeon Graph (the concrete layout one visit rolls from it); a crafting recipe.

### Hiding Place
- **Definition:** The one way a zone's Dungeon hides its keys, the same on every visit: Green in
  a bone pile among the bones (the tutorial: strike it), Yellow in a Crystal among the crystals,
  Red under a rock that gives to a lean among the stubborn ones (the key lies on the cell it
  left, as the Ocean room's Flippers do), Cyan nowhere until the player stands still near the
  spot, Gray in one of a floor's several Tombs. The Skull Key, a Spur end's Simple Key and, in Red
  and Cyan, sometimes a floor's ordinary drop are all hidden this way, so the secret is learned
  before the key needs it. Red's Entrance always hides a drop, and its rocks that move have
  Drag Marks beside them.
- **In code:** the recipe's `hidingPlace` (`bones` | `crystal` | `pushRock` | `stillness` |
  `tomb`, `HIDING_PLACES` in `dungeonGraphBuilder.js`). `DungeonFloorGenerator._hideKeys` places
  each hidden item through `hideItem` (`src/systems/dungeonHidingPlaces.js`). Containers carry
  `dropsDungeonKey`/`keyChar` (`InteractionSystem` drops it when broken, or opened for a Tomb).
  `pushRock` and `stillness` come back as entries on the floor's `hidingPlaces`, which
  `DungeonPuzzleSystem.update` advances through `updateHidingPlaces`.
- **Not:** a Reveal (what opens a descent); a template's `K` Simple Key (always in plain sight).

### Drag Marks
- **Definition:** Dark scratches on the floor beside a Push Rock in Red's Dungeon, along the axis
  it slides: every rock there that moves has them, no Cavern Rock does. They are meant to be
  found by looking closely, never at a glance, and they stay when the rock has moved.
- **In code:** the `drag_mark_h` / `drag_mark_v` Background Object variants (`GameConfig.js`),
  laid by `placeDragMarks` (`src/systems/dragMarks.js`) from `DungeonFloorGenerator.generateNode`
  on every floor of a zone whose `hidingPlace` is `pushRock`. Not solid and not interactive.
- **Not:** a Push Rock's tell anywhere else (Ocean, V Room and Barricade rocks have none).

### Spur
- **Definition:** A dead-end wing of a Dungeon Graph: one or two corridor floors hanging off the
  Entrance or a corridor, before the Skull Key's door, whose doors lead only deeper into the
  wing. Its last floor holds the Skull Key more often than any other floor, and a Simple Key
  when it doesn't, so a dead end always pays for the walk.
- **In code:** rolled last by `buildDungeonGraph` from the recipe's `spurs` (`count` 0-2,
  `depth` 1-2, `keyBias` 0-1); nodes `spur1`, or `spur1a` → `spur1b`, Floor Kind `corridor`
  with `spur: true` and `spurEnd` on the last. `DungeonSystem.rollVisit` biases
  `keySkullNode` onto a Spur end; `DungeonFloorGenerator._hideKeys` hides the Simple Key the
  zone's way (Hiding Place). `validateGraph` fails a Spur door that leads out of the Spur.
- **Not:** a side room (the Trial or Trap Room, each its own Floor Kind with its own reward);
  a Hidden Descent (a shortcut, not a dead end); a corridor on the way to the Branch.

### Hero Cache
- **Definition:** A walled pocket on some Dungeon floors, with a prize at its centre that only
  the zone's own hero takes easily. Yellow's is sealed, a wall ring with one Bombable Wall or a
  ring of Chasm: the Mage blinks in. Green's is timed, a ring with a Cache Door that a Race
  Button opens for one held slide's run. Cyan's is watched, an open prize between two Sentry
  Eyes: the Rogue's hide gets past them. Gray's is a sealed or timed pocket with Sentry Eyes
  inside, and holds a Cache Blessing in place of an item. Red has none; its secrets lie under
  its Push Rocks. Each has a way in for any hero: a bomb opens the Bombable Wall, food eaten
  before the race (a few seconds of quicker step) wins it on foot without a weapon in hand, and a
  sight-blocking cloud laid across a Sentry Eye's gaze hides the player from it.
- **In code:** the recipe's `heroCache` (`{ kinds, chance, watched?, prize? }`, kinds
  `HERO_CACHE_KINDS` in `dungeonGraphBuilder.js`); placed by `placeHeroCache`
  (`src/systems/dungeonHeroCaches.js`) from `DungeonFloorGenerator._placeHeroCache` on Entrance
  and corridor floors, and kept as `floor.heroCache`. A timed pocket also gives the floor a
  non-blink-passable `sealedRegions` rect, so the Mage can't blink into it.
  `DungeonPuzzleSystem.update` ticks it through `updateHeroCaches`. The prize is an elite-tier
  item. Food's quicker step is the `eatSpeedSeconds` field on its ITEMS entry, applied with
  `Player.applySpeedBoost` by ConsumableTriggerSystem's `'heal'` effect.
- **Not:** a Hiding Place (where the zone hides its keys); a Vault (blink-passable, locked);
  the Trial or Trap Room (side floors of their own).

### Crusher Lane
- **Definition:** A shortcut on a Green or Gray Dungeon floor: a straight tunnel one cell wide cut
  through a thick wall that the floor otherwise makes you walk round, every cell of it a
  Crusher. A lane's Crushers close one after another, mouth to mouth, each 0.2s after the one
  before, so a close ripples down the tunnel at about walking pace. Any hero crosses with timing:
  walk in behind the ripple, or step in from the far mouth the moment it has passed; the beat
  holds open long enough for a walk against it. A lane is only ever a shortcut: the way round
  always exists, at least 8 cells longer.
- **In code:** the recipe's `crusherLane` (`{ chance, crushers: [min, max] }`, Green and Gray);
  `placeCrusherLane` (`src/systems/dungeonCrusherLanes.js`) from
  `DungeonFloorGenerator._placeCrushers` on Entrance and corridor floors, kept in
  `floor.crusherLanes`; `DungeonPuzzleSystem.update` ticks it through `updateCrusherLanes`. The
  `crusher_hall` floor template (Green and Gray) is the room made for one.
- **Not:** a Trap (placed by the player or the room's TrapSystem); a Hero Cache (a pocket with a
  prize, not a way through).

### Crusher
- **Definition:** A pair of jaws set in the walls of a one-cell passage: a cell of a Crusher Lane,
  or a lone Crusher in a doorway. Its beat
  is played in frames, never eased: open (the jaws back in the walls) for most of it, ready (the
  jaws out, the tell), then two crush frames, which are the whole damage window, and straight
  back to open. Whatever stands in it as it closes is left dizzy; the
  player takes 1 damage and an enemy 3, even one that was just knocked in. A close is escaped only
  by not being in it: no roll, hide or after-hit window covers it.
- **In code:** the `crusher` BackgroundObject variant (`GameConfig.js`, walkable), drawn by the
  `crusher` custom sprite (`src/rendering/sprites/crusherSprite.js`) from the instance's
  `crusherFrame` (`open`/`ready`/`crush1`/`crush2`) and `crusherAxis`. Its hit to the player
  passes `ignoresIframes` to `PlayerDamageSystem.applyDamage`. SFX `crusher_slam` (placeholder).
- **In a doorway:** a lone Crusher in a doorway a Green or Gray Dungeon floor already has (a gap
  one cell wide in a wall), from Basement B-2 down; the Entrance has none. An obstacle, not a
  shortcut: its jaws hold open for 1.0s, long enough to walk through on time, and each doorway
  keeps its own beat. The recipe's `crusherDoorway` (`{ chance, count: [min, max], minBasement }`);
  `placeCrusherDoorways` (`src/systems/dungeonCrusherLanes.js`) from
  `DungeonFloorGenerator._placeCrushers`, kept in `floor.crusherLanes` as one-Crusher lanes.
- **Not:** the Bone Crusher (a weapon); a Cache Door.

### Spiked Wall
- **Definition:** A block of a Dungeon floor's own wall with iron spikes on every side that looks
  onto open floor. An enemy knocked into one takes 3 damage and is dizzy, where the plain wall
  beside it does 2. The player who walks into one takes 1 damage and is knocked back off it; a
  dodge roll rides it out, a corner that only clips it is let off, and an enemy that wasn't
  knocked isn't hurt. It is still wall, and blocks like any other. Found in short runs on Entrance
  and corridor floors in every zone.
- **In code:** the recipe's `spikedWall` (`{ chance, runs: [min, max], length: [min, max] }`);
  `placeSpikedWalls` (`src/systems/dungeonSpikedWalls.js`) from
  `DungeonFloorGenerator._placeSpikedWalls`, kept in `floor.spikedWalls` (a Set of "row,col"). The
  damage is `SPIKED_SLAM_DAMAGE` (`PhysicsSystem.js`), read through `touchesSpikedWall`. The
  player's prick is `noteSpikedWallContact` (from `PhysicsSystem`, on a refused move) and
  `updateSpikedWalls` (from `DungeonPuzzleSystem`). Drawn by
  `drawSpikedWall` (`src/rendering/sprites/spikedWallSprite.js`) from `HutInteriorOverlay`, which
  tells it which neighbours are open.
- **Not:** a Crusher (it moves, and no roll gets the player out of its jaws); a Trap; a Background Object.

### Sentry Eye
- **Definition:** An eye that guards a Hero Cache's prize. It sees the player within a few cells,
  rolling or not, and only hiding, the Moss Cloak or a sight-blocking cloud laid across its gaze
  (steam, smoke, pollen: any hero's way past) gets by it. Held in view a moment, the
  prize is gone and the eyes cry out, waking anything Asleep on the floor and sending every
  enemy to where the player was seen.
- **In code:** the `sentry_eye` Background Object variant (`o`); `sees(eye, player, { cells,
  seesRolls: true, clouds })` from `WatcherEye.js`, with `eyeClouds(game)` (the world's
  `game.steamClouds`); `SENTRY.watched` / `SENTRY.gray` (notice cells,
  react seconds) in `dungeonHeroCaches.js`; `raiseAlarm` calls `EnemyStateMachine.noteAlarm()`
  (Dormant's `asleep` wakes on it) and sets each enemy's last known position.
- **Not:** the Watcher Eye (a red Barricade's trigger, blind to a roll).

### Cache Door
- **Definition:** The door in a timed Hero Cache's ring. Striking the Race Button opens it for
  one held slide's run from the button through the door; it shuts when time runs out unless
  the player is already inside, and the button can be struck again. Clearing the floor does not
  open it.
- **In code:** the `cache_door` Background Object variant (`+`); `openDoor`/`shutDoor` in
  `dungeonHeroCaches.js`, with the clock `(cells + RACE_ENTRY_CELLS) × CELL_SIZE / RACE_SPEED +
  RACE_GRACE`. The button stands `RACE_CELLS` path cells from the doorway, or the cache isn't
  placed.
- **Not:** a Shutter (opens when the floor is cleared); the Foot Race (a red Barricade's race
  to a flag).

### Cache Blessing
- **Definition:** A Gray Hero Cache's prize: a heart that, touched, gives +1 max HP (and heals
  to full) and +1 armor or +1 damage, whichever the player has had less of from Blessings. It
  lasts the rest of the run.
- **In code:** the `cache_blessing` Background Object variant (`♥`); `grantBlessing` in
  `dungeonHeroCaches.js`; `player.cacheArmorBonus` (folded in by `EquipmentEffectsSystem`)
  and `player.cacheDamageBonus` (by `CharacterSystem.applyGreenDamageModifier`), both reset with
  the Player.
- **Not:** a Well blessing (a coin toss's); a Fountain treasure.

### Delve
- **Definition:** One trip into a Dungeon, from walking in at the door to climbing out by the
  Entrance stairs or dying inside. A Delve reaches a deepest basement; whether the player climbed
  out there or died there is what the death ledger reads to find where players turn back.
- **In code:** `src/systems/delveLog.js` — `game.delve` (`{ zone, zoneDepth, basement,
  deepestBasement }`, the Delve in progress) and `game.delves` (finished Delves this run, each with
  `outcome: 'climbedOut' | 'died'`), both run-scoped in `RESET_REGISTRY`. DungeonSystem begins one
  on entry, notes each floor activated and ends it on exit; `captureDeath` ends it on a true death
  and records `delve` and `delves`.
- **Not:** a Dungeon visit's Dungeon Graph (the floors, which outlast a Delve: re-entering the same
  D room starts a new Delve over the same floors); zone depth.

### Dungeon Graph
- **Definition:** The concrete layout of one visit to a Dungeon, rolled from the zone's Dungeon
  Recipe when the player first goes in and kept for as long as the D-room lasts. Each floor is a
  node with a Floor Kind; each descent is an edge naming the footprint it sits on (N/W/E) and
  the Reveal that opens it. Every floor's way back up is its South footprint; a floor with two
  ways in (the Branch of a triangle) climbs back to whichever one the player came down.
- **In code:** `buildDungeonGraph(recipe, rng)` / `validateGraph()` in
  `src/systems/dungeonGraphBuilder.js` (pure); `DungeonSystem.rollVisit()` stores it as
  `room.dungeon.interiorState.graph` along with the Skull Key's floor (`keySkullNode`). Floors
  live on `interiorState.floors` under their node id, descents point at `{ node }`, and
  `game.dungeonCurrentFloor` is the live floor's node id.
- **Not:** a Dungeon Recipe (the rules it was rolled from); the old numbered floor stack
  (`floorIndex` 0-4), which it replaced.

### Hidden Descent
- **Definition:** A Dungeon descent that isn't drawn until its Reveal fires — not a locked door,
  just bare floor, until the floor is solved and it appears. Most sit on a diagonal footprint (a
  North corner, NW or NE); the `push` one is the exception (below). It is always a shortcut: every floor stays reachable through the
  descents that are drawn. Only a floor event (`clear`, `triggers`, or the gate rock's `push`)
  may open one, never a held item. The `push` one sits under a gate rock, on any free footprint,
  and leads where the Skull Key's door does.
- **In code:** a Dungeon Graph edge with `hidden: true` and `dir` `NW`/`NE`, rolled by
  `buildDungeonGraph` on the recipe's `diagonals.chance` (or, for `push`, on `keyGate.pushChance`,
  on any free footprint); `descent.hidden` on the floor, painted
  blank by `paintDescentVisual` while locked. A corner is reserved only on a floor that uses it
  (`reservedFootprintCells(contract, diagonals)`), and such a floor draws only templates the
  Progression Solver proved can host that corner (`hosts` in `dungeonFloorTemplates.js`). A
  `triggers` edge asks for a template whose triggers the solver proved reachable
  (`solvesTriggers`); a floor that couldn't get one opens the descent on `clear` instead.
- **Not:** a locked descent (drawn, waiting on its Reveal); a Bombable Wall.

### Floor Kind
- **Definition:** A reusable type of Dungeon floor: Entrance, Corridor, Branch, Pyramid, Vault,
  Trap Room, Puzzle Room or Forge Room. The kinds are one vocabulary shared by every zone. A kind builds
  its floor's content; the Dungeon Graph decides where its descents lead.
- **In code:** `FLOOR_KINDS` in `src/systems/dungeonFloorKinds.js` (each kind's
  `DungeonFloorGenerator` method, and `holdsSkullKey`); `floor.kind` on every generated floor.
- **Not:** a floor template (a wall layout a kind may stamp); a Zone.

### Forge Room
- **Definition:** The side floor of Red's Dungeon where the Smith works. Every Red Dungeon has exactly
  one, off the Entrance or a corridor, and it can always be reached without a key. It has no
  enemies.
- **In code:** `forgeRoom` in `FLOOR_KINDS`; hosts listed by `forgeRoom` in
  `src/data/dungeon/recipes/red.json`; linked by `src/systems/dungeonGraphBuilder.js`; built by
  `DungeonFloorGenerator.generateForgeRoom` from `FORGE_MAP` (`src/data/dungeon/forgeRoom.js`).
- **Not:** the Dragon Forge (the Goo Dragon's station, for Forge Recipes); the Trial or Trap Room.

### Basement
- **Definition:** How far below the surface a Dungeon floor sits, shown as `B-N` carved into the
  middle of its north wall. The Entrance is B-1; every other floor is one deeper than the deepest
  floor with a descent into it. A descent always leads to a higher Basement and the way up (`Ʌ`)
  always to a lower one, though a shortcut can skip a number and the way up need not reach the
  exit. In the Gray Dungeon every staircase runs both ways and goes exactly one Basement, down or
  up (`Ʌ`), and a floor can have several of each. Its one bottom floor is B-7.
- **In code:** `assignBasements(graph)` in `src/systems/dungeonGraphBuilder.js` sets
  `node.basement` when the Dungeon Graph is rolled (the Gray's: `rollBasements` in
  `labyrinthGraph.js`); `generateNode` copies it to
  `floor.basement`; `HutInteriorOverlay` draws the label.
- **Not:** Depth (the Zone's room count); a Floor Kind; the old `floorIndex` stack.

### Delve Depth
- **Definition:** The depth a Dungeon floor counts as, set by its Basement alone: 3 per Basement
  (B-1 is 3, B-2 is 6, B-3 is 9, B-4 is 12). The floor's enemies roll from its zone's band at
  that depth (and its Dungeon Band), take the depth stat multiplier at it, and its Spawn Vents
  spawn at it. The zone depth outside when the player went in plays no part, so a Dungeon is as
  hard wherever it was found.
- **In code:** `DungeonFloorGenerator.DELVE_DEPTH_PER_BASEMENT`; `generateNode` sets
  `ctx.depth` from `node.basement`.
- **Not:** Depth (the Zone's room count, which the Dungeon ignores); the Basement number itself;
  the recipe's `pressure` (extra enemies per Basement, not depth).

### Stair Transition
- **Definition:** The animated floor change when the player takes a Dungeon staircase with SPACE.
  The staircase that SPACE would take shows white; one a living enemy stands on shows red and
  SPACE won't take it until the enemy moves off or dies. The world pauses. A zoomed-in camera first
  eases fully open, then the player fades out (slowly, over 0.4s). The floor flies off inside
  the dungeon's border, which stays put, upward when going down a Basement and downward when
  climbing to an earlier one, and the new floor flies in from the other side. The player then
  fades in beside the stairs they arrived by. Those stairs stay inert and unlit for a moment
  after arrival.
- **In code:** `StairTransition` in `src/systems/StairTransition.js`, a PauseSystem modal owned by
  `DungeonSystem` (`dungeonSystem.stairTransition`). It is started from
  `DungeonSystem.handleSpacePress` and ticked through `PauseSystem.update`.
  `DungeonSystem.armedStairObj()` names the white staircase, `DungeonSystem.stairBlocked()` /
  `blockedStairObjs()` the red ones, and `HutInteriorOverlay` draws them.
  `sceneShift()` drives `drawInteriorFrame`'s `shiftY` (it moves the panel's contents under its
  clip, never the panel), and `playerAlpha()` drives the `playerGlyph` Frame Pass. The
  `zoomOut` beat takes `cameraZoomSystem.holdZoom(1)` and ticks the camera itself, since the
  pause stops its update; the hold is released when the transition closes.
- **Not:** the exit to the surface (climbing out of the Entrance is instant); a CheatMenu warp
  (`debugWarpTo`); ScreenFade.

### Engraved Stone
- **Definition:** The stone beside a Dungeon Pyramid's up-stairs. SPACE reads it in a DialogueBox:
  "Those who seek a RETURN to the true path need only speak three truths with their hands, then
  they will ENTER." It is the one stone in the game that explains something (an exception the
  user ratified on 2026-12-22): a Pyramid Slot fills when the player, standing at it, types the
  wanted item's name (letters only, so FORTUNEDAGGER) and presses ENTER. The item stays with the
  player. Once all three are named, the zone's secret word, which points towards the pure ending,
  is written on the floor in the Spectacles cipher (green: CHARITY; red: JUDGMENT). A Slot whose
  item isn't chosen yet is blank and keeps the Vault shut (Red's armor and consumable). As with the Three Room's frame colors, a letter
  shows only inside a carried light's glow (`isInPlayerTorchLight`), so without a Torch or a Fire
  Berry the floor looks bare, save for the Secret Motes rising off it.
- **In code:** `ENGRAVED_STONE` and `PYRAMID_FLOOR_WORDS` (`src/data/legendOfThree.js`);
  `floor.engravedStone` (a DialogueSystem speaker) and `floor.floorWriting`, built by
  `DungeonFloorGenerator._generatePyramid` and `DungeonPuzzleSystem._checkPyramidComplete`.
  Naming is `DungeonPuzzleSystem.onKeyDown`, a buffer kept apart from the 9-letter Spell buffer.
  `HutInteriorOverlay` draws the floor word.
- **Not:** a Spell Sign (floor writing hidden in surface grass); an Offering (the Three Room's
  placed items). Typing a Slot's name is not a Spell, and the narrator never answers it.

### WIP Marker
- **Definition:** The letters `WIP` in amber, standing where the open beta's content runs out. SPACE
  reads: "Look forward to additional content soon. Thank you for participating in the beta." It
  stands between the Slots of a Pyramid with an unauthored register (yellow, red, cyan), whose
  Engraved Stone, blank Slots and shut way down read the same notice; above the Witch once she has
  set her errand; and in the Three Room's doorway once the true 3 open it.
- **In code:** `WipMarker` (`src/entities/WipMarker.js`), an `Inscription`; `floor.wipNotices`, read
  by `DungeonPuzzleSystem._tryReadWipNotice`. A Pyramid's goes by itself once `isLegendFinished`
  (`src/data/legendOfThree.js`) holds for its zone; the other two are removed by hand.
- **Not:** the Gray Dungeon's broken Pyramid, which is finished and broken on purpose; an Engraved
  Stone.

### Secret Mote
- **Definition:** A faint fleck of stone-grey dust (`·`) drifting slowly up off something that is
  hidden until torch light reaches it: the sign that a carried light has something to show there.
  Scant, a few a second at most. A spot already inside the carried light's glow gives off none,
  since it is showing. Today only the solved Pyramid's floor word gives them off.
- **In code:** `createSecretMote` / `SECRET_MOTE_COLOR` (`src/entities/Particle.js`), emitted by
  `DungeonPuzzleSystem._emitSecretMotes` at `SECRET_MOTES_PER_SECOND` across the whole word.
- **Not:** the glitter a puzzle-signal object gives when hit (`glitterHit`), steam puffs
  (`createSteamPuff`), or a Flood Panel's dark-to-lit shading.

### Reveal
- **Definition:** What opens a Dungeon descent. `open` needs nothing; `key` spends the Skull
  Key; `panels` is Green's floor-panel NPC puzzle on the Branch; `offering` is the Pyramid's
  Legend of Three, once all three Slots are named (the Reveal keeps its old id); `clear` fires once the floor holds no counted enemy and no standing Spawn
  Vent (the same moment its Shutters open); `triggers` fires once every trigger on a numbered
  floor is active at once (the same moment its Trigger Blocks open); `push` fires once the
  floor's gate rock is shoved off its footprint; `attuned` (Red's Branch) holds only while the
  Attuned is with the player, so that door shuts again once the harp is back on its pedestal. A floor *emits* a Reveal when its puzzle is solved, and every locked descent
  on that floor naming it opens. The puzzle never names which door it opens.
- **In code:** `edge.reveal` on the Dungeon Graph, copied to `descent.reveal`;
  `DungeonPuzzleSystem.revealEdges(floor, reveal)` opens the matching descents.
- **Not:** a Lock Block (a template tile opened by a Simple Key); a Shutter.

### Canon Edit
- **Definition:** Something the player authors in the CLI after leaving the game through
  CLOSEGAME / EXITGAME: Story.md, Cursed.md (the story told on a Cursed Run), a character's name, a cheat, a weapon or an enemy. It is the
  only thing that persists across sessions. FORGET erases every Canon Edit.
- **In code:** the stored canon, read and written only by `CanonStore`
  (`src/systems/CanonStore.js`); the CLI tables (`cliTables.js`, `cliEnemyTables.js`) edit
  `cli.canon` and call `cli.save()`.
- **Not:** run progress (inventory, depth, unlocks), which never persists; the CheatMenu,
  whose toggles last one session.

### Canon Overlay
- **Definition:** The boot step that applies every Canon Edit to the game. It is the one
  sanctioned write to the data registries, and it runs before the Game is constructed, so
  nothing has read them yet. Stored values are untrusted: only fields the CLI can author are
  copied, and an authored weapon or enemy never replaces a shipped one.
- **In code:** `applyCanonOverlay(canon)` in `src/systems/CanonOverlay.js`, called from the
  entry point in `main.js`; the CLI's ☠ (PURE ROGUE) relaunches so it re-applies.
- **Not:** a runtime registry mutation (forbidden everywhere else); the CLI itself, which
  only edits the stored canon.

### Weapon Style
- **Definition:** A named set of weapon behavior (how it swings or fires) that an authored
  weapon takes on. A style is read off shipped weapons, so it follows their tuning.
- **In code:** `WEAPON_STYLES` in `src/data/weaponStyles.js` (each style's `from` glyphs and
  keys); the STYLE row of the CLI's Weapons table; `entry.style` on an authored weapon.
- **Not:** a Weapon Subtype (sword, dagger, …), which the TYPE row picks.

### Disabled Weapon
- **Definition:** A weapon switched off in the CLI's Weapons CUSTOMIZE table. It never
  appears in a run: no recipe crafts it, no upgrade climbs to it, and every other placement
  (loot, room offerings, loadouts) gets an enabled stand-in of the same family.
- **In code:** `canon.disabled[glyph]`; `disableWeapons()` and `canonStandIn(char)` in
  `src/systems/CanonOverlay.js`.
- **Not:** a deleted authored weapon (gone from the canon); a Disabled Enemy.

### Enemy Style
- **Definition:** A named behavior an authored enemy takes on: how it moves, attacks and
  reads the player, and its affinities, copied whole off one shipped enemy (CHASER off the
  Skeleton, CHARGER off the Boar, …). The player never authors any of it; they pick a style
  and step the enemy's name, color, HP, damage, speed, zone and Strength Tier. Only the
  style's name is stored. The counterpart of a Weapon Style.
- **In code:** `ENEMY_STYLES` / `findEnemyStyle(name)` in `src/data/enemyStyles.js` (each
  style's `from` enemy and copied `keys`); the BEHAVIOR row of the CLI's Enemies table;
  `entry.style` on an authored enemy, resolved by `addEnemy()` in `CanonOverlay.js`.
- **Not:** `movementStyle` (one enemy data field a style copies); a Weapon Style.

### Strength Tier
- **Definition:** How strong an authored enemy is: weak, normal or elite. Its tier decides the
  level it first spawns at in its zone (weak from depth 0, normal from 3, elite from 9; it stays
  in every deeper band) and, since it is the enemy's `tier`, what it drops. Boss is not offered.
- **In code:** `STRENGTH_TIERS` in `src/data/enemyStyles.js`; the TIER row of the CLI's
  Enemies table; `entry.tier` on an authored enemy, placed by `addEnemy()` in `CanonOverlay.js`.
- **Not:** a Boss Phase; a shipped enemy's spawn bands, which the tables list by hand and its
  `tier` does not decide.

### Disabled Enemy
- **Definition:** An enemy switched off in the CLI's Enemies CUSTOMIZE table. It never spawns
  at random: it is cut from every zone and legacy spawn band, and from every Dungeon Band. Bosses, summons and scripted
  rooms still place it. The last enemy a band has left can't be switched off. The counterpart
  of a Disabled Weapon.
- **In code:** `canon.disabledEnemies[glyph]`; `disableEnemies()` in
  `src/systems/CanonOverlay.js`; `wouldEmptyBand()` in `src/systems/cliEnemyTables.js`.
- **Not:** a Disabled Weapon (which gets stand-ins); a deleted authored enemy.

### Roll Combo
- **Definition:** Chaining dodge rolls. While a roll is in flight, pressing a direction one
  step (45°) around from the roll's current one starts a fresh roll that way, and it can chain
  up to 3 times beyond the first roll (4 rolls in all). A combo turns one way only: the first
  chain sets clockwise or counterclockwise, and a step back the other way doesn't chain. Each
  chained roll is 30% shorter than the one before it, and only the first roll plays the roll
  sound. A bigger turn only curves the roll in flight, as before.
  The arrow keys alone can combo, since two held together make a diagonal. The QEZC diagonal
  keys are off by default and come on through the CLI cheat DIAGONAL ROLLS.
- **In code:** `PlayerDodgeRollSystem.chain(player, direction)`, called from
  `CharacterSystem.updateDodge`'s active-roll branch (`ROLL_COMBO_MAX_CHAINS`,
  `ROLL_COMBO_INPUT_DELAY`, `isAdjacentDirection`). State: `player.dodgeRoll.comboChains` /
  `comboInput` / `comboTurn` (the combo's turn sign) / `comboRollTime` (the current roll's
  shortened length, `ROLL_COMBO_SHORTEN`). The blink roll never chains. QEZC: `DiagonalInputSystem.enabled`, set by
  `seedCanonCheats` from `canon.cheats.diagonalRolls`.
- **Not:** "roll chain", "daisy chain", "multi-roll".

### Deep Lava
- **Definition:** The heart of a lava body: a lava tile that lava holds on all four sides. It
  burns the same as any lava, and everything wading it moves at 0.3× speed, a roll included.
  The shore stays ordinary lava. It is drawn a darker red. Every lava body that generation lays
  gets it: red-zone lava, the Lava Moat Barricade and dungeon templates.
- **In code:** `BackgroundObject.deepLava`, set by `markDeepLava(backgroundObjects)`
  (`src/systems/DeepLava.js`, `DEEP_LAVA_SPEED`, `DEEP_LAVA_COLOR`), which runs after
  `resolveLavaHazards` in `RoomGenerator.generateRoom`, in `BarricadeSystem._raise` for a hazard
  plug, and in `placeTemplateFixtures`. PhysicsSystem's `inDeepLava` applies the slow, and
  floating or the Metal Platform clears it.
- **Not:** "magma", "lava lake"; not deep water (deep lava neither drowns nor fills wet pips).

## Conventions

- **Casing:** types/classes PascalCase; functions/variables camelCase; constants
  SCREAMING_SNAKE; Game State and Zone string values as defined in `GameConfig.js` /
  `zones.js`.
- Domain terms win over technical defaults. A thing that manages X gets a domain name, not
  `XManager` / `XHandler` / `XHelper`.
- Avoid generic placeholders for concepts that have a term here: `data`, `info`, `process()`,
  `Manager`, `Handler`, `Util`.
