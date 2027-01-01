# ASCII Roguelike - Project Instructions

## Project Overview

Browser-based roguelike, vanilla JavaScript + Vite. `npm run dev` / `npm run build`. Dev/debug tooling: see "Dev & Debug Tools" below.

## Planning Inbox (first read)

Large/design-heavy work that needs its own planning session before any code. Surface relevant entries when the user's request touches them; don't start one without a plan.

@claudedocs/planning-inbox.md

## Ubiquitous Language (Glossary)

`GLOSSARY.md` (repo root) is the canonical source of truth for what domain concepts are called and what they mean.

- **Use the exact terms** defined there in type names, function names, variables, comments, and commit messages.
- **Do not introduce synonyms or generic substitutes** (no `Manager`/`Handler`/`Helper`/`data`/`info` for a concept that has a glossary term).
- **Need a concept that isn't in the glossary?** Stop and propose a term — don't invent one silently. The user ratifies the name.
- **Claude writes and maintains `GLOSSARY.md`, not the user.** Once a term is ratified, write its entry (Definition / In code / Not) in the same change that introduces the term to code, and update entries when the concept they describe changes. Never hand glossary entries back to the user as a to-do.
- Correct off-vocabulary naming on sight before it spreads.

## Architecture Decision Records (ADRs)

Significant, hard-to-reverse decisions are recorded in `docs/adr/` (Nygard lightweight form; see `docs/adr/README.md`).

- **The reasoning in an ADR is the user's to author** — the *why*, priorities, and trade-offs are human judgment. Do **not** fabricate ADR content or write one on the user's behalf without being asked.
- **Before implementing** an architecturally significant change, check for a relevant ADR and implement per its constraints.
- **When proposing an architectural direction**, if it's a real decision, surface that it warrants an ADR and let the user ratify it in their own words — don't bake the decision into code silently.
- **When code would violate an ADR**, flag it rather than proceeding.

**Surface ADR gaps to prompt the user's effort.** When you make, propose, or encounter an architecturally significant decision (hard to reverse, shapes the architecture, or future-you would ask "why is it this way") that has **no ADR and no backlog entry**, append a candidate row to `docs/adr/BACKLOG.md` and mention it in your reply so the user can prioritize. Apply the same bar as `docs/adr/README.md` — only weighty decisions, never routine/easily-reversed ones (don't pad the backlog). Check the backlog before adding so you don't duplicate. The user writes the actual ADR; your job is to make the gap visible, not to fill it.

## Git Workflow

Single dev, no PR review — commits and pushes exist for the audit trail, so keep them granular.

- **Commit and push after each feature/fix is complete and validated** (build passes), not batched into large multi-feature drops. One logical change per commit.
- Work happens directly on `main` (no feature-branch requirement for this project) — push straight after validating.
- Don't hold commits back to bundle "related" work unless it's genuinely one atomic change — prefer more, smaller commits over fewer, larger ones.

### Push only your own work

The user edits files in this repo **in parallel** with the agent, so the working tree routinely holds changes the agent did not make. Since git pushes *commits*, not files, the safeguard is narrow staging plus checking what is actually outgoing:

1. **Run `git status --short` and account for every entry** before staging. Anything you cannot attribute to your own edits stays unstaged.
2. **Stage by explicit path** — `git add <paths>`. Never `git add -A`, `git add .`, or `git commit -a`.
3. **Verify the outgoing list**: `git log origin/main..HEAD --oneline` must contain nothing but your own commits. If it doesn't, stop and ask.
4. **Push with an explicit refspec**: `git push origin HEAD:main`, not a bare `git push`.
5. **A file that mixes your change with the user's in-flight edit is not yours to commit.** Leave it in the working tree and say so in your reply — don't partially stage it, and don't commit around it in a way that leaves a broken intermediate commit.
6. Mention any unstaged leftovers explicitly so the user knows what's still pending.

## Deploying

```
npm run deploy
```

Builds for production and pushes `dist/` to the `gh-pages` branch. Live at https://ceruleanoak.github.io/ascii-roguelike/

- Do not create GitHub Actions workflows or any other deploy mechanism — this script is the deploy motion.
- Run it directly whenever the user says "deploy", "publish", "push to pages", or similar.

## Dev & Debug Tools

Three tiers — pick the right one; don't reach for the CheatMenu when a headless tool fits.

**In-game — CheatMenu** (type the spell `CHEAT` + SPACE in-game; SHIFT at the root closes it; `src/systems/CheatMenu.js`): god mode, magic meter, demo recording, particle fireworks, show vectors, maze test, death-ledger download, zone jump, boss/enemy/companion/item/trap/ingredient spawning. Manual browser testing only — it cannot verify anything headlessly.

**CLI / headless:**
- `npm run build` — production build; runs `check:arch` first. Primary verification step after code changes.
- `npm run check:arch` — architecture budget check alone (faster than full build when that's all you need).
- `npm run check:data` — static data-integrity gate (`tools/check-data.js`; runs inside `build`): duplicate/shadowed registry keys, affinity/dropTable/recipe referential integrity, rarity-weight zeroing. Pre-existing debt is allowlisted warns with bug refs; NEW violations fail the build.
- `npm run check:frames` — Frame Pass gate (`tools/check-frame-passes.js`; runs inside `build`): checks that every pass declares every Frame Owner, that each owner renderer calls `drawFramePasses` once per layer, and that there are no hand-rolled interior gates or direct calls to registered helpers.
- `npm run check:warps` — Dungeon warp gate (`tools/check-dungeon-warps.mjs`; runs inside `build`): drives every CheatMenu DUNGEON WARP entry through the real menu path in all five zones and asserts the landing floor/template. Changing a warp entry's shape, the menu's action mapping, or `debugWarpTo` must keep it green (#471).
- `npm run check:canon` — Canon enemies gate (`tools/check-canon-enemies.mjs`; runs inside `build`): boots with a seeded canon and asserts authored enemies take their Enemy Style and spawn bands, Disabled Enemies leave random spawns without emptying a band, hostile store entries are skipped, and FORGET restores the shipped tables. Changing an Enemy Style's source enemy or the spawn tables' shape must keep it green.
- `tools/lib/headless-game.mjs` — the shared headless Game boot (DOM/canvas/audio stubs, seeded RNG, Vite SSR `loadGame()`). New headless checks and `tools/debug/` scripts import it instead of copying the stubs.
- `node tools/check-reset-parity.mjs` — headless reset-contract harness: drives the real Game through REST→EXPLORE with pickup dirt, applies each full-reset path, diffs contract-surface state against a virgin run. Run after touching any reset path or adding run-scoped state (~6s).
- `node tools/check-dungeon-bosses.mjs [--seeds N] [--from S] [--seed S]` — every Vault (the Gray's Dungeon has none), entered headlessly over many seeds, holds the Dungeon Boss its Dungeon Recipe names: the Hoardmaw (on the roster, way up locked, pets gilded) or Red's Chained (alone on the roster, way up locked, no gilding), and a Vault after the maw died this run leaves its way up open (#652). It also plays Red's fight out: the Chained swings at the harp, the harp alone kills it in about a minute while a player by the way in goes unhurt, a player beside it is hit, crows leave it alone, and dead it stays dead; and only the Cinder Hammer, swung at a staple, breaks a chain, after which that arm never swings; and both endings: killed, the harp is gone; every chain broken, the harp turns on the player, the Chained holds it overhead until it breaks, and Sacred Alloy drops. And the Smith forges the Cinder Hammer and Sacred Alloy into the Holy Hammer, which smites the undead (double damage, `SMITE`) and nothing else. Run after touching `DungeonBossSystem`, `TheChainedSystem`, `AttunedSystem`, the Vault floor or a recipe's `boss`, `SmithSystem` or the Holy Hammer (~5s).
- `node tools/check-forest.mjs [--seeds N] [--from S] [--seed S]` — the Forest (F room, `ForestSystem`) in green, cyan and gray, driven through the real Game over many seeds (default 15, ~25s): the layout, real Axe swings up to the 15th tree and the Ent, a tree alight, the Ent's steps and its 0 damage from all but fire, the Snipe Charm on a Falcon, a crow and a Thunder Hawk, and the portal (both ways, the Compass, felled, Cursed Run). Run after touching `ForestSystem`, `Ent.js`, `birds.js`, `snipeCharm.js`, companion dives or cross-zone warps.
- `node tools/check-gray-dungeon.mjs [--seeds N] [--from S] [--seed S]` — the Gray's forced norths (`GrayZoneSystem.applyForcedNorth`), driven through the real Game over many seeds (default 15, ~20s): L8 and L9 lead only north, L8's north is a `D` exactly when the Mist Battle is out of reach, walking on reaches the mist at L10, L9 has one sign and SPACE reads it, and no forced north calls the Three Room. It also walks the Gray's `Z` onto the Three Usurpers: offered however few heroes are left and after the Zenith Gathering, the stone reached from every exit and read by SPACE, no loot sealed in the crown. It also builds every floor of the maze behind that `D`: each staircase comes out beside its other end, under the same letter, and every staircase on a floor can be walked to from every other. Every staircase goes one Basement up or down and is drawn so, and no floor holds more enemies than the Gray's recipe allows. It also frees every missing hero in one visit (following their color to the cell, two SPACE presses, back with their training but only a Starter Weapon) and opens every Familiar Chest (walkable, and the very items a fallen hero carried come back). It also plays Feral Gray: the leap at its floor and charged, the pin and its three hits, what breaks the hold, a Boss struck but not pinned, the scratch and the weaker weapons. And the breakout: a mist-out with Feral Gray never met parts on the Gray Dungeon, wakes them caged on the bottom floor, struggles break the cage, and the stairs lead out; otherwise a mist-out goes where it always did. Run after touching the Gray's exits, the boss gates, the hero rosters, Captives, the handoff at 0 HP, `LabyrinthSystem.js`/`labyrinthGraph.js`/`labyrinthFloors.js`, the Gray's `Z` (`threeUsurpersRoom.js`), or Feral Gray's kit (`LeapSystem.js`, `PunchSystem.js`, `weaponWeakness.js`), or the breakout (`BreakoutSystem.js`).
- `node tools/audit-data-fields.mjs` — report-only scan for authored-but-never-read data fields (#201 shape). Verify hits by hand; dynamic access is invisible to it.
- `node playtesting/simulator.js [--runs N --zone X]` — headless balance/TTK simulation; see `playtesting/README.md`. Weapon timing data is in double-seconds (÷2 vs. real game).
- `tools/sfx-editor/` — SFX authoring. GUI: `npm start` inside that folder. MIDI keyboard support (Web MIDI) + on-screen keyboard (`🎹 KEYS` — clickable + computer keys Z–M/Q–U, octave shift): play to audition the current instrument across the keyboard; toggle `● REC` to capture played notes (real timing + velocity) into the piano roll. Headless CLI: `tools/sfx-editor/sfx list | render <name> | render all | vary <name> --count N` (run `sfx help`). Templates live in `tools/sfx-editor/templates/` as git-tracked JSON; sub-folders are categories (e.g. `enemy/magic/fairy`). CLI output goes to `tools/sfx-editor/renders/` (gitignored) — audition there, promote a variant by copying its `.json` into `templates/`, and ship audio by rendering with `--out public/assets/audio/<name>.wav`. Grow the template tree over time: save new sounds under a category path rather than loose names. Synth engine voices (`instrument.type`): `square` (duty), `triangle`, `sawtooth`, `sine`, `wave` (wavetable, `instrument.wavetable` names a `WAVE_TABLES` entry), `fm` (2-op, `instrument.fm = {ratio,index,carrier,modWave}`), `noise` (`noiseType`: white/pink/metallic/lfsr). Optional per-voice `instrument.filterFreq`/`filterQ` (lowpass) and `crushBits` (bit-crush). **Layered voices** (SAC's core value — composite instruments): `appState.sfx.layers[]` holds up to 4 stacked voices (A–D), each with its own instrument + envelopes + `octave`/`detune`/`mute`/`solo`; `notes`/`echo` are shared and every note triggers all playable layers summed; editing targets the active layer (Layer strip: tabs show source + octave/detune, MUTE/SOLO [exclusive; Shift=additive], →ALL copies the voice to every layer, +=add/copy [Alt=blank]) while PLAY/MIDI auditions the full stack through a soft-limiter; `normalizeSfx()` migrates legacy single-instrument templates (no rewrites needed). Shortcuts: Space=play/stop, `[`/`]`=switch layer, Alt+`[`/`]`=reorder, Ctrl+Z/Ctrl+Shift+Z=undo/redo. Export is peak-normalized (toast flags when a stacked render clipped). The **Super Audio Cart** library lives under `templates/sac/<chip>/<category>/` — a synth recreation of the 7 original SAC chips (2600, c64, sms, gb, nes, gen, snes); `instrument.chip` tags the console and the **Chip** dropdown + **Source** ◀ ▶ cycler select a console then cycle its authentic sound sources (the `CHIP_SOURCES` catalog, `instrument.source`), mirroring SAC's "system → sound source" model — hand-edits show "(custom)". NES is chip-accurate (true parity: pulse duties, `nesTri`/`fds` wavetables, long/short LFSR noise); SNES and other sample-based voices are synth approximations, not recorded samples. See `tools/sfx-editor/SAC-REFERENCE.md` for the SAC engine spec, exact NES/SNES roster mapping, and the Kontakt-render path for bit-perfect SNES WAVs.

**Ad-hoc debug scripts** (bug repro, state-dump one-offs): write them to `tools/debug/*.mjs` — never the project root. The directory is gitignored. Delete the script when the bug closes; promote anything durable into `playtesting/` or a named `tools/` script.

## Design Philosophy

**Cosmology doc**: `claudedocs/zone-cosmology.md` — **Read whenever making design decisions** (new content, zone features, enemies, items, endings, narrative beats). It is the decision lens: the Power of 3 layer (experience/instinct/convention + hidden canon, Triangle Room, endings, the Infinite Loop) and each zone's word/verb. A feature that doesn't pass its checks belongs in a different zone — or nowhere.

**Set dressing rulebook**: `claudedocs/set-dressing-rulebook.md` — **Read before authoring or changing any building, room or dungeon dressing.** Testable rules for Silhouette, Exteriors, Interiors, dungeon wear and glyph choice, plus the scorecard and fix order. When the user corrects art, add or amend a rule in the same session (P2); a new building or room adds a scorecard row in the same commit (P3).

Pure roguelike — death is a full reset. The "save file" is mental: recipe memory, zone knowledge, pattern recognition.

**Core principles:**
- **Non-instructive UI**: Wire the player's brain naturally. No explicit tutorials.
- **Mental progression**: Growing knowledge is the loop, not grinding for unlocks.
- **Arcade purity**: Fast, repeatable. Death is acceptable; reset is part of the experience.
- **Color-coded zones**: Green → Yellow → Red = increasing danger. Each zone tracks depth independently.

**When adding features**: Ask whether the feature rewards player knowledge or shortcuts it.

## Known Bugs

**File**: `claudedocs/known-bugs.md` — **Read before touching any code.** Active bugs only.

Log immediately when you observe: unexpected behavior, user-reported bugs, revealed related issues, TODO/FIXME gaps, balance issues from design discussion.

Entry format: `| N | **Short title** — symptom + root cause | source/date | open |`
- P1 = confirmed broken. P2 = balance/missing implementation.
- **On fix**: move the row into `claudedocs/resolved-bugs.md` with `✅ fixed — <date> — <one-line summary>` in the status column. Do not leave a resolved stub in `known-bugs.md`.
- **Not a bug?** Drop the entry entirely (design decision, false positive, verification reminder). Track playtest/verification work in `claudedocs/pinboard.md`, not the bug list.
- Bug numbers are never reused.
- **Categories**: recurring root-cause families carry a `[category]` tag in the bug title; the Categories block at the top of `known-bugs.md` names each family's canonical fix shape. Check it before debugging a new report, and propose a new category when a third bug shares a root cause.

## Zones and Rooms

- **Color reference** → ZoneSystem
- **Single letter reference** → RoomGenerator / letterTemplates data

## Game States

- **REST** (`GAME_STATES.REST`): Safe hub. Crafting, preparation. No enemies. Quick slots persist.
- **EXPLORE** (`GAME_STATES.EXPLORE`): Procedural combat rooms. N/E/W = deeper. S = back to REST. Inventory lost on death.
- "Neutral" is a planning word, not a Game State: a scripted, non-combat room (`room.scriptName`; `neutralRooms.js` / `NeutralRoomSystem.js`) runs on EXPLORE like any other. Never add a separate update, input or render path for one.

All modes share CombatSystem, PhysicsSystem, and entity classes.

## Critical UI Constraints

**Top status bar must stay a single horizontal line.** Never break HP | DEPTH | INVENTORY | QUICK SLOTS into multiple rows.

**Spell text is the THREE's voice alone — hard rule.** Large center-screen text (the narrator / `spellResponse` VentureArcade voice) is never used for item names, pickups, or status notices. What came to hand goes to the pickup box (`src/rendering/ui/PickupBox.js`) via `menuSystem.announceItem(char)` (glyph + name, first time this run only — repeats show no box; a stack merge shows `×N` and crafted output always shows its glyph — `announceStack` / `announceCrafted`) or `menuSystem.showPickupMessage(text)` for plain notices.

**Popup/modal UIs are non-instructive — compliance rule.** No key-hint footers, no explanatory headers/questions, no "X → Y" pickup messages. Content is limited to glyphs, the selection cursor, and bare option labels (e.g. STORE IN CHEST) — the visuals speak for themselves. Applies to every new popup; SlotReplacementOverlay is the reference implementation. One exception, there only: `You found [name]` when the item was picked up off the ground (user, 2026-12-29).

**Every passive has a unique Passive Indicator — hard rule.** Each time an item's passive acts, a word of its own floats over the player (`passiveIndicator` on its ITEMS entry, drawn with `combatSystem.createDamageNumber` the way an Armor Flavor word is). No two passives share a word. The Compass's `!` (`CompassSystem.announceFind`) is the reference; a new passive ships with its word.

## Font Rules

- **VentureArcade**: UI labels only (`HP:`, `L`, `Q`, zone exit letters, "GAME OVER"). Limited glyph coverage — never use for item/enemy chars or slot placeholders.
- **Unifont**: Everything else (all canvas entity rendering, weapon/armor chars, slot placeholders). Safe default, BMP only (no glyphs above U+FFFF), and widths vary: verify any new glyph in game (rulebook G3).

## Input Feedback System (REST Mode)

Arrow keys and WASD controls display real-time feedback when pressed:
- **Font size**: Increases to 1.4× (40% larger) when key is pressed
- **Color**: Changes to yellow (`COLORS.ITEM`) when key is pressed
- **Rendering**: All keys drawn on foreground layer (`fgCtx`) to avoid layering conflicts
- **Implementation files**: `RestRenderer.js` (WASD + brackets), `ArrowKeyIndicators.js` (arrows + brackets)

Avoid double-rendering by always drawing keys to a single layer. The 2× scaling animation has been replaced with font size + color changes for cleaner visual feedback.

## Critical Technical Constraints

**Runs never persist.** All run state resets on page refresh and on death. This is intentional.

- **One exception: Canon Edits** (Path to Canon — `claudedocs/zone-cosmology.md`). What the player authors in the CLI (names, cheats, weapons/recipes, enemies, `Story.md`) persists in localStorage, read and written **only** by `src/systems/CanonStore.js` and applied at boot by the Canon Overlay. `npm run check:arch` fails on `localStorage`/`sessionStorage`/`indexedDB` anywhere else in `src/`.
- Never persist run progress (inventory, depth, unlocks earned in play). If asked to, explain the design decision.

## Runtime-Fetched Assets Must Live in `public/`

Files loaded at runtime via `fetch()` (all audio, fonts loaded by JS, anything referenced through `${import.meta.env.BASE_URL}…`) **must** live under `public/`. Vite only copies `public/` into `dist/`; files in `assets/` are invisible to the production build unless referenced from `index.html` (which Vite processes and bundles, e.g. `assets/styles.css`).

- New audio → `public/assets/audio/`. New JS-loaded fonts → `public/assets/fonts/`.
- Symptom of getting this wrong: works on `npm run dev`, silently 404s on GitHub Pages (dev server serves project root; production serves only `dist/`).
- Don't add files to the top-level `assets/` directory for runtime use. That folder is legacy and only `styles.css` (bundled via `<link>` in `index.html`) belongs there.

### Placeholder SFX

Some SFX names are wired into gameplay code before the audio asset exists. Register them as `loadSFX('name', null)` — this marks the name as known, `playSFX('name')` silently no-ops, and the call site is greppable for future audio work: `grep -rn "loadSFX(.*null" src/`. Do **not** invent a filename for an asset you have not been shown.

## Cross-Cutting Wiring Rules

Recurring bug families each get one standing rule. All are enforced by tooling where possible (`npm run check:arch` / `check:data`, `tools/check-reset-parity.mjs`).

- **Reset-scoped state declares itself once, in the Reset Registry.** Any new `game.*`/`player.*` field that should die on room-exit/death/title-return gets one entry in `RESET_REGISTRY` (`src/game/resetRegistry.js`), at its narrowest correct Reset Scope (`room`/`run`/`title` — see GLOSSARY.md), in the same commit. `enterTitleState()`, `_resetRunToRest()`, `applyRoomSwap()`, and the `Game` constructor all consume the registry via `applyReset()`/`initRegisteredState()` — do not add a bespoke clear inside any of them for a field the registry should own. A system-owned reset method (e.g. `InteriorManager.reset()`) keeps its own internal logic; register its *call site* with a `covers` list instead of duplicating its fields as separate entries. Verify with `node tools/check-reset-parity.mjs`, which hard-fails on an unresolvable registry path or a live field missing from the registry/allowlist. Undeclared fields are how #198/#196/#100/#86/#13/#307 happened.
- **Never mutate the shared data registries.** `ENEMIES`/`ITEMS`/`INGREDIENTS` entries are read-only at runtime; per-instance variation goes on the instance (or a clone), and readers decide explicitly whether a flag lives on `data` or the instance (#170/#215 family). The data gate catches new key collisions and unresolvable references — don't silence it without a bug reference.
- **Independent input listeners route through `isInputCaptured(game)`** (`src/game/inputCapture.js`) instead of re-enumerating suppression gates (#142 drift shape).
- **Anything drawn where the player can be is a Frame Pass** (`src/rendering/framePasses.js`). Each pass declares every Frame Owner (`surface`/`floor`/`maze`/`rest`): `true`, or a written reason why it doesn't draw there. Owner renderers draw passes only through `drawFramePasses(rc, game, '<owner>', '<layer>')`, never by calling the helper by hand. Content that belongs to one owner gates with `ownsFrame(game, '<owner>', '<reason>')`, never `playerInInterior`/`isInteriorActive`. `npm run check:frames` (part of `build`) enforces this. A new world collection or player overlay gets a registry entry in the same commit (#110/#111/#113/#135/#277/#376/#385 family). The check can't see a new hand-drawn pass that is never registered; that case is what this rule is for.
- **Every magic attack passes through scenery** (`src/systems/magicPassage.js`; GLOSSARY "Magic Attack"). A new magic projectile, the player's or an enemy's, sets `magic: true` where it is built. A spell that acts on Background Objects as a blast filters them with `objectsMagicStrikes()`. Walls and things built to be struck still stop it. Never add a per-weapon passage flag.
- **NPC/companion movement uses `steerToward()`** (`src/systems/npcSteering.js` — stuck detection + detour + BFS fallback), not bare straight-line velocity, unless the movement deliberately terminates another way (#208 wedge family). Escape paths that self-terminate (exit-despawn, scatter jitter) may keep their own steering.
- **New combat/weapon tickers declare their REST behavior at wiring time.** Per-state dispatch lists in main.js mean net-new systems default to EXPLORE-only silently. Either wire through the state-shared paths (`updatePlayerMechanics`, WorldEffectsSystem) or leave a `// rest-parity: absent because …` note at the EXPLORE call site. REST's `combatSystem.update(..., [], [])` empty-list call degrades any world-context-dependent resolution ([rest-parity], bug #220).

## Architectural Maturity — Senior Dev Guidance

The project has established patterns and abstractions. Before implementing:

- If a change requires touching >10 items/enemies/objects, it likely signals a system-level solution.
- Present trade-offs: "Quick: 10 min, manual edits. Scalable: 20 min, future-proof."
- Frame as collaboration: "Would you prefer a system-level approach instead?"

**Intervene when**: manual edits to >10 definitions, repetitive patterns emerging, touching multiple unrelated systems, request breaks existing abstractions.

## Character Encoding Rule

**Two-tier system:**

| Tier | What | Char type |
|------|------|-----------|
| Raw ingredients | Enemy/environment drops — never crafted | Letter (`a–z`, `A–Z`) or digit (`0–9`) |
| Crafted items | Recipe output — weapons, armor, consumables | Unicode symbol (non-letter, non-digit) |

Rules:
- New ingredients → letter/digit only. New crafted items → Unicode symbol only.
- No emoji, no Unicode escapes (`\uXXXX`) — embed literal glyphs. No pure box-drawing chars on ingredients or crafted items.
- Enemies, particles, UI icons → printable ASCII.
  - Sanctioned exceptions, not precedent: the Grasp's Clutch hands (`☝☟☜☞☚☛`) are drawn as Unicode because the glyph *is* the animation, and its Fingers are math symbols (`+` strokes, `≠π÷≈√×∞` flecks), the counterpart to the Great Hands' letters (`src/data/grasp.js`). New enemies stay ASCII.
- Background objects → any BMP glyph that isn't reserved, box drawing included (`claudedocs/set-dressing-rulebook.md` G1/G2).

See `claudedocs/reference.md` for the legacy violations table and background object char map.

## main.js — Orchestration Rules

`src/main.js` is the entry point and orchestrator only. No system or entity logic.

**Belongs in main.js**: `constructor()` wiring, `setupInput()`, `update()` / `render()` dispatch, `enterXxxState()` transitions, shared entity array declarations.

**Does NOT belong in main.js:**

| Category | Correct Location |
|----------|-----------------|
| Item/loot spawning | `LootSystem.js` |
| Trap placement/update | `TrapSystem.js` |
| Object interactions | `InteractionSystem.js` |
| Character type abilities | `CharacterSystem.js` |
| Menu open/close/select | `MenuSystem.js` |
| Consumable effects | `InventorySystem.js` |
| Companion behavior (bread-feed, tamed rats, crows) | `CompanionSystem.js` |
| Transient world effects (particles, puddles, goo blobs, shockwaves, debris, ember stacks) | `WorldEffectsSystem.js` |
| Room spawn helpers | `RoomGenerator.js` |
| Player geometry helpers | `Player.js` |
| Zone depth tracking | `ZoneSystem.js` |

**Adding a new system**: Create `src/systems/NewSystem.js` (takes `game` as constructor arg) → instantiate in `Game.constructor()` → call `update(dt)` in `updateXxxState()`.

### Code Placement Procedure (mandatory for net-new behavior)

main.js reached ~8,000 lines because behavior with "no obvious home" defaulted into the orchestrator. The default is now inverted — full risk register: `claudedocs/architecture-governance.md`.

1. **Name the owning file before writing any logic.** The table above routes known categories.
2. **No home exists? Create a system.** A 60-line `src/systems/XxxSystem.js` always beats 60 inline lines in main.js — there is no "too small for a system" threshold.
3. **Input handlers are dispatch-only for new code.** A new branch in `setupInput()` / `handleSpacePress()` / `handleShiftPress()` may only translate the input into a single system call. The behavior lives in the system.
4. **Extend, don't mirror.** If new code would "mirror the X pattern" inline (e.g. re-implementing the MagicSystem auto-cast lifecycle for a new weapon), extend system X or add a mechanic file (`entities/enemyMechanics/`-style composition) instead.
5. **Budgets are enforced.** `npm run build` runs `tools/check-architecture.js` against `tools/arch-budgets.json`. The check exists to force a real look for an extraction candidate, not to be an absolute ceiling — a failure is a routing signal, not a line-count problem.
   - **Overages of ~300 chars or fewer aren't worth hunting for an extraction candidate.** `tools/check-architecture.js` has a built-in `OVERAGE_TOLERANCE`: a miss within that band prints `warn` and doesn't fail the build. This is a property of the checker itself, not something to reproduce by hand — never hand-edit `tools/arch-budgets.json`'s stored number to paper over an overage; the budget only ever moves down, via `--update` after a real extraction shrinks the file. The extraction requirement below is for overages past the tolerance.
   - **Never shrink comments, rename things tersely, or otherwise golf the diff to dodge the number.** Comments and naming are written for the next reader, not for the linter; trimming them to squeeze under a budget makes the code worse to save a `check:arch` run, which is the wrong trade every time.
   - **On failure, extract first.** Search for logic in the over-budget file that can move to a system (per steps 1-4 above) — including logic that predates this change and was merely adjacent to it. Moving an existing method/block out is just as valid as routing the new code out; either can close the gap.
   - Write the extracted code and its comments at their natural, undiminished length. Budget pressure is never a reason to under-document.
   - After extracting, run `node tools/check-architecture.js --update` to lock in the new, smaller ceiling.
   - **Only raise a budget when the extraction search comes up genuinely empty** — the addition is dispatch-only/data-only glue with nothing left to route out — and say so explicitly rather than silently padding the number.
   - **When moving a subsystem or method, grep for every call site first** (not just the one you're touching) and update all of them in the same pass — a partial move leaves stale duplicate logic behind, which is worse than not moving it at all.
   - **Libraries are not budgeted** and must never be added to `arch-budgets.json` — `src/data/*.js`, `src/entities/Item.js` (attack-pattern factory), and any other file that is a catalogue rather than an owner of live behavior. A library grows with the amount of content it catalogues, so capping it only pushes new content somewhere less obvious. Budgets exist to catch behavior defaulting into a file that has no business owning it; that failure mode doesn't apply to a catalogue. Budget orchestrators, systems, renderers, and entities that own live state.

## Architectural Compromises

Do not "fix" these. Do not replicate them.

- **Menu state** (`menuOpen`, `menuItems`, `selectedMenuIndex`, `menuColumns`, `disabledColumns`) lives on `game` — every renderer reads `game.menuXxx` directly.
- **Trap state** (`placedTraps`, `inFlightTraps`, `trapCharging`) lives on `game` — 22+ references make moving it costly. TrapSystem owns the logic; game is just the data holder.
- **Companion state** (`tamedRats`, `companionCrows`, `followerCrows`, `fedCrowCount`, `breadTargetSelectors`) lives on `game` — renderers read the rosters directly. CompanionSystem owns the logic; game is just the data holder.
- **Weapon timing data is in "double-seconds"** — the held item ticks at `PHYSICS.WEAPON_TIMER_RATE` (= 2), so a weapon's effective cooldown/windup/reload/charge in seconds is its data value ÷ 2 (resolved bug #88: every weapon was tuned against an accidental double tick). Do not remove the multiplier without halving all timing data AND code-level fallbacks in the same pass. The playtesting simulator reads raw values — divide by 2 when comparing to real-game TTK.
- **Input handlers** — SHIFT/Tab/M/V key handlers in `setupInput()` still contain logic blocks that belong in their respective systems. Flagged, not yet delegated.

**Anti-patterns — do NOT replicate:**
- Monkey-patching method overrides on live entities at runtime. Use flags or state fields instead — `BackgroundObject.takeDamage` short-circuits on the `puzzleSignal` flag for dungeon glitter objects (sets `glitterHit`, restores HP), no per-instance override required.
- Lazy property initialization on plain objects at runtime. Initialize all fields in constructors or factory functions.
- Interior state split across game and system — if adding a 4th interior system, use a unified InteriorManager.

## Interior System Pattern

HutSystem, DungeonSystem, and MazeSystem all share this structure. Follow it exactly for any new interior:
- `generateXxxInterior()` — creates interior object stored on `game`
- `checkDoorEntry()` / `checkXxxExit()` — entry/exit detection
- Physics and enemies redirect to interior collision source on entry, unregister on exit
- PiP rendering via `src/rendering/ui/XxxInteriorOverlay.js`
- `player.inXxx` + `player.xxxExitPosition` initialized in `Player` constructor
- Interior reset in `enterRestState()`, `enterExploreState()`, and room transitions
- Entry point: always a door entity or background object trigger

## Entity Size Norms

Authoritative per-file ceilings live in `tools/arch-budgets.json` and are enforced by `npm run check:arch` (runs as part of `build`). Do not restate line counts here — they go stale and erode the rule.

Do not attempt to split these without tracing all shared-state dependencies:
- **`Enemy.js`**: AI, pathfinding, status effects, item usage — single cohesive domain. New behaviors go in `entities/enemyMechanics/` composition files, which is why the core file is allowed to be large but not to grow.
- **`Item.js`**: Attack pattern factory — size justified by pattern count, not tangled concerns.
- **`Player.js`**: Stat container + input response + dodge roll + status tracking — organized by comment sections.

---

*Content templates, system docs, directory structure, file reference: `claudedocs/reference.md`*
