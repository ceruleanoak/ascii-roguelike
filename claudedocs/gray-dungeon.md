# Gray Dungeon — the lost heroes

Design notes, not a build plan. **Decided** is the user's (2027-01-01); **Proposed** and **To design** are not ratified. Needs its own planning session before any code. Queue entry: `planning-inbox.md`.

**The problem:** a player who understands the mist has no reason to go on once they enter Gray with too few heroes for the Mist Battle (three must be taken). The Gray Dungeon has no purpose of its own yet. It becomes the way back: a hard, complex maze of interlocking rooms whose reward is a hero.

## Decided

### Who can be rescued
- Heroes lost at 0 HP, and heroes never met. **Never a hero the mist has taken.**
- The game never calls a hero dead. At 0 HP the screen reads "[name] lost", and that what is lost can be found is a subversion for the player to discover. Keep "dead" and "died" out of anything the player reads about a hero.
- The Dungeon holds all of them, but never two together. The player must strive for more (Gray's word).

### The way in
- **L8:** the exit is forced north.
- **L9:** that north is a guaranteed `D`. Its own exit is forced north too, to L10, with a sign beside it warning of no return.
- The L8 force makes the forced north normal before it matters, and suggests the Dungeon.
- The forced Dungeon is skipped while the Mist Battle is still possible: heroes taken plus heroes still playable make 3 or more. The L9 forced north and its sign stay.

### The maze
- The layout is very different from every other Dungeon.
- Each staircase has a cipher letter below it that matches its sibling's, so the two ends of one stair can be paired.
- A staircase within 3 staircases of a hero takes that hero's color, and only if it leads toward them.
- A room that would hold a hero but doesn't is an empty dungeon cell, and the path to it isn't colored.

### Learning the rule of three
- Players learn that the Mist Battle needs 3 heroes from experience, and from hints throughout Gray.
- **Gray's `Z` room** is its own room: a large crown and three `@`s, inscribed "Three Usurpers", followed by "The meaning of this inscription is unclear."

### Feral Gray (the hidden hero)
- Found in the Gray Dungeon. Name ratified; the glossary entry is written with the code.
- **Hidden on purpose:** a gray hero's stairs barely differ from uncolored ones.
- **No dodge roll: a leap attack.** Holding the roll direction charges its velocity. An uncharged leap still works (it has a floor).
- The leap can't be interrupted, but damage still lands during it.
- Leaping into an enemy pins it like a Trident and lands 3 rapid hits of 1 HP, whatever weapon is equipped. In this grapple Feral Gray can be damaged and interrupted.
- It pins only enemies that can be consumed: `canBeConsumed` (`src/entities/bossTest.js`), shared with CONSUME and the Trident since 2027-01-01. Other spears don't pin.
- **Melee (the Punch) is a scratch**, twice as fast as other heroes' and clearly drawn as something else: a sweep of 3 lines with the Punch's hitbox and size, left hand then right. The hand doesn't switch back to a weapon slot by itself, so melee can be chosen on purpose.
- **One SPACE press is one scratch; holding SPACE repeats it.** The 3 lines are one scratch-like glyph, drawn by the strike renderer already in the game.
- Every equipped weapon does 1 less damage.

## What the code says today
- **Forced norths:** colored zones already do this at L8 and L9 (`ZoneSystem.applyPreMinibossGate`, ExitSystem's pre-boss gate). Gray is excluded from the first, so this extends a known shape.
- **Gray's `Z`:** its boost in Gray is 0, its weight is multiplied by the number of living heroes, and the letter retires after the Zenith Gathering. As is, the hint would be rarest for the players who need it, so Gray needs its own weight.
- **Layout:** `dungeonGraphBuilder.js` builds only a chain or a triangle of corridors. Interlocking rooms with paired stairs need a new shape.
- **Letters:** each stair pair needs its own letter, so a visit holds at most 26 pairs. The Greek capitals that look Latin (Α, Β, Ε...) still pair, but don't read as cipher.
- **Captives:** a hero rescued here must not also appear as their zone's Captive, and the reverse.
- **Six heroes:** anything built around five needs checking, starting with the Zenith's five platforms.
- **Punch:** `PunchSystem` returns the hand to an armed slot after a jab.
- **Scratch:** a Telegraph's Attack Shape (`TelegraphAnimation.js`, in the enemy editor) already stretches one glyph across a moving strike and mirrors it on a return beat, which is the other hand. One scratch is one pass, so it is the `sweep` animation, not `doubleSweep`, with the direction and mirror flipped every other scratch. `sweep` is listed only for the horizontal slices and the Punch plays no animation today, so it needs the Punch's own box.
- **Held SPACE:** the Punch lands on the press only; repeating while held is new, and Feral Gray's alone.

## To design
- **Overlapping paths:** which color shows on a stair within 3 of two heroes. Proposed: cells sit far enough apart that it can't happen.
- **Scratch glyph:** proposed `⫻` (three slashes), unused in the game so far; its mirror leans the other way for the other hand. Check it in game at the Punch's size (rulebook G3).
- **Hands:** proposed, each scratch is one hand and one 1 HP hit, and they alternate, so holding SPACE reads left, right, left.
- **With 3 heroes or more:** whether a `D` still turns up in Gray by chance, so those players can find Feral Gray.
- **A rescue:** whether it plays like a Captive's Cage; the hero's HP and gear; what a lost hero comes back with.
- **After a rescue:** whether the player can go on for a second hero in the same visit.
- **Pyramid and Vault:** whether this Dungeon keeps them. Its Pyramid would write ESCAPE, and its Vault holds the Hoardmaw until Gray has a boss.
- **Help:** whether the rescue is Gray's missing Help item (`legend-of-three.md`), which is "something that pulls a companion back before the mist claims them".
- **Leap against bosses:** proposed, the 3 hits land without the pin.
- **Leap in the Mist Battle:** how a Flank leaps when the Primary rolls, and how Act 2's auto-battle uses it.
- **The -1:** whether a 1-damage weapon drops to 0.
- **The sign's words** (the user's to write), and the other hints in Gray.
- **The cage breakout idea** (`feature-inbox.md`): an ungathered hero breaking out after a mist-out would remove the reason to enter the Dungeon. Proposed: drop it, or move the struggle inside the cage into the rescue.
