# Dungeon Boss — Red: The Chained and the Attuned

Red's Pyramid/boss pair. Read `boss-design.md` for the governing principle, `zone-cosmology.md` for
Red's word (**Reaction** / *React*) and "The pure three", and `dungeon-boss-green.md` for the template.

**Ratified** = the user's decision (2026-12-26). **Proposed** = Claude's suggestion, not decided.
What is built is marked **Built** under "What has to change in the game".

## The idea — Ratified

Red's Pyramid writes JUDGMENT, and judgment implies a **moral choice**. The boss is a twin, and the
player is given a series of comparative choices between the two:

- **The Chained** looks like the boss: aggressive, dangerous, menacing.
- **The Attuned** looks like a friend. It is the true boss.

## The Attuned — Ratified

- A harp that floats on the player's shoulder: a false companion.
- Found on a pedestal, prominently, always on Basement 3.
- It can't be refused, and it can't be equipped. It is required to reach the Pyramid, where Green
  requires a companion.
- It opens the way to the Pyramid, then leads the player to the Chained.
- It can't leave the Red Dungeon. If the player leaves, it is found at its pedestal again. Its line:
  "Too bright!"
- Quick. As a companion it floats easily from enemy to enemy, like the crow. Instead of a dive it
  attacks with a projectile: three parallel sine waves with bubbling notes.

## The Chained — Ratified

- Two massive, dangerous-looking arms, chained up. Freed, they swing dangerously and wildly.
- A large, grotesque face, not unlike the Cyan zone boss (`LakeBoss`).
- Moves slowly, with weighted steps.
- By all accounts it means to kill the player if it is unchained.

## The fight — Ratified

The Attuned plays, and its music damages the Chained. Left to it, the Chained is destroyed before the
player can free it. **To beat the boss, break the chains. Only the Cinder Hammer `⫪` breaks them.**

| | The Chained dies to the harp | The chains are broken |
|---|---|---|
| **Then** | The harp abandons the player. | The Attuned attacks the player, who must survive while the Chained recovers and waits. |
| **Ends** | Nothing is left behind: an empty feeling of mistake. | The Chained decides, not the player, to help, and destroys the Attuned. |
| **Reward** | None. | **Sacred Alloy**, which the forge turns the Cinder Hammer into the Holy Hammer with (JUDGMENT, Red's pure item). |

The user's message says "the true ending". It is recorded here as the *pure* ending, the name
`zone-cosmology.md` gives the one that needs these items.

The player's real companions don't attack the Chained.

**The player is tricked into it — Ratified (user, 2026-12-27).** The player's own hits hurt the
Chained: "the player is tricked by attuned into attacking it." **One phase** — Ratified (user,
2026-12-27): "It should be one phase to project a bad ending." Nothing in the fight changes shape to
suggest a turn coming; everything about it reads as heading for the bad ending.

## The hammer's path — Ratified

1. **Onyx Hammer `⬢`**: from the Red Dungeon's puzzle room (the Hammer Trial), though not only there. If
   the player hasn't acquired one yet, the Hammer Trial is the guaranteed puzzle room. The Red Zone
   should already have taught what it is for: it turns obsidian rocks into weapons.
2. **Cinder Hammer `⫪`**: **only** from the forge room in the Red Dungeon, where an NPC forges it from
   the Onyx Hammer. The NPC upgrades weapons for a cost, like the Fairy Fountain. The cost is paid in
   **gems**: gems are the Red Zone's currency, as a rule.
3. **The chains**: broken with the Cinder Hammer.
4. **Holy Hammer**: the Chained's Sacred Alloy, taken back to the forge with the Cinder Hammer. The
   player has already needed the forge to get this far, so a new ingredient points back to it.

## The dark — Ratified

From Basement 3 down to the Pyramid, the Red Dungeon is dark, like the Underground's first layer. Fire
Berries `❋` are found in the Red U room as well as the Caldera, and teach their use by lighting the
way passively.

## The Pyramid — Ratified

Its choices decide the Vault: **if they are wrong, the Vault doesn't open.** The player can try again.
The answers are spoken (the item's name, typed at its Slot), not placed, and the glyph clearly
indicates the right one.

**A Pyramid's three items are always one weapon, one armor and one consumable.** The Fire Berry is
Red's consumable, so the Phoenix Feather `✦`, also a consumable, can't join it: the third item is an
armor. The Ember Cloak `𐤉` is a **placeholder** only: it is already a very powerful answer to the Red
zone boss, so the user is disinclined to keep it.

So a player who reaches the twins has already judged well. What still loses the fight is arriving
without the Cinder Hammer, or being too slow with it.

**The quests — Proposed** (the `⊥` quest is approved). Each is a small version of the choice, with the harp always on the wrong
side.

- **`⊥`** Two chained creatures, one raging and one calm. The raging one, freed, leaves in peace. The
  calm one attacks. **Approved (user, 2026-12-26); built 2026-12-27** on branch
  `red-chained-pair-quest`, not yet merged. See "Build plan" below.
- **`❋`** Two ways on. The harp leads down the pleasant one, and the berry's light shows what it is
  leading you past.
- **The armor** (placeholder `𐤉`) A creature that gives back exactly the harm done to it. The harp
  strikes it and it strikes back. Left alone, it lets you pass.

## Build plan: the two chained creatures — Proposed

The user approved the quest itself. The details here are Claude's plan, and they are built as written
(2026-12-27), with the differences noted under "What has to change in the game".

- **Placement:** the pair flanks the weapon Slot on row 8 (about columns 5 and 19), sides rolled each
  visit. Both are the same creature with the same glyph, so only behavior tells them apart. Each is
  chained to a post and can't stray more than about 2.5 cells from it.
- **Raging:** attacks anyone in reach (its normal AI plus a leash). **Calm:** stands at its post and does
  nothing (`pacifist`-style data on a clone; never change `ENEMIES`).
- **Breaking a chain:** any hammer (`weaponSubtype: 'hammer'`) striking the post. Hitting the creature
  only hurts it. The Cinder Hammer rule is for the boss's chains. Hook: beside
  `weaponEffectsSystem.onObjectHit` in `CombatSystem`'s melee-against-objects path.
- **Right choice:** the raging one turns harmless, walks to the up-stairs (`steerToward`) and is gone.
  The weapon Slot, empty until then, shows `⊥` and can be named.
- **Wrong choice:** the calm one is freed and attacks, or the raging one dies. The Slot stays empty.
  Leaving the floor and coming back restores the pair, until the Chained below has met its end.
- **The harp** plays only to the raging one, never to the calm one. That is the tell, and it can kill the
  raging one if the player is slow. Tune HP for it (8 HP is about 24 seconds). Its notes must not hit the
  calm one or the freed one.
- **Companions** leave both alone: one shared predicate, used by every companion target picker and the
  harp.
- Both are `uncounted`, give no loot (or a retry would farm it), and must not block the stairs for good.
- **Red's Pyramid Slots:** `legendOfThree.js` gets Red's weapon only. The other two Slots must stay
  *unfilled*, not count as filled, so the Vault stays shut until the other quests and the boss exist.
- **Where it goes:** a new system for the pair and a small leash mechanic in `entities/enemyMechanics/`.
- **To check:** both choices, the harp killing the raging one, retry on re-entry, the Vault still shut in
  Red, Green's Pyramid unchanged, and a screenshot.

## The tell — Proposed

The harp sits on the player's shoulder, so every swing meant for the harp looks meant for the player.
When the harp flies off to play, the swings follow **it**. A player who watches sees who the Chained
hates.

## How it fits the template — Proposed

- **Temptation (red: power):** the harp's free damage. Refusing it means breaking the chains.
- **Game Changer:** the false companion, an ally the Dungeon gives you and then turns on you.
- **One phase, not three** (user, 2026-12-27): the fight is Bound only, and it projects the bad ending.
  Turned (survive the Attuned) and Decided (the Chained acts) come only after the last chain breaks.
  This departs from the Green template's three phases and temptation finale (GLOSSARY.md, Dungeon
  Boss; ADR backlog row 2026-08-24).

## Build plan: the Chained — Proposed

The fight's shape is ratified above. The details here are Claude's plan (2026-12-27), and no code is
written yet. *Proposed* items need the user's yes; **Open** items need the user's answer.

**Checked in the code 2026-12-27.**
- Every Vault spawns the Hoardmaw. The Vault's graph node carries `boss` from the Dungeon Recipe
  (`dungeonGraphBuilder.js`), and every recipe, `red.json` included, says `"boss": "green"`, but
  `DungeonBossSystem.onFloorActivated` never reads it.
- Red's Vault can't be reached in play: it opens only when the Pyramid is solved, and Red's Pyramid is
  dormant (#618). Until its three quests exist, the Chained is reached by the CheatMenu's DUNGEON WARP.
- Arriving in any Vault gilds the pets (`DungeonSystem._activateFloor`), Green's Game Changer.
- The Attuned already plays to any hostile enemy near the player (`AttunedSystem`), so the harp
  damaging the Chained needs no new music, only the Chained on the roster.

**Slices, in order — Proposed.** One commit each, the build green after every one.
1. **The Vault answers to its recipe.** `DungeonBossSystem` reads the Vault node's `boss`: `green` is
   today's Hoardmaw, untouched; `red` is the Chained. `red.json` says `"boss": "red"`. Red's Vault
   doesn't gild pets: the false companion is Red's Game Changer, and gilding is Green's. A new
   headless check proves Green's Vault still gets the Hoardmaw and the gilding. **Built 2026-12-27**
   (branch `red-the-chained-plan`): until slice 2, Red's Vault is empty with its way up open. A Vault
   with no encounter now always opens its way up, which also fixes #652.
2. **The Chained, bound.** A composite body in the Hoardmaw's shape (`src/entities/TheChained.js`,
   spec in `src/data/dungeonBosses/red.js`, drawn through `BossRenderer`): the grotesque face, after
   `LakeBoss`, and two massive arms, each chained to the arena wall. It strains at the chains with
   slow, weighted steps, and the arms swing wildly within their reach. Every swing is aimed at the
   harp, never the player (The tell): on the shoulder that looks the same, and when the harp flies
   off to play, the swings follow it. The harp's music and the player's hits both hurt it, and the
   HP bar falls steadily: one phase, no change of shape. **Built 2026-12-27** (branch
   `red-the-chained-plan`): `TheChained`, `TheChainedSystem`, `TheChainedRenderer`. 20 HP; the harp
   alone kills it in 62 seconds (the same on all 40 seeds checked). The chains reach across the face, so there is no safe
   spot beside it, but the Vault's top nine rows, by the way in, are out of every swing: a player who
   stands back watches it die. It is bound low in the south half, the face's middle on row 17 and the
   staples on row 16, to give the player room (user, 2026-12-27). A player beside it with the harp
   loses a few HP in 30 seconds. The face has no eyes: the user found that eyes under a dotted brow
   read as a mop of hair (2026-12-27). The harp plays to an enemy whose body's nearest edge is within
   8 cells of the player, so a big body counts as near by its edge. The harp now circles a body bigger than a cell from outside its hitbox.
   Dying only opens the way up until slice 4. *Proposed, not ratified:* with no harp along (a DUNGEON
   WARP straight to the Vault) it swings at the player.
3. **The chains.** Only the Cinder Hammer `⫪` breaks a chain, struck where it meets the wall. Any
   other weapon glances off with `!`. Each broken chain lets one arm hang still. **Built
   2026-12-27:** each chain is driven into a staple `O`, a fixture in the side wall a row above the
   face's middle, which the player walks up to and strikes. The Cinder Hammer carries
   `breaksChains`. A staple is within the near arm's swing, so going to it is a risk. Chains are drawn
   link by link after the Goo Dragon's necks (user, 2026-12-27): a fixed count of links that stretch,
   a sway pinned at both ends, a tremble when pulled taut, and broken stubs hanging from the staple
   and the cuff. A projectile stops at a staple without the `!`, like hitting a wall. Breaking both
   chains leaves both arms hanging still and the fight going on; what follows is slice 4. Leaving the
   Vault and coming back finds it chained anew.
4. **The endings.** Killed (by the harp, the player or both): the harp leaves the player, and the
   Vault holds nothing. Every chain broken: the Chained sinks and waits, the Attuned turns its music
   on the player, and after the player has survived it the Chained rises and destroys the Attuned,
   then drops Sacred Alloy. Once per run, like the Hoardmaw. **Built 2026-12-27**
   (`game.chainedEndingThisRun`, `'killed'` or `'pure'`). Killed, the harp vanishes with no word and
   no trace. The pure ending: it sinks a cell (1.2s) and waits 20s while the harp circles the player
   and plays the same phrases at them, one every 3 seconds (a player standing still lost 7 HP), then
   rises, takes the harp in both fists overhead and closes on it for 2.4s until it breaks apart, and
   Sacred Alloy `A` drops before it. Either way the way up opens, and the harp is gone for the run,
   its pedestal left empty, and no "Too bright!" on the way out. *Proposed, not ratified:* while it
   sinks and waits nothing hurts it, so the harp's music and the player's blows can't turn the pure
   ending into the killed one; after breaking the harp it stands still, no longer an enemy, until
   the Vault is left; a Vault entered again after the pure ending holds nothing; the Turned harp
   attacks at the same pace as before, which may be too hard or too easy for a player with 10 HP.
5. **The Holy Hammer.** The Smith forges it from the Cinder Hammer and Sacred Alloy, the way they forge
   the Cinder Hammer from an Onyx Hammer. Double damage against the undead (`zone-cosmology.md`).
   **Built 2026-12-27** (`SMITH_FORGES` in `SmithSystem.js`; `slaysAffinity: 'undead'` on `⫧`, read by
   `affinityDamageBonus.js`). A player carrying the Cinder Hammer is offered the Holy Hammer before
   anything else; carrying only the Onyx Hammer, the Cinder Hammer as before. The Smith takes the
   hammer and the alloy, never a gem. A hit on an undead enemy does double damage and floats a word
   of its own. `⫧` is one cell wide in game (checked in the pickup box, G3). **Answered by the
   user, 2026-12-27:** the word is `SMITE`; the stats are the Cinder Hammer's without the fire but
   with a higher crit (damage 3, crit 0.5, the game's highest; epic, tier 3); PERSUADE waives no part
   of it; to a player with the Onyx Hammer in hand the Smith speaks of a purging fire that the
   impure cannot stand; the THREE room's Instinct slot takes only the Holy Hammer (the Onyx and
   Cinder Hammers no longer read as the True 3). *Proposed, not ratified:* the crit value 0.5; the
   line's wording, after Malachi 3:2, "WHO SHALL STAND IN THE REFINER'S FIRE? NOTHING IMPURE.";
   Red's guaranteed Hammer Trial counts the Holy Hammer as a hammer already held.
6. **The gate.** A headless check over many seeds (`tools/lib/headless-game.mjs`): both endings, the
   Cinder Hammer rule, swings that follow the harp, companions leaving the Chained alone, and Green's
   Vault unchanged.
   **Built 2026-12-27** (`tools/check-dungeon-bosses.mjs`, grown a slice at a time; green over 200
   seeds, 15,200 checks, about 30s). It also covers the Smith's forge, the Holy Hammer's SMITE, the
   Smith's line and the THREE room's top slot. Found on the way: its aim scatters, so a player
   standing beside it can go nearly 50 seconds unhit (seed 134); the check allows a minute.

**Proposed values**, to tune once it can be played:
- **Two chains**, one per arm.
- **The harp alone kills it in about 60 seconds**, so a player who stands back sees it die, and a
  player who joins in is the one who finishes it.
- **The Turned window lasts 20 seconds** before the Chained rises.
- **Sacred Alloy is an ingredient, so a letter (CLAUDE.md, Character Encoding Rule):** `A`, for Alloy.
  No ingredient or item uses it; the Mourner, a gray enemy, does, as many ingredient letters share an
  enemy's. The user's answer to Open 3 was "Glyph is fine", read as Claude's pick being acceptable.

**Answered by the user, 2026-12-27:**
1. A swing aimed at the harp **is** dangerous to a player standing in its way.
2. When the Chained dies, **the Attuned disappears.**
3. The Chained destroys the Attuned by **holding the harp overhead with both arms until it breaks
   apart.**
4. The Holy Hammer's glyph is Claude's pick: `⫧` (a hammer with a bar above it, like a halo). Its
   width is checked in game: one cell (set-dressing-rulebook.md G3).

## What has to change in the game

Checked in the code 2026-12-26.

- **Built 2026-12-26: the Forge Room and the Smith.** Every Red Dungeon has one Forge Room, off the
  Entrance or a corridor, reachable without a key. The Smith forges the Cinder Hammer from an Onyx
  Hammer and one gem of any kind.
- **Built 2026-12-26: the Cinder Hammer has no other source.** Its recipe (Onyx Hammer + Ash), the
  fire-attuned Fairy Fountain and combining two tier 2 hammers no longer give it.
- **Built 2026-12-26: the guaranteed Hammer Trial** (`guaranteedTrial` in Red's Dungeon Recipe). Red's
  puzzle room is the Hammer Trial while no living hero holds an Onyx or Cinder Hammer. A hammer lost with
  a dead hero is offered again. The Torch Trial is never Red's.
- **Built 2026-12-26: the Attuned's pedestal.** The harp `⍦` waits near the middle of Basement 3 (the
  corridor or the Branch, never a side floor) and joins whoever comes within two cells. It floats at the
  shoulder from floor to floor and takes no slot. Leaving the Dungeon gets "Too bright!" and puts it back
  on the pedestal; so do death and REST.
- **Built 2026-12-27: the harp's attack.** With enemies within 8 cells of the player it floats from one
  to the next and plays every 3 seconds: three parallel sine waves of `♪` and `°`. One phrase does 1
  damage to each enemy it touches, passes through them and stops at walls. A crow's dive also does 1,
  but misses 45% of the time and comes about every 4 seconds. The harp gives no hidden enemy away and
  can't be hurt. Its sound (`attuned_phrase`) is a placeholder: silent.
- **Basement 3 always exists in Red** (4,000 rolled layouts): the Branch about half the time, a corridor
  otherwise. In a triangle layout the Skull Key can skip it, so the harp's door is what stops the
  player.
- **Built 2026-12-26: the harp opens the way to the Pyramid** (`branchPuzzle: attuned`). The Branch's
  door is open only while the harp is with the player. Beating the Branch's enemies no longer opens
  it, and they can be left alive. The door shuts again when the harp goes back to its pedestal.
- **Built 2026-12-26: the dark** (`dark` in Red's Dungeon Recipe). Every floor on Basement 3 or deeper
  is dark, side rooms included; the Pyramid and the Vault are lit. The player sees 5 cells, as in the
  Underground, and half as far again with a Fire Berry, a Torch or a Lantern (which throws a cone). The
  harp shows through the dark, so its pedestal stays prominent and its music can be seen (2026-12-27).
- **Built 2026-12-27 (branch `red-chained-pair-quest`): the two chained creatures.** `ChainedPairSystem`
  stands two posts `╥` on row 8, columns 5 and 19, and chains a creature to each with a 2.5-cell
  chain (`LeashMechanic`), one raging and one calm, sides rolled each time the floor goes live. Only a
  hammer in the player's hands breaks a chain, by striking the post; anything else shows `!`. Freed,
  the raging one turns harmless, walks to the way up and is gone (or is gone after 15 seconds if
  something blocks it), and the Justice Slot shows `⊥` and can be named. The calm one freed, or the
  raging one dead, is the wrong choice: the Slot stays blank, and only leaving the floor and coming
  back sets the pair up again (not once the Chained's fight is over: then only the posts are left). The first choice counts, so freeing the raging one after the calm one
  changes nothing. The harp plays only to the raging one while it is chained, and kills it in about
  22 seconds. Companions, Hex and the warband leave both alone (`isCompanionTarget`). Both are
  uncounted and drop nothing. Red's Truth and Help Slots are blank and never count as named, so the
  Vault stays shut; JUDGMENT is Red's floor word. Its sound (`chain_break`) is a placeholder: silent.
  **Placeholders, for the user to decide:** the creature is an Ogre `O` with 8 HP and no item use; the
  post glyph; the names. **Not covered:** a companion's swing still lands on whatever its arc
  touches, so the camp companion fighting beside a chained creature can hit it by accident.
- **Built 2026-12-26: Fire Berries in the Red U room.** 2-3 Ember Bushes grow in its cave, and one always
  gives a berry.

## Open

1. Which armor replaces the Ember Cloak placeholder.
2. Which other weapons the Smith upgrades, and for how many gems.
3. ~~Sacred Alloy's glyph.~~ The user: "Glyph is fine" (2026-12-27); proposed `A` in the build plan.
4. Does the player's own light bother the harp? *It could be an early sign that something is wrong
   with it.*
5. ~~Do the player's own hits hurt the Chained?~~ Yes: the Attuned tricks the player into attacking it
   (user, 2026-12-27).
6. One phase (user, 2026-12-27). Still open: how long the Chained lasts against the harp, how many
   chains, and what decides when it steps in. Values are proposed in the build plan.
