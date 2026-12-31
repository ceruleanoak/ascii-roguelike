# ASCII Roguelike — Zone Cosmology

The design framework behind the color zones. Read CLAUDE.md for the hard
constraints (zone colors, danger ordering, encoding rules); come **here** for
*why each zone exists* and what its identity is supposed to make the player feel.

This doc is a decision lens, not a spec. When adding a feature to a zone, check
it against that zone's **word** and **verb** below. If the feature doesn't say
the word, it probably belongs in a different zone — or nowhere.

---

## Core thesis: a color is a way of acting

A zone's identity is not a coat of paint. It is a **single word** (an *essence*)
that has to radiate coherently through three independent pillars:

| Pillar | The question it answers |
|--------|-------------------------|
| **Environment** | How does the world behave around you? |
| **Combat** | What kind of fighting does the zone reward? |
| **Puzzle** | What facet of the game's mystery does it reveal? |

A zone reads as *identity* (not biome) only when its word is legible in all
three pillars at once. The Storm Lands is the proof: **Storm = chaos + energy**,
and chaos+energy shows up in its environment, its magic-weighted combat, and its
element-essence puzzles simultaneously. The other zones have a *color*; the goal
is to give each one a *thesis*.

---

## The Power of 3 — the cosmology above the zones

*(Stated 2026-06-12. Supersedes the earlier "three endings / 3-slot rune"
structure from the foundation design — see the supersession notes at the end of
this section.)*

The zone cosmology below is the anatomy of the **world**. Above it sits the
anatomy of the **player**: three powers, plus one hidden. The whole game runs on
3s, and this is what the 3s *mean* — a commentary on how games are actually
played.

| Power | Player culture | What it is in play |
|-------|----------------|--------------------|
| **Experience** | The speedrunner | Mastery through repetition — recipe memory, route knowledge, deaths banked as learning. The game's "mental save file" made explicit. |
| **Instinct** | The roguelike player | Judgment under novelty — reflex and adaptation when nothing can be memorized, because every run is new. |
| **Convention** | Gaming in general | Genre literacy — axes chop trees, bosses guard exits, S goes home. Knowledge you brought *into* the game from every game before it. |

Every player is a blend of the three; every victory in this game is some mix of
them. The zone paths *resonate* with the triad (Instinct ↔ Red/React,
Experience ↔ Cyan/Anticipate, Convention ↔ Yellow/Channel-the-system, with
Green's greed underwriting why you play at all) — but the triad is about the
player, not the world. Treat the zone mapping as resonance, not law.

### The 4th hidden power: Canon

**Canon is the source code** — the designed truth all three powers derive from.
No matter how excellent the player is across experience, instinct, and
convention, all three are derivations of the greater power: what the author
actually wrote. True mastery is entirely dependent on it.

Hard representation rules:

- **Never named, personified, or itemized in-world.** No fourth slot, no dev
  room, no meta text, no lore entry. Breaking this rule cheapens the entire
  cosmology.
- **Indirect signatures only**: the alphabet (letter rooms, letter templates,
  typed glyphs), the typing mechanics, the systems and layouts, the fixed
  puzzle solutions. The *orderliness of the world* is canon's presence — rooms
  spell words because someone wrote the alphabet.
- **Geometric nod**: a triangle has 3 vertices and 1 implied center. The center
  is never given a slot.
- **The one near-direct appearance: the credits.** The authors' names — and
  they roll only at the true ending, after the player's agency has fully
  drained out of the game. *(Decided 2026-10-29: **no credits.** This bullet, and the
  "Choice" passage where the designer appears in the credits, predate that
  decision and are the author's to restate.)*

### The Legend of Three — Canon speaking

*(Stated 2026-08-10.)* Canon doesn't speak directly — the hard rules above
still hold — but the world's grammar has three registers, not one. This is the
incantation:

> *"Everything is Three. Three weapons. Three directions. Three wishes...
> Three all end the same. Three all begin again the same. Can all three
> mistakes be corrected?"*

- **Justice** — order, purpose; the law the world enforces on you.
- **Truth** — the way toward it; concealment lifted, sight restored.
- **Help** — the aid that gets you there.

This is not a layer stacked above Canon — it **is** Canon's content, spoken in
three registers. Every zone marries its own word/verb to all three, expressed
as a matched set of three inventory items (one Justice item, one Truth item,
one Help item). Full per-zone list, kept as its own doc so this section stays
readable: **[`legend-of-three.md`](./legend-of-three.md)**.

The Legend has **two sides**. Pursuing the 3 as conquest — mastering a zone,
completing the set, beating the boss — is the achieving side, and like
everything else in the game it terminates in Gray no matter how well it's
played. Carrying what Justice/Truth/Help *mean* out of the game, after the
screen goes dark, is the other side — the one the game can never score. That
isn't a new pillar; it's what **Choice** (below) was always a choice *about*.

*(Relaxed by the author 2026-12-24: the Pyramids write JUDGMENT, TRUTH and
PURPOSE, always in the cipher. The original rule "feels impossible to
accomplish at this time.")*

Same non-instructive rule as everywhere else in this doc: nothing on screen
ever spells out "Justice." The item — and its provenance — is the statement,
same discipline as the Triangle Room's proof-items below.

### The Triangle Room (hidden neutral room)

The power of 3 made into a place: a **hidden neutral room** containing **3
slots arranged in a triangle**, which accept **only 3 specific items** — one
per power. Everything else is silently refused (non-instructive: the slot
simply doesn't take it; no message).

**Proof-item rule — each item can only be earned by *exercising* the power it
represents.** Its provenance is its meaning; that is the whole discovery. No
riddle text anywhere. Proposed acquisition shapes (concrete items TBD):

| Power | Earned by | Proposed home |
|-------|-----------|---------------|
| **Instinct** | Pure execution no knowledge can substitute for | Red's boulder-deflect mastery (the Phase-3 cave alcove / Rockwarden) |
| **Experience** | Cross-run knowledge that cannot be stumbled into | Cyan/gray — a multi-zone recipe chain or stillness-revealed cache |
| **Convention** | Doing what games have always asked | A zone-boss trophy — the conventional victory |

On completion: **a single mark appears at the triangle's center.** Nothing
explains it. The center is canon's seat — implied by the three, never slotted.
This is the only in-world acknowledgment the 4th power ever gets.

*Supersedes the 3-slot rune item from the foundation design — the rune became a
room.* Open question: does completion also unlock the 2nd-Quest transform
(letter chars → rune glyphs — i.e. the alphabet rewritten, canon's loudest
indirect signature)? Recommended yes, as a transformed *mode*, not an ending.

### The False Ending — the Mist Battle

*(Corrected 2026-10-09 by the author: the Mist Battle "was always the false
ending" — earlier revisions of this doc called it the true ending in error. Its
mechanics below are unchanged; only its standing is. The true and pure endings
are the THREE room — see "Endings" and "Path to Canon" below.)*

- **Trigger**: the **3rd** character mists out at gray depth 10. Three of the
  roster — *not all*. (Supersedes the 5-character threshold; the hooks already
  exist: `game.graySnapshots` carries each lost character's exact loadout,
  `game.lostCharacters` the roster, both run-scoped in GrayZoneSystem/main.js.)
- **Two acts** (revised 2026-10-03 — supersedes the input-less-only version).
  It should feel like the traditional game-convention reward: a final battle
  that pays the player off, *then* the yield.
  1. **Act 1 — the controlled final battle.** Instead of switching to the next
     survivor, the three lost characters appear together in a gray arena with
     their snapshotted equipment, and the player controls all three at once as
     the **Trine**: one **Primary** at the apex (pointing where you face), two
     **Flanks** behind. Attacks share one press (Galaga-style; each Flank aims
     at its nearest enemy), only the Primary takes damage, Flanks roll
     when the Primary rolls (each with its own roll), 1/2/3 swaps all three,
     triple-tap SPACE **Rotates** the Primary clockwise, and only the Primary
     throws, drops or uses consumables. Mixed enemy waves keep coming; a fallen
     Primary hands off to a living Flank. Act 1 ends on the **Gray King** (`@`,
     gray), wearing the **Gray Crown** (`♛`) above it, fought under control
     (2026-11-08). Its fall drops the crown; the first body to reach it wears it
     and turns gray.
  2. **Act 2 — the yield.** After the crown is taken, a brief delay, then the
     three characters fight each other. **The player has no input.**
     Auto-battle, last one standing. (No credits — 2026-10-29.)
     They start exactly where they stood and fight over the crown: the others
     go for the wearer, a fallen wearer drops it for the next, and while the
     crown is out it is the only glyph above a head (no weapon glyphs). The
     last one standing, crowned, disappears into the gray.
- **The player authors but does not control** (Act 2). *Which* three characters
  you lost, with *what* gear, decides the field — then canon resolves it. The
  battle should be deterministic (seeded — the mulberry32/DemoSystem seam
  exists): the verdict was written the moment the third character was lost.
- This is the commentary made mechanical: the player's three powers contend
  without the player, every swing resolved by code they never touched — and
  when the last one falls, the authors' names appear. The game ends by showing
  its source.
- **Act 1's foe — the Grasp** (2026-11-03): after the warm-up waves, a climb up
  a mountain. Great Hands grip the North Barrier and grab at the Trine; when
  they flee, the barrier breaks and the world scrolls north past a Galaga-style
  Clutch of small hands, then faster under massive Fingers that must be beaten
  back above the Trap Line. At the Summit the north wall returns, the south
  stays open a moment, then closes, and the camera zooms in: the Gray King comes.
- **Status (2026-11-08)**: built end to end. The third gray mist-out enters the
  Mist Battle with the real snapshots (the CheatMenu BOSSES entries still roll
  random characters). The Gray King closes Act 1 under control; taking its
  crown holds the Trine still 1.5s. Act 2: the three fight fresh (full HP,
  their snapshotted gear, standing where Act 1 left them), weapon-driven
  (nearest rival, slot by range, own roll, own consumables), seeded from the
  snapshots, over the Gray Crown. The crowned victor stands a moment, then the
  gray mist closes over it and the run closes on the Crown Ending (GLOSSARY.md
  "Ending", 2026-11-18): GAME OVER in white, then
  INHERITOR FOUND; no credits, then the title. Losing the last living character
  with fewer than three lost closes on the Mist Ending instead: GAME OVER in
  gray, then ONE HERO TAKEN / TWO HEROES TAKEN.
  A 90s stalemate cap on Act 2 crowns the wearer, else the highest HP share.

### Endings (restated 2026-10-09 — supersedes the Win/Know/Yield list)

In the author's words: *"Mist Battle was always the false ending, this is a
mistake. The 'true ending' was always completing the THREE room. The 'pure
ending' was always completing the THREE room with the PURE items, unlocking the
way south, which gives the EXIT command in puzzle form."*

1. **False ending** — the Mist Battle (above).
2. **True ending** — completing the THREE room.
3. **Pure ending** — completing the THREE room with the pure items (the True 3:
   `⫧` `⊙` `🜛` — the Holy Hammer only, since 2026-12-27; the Onyx and Cinder Hammers no longer count). It unseals the way south of REST, and what waits there gives
   the **EXITGAME** command (alias CLOSEGAME; called EXIT until 2026-10-25) in puzzle form.
4. **The non-ending conclusion** — EXITGAME itself: the player leaves the game and
   becomes the creator. See "Path to Canon."

The zone bosses, once beaten, lead the player to the Gray: this is the
**warrior's path** (author, 2026-11-08). Paths always refer to paths "to the
Gray." *(Open: how this reads against "Red — the Warrior's path" below.)*

The Three's voice in its room (talk words, the True 3 riddles, wishes and **GIVE**,
which trades a Three Room slot for a wish word and begins a Cursed Run) is planned
in `three-voice-plan.md`.

### The pure three — JUDGMENT, TRUTH, PURPOSE

*(Stated by the author 2026-12-24. Not built: `TRUE_THREE` still holds the old
items. Supersedes the item list in "Endings" above once built.)*

The True 3 all point towards **purity**. Each answers one of the three powers
with its antithesis, and leaves the player dissatisfied with the power it
answers.

| Power | Antithesis | Pure item | How it becomes pure |
|---|---|---|---|
| Instinct | **JUDGMENT** | Holy Hammer (new) | Forged from the Cinder Hammer and the Chained's Sacred Alloy (`dungeon-boss-red.md`). Double damage against the undead. |
| Experience | **TRUTH** | Spectacles `⊙` | Obtained by purifying the Maze. |
| Convention | **PURPOSE** | "Redemption", the Uncurse Potion (new) | Redeeming the Cursed Run, the "longest quest". Replaces the Mana Potion, which is too common. |

- **JUDGMENT** makes it likelier to get all the way north to the Gray Crown. If
  the Gray King is defeated with it, there is a **secret ending**: a
  conventional one, with real dialogue from the King before he expires. "A
  manifesto on hopelessness in the pursuit of ambition."
- **TRUTH** leads to the spoken word, and so to speaking with the THREE
  directly, which reveals its treacherous and malcontent nature.
- **PURPOSE**: the Witch, the Three Room and the rest of the Cursed Run imply a
  doomed protagonist, drifting death by death towards the Gray Crown. That path
  comes from following the conventions of game design. The effort to subvert
  them meets **REVELATION**: there is a path other than North, the direction
  the music and the THREE's speech keep sounding. PURPOSE is the word;
  REVELATION is kept beside it as a narrative term.
- **The Cursed Run exists to be redeemed.** The Alchemist, the Errand, Rusalka,
  the Jeweler and the Bridge Worker each play a part. Redemption removes one
  cursed slot and ends the Cursed Run. **It works once.** Anything that would
  begin a Cursed Run after that destroys the player: a brutal animation in which
  the gray power tries to overtake them again, obliterates them instead, and ends
  the run. Nothing warns the player first *(decided 2026-12-24)*; every Wish,
  REVIVE and CONTINUE included, would begin one.
- **What Redemption undoes** *(decided 2026-12-24)*. Broken slots mend from right
  to left, so the one it restores is the rightmost broken quick slot. The THREE
  room can be found again, REST reopens and heals. Nobody comes back, except as
  below. Whoever remains has unique dialogue.
- **What becomes of the people** *(decided 2026-12-24)*. Whoever the
  player didn't save expires; redemption comes too late for them.
  - The **Errand** is corrupted during the Cursed Run, but remains, and can
    witness the redemption: a truly neutral NPC whose attitude towards the
    player changes. Under the curse it is irate and doesn't trade. Every
    interaction angers it, and if the player keeps on it turns violent. On an
    additional visit to the E room it is a miniboss, rendered gray, cycling
    between the AI and abilities of several magic-user NPCs.
  - The **Bridge Worker** is murdered, building the bridge without the player.
  - The **Jeweler** and the **Alchemist** expire from exposure if they were never
    saved. Saved before the curse, they remain through it as grateful allies,
    and each speaks from their own search:
    - The **Alchemist** was already searching for the purification, so he can
      recognize in his friend that he needs it, that something is wrong.
    - The **Jeweler** is searching for eternal youth (implied: she is
      middle-aged). She mentions that the player's pale appearance could be
      assuaged by diamond dust.
  - The Camp companion, the Wise Person and every shopkeeper never return.
  - **Rusalka's** own redemption path is unwritten. It stays in the design, but
    out of scope for 1.0.
- **How Redemption is made** *(decided 2026-12-24)*. A Purified Potion infused
  with fairy dust, which is crafted from a Pearl Shard and Diamond Dust. (The
  user first said a Diamond; Diamond Dust is inferred from the Jeweler's clue.)
  A Diamond Dismantles into two Diamond Dust at the crafting table's center
  (built 2026-12-24). The dead hold clues, not the parts. Each lies
  where they would have been met alive; the player may even expect to meet them:
  - The **Alchemist**, if he was never rescued: a Quagmire visit during the
    Cursed Run shows only his body. "He's dead. A note is clutched in his fist: 'If it
    could be purified...'" It points to Hot Water's link with purity.
  - The **Jeweler**, if never saved, lies dead with Pearl Shards and diamond dust, too minuscule
    to carry.
  - The **Bridge Worker** is a mangled body, clothes torn as though pilfered: a
    hint that a purity ingredient, a Diamond, was on them.
  - The **Fairy King** can help further. A Diamond used in the Fairy Fountain
    summons him. He explicitly acknowledges that an uncurse exists, but doesn't
    name it. The name Redemption is revealed only upon pickup. He also grants
    fairy dust, but only to one who knows magic: an active magic meter, so the
    Yellow Mage qualifies from the start. The dust replaces the sprint blessing a
    Diamond gives, on every run. To anyone without magic he simply refuses the
    dust, and that's enough. The Fairy Fountain isn't required for Redemption, so
    it can stay unreachable during a Cursed Run.
  - Holding a Pearl makes fairies likelier to appear, on any run.
- **The words are written, but only in the cipher.** The Pyramids write JUDGMENT,
  TRUTH and PURPOSE on their floors, read with Spectacles: Red writes JUDGMENT,
  Cyan TRUTH, Yellow PURPOSE, matching the THREE room's frame colors. Green
  writes CHARITY. Gray writes **ESCAPE**, "the surprising antithesis of STRIVE"
  (adjacent: determination, pursuit).
- Together the three call to veteran indie players that their definition of
  "game" may be narrow, and obscured by spectacle and graphics.
- None of the six words appears in the game yet as one of these ideas.

*Observation, not the author's: the three line up with the Legend's registers
(Justice, Truth, Help), and the old True 3 already did. The hammer is Red's
Justice, Spectacles are Cyan's Truth, the Mana Potion is Yellow's Help.*

### Path to Canon — the CLI

*(Stated 2026-10-09.)* The true point of the game is to **exit** to a CLI,
where the player writes their own story by understanding and manipulating the
canon, reshaping the entire run. "You have 'won' by making the game into
whatever you want it to be." The player becomes the creator.

- **The way out is a word.** Typed anywhere, any run, by anyone who knows it:
  `EXITGAME` (or `CLOSEGAME`, or just `CLOSE`). The THREE asks `ARE YOU SURE?`; any affirmative closes the game. The
  pure ending is where the word is learned — knowledge is the only gate, and
  the save file stays mental right up to the exit.
- **The CLI.** A `>` prompt, always center screen, with a blinking cursor.
  `HELP` lays its commands out as a plain table (no lines, just text). `LIST`
  shows every editable file and executable. It is a menu-based metagame in its
  own right — not a real terminal, but what a non-technical person would want
  one to be: accessible and mind-expanding. Every editor is a table navigated
  with arrows and SPACE/SHIFT; toggles and numbers are values stepped through.
- **☠ PURE ROGUE** (U+2620) is the game's executable — listed in `LIST` as the bare glyph `☠`, no name. Selecting it
  relaunches the game. This is the non-ending conclusion.
- **Canon Edits persist** across death and reload — the one exception to the
  no-persistence law, and only for what the player authored in the CLI. Runs
  still reset completely. `FORGET` erases every Canon Edit and returns the
  virgin game. These changes effectively "break" the game, making it infinite
  and, more importantly, a **human tool**.
- **What can be rewritten**: character names, cheats, weapons (created and
  edited, craftable by a recipe the player assigns), and a blank `Story.md` —
  writing in it adds the **Storyteller**, an NPC who sits by the campsite fire
  (the Camp room's campfire). He tells one line at a time each time you interact with SPACE,
  three lines of the story per meeting, and the next meeting picks it up. Every dev/debug tool is meant to migrate
  here over time.
- **How this sits with Canon's representation rules**: the CLI is not in the
  world — the player has left it. Canon is still never named or itemized
  *in-world*; what changes is that, outside it, the player holds the pen.

### Death's inevitability — and the Infinite Loop

The game's initial hypothesis — the one every system teaches — is the obvious
one: **death is inevitable and a lesson; there is no escape.** Permadeath, no
persistence, gray as the sink where every path drains. The world states it as
law.

**Canon implies otherwise.** Code does not have to halt. The real-world
precedent is Pac-Man's level 256: a win state achieved where one was never
intended — players outlived an unbeatable game not through its rules but
through its arithmetic. The deepest reading of canon finds the seam where the
world's one absolute law breaks.

**The Infinite Loop** is this game's level 256: a hidden state in which the
run simply does not end. It is not an ending — it is the refusal of all
endings, and it completes the geometry: three endings are the vertices, and
the loop is the center — belonging to canon, never listed, never acknowledged,
never intended. *In fiction.*

Design rules:

- **It must read as a glitch, not a feature.** Discovered the way kill screens
  were: by pushing past where the design ends. No achievement, no text, no
  acknowledgment anywhere in or out of the game.
- **Corruption is its aesthetic.** As the loop deepens, canon's signatures
  degrade: the alphabet breaks down, letter templates render garbage glyphs —
  at depth 256, half the room is noise (the direct homage). The world decays;
  the player persists.
- **Death is suspended because death was designed.** Past the design's edge
  the world can no longer execute its own law — threats generate inert, broken,
  glyph-garbage. The player is immortal not by blessing but by the world's
  failure. The kill screen kills the *game*, not the player.
- **The only exit is voluntary.** Turning back, or the refresh that resets
  everything (no-persistence law holds — the loop is run-scoped). The one death
  canon cannot suspend is the player's real-world choice to stop. Outlive the
  design and mortality is handed back to the only place it ever really lived.
- **The double irony is the message.** Pac-Man's 256 was genuinely unintended;
  this one is *designed unintendedness*. Even the escape from canon's law is
  canon. No matter how far outside the rules you go, you are still inside the
  author.

**Trigger — open decision.** Two candidate shapes, recommended in combination:
(a) *endurance* — push a zone's depth far past the designed band, faithful to
the homage (255 levels of just not stopping); (b) *knowledge seam* — a
deliberately planted overflow/off-by-one in a depth counter or exit-letter
sequence, findable only by canon-level reading of the systems. Recommended:
the seam that opens the corridor is knowledge; walking it is endurance.

### The true power: Choice

Above the triad, above even canon: **freedom of choice — wielded alone by the
player, granted by the designer.** Canon restricts the player absolutely, but
only *as long as they choose to play*. Every moment of play is consent
renewed; quitting was never an escape from the game — it is the exercise of
the one power the game never owned.

This resolves the hierarchy into a circle:

- The **triad** are powers *of* playing — derivations of canon.
- **Canon** is the power of the design — absolute inside the game, void
  outside it.
- **Choice** is the power of *whether* — and the designer's deepest act of
  authorship is granting a power that outranks authorship. The restriction is
  the gift: choice with nothing to push against means nothing. Canon restricts
  *so that* choosing to play means something.

Two forms, only one of them free: every in-game decision (which exit, whether
to toss the coin, whether to keep walking the loop) is choice exercised
*within* canon's walls — choosing among options the designer wrote. The
unbounded form is the one outside the walls: keep playing, or stop.

Geometry: the triad are the vertices, canon the implied center — and choice
has no *point* on the figure because it is not a location. It is a
**direction: SOUTH.** The compass repeats the figure: three ways deeper
(N/E/W, into canon's world), one way out — and where the triangle's +1 (the
center) belongs to the designer, the compass's +1 (south) belongs to the
player.

**South is the freedom axis.** Every step south is more freedom. A combat
room offers N/E/W deeper or S back — continue or stop, asked again every
room, answered without words. REST is the first true station: the gameplay
loop genuinely paused — no enemies, no clock. And the axis must not stop
there:

- **Design rule — always a suspicion of further south.** Every south station
  should hint, without ever confirming, that further freedom is gated further
  south. The axis must never visibly terminate: south-facing geometry that
  reads as a sealed passage, a gate with no key, a road that leaves the map.
  The asymptote of the axis is the screen edge — the southernmost point is
  the player's own chair, and that final gate can never open in-game because
  the player is already standing outside it.
- **Sustain the suspicion economy.** A suspicion never once rewarded
  eventually dies. Recommended: at least one real "further south" exists — a
  deeper rest, a revelation room (candidate home for hidden neutral rooms,
  the Triangle Room included) — discovered rarely and unforgettably. And *it*
  hints south too.
- **Rule — secret South Entrances hint at the southern escape ending.** A
  south exit that is hidden until found (the Sunken Ship's Slow Glint is the
  first) is never only a shortcut: by rule it is a hint toward the southern
  escape ending.

**The cardinal directions carry fixed meaning** (2026-10-28). The exits
keep them everywhere, so the lesson the Compass Rose (green P) teaches is
true across the game:

| Direction | Meaning | Rule in the exits |
|---|---|---|
| North | the Ridge, toward Gray | `R` is only ever a north exit |
| East | the Ocean | the third east in a row is always `O` |
| South | REST, reflection, Choice | always REST; never shows a letter |
| West | Canon, the written | **open**: no room rule or destination yet |

`N` (North) is the red herring: a room named for a direction it doesn't
face.

Representation rules otherwise mirror canon's — never named, never itemized,
no meta text — with the remaining signatures already live in the design:

- **Arcade purity is the grant made generous**: no autosave, no lock-in,
  instant reset — leaving is always free, returning always costless. The
  no-persistence law is not just roguelike discipline; it is the designer
  refusing to hold anything hostage.
- **The Infinite Loop is its proof-chamber**: with death suspended and endings
  refused, choice is the only force still operating ("the only exit is
  voluntary," above).
- **The Mist Battle honors it in the negative** *(now the false ending — see
  "Endings")*: it is the one
  where choice is finally surrendered — no input in its second act — and only then does the
  designer appear, in the credits. The player's power and the designer's power
  meet exactly once, at the end: one yields, the other signs.

The commentary completes: the triad is *how* people play, canon is *what* they
play, and choice is *why* — nobody is compelled to play a game, and that
freedom is what makes any of the mastery mean anything at all.

---

## The four paths

The four colored zones are not biomes — they are **paths**, each defined by a
human drive and a *mode of acting in the world*. Green sits at the center;
red / yellow / cyan are the three petals around it.

| Zone | Name | Path | Word | Verb | The chase | "Class" | Mascot / anchor |
|------|------|------|------|------|-----------|---------|-----------------|
| **Green** | Verdant Wilds | **Verdant** | **Greed** | *Acquire* | Gold | Hoarder / Merchant | The crow + the well |
| **Yellow** | Stormlands | **Mage** | **Storm** (energy) | **Channel** | Power | Mage | Conductive storm |
| **Red** | Scorched Wastes | **Warrior** | **Reaction** (impulse) | **React** | Glory / strength | Warrior | Kinetic hazards |
| **Cyan** | Frozen Peaks | **Scholar** | **Stillness** | **Anticipate** | Knowledge | Scholar | The rabbit |

**Gold · Power · Glory · Knowledge** — the four oldest reasons anyone walks into
a dungeon.

### The spine: three relationships with time

Red's word is the keystone, because naming it reveals what the petals *are*.
Each path is a different answer to the question **"how do you act?"**

| Path | Verb | When you act | Tempo | Agency |
|------|------|--------------|-------|--------|
| **Cyan / Scholar** | **Anticipate** | *Before* — observe, wait, the world reveals | Slow; you set it | You yield to the world |
| **Red / Warrior** | **React** | *During* — the world hurls, you answer in the instant | Fast; it sets it | The world assaults you |
| **Yellow / Mage** | **Channel** | *Through* — manipulate essence, the world is your medium | Chaotic; co-created | You wield the world |

Greed (green) underwrites all three — there is reward to take in every mode.
Death (gray) ends all three equally.

---

## Green — the Verdant path (Greed) · CENTRAL

Greed is the **gateway drive**: the easiest motivation to feel, so the starting
zone uses it to teach the player to *want*. Green overlaps every other path
because all dungeon-delving is partly acquisitive.

**This is already the most-built theme in the game** — a give-to-get *ritual
economy of offering*, not just "pick up coins":

- **Coin** ingredient (`c`, `hasCoin()`) → crafted **Infused Coin** (`¤`),
  **Lucky Coin**.
- **The Well** (W room): throw a coin in → luck / crit ritual (`wellCoinAnim`,
  spinning-coin arc + flash).
- **The Fountain** (F room): throw a weapon to the fairies → upgrade or refusal.
- **Gems**: glittering rocks shatter into gemstones (`spawnGemstone`); gem wand.
- **Camp NPC**: pay a coin → hint or hire (`CampNPCSystem`, well-style arc).
- **The crow**: a literal hoarder that surrenders its shiny when startled, or
  bonds as a companion when fed (`Crow.js`).

Greed runs **both directions** — the urge to hoard *and* the rite of spending.
The crow is its mascot: greed you can hold in your hand and bribe.

### The permadeath koan

The game has **no persistence** — death resets everything (by design;
`PersistenceSystem` is permanently disabled). So Greed-to-*keep* is a trap the
game can never reward. The only wealth that survives a run is the *knowledge of
how to convert it* (coin→luck, weapon→upgrade, gem→power). Green teaches you to
want; the other paths teach you the hoard was never the point. Green and Cyan
are secretly the same lesson from opposite ends.

---

## Yellow — the Mage's path (Storm) · CHANNEL

**Storm = chaos + energy.** The player *is* the storm: the zone stacks
conductive objects and combat arcs lightning through them.

- **Environment** — forces act *on* you (wind, rivers push, lightning). *Note:
  the ambient storm (`SandstormSystem` — one room-wide wind direction + occasional
  lightning) is on main; the Storm Eye boss adds local, shaped Wind Fields
  (`WindFieldSystem`).*
- **Combat** — magic-weighted: energy, chain, ranged.
- **Puzzle** — the *essence & nature of the elements*; conductivity, element
  interactions; the connective thread into the game's larger mystery.

**Build status (this branch):** spawn tables `['lightning','storm']`,
conductive `objectWeights` (crystal `*`, metal box `B`, electrified puddle `~`),
and combat chain lightning (`CombatSystem.createChainLightning`,
`ExploreRenderer.drawChainArcs`) all exist. The "storm" feeling is currently
**emergent** from those — combat lightning + palette + naming — rather than an
ambient weather system.

---

## Red — the Warrior's path (Reaction) · REACT

The only path where **the environment has agency.** It doesn't wait to be
observed (Cyan) or channeled (Yellow) — it *comes at you*. Mastery is the
split-second answer.

**Signature loop:** `provoke → react with the right tool → the hazard becomes
your weapon.`

- **Environment** — kinetic hazards that double as weapons: rolling rocks
  deflected back with the matched tool; spreading lava lured across; spewing
  craters read and exploited.
- **Combat** — decisive force, reflex, confrontation.
- **Puzzle** — **kinetic redirection.** Inject a hazard + a tool-match into a
  room and the reactive answer *is* the solution. Canonical example: deflect a
  **rolling boulder** with a **hammer** (`INTERACTION_TYPES.BLUNT` — the "right
  tool"; a blade or bullet won't turn it) into a **blocked cave**, smashing it
  open. Built by **augmenting Green's U room** (Underground — passive foraging)
  into an active forced entry; the cave yields gems (an R-room drop), making it
  the **Green × Red "Raider"** overlap in room form. See *Augmentation* below.

**Red is the Mage's mirror:** both turn environmental hazards into weapons, but
Yellow does it by *deliberate placement* (premeditated, essence-driven) and Red
does it by *reflexive redirection* (in the instant). Same materials, opposite
mind.

**Build status:** Red is already the most environmentally-developed zone — the
*only* one with a real `environmentalFeatures` block (`zones.js`): lava
(`liquidType`, `liquidDamage`), `mudBeds`, `rockVariants`, `grassDensity`. And
**`BoulderSystem` already rolls cardinal-direction boulders in red rooms**
(contact damage + knockback, red-zone-gated, already wired into `BossSystem`
via `triggerBoulderRain`).

### Boulder deflect — confirmed mechanic & build arc

The canonical Red puzzle, fully specified:

- **Hammer hit** (`attack.canSmash` — the "right tool") **redirects + empowers**
  a rolling boulder: snaps its heading to the cardinal axis away from the player
  and doubles **speed and damage**. The hazard becomes the player's weapon.
- **Deflector rocks** turn a boulder 90° on contact — **intrinsic to the
  boulder, empowered or not.** Normal boulders bounce to *teach* the rule;
  empowered boulders bounce so a charged one can be *routed*.
- **The cave wall's HP is the gate:** above a normal boulder's damage, at/below
  an empowered one's — so only a hammer-charged boulder breaks through. The
  deflector rocks teach *routing*; the cave's toughness teaches *empowerment*.
  No tutorial text.
- **Reward:** breaking the cave opens a **deeper underground alcove with
  chests** — a bigger payoff for the harder route (the Green × Red "Raider").
- **Mastery payoff = the boss room.** `BossSystem` already rains boulders, so a
  player who learned the deflect turns the boss's own barrage into the kill.
  Arc: *introduce → bounce teaches routing → cave teaches empowerment → boss
  rewards mastery.*

**Build status:** Phase 1 (deflect + empower) and Phase 2 (deflector rocks)
**built** in `BoulderSystem`. Boulders carry `vx/vy/empowered/lastDeflector`;
hammer strike redirects + empowers; 4 elbow deflectors (`7`/`r`/`L`/`J` =
NE/NW/SE/SW, in `BACKGROUND_OBJECTS`) bend a boulder 90° between their two open
sides or stop it on a solid side. Not yet built: breakable cave wall + chest
alcove (Phase 3), red-augmented U-room layout that places the puzzle (Phase 4),
and in-room **placement** of deflectors (currently no spawn path — needs Phase 4
or a cheat-spawn to test). The deflect reuses the `ChargeMechanic` /
`ParryMechanic` knockback seams.

---

## Cyan — the Scholar's path (Stillness) · ANTICIPATE

Stillness here is **not** a threat — it is a discipline the zone trains:
**restraint, observation, focus.** The reward for stillness is *seeing what the
hurried miss*. Cyan's currency is **knowledge**, which is also the game's only
real save file — making Cyan the zone that themes the whole game's philosophy.

Cyan **most emphasizes the Environment pillar**: the world is a field of
mysteries that hide from motion and open to stillness.

- **Environment** — phenomena that only reveal to the patient observer: tracks
  that resolve when you stop; frost patterns that finish drawing; things under
  translucent ice; creatures that freeze when you move.
- **Combat** — control, precision, patience (stasis / read-and-punish).
- **Puzzle** — preservation: thaw to release what time froze; read frozen
  tableaux; "COLD AND ANCIENT."

### The rabbit — the Scholar's mascot (design intent)

A **neutral** creature (belongs in `NeutralRoomSystem` — enemies demand motion,
observation demands safety) that burrows when the player **moves** and reemerges
when the player holds **still**. It is the deliberate inverse of the crow:

| | **Crow** (Green / antechamber) | **Rabbit** (Cyan / Scholar) |
|---|---|---|
| Reacts to | Your **aggression** | Your **motion** |
| Returns when | A **timer** elapses (its clock) | *You* hold still (your discipline) |
| Rewards | **Generosity** → companionship | **Observation** → discovery |
| Lesson | "The world responds to how you treat it" | "The world reveals to those who hold still" |

Both teach with **zero text** (non-instructive, per CLAUDE.md). The crow returns
on *its* schedule; the rabbit returns on *yours* — that single difference is the
whole Scholar's path: the player, not the world, holds the key, and the key is
restraint.

**Arcade-purity guardrail:** never gate progress on standing still. The reward
must be **visible and optional** — the impatient player passes through and loses
nothing they needed; the scholar *notices*, waits a beat, and gets a bonus.
Waiting must feel like anticipation, never a loading screen.

---

## The Venn — overlaps between paths

The zones already blend mechanically: `ZoneSystem.getBlendedEnvironmentColors()`
cross-fades palettes on transition, and each zone lists `alternativeZones` it
bleeds into. So the overlap regions are real — the **transition rooms** where
one path is becoming another.

### The three petal-overlaps (secondary archetypes)

| Overlap | Blend | Archetype | Feel | Existing seam |
|---------|-------|-----------|------|---------------|
| **Red × Yellow** | Force + Power | **Spellblade** (*Fury*) | Two "loud" paths fused → overwhelming offense; the blade that carries the storm | Gem wand, elemental/infused weapons |
| **Yellow × Cyan** | Power + Knowledge | **Sage / Arcanist** (*Mastery*) | The quiet caster; power through comprehension, not raw channeling | Conductivity / essence puzzles |
| **Red × Cyan** | Force + Observation | **Hunter / Duelist** (*Discipline*) | The held breath before the kill; **the parry** = anticipate-then-react | **`ParryMechanic` already exists** |

Red × Cyan is the richest because Red and Cyan are *tempo opposites* (loud/fast
vs quiet/slow). Their overlap is built from contradiction: coiled stillness
releasing into force. **The parry is literally Anticipate + React fused.**

### Green's overlaps (greed in everything)

- **Green × Red** → **the Raider** — take wealth by force.
- **Green × Yellow** → **the Artificer / Alchemist** — *make* value (gem wand,
  Infused Coin; lead into gold).
- **Green × Cyan** → **the Treasure-Hunter** — *find* hidden wealth by looking
  (the rabbit that digs up a cache lives here).

### Overlaps as room augmentations

The concrete answer to *"what **is** an overlap, mechanically?"*: a petal does
not invent room types from scratch — it **augments an existing Green archetype
by injecting its verb.** Same room, new stance. This reuses the letter-template
system (`letter-template-system.md`) instead of hand-building rooms, exactly the
system-level move CLAUDE.md asks for.

Worked on Green's **U room** (Underground — passive foraging):

| Augment U with… | Verb | The beat | Overlap |
|---|---|---|---|
| **Red** (kinetic hazard + tool-match) | React | Deflect a boulder into the blocked cave to break it open | **Raider** — take buried wealth by force |
| **Cyan** (reveal-on-stillness) | Anticipate | The cave opens only to the patient (the rabbit digs it out) | **Treasure-Hunter** — find hidden wealth by looking |
| **Yellow** (conductive medium) | Channel | Chain lightning through the cave to crack it | **Artificer** — make value through power |

So the Venn overlaps and the room-augmentations are the **same idea at two
scales**: a Green room wearing a petal's verb. Reusable rule — to build a petal
puzzle, start from a Green archetype and add the petal's verb as the solution.

**Still open:** do the overlaps *also* surface as **hybrid character classes**
(note `Cryomancer`, `Storm Caller` already in the character roster), or only as
augmented rooms?

---

## Gray — the terminus (Death)

*(Gray's word is **STRIVE**, stated by the author 2026-12-24; adjacent:
determination, pursuit. Its antithesis, ESCAPE, is what its Pyramid writes.)*

Gray (Realm of the Dead) is **not a petal** — it is the *sink* beyond the
diagram, where every path drains. Death is the one thing all four drives share,
and the engine already enforces it: `hardMode`, `noRest`, no persistence.

The Raider's plunder, the Sage's mastery, the Hunter's discipline, the hoarder's
gold — gray takes all of it equally. It is the thematic punchline: the paths
spend the whole game arguing about what's worth chasing, and gray answers *none
of it survives — only what you learned*. That loops the endgame back to the
Scholar's currency (memory) and the game's one real save file. The cosmology
closes on itself.

*(This is the game's stated law — its initial hypothesis, not its verdict.
Canon implies otherwise: see "Death's inevitability — and the Infinite Loop"
in the Power of 3 section above.)*

---

## How to use this doc

When proposing a zone feature, ask:

1. **Which word does it say?** If it doesn't say the zone's word, reconsider the
   zone — or the feature.
2. **Which verb does it reward?** Anticipate / React / Channel / Acquire. A
   feature that rewards the wrong verb fights the zone's tempo.
3. **Does it reward knowledge or shortcut it?** (CLAUDE.md core test.) Cyan and
   the permadeath koan make this the spine of the whole game.
4. **Non-instructive?** Teach through behavior, like the crow and the rabbit —
   never through text.

What the player brings in — the conventions they arrive with and what fills
the silence — is read in [`player-expectations.md`](./player-expectations.md).

**Build-readiness, highest to lowest:** Green (greed economy largely built) →
Red (only zone with `environmentalFeatures`; kinetic hazards are extensions) →
Yellow (emergent storm exists; ambient weather on a separate branch) → Cyan
(palette only; rabbit, sliding, thaw all design intent).
