# Dungeon Boss — Red: The Chained and the Attuned

Red's Pyramid/boss pair. Read `boss-design.md` for the governing principle, `zone-cosmology.md` for
Red's word (**Reaction** / *React*) and "The pure three", and `dungeon-boss-green.md` for the template.

**Ratified** = the user's decision (2026-12-26). **Proposed** = Claude's suggestion, not decided.
Nothing here is built.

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
  "Too bright!" *(Claude's reading: the harp says it when the player tries to take it out.)*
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
| **Reward** | None. | What the player needs for Red's pure item, the Holy Hammer (JUDGMENT), which is crafted from the Cinder Hammer. |

The user's message says "the true ending". It is recorded here as the *pure* ending, the name
`zone-cosmology.md` gives the one that needs these items.

The player's real companions don't attack the Chained.

## The hammer's path — Ratified

1. **Onyx Hammer `⬢`**: found only in the Red Dungeon's puzzle room (the Hammer Trial). The Red Zone
   should already have taught what it is for: it turns obsidian rocks into weapons.
2. **Cinder Hammer `⫪`**: forged from the Onyx Hammer by an NPC in a forge room in the Dungeon. He
   upgrades weapons for a cost, like the Fairy Fountain. The standard craft (Onyx Hammer + Ash) goes.
3. **The chains**: broken with the Cinder Hammer.
4. **Holy Hammer**: crafted from the Cinder Hammer.

## The dark — Ratified

From Basement 3 down to the Pyramid, the Red Dungeon is dark, like the Underground's first layer. Fire
Berries `❋` are found in the Red U room as well as the Caldera, and teach their use by lighting the
way passively.

## The Pyramid — Ratified

Its choices decide the Vault: **if they are wrong, the Vault doesn't open.** The Phoenix Feather `✦`
is held back for now.

So a player who reaches the twins has already judged well. What still loses the fight is arriving
without the Cinder Hammer, or being too slow with it.

**The quests — Proposed.** Each is a small version of the choice, with the harp always on the wrong
side.

- **`⊥`** Two chained creatures, one raging and one calm. The raging one, freed, leaves in peace. The
  calm one attacks.
- **`❋`** Two ways on. The harp leads down the pleasant one, and the berry's light shows what it is
  leading you past.
- **Third:** open, since the Phoenix Feather is held back.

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

- **The Onyx Hammer has other sources today:** the recipe Hammer + Onyx (`recipes.js`), one Sealed
  Alcove in four (`undergroundAlcove.js`), the Fairy Fountain (it hands back a random next-tier
  hammer), and the Hammer Trial in every zone's Dungeon, not only Red's. Random weapon drops need
  checking too.
- **The Cinder Hammer:** besides its recipe, a fire-attuned Fairy Fountain can return one.
- **The Hammer Trial is one of several Trials**, so a Red visit can roll without it.
- **Basement 3 always exists in Red** (4,000 rolled layouts): the Branch about half the time, a corridor
  otherwise. In a triangle layout the Skull Key can skip it, so the harp's door has to be what stops
  the player.
- **The Branch** opens on `clear` today. It needs a new kind that the harp opens.
- **The dark** already exists for Interiors (`caveFogRadius`, used by the Aquifer), and a lit Fire
  Berry already widens it.
- **Fire Berries** come only from the Caldera's Ember Bushes today. The Red U room has none.
- **New:** the forge room and its NPC. Both need names for the glossary.

## Open

1. What does the Chained give, if the Holy Hammer is crafted? *Proposed: the ingredient that turns the
   Cinder Hammer into it.*
2. Does every Red Dungeon hold the Hammer Trial? *Proposed: yes. Otherwise some visits can't be won.*
3. Do the Onyx Hammer's other sources go? *Proposed: yes, all of them, as "only found in" says. The
   Alcove's second Chest would always hold a Bomb, and the Troglodyte's black hammer hint would go or
   point to the Dungeon.*
4. After a wrong choice in the Pyramid, can the player try again? *Proposed: yes, by leaving the
   Dungeon and coming back.*
5. What is the third quest, and what fills the third Pyramid Slot, without the Phoenix Feather?
6. What does the forge charge, and which weapons does he upgrade besides the Onyx Hammer?
7. The harp finds the outside too bright. Does the player's own light bother it? *It could be an early
   sign that something is wrong with it.*
8. Do the player's own hits hurt the Chained? *Proposed: yes, so the mistake can be entirely theirs.*
9. How long the Chained lasts against the harp, how many chains, and what decides when it steps in.
