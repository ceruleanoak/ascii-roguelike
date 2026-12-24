# Open Beta (v1.0) Scope

Audit of 2026-12-24 at `947825d`. The target is **feature complete in the current state**: everything the game already shows or promises works, sounds and pays off. New ideas wait.

Bug numbers point to `known-bugs.md`. Those rows were read, not reproduced again. Delete a line here when it ships. Section 1 was ratified by the user on 2026-12-24. Design notes for its entries live in `planning-inbox.md`.

## 1. Content to build for 1.0

| Item | What happens today | What it needs |
|---|---|---|
| **Four Dungeons can't be finished** (#618) | D rooms spawn in every zone, boosted in Gray (×2) and Red (×1.5). The Pyramid is the only way into the Vault, and only Green's has content (`src/data/legendOfThree.js`). Elsewhere it shows three empty Slots and the Vault never opens. | A Pyramid per zone: three hidden quests or mechanics that teach the antithesis of the battle below, plus the secret word on its floor, which points towards the pure ending. **Red:** all three items exist (`⊥` `❋` `✦`). **Yellow:** needs the Conductor's Rod. **Cyan:** needs the Haunted Clock (a weapon, effect undesigned) and Prayer Beads. **Gray:** needs its Help item; Bone Dust is tentative and breaks "Justice is a weapon". |
| **One Dungeon Boss for five zones** | All five recipes say `boss: green`, so every Vault holds the Hoardmaw. | A boss of its own for Yellow, Red, Cyan and Gray, each with a challenge that tests what its Pyramid taught. |
| **Hoardmaw's challenge** | Touching its coins costs 10 HP and it stays, passive and killable. | It escapes if the player takes the coins. |
| **Witch** | Curses the player into a frog and asks for "the heart of the Maw of Greed". No heart exists, there is no turn-in, and she isn't met in the Quagmire. Little points at making her hut sit. | A rework of the whole interaction, so that it points at the Green Dungeon's hidden boss. |
| **Exit-letter warp** | B-O-S-S changes the zone's depth and shows nothing. | An indicator that it happened. |
| **The pure three** | The THREE room accepts the Onyx or Cinder Hammer, Spectacles and Mana Potion. | Holy Hammer, Spectacles won by purifying the Maze, and the Uncurse Potion "Redemption" (`zone-cosmology.md`, "The pure three"). |
| **Redemption, the longest quest** | A Cursed Run can't be redeemed. It shuts the Three Room and closes off most of the people the quest needs. | A quest through the Alchemist, Errand, Jeweler and Bridge Worker. The Bridge Worker dies, and so do the Alchemist and Jeweler unless they were saved before the curse. Rusalka's own path is not in 1.0. |
| **Paths to Gray** | Several exist, never reviewed together. | A cleanup and refinement pass. |
| **Gray King's secret ending** | He dies without a word and Act 2 follows. | Dialogue and an ending of its own when the Holy Hammer defeats him. |
| **Pure ending** | The True 3 should unseal South of REST. That phase is unbuilt, so one of the three endings is missing. | Every Dungeon and the pure three finished first. Then design what South is and how it teaches EXITGAME. |
| **Gray Vault key** | Opens with the Skull Key, which has no source outside a Dungeon. A Bomb does open it. | A key source, or accept bomb-only. |

## 2. Sound

The full catalogue is `sound-backlog.md`: 43 placeholders, 6 names with no sound behind them, and the silent events that have no placeholder yet. The user makes and picks the sounds over time.

Possible files in `~/Downloads`: `death.wav` and `death-2` to `death-29.wav` (29 different sounds, dated 2026-12-19) for enemy deaths, and the Pure Rogue Yellow A/B and Gray Test bounces for music. The four `motif-*.mp3` files ship but are switched off on purpose (`MOTIFS_ENABLED`). The Zelda, Mother 3 and commercial tracks in that folder are other people's recordings and can't ship.

## 3. Items and rewards that don't deliver

- #162 Ruby Whip doesn't exist; its recipe gives a Primal Potion.
- #171 Fishing never grants the Empty Bottle or Fairy.
- #350 Max-HP gains vanish at the next room.
- #610 Ocean pedestal can fail to appear, which blocks the Sunken Hold's reward.
- #174 Three of four Alchemy starter potions have no distinct effect.
- #329 Venom Pistol's lifesteal, #326 gun range and #201 six bows' arrow glyphs are ignored.
- #65 Weak-tier rare drops can't happen. #218 the Sniper's drop pool is empty. #90 `*` formations drop nothing.
- #425 Thick Fur and Bullwhip are out of reach. #426 four items can never be stocked by the shop.
- #585 The Discovery gift doesn't scale.
- #473 Most passives have no Passive Indicator (each word is the user's call). #15 Path Amulet's announcement never shows.
- #234, #244 Two documented Yellow Ascent behaviours are missing or partial.

## 4. Bugs that can spoil a run

- **Death and progress:** #596 unexplained instant death, #598 zone boss skipped, #593 sealed exits, #466 empty room after an interior death, #503 Red boss head stays hidden, #501 no red exit from the Red Ocean.
- **Combat rules:** #321 frozen/stunned/asleep interrupts never fire, #323 puddles last half as long as authored, #166/#597 burn, poison and slow do nothing to the player by some routes, #559 knockback speeds up an attack.
- **Bosses:** #259 Giant Slime can be melee-spammed, #213/#214 Red boss movement and its unreadable first phase.
- **Audio:** #156 tab audio dies after a long session, #266 music stuck after death.
- **Performance:** #410/#500 slowdown in the Grass room, #608 exit letters flicker.
- **Companions:** #611 rats and golems frozen in REST, #208 companion wedged on a wall.

## 5. Playtests still owed

Pinboard #5, 6, 7, 9, 10, 11, 22, 24, 25, 26, plus Gray roster tuning (#102) and status-effect numbers (#186).

## 6. Release housekeeping

- Page title is "ASCII Roguelike"; there is no favicon or share preview.
- Unifont loads from a third-party CDN, so the game's main font depends on that site staying up. See also #591.
- `package.json` already says 1.0.0. There are no git tags.

## 7. Not in 1.0, or non-essential

Ruled out by the user 2026-12-24: the Hatter (removed), the Rainbow Stone, and the Moon Pearl's purpose. The Sunken Hold still gives the Pearl, and it still does nothing.

Non-essential, not ruled out (user, 2026-12-24):

- Forgotten Memento, X-room signpost, rolling-rock hazard.
- CLI later slices and the weapon-system rework for the CLI weapon editor.

Proposed as out, not yet confirmed:

- Dungeon editor Graph mode and the Dungeon Item weighting (dungeon-rework-plan Phases 7 and 8).
- Queued spells in `spell-catalogue.md`.
- The Infinite Loop trigger, still an open decision in `zone-cosmology.md`.
- Enemy motifs and internal cleanups (#603, #245, #189, pinboard 1-4, 20, 21).

## Order

1. Design the Dungeons: the Pyramid and boss for each zone. Red first, since its three items exist.
2. Witch rework and the exit-letter warp indicator. They depend only on Green.
3. Build the Dungeons, one zone at a time.
4. Paths to Gray, then Redemption, the Holy Hammer, the Maze and the Gray King's ending.
5. Pure ending, once 3 and 4 are finished.
6. Alongside: sections 3 and 4, playtests, and sounds as they are made.
7. Housekeeping last.
