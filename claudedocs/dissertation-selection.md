# Dissertation: Selection Phase

**Status:** selection ratified by the author on 2026-12-13. The validation layer is next.
**Pipeline:** selection (this doc) → validation → first draft.
**Evidence record:** `dissertation-evidence.md` is the inventory the draft will cite. It is not the draft.

Quotes in italics are the author's words from the ratification pass. Each claim ends with the validation it still needs:
- **V-data:** a git, bug-log or data analysis.
- **V-ext:** outside sources.
- **V-play:** a playtest.

---

## Subject and title words

**Subject: memory.** The game's design philosophy also governs how the project manages context. The player and the AI collaborator both lose everything at each reset. What survives does so as knowledge, kept somewhere on purpose.

**Key word: subtraction.** It competes with *memory* for the title, and both stay prominent whatever the editorial choice. *"For AI, addition is easy, subtraction is hard."* The same holds for content: adding is cheap, and what the player must carry is the real cost.

---

## Ratified claims

### 1. Memory is the budget
Every enemy, recipe and mechanic is a recurring charge on the player's memory. This is *customer-experience thinking*: the cost of a feature is paid by the person using it, not by the person building it.
- **Lifted:** find out who pays your memory budget before you add to it.
- **V-data:** classify the reversal ledger as cut, replace or add. Count player-facing recipes and mechanics over time.
- **V-ext:** cognitive-load research in UX and learning.

### 2. Subtraction
Mostly proactive: choosing not to add, which leaves no trace in the record. The visible part is cleaning up what came before, in the enemy ledger (large, ahead) and the weapon inventory (being pared back). It is the collaborator's hardest act. An AI defaults to adding: words, scope, features, explanations. Most of the author's corrections are subtractions.
- **V-data:** what share of the author's corrections and reversals remove something?

### 3. Recognition is the wiring
A grammar of content applies to enemies as much as to recipes: *"why have 5 with recolors vs 100 enemies, because enemies cost memory."* Labels are not needed. Silhouette, and in ASCII's cast the **character** itself, carries player progression. A glyph learned once keeps paying back, and a recolor tells the player "you know this one; it's tougher now."
- **V-data:** the enemy roster. How many distinct glyphs, how many entries, how many variants differ only in color? Also, how many recipes can be derived from the stated rules?

### 4. Silence keeps the player deciding
*"When you speak, the player must stop and process; when you are silent, the player is observing and deciding."* A roadsign is a stop, then process, then decide moment. *"Instructions can be ignored, moments of action cannot."* This is a position against both cinematic games and reading-dense games.
- **Tension, to state honestly:** the planning inbox holds a readable signpost for the crossroads. Under this claim, it is a deliberate *stop* the author chooses to spend. When is a stop worth its cost?
- **V-data:** audit every on-screen string by the moment it interrupts.
- **V-play:** no outside player has played yet; this is the largest gap.

### 5. Secrets, and the loop-first bet
Secrets, like puzzle solves, are personal moments of discovery and progression. The inspiration is Blue Prince: content ambition *"greedy to the point of scope creep madness,"* held in check by keeping the design as light as possible so content can be produced at high volume. **About 50% of development went to getting the loop right while holding content back.** The tension: *the better the loop, the more depth and breadth every later piece of content gets.*
- **V-data:** classify commits as loop or content by month, to test the 50% figure. Inventory secrets by gates against built hints; the χ-blade is the known failure.

### 6. Contrast is communication (an experiment, not a hill)
The color-and-letter meta-puzzle is unproven. Classification invites the player into the designer's mindset: *"here, unlike there, it is like this."* The same idea now drives character, dungeon and room differentiation. It is a large, continuing investment and will be refined through the beta.
- **Treatment:** present it as an open experiment. Do not claim it works.

### 7. Stakes are felt, not read
The push and pull of a good game is felt. In a dungeon there is always a threshold: *"if I continue further, I am now aware of my mortality, of the risk of losing it all."* A game without real loss on death cannot produce that threshold. Fairness is legible but felt more than read, so the player takes responsibility for the result.
- **V-data:** the death ledger (depth at death, with cheat runs filtered out). Is turning back logged anywhere?
- **V-play:** the threshold itself.

### 8. Gates and budgets: judgment stays human
- **Judgment stays human.** *Design is specific; AI is general and intent-driven.* So the designer's main work is the dull work of gatekeeping. Making a rule operational, as a gate that runs without the designer, speeds the work up.
- **Declaration beats enumeration.** Registries where each item declares itself, instead of hand-kept lists.
- **Every bug raises a design question.** Even a single one.
- **Budgets drive decisions.** *Determinism is essential.* The project has to move decisions along without the designer constantly correcting. When the budget mandate persists, most decisions become obvious.
- **V-data:** bug-family recurrence before and after each gate or registry. Budget history: extractions against raises, and whether decisions followed without intervention.
- **V-ext:** game-development practice on budgets and constraints (performance, memory and content budgets; design pillars as filters).

---

## Demoted
- **Glossary and ontology.** Essential, but common practice. It goes to the appendix unless it proves to be a pillar.
- **"Corrections must become checks"** as worded. It is too abstract; its useful part lives in claim 8.
- **"Death must not accuse"** and **"throughput followed guardrails."** Dropped earlier.

---

## Working outline
*Title: Memory / Subtraction, final choice open.*

1. **Memory is the budget.** The thesis, for player and collaborator.
2. **Subtraction.** Why addition is the default, and why cutting is the work.
3. **Recognition is the wiring.** Cast, silhouette, recolor.
4. **Silence and the moment of action.**
5. **Secrets and the loop-first bet.**
6. **Contrast is communication.** The open experiment.
7. **Stakes are felt.**
8. **Gates and budgets.** Judgment stays human; determinism.
9. **Lifting it out.** Each claim as a question a designer with different values would answer differently.

**Appendix:** the evidence record.
