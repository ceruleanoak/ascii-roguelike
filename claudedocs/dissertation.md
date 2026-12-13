# Memory and Subtraction

### What I learned designing a roguelike where the only save file is the player's mind

*First draft, 2026-12-13. The title is not final.*

---

## Two readers who forget

My game is a roguelike drawn entirely in text characters, playable in a browser. When you die, you lose everything you earned: items, depth, unlocks. A page refresh does the same. What survives is what you learned. You know now that the green `r` steals your coins, that two of the same material make a bigger version of the thing, that the yellow zone rewards waiting for the storm. The save file is mental. That was the first rule I wrote, and every rule since answers to it.

Halfway through I noticed I was designing for a second reader with the same problem. I built the game with an AI coding assistant, and it forgets everything at the end of every session. What it knows the next morning is only what we chose to write down: standing instructions, a glossary, a bug log sorted by cause, short notes recording each time I corrected it and why.

I've come to think these are one problem. A new enemy costs me an afternoon to make. It costs the player every run until they've learned it. A new line in the assistant's instructions costs me a sentence to write. It costs the assistant attention at the start of every session, and it misleads once it goes stale. In both cases adding is cheap and carrying is expensive, and the one who adds is never the one who carries. Everything below is an attempt to design from the carrier's side: first for the player, then for the collaborator, and finally for the game itself, whose rules turn out to be the thing most worth carrying.

One limit hangs over the first half, so I'll state it once and plainly. No one but me has played this game. Everything I say about what players experience is what I intend and what I've seen in my own play. The second half, about the collaborator and the rules, rests on records I can count: 1,611 commits, about 600 logged bugs, and the shipped data. Where the two halves differ in how sure I can be, I'll say so.

---

## Memory is what the player pays with

I treat every enemy, recipe and mechanic as a recurring charge on the player's memory. The question I put to a new idea is whether it's worth what the player will spend to hold it, which is a harder question than whether it's good.

That's only worth asking if memory is really scarce, and it is. Working memory holds about four chunks at a time (Cowan, 2001), and cognitive load theory makes that limit the main constraint on learning (Sweller, 1988).[^cowan] The nearest precedent in game design is Magic: The Gathering's "New World Order." Wizards of the Coast saw complexity piling up at the most common card rarity and driving new players away. They started budgeting complexity by rarity, on the principle that it can be moved but not removed (Rosewater, 2011).[^nwo]

The research also corrected me. Usability researchers separate the effort an interface costs from the effort that *is* the task (Whitenton, 2013).[^nng] In a game whose progress is knowledge, a great deal of memory cost is exactly what the player came for. The aim became narrower: the player should carry what is the game and none of the overhead.

That distinction did real work in October, when I finally wrote rules for weapons.[^mental] I realized the player keeps two stores. A recipe lives in long-term memory, where it's expensive: you hold the recipe, what it makes, and when it's worth making. A single run should be played out of short-term memory, reacting to what drops and which exits appear, building a plan that dies with you. Elements already live in the short-term store, in oils and potions you find on the way, so elemental weapons now stop at their second tier. Guns and poison weapons went first in the pruning, because they asked for recipes without giving a run anything the short-term store couldn't. And an upgrade that adds an effect almost never adds damage as well, so that each upgrade asks you to remember one thing.

Those rules now sit in notes the assistant loads every session. Every proposal it makes is checked against them, because otherwise it would propose, cheerfully and every session, exactly the weapons the rules exist to prevent. The player carries the weapons. The collaborator carries the reasons there aren't more of them.

---

## A letter is a memory

In a game drawn in letters, an enemy *is* its glyph. Nothing else carries what you've learned about it. A glyph learned once pays you back on every later run, and a glyph confused with another taxes you on every later run. When death resets everything, that tax is paid in survival.

So I hold the game to one glyph per family. In August I was offered a new letter for a tougher, poisonous rat, and I turned it down: *"instead of a net new char, better to use existing with a green color. Player needs to associate enemy type with the character, a mild memory reward."*[^rat] From then on, the glyph names the family and color or size names the tier. The Plague Rat is an `r` in a sickly green. The Giant Slime is drawn as an enormous `o`.[^slime] Whoever has learned the slime has already learned half of the Giant Slime. The rule went into the notes the assistant loads every session. An assistant asked for a tougher variant reaches for a fresh letter as readily as I once did, and it won't remember the rat.

The roster doesn't live up to the rule yet, mostly because it is older than the rule. The Goblin Brute should be a big `G` and is still drawn as a `B` of its own, and a few other variants still carry their own letters. The worse failure goes the other way. In the cyan zone, `x` is the Steam Specter and `X` is the Ice Wraith. They are unrelated enemies in the same zone, and only letter case tells them apart. I've watched that cost me in play. When you can't reliably recall which enemy is in front of you, the game gets harder for a reason that has nothing to do with skill.[^xX] There are more pairs like it across the roster, and some enemy glyphs are also the letters of ingredients.[^roster]

That collision taught me something I hadn't said before. In a text game, the character set is a memory budget in its own right. Fifty-two letters and a handful of digits are shared among enemies, ingredients and scenery, and the project already rations them: raw ingredients get letters, crafted items get symbols.[^encoding] Every new glyph spends from a pool that can't grow. Color as a tier marker is a learned convention, not something seen untaught,[^norman] so the game has to teach it. I believe the run does: you meet a glyph you know in a color you don't, it hits harder, and one surprise carries over to every family.

The same budget applies at the scale of a whole zone. Each colored zone comes down to one word and one verb. Green is Greed and you acquire. Yellow is Storm and you channel. Red is Reaction and you react. Cyan is Stillness and you anticipate.[^zones] If a player learns what a zone *is*, one word predicts dozens of things about what's in it, and that is the most efficient memory structure the game could offer. Whether players actually build that category is the least proven idea here, and the one I've invested the most in, since the same contrast now separates characters, dungeons and rooms. Beta testing will tell me whether it earns that investment.

---

## Silence is where the player decides

> When you speak, the player must stop and process. When you are silent, the player is observing and deciding. Instructions can be ignored; moments of action cannot.
>
> — from my design notes

My interface doesn't instruct. Popups show glyphs, a cursor and bare labels, with no key hints and no explanatory headers. The large text in the middle of the screen belongs to a single narrator voice, which mostly answers words the player has typed. I'm critical of games that stop play to show you things and of games that stop play to tell you things, and my reason is the same for both. A player who is reading isn't deciding, and the guess is where the learning happens.

When we audited every text channel, the game turned out to be far from wordless.[^text] The title, game-over and hub screens show key labels. The Weapons Master speaks in plain how-to sentences, and so do sayings around the camp. Seven screens, such as the shop, freeze the world while they're open. What the audit did show is that almost everywhere the game speaks, the player walked up to it. NPC dialogue freezes nothing, and stepping four cells away closes it. So the real rule is about who chooses the stop. It's why a readable signpost at the central crossroads, labeling each exit, can sit in my planning inbox without breaking anything.

Silence is also the rule my collaborator breaks most naturally. Its popups tended to arrive with a helpful hint line at the bottom, and its proposals for the player arrived explained. The project's instructions now name a reference popup with no words but its labels, and new ones are measured against it. The player never sees that rule, and benefits from it on every screen.

The game's silence follows a long line of wordless teaching, from World 1-1 of *Super Mario Bros.* to *The Witness*,[^teach] but the study I trust most sets a limit on it. In an A/B test with about 45,000 players, tutorials made no measurable difference in simple games and helped in complex ones (Andersen et al., CHI 2012).[^andersen] My game is simple to move through and complex to master. The crafting grid is where silence is most likely to cost more than it gives, and the Weapons Master's plain speech, instruction you have to go looking for, may be the right compromise there.

---

## Where memory pays

All that carrying has to pay off somewhere, and I built every dungeon around the place it does. Somewhere in each dungeon, going deeper starts to mean risking the whole run, and you feel it: *if I continue further, I am now aware of my mortality, of the risk of losing it all.* Death costs everything you own and nothing you know, so at that threshold the only thing you can stake your choice on is what you remember. Do you know this glyph? Have you seen this room's trick before? Is what you're carrying worth the walk back? Turning back is the moment the player's memory is spent, and the one where I'd learn whether it was worth carrying.

For that choice to mean anything, the loss has to read as earned. Permadeath players studied in *DayZ* valued it only when the loss felt meaningful,[^dayz] and I don't think a death you couldn't see coming ever does. My standard for an enemy's fastest attack is about 0.7 seconds of visible warning, and a hidden pause doesn't count toward it.[^tell]

My death ledger, all 164 clean deaths of it and every one mine, records none of this.[^ledger] It holds where each death happened and what caused it. It doesn't hold how long the run lasted, and nothing at all logs the player who walked back to the hub, or how deep they were when they did. I've put run length and delve depth into my feature inbox. Until they exist, the one moment the whole design spends itself on goes unrecorded.

---

## Nothing is cut until it fails to arrive

I'd describe the content ambition of *Blue Prince* as greedy to the point of scope-creep madness, and it's my model. Its depth is possible because each piece of content is light enough to make in volume, and its designer said the core design "never changed from that first week" (Unity, 2025).[^blueprince] *Tunic* and *Outer Wilds* make the same bet: knowledge is the progression, and a secret is a lesson players give themselves.[^secrets] My game's long arc is built of secrets like that. The ending the game presents as final isn't the true one. I'll only say of the hidden layer that it rewards knowledge carried across runs, and nothing you can hold in an inventory buys it.

A bet like that pays only if the loop underneath is right, because a better loop gives every later secret more room. So I held content back. When the project's commits are sorted into loop work and content work, loop comes to between 47 and 66% overall, depending on how borderline cases are counted.[^loop] The timing matters more than the total. February through July was 89% loop. From August on the two ran even, month after month. Content waited until the loop could bear it, and then it came.

Waiting is also how I subtract. Some paths through the game have no finished hint, or sit behind gates the player has no reason yet to open; one weapon's path stacks several gates and gives no hint at all.[^chi] I don't prioritize an idea until it gives me a reason to, and I don't cut it until it has had time to give one. The blue zone is the clearest case. I added it in late May as a secret fifth zone and then left it almost untouched, a path waiting to prove its worth. It never did, and in October I cut it: four rooms, their templates, a spawn table, and three armors that existed only for it.[^blue] The sunken ship meant to replace it still hangs over the map. The way to it is clear, and it may be cut too before it's built. An idea left waiting costs almost nothing, and when it fails to arrive the cut is clean, because nothing was built on top of it.

This is why the project's history makes me look like a poor subtractor. It records about 28 cuts a player would notice, against about 552 additions of content.[^cuts] Most of my subtraction happens before anything is written, and leaves no commit behind. An enemy I decided against was never a file. What the history does show is the rules that stop additions at the door. These include the weapon rules, the one-glyph rule, silence, and a requirement that every item's passive effect announce itself with a word no other passive uses.[^passive] What those filters produce is absence, which can't be counted.

The cuts I *can* count came in bursts. Nothing a player would notice was cut before August, and fifteen of the twenty-eight landed in October, most of them in one day.[^cuts] Adams and colleagues found across eight experiments that people overlook subtractive solutions unless something prompts them to look (*Nature*, 2021).[^adams] Valuing subtraction didn't exempt me. The October cuts followed an audit, in which I wrote down what every weapon asked the player to remember. The enemy roster is next, and it's larger.

---

## The collaborator adds

> For AI, addition is easy; subtraction is hard.

Everything so far has been about the player as the one who carries. The same arithmetic applies to the assistant I built the game with, except that it is also the one who adds, and the pull of its defaults runs the wrong way.

An AI assistant's default is to add: more words, more scope, one more feature while we're in the file. The published evidence is suggestive. Language models judging answers prefer longer ones at equal quality (Saito et al., 2023), and code churn rose as AI assistants spread, though that's only a correlation (GitClear, 2024).[^verbose] My own record is more direct. So many of my standing corrections to the assistant are subtractions: remove only what I asked to remove; default to no in-game text; in design documents, keep my statements and cut the elaboration. In November I cut the narrator's "UNKNOWN SPELL." line because the assistant had filled empty air with words where silence said more.[^silence] Feedback now comes from the world first, as a flash, a shake or a small `?` over the player's head, and the narrator comes last if at all. The first version of this essay was an inventory of everything the project had done, and I threw it out for the same reason.

So the collaborator has to be told what to leave out, and it can only be told in writing, because it will forget by morning. That's where I part company with much of the current advice about working with AI.

---

## Rules are the game

My impression of the current conversation about working with AI is that it favors keeping an assistant's instruction files short. For fast, throwaway building that may be right. Design is specific and an AI is general, so for design I believe the opposite. When the core ideas and decisions of a game get written down in a way that means something, the game is arriving. A game doesn't exist without rules, and its rules are its identity.

*Ocarina of Time* had no jump button. Link jumped on his own at a ledge's edge, and that rule shaped the world built around him. The 2026 remake added a jump button for players raised on later games.[^oot] By one report the development team itself was split over it,[^oot-split] and players noticed at once and argued about it. One rule changed, and people felt the game they knew turn into a different game. Rules of that weight are exactly what a collaborator who starts every session from nothing has to be told.

Writing a rule down still leaves someone to remember to apply it, and both my readers forget. The rules that matter most were moved off memory entirely: they run as checks on every build, so neither I nor the assistant has to recall them for them to hold. The build fails if run state could be saved anywhere but the one module allowed to save, if a data table names an ingredient that doesn't exist, if something drawn where the player can be hasn't declared which kinds of space it draws in, or if a file grows past its size budget. Software architecture calls these fitness functions (Ford, Parsons and Kua, 2017).[^fitness] For three recurring families of bugs, each family's share of all reports fell by half or more once its final, full-scope check landed:[^gates]

| Family | Share before | Share after |
|---|---|---|
| Drawing leaks between spaces | 9.6% | 3.6% |
| State surviving a reset | 4.9% | 2.1% |
| Broken data references | 4.7% | 1.3% |

What I didn't expect was how much scope mattered. The worst month for drawing leaks came after two narrower guards were already in place. Rules that lived only in prose held as well, but only where the code underneath wasn't moving, and the two prose-only families that grew are exactly where the autumn's feature work landed.

Budgets did something subtler. Every file that coordinates behavior has a size budget that only goes down, and going over starts a search for something to move out instead of a request for more room.[^budget] The project has to keep making decisions without me correcting it at every step, and while a budget holds, most decisions about where code belongs become obvious. The central coordinating file shrank by about a third while the game grew. I loosened the rule twice, once with a small tolerance and once by exempting data catalogues, which grow with content by nature. Research on creativity under constraint finds an inverted U, where some constraint helps and too much hurts (Acar, Tarakci and van Knippenberg, 2019).[^acar] I read those two loosenings as finding the top of the curve. I found no published work showing that budgets make design decisions more consistent, so that part rests on my record alone.

The evidence I find most persuasive is that the bugs changed character. The bug log files each report as either *confirmed broken* or *balance or missing piece*:

| Bugs filed | Share confirmed broken |
|---|---|
| March–July | 93% |
| August–September | 70% |
| October–November | 16% |

About 150 labeled reports fall in each period.[^severity] Early bugs were structural, and whole families of them traced back to how the game was put together. Late bugs are incidental: a wrong value, a case one feature missed. Any maturing project would show some of this shift, and I can't separate how much is ordinary aging. What I can point to is timing. The families fell when their checks landed rather than gradually, and the families with no check grew exactly where new work went. That's the pattern you'd expect if the rules were doing the work and not the calendar. The firmer the loop became, the more the work became content, with few structural changes needed. Bugs still raise design questions. In a sample of thirty fixed bugs, ten ended in a changed rule, mechanic or interface decision,[^design-q] so I still ask the question every time.

What I keep for myself is judgment. My collaborator keeps the glossary, logs bugs the moment it sees them, and did the measuring behind this essay. I keep the pillars and the names, rulings on art, the reasoning behind architecture decisions, and every raise of a budget. Design is specific to this game, and a general collaborator's defaults are, by construction, someone else's design.

---

## The one who carries

The check that fails the build when run state leaks is a rule neither of my readers has to remember. The assistant can forget it every night and the player will never learn it exists, and it holds anyway. That is the furthest subtraction goes: the rule stays and the memory it would have cost is gone. Everything else in this essay is a weaker version of the same move, taking what someone would have had to carry and either cutting it or making the game carry it instead.

What's left, after that, is the part only the player can carry, and that part I haven't tested. Someone who isn't me has to stand at a dungeon's threshold, remember enough to choose, and turn back.

---

## Sources

Measurements come from the git history, the bug log, the shipped data and the death ledger; the commit classifier misread a fifth of a checked sample. The working files are `dissertation-scaffold.md`, `dissertation-validation.md` and `dissertation-evidence.md`.

---

## Notes

[^cowan]: Cowan, "The magical number 4 in short-term memory," *Behavioral and Brain Sciences* 24(1), 2001; Sweller, "Cognitive load during problem solving," *Cognitive Science* 12(2), 1988. Both study working memory within a task; applying them to recall across sessions is an extension.
[^nwo]: Rosewater, "New World Order," *Making Magic*, 2011.
[^nng]: Whitenton, "Minimize Cognitive Load to Maximize Usability," Nielsen Norman Group, 2013.
[^mental]: `claudedocs/weapon-mental-load.md`; ratified 2026-10-21.
[^rat]: Ruling of 2026-08-02; candidate row in `docs/adr/BACKLOG.md`.
[^slime]: `src/rendering/state/ExploreRenderer.js`, the Giant Slime branch: its data key is `M`; it is drawn as an enlarged `o`.
[^xX]: Bug #604, `claudedocs/known-bugs.md`.
[^roster]: `dissertation-validation.md`, claim 3. That roster count reads data keys rather than drawn glyphs, so it somewhat overstates the letters a player sees.
[^encoding]: `CLAUDE.md`, "Character Encoding Rule."
[^norman]: Norman, "Affordance, Conventions, and Design," *Interactions* 6(3), 1999.
[^zones]: `claudedocs/zone-cosmology.md`.
[^text]: `dissertation-validation.md`, claim 4.
[^teach]: Miyamoto & Tezuka, Eurogamer interview, 2015, via Game Developer; Blow on *The Witness*, *The Paris Review*.
[^andersen]: Andersen et al., "The Impact of Tutorials on Games of Varying Complexity," CHI 2012.
[^ledger]: `claudedocs/death-ledger.jsonl`; `dissertation-validation.md`, claim 7. Cheat-flagged and unflagged records are excluded.
[^dayz]: Carter & Allison, "Fear, loss and meaningful play: Permadeath in DayZ," *Journal of Gaming & Virtual Worlds* 9(2), 2017.
[^tell]: Tuning ruling of 2026-11-16, the reference for every enemy windup.
[^blueprince]: Unity, "Why Dogubomb watched over 2,000 hours of gameplay to perfect Blue Prince," 2025.
[^secrets]: Shouldice, "TUNIC: This Was Here the Whole Time," GDC 2023; Beachum, "Sparking Curiosity-Driven Exploration Through Narrative in Outer Wilds," GDC 2021.
[^loop]: `dissertation-validation.md`, claim 5.
[^chi]: Bug #478.
[^blue]: Added 2026-05-29 (`083ae1b`); retired 2026-10-19 (`8c5ec06`).
[^cuts]: `dissertation-validation.md`, claim 2.
[^passive]: Project instructions (`CLAUDE.md`), "Critical UI Constraints."
[^adams]: Adams, Converse, Hales & Klotz, "People systematically overlook subtractive changes," *Nature* 592, 2021; Klotz, *Subtract*, 2021.
[^verbose]: Saito et al., "Verbosity Bias in Preference Labeling by Large Language Models," arXiv 2310.10076, 2023; GitClear, "Coding on Copilot," 2024.
[^silence]: Ruling of 2026-11-03.
[^oot]: GamingBolt, "The Legend of Zelda: Ocarina of Time Remake Added a Jump Button For New Players," 2026; GamesRadar, "The Legend of Zelda: Ocarina of Time remake … adds the jump button players demanded 28 years ago," 2026. One comparison (GameWith) also lists first-person bow aiming as removed, while previews describe motion aiming; I couldn't confirm the camera change, so the text rests on the jump button.
[^oot-split]: Zelda Universe, "The Zelda team was split about jump button controls in the Ocarina of Time remake," 2026-12-01.
[^fitness]: Ford, Parsons & Kua, *Building Evolutionary Architectures*, O'Reilly, 2017.
[^gates]: `dissertation-validation.md`, claim 8.
[^budget]: `tools/arch-budgets.json`; `tools/check-architecture.js`; `CLAUDE.md`, "Code Placement Procedure."
[^acar]: Acar, Tarakci & van Knippenberg, "Creativity and Innovation under Constraints," *Journal of Management* 45(1), 2019.
[^severity]: Severity sections of `claudedocs/known-bugs.md` and `claudedocs/resolved-bugs.md`, by month filed; 449 labeled bugs. The newest resolved fixes are archived without a section and are excluded.
[^design-q]: `dissertation-validation.md`, claim 8.
