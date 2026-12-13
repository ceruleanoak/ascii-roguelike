# Memory and Subtraction

### What I learned designing a roguelike where the only save file is the player's mind

*First draft, 2026-12-13. The title is not final.*

> **How to read this.** I make eight cases. Each one states a position I hold. It then carries the **burden of proof**: what would have to be true for the position to stand, what in the record meets that burden, and where it falls short. It closes with a **call for attention**: what I think a designer should watch for in their own work, whether or not they share my values. The numbers come from the project's own history, bug log, data and outside research, measured and checked with an AI collaborator. The working files are `dissertation-scaffold.md`, `dissertation-validation.md` and `dissertation-evidence.md`.

---

## Prologue: two readers who forget

My game is a roguelike drawn entirely in text characters, playable in a browser. When you die, you lose everything you earned: items, depth, unlocks. A page refresh does the same. Nothing you earned survives. The one exception is what you author yourself, and that sits outside the run.

What survives is what you learned. You know now that the green `r` steals your coins, that two of the same material make a bigger version of the thing, that the yellow zone rewards waiting for the storm. **The save file is mental.** That sentence was the first rule of the project, and every other rule I've written answers to it.

Halfway through building the game I noticed a second reader with the same problem. I built it with an AI coding assistant, and the assistant also forgets everything at the end of every session. What it knows at the start of the next one is only what we chose to write down: standing instructions, a glossary, a bug log sorted by cause, short notes recording each correction and why I made it.

These turned out to be one problem, not two. **What is worth the cost of being remembered?** Adding to the game costs me an afternoon. Carrying it costs the player every run until they've learned it. A line added to the standing instructions costs me a sentence. It costs the assistant attention at the start of every session, and it misleads once it goes stale. In both cases adding is cheap, carrying is expensive, and the one who adds is not the one who carries.

This essay is about designing from the carrier's side.

---

## Case 1. Memory is the budget

Every enemy, every recipe, every mechanic is a recurring charge on the player's memory. I think of this as customer-experience thinking: the user pays for the feature, not the builder. The question I ask before adding anything is not whether it's good. It is whether it is worth what the player will spend to hold it.

### The burden of proof

For this to stand, memory has to really be scarce, and spending it has to really cost the player something.

The scarcity side is well established. Working memory holds about four chunks at a time (Cowan, 2001). Cognitive load theory makes that limit the main constraint on learning (Sweller, 1988).[^cowan] The closest thing I've found in game design is Magic: The Gathering's "New World Order." Wizards of the Coast saw complexity building up at the most common card rarity and driving new players away, so they budgeted complexity by rarity, on the principle that it can be moved but not removed (Rosewater, 2011).[^nwo]

The research also qualifies my position, and I accept the qualification. Usability research separates *extraneous* load, the effort the interface costs, from *intrinsic* load, the effort that is the task itself (Whitenton, 2013).[^nng] In a game whose progress is knowledge, some memory cost *is* the game. So the claim isn't "spend less memory." It's "spend memory only on the things that are the game."

The clearest place I applied this is the weapon rules I ratified in October.[^mental] I split the player's memory into two stores. A recipe is long-term memory, and an expensive one: you have to hold the recipe, what it's for, and when it's worth making. A run should be spent in short-term memory, reacting to drops and exits and building a plan that lasts one run. That split produced concrete rules:
- Elemental weapons stop at tier 2, because oils and potions already carry elements in the short-term store.
- Guns and poison weapons are the first to be pruned.
- An upgrade that adds an effect should almost never also add damage. One upgrade asks you to remember one thing.

What the record doesn't meet: I've never measured what players actually recall between runs. The position rests on research and on my own judgment, not on a recall test.

### The call for attention

Before you add something, ask who pays for it and whether what they pay is the game or the overhead. A designer making a game about mastery may want heavy intrinsic load. A designer making a game about mood may want almost none. Either way the question applies, and either way the person paying isn't in the room when you decide.

---

## Case 2. Subtraction, and the patience before it

> For AI, addition is easy; subtraction is hard.

If memory is the budget, subtraction is how I keep it. I'll be honest that the record makes this hard to show, and the reason is worth understanding.

### The burden of proof

To show subtraction is my main act, I'd want evidence of things removed. The project history holds about 28 player-facing cuts against about 552 content additions, roughly one to twenty.[^cuts] Taken at face value, that number argues against me.

It measures the wrong half. Most of my subtraction happens before anything is committed. An enemy I decided not to build, a line of dialogue I didn't write, a mechanic the assistant proposed that I declined: none of these leave a trace. The only evidence of that half is the rules that stop additions at the door:
- the weapon rules above;
- *one glyph per enemy family* (Case 3);
- *silence over words* (Case 4);
- the rule that each item's passive effect gets its own one-word indicator. A new passive has to earn a word no other passive uses.[^passive]

Each of these is a filter. What it produces is absence.

The visible half is cleanup, and it comes in bursts. No player-facing cut landed before August. Fifteen of the twenty-eight landed in October, most in a single day's weapon prune.[^cuts] Research explains the shape. Adams et al. (*Nature*, 2021) showed across eight experiments that people overlook subtractive solutions unless something cues them to look.[^adams] Valuing subtraction doesn't exempt you. My cue was an audit: I wrote down what every weapon asked the player to remember, and the cuts followed the writing.

Two cleanups are still ahead. The weapon inventory is being fought back one family at a time. The enemy roster is the larger and more daunting one.

There's a third party here. My collaborator pulls the other way. An AI assistant's default is to add: more words, more scope, more explanation, one more feature while we're in the file. The outside evidence is partial. Language models judging answers prefer longer ones at equal quality (Saito et al., 2023), and code churn rose as AI assistants spread, which is a correlation only (GitClear, 2024).[^verbose] The stronger evidence is my own corrections, so many of which are subtractions:
- "remove X" means remove only X;
- default to no in-game text, and justify every word;
- in design documents, keep my statements and cut the elaboration.

The first version of this essay was an inventory of everything the project had done. I rejected it. What you're reading is what was left after choosing eight cases and dropping the rest.

Subtraction also has a patience to it that the cut count can't show. That belongs to Case 5, where content earns its place or loses it.

### The call for attention

Ask what you declined this week. If the answer is nothing, check whether anything in your process cues you to subtract at all. Refusal can be a habit. Cleanup can't: it needs an audit, a budget or a written cost to start. If you work with an AI collaborator, assume its defaults add, and write your subtractions down as rules it can follow.

---

## Case 3. Recognition is the wiring

> Why have a hundred enemies when five with recolors will do? Enemies cost memory.

In a game drawn in letters, an enemy *is* its glyph. Nothing else carries what the player has learned about it. A glyph learned once pays back on every later run. A glyph confused with another taxes the player's memory, and in a game where death resets everything, it taxes their survival.

### The burden of proof

For this to stand, the game has to keep one glyph per family of enemies, vary the family on some other channel, and avoid unrelated enemies that look alike.

The rule is on record. In August I was offered a new letter for a tougher, poisonous rat. I declined: *"instead of a net new char, better to use existing with a green color. Player needs to associate enemy type with the character, a mild memory reward."*[^rat] That made the convention: **the glyph names the family; color, or size, names the tier.** The Plague Rat draws as an `r` in a sickly green. The Giant Slime is filed under `M` in the data, but the player sees an enormous `o`. Same family, bigger and meaner.[^slime] A player who has learned the slime has already learned half the Giant Slime.

The roster doesn't fully meet the burden yet, for two reasons:
- **It is older than the rule.** Several variants still carry letters of their own, and the cleanup is part of the enemy-ledger work in Case 2.
- **The opposite failure is worse.** In the cyan zone, `x` is the Steam Specter and `X` is the Ice Wraith: unrelated enemies in the same zone that differ only by letter case. I've watched this cost me in play. If you can't reliably recall which enemy this is, the game gets harder for a reason that has nothing to do with skill.[^xX] There are more unrelated upper- and lowercase pairs across the roster, and some enemy glyphs are also ingredient letters.[^roster]

This led me to a position specific to text games: **the character set is a memory budget in its own right.** There are fifty-two letters and a few digits, shared among enemies, ingredients and scenery. We already reserve them by tier: raw ingredients are letters, crafted items are symbols.[^encoding] Every new glyph spends from a fixed pool, and collisions are what overspending costs.

The research supports half of this. Silhouette readability, the idea that a character's outline alone should identify it, is well documented in commercial practice (Mitchell, Francke & Eng, 2007, on Team Fortress 2).[^tf2] Color as a tier marker is another matter. In Norman's terms it is a learned *convention*, not something players perceive untaught (Norman, 1999).[^norman] I found nothing showing that recolors help recognition on their own. So the game has to teach the convention. I think the run does: you meet a glyph you know in a color you don't, and it hits harder. That lesson takes one surprise to learn, and after that it applies everywhere.

### The call for attention

Every medium has a finite vocabulary of distinguishable signs: glyphs, silhouettes, sound cues, icons. That vocabulary is a budget. Spend one unit per family, vary within the family on a second channel, and treat two unrelated things that look alike as a defect, not a style.

---

## Case 4. Silence keeps the player deciding

> When you speak, the player must stop and process. When you are silent, the player is observing and deciding. Instructions can be ignored; moments of action cannot.

My interface doesn't instruct. Popups show glyphs, a cursor and bare labels: no key hints, no explanatory headers. The large text in the middle of the screen belongs to one narrator voice, which mostly answers words the player has typed. I hold this position against two kinds of game I'm critical of: cinematic games that stop play to show you things, and reading-heavy games that stop play to tell you things. The question is **who owns the moment.** A player who is reading isn't deciding, and the guess is where the learning happens.

### The burden of proof

For this to stand, the game must rarely take the moment away, and where it does speak, the player must have chosen to stop.

An audit of every text channel in the game gives me most of that, not all of it.[^text] Seven screens freeze the world, such as the shop and the slot-replacement choice. A few scripted lines briefly lock the player. NPC dialogue doesn't freeze anything: walk four cells away and it closes. That much meets the burden.

But the game isn't wordless, and I won't claim it is. The title, game-over and hub screens show key labels. The Weapons Master speaks in plain how-to sentences, and so do the sayings around the camp. What reconciles this with my position is that **the player walks up to that speech.** A stop you choose is a decision, not an interruption. My planning inbox holds a readable signpost for the central crossroads, with each exit labeled and an arrow. That's allowed under the same principle. It's a stop I'm choosing to offer, and the player chooses to spend it.

The rule binds my collaborator too. In November I cut the narrator's "UNKNOWN SPELL." line and said why: *the assistant wants to fill empty air with words, when silence says more.*[^silence] Feedback now comes from the world first: a flash, a shake, a small `?` over the player. The narrator comes last, if at all.

The design tradition is with me. World 1-1 of Super Mario Bros. teaches through layout (Miyamoto & Tezuka, 2015), and The Witness teaches every rule through its puzzles (Blow).[^teach] The strongest empirical source draws a line I have to respect. In an A/B test with about 45,000 players, tutorials made no measurable difference in simple games but helped in complex ones (Andersen et al., CHI 2012).[^andersen] My game is simple to move in and complex to master. The crafting grid is where silence is most likely to cost more than it gives, and the Weapons Master's plain speech may be the right compromise: instruction that exists but has to be sought.

What I can't meet yet: nobody but me has played the game. This is the largest gap in this whole essay.

### The call for attention

Count interruptions, not words. For each line of text, ask whether the player chose to stop for it. A cinematic designer may decide they should own many moments. The point is to decide it, not to default into it.

---

## Case 5. Secrets must prove themselves, and the loop comes first

> Greedy to the point of scope-creep madness.

That is how I'd describe Blue Prince's ambition for content, and it's my model. Its depth is possible only because each piece of content is light enough to make in volume. Its designer said "the core design of the game never changed from that first week" (Unity, 2025).[^blueprince] Tunic (GDC 2023) and Outer Wilds (GDC 2021) make the same bet: knowledge is the progression, and a secret is a lesson the player gives themselves.[^secrets]

My game's long arc is built of secrets like that. They change what you know rather than what you own. The game has more than one ending, and the one it presents as final isn't the true one. I'll describe the hidden layer only by what it does: it rewards knowledge carried across runs, and items can't buy it.

### The burden of proof

There are two claims here, and each carries its own burden.

**First, the loop came first.** I estimate that about half of development went into getting the core loop right while holding content back, because a better loop gives every later piece of content more depth and breadth. Sorting the project's 1,611 commits into loop work and content work puts loop at 47 to 66% of the total, depending on how you count.[^loop] The timing is sharper than the total. February through July was **89% loop**. From August on, loop and content ran even, month after month. So the bet held in the form that matters: content waited until the loop was stable, then the two moved together.

**Second, content must prove itself before it gets my attention, or my knife.** Some paths through the game exist without a finished hint, or sit behind gates the player has no reason yet to open. One weapon's path stacks several gates with no built hint at all.[^chi] Read as a backlog, that looks like neglect. It isn't. I don't prioritize an idea that hasn't yet given me a reason to. The impetus that would justify finishing it hasn't arrived. Its time will come, and so may its removal, but not yet.

The clearest case is the blue zone. I added it in late May as a secret fifth zone, and it went almost untouched from that day on. I let it stay, as a path, so it could prove its worth. It never did. In October I cut it: four rooms, its templates, its spawn table, and three armors that existed only for it.[^blue] Its intended replacement, a sunken ship off the same pedestal, still hangs over the map. The path to it is clear, and it may still be removed before it's built.

I count this patience as part of subtraction, not the opposite of it. An idea left to prove itself costs almost nothing while it waits. It's a branch, not a commitment. When it fails to arrive, the cut is clean, because nothing was built on top of it.

What I can't meet yet is an audit of every secret against its gates and hints. That's still to do, and it will tell me which ideas are waiting and which are stuck.

### The call for attention

If your content is knowledge, your loop multiplies all of it, so hold content back until the loop earns it. Expect "hold back" to end once the loop is stable. And give unproven ideas a place to wait that costs nothing, so that keeping them and cutting them are both cheap.

---

## Case 6. Contrast is communication: an experiment

> Here, unlike there, it is like this.

Each colored zone comes down to one word and one verb:
- Green is Greed: acquire.
- Yellow is Storm: channel.
- Red is Reaction: react.
- Cyan is Stillness: anticipate.

Each must be readable in its environment, its combat and its puzzles, or it's only a palette.[^zones] Rooms are named by single letters that invite interpretation. I want the player classifying: noticing that this zone is unlike that one, and in doing so starting to think the way I did when I built it.

### The burden of proof

I'm not carrying it yet, and I'm not willing to die on this hill. The color-and-letter puzzle is unproven. It is also a large and continuing investment. The same idea of contrast now drives how I differentiate characters, dungeons and rooms. Beta testing will refine it or retire it.

It belongs in this essay because it is the memory case at the largest scale. A player who knows what a zone *is* needs to remember far less about what's in it, because the word predicts the contents. If the experiment works, a zone's identity is the most efficient memory structure in the game: one word holding dozens of facts.

### The call for attention

Contrast is the cheapest way to teach a category: show what it isn't next to what it is. Whether players actually build the categories is an empirical question, so plan to ask it.

---

## Case 7. Stakes are felt

> If I continue further, I am now aware of my mortality, of the risk of losing it all.

Every dungeon has a threshold: the moment when going deeper means risking the whole run. That threshold exists only if death costs something real. In my game, death costs everything you own and nothing you know.

Fairness here should be legible, but felt more than read. My standard for an enemy's fast attack is about 0.7 seconds of *visible* warning. A hidden pause doesn't count, because a tell only counts if it's on screen.[^tell] Death is framed as continuing, never as failing. I want the player to own the death: they saw it coming, and they chose to go on.

### The burden of proof

The mechanism is well grounded. Losses weigh more than equal gains (Kahneman & Tversky, 1979).[^kt] It also comes with a condition I accept. In a study of permadeath in DayZ, players found it positive *only when the loss felt meaningful* (Carter & Allison, 2017).[^dayz] Stakes aren't good in themselves. They're good when the loss reads as earned.

The record can't yet carry the heart of this case. My death ledger holds 164 clean deaths, all from my own play, 72% of them in Green.[^ledger] It records where each death happened and what caused it. It doesn't record how long the run lasted, and it doesn't record the decision the whole case is about: **turning back.** Nothing logs when a player chooses to return to the hub rather than go deeper, or how deep they were when they chose. I've added both to my feature inbox. Without them, the threshold is something I believe, not something I've measured.

### The call for attention

If your game's emotional core is a decision, log the decision, not only its failure. A death ledger tells you what went wrong. A retreat log would tell you what the player understood.

---

## Case 8. Rules are the game

> Design is specific; AI is general and intent-driven.

There is a lot of talk right now about keeping an AI assistant's instruction files short. For fast, throwaway building that may be right. For design I believe the opposite. **Writing down core ideas and decisions in a way that means something is a sign that the game is arriving.** A game doesn't exist without rules, and its rules are its identity.

Consider *Ocarina of Time*. The original had no jump button. Link jumped on his own at a ledge's edge, and that rule shaped the whole world around him. The 2026 remake added a jump button for players raised on later games.[^oot] Coverage reported that the development team itself was split over it, and players noticed at once and argued about it.[^oot-split] A single rule changed, and people felt the game they knew become a different one. That's what I mean by identity. A design's rules aren't overhead around the game. They *are* the game, and they're exactly what a collaborator who starts every session from zero must be told.

### The burden of proof

For this to stand, written rules should shape the work. The most important ones should hold without me watching. And as the rules firm up, the work should shift from structure to content.

**The rules do hold, at full scope.** My most important rules are checks that run on every build. The build fails if run state could be saved outside the one module that's allowed to save. It fails if a data table names an ingredient that doesn't exist. It fails if something drawn where the player can be hasn't declared, for each kind of space, whether it draws there. It fails if a file grows past its size budget. Software architecture calls these fitness functions (Ford, Parsons & Kua, 2017).[^fitness] For three recurring families of bugs, the family's share of all reports fell by half or more once its *final*, full-scope check landed:[^gates]

| Family | Share before | Share after |
|---|---|---|
| Drawing leaks between spaces | 9.6% | 3.6% |
| State surviving a reset | 4.9% | 2.1% |
| Broken data references | 4.7% | 1.3% |

Partial checks did little. The worst month for drawing leaks came *after* two narrower guards were in place. Rules written only as prose held too, but only where the code wasn't changing. The two prose-only families that grew are exactly where the autumn's feature work landed.

**Bugs carry design questions.** I believe even one bug can raise one. In a sample of thirty fixed bugs, ten ended in a changed rule, mechanic, data shape or interface decision.[^design-q] That's a third, enough that asking every time is the right habit.

**Budgets make decisions predictable.** Every file that coordinates behavior has a size budget that only moves down. Going over it starts a search for something to move out, not a request for more room.[^budget] My case for this is determinism. The project has to keep making decisions without me correcting it at every step, and while a budget holds, most placement decisions become obvious. The coordinating entry file shrank by about a third while the game grew. I loosened the rule twice: a tolerance band so small overages don't force a hunt, and an exemption for data catalogues, which grow with content by nature. Research on creativity under constraint finds an inverted U: some constraint helps, and too much hurts (Acar, Tarakci & van Knippenberg, 2019).[^acar] I read my two loosenings as finding the top of that curve. I found no published source showing that production budgets make design decisions more consistent. That part rests on my own record.

**As the loop firmed, bugs became incidental.** Early bugs were structural. Whole families of them traced back to how the game was put together. Later bugs became incidental: a wrong field, a missed case in one feature, not a flaw in the frame. The families above show that shift. My history shows it from the other side: late-stage work is content, with few structural changes needed. The firmer the loop, the more the work becomes content. The bug log measures it. Each bug is filed either as *confirmed broken* or as *balance or missing piece*. Among bugs filed March through July, 93% were confirmed broken. In August and September it was 70%, and in October and November it was 16%.[^severity]

**Where judgment stays.** My collaborator writes glossary entries, logs bugs the moment it sees them, measures, audits and drafts. I keep everything that is judgment:
- pillars and names;
- rulings on art;
- the reasoning in architecture decisions, which the assistant can flag as missing but not write;
- budget raises.

This isn't modesty about what the assistant can do. It follows from the premise. Design is specific to this game, and a general collaborator's defaults are, by construction, someone else's design.

### The call for attention

Write your rules down as if they were the game, because they are. Make the important ones run without you, at the full scope of the problem: a partial check gives false comfort. Keep the judgment of *what* to check for yourself. And watch your bugs. When they turn from structural to incidental, the loop has arrived, and the work can turn to content.

---

## Epilogue: questions to take with you

I don't expect other designers to share my values. I do think the questions carry over:

1. Who pays for what you're adding, and is it the game they're paying for, or the overhead?
2. What did you decline this week, and what cues you to clean up what's already there?
3. What is your vocabulary's budget, and what do look-alikes cost your player?
4. Who owns this moment, the player or you, and did you choose that?
5. What is your loop's multiplier, and where do unproven ideas wait?
6. What category do you want the player to build, and how will you know they built it?
7. What decision is your game about, and do you record it?
8. Which of your rules are written down, which run on their own, and is the ground under them still moving?

---

## Method and limits

The positions are mine. My AI collaborator measured them against the git history (1,611 commits), the bug log (about 600 entries), the shipped data and a death ledger. Research claims are cited to primary sources where we found them, and flagged where we didn't.

No one other than me has played the game. Every claim about player experience is my intent, checked against my own play. The commit classifier misread a fifth of a checked sample, and the recipe and text audits were partly done by hand. Hidden layers are described by what they do, not by what they are.

---

## Notes

[^cowan]: Cowan, "The magical number 4 in short-term memory," *Behavioral and Brain Sciences* 24(1), 2001; Sweller, "Cognitive load during problem solving," *Cognitive Science* 12(2), 1988. Both test working memory within a task; applying them to recall across sessions is an extension.
[^nwo]: Rosewater, "New World Order," *Making Magic*, 2011.
[^nng]: Whitenton, "Minimize Cognitive Load to Maximize Usability," Nielsen Norman Group, 2013.
[^mental]: `claudedocs/weapon-mental-load.md`; ratified 2026-10-21.
[^passive]: Project instructions (`CLAUDE.md`), "Critical UI Constraints."
[^cuts]: `dissertation-validation.md` §2.
[^adams]: Adams, Converse, Hales & Klotz, "People systematically overlook subtractive changes," *Nature* 592, 2021; Klotz, *Subtract*, 2021.
[^verbose]: Saito et al., "Verbosity Bias in Preference Labeling by Large Language Models," arXiv 2310.10076, 2023; GitClear, "Coding on Copilot," 2024.
[^rat]: Ruling of 2026-08-02; candidate row in `docs/adr/BACKLOG.md`.
[^slime]: `src/rendering/state/ExploreRenderer.js`, the Giant Slime branch: drawn as an enlarged `o`.
[^xX]: Bug #604, `claudedocs/known-bugs.md`.
[^roster]: `dissertation-validation.md` §3. The roster count there reads data keys, not drawn glyphs, so it overstates how many letters the player sees.
[^encoding]: `CLAUDE.md`, "Character Encoding Rule."
[^tf2]: Mitchell, Francke & Eng, "Illustrative Rendering in Team Fortress 2," NPAR 2007.
[^norman]: Norman, "Affordance, Conventions, and Design," *Interactions* 6(3), 1999.
[^text]: `dissertation-validation.md` §4.
[^silence]: Ruling of 2026-11-03.
[^teach]: Miyamoto & Tezuka, Eurogamer interview, 2015, via Game Developer; Blow on *The Witness*, *The Paris Review*.
[^andersen]: Andersen et al., "The Impact of Tutorials on Games of Varying Complexity," CHI 2012.
[^blueprince]: Unity, "Why Dogubomb watched over 2,000 hours of gameplay to perfect Blue Prince," 2025.
[^secrets]: Shouldice, "TUNIC: This Was Here the Whole Time," GDC 2023; Beachum, "Sparking Curiosity-Driven Exploration Through Narrative in Outer Wilds," GDC 2021.
[^loop]: `dissertation-validation.md` §5.
[^chi]: Bug #478.
[^blue]: Added 2026-05-29 (`083ae1b`); retired 2026-10-19 (`8c5ec06`).
[^zones]: `claudedocs/zone-cosmology.md`.
[^tell]: Tuning ruling of 2026-11-16, the reference for every enemy windup.
[^kt]: Kahneman & Tversky, "Prospect Theory," *Econometrica* 47(2), 1979.
[^dayz]: Carter & Allison, "Fear, loss and meaningful play: Permadeath in DayZ," *Journal of Gaming & Virtual Worlds* 9(2), 2017.
[^ledger]: `claudedocs/death-ledger.jsonl`; `dissertation-validation.md` §7. Cheat-flagged and unflagged records are excluded.
[^oot]: GamingBolt, "The Legend of Zelda: Ocarina of Time Remake Added a Jump Button For New Players," 2026; GamesRadar, "The Legend of Zelda: Ocarina of Time remake … adds the jump button players demanded 28 years ago," 2026. One comparison (GameWith) also lists first-person bow aiming as removed; previews describe motion aiming instead. I haven't confirmed the camera change, so the text rests on the jump button alone.
[^oot-split]: Zelda Universe, "The Zelda team was split about jump button controls in the Ocarina of Time remake," 2026-12-01.
[^fitness]: Ford, Parsons & Kua, *Building Evolutionary Architectures*, O'Reilly, 2017.
[^gates]: `dissertation-validation.md` §8.
[^design-q]: `dissertation-validation.md` §8.
[^budget]: `tools/arch-budgets.json`; `tools/check-architecture.js`; `CLAUDE.md`, "Code Placement Procedure."
[^severity]: Severity sections of `claudedocs/known-bugs.md` and `claudedocs/resolved-bugs.md`, by month filed; 449 labeled bugs (about 150 per period). The newest resolved fixes are archived without a section and are excluded, so recent periods are slightly undercounted.
[^acar]: Acar, Tarakci & van Knippenberg, "Creativity and Innovation under Constraints," *Journal of Management* 45(1), 2019.
