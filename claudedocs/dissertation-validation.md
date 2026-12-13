# Dissertation: Validation Layer

**Date:** 2026-12-13.
**Pipeline:** selection (`dissertation-selection.md`) → **validation (this doc)** → first draft.

**Method.** Four independent passes were run against the eight ratified claims:
- the git history (1,611 commits);
- the bug log (596 rows);
- the shipped data (enemies, recipes, on-screen text, death ledger);
- outside literature.

Every number below comes from those passes. The raw reports, scripts and data stay in a local scratch folder and are not in the repo. The methods are summarized here so each number can be reproduced.

**Verdicts:**
- **Holds:** the evidence supports the claim as written.
- **Holds, narrowed:** true in a smaller form than written.
- **No instrument:** nothing in the record can test it yet.

---

## The finding that reframes the draft

**Most of the subtraction can't be seen in the record.** The author practices minimalism *before* the commit: candidate features, enemies and words that were never added leave no trace in git. So the cut-to-add ratio (about 1:20) measures only the visible part, the backlog cut after the fact. It doesn't measure the restraint. *(Author, 2026-12-13.)*

The visible part is the clean-up of content from before minimalism was the rule:
- **The weapon inventory is being pared back slowly.** It is the source of most cuts, including the one-day weapon prune in October, 15 of the 28 cuts.
- **The enemy ledger is the large job still ahead.** 61 entries use 57 glyphs, and only 4 follow the glyph = family convention.
- **Recipe grammar** is in the same position: 17% of recipes follow a written rule.

Outside research explains why the visible part arrives in bursts. Adams et al. (*Nature*, 2021) show that people overlook subtractive changes unless something cues them. An AI collaborator adds to that pull, since it tends toward longer, additive output (Saito et al., 2023; GitClear, 2024).

**Consequence for the draft.**
1. Subtraction works in two places:
   - **proactive**, as choosing not to add. Git can't see this, so it rests on the author's account and on the rules that encode it (the mental-load weapon rules, glyph = family, silence over words);
   - **reactive**, as cutting what's already there. This is cued by audits and slow, and the record shows it.
2. The enemy ledger and the weapon inventory are where the draft shows the reactive work, both what's done and what's left.

---

## Claim by claim

### 1. Memory is the budget: **Holds (external); unmeasured in-game**
- **Outside sources:** working-memory limits of about 4 chunks (Cowan, 2001), cognitive load theory (Sweller, 1988), and NN/g on extraneous load. Magic: The Gathering's "New World Order" treats complexity as a budget spread across rarities. That is the closest published practice to "customer-experience thinking" applied to game rules.
- **Qualifier:** NN/g separates *extraneous* load (waste) from *intrinsic* load (the challenge itself). Not every cost should be cut; some memory load *is* the game. The draft should say which is which.
- **Gap:** there is no recall measurement. A cross-run recall test would be the instrument.

### 2. Subtraction: **Holds; mostly invisible to measurement**
- **Proactive (choosing not to add):** not measurable from git. The evidence is the rules that block addition: the mental-load weapon rules, glyph = family, silence over words. Stated by the author.
- **Reactive (cutting what exists):**
  - About 28 player-facing cuts (net −2,444 / +658 source lines) against about 552 content additions.
  - None before August. October had 15 (the weapon prune and the blue-zone retirement).
  - Still to do: the enemy ledger (large) and the weapon inventory (in progress).
- **Rewrite:** restraint is the main act and leaves no trace. Cleaning up the backlog is the visible, cued and slow part.

### 3. Recognition is the wiring: **Holds as a decision; the roster predates it**
- **The decision.** On 2026-08-02 the author made it a convention: **glyph = family, color = tier.** When the author was offered a new letter for a tougher Rat, they declined: "instead of a net new char, better to use existing with a green color. Player needs to associate enemy type with the character, a mild memory reward." `displayChar` exists to support it. This was a major enemy-design decision. It is a pure-roguelike call: a full reset means the glyph is the only thing the player carries between runs.
- **Author's observation (playtest).** A player who can't reliably recall which enemy a glyph is carries more memory load and faces a harder game. So glyph confusion is a difficulty cost, not just cosmetic.
- **What the roster measures** is how much of it is older than the convention, not a failure of the claim:
  - 61 entries use 57 data keys. Only 4 follow the convention through `displayChar` (Plague Rat, Maze Rat, Fire Bat, Mire Toad).
  - **Correction (author, 2026-12-13):** the data count misses glyphs swapped when drawn. The Giant Slime is keyed `M` but drawn as a huge `o` (`ExploreRenderer.js`, the `splitOnDamage` branch), so it already follows the convention, with size as the tier channel. The author says the Goblin Brute is the same; in the current renderer it is drawn as `B` at 1.8× size (line ~990), so whether it shows as `G` needs checking in-game. The data-only count overstates the letters a player sees.
  - Same-family variants that may still have their own letters: Duelist `d` → Frozen Duelist `D`. These are candidates to fold back into the family glyph.
  - **The opposite failure is worse:** unrelated enemies that look alike. In cyan, **`x` Steam Specter and `X` Ice Wraith** share a zone and differ only by letter case. The author calls this "legitimately a problem" (logged as bug #604). There are 22 unrelated lower/upper-case pairs in all (t Tortoise / T Troll …). Separately, 24 enemy glyphs are also ingredient letters and 15 are also background-object glyphs.
- **The insight this exposes:** ASCII's cast is *itself* a hard memory budget. The convention spends it well: one letter per family. Collisions are the cost of overspending it.
- **Outside sources:** silhouette readability holds up (Valve TF2, 2007/2008). Norman (1999) would classify color-as-tier as a *learned convention*, so the game has to teach it. The draft should say the run teaches it: the same glyph, met again in a new color, hits harder.
- **Beta action:** sweep the roster against the convention. Fold variants into their family glyph and split case-pairs that share a zone (starting with x/X).

### 4. Silence keeps the player deciding: **Holds, narrowed**
- **Few forced stops:** 7 modals that freeze the world, plus Scripted Event lines that lock the player. NPC dialogue does not freeze the world (walk away and it closes). Narrator text is almost entirely answers to words the player typed.
- **Instructive text exists**, mostly in two places:
  - key labels on the title, game-over, REST and HUD screens;
  - **opt-in** NPC speech: every Weapons Master line is a how-to, and so are camp sayings.
- **Consistent with the author's framing:** speech the player chooses to stop for is a decision, not an interruption. The planned signpost is the same kind of deliberate, opt-in stop.
- **Rewrite:** "silence" means **the game does not take the moment from the player**, not that the game has no words.
- **Boundary from outside:** in a 45,000-player A/B test, tutorials made no difference in simple games but helped in complex ones (Andersen et al., CHI 2012). The draft must say where this game sits on that line. The crafting grid is the likely exception.
- **Gap:** no outside player has played yet.

### 5. Secrets and the loop-first bet: **Holds, narrowed in time**
- **Overall share:** loop work is 47–66% of the effort, depending on the measure. Commit counts give 55% (about 60% after hand-correction); source churn gives 66%. The automatic sorter misclassified 20% of a 50-commit sample and leans toward calling commits content.
- **Holding content back is real, and early:** February–July were 89% loop. From August on, loop and content ran about 50/50 every month.
- **Outside sources:** the Blue Prince designer said "the core design of the game never changed from that first week" (Unity, 2025). The Tunic (GDC 2023) and Outer Wilds (GDC 2021) talks treat knowledge as progression.
- **Rewrite:** the loop came first and held content back until it was stable. After that, the two advanced together.
- **Secrets audit (still to do):** the χ-blade is the known case of stacked gates with an unbuilt hint (bug #478).

### 6. Contrast is communication: **Experiment (not tested, by design)**
Presented as open. Classification is a large continuing investment that the beta will refine.

### 7. Stakes are felt: **No instrument**
- **Ledger:** 164 clean deaths, all from the author's own playtests. 72% of deaths are in Green. Run length and turning back are **not recorded**, so the mortality threshold ("if I continue further…") cannot be observed.
- **Outside sources:** loss aversion (Kahneman & Tversky, 1979) gives the mechanism. In DayZ, permadeath felt *positive only when the loss felt meaningful* (Carter & Allison, 2017). That qualifies the claim: stakes are felt, but whether feeling them is good depends on whether the loss reads as earned.
- **Instrument to add:** a retreat event in the ledger (depth and zone when the player chooses to return to REST). This would be the first measurement of the threshold.

### 8. Gates, budgets and human judgment: **Holds, narrowed**
- **Gates work once they cover the whole family:**

  | Family | Before | After its *final* gate |
  |---|---|---|
  | layer leak | 9.6% of reports | 3.6% |
  | reset | 4.9% | 2.1% |
  | data | 4.7% | 1.3% |

  Earlier, partial gates did little. The worst layer-leak month came *after* two guards were already in place.
- **Gates rarely catch later work:** each check found its batch of bugs on the day it was built, then held them. Escapes came through blind spots:
  - the frame gate checks that a declaration exists, not that it is correct;
  - the reset registry only covers `game.*`/`player.*`;
  - the layer guard is a regex that misses `?.`. That gap is now logged as bug #603, with 30 reads passing.
- **Prose rules also work, until new code arrives.** Key-object bugs went to zero once their fix pattern was written down. Clock and damage-number bugs fell too. The two prose families that rose (input routing, rest-parity) are where the October–November feature work landed.
- **Rewrite:** prose holds stable ground; gates hold ground that is still being built on.
- **Every bug raises a design question: narrowed.** 10 of 30 sampled bugs (33%) changed a rule, mechanic, data shape or UI decision. Rewrite: about a third of bugs carry a design question, so the discipline is to ask every time.
- **Budgets give determinism: holds, with seams.**
  - There were 5 real budget raises, none after July, and 3 of them give no reason.
  - Of 58 budget decreases, about half were deliberate extractions and half were locking in incidental shrinkage.
  - The rule itself was loosened twice: the tolerance band and the library exemption.
  - main.js went from 254,761 to 168,286 characters (−34%).
- **Outside sources:** architectural fitness functions (Ford, Parsons & Kua, 2017) are the published form of "gates encode values". Research on constraints and creativity finds an **inverted U**: some constraint helps, too much hurts (Acar et al., 2019). That matches the two loosenings: the budget was tuned back down from the point where it hurt.
- **No source found:** whether production budgets make design decisions more consistent. The draft argues this from the project's own record only.

---

## Side findings (fixed or logged in this pass)
- **Bug #603 logged:** the layer guard misses optional chaining.
- **Recipe slot order:** the lookup *can* give two items per pair, but **0 of 219 recipes use it**. The examples in the record were stale and have been corrected.
- **Elements outside the gem rule:** 12 elemental results come from non-gem recipes (Flame Sword, Ice Axe, …). These are candidates for the grammar rule (R1) or for a cut.

---

## What the first draft can now claim

| Claim | Draft treatment |
|---|---|
| Memory is the budget | **Thesis.** Externally grounded. Separate intrinsic from extraneous load. |
| Subtraction | **Proactive restraint (invisible) plus reactive clean-up (enemy ledger, weapons).** Visible cuts arrive when an audit cues them. |
| Recognition | **Glyph = family, color = tier** (ratified 2026-08-02). ASCII's cast is a hard memory budget. Pre-convention variants and same-zone case-pairs (x/X) are the beta sweep. |
| Silence | **Don't take the moment.** Opt-in stops are decisions. Name the complexity boundary. |
| Loop first | **True early (89%), then co-equal.** The Blue Prince parallel holds. |
| Contrast | **Open experiment.** |
| Stakes | **Mechanism grounded, threshold unmeasured.** Propose the instrument. |
| Gates and budgets | **Full-scope gates hold growing ground; prose holds stable ground.** A third of bugs are design questions. Budgets give determinism within the inverted U. |

**Before drafting, the author needs to decide:**
1. Whether the draft proposes beta actions (roster subtraction, the R1 sweep, the retreat instrument), or only describes.
