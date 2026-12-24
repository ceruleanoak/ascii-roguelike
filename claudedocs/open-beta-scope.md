# Open Beta (v1.0) Scope

Audit of 2026-12-24 at `947825d`. The target is **feature complete in the current state**: everything the game already shows or promises works, sounds and pays off. New ideas wait.

Bug numbers point to `known-bugs.md`. Those rows were read, not reproduced again. Delete a line here when it ships. The In/Out calls in sections 1 and 7 are proposals until the user ratifies them.

## 1. Unfinished content the player can already reach

| Item | What happens today | What it needs |
|---|---|---|
| **Dungeons outside Green can't be finished** (#618) | D rooms spawn in every zone, boosted in Gray (×2) and Red (×1.5). The Pyramid offering is the only way into the Vault, and only Green has one (`src/data/legendOfThree.js`). Elsewhere the Pyramid shows three empty Slots and the Vault never opens. | A Legend of Three and a floor word per zone. **Red:** all three items exist (`⊥` `❋` `✦`). **Yellow:** needs the Conductor's Rod. **Cyan:** needs the Haunted Clock (a weapon, effect undesigned) and Prayer Beads. **Gray:** needs its Help item; Bone Dust is tentative and breaks "Justice is a weapon". |
| **One Dungeon Boss for five zones** | All five recipes say `boss: green`. Once a Vault opens, every zone holds the Hoardmaw, Green's Greed boss. | Four bosses, or a decision to ship the Hoardmaw everywhere. |
| **Pure ending** | The True 3 should unseal South of REST. That phase is unbuilt, so one of the three endings is missing. | Design what South is and how it teaches EXITGAME, then build. |
| **Witch's errand** | She asks a frog for "the heart of the Maw of Greed". No heart exists and there is no turn-in. | Heart drop, turn-in, reward. |
| **Moon Pearl `☾`** | The reward for the Sunken Hold chain. It does nothing. | Its Gray hidden-letters purpose. |
| **Hatter** (#586) | Shows a talk `!`, then SPACE does nothing. | Dialogue dispatch in NEUTRAL. |
| **Gray Vault key** | Opens with the Skull Key, which has no source outside a Dungeon. A Bomb does open it. | A key source, or accept bomb-only. |

## 2. Sound

**49 events play nothing.** `playSFX` ignores unknown names, so the documented `grep "loadSFX(.*null"` finds only the first group.

**Registered as `null`, with live callers (43)**
- Boss (Hoardmaw): `boss_roar` `boss_slam` `boss_breath` `boss_hit` `armor_break` `armor_splinter` `scale_ricochet`
- Storm Eye: `storm_eye_mood` `storm_eye_channel` `storm_eye_calm` `storm_eye_phase` `storm_eye_hit` `storm_eye_strip` `storm_eye_catch`
- Dungeon: `dungeon_key_pickup` `dungeon_key_use` `pyramid_fill` `pyramid_solve` `crusher_slam` `divider_shatter`
- Vault: `vault_key_pickup` `vault_key_use` `vault_wall_break` `vault_switch`
- Puzzle and maze: `puzzle_pulse` `puzzle_solve` `maze_flood_panel` `maze_rat_nest` `compass_beep`
- World: `cage_slam` `cage_break` `cavern_reveal` `cave_in` `rock_explode` `tidal_wave_crash` `barricade_lift` `zenith_gather` `mist_take` `bone_rise`
- Other: `melee_charge` `jeweler_drink` `shop_error` `chi_buzz` (the χ-blade secret's main hint, #478)

**Played but never registered (5, #619):** `pickup` (9 calls), `craft` (13), `hit` (5), `water_zap` (2), `thunder` (1).

**File missing, 404s (1, #620):** `craft_cycle` wants `sfx-craft-cycle.mp3`; 7 calls in `MenuSystem.js`.

**Registered with no caller found (3):** `puzzle_fizzle` `plank_place` `sword_draw`. Wire or remove.

**Music**
- Dungeon ambient exists for Green and Gray. Yellow, Red and Cyan borrow Green's.
- No Dungeon Boss has a track.
- REST has no track of its own for Red or Gray.

**Enemy voices:** 7 of 63 enemies have their own sounds. The rest share generic hit and `destroy`/`magic_death` sounds. This is variety, not a gap in function.

**Files without a home**
- `~/Downloads/death.wav` and `death-2` to `death-29.wav`: 29 different sounds, 0.11 to 2.12 s, dated 2026-12-19. Natural home: `sfx.death` on the 56 enemies without one. The long ones (19, 27, 28, 29) could suit bosses.
- `~/Downloads`: Pure Rogue Yellow A and B and three Pure Rogue Gray Test bounces, all at the game's 94 BPM. Candidates for the Yellow Dungeon and Gray REST.
- `public/assets/audio/motif-*.mp3` (4): shipped but switched off on purpose (`MOTIFS_ENABLED`).
- The Zelda cartoon effects, Mother 3 and other game or commercial tracks in the same folder are other people's recordings. Don't ship them.

## 3. Items and rewards that don't deliver

- #162 Ruby Whip doesn't exist; its recipe gives a Primal Potion.
- #171 Fishing never grants the Empty Bottle or Fairy.
- #350 Max-HP gains vanish at the next room.
- #610 Ocean pedestal can fail to appear, which blocks the Moon Pearl chain.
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

Pinboard #5, 6, 7, 9, 10, 11, 22, 23, 24, 25, 26, plus Gray roster tuning (#102) and status-effect numbers (#186).

## 6. Release housekeeping

- **README is wrong:** it says crafting slots survive death and are kept in LocalStorage, claims 20+ recipes and 10+ enemies, and shows sample recipes.
- Page title is "ASCII Roguelike"; there is no favicon or share preview.
- Unifont loads from a third-party CDN, so the game's main font depends on that site staying up. See also #591.
- `package.json` already says 1.0.0. There are no git tags.

## 7. Proposed out of scope for v1.0

- Forgotten Memento: never placed in the game, so nothing is promised.
- Rainbow Stone forge, X-room signpost, rolling-rock hazard.
- CLI later slices and the weapon-system rework for the CLI weapon editor.
- Dungeon editor Graph mode and the Dungeon Item weighting (dungeon-rework-plan Phases 7 and 8).
- Queued spells in `spell-catalogue.md`.
- The Infinite Loop trigger, still an open decision in `zone-cosmology.md`.
- Enemy motifs, per-enemy voices beyond the files already made, and internal cleanups (#603, #245, #189, pinboard 1-4, 20, 21).

## Proposed order

1. Red's Legend of Three: data only, and it proves the path outside Green.
2. Sections 3 and 4.
3. Design session: Yellow, Cyan and Gray Legend items, and the Dungeon Boss decision.
4. Design session: Pure ending, Witch's heart, Moon Pearl.
5. Sound pass over the 49 silent events.
6. Playtests, then housekeeping.
