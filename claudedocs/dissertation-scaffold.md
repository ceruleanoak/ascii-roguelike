# Memory and Subtraction

> **Scaffold.** This is the inbox-shaped version that came before the authored draft (`dissertation.md`). It is kept as the outline of claims, sources and verdicts.

### Design notes from a text-glyph roguelike, and from the collaboration that built it

**Status:** first draft, 2026-12-13. The title is not final; *memory* and *subtraction* both stay prominent.
**Companion documents:** the claims were chosen in `dissertation-selection.md` and tested in `dissertation-validation.md`. Every number in the text has its source there or in the evidence record, `dissertation-evidence.md`.

---

## Abstract

This is a browser roguelike drawn entirely in text characters. Nothing the player earns survives death or a page refresh. The only save file is the player's own memory: which letter is which enemy, which two ingredients make which weapon, what each colored zone asks of you.[^bet]

Starting from that one constraint, this essay argues for a single design stance: **memory is the budget, and subtraction is how you keep it.** Every enemy, recipe, word and mechanic is a recurring charge on something the player cannot expand. So the designer's main act is refusal, and most of it leaves no trace. The visible part is slower: cleaning up what was added before the stance was clear.

The same stance turned out to govern the collaboration. The game was built by one designer working with an AI coding assistant that also starts every session with no memory. What it keeps between sessions is only what someone chose to write down. Addition is that collaborator's default, and subtraction is the hardest thing to get from it.

Eight claims follow. Each is stated, then tested against the project's git history, bug log, shipped data and published research. Each closes with what is still unproven. A final section turns each claim into a question for designers whose values differ.

---

## Introduction: two readers who forget

Two parties in this project lose everything at regular intervals.

**The player** loses the run at death. Inventory, depth and items all go. Of the things the player earned, nothing persists.[^persist] What carries over is knowledge: the recipe they worked out, the glyph that killed them, the sense that the yellow zone rewards waiting for the storm. The design's founding sentence is that *the save file is mental*.[^bet]

**The assistant** loses the conversation at the end of every session. What carries over is what was written down on purpose:
- standing project instructions;
- a glossary of the game's ratified terms;
- a bug log organized by root-cause family;
- an inbox of unplanned work;
- a set of short memory notes, each recording a correction and the reason behind it.[^context]

These are not two separate problems that happen to rhyme. They are one problem: **what is worth the cost of being remembered?** For the player, every piece of content demands a place in memory. For the assistant, every line of standing instruction is read at the start of every session, and a stale one misleads. In both cases adding is cheap and carrying is expensive. In both cases the person paying is not the person adding.

The rest of this essay follows that cost through the game's design and its production.

---

## 1. Memory is the budget

> Every enemy, recipe and mechanic is a recurring charge on the player's memory.

The author calls this *customer-experience thinking*. A feature's cost is paid by the person who uses it, not by the person who builds it. Building an enemy takes an afternoon; the player pays for it on every run in which they meet it, until they know it.

**What the research says.** Working memory holds roughly four chunks at once (Cowan, 2001). Cognitive load theory treats that limit as the main constraint on learning (Sweller, 1988).[^cowan] The closest published practice in games is Magic: The Gathering's "New World Order". Wizards of the Coast found that complexity accumulating at the most common card rarity was driving new players away, so they budgeted complexity by rarity, on the principle that complexity can be moved but not removed (Rosewater, 2011).[^nwo]

**The qualifier that matters.** Usability research distinguishes *extraneous* load (effort spent on the interface) from *intrinsic* load (the effort that is the task itself) (Whitenton, 2013).[^nng] Not every memory cost is waste. In a game whose progression *is* knowledge, some load is the product. The useful question is never "does this cost memory?" but "is this the memory we want the player spending?"

The project's clearest application is the **mental-load weapon rules**, ratified in October.[^mental] The author split the player's memory into two stores:
- **Long-term:** a recipe is a costly long-term memory. The player must hold the recipe, what it is for, and when it is worth making.
- **Short-term:** a run should be spent reacting to drops and exits while building a strategy for that run alone.

From that split came concrete rules:
- elemental weapons stop at tier 2, because oils and potions already deliver elements in the short-term store;
- guns and poison weapons are the main pruning targets;
- an upgrade that adds an effect should rarely also add damage, so each upgrade asks the player to remember one thing, not two.

**Lifted.** Before you add, find out who pays. Then ask whether what they pay is the game or the overhead.

**Unproven.** Nothing in the record measures what players actually recall across runs. A recall test (show the glyph, ask what it does) would be the instrument.

---

## 2. Subtraction

> For AI, addition is easy; subtraction is hard. — the author

If memory is the budget, subtraction is the main act of budgeting. The project's record makes that act hard to see, for a reason that is itself instructive.

**Most subtraction leaves no trace.** The author practices minimalism *before* the commit. An enemy that was never built, a line of dialogue never written, a mechanic proposed and declined: none of these appear in git. The history shows about 28 player-facing cuts against about 552 content additions, roughly 1 to 20.[^cuts] Read naively, that ratio says the project is additive. Read correctly, it measures only the part of subtraction that can be measured: removing what already exists.

The proactive part shows up only as the rules that stop additions at the door:
- the weapon rules above;
- *glyph = family, color = tier* for enemies (section 3);
- *silence over words* for text (section 4);
- the rule that every passive item effect gets its own one-word indicator. A new passive must therefore earn a word no other passive has.[^passive]

Each of these is a filter applied before content exists. Their output is absence.

**The visible part is cleanup, and it arrives in bursts.** No player-facing cut landed before August. October held 15 of the 28, most of them in a single day's weapon prune and the retirement of an early zone.[^cuts] The research explains the shape. Adams et al. (*Nature*, 2021) showed across eight experiments that people overlook subtractive solutions unless something cues them to look.[^adams] A designer who values subtraction is not exempt. The cue in this project was an audit: the October weapon audit wrote down what every weapon asked the player to remember, and the cuts followed the writing.

Two large cleanups remain:
- **The weapon inventory** is being pared back one family at a time, as the author ratifies each.
- **The enemy roster** is the larger and more daunting job (section 3).

**The collaborator pulls the other way.** An AI assistant's default is to add: more words, more scope, more explanation, another feature "while we're here". There is published evidence for the tendency. Language models judging answers prefer longer ones even at equal quality (Saito et al., 2023). Code churn rose as AI-assisted coding spread, though that link is correlational (GitClear, 2024).[^verbose] This project's record is the stronger evidence. Many of the author's standing corrections to the assistant are subtractions:
- *"remove X" means remove only X*;
- don't strip the adjacent mechanic;
- default to no in-game text and justify every word;
- in design documents, keep the author's statements and cut the assistant's elaboration.[^corrections]

This essay is an instance. Its first version was an inventory of everything the project had done, and the author rejected it as such. What you are reading is the result of selecting eight claims and dropping the rest.[^pipeline]

**Lifted.** Subtraction has two halves: refusing before the fact, and cleaning up after it. Plan for the second half to need a cue, such as an audit, a budget, or a written inventory of what each piece costs, because it will not happen by intention alone.

---

## 3. Recognition is the wiring

> Why have 100 enemies when 5 with recolors will do? Enemies cost memory. — the author, paraphrased

In a game drawn in letters, an enemy *is* its glyph. There is no silhouette beyond the character's shape and no animation beyond movement and color. So the glyph carries everything the player learns about that enemy. A glyph learned once keeps paying back on every later run. A glyph that has to be relearned, or that is confused with another, is a direct tax on the player's memory and therefore on their survival.

**The decision.** In August the author was offered a new letter for a tougher, poisonous Rat. They declined: *"instead of a net new char, better to use existing with a green color. Player needs to associate enemy type with the character, a mild memory reward."*[^rat] That ruling set the convention: **the glyph names the family, the color names the tier.** A field (`displayChar`) was added so that a variant can be a separate enemy in the data while drawing as its family's letter. It was a major enemy-design decision, and a pure-roguelike one. When the run resets completely, the glyph is the only thing about an enemy the player carries forward.

**What the roster shows.** The convention is newer than most of the roster:[^roster]
- 61 enemy entries use 57 distinct glyphs.
- Only four entries follow the convention so far: Plague Rat, Maze Rat, Fire Bat and Mire Toad.
- Several same-family variants still have letters of their own: Slime `o` and Giant Slime `M`, Goblin `G` and Goblin Brute `B`, Duelist `d` and Frozen Duelist `D`.
- A player meets 10 to 19 distinct enemy glyphs per zone. Only each zone's opening depth band is small (two glyphs).

**The opposite failure is worse than the overspend.** In the cyan zone, `x` is the Steam Specter and `X` is the Ice Wraith. They are unrelated enemies that share a zone and differ only in letter case. The author's own playtesting found the cost directly: a player who can't reliably recall which enemy this is carries more memory load and faces a harder game.[^xX] The roster holds 22 unrelated lowercase/uppercase pairs. Separately, 24 enemy glyphs are also ingredient letters and 15 also appear as background objects.[^roster]

**The insight specific to the medium.** ASCII's cast is a hard memory budget in its own right. There are 52 letters and a handful of digits, shared among enemies, ingredients and set dressing. The project already reserves them by tier: raw ingredients are letters, crafted items are symbols.[^encoding] Every new glyph spends from a fixed pool. Collisions are what overspending costs, and the cost is paid in misrecognition. One letter per family is the most efficient way to spend the pool.

**What the research adds.** Silhouette readability, the convention that a character's outline alone should identify it, is well documented in commercial practice (Mitchell, Francke & Eng, 2007, on Team Fortress 2).[^tf2] Color-as-tier is different. In Norman's terms it is a learned *convention*, not something a player perceives without being taught (Norman, 1999).[^norman] No source we found shows that recolors aid recognition on their own. So the game has to teach the convention. The run is well placed to do that: the player meets a familiar glyph in an unfamiliar color, and it hits harder. That lesson is one surprise long, and then it generalizes.

**Lifted.** In any medium with a constrained visual vocabulary, the vocabulary is a budget. Spend one unit per family, use a secondary channel (color, size, a mark) for variation within the family, and treat two unrelated things that look alike as a defect, not a style.

**Open.** The roster sweep: fold variants into their family glyphs, and split case-pairs that share a zone, starting with `x`/`X`.

---

## 4. Silence and the moment of action

> When you speak, the player must stop and process. When you are silent, the player is observing and deciding. Instructions can be ignored; moments of action cannot. — the author

The game's interface rule is that it does not instruct. Popups carry glyphs, a cursor and bare option labels: no key hints, no explanatory headers, no "X becomes Y" messages.[^ui] The large center-screen text belongs to a single narrator voice and is used for almost nothing except answers to words the player has typed.[^ui] When an item is picked up for the first time, a small box shows its glyph and name; on later pickups the box doesn't appear at all.

The author holds this position against two kinds of game: cinematic games, which stop play to show, and reading-dense games, which stop play to tell. The argument is about *who owns the moment*. Text demands processing. A player reading is a player not deciding. Silence leaves the player in the loop of observing, guessing and acting, and the guess is where learning happens.

**What the record shows.** An audit of every text channel in the shipped game found:[^text]
- **Few forced stops.** Seven modal screens freeze the world (a shop, the slot-replacement choice, and similar). Scripted event lines briefly lock the player.
- **Speech that doesn't hold the player.** NPC dialogue does not freeze the world: walk four cells away and it closes. The narrator speaks almost only in reply to the player.
- **Instructive text does exist**, in two places:
  - key labels on the title, game-over and hub screens;
  - opt-in NPC speech. Every line from the Weapons Master is a plain how-to, and so are the camp sayings.

So "the game has no words" is false. What holds is narrower and more interesting: **the game does not take the moment from the player.** Speech the player walks up to and asks for is a decision the player made. The planning inbox holds a readable signpost for the central crossroads. It labels each exit with an arrow. Under this principle that is allowed: a deliberate stop the player chooses to spend.

The rule applies to the assistant too. In November the author cut the narrator's "UNKNOWN SPELL." response and named the pattern: *"Claude wants to fill in empty air with words, when silence says more."*[^silence] Feedback now comes from the world or the avatar first: a flash, a shake, a small `?` over the player. Only after that does anything get words.

**What the research says, including the boundary.** The design tradition is on the author's side. World 1-1 of Super Mario Bros. teaches through layout (Miyamoto & Tezuka, 2015), and The Witness teaches every rule through its puzzles (Blow).[^teach] The strongest empirical source draws a boundary. In an A/B test with about 45,000 players, Andersen et al. (CHI 2012) found that tutorials made no measurable difference in simple games but improved engagement in complex ones.[^andersen] This game is simple to move in and complex to master. The crafting grid, with 219 recipes, is the likely place where silence costs more than it pays. The Weapons Master's plain how-to lines may be the right compromise there: instruction that is present but must be sought.

**Lifted.** Count interruptions, not words. Ask of each piece of text whether the player chose to stop for it.

**Unproven.** No outside player has played the game yet. This is the largest gap in the whole argument.

---

## 5. Secrets and the loop-first bet

> Greedy to the point of scope-creep madness. — the author, on Blue Prince's content ambition

The game's longer arc is built from secrets: discoveries that are personal and that change what the player knows rather than what they own. Some are small: a spell word that only works if you guess to press Enter, or an object that reacts only to the right tool. Some are structural. The game has more than one ending, and the one it presents as final is not the true one. The essay describes the hidden layer only by function: it rewards knowledge carried across runs, and it cannot be bought with items.[^spoilers]

The author's model here is Blue Prince. Its content is vast, and that is possible only because each piece of content is cheap to make. Its designer said that "the core design of the game never changed from that first week" (Unity, 2025).[^blueprince] Tunic (GDC 2023) and Outer Wilds (GDC 2021) make the same bet: knowledge is the progression, and a secret is a lesson the player gives themselves.[^secrets]

**The bet.** The author estimates that about half of development went into getting the loop right while deliberately holding content back. The reason is a multiplier: *the better the loop, the more depth and breadth every later piece of content gets.* A weak loop makes every enemy and room cost more to make good; a strong one makes them cheap.

**What the record shows.** Classifying 1,611 commits as loop work or content work puts loop work at 47 to 66% of the total, depending on the measure. Commit counts give about 55%, or about 60% after correcting the classifier's bias toward "content". Source churn gives 66%.[^loop] The timing is sharper than the total:
- February to July were **89% loop.**
- From August on, loop and content ran about even, month after month.

So the bet held in the form that matters. The loop came first, content waited, and once the loop was stable the two advanced together.

**Where it strains.** A secret behind several stacked gates with no built hint isn't a secret: almost no player will find it. The project has one known case, a weapon whose path stacks gates without a hint (bug #478). An audit of every secret against its gates and hints is still to do.[^chi]

**Lifted.** If your content is knowledge, your loop is the multiplier on all of it. Hold content back until the loop earns it, and expect "hold back" to end once the loop is stable rather than last forever.

---

## 6. Contrast is communication: an experiment

> Here, unlike there, it is like this. — the author

Each colored zone is reduced to one word and one verb:
- **Green** is Greed: acquire.
- **Yellow** is Storm: channel.
- **Red** is Reaction: react.
- **Cyan** is Stillness: anticipate.

Each zone must be readable in its environment, its combat and its puzzles, or it is only a palette.[^zones] Rooms are named by single letters that invite interpretation. The player is meant to classify, to notice that this zone is unlike that one, and in doing so to adopt the designer's own frame of mind.

The author holds this loosely: *"not willing to die on the identity hill."* The color-and-letter meta-puzzle is unproven. It is also a large, continuing investment: the same contrast principle now drives character, dungeon and room differentiation. The honest status is **an open experiment**, to be refined through beta testing. This essay doesn't claim that it works.

It belongs here anyway because it is the memory thesis at a larger scale. A player who knows what a zone *is* needs to remember far less about its contents. The word predicts them. If the experiment succeeds, zone identity is the most efficient memory structure in the game: one word standing in for dozens of facts.

**Lifted.** Contrast is the cheapest way to teach a category: show what it isn't, next to what it is. Whether players actually build the categories is an empirical question. Plan to ask it.

---

## 7. Stakes are felt

> If I continue further, I am now aware of my mortality, of the risk of losing it all. — the author

The game's push and pull is meant to be felt, not read. In every dungeon there is a threshold: the moment when going deeper means risking the whole run. That threshold only exists if death costs something real. In a game where nothing earned survives death, it costs everything material, and nothing learned.

Fairness here is legible but felt rather than read. The standard for an enemy's attack is a visible telegraph of about 0.7 seconds for a fast, committed strike. A hidden pause doesn't count, because "a tell only counts if it's on screen."[^tell] Death is framed as continuation, never as failure: the prompt says continue, not *try again*.[^expect] The intended result is that the player takes responsibility for the death. They saw it coming and chose to go on.

**What the research says.** The mechanism is well grounded. Losses weigh more than equal gains (Kahneman & Tversky, 1979).[^kt] It also comes with a condition. In a study of permadeath in DayZ, players found it positive *only when the loss felt meaningful* (Carter & Allison, 2017).[^dayz] Felt stakes are not good in themselves. They are good when the player reads the loss as earned.

**What the record can't show.** The death ledger holds 164 clean deaths, all from the author's own playtests. 72% of them are in Green.[^ledger] It records where and to what each death happened. It does not record run length, and it does not record the decision the claim is about: **turning back**. Nothing logs when a player chooses to retreat to the hub rather than go deeper, or at what depth. The threshold is the heart of the claim, and it has no instrument.

**Lifted.** If your game's emotional core is a decision, log the decision, not only its failure. A death ledger measures what went wrong. A retreat log would measure what the player understood.

---

## 8. Gates and budgets: judgment stays human

> Design is specific; AI is general and intent-driven. — the author

The last claim is about production, and it closes the loop with the introduction. If the assistant forgets everything between sessions, a correction given once must be given again. Unless it is written down, it is forgotten. And if a correction is written only as prose, it holds only as long as someone reads it and follows it. The project's answer is to turn the most important rules into checks that run on every build. The designer's work then becomes deciding *what* to check. That is the dull, essential work of gatekeeping. Each check moves a decision from the designer's attention into the build.

**What a gate looks like here.** The production build will not complete if:
- run state could persist anywhere outside the single module allowed to save;
- a data table references an ingredient that doesn't exist;
- something drawn where the player can be hasn't declared, for each kind of space (surface, interior, dungeon, maze, hub), whether it draws there;
- a file grows past its size budget.

These are values stated as executable checks. Software architecture has a name for the pattern: a fitness function, "an objective integrity assessment of some architectural characteristic" (Ford, Parsons & Kua, 2017).[^fitness]

**What the bug log shows: gates work, but only at full scope.** For three recurring bug families, their share of all bug reports fell by half or more once the *final* gate for the family landed:[^gates]

| Family | Share before | Share after |
|---|---|---|
| Drawing leaks between spaces | 9.6% | 3.6% |
| State that survives a reset | 4.9% | 2.1% |
| Broken data references | 4.7% | 1.3% |

Earlier, partial gates did little. The worst month for drawing leaks came *after* two narrower guards were already in place. Almost no later bug was caught by a failing build. Each gate found its batch of bugs on the day it was built, and then kept them from coming back. The escapes since have come through each gate's blind spots:
- one checks that a declaration exists, not that it is correct;
- one covers only certain fields;
- one is a text pattern that misses a newer syntax (bug #603, found while writing this essay).

**Prose rules hold too, until new code arrives.** Families governed only by written rules also declined. One went to zero once its fix pattern was written down. The two that rose, input routing and hub/dungeon parity, are exactly where the autumn's feature work landed. The fair reading: **prose holds ground that isn't changing; gates hold ground that is still being built on.**

**A third of bugs are design questions.** The author's position is that even one bug raises a design question. In a sample of 30 fixed bugs, 10 (33%) ended in a changed rule, mechanic, data shape or interface decision. The other 17 were pure code defects and 3 were borderline.[^design-q] Not every bug is a design question. But a third is enough that asking every time is the right discipline.

**Budgets produce determinism, within limits.** Every orchestrating file has a size budget that only moves down. Going over it triggers a search for something to extract, not a request to raise the number.[^budget] The author's case for this is determinism: *the project has to move decisions along without the designer constantly correcting.* When a budget persists, most placement decisions become obvious. The code goes where there's room, and "where there's room" was decided once. The record supports this, with seams:
- The entry file fell 34% while the game grew.
- There were 5 real budget raises, none after July, though 3 of them give no stated reason.
- The rule itself was loosened twice: a tolerance band so small overages don't force a hunt, and an exemption for data catalogues, which grow with content by nature.

Research on creativity under constraints finds an inverted U: some constraint helps and too much hurts (Acar, Tarakci & van Knippenberg, 2019).[^acar] The two loosenings read as the project finding the top of that curve. We found no published source showing that production budgets make design decisions more consistent. That part of the argument rests on this project's own record.

**Where judgment stays.** The assistant writes glossary entries, logs bugs the moment it sees them, measures, audits and drafts. The author keeps everything that is judgment:
- pillars and names;
- rulings on art;
- the reasoning in architecture decision records, which the assistant may flag as missing but may not write;
- budget raises.[^division]

The division is not modesty about the assistant's abilities. It follows from the author's premise. Design is specific to this game, and a general collaborator's defaults are, by construction, someone else's design.

**Lifted.** Make your most important rules run without you, but only at the full scope of the problem. A partial gate gives false comfort. Keep the judgment of *what* to gate for yourself.

---

## 9. Lifting it out

Each claim is phrased below as a question, because a designer with different values should answer differently, and the question still applies.

1. **Who pays for this, and is what they pay the game or the overhead?** A game about mastery may want heavy intrinsic load. A game about mood may want almost none.
2. **What did you decline this week?** If the answer is nothing, check whether you are cued to subtract at all. The cleanup half needs an audit to start it.
3. **What is your vocabulary's budget?** Glyphs, silhouettes, sound cues, UI icons: each medium has a finite set of distinguishable signs. What do two unrelated things that look alike cost your player?
4. **Who owns this moment?** A cinematic game may decide the designer should own many of them. The question is whether that is a choice or a default.
5. **What is your loop's multiplier, and when do you stop holding content back?**
6. **What category do you want the player to build, and how will you know they built it?**
7. **What decision is your game about, and do you log it?**
8. **Which of your rules are still prose, and is the ground under them still moving?**

---

## Method and limits

- **Who did what.** The claims are the author's, ratified in their own words. The assistant measured them.
- **Sources.** Measurements come from the git history (1,611 commits), the bug log (about 600 entries), the shipped data tables and a death ledger. Research claims are cited to primary sources where we found them, and marked where we found none.
- **No outside players.** No one other than the author has played the game. Every claim about player experience is the author's intent, checked against the author's own playtests.
- **Rough classifiers.** The commit classifier misread 20% of a checked sample. The recipe and string audits were partly done by hand.
- **Spoilers.** Hidden layers are described by function only.

---

## Notes

[^bet]: Project instructions, "Design Philosophy"; evidence record §0, §5.
[^persist]: The one exception is the player's own authored edits to the game ("Canon Edits"), saved by a single module; a build check fails on storage access anywhere else. Evidence record §8.
[^context]: Evidence record §15.
[^cowan]: Cowan, "The magical number 4 in short-term memory," *Behavioral and Brain Sciences* 24(1), 2001; Sweller, "Cognitive load during problem solving," *Cognitive Science* 12(2), 1988. Both test working memory during a task; extending them to recall across sessions is reasonable but untested by them.
[^nwo]: Rosewater, "New World Order," *Making Magic*, 2011.
[^nng]: Whitenton, "Minimize Cognitive Load to Maximize Usability," Nielsen Norman Group, 2013.
[^mental]: `claudedocs/weapon-mental-load.md`; ratified 2026-10-21.
[^passive]: Project instructions, "Critical UI Constraints."
[^cuts]: Validation §2; git classification of player-facing removals, 2026-02-20 to 2026-12-13.
[^adams]: Adams, Converse, Hales & Klotz, "People systematically overlook subtractive changes," *Nature* 592, 2021; Klotz, *Subtract*, 2021.
[^verbose]: Saito et al., "Verbosity Bias in Preference Labeling by Large Language Models," arXiv 2310.10076, 2023; GitClear, "Coding on Copilot," 2024.
[^corrections]: The assistant's stored feedback notes on scope discipline and silence over words. They are kept outside the repository.
[^pipeline]: `dissertation-selection.md`.
[^rat]: Ruling of 2026-08-02; listed as a candidate in `docs/adr/BACKLOG.md`.
[^roster]: Validation §3; computed from `src/data/enemies.js` and the zone spawn tables.
[^xX]: Bug #604, `claudedocs/known-bugs.md`.
[^encoding]: Project instructions, "Character Encoding Rule."
[^tf2]: Mitchell, Francke & Eng, "Illustrative Rendering in Team Fortress 2," NPAR 2007.
[^norman]: Norman, "Affordance, Conventions, and Design," *Interactions* 6(3), 1999.
[^ui]: Project instructions, "Critical UI Constraints."
[^text]: Validation §4.
[^silence]: Author's ruling, 2026-11-03.
[^teach]: Miyamoto & Tezuka, Eurogamer interview, 2015, via Game Developer; Blow on *The Witness*, *Paris Review*.
[^andersen]: Andersen et al., "The Impact of Tutorials on Games of Varying Complexity," CHI 2012.
[^spoilers]: Evidence record §2.
[^blueprince]: Unity, "Why Dogubomb watched over 2,000 hours of gameplay to perfect Blue Prince," 2025.
[^secrets]: Shouldice, "TUNIC: This Was Here the Whole Time," GDC 2023; Beachum, "Sparking Curiosity-Driven Exploration Through Narrative in Outer Wilds," GDC 2021.
[^loop]: Validation §5.
[^chi]: Bug #478.
[^zones]: `claudedocs/zone-cosmology.md`; evidence record §2.1.
[^tell]: Tuning ruling of 2026-11-16, recorded as the reference for any enemy windup.
[^expect]: `claudedocs/player-expectations.md`.
[^kt]: Kahneman & Tversky, "Prospect Theory," *Econometrica* 47(2), 1979.
[^dayz]: Carter & Allison, "Fear, loss and meaningful play: Permadeath in DayZ," *Journal of Gaming & Virtual Worlds* 9(2), 2017.
[^ledger]: `claudedocs/death-ledger.jsonl`; validation §7. Cheat-flagged and unflagged records are excluded.
[^fitness]: Ford, Parsons & Kua, *Building Evolutionary Architectures*, O'Reilly, 2017.
[^gates]: Validation §8; bug-family shares by month against gate landing dates.
[^design-q]: Validation §8.
[^budget]: `tools/arch-budgets.json`; `tools/check-architecture.js`; project instructions, "Code Placement Procedure."
[^acar]: Acar, Tarakci & van Knippenberg, "Creativity and Innovation under Constraints," *Journal of Management* 45(1), 2019.
[^division]: Project instructions, "Ubiquitous Language" and "Architecture Decision Records"; evidence record §15.
