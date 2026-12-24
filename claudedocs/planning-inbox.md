# Planning Inbox

Work too large or too design-heavy for the feature/bug inboxes: each entry needs **its own session and plan** (plan mode, design questions, possibly an ADR) before any code is written. Loaded into context every session via `CLAUDE.md`. Entries are sorted by whether they ship in 1.0; the full 1.0 list, bugs included, is `claudedocs/open-beta-scope.md`.

**This is a work queue, not a ledger.** The moment an entry gets its planning session, delete its line here; the plan, design doc, or ADR becomes the durable record. One item per line, plain text.

## In scope for 1.0

In dependency order. Ratified by the user 2026-12-24.

Dungeon Bosses: every zone's Dungeon is feature complete with its own Pyramid/boss pair, on the Greed/CHARITY model. The rule: a Pyramid holds 3 hidden quests or mechanics that teach the antithesis of the battle below it, and every battle poses a challenge that tests it. The secret word a solved Pyramid writes on its floor has its own job (user, 2026-12-24): "The secret word is meant to point towards the pure ending, which is using 3 items that represent the antithesis of the three room pyramid." All of them should point towards purity (zone-cosmology.md "The pure three"). JUDGMENT, TRUTH and PURPOSE are written outright, in the cipher; Red writes JUDGMENT, Cyan TRUTH, Yellow PURPOSE, Green CHARITY. To design: Gray's word, if any, and per zone (Yellow, Red, Cyan, Gray) the 3 quests, the boss, the challenge. Items still missing: Yellow's Conductor's Rod, Cyan's Haunted Clock and Prayer Beads, Gray's Help. Start from legend-of-three.md and the template in dungeon-boss-green.md.
Hoardmaw's challenge changes: it offers coins, and escapes if the player takes them. Built today: touching the pile costs 10 HP and the boss stays, passive and killable. To design: what an escape costs (payout, Vault, a rematch?), and whether Green's Pyramid already counts as 3 quests or only as 3 items to name.
Witch rework: the whole interaction, plus the errand. It exists to point at the Green Dungeon's hidden boss (the Maw of Greed), so it must do that clearly. Needs clear pointers to making the hut sit (SIT), because the encounter is already rare; today the only one found is a line in zones.js. The same interaction must happen when she is met in the Quagmire, a meeting that isn't built. To design: the pointers, what the heart is and when it drops, where it is handed in, what she gives back.
Exit-letter warp indicator: completing B-O-S-S moves the zone's depth silently, and the player only finds out a room later. To design: what shows that it happened, without words if possible, and what shows when it does nothing (boss already dead, or already deeper).
The pure three (zone-cosmology.md "The pure three"): the True 3 become the Holy Hammer (JUDGMENT), Spectacles (TRUTH) and Redemption (PURPOSE). To design: how a Cinder Hammer becomes holy, and what purifying the Maze means beyond today's clear-everything rule.
Redemption, the longest quest: a Cursed Run can be redeemed, with parts for the Alchemist, Errand, Rusalka, Jeweler and Bridge Worker, ending in the Uncurse Potion. Decided: it mends the rightmost broken quick slot and ends the Cursed Run; the Three Room can be found again, REST reopens and heals, the Forsaken stay gone and the NPCs who remain have unique dialogue; beginning another one kills the player in a brutal animation and ends the run. Today's Cursed Run works against it: the Three Room can't be found, each kind of NPC is met once and then Forsaken, travelers take nothing, the Bridge Worker turns into a Risen, and REST seals shut. To design: each NPC's part and their order; the remaining NPCs' lines; and whether the player gets any warning before a second curse, since every Wish (REVIVE and CONTINUE included), CONSUME and a wrong offering would start one.
Paths to Gray: clean up and refine them. To design: which paths exist, what each one costs, and which of them today is redundant or unclear.
Gray King's secret ending: defeat him with the Holy Hammer and he speaks before he expires. Today he has no dialogue, and Act 2 always follows his fall. To design: his lines (the user's to write), and whether this ending replaces Act 2.
Pure ending → EXITGAME puzzle: depends on every Dungeon being feature complete and on the pure three. They unseal South of REST in the THREE room (ThreeRoomSystem Phase 2, unbuilt), and what waits there must give the EXITGAME command "in puzzle form" (zone-cosmology.md "Endings" / "Path to Canon"). To design: what South of REST is, and how a puzzle teaches a typed word non-instructively.

## Not in 1.0

Ruled out by the user 2026-12-24:

Moon Pearl → hidden Gray letters: the Moon Pearl (☾, the Sea Serpents' reward in the Sunken Hold) does nothing yet. Its purpose: reveal hidden letters in the Gray zone. To design: what the letters are, where they hide in the mist (hook candidates: GrayZoneSystem.renderMist veil skip, ExploreRenderer.drawExitLetter), whether they're exits, a spell or a message, and what they spell or open.
Rainbow Stone: forging the Rainbow Necklace (ᑚ, sold by the Jeweler) at a Fireplace makes the Rainbow Stone, the same effect plus magic damage. To design: how a consumable forges at a Fireplace (the forge today is Scale-only at the Dragon Forge), and what "boosts magic damage" means when no magic-damage hook exists (each MagicSystem._cast* hard-codes its damage) and for gem wands.

## Non-essential

Not ruled out, but 1.0 doesn't wait for them (user, 2026-12-24):

Forgotten Memento: the find under the U room's shallow Cave Pool (underground-redesign-plan.md, Phase 3). The surface gives no sign of it (the damp-patch tell was removed 2026-12-21). To design: what the memento is, whether it means something (a lost run? the Troglodyte's?), and what it does once found.
X-room signpost: a readable signpost at the crossroads in the center, adjacent to the path. Gives a label to each exit with an arrow.
Rolling-rock Dungeon hazard: rocks already roll, and would make a good hazard: bouncing, or running one way between entrance/exit tiles made only for rolling rocks. To design: which zone's verb it serves, how it differs from a Crusher Lane, what a rock does on reaching its exit tile, and whether it joins the dungeon recipes.
Dev tools → CLI, later slices: enemies are planned (claudedocs/cli-enemies-plan.md) and the CheatMenu is not migrating (user, 2026-11-13). Left: dungeon recipes as a limited Canon Edit (dungeon-rework-plan.md Phase 7 is an Electron editor mode and lists CLI migration as out of scope). The grid painters, sfx-editor, preset-browser and fm-au-plugin aren't table-shaped. Decide whether any of them gets a limited CLI face, the way enemies did.
Weapon system rework for the CLI weapon editor: the fields the table can't present yet — chargeHammer, gemWand, batCharge, requiresCharge (bespoke code paths in Item.js:196-327 with charge state in WeaponEffectsSystem/BatSystem), effect/spellEffect, randomOnHit arrays — mark where the weapon data model needs reshaping into pure table selections.
