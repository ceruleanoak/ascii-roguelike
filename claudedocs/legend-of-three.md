# The Legend of Three — per-zone item list

Companion doc to `zone-cosmology.md` § "The Legend of Three — Canon speaking".
Read that section first — this file is just the table it points to.

Each zone marries its word/verb to all three registers of Canon (**Justice**,
**Truth**, **Help**) as one item per register. Where an existing catalog item
(`src/data/items.js`) already carries the meaning, it's used as-is. Where
nothing fits, a new item is proposed and marked **NEW** — not yet built.

**Justice is always a weapon** (2026-10-28).

**The three are always one weapon, one armor and one consumable** (2026-12-26). Today Green fits. Red's
Phoenix Feather gives way to an armor (`dungeon-boss-red.md`). Cyan has two armors (Spectacles,
Prayer Beads) and no consumable, Yellow's Conductor's Rod has to be its armor, and Gray needs a new
look.

**Display rule carries over unchanged:** nothing on screen ever spells out
"Justice," "Truth," or "Help." The item and how it was earned *is* the
statement — same discipline as every other non-instructive system in the game.

**Exception (2026-12-24):** a solved Pyramid writes JUDGMENT, TRUTH or PURPOSE on
its floor, in the cipher only (`zone-cosmology.md`, "The pure three").

**Intended consumption:** this list is meant to seed what shows up as notable
finds inside Dungeon interiors (`DungeonSystem`) — not wired into any loot
table yet. Treat this file as the design source, not an implementation.

---

## Green (Greed · Acquire)

| Register | Item | Status | Why |
|---|---|---|---|
| **Justice** | Fortune Dagger `↥` | built | **Source: a Lucky Coin `★` in a green Well** (2026-10-28) — the well gives the coin back as a weapon. Held, it carries the green well's luck blessing (loot + lucky exits) and raises every kill's Coin chance (10% → 25%): fate returning what's deserved, now in hand. |
| **Truth** | Compass `⌖` | built | **Armor** (2026-10-28) — it works only while worn, and its Passive Indicator `!` floats over the player with every beep. **Source: the green P room, the Compass Rose** (2026-10-28), which teaches what exits are made of (letters, colors, fixed cardinal meanings) and grants the Compass when solved. Confirmed **not** a Path Amulet reskin — Path Amulet is a passive retrospective route *record* (order of letters taken), Compass is an active real-time *sensor/guide*. Dungeon (`DungeonPuzzleSystem`): beeps only for the skull key and Branch's switch puzzle, not generic floor loot. Explore (`CompassSystem`/`CompassIndicator`): one-shot beep the instant a room's `SecretEventSystem` secret goes live (`key_glitter`/K-room key rock, `leshy_chase`/hidden Leshy, `chi_grass`/χ Blade — fires at room-clear, when the secret is actually marked, not on entry; `fairy_grass` excluded), plus a marked room exit shown on a persistent bottom-right HUD dial; inside a Maze the dial points to the maze center, where the Spectacles appear. 3 *consecutive* marked-exit follows (any deviation resets the streak to 0) force a guaranteed 'D' (Dungeon) exit into the room reached on the 3rd follow, via `mutateExitLetter`. |
| **Help** | Bread `⌬` | existing | A consumable. Un-transactional generosity — feeding it away is what earns crow/rat companionship. |

## Cyan (Stillness · Anticipate)

| Register | Item | Status | Why |
|---|---|---|---|
| **Justice** | Haunted Clock | **NEW**, effect TBD | A literal time object — no reframing needed, Cyan's own spine (Anticipate = "before," the slow tempo you set) speaks for itself. Name is settled; mechanic isn't. |
| **Truth** | Spectacles `⊙` | existing | "SEE THE WORLD RELABELED" — decodes what's hidden in plain sight. Obtained in the Maze, whose home zone is Cyan (moved from Yellow 2026-10-29); it also spawns in Green. |
| **Help** | Prayer Beads | **NEW** | Equips as **armor**; effect deliberately **unknown** — no stat readout on pickup or equip. *Author's inference, confirm before building: this takes Cyan's "reward for stillness is seeing what the hurried miss" and extends it to the game's own UI — you wear it and observe, same as the rabbit.* |

## Yellow (Storm · Channel)

| Register | Item | Status | Why |
|---|---|---|---|
| **Justice** | Lightning Sword `Ꞩ` | existing | `callsLightning` — judgment called down, not swung; the oldest image of divine justice there is. |
| **Truth** | Conductor's Rod | **NEW** | Reveals conductive terrain (crystal / metal / puddle) before you commit to a channel. |
| **Help** | Mana Potion `🜛` | existing | Grants the capacity to channel — aid as the *means*, not the result. |

## Red (Reaction · React)

| Register | Item | Status | Why |
|---|---|---|---|
| **Justice** | Hammer `⊥` | existing | The canonical boulder-deflect tool — the world's aggression turned back on itself. |
| **Truth** | Fire Berry `❋` | existing | Passive light (Red-native, Ember Bush drop) — truth as light in the dark, the fire-flavored twin of Cyan's ice-flavored Justice pick. |
| **Help** | Phoenix Feather `✦` → an armor, **TBD** | to replace: Red already has a consumable | One death save — aid arriving in the instant, matching Red's tempo exactly. |

## Gray (terminus · Death)

| Register | Item | Status | Why |
|---|---|---|---|
| **Justice** | Bone Dust `ᐧ` | existing, tentative | The dead's judgment overwhelming a trespasser. Weakest fit of the whole list — not gray-exclusive, revisit if a better candidate turns up. |
| **Truth** | Artifact `⚜` | existing | Grave-good, trades to the Wise Fellow for a rare hint — the dead's knowledge, passed forward. |
| **Help** | *(unnamed)* | **NEW**, most speculative | The deliberate exception to `"NO SHRINE ANSWERS HERE."` — something that pulls a companion back before the mist claims them. Touches `graySnapshots`/`lostCharacters` (the 3-lost-character Mist Battle / True Ending trigger) directly, so it needs balance thought before it's anything more than a name. |

---

## Open threads

- **Green Truth vs. Path Amulet** — resolved 2026-08-24: not a reskin. See table row above — both dungeon and Explore-mode Compass behavior are now built.
- **Cyan Justice (Haunted Clock)** — name only; effect undefined. Design it before it's anything more than a placeholder.
- **Cyan Truth (Spectacles) zone-exclusivity** — resolved 2026-10-29: the Maze moved to Cyan (and Green), off Yellow.
- **Gray Justice (Bone Dust)** — the one pick nobody should treat as settled. It is a consumable, so it now breaks the Justice-is-a-weapon rule; the Haunted Clock (Cyan Justice) must be a weapon too.
- **Gray Help** — interacts with the True Ending trigger; design it deliberately, not casually.
