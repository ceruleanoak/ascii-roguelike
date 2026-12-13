# Knowledge Is the Save File
### A design dissertation on an ASCII roguelike, February–December 2026

*Written 2026-12-13 from the project's own record: 1,608 commits, about fifty design documents, a 320-term glossary, an architecture decision log, 597 logged bugs, and the running notes of a human–AI working partnership. Each claim is footnoted to its source. Where this document infers something the record does not state, it says so.*

*On spoilers: the game has hidden layers, and its author believes discovering a secret is an experience that is spent once it is read about.[^sell] This document therefore describes what the hidden mechanisms **do**, never how to reach or solve them.*

---

## 0. Abstract

This is a browser roguelike drawn entirely in text glyphs: vanilla JavaScript, Vite, a 30×30 grid of 16-pixel cells.[^grid] It is built on one bet. Nothing the player earns survives death or a page refresh, so the only lasting progress is what the player learns.[^philosophy] Everything else in the project serves that bet or protects it:

- a design rule that the interface must never instruct;
- a cosmology in which each colored zone is a *way of acting*, not a biome;
- a hidden layer about why people play at all;
- a build that refuses to compile if run state could be saved;
- a set of standing engineering rules, each written after a family of bugs recurred.

The game was built over ten months by one developer working with an AI coding assistant. The second half of this document is about that partnership. The developer keeps authorship of everything that is a matter of judgment: names, pillars, the reasons behind architecture. The assistant drafts, audits, transcribes and enforces. Corrections given once become written rules and, where possible, automated gates, so the same mistake does not have to be caught twice.

---

## 1. Origins and timeline

The first commit landed on 2026-02-20.[^t-init] The next day's version (v0.2) already had a dodge roll, four unlockable characters, and five themed zones in a familiar fantasy order: Forest → Caves → Crypt → Volcano → Abyss.[^changelog] Almost none of that structure survived. The five biomes became color zones (Green, Yellow, Red, Cyan, with Gray as the terminus). Each was rebuilt around a verb rather than a setting.[^cosmo-thesis]

Commit volume tells the shape of the year:[^t-monthly]

| Month | Commits | Dominant work |
|---|---|---|
| Feb | 16 | Prototype, first extraction out of the entry file |
| Mar | 7 | Neutral rooms, audio, first debug cleanup |
| Apr–May | 1 | Near-silence; a blue zone sketched and later rejected |
| Jun | 27 | Cosmology document; architecture audit; glossary begins |
| Jul | 53 | Unified interiors (v0.6); enemy State spine ratified |
| Aug | 193 | Dungeon graph rework; data gate; reset harness; v0.7 |
| Sep | 286 | Reset Registry migration; v0.8 |
| Oct | 595 | Frame Pass gate; Path to Canon; weapon mental-load audit; v0.9 |
| Nov | 415 | False ending built end to end; CLI enemy editor |
| Dec (to 13th) | 15 | Dungeon rework: crushers, lanes, doorways |

Throughput rose as the guardrails were built, not before. The largest month, October, came after the data gate, the reset harness and the default-deny layer guard had all landed in late August.[^t-gates] The record does not prove that the tooling caused the speed-up. It does show that the speed-up did not come at the cost of the gates, because every one of them still runs on every build.[^build-chain] *[Inferred]*

---

## 2. The vision

### 2.1 A color is a way of acting

The central claim of the design is that **a zone is an identity, not a biome**. Each zone is reduced to one word. That word must be readable in all three of the game's pillars: environment, combat and puzzle. If it is not, the zone is only a palette.[^cosmo-thesis]

| Zone | Word | Verb | What it chases |
|---|---|---|---|
| Green (center) | Greed | Acquire | Gold |
| Yellow | Storm | Channel | Power |
| Red | Reaction | React | Glory |
| Cyan | Stillness | Anticipate | Knowledge |

*"Gold · Power · Glory · Knowledge — the four oldest reasons anyone walks into a dungeon."*[^cosmo-paths]

Underneath the table is a model of time. Cyan acts *before*: the player sets the tempo. Red acts *during*: the world sets it. Yellow acts *through*: the tempo is co-created. Green, greed, underwrites all three. Gray, death, ends all three.[^cosmo-spine] Gray is not a fifth petal. It is the drain every path empties into, the place where *"none of it survives — only what you learned."*[^cosmo-gray]

Two consequences follow:

- **The permadeath koan.** Greed that wants to *keep* things is a trap the game can never reward. Green and Cyan turn out to be the same lesson approached from opposite ends.[^koan]
- **Zones overlap.** Red with Yellow reads as a spellblade, Yellow with Cyan as a sage. Red with Cyan reads as a duelist, and the parry is described as *"Anticipate + React fused."*[^venn]

### 2.2 Bosses are locks, not health bars

The governing boss principle was ratified on 2026-08-23: *"Observe and learn to access the path to victory."* A boss is *"a closed door with a visible lock."*[^boss] Each zone boss has one condition the player has to read:

- Green: reflect its projectile.
- Red: only the head takes damage.
- Cyan: there is only a surfaced window.
- Yellow: a calm eye in a storm.

Once read, the fight is open. A second layer of Dungeon Bosses runs in three phases keyed to the zone's hidden item triad. It ends in a temptation the player wins by refusing.[^dboss]

### 2.3 The hidden layer: the Power of Three

Above the zones sits a layer the game never names on screen.

- **Three cultures of play.** *Experience* is the speedrunner's knowledge. *Instinct* is the roguelike player's reflex. *Convention* is everything a lifetime of games teaches. Every victory is a mix of the three. The game's many threes are meant as *"a commentary on how games are actually played."*[^po3]
- **A fourth, unspoken power: Canon,** *"the source code — the designed truth all three powers derive from."* It is never personified, itemized or named in-world. It appears only through its signatures: rooms labeled by letters, words the player can type, puzzles with fixed solutions. *"Rooms spell words because someone wrote the alphabet."*[^canon]
- **Choice, above even Canon.** The design document calls it *"the true power"*: freedom of choice, *"wielded alone by the player, granted by the designer."* It is given a direction, South. The rule is that there must *"always [be] a suspicion of further south,"* and the axis's asymptote is *"the player's own chair."*[^choice]

Each zone hides three items in three registers, Justice, Truth and Help, and nothing on screen spells out those words. An item's meaning is how it was earned. The rule is that *"each item can only be earned by exercising the power it represents … No riddle text anywhere."*[^proof]

### 2.4 Endings

As restated by the author on 2026-10-09, the game has four ways to finish:[^endings]

1. **A false ending.** An apparent climax reached through the Gray. It is a two-act battle: the player first controls three lost characters together, then watches them settle the outcome without input. It is seeded, so *"the verdict was written the moment the third character was lost."*[^mist]
2. **A true ending.** Completing a hidden room correctly.
3. **A pure ending.** Completing it with the purest possible offering, which opens a way further south.
4. **A non-ending.** The player types the right word, leaves the game, and becomes its author.

The fourth is the thesis of the whole project: *"The true point of the game is to exit to a CLI, where the player writes their own story … You have 'won' by making the game into whatever you want it to be."*[^canon-path]

In that command-line space, the player's edits (names, weapons, recipes, enemies, a story read aloud at a campfire) **do** persist. That is the single sanctioned exception to the no-persistence law. A build check enforces it: only one file in the codebase may touch browser storage.[^storage] *"The way out is a word … knowledge is the only gate."*[^canon-path]

There is also a planned *Infinite Loop*: a hidden state in which the law of death breaks, meant to be the game's equivalent of Pac-Man's level 256. It must read as a glitch, never as a feature. Its own design notes concede that *"even the escape from canon's law is canon."*[^loop] As of this writing it is **design intent only**. Its trigger is undecided and no code exists.

---

[^sell]: `claudedocs/player-expectations.md` §6 ("You can't fight the wiki or the speedrun … The secret is an experience, not information").
[^grid]: `claudedocs/dungeon-entrance-designs.md` (header); `src/rendering/ASCIIRenderer.js` (Unifont at `GRID.CELL_SIZE`).
[^philosophy]: `CLAUDE.md`, "Design Philosophy" and "Critical Technical Constraints."
[^t-init]: Commit `5ad5db7`, 2026-02-20.
[^changelog]: `claudedocs/changelog-v0.1-to-v0.3.md`.
[^cosmo-thesis]: `claudedocs/zone-cosmology.md`, "Core thesis."
[^t-monthly]: `git log --format=%ad --date=format:%Y-%m | uniq -c`; phase markers `2804cbe`, `36d0e85`, `6669c42`, `73d1aca`, `66114af`, `6a92541`, `5266849`, `981eae3`, `c138713`, `e517800`, `bb71dc7`.
[^t-gates]: `4d94307` (data gate, default-deny layer guard) and `49db7f3` (reset-parity harness), both 2026-08-24.
[^build-chain]: `package.json` `build` script: `check:arch → check:data → check:frames → check:graphs → check:warps → check:canon → vite build`.
[^cosmo-paths]: `claudedocs/zone-cosmology.md`, "The four paths."
[^cosmo-spine]: `claudedocs/zone-cosmology.md`, "The spine."
[^cosmo-gray]: `claudedocs/zone-cosmology.md`, "Gray."
[^koan]: `claudedocs/zone-cosmology.md`, "Green › The permadeath koan."
[^venn]: `claudedocs/zone-cosmology.md`, "The Venn."
[^boss]: `claudedocs/boss-design.md`, governing principle (ratified 2026-08-23).
[^dboss]: `GLOSSARY.md`, "Dungeon Boss"; `claudedocs/boss-design.md`, "Two layers."
[^po3]: `claudedocs/zone-cosmology.md`, "The Power of 3."
[^canon]: `claudedocs/zone-cosmology.md`, "The 4th hidden power."
[^choice]: `claudedocs/zone-cosmology.md`, "The true power: Choice."
[^proof]: `claudedocs/zone-cosmology.md`, "The Triangle Room"; `claudedocs/legend-of-three.md`.
[^endings]: `claudedocs/zone-cosmology.md`, "Endings"; commit `c138713`.
[^mist]: `claudedocs/zone-cosmology.md`, "The False Ending."
[^canon-path]: `claudedocs/zone-cosmology.md`, "Path to Canon."
[^storage]: `CLAUDE.md`, "Critical Technical Constraints"; storage guard in `tools/check-architecture.js`.
[^loop]: `claudedocs/zone-cosmology.md`, "Death's inevitability — and the Infinite Loop."

## 3. Values held

The values below are the author's, in the author's words where the record has them. Dates are when each was stated or ratified.

**Death is progression.** *"The game cannot tolerate perfectionism … Death is progression, not failure."* A perfectionist reads a run as an exam and a death as a failed grade, and both readings break the loop. So the death screen says PRESS SPACE TO CONTINUE, never TRY AGAIN, because the latter *"would accuse."* (2026-11-03)[^pe1]

**Silence teaches.** *"UNKNOWN SPELL, and THREE voice in general, is an overstep. Claude wants to fill in empty air with words, when silence says more."* (2026-11-03)[^silence] This is aimed as much at the AI collaborator's habits as at the game. It is the clearest example of a value the author applies to both the product and the process.

**Interpretation over information.** *"A letter is an invitation to interpret intent. There are no wrong answers."*[^pe2] Rooms are labeled by single letters, and a letter is a promise the player decodes.

**Avoid meta-awareness.** *"The game shapes expectation by behaving, never by commenting."*[^pe1] The game's one teaching NPC, the Weapons Master, was corrected twice on this point. First: *"The language should be matter of fact, not cryptic."* Then: the persona should be *"literal but in universe, not meta"*, with no rooms, mana, levels or percentages in his speech. (2026-11-16, 2026-11-18)[^wm]

**Sell the secret.** *"You can't fight the wiki or the speedrun."* The first discovery has to be whole enough that *"whoever looked it up knows what they traded away."*[^sell]

**Recognition is a reward.** A tougher variant of an enemy keeps its letter and changes color, because the player *"needs to associate enemy type with the character, a mild memory reward."* A depth-gated stat buff was rejected: *"Better to do a tougher variant."* (2026-08-02)[^rat]

**Generosity tuned by cost, not caps.** Consumables, revives and slots are balanced by how hard they are to get, never by ceilings. Earning one extra slot per boss *"is meant to be a big reward."* (2026-10-03)[^consum]

**Uniformity of systems.** *"Whenever, whenever in all cases, I create a new plane, I expect them all to have the same interaction and rendering logic."* (2026-09-30)[^uniform]

**Scope means scope.** *"I only wanted to stop the curious crows following the player around. I didn't ask for changes to any other mechanic."*[^scope]

**A symptom is real until traced.** *"What I described is, in fact, a real bug, you just can't diagnose it. So log it."* (bug #263)[^nopwad]

**Pillars reset plans.** About a design that ignored a newly stated pillar: *"Completely disregard this plan as a failure."* (2026-05-28)[^pillar]

---

## 4. How values become design

The project's most consistent habit is turning a value into one concrete mechanism, and where possible into one enforced rule. The table below gives a representative sample.

| Value | Mechanism | Enforced by |
|---|---|---|
| Knowledge is the save file | Full reset on death and refresh | Build fails on browser-storage access outside one file[^storage] |
| Death is progression | Death prompt is CONTINUE, not TRY AGAIN | Author ruling[^pe1] |
| Non-instructive UI | Popups hold only glyphs, a cursor and bare labels; no key hints, no "X → Y" messages | Standing UI rule; reference implementation named[^ui] |
| The narrator's voice is sacred | Large center text belongs to the narrator alone. Item names go to a small pickup box, shown only the first time per run. NPCs speak in a separate bordered dialogue box | Standing UI rule[^ui][^npc] |
| Passives must be legible without a tutorial | Every passive floats its own unique word over the player when it fires; no two share a word | "Hard rule"[^passive] |
| Glyphs carry category | Raw ingredients are letters or digits, crafted items are Unicode symbols, enemies are printable ASCII | Encoding rule[^enc] |
| Recipes are costly memory | Elemental weapons stop at tier 2. Guns and poison were pruned. An upgrade adds an effect *or* damage, never both | Mental-load audit; cuts landed one commit per weapon family[^mental] |
| Rules beat arbitrary pairs | "Tier-1 + elemental gem → tier-2 of that element"; "same + same = bigger" | Recipe data[^mental] |
| Order is knowledge | The lookup can give two items per pair by slot order; as of 2026-12-13 no recipe uses it (validation) | Recipe lookup tries exact order first[^slot] |
| No gambling in crafting | Every tier-1 same+same pair has an explicit result | Recipe data[^t2] |
| Learning beats reflex | The anti-dodge ring has a safe inner disc. It teaches *"a place rather than a frame count."* A timed two-pulse melee was rejected | Design doc, "unbuilt by choice"[^ecd] |
| Found items are not shortcuts | No recipe for a found weapon: *"A recipe would turn that discovery into a shortcut."* | Recipe gap analysis[^gap] |
| Fairness = a visible tell | About 0.7 s of *visible* telegraph is the floor for a fast committed attack | Retune baseline (unplaytested)[^react] |

The pattern is consistent. A value starts as a sentence from the author. It becomes a mechanic. Then, where the failure can be detected mechanically, it becomes a check that runs on every build.

---

## 5. Expected player experience

The intended run runs on two memories.[^mental]

- **Long-term memory** carries across runs: weapon families, base recipes, what each zone is like, what a recipe is *for*.
- **Short-term memory** covers this run only: the drops in hand, the exits on offer, the build that is starting to form.

*"A run should be spent reacting to drops and exits while building a one-run strategy."* Each recipe the player learns costs three things to hold in mind: the recipe itself, its purpose, and when it is worth making. That cost is why the author cuts recipes rather than adding them.[^mental]

**Doors are shopping aisles.** Every exit is a letter, and the letter predicts the room's resources: *"Player should be able to say 'I'm low on X, so I take the Y door.'"*[^t2] The vowels are the common rooms, so that a sequence of exits can occasionally spell a word.[^letters]

**Minibosses are proving grounds.** One slime boss punishes the player for letting slime build up. A centipede punishes failing to adapt to its range. A sniper punishes not dodging. Death to any of them must read as *"now I know what it wants."*[^pe4]

**The avatar speaks before the narrator.** When something is broken, the screen flashes or shakes. When an action fails or makes no sense, a yellow `?` floats over the player. Spells are typed and confirmed with ENTER, which is *"explicit nowhere"*; the player learns it from the first few words that work.[^pe5]

**Measured difficulty, as of 2026-11-19.** A headless combat lab ran 2,220 seeded trials against the full roster.[^combat] Its findings:

- **Packs are where difficulty lives.** One goblin dealt 0.3 damage to a reacting player; three dealt 7.8.
- **Mashing dodge is worse than reacting.** Across the roster, a reacting policy took 635 damage, trading took 849, and roll-mashing took 991.
- **Tier-1 weapons barely beat fists.** Fist 5.0 s against an Ogre, Sword 5.1 s.
- **Early Green is safe by design:** rats and slimes deal effectively nothing.
- **The lab also found defects:** a few enemies with no tell at all, and a frog tongue that cannot hit a player standing next to it.

---

## 6. Aesthetic, described objectively

This section describes what can be observed and measured. It makes no claim about whether any of it is beautiful.

**Grid and type.** The game is one glyph per 16-pixel cell, in a 30×30 room.[^grid] Two fonts divide the work:

- **VentureArcade** is a pixel display face with limited coverage. It is used only for UI labels: zone exit letters, `HP:`, GAME OVER.
- **Unifont** is used for every entity, item and slot. It is restricted to the Basic Multilingual Plane, and new glyphs must be checked in-game because their widths vary.[^fonts]

A measured table records which dressing glyphs advance a half cell (8 px) and which advance a full cell (16 px). Half-width glyphs in a run read as dots.[^rb6]

**Palette.** The palette is near-primary terminal color: zone hues `#00ff00`, `#ffff44`, `#ff4400`, `#44ffff`, `#888888`. Player `#00ffff`, enemy `#ff0000`, item `#ffff00`, ingredient `#ff00ff`, on pure black. Each zone's background is black with a faint tint toward its hue, for example `#110000` in Red and `#000011` in Cyan.[^colors]

**Banded alpha.** Every alpha value on every canvas is hard-rounded to 10% steps. Fades therefore band rather than blend, *"like fixed-palette hardware."* Gradients bypass the rounding, so smooth ramps such as the Gray mist are drawn as stepped rings.[^alpha]

**No strokes.** Text is never outlined, and no faux outline is made by stamping offset copies, because pixel fonts smear. An outlined exit letter was removed for this reason, and the rule is ratified.[^strokes] Related rules:

- Markers are glyphs, never drawn rectangles.
- "On is colour, off is the floor": an indicator is lit by color and unlit by disappearing into the floor.[^rb6]

**Set dressing as testable rules.** Buildings and rooms are judged by a rulebook of numbered, checkable tests, each marked *Ratified* (the author's words) or *Provisional*. Examples:

- **Silhouette.** A thing must have at least five named real parts. Every component must change the outline. *"Lines make a place."*
- **Exteriors.** No two building kinds share an outline, and *"a sign, a colour or a letter is not a difference."*
- **Interiors.** A room needs at least three glyphs the player cannot name on sight, because *"every unrecognizable glyph dares interpretation."*
- **Dungeons.** At most half the dressing may be mirrored.[^rb]

The rulebook scores the game against itself, and mostly fails it. Every hut shares one footprint, so every hut fails the exterior rule. Only one interior passes the interior rule. Measured left–right symmetry on most dungeon floors is 91–100%.[^rb9] This is the clearest case in the project of an aesthetic stated precisely enough to be failed.

**Sound.** Audio is authored in an in-repo synthesizer. It has square, triangle, saw, sine, wavetable, two-operator FM and several noise voices, which can be stacked up to four layers deep. Its documentation is candid about what it can and cannot reproduce: the NES voice is chip-accurate, while sample-based consoles are *"synth approximations only."*[^sac] About forty sound effects are wired into the game as named, silent placeholders, waiting for audio that has not been made.[^sfxph]

---

[^pe1]: `claudedocs/player-expectations.md` §1 (ratified 2026-11-03).
[^silence]: Author memory `silence_over_words.md` (2026-11-03); `claudedocs/player-expectations.md` §5.
[^pe2]: `claudedocs/player-expectations.md` §2.
[^wm]: Author memory `weapons_master_plain_voice.md`.
[^rat]: Author memory `rat_thief_and_variant_glyph_convention.md`.
[^consum]: Author memory `consumable_balance_philosophy.md`.
[^uniform]: Author memory `feedback_uniform_layer_rules.md`.
[^scope]: Author memory `feedback_scope_discipline.md`.
[^nopwad]: Author memory `feedback_no_premature_working_as_designed.md`; bug #263 in `claudedocs/resolved-bugs.md`.
[^pillar]: Author memory `feedback_pillar_resets.md`.
[^ui]: `CLAUDE.md`, "Critical UI Constraints" (SlotReplacementOverlay is the reference).
[^npc]: Author memory `npc_voice_isolation.md`.
[^passive]: `CLAUDE.md`, "Every passive has a unique Passive Indicator"; author memory `passive_indicator_rule.md`.
[^enc]: `CLAUDE.md`, "Character Encoding Rule."
[^mental]: `claudedocs/weapon-mental-load.md` §0–§2, §7; commits `e517800`, `0a1b8db`, `a28cbc0`, `c4e5371`.
[^slot]: Author memory `recipe_slot_order.md`.
[^t2]: `claudedocs/tier2-crafting-design.md`, header, §2 and §5.
[^ecd]: `claudedocs/enemy-combat-design.md` §5.
[^gap]: `claudedocs/recipe-gap-analysis.md` §3.
[^react]: Author memory `reaction_window_baseline.md` (2026-11-16).
[^letters]: `claudedocs/letter-template-system.md`, "Vowel Strategy."
[^pe4]: `claudedocs/player-expectations.md` §4.
[^pe5]: `claudedocs/player-expectations.md` §5.
[^combat]: `claudedocs/combat-evaluation-2026-11-19.md`.
[^fonts]: `CLAUDE.md`, "Font Rules."
[^rb6]: `claudedocs/set-dressing-rulebook.md` §6 (glyph-width table, G5–G7).
[^colors]: `src/data/zones.js` (`ZONE_COLORS`, `environmentColors`); `src/game/GameConfig.js` (`COLORS`).
[^alpha]: Author memory `retro_alpha_quantization.md`; `installRetroAlphaQuantization` in `src/rendering/ASCIIRenderer.js`.
[^strokes]: Author memory `feedback_no_text_strokes.md`; commit `b32001f`; bug #472.
[^rb]: `claudedocs/set-dressing-rulebook.md` §2–§5.
[^rb9]: `claudedocs/set-dressing-rulebook.md` §9 (scorecards).
[^sac]: `tools/sfx-editor/SAC-REFERENCE.md`.
[^sfxph]: `CLAUDE.md`, "Placeholder SFX"; `grep -rn "loadSFX(.*null" src/`.

## 7. What is proven, and what is still intent

This document uses "proven" in a narrow sense. A claim counts as proven only if a gate, a harness, a recorded measurement or a resolved bug backs it. Everything else is intent, however well argued.

**Proven: enforced on every build**[^build-chain]
- **No run persistence.** The build fails if any file other than the canon store touches browser storage.[^storage]
- **Data integrity.** Duplicate registry keys, glyphs shared between items and ingredients, unresolvable drop tables, rarity weights that zero out a tier, and puzzle pedestals naming deleted weapons all fail the build. Each check is named after the bug that motivated it.[^gate-data]
- **Combat stays in its layer.** Systems may not read surface-room collections directly; the guard is default-deny.[^gate-arch]
- **Indoor drawing stays complete.** Every shared world draw declares, for each of five drawing owners, either "yes" or a written reason it does not draw there.[^gate-frames]
- **Dungeons are solvable.** Each dungeon recipe is rolled 500 times with seeds. The build fails on any unreachable floor, unplaceable key, or open bypass to the final chamber.[^gate-graphs]
- **Debug warps land where they say.** They are driven through the real menu path in all four zones.[^gate-warps]
- **Player-authored enemies behave.** They take their style, join the right spawn bands, never empty a band, and disappear cleanly when canon is wiped.[^gate-canon]
- **Orchestrator discipline.** The seven largest behavior-owning files have character budgets that only ratchet down.[^gate-arch]

**Proven: by harness or measurement**
- **The reset contract.** A harness drives a real game through play and resets it. It then diffs every field against a freshly constructed game, and fails on any live field that is not declared.[^parity] Its first run caught bug #198 and three other surviving fields.[^parity-first]
- **The orchestrator shrank as the game grew.** The entry file peaked at about 7,900 lines in early June. It is 3,730 lines today, while the codebase grew to about 145,000 lines across some 240 systems.[^arch-traj]
- **Combat claims** in §5 rest on 2,220 seeded trials.[^combat]
- **Economy claims rest on a balance simulator.** Its 250-run baseline found that player damage output never fell behind what the next depth required; the ratio stayed between 1.10 and 1.23. The simulator ignores positioning and armor. Its outputs are local-only and date from April, so they are probably stale.[^sim]
- **Bug throughput.** Of 597 logged bugs, 509 are resolved and 88 are open: 45 confirmed broken, 43 balance or missing features.[^bugs]

**Intent: not yet proven**
- The pure ending and what lies further south are unbuilt.[^unbuilt]
- The Infinite Loop has no trigger and no code.[^loop]
- Several hidden-triad items are named but do not exist. The triad is *"not wired into any loot table yet."*[^lo3]
- The fairness baseline for fast attacks (0.7 s visible tell) is explicitly unplaytested.[^react]
- Much of the set-dressing rulebook is Provisional, and the scorecard mostly reads "Fail."[^rb9]
- Whether the non-instructive interface actually teaches a new player has no recorded playtest with an outside player. *[Inferred from absence; none found in the record.]*

---

## 8. Where the line holds

Some positions in the record have come under pressure, sometimes from the AI collaborator's own suggestions, and have not moved.

- **Runs never persist.** The project instructions tell the assistant that if asked to add persistence, it should *explain the design decision* rather than comply.[^philosophy] When the Path to Canon introduced persistent player edits, the exception was given exactly one owner file and a build guard, rather than loosening the rule.[^storage]
- **The narrator speaks alone.** Center-screen text is the narrator's *"alone — hard rule."* Item names, NPC speech and status notices each have their own channel.[^ui][^npc] Between August and November, at least eight separate commits stripped instructive labels, item-name floats, a "+1" popup, a "BUILDING…" notice and a CAUGHT label.[^silence-commits]
- **One state machine per enemy.** A parallel hover/"…" meta-state was deleted because *"two machines means neither owns entry and exit."* The test that remains is *"is it inside the machine, or beside it?"*[^nometa] Free-form per-enemy state graphs were also rejected. *"Jumping is not an enemy archetype, it is a modular component of in-state movement."*[^spine]
- **Glyphs are sacred.** Enemies stay printable ASCII. Variants keep their letter. Hand-shaped Unicode is allowed in one place only, labeled *"sanctioned exceptions, not precedent."*[^enc][^rat]
- **No caps on generosity.** There is no revive limit and no max-HP ceiling.[^consum]
- **One deploy path,** with no CI pipeline.[^deploy]
- **Human-only reasoning.** The *why* of an architecture decision is *"pure human judgment"*, and the assistant may not write it.[^adr]

---

## 9. What was discarded, and what changed

About 178 commit subjects use words such as remove, revert, rework, replace, drop, cut, retire or rename. The design-significant reversals, in order:[^rev]

| Date | Discarded | Replaced by / why |
|---|---|---|
| Feb→Jun | Five fantasy biomes | Color zones, each a verb[^changelog][^cosmo-thesis] |
| 05-28 | A secret blue-zone plan | Rejected as off-pillar; the zone was fully retired 10-19 (`8c5ec06`)[^pillar] |
| 06-12 | Original endings ("Win it / Know it / Yield to it"), a rune | The Power of Three: *"the rune became a room"*[^po3] |
| 06-20 | Hover meta-state on enemies (`baba4f0`) | A single State machine[^nometa] |
| 08-01 | Legacy enemy AI ladder (`66114af`) | State spine, after a parity harness showed it equivalent[^spine] |
| 08-13 | Linear dungeon floors (`6a92541`) | A branching destination graph; the system was rewritten from ~870 to ~320 lines |
| 08-23 | Stat-only enemy variants | Removed for having *"no mechanical idea of their own"* |
| 09-06 | An over-eager cleanup (`ab87f2e`, revert) | Restored, because the removed piece was protecting a fixed bug |
| 09-13 | An invented boss mechanic (`6059f91`) | Removed: unrequested, and it had been misclassified as "working as designed" |
| 09-20 | A shared key room | A per-zone vault unlock, as originally ratified |
| 09-30 | A water layer overlaid on another zone | A proper interior, with shared predicates replacing ~20 hand-listed checks[^uniform] |
| 10-08 | A shifting-affinity yellow boss | The Storm Eye[^boss] |
| 10-09 | "The Mist Battle is the true ending" | Corrected by the author: it is the **false** ending; *"this is a mistake"*[^endings] |
| 10-21 | ~17 tier-2+ weapons and 18 tier-3 weapons (proposed) | Cut per the mental-load rules[^mental] |
| 10-25 | Bare EXIT closes the game | EXITGAME / CLOSEGAME; bare EXIT now leaves a building |
| 10-28 | An outlined exit letter (`b32001f`) | No strokes, ever[^strokes] |
| 10-29 | Credits at the true ending | No credits[^endings] |
| 10-31 | A bottle shelf, shipped the same day (`f70c59b`) | Removed as confusing |
| 11-08 | A placeholder character with no unlock path | Removed |

Three patterns run through the ledger. *[Inferred]*

1. **Cutting is the main tool.** Most reversals remove something, and most removals reduce how much the player must remember.
2. **The author corrects the record openly.** The endings correction and a retracted AI analysis of boss rewards both remain in the documents with their dates.[^boss]
3. **Reversals cost little because the record is granular.** One logical change per commit means a revert is one command (§14).

---

## 10. Iteration method

The working loop, as practiced:

1. **Capture.** Raw ideas and bugs go to low-friction inboxes. Anything too big for a single session goes to a planning inbox that loads into every session.[^cm]
2. **Plan.** Large work gets its own planning session. The inbox line is deleted the moment planning starts: *"a work queue, not a ledger."*[^cm]
3. **Audit before deciding.** The assistant drafts measured audits: the weapon mental-load audit, recipe gap analysis, drop-pool criteria, combat lab, set-dressing scorecard. The author ratifies or rejects each item. Cuts then land one family per commit.[^mental] *[The "director–ratifier" framing is inferred.]*
4. **Keep predictions honest.** Design documents preserve the assistant's predictions from before testing, so they can be scored against the results.[^combat]
5. **Build, validate, commit, push** after each logical change.[^git]
6. **Correction becomes rule.** When the author corrects art, a numbered rule is added to the rulebook, with the date, in the same session.[^rbp] When the author corrects process, the assistant writes a feedback memory with a *Why* and a *How to apply*.[^mem]
7. **A third occurrence becomes a category.** When three bugs share a root cause, the family gets a name and a canonical fix. Where possible it also gets a gate (§12).[^cats]

**Pillar resets** are the sharpest tool in this loop. When the author states a new pillar, earlier plans are not salvaged, *"parts that still fit"* included. They are rewritten from scratch.[^pillar]

---

[^gate-data]: `tools/check-data.js` (added `4d94307`); bugs #162, #124, #133, #90, #114, #65, #347, #401.
[^gate-arch]: `tools/check-architecture.js` (added `406aa41`); `tools/arch-budgets.json`; default-deny since `4d94307`.
[^gate-frames]: `tools/check-frame-passes.js`; `src/rendering/framePasses.js`; commit `981eae3`; bugs #277, #376, #385.
[^gate-graphs]: `tools/check-dungeon-graphs.mjs`.
[^gate-warps]: `tools/check-dungeon-warps.mjs`; commit `004a4fc`; bug #471.
[^gate-canon]: `tools/check-canon-enemies.mjs`; commit `f9a1435`.
[^parity]: `tools/check-reset-parity.mjs`; `src/game/resetRegistry.js`.
[^parity-first]: Commit `49db7f3`.
[^arch-traj]: `git show edebd7c:src/main.js | wc -l` = 7,877; current `src/main.js` = 3,730; `claudedocs/architecture-governance.md` (7,951 at the 2026-06-09 audit).
[^sim]: `playtesting/README.md`; `playtesting/output/SUMMARY.batch0.md` (local, gitignored); author memory `playtesting_simulator.md`.
[^bugs]: `claudedocs/known-bugs.md`; `claudedocs/resolved-bugs.md`.
[^unbuilt]: `claudedocs/planning-inbox.md` (first entry); `src/systems/ThreeRoomSystem.js`.
[^lo3]: `claudedocs/legend-of-three.md`.
[^silence-commits]: Commits `36b9b10`, `60678d1`, `37e1f23`, `f91e7a2`, `60301e2`, `9b49f5b`, `9d46649`, `22e0ab6`.
[^nometa]: Author memory `feedback_no_meta_states.md`.
[^spine]: Author memory `enemy_state_spine.md`; commits `0c7e2e7`, `66114af`.
[^deploy]: `CLAUDE.md`, "Deploying"; author memory `feedback_check_package_json_first.md`.
[^adr]: `docs/adr/README.md`; `CLAUDE.md`, "Architecture Decision Records."
[^rev]: `git log --format=%s | grep -Ei 'remove|revert|rework|replace|drop|cut|kill|undo|retire|rename'`; commit hashes inline.
[^cm]: `claudedocs/planning-inbox.md` (header); `claudedocs/feature-inbox.md`; `claudedocs/bug-inbox.md`.
[^git]: `CLAUDE.md`, "Git Workflow."
[^rbp]: `claudedocs/set-dressing-rulebook.md` §7 (P2) and §10 (revision log).
[^mem]: Author memory index `MEMORY.md`, "Feedback" section (17 entries).
[^cats]: `claudedocs/known-bugs.md`, Categories block; `CLAUDE.md`, "Known Bugs."

## 11. Automation and testing

**A single gate.** There is no separate test command, and no CI. `npm run build` runs six checks and then the bundler. The deploy command runs the build first, so nothing reaches players without passing every check.[^build-chain]

Each check was added *after* a bug family recurred, not in advance:

| Check | Added | Catches | Born from |
|---|---|---|---|
| `check:arch` | 2026-06-09 | Budgets; layer access; storage access; enemy ticks outside one owner | A 7,951-line entry file; layer leaks; indoor enemies missing mechanics[^gate-arch] |
| `check:data` | 2026-08-24 | Silent registry lookups that fail | Six data bugs, each a named check[^gate-data] |
| `check:frames` | 2026-10-05 | Draws missing inside interiors | Three bugs from hand-kept draw lists[^gate-frames] |
| `check:graphs` | 2026-10-26 | Unsolvable or bypassable dungeons | The softlock family[^gate-graphs] |
| `check:warps` | 2026-10-28 | Debug warps aimed at nothing | Bug #471[^gate-warps] |
| `check:canon` | 2026-11-13 | Player-authored enemies breaking spawns | The CLI editor[^gate-canon] |

**Known debt is allowlisted, never silenced.** Every allowlisted warning carries its bug number. New violations fail the build.[^gate-data]

**The headless game.** A shared module boots the *real* game in Node rather than a mock. It does this with:

- stub DOM, canvas and audio objects;
- a seeded random-number generator, for reproducibility;
- the bundler's server-side mode, so every module shares one copy of state.

It appends an export to the entry file at transform time, so production source is untouched.[^headless] The warp check, the canon check and the reset harness all run on it.

**Simulation.** A balance simulator reports time-to-kill and drops by depth. A combat lab runs seeded policy bots ("react", "trade", "mash") against each enemy.[^sim][^combat] A death ledger records a snapshot at every death. About 27% of its records come from runs that used the cheat menu, so any analysis must filter them out.[^ledger]

**What is not automated.**[^gaps]

- **Feel.** Telegraph speeds, roll timings and tuning sit on a manual playtest list.
- **Glyph widths.** Each new glyph is checked by eye in the game.
- **The reset harness** stays outside the build because it takes about six seconds.
- **A brand-new draw that is never registered** is invisible to the frame check, and the check's own header says so.
- **Several wiring rules exist only as prose:** input capture, steering, and REST-parity notes.

The project says where its automation stops, which is uncommon. *[Evaluative; the claim rests on the cited headers and the pinboard.]*

---

## 12. Traps

The bug log groups recurring bugs into families. Each family is named once its third instance appears, and each has a canonical fix.[^cats] Every one of them is easier to learn from than to see in advance.

- **Layer leak** (about 28 tagged bugs, the largest family). Effects spawned on the outdoor surface while the player was inside a building, appearing at the player's relative position. Some went unnoticed for months. The cause was code reading surface collections directly, or keeping its own routing copy that checked two kinds of interior but forgot the third. It was fixed in layers: shared accessors, then a default-deny guard, then the frame registry. The author's ruling: fix leaks at the shared gate, *never per feature*.[^layer][^uniform]
- **Clock mismatch.** Weapon and enemy timers were ticked twice per frame by accident, and every weapon had been tuned against that accident. It went unnoticed because a clean 2× error *"reads as 'just needs tuning.'"* Normalizing would mean re-tuning everything, so the data stays in "double-seconds" and converts at the boundary. The compromise is documented as *do not fix, do not replicate*.[^clock]
- **Warp divergence.** A mechanic works in normal play and fails after a debug warp. The warp path had copied room-entry code by hand and missed one line. Rule: there is one room-swap function, and when behavior differs, compare the entry paths first.[^warp]
- **The reset contract.** A field declared somewhere convenient survives death, and the next run inherits it. Six numbered bugs came from this before every reset-scoped field was required to register itself once, at its narrowest scope.[^parity]
- **The correct but insufficient fix.** A puzzle-switch bug was fixed correctly and verified live. The author still saw no switches. There were two more independent causes: one made the switches invisible, the other made them unreachable. The lesson is that a feature passes through separate gates (visible, reachable, interactable, solvable), so a re-report means a second cause. "Fixed" means the user's literal symptom is gone.[^gate-lesson]
- **The frozen player.** The same bug went unreproduced across many sessions because every reproduction held the player still. The real trigger was stepping off mid-interaction. Rule: treat a motionless player in a repro as a red flag.[^frozen]
- **Plausible dismissal.** A poisonous enemy's silent poison was explained away as "by design." It was a dropped callback. Another enemy's permanent white flicker came from a mechanic nobody had asked for. That is how the rule arose: never close a reported symptom as "working as designed" without a traced root cause.[^nopwad]
- **Ask for the symptom.** A reported "memory leak" turned out to be frame drops. Grass rooms make roughly eight times the glyph draws of other rooms. Blind searching had found nothing until the exact symptom was requested.[^grass]

---

## 13. Architecture

**Shape.** The game is about 145,000 lines across 514 files:

- an entry file that only orchestrates;
- about 240 systems, each constructed with a reference to the game;
- entities that grow by composing mechanic files, not by subclassing;
- read-only data catalogues;
- renderers that draw shared content through a frame-pass registry.[^shape]

**The orchestrator rule.** The entry file may only wire, dispatch input, dispatch update and render, and switch states. Any new behavior must name its owning file before a line is written. If no home exists, a new system is created: *"there is no 'too small for a system' threshold."*[^place] Input handlers in new code may only translate a key into one call.

**Budgets as a routing signal.** Seven behavior-owning files have character budgets, held in characters rather than lines since June. The rules around them:

- A budget can only move down, and only after a real extraction.
- Catalogues are exempt, because a catalogue grows with content by nature.
- Overages under 300 characters only warn.
- Shrinking comments or shortening names to fit under a budget is explicitly forbidden: *"Comments and naming are written for the next reader, not for the linter."*
- A budget raise is the last resort, and the justification must be stated.

The ratchet history for the entry file runs 254,761 → 168,286 characters.[^budget]

**Unified interiors.** The project's one accepted architecture decision record (ADR 0001, 2026-06-26) replaced three interior systems with one interior manager. Each kind of interior becomes a descriptor, and the separate "am I in a hut / dungeon / maze" flags collapse into one value. A fourth kind, an underwater layer, later joined without new plumbing.[^adr1]

**Registries over discipline.** Two of the largest recurring bug families were closed the same way: by replacing hand-maintained lists with a declaration that tooling can check.

- **The Reset Registry.** 126 fields across three nested scopes: room ⊂ run ⊂ title.
- **The Frame Pass registry.** 54 passes × 5 owners, each cell either "yes" or a written reason.

The Reset Registry's design document states its purpose plainly. It exists to make *"the first draft — by a human or by a coding agent — correct more often"*, while *"the harness already owns correctness."*[^registry]

**Accepted compromises** are written down with *do not fix, do not replicate*. Menu, trap and companion state live on the game object. Timing data is in double-seconds. Some input handlers still contain logic. Splitting the large enemy file and physics micro-optimization were declined for *"no measured need."*[^compromise]

---

## 14. Hygiene

- **Granular history.** One logical change per commit, pushed directly after the build passes, *"for the audit trail."*[^git]
- **Push only your own work.** The author and the assistant edit the same working tree at the same time. Two incidents defined the rules. In one, the author's commit swallowed six files the assistant had staged. In the other, the assistant's commit swept in a deletion the author had staged. The rules now are: account for every changed file before staging; stage by explicit path; commit only the named paths; check that the outgoing list holds only your own commits; push with an explicit refspec. Where the two incidents left history imperfect, the author chose a follow-up attribution commit over rewriting it: *"content intact beats clean history."*[^pushown]
- **Disposable scripts.** One-off debug scripts live in a gitignored directory and are deleted when the bug closes. Durable ones are promoted to named tools.[^debugdir]
- **Docs have lifecycles.** Inboxes are queues that empty. Fixed bugs move to a resolved log with a one-line summary and leave no stub behind. Bug numbers are never reused. "Not a bug" entries are deleted, not annotated.[^cats]
- **Assets.** Anything fetched at runtime lives where the production build will find it. Sounds with no audio yet are registered as named, greppable silent placeholders. Inventing a filename for an asset the assistant has not been shown is forbidden.[^sfxph]
- **Stale numbers are removed, not updated.** Line counts were taken out of the instructions after one turned out to be off by a factor of three: *"Once one documented number is fiction, all guidance reads as decorative."*[^stale]

---

## 15. Efficiencies and context management

Each working session with an AI assistant starts with no memory. A large share of this project's process exists to make that cheap. *[The framing is inferred; each mechanism below is documented.]*

| Layer | Holds | Lifecycle |
|---|---|---|
| Project instructions | Standing rules, tool tiers, the placement procedure, compromises | Edited in place; numbers delegated to checks |
| Planning inbox (auto-loaded) | Seven lines of big unplanned work | Line deleted when planning starts |
| Glossary | 320 terms, each with *Definition / In code / Not* | Author ratifies the name; assistant writes the entry in the same commit |
| ADRs + backlog | 1 accepted decision; 87 candidate gaps | Author writes reasons; assistant only surfaces gaps |
| Design lenses | Cosmology, rulebook, player expectations | Living; the rulebook carries a revision log |
| Bug log | 88 open, 7 named families | Rows move to the resolved log on fix |
| Assistant memory | ~58 notes: corrections, systems, debugging lessons | Each note carries a *Why* and *How to apply* |

[^cm][^glossary][^adr][^mem]

**The glossary is the main context tool.** Each entry's *Not:* line names the synonyms that are forbidden. For example, a Zone is *"Not: level, world, area, biome, stage."* Generic suffixes (Manager, Handler, Helper, data, info) are banned for any concept that already has a term. As a result, code search and natural-language instructions use the same words.[^glossary] The author is explicit about authorship: *"I do not write the glossary."* The author only ratifies.[^glossauth]

**Division of labor.**

- **The author:** pillars, names, rulings, art corrections, the reasons behind architecture, budget raises.
- **The assistant:** drafts, audits, measurements, glossary entries, bug logging the moment a defect is seen, ADR-gap rows, scorecard upkeep.
- **Subagents** are welcome for research and edits, a deliberate override of a cautious default. Build validation stays in the main session so the author sees the output.[^agents]

**Measured efficiencies.**

- The entry file shrank by about half while the game grew.[^arch-traj]
- An early cleanup cut 359 console statements to 67.[^dbg]
- One extraction pass moved about 1,300 lines out of the entry file in two days, and exposed the double-tick bug as a side effect.[^arch-gov]
- Reviewer subagents for art are handed the author's prior rulings, *"so they don't reopen a settled question."*[^review]

---

## 16. Open questions and the road ahead

From the planning inbox, the ADR backlog and the design documents:

- **The pure ending.** What lies south of the hub, and how a puzzle can teach a typed word without instructing.[^unbuilt]
- **The Infinite Loop.** Its trigger. The recommendation on file: *"the seam that opens the corridor is knowledge; walking it is endurance."*[^loop]
- **West.** It is the one cardinal direction without a meaning. It is tentatively *"Canon, the written."*[^choice]
- **The ADR bottleneck.** There are 87 backlog candidates and one written ADR. Because only the author may write the reasoning, this queue grows faster than it drains. *[Inferred]*
- **An interrupt policy.** The combat lab recommended deciding whether hits cancel enemy attacks across the roster, and added it to the backlog.[^combat]
- **Glyph canon migration.** A planned move to ancient-script glyphs conflicts with the current rule that glyphs stay in the Basic Multilingual Plane. That conflict is unresolved. *[The conflict is inferred from the two documents.]*[^glyph]
- **Weapon data model.** Some weapon behaviors still live in bespoke code paths. They cannot yet be expressed as table entries in the player's CLI editor.

---

## Closing

The project's values can be stated in one line: **trust the player to learn, and refuse to do the learning for them.** The same stance governs the human–AI collaboration. The assistant is trusted to draft and enforce, and refused the right to decide. A value becomes a sentence, then a rule, then where possible a check that fails the build. The game asks the same of its player: knowledge earned once and kept in mind, rather than progress stored on disk.

---

[^headless]: `tools/lib/headless-game.mjs`.
[^ledger]: `src/systems/DeathLedgerSystem.js`; `claudedocs/death-ledger.jsonl` (259 records; 69 with the cheat-menu flag set).
[^gaps]: `claudedocs/pinboard.md`; `CLAUDE.md`, "Dev & Debug Tools"; header of `tools/check-frame-passes.js`.
[^layer]: Author memory `layer_leak_category.md`; bugs #107, #135, #270, #275; `claudedocs/layer-audit-2026-07.md`.
[^clock]: Bugs #88, #92, #150, #151; author memory `enemy_double_tick.md`; `CLAUDE.md`, "Architectural Compromises."
[^warp]: Author memory `warp_divergence_category.md`; bugs #93, #471.
[^gate-lesson]: Author memory `companion_gate_visibility_regression.md`; bugs #205, #209.
[^frozen]: Author memory `repro_test_realistic_player_movement.md`; bug #205.
[^grass]: Author memory `g_room_leak_after_rest.md`; bug #410.
[^shape]: `find src -name '*.js' | xargs wc -l`; `ls src/systems`; `CLAUDE.md`, "main.js — Orchestration Rules."
[^place]: `CLAUDE.md`, "Code Placement Procedure."
[^budget]: `tools/arch-budgets.json`; `tools/check-architecture.js`; `claudedocs/architecture-governance.md`; commits `406aa41`, `baba4f0`, `fef6c32`, `5ff7ca5`, `642370b`.
[^adr1]: `docs/adr/0001-unified-interior-manager.md`; commit `73d1aca`; `claudedocs/interior-manager-design.md`.
[^registry]: `src/game/resetRegistry.js`; `claudedocs/reset-registry-prd.md`, "Decision Context"; `src/rendering/framePasses.js`.
[^compromise]: `CLAUDE.md`, "Architectural Compromises"; `claudedocs/architecture-governance.md`, "Out of scope."
[^pushown]: Author memories `feedback_push_only_own_work.md`, `feedback_atomic_commit_protocol.md`; commits `7129888`, `94e3935`.
[^debugdir]: `CLAUDE.md`, "Ad-hoc debug scripts"; `.gitignore`.
[^stale]: `claudedocs/architecture-governance.md`, risk G6.
[^glossary]: `GLOSSARY.md` (header, "Conventions," "Zone").
[^glossauth]: Author memory `feedback_glossary_authorship.md` (2026-10-03).
[^agents]: Author memories `feedback_agent_policy.md`, `feedback_validation.md`.
[^dbg]: `claudedocs/debug-cleanup-results.md`.
[^arch-gov]: `claudedocs/architecture-governance.md`, extraction backlog table.
[^review]: `claudedocs/room-review-schematic.md`.
[^glyph]: `claudedocs/glyph-canon-migration.md`; `CLAUDE.md`, "Font Rules."

*Author memory* refers to the assistant's private working notes for this project. They are kept outside the repository, so those citations cannot be followed from here.
