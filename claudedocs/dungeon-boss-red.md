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
  Leaving the floor and coming back restores the pair.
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
- **Three phases:** Bound (the harp plays, the chains can be broken) → Turned (survive the Attuned) →
  Decided (the Chained acts).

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
  back sets the pair up again. The first choice counts, so freeing the raging one after the calm one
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
3. Sacred Alloy's glyph.
4. Does the player's own light bother the harp? *It could be an early sign that something is wrong
   with it.*
5. Do the player's own hits hurt the Chained? *Proposed: yes, so the mistake can be entirely theirs.*
6. How long the Chained lasts against the harp, how many chains, and what decides when it steps in.
