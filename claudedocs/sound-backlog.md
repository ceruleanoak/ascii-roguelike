# Sound Backlog

Every sound the game still needs: **to replace** (the next section), **placeholders** (A) and **missing** (C). The user picks and makes the sounds; this file only says where they are needed. Made 2026-12-24 by reading the code for `playSFX` calls, not by listening, so **section C needs an ear before a sound is made for it**. Placeholders and borrowings rechecked against the code 2026-12-30.

**To fill a line:** put the file in `public/assets/audio/`, register it with `loadSFX('name', 'file')` in `AudioSystem.js`, and tick it here. Section A already has its call sites, so it needs only the file. Section B is finished. Section C needs a name and a call.

**The palette (user, 2026-12-24):** square wave and noise only, the same restriction as the soundtrack. The aim is hardware nostalgia: the onboard sound of an early-80s computer, **not** the NES and not layered console voices. The candidates read that as three square voices at 50% width, one noise channel at three fixed rates, stepped volume, nothing below 110 Hz, and no FM, wavetables, triangle, sine or samples. **A low-pass on noise is allowed** (the user asked for it on fire and on thunder's tail, 2026-12-24), but not so much that an impact goes dull.

**Rule (user, 2026-12-24, after playing with it): an enemy's windup is a sharp intake**, anticipation and not power charging. It replaces the earlier rule, the player's windup altered, which was annoying in play and didn't match.

**Rule (user, 2026-12-24): every approved version goes in the game.** Several approvals of one sound are its takes, played in turn, not a choice between them.

**Rule (user, 2026-12-24): an enemy's hit pairs with its death.** An enemy given a `death_…` sound plays the matching `hit_…` (`hitSound.js`), which is cut from the death by `node tools/sfx-editor/pair-hits.mjs` or made to go with it. People share one sharp grunt instead, `hit_humanoid`, the casters share `hit_17`, and the Boar takes `beast_hit`.

**Rule (user, 2026-12-24): an enemy that throws projectiles as it expires rattles, then bursts.** Its death plays as the shake begins, then `death_burst` or its own `sfx.burst` (`DeathExplosion.js`).

**Rule (user, 2026-12-24): a miniboss's death is followed by a two-chord fanfare, then the cage drops.** The cadence is G over B into a C power chord, low and heavy: B is the lowest note and rises a half step to the tonic, so the bass steps up and never leaps; the lighter G-to-C versions were declined. The fanfare takes the place of `exits_unlock` in that room.

**Rule (user, 2026-12-24): a sound the user passes over without a verdict is a no.** Cozy, passive things (fishing) stay low in energy.

**Rule (user, 2026-12-30): every elemental projectile carries a very light, passive sound of its element while it flies.** Several in the air share one voice (`ProjectileSoundSystem`): one sound for a lone shot, another for more than one. Ice is the measure of how light: "more whitespace, assume multiple projectiles have to overlap". What is left is under "Elemental projectiles in flight".

**Electricity in water is noise**, a sizzle. Alternating square tones sound like a telephone.

What the first review taught: no little tunes or rising arpeggios (none of 12 survived); a single unchanging beep or bare noise is too generic; dark, tense and minor work; a sound that repeats or overlaps in play (fire, thunder, crushers) must stay short and quiet. A boss's voice is mostly noise and low squares, surging and ebbing; a high voice only for weakness or fear. A passive sound stays level.

## To replace

A sound plays today, but it isn't the one wanted.

**The user has said so**
- [x] `catch_fire`, burning grass: "a steady march, but it should be chaotic and sizzling, wary" (2026-12-30). The gaps are uneven now, and three sizzling takes joined the two in the game (`-l` was "too high end")
- [ ] `catch_fire`, take `catch_fire-i`: "Unsure but tentatively approved". The other take, `-h`, was approved outright. Decide by ear in play, where fires overlap

Section D lists the other borrowed sounds. The complaints from the 2026-12-24 and 12-25 playtests (enemy windup, menu open, water and lightning, hits and deaths, the delay on the animal hit) all have new sounds in the game. Add a line here if one still grates.

## A. Has a placeholder (0 left): only the file is missing

**Hoardmaw (Green Dungeon Boss)**
- [x] `boss_roar` — it wakes
- [x] `boss_slam` — jaw slam (4 moments share it)
- [x] `boss_breath` — breath attack
- [x] `boss_hit` — it takes damage
- [x] `armor_break` — its shell gives way
- [x] `scale_ricochet` — a shot glances off the shell

**Storm Eye (Yellow zone boss)**: all in the game since 2026-12-30. The wind, the catch and the Spike Balls are approved; so is the eye's own voice, remade the same day
- [x] `storm_eye_mood_cyclone` `_gale` `_thundercloud` `_blackHole` — windup, one sound per Storm Form
- [x] `storm_eye_channel` `storm_eye_calm` — the attack begins, the wind dies
- [x] `storm_eye_phase` — next phase
- [x] `storm_eye_hit` `storm_eye_ward` — it takes damage; a blow on the closed eye does nothing
- [x] `storm_eye_strip` — its hit scatters the player's gear
- [x] `storm_eye_catch` — it catches the player and flings them
- [x] `storm_wind_cyclone` `_gale` `_thundercloud` `_blackHole` — the wind, repeated for as long as it blows
- [x] `spike_ball_spit` `spike_ball_land` `spike_ball_knock` `spike_ball_charge` `spike_ball_boss_hit` — spat out, bounces, struck by the player, electrified, knocked into the eye

**Dungeon and Vault**
- [x] `dungeon_key_pickup` — Simple Key and Skull Key
- [x] `dungeon_key_use` — Lock Block, and 5 other puzzle beats that borrow it (see D)
- [x] `pyramid_fill` — one Slot named
- [x] `pyramid_solve` — all three named
- [x] `crusher_slam` — Crusher Lane lands
- [x] `vault_switch`
- [x] `vault_key_pickup` `vault_key_use`
- [x] `vault_wall_break` — also the hut shed

**Puzzles, maze and wayfinding**
- [x] `puzzle_pulse` `puzzle_solve` — Compass Rose
- [x] `compass_beep` — the Compass finds something
- [x] `maze_flood_panel` — "A click, then a slow trickle (water pours in slowly)"
- [x] `maze_rat_nest` — a Rat Nest releases its rats
- [x] `chi_buzz` — loop; the main hint for the χ-blade secret (#478)

**World**
- [x] `cage_slam` `cage_break` — captive's cage
- [x] `cavern_reveal` — hidden cavern opens
- [x] `cave_in` — red U room
- [x] `rock_explode` — boulder bursts
- [x] `barricade_lift`
- [x] `tidal_wave_crash` — Ocean
- [x] `zenith_gather` — Zenith room. "These are passive sounds, so they can't be too dynamic"
- [x] `mist_take` — the Gray mist takes the player
- [x] `bone_rise` — skeletons get back up

**Player, items and trade**
- [x] `melee_charge` — heavy melee windup
- [x] `armor_splinter` — worn armor breaks
- [x] `divider_shatter` — a slot divider breaks on a Cursed Run
- [x] `jeweler_drink` — the Jeweler drinks
- [x] `bandage` — wrapping a Bandage
- [x] `attuned_phrase` — the Attuned plays a phrase
- [x] `shop_error` — can't afford it

**Registered but never played (3):** `puzzle_fizzle`, `plank_place`, `sword_draw`. Bridge planks and blade draws are real moments (section C); `puzzle_fizzle` has no obvious one left.

## B. Played by the code, but no sound behind the name (0 left of 6)

- [x] `craft` — 13 calls: Fireplace, Press, Alchemy, Forge, Wizard (#619)
- [x] `pickup` — 9 calls: Alchemy, camp, Fountain, Pearl, crafting menu, Fairy (#619)
- [x] `hit` — 5 calls: maze walls and traps (#619)
- [x] `water_zap` — 2 calls: current through water (#619)
- [x] `thunder` — 1 call: a lightning strike lands (#619)
- [x] `craft_cycle` — cycling a crafting slot; its file `sfx-craft-cycle.mp3` doesn't exist (#620)

## C. Candidates: silent, with no placeholder

★ marks the ones I'd do first: they happen constantly, or the silence hides something the player needs to know.

**Player**
- [x] ★ Player takes damage (`PlayerDamageSystem`). Only death has a sound — `player_hurt`
- [x] Shielded or blocked hit, staff block — `hit_blocked`, wherever BLOCK floats
- [x] ★ Status taken: burn, poison, freeze pip, Frozen, stun (`StatusEffectSystem`) — `status_taken`
- [ ] Struggling free of a hold
- [x] Healing — `heal` when a passive gives HP back in one go (the Blood Robe, lifesteal); `heal_tick`, much quieter, for regen, a hot spring and healing grass
- [ ] Max HP up
- [x] Low HP — `low_hp`, once, as HP falls to a quarter
- [x] Punch swing and punch landing (`PunchSystem`) — `punch_swing`, `punch_hit`
- [ ] Footsteps, or only on water, ice and tall grass
- [ ] Character swap, and the next hero taking over after a death

**Weapons** (`src/systems/weaponSounds.js`)
- [x] ★ Gun shot — `gun_single`, `gun_spread`
- [x] Gem whips — `whip_magic` under `whip_fire`, `whip_ice`, `whip_poison`
- [x] Topaz Whip's lightning — `whip_lightning`
- [x] ★ Bow release. Only the draw has a sound — `bow_release`; a thrown Boomerang or Chakram stays silent
- [x] Spear, axe and pickaxe swings — `spear_thrust`, `axe_swing`
- [ ] Staff and bat swings
- [x] Charged hammer impact, the Crystal Maul's — `hammer_impact`: "good for a charged impact, not for frequent hammer swings"
- [x] A hammer's ordinary swing — `hammer_swing`
- [ ] Bat launch, and launched enemies hitting each other (`BatSystem`)
- [ ] Staff missile
- [ ] Gem wand casts: fire area, Blizzard, chain stun, blinding cone, grass circle, charm, force blast (`MagicSystem`)
- [x] Out of mana — `mana_empty`, a gem wand without the mana for it
- [ ] Trying to fire an empty gun
- [ ] Boomerang and thrown weapon in flight and on return
- [ ] Weapon shatters
- [x] Arrow or bullet hits a wall — `shot_wall`

**Consumables and traps**
- [x] ★ Drink a potion (`ConsumableTriggerSystem`) — `drink_heal`, `drink_buff`
- [x] ★ Eat food — `eat`
- [ ] Throw or toss (`TossSystem`)
- [x] ★ Bomb explodes — `bomb_blast`; a Death Blast plays it lower
- [ ] Trap set down; trap springs, by kind: fire, freeze, bear (`TrapSystem` borrows `goo_hit`)
- [ ] Tripline strung, tripped, electric contact (`WireSystem`)
- [ ] Fill or empty a Bottle
- [ ] Mana potion, converting an ingredient to mana
- [ ] New consumable slot unlocked

**Rooms and exits**
- [x] ★ Exits unlock when a room is cleared (`ExitSystem`) — `exits_unlock`
- [ ] ★ Exit-letter warp, B-O-S-S (new in 1.0; its indicator isn't designed yet)
- [x] Walking through an exit — `room_exit`, three steps
- [ ] Hut: door in and out. Lowering the raised hut has a sound
- [ ] Stairs down and up (`DungeonSystem`); entering a cave or maze
- [ ] Dungeon Reveal: a hidden descent opens. Borrows `dungeon_key_use`
- [ ] Push Rock slides; reaches its place (`PushRockSystem`)
- [x] Crystal breaks — `crystal_break`
- [x] Crate and barrel breaking, or opened by hand — `wood_break`
- [ ] Other destructible objects by material: metal box, bush, bone
- [x] Grass cut — `grass_cut`, once however many cells a swing takes
- [x] Chop a tree, mine a rock — `tree_chop`, `rock_mine`
- [ ] Bridge planks laid (`RidgeSystem`; `plank_place` exists for this)
- [ ] Sinkhole opens; diving into deep water (`SinkholeSystem`, `DrownedWarrenSystem`)
- [ ] Whirlpool and Current in the Aquifer (`AquiferSystem`)
- [ ] Sunken Ship: glint reeled in, south way opens
- [x] Charon takes the toll, once per ingredient — `charon_toll`

**Fire, water and weather**
- [x] ★ Something catches fire (`FireSystem`) — `catch_fire`
- [ ] A burning loop
- [ ] Fire put out, Torch doused by deep water (`TorchDousing`)
- [ ] Splash into water, swimming
- [ ] Lava contact
- [x] Wind (`WindFieldSystem`): `storm_wind_*`, section A
- [ ] Sandstorm loop and strike (`SandstormSystem`)
- [ ] Gray mist closing over

**Fishing** (`FishingSystem` is silent from start to finish)
- [x] Cast and splash — `fish_cast`
- [x] ★ Bite. The player has to react to it — `fish_bite`
- [ ] Catch, and fish lost
- [x] Rusalka surfaces — `rusalka_appear`
- [ ] Her kiss

**Enemies** (only 7 of 63 have voices of their own: Slime, Giant Slime, Purple Slime, Purple Giant Slime, Frog, Mire Toad, Goblin)
- [x] Death sounds (`sfx.death` in `enemies.js`): every enemy but the Training Dummy, which doesn't die
- [x] An enemy gets away — `enemy_escape`
- [x] ★ Melee windup and charge — `enemy_windup`
- [x] Enemies taking damage — `hit_…`, paired with their deaths, or shared by kind
- [ ] Enemy bow and wand windups (silent)
- [x] Attack strike, for enemies without a weapon — `enemy_strike`
- [x] Charge attack hitting a wall, a tree or a Deflect (`ChargeMechanic`) — `charge_wall`
- [x] Thief takes something (`ThiefMechanic`) — `thief_steal`
- [ ] Sniper beam aiming and firing (`SniperMechanic`)
- [ ] Phalanx forms
- [ ] Mimic wakes
- [x] A tongue shoots out — `tongue`: Frog, Mire Toad, Mimic, Hoardmaw, the player as a frog
- [ ] Sapling latch
- [ ] Enemy drinks a potion, lays a trap
- [x] Reflect shield — `parry_mirror_imp`; the Frozen Duelist parries with `parry_frozen_duelist`
- [ ] Armor breaks off
- [ ] Bat flock takes off
- [ ] Enemy frozen; Frozen enemy breaks

**Elemental projectiles in flight**

Each needs two takes, one shot in the air and several (see the rule at the top).
- [x] Ice, the player's and enemies': the Frosted Maw's shots, the Maw Shadow's volley, the Ice Wraith's Frost Lunge lines, freezing death explosions, shots under Frost Oil — `ice_tinkle`, `ice_tinkle_many`
- [ ] Fire: the Magma Slug's and Fire Elemental's breath, the Tortoise's when it stands in lava, the Sea Snake's bolt, the Magma Slug's death explosion, the Ancient Shell's flame shots (its stream already has `ancient_shell_flame`, so these may stay silent), shots under Fire Oil, and the Fire Elemental golem's Fire Bolts (kept on the golem, not in CombatSystem)
- [ ] Lightning: Stun Gun, Chain Bow. The Thunder Hawk's bolt too, but it carries no element in the data yet, so it would need one to be heard
- [ ] Poison: Plague Gun, shots under Poison Tips and Venom Vial
- [ ] Undecided: the potions the Alchemist and the Hag throw, and magic missiles (Wizard, Cryomancer), which carry no element

**Bosses**
- [x] Goo Dragon: burst, spray, heads lunge, grab, tear loose and spit (Green) — `goo_dragon_burst`, `goo_dragon_spray`, `goo_head_lunge`, `_grab`, `_free`, `_spit`. Tearing loose is one roar for each head still alive
- [x] Ancient Shell: roll, bounce, head, flame stream, flip (Red) — `ancient_shell_roll`, `_bounce`, `_head`, `_flame`, `_flip`
- [x] Frosted Maw: surface, ice stream, leap, hammer, freeze-over, breach warning, breach (Cyan) — `frosted_maw_surface`, `_ice_shot`, `_leap`, `_hammer`, `_freeze_over`, `_breach_warning`, `_breach`
- [ ] Sea Serpents: surface, strike, death
- [ ] Centipede: segment splits, turns to rock
- [ ] Mist Battle: King arrives, act change, a hero falls (`MistBattleSystem`)
- [ ] The Grasp: grip, clutch, Fingers, summit (`GraspSystem`)
- [ ] Death Fight: Death arrives, horde waves (`DeathFightSystem`)
- [ ] Yellow, Red, Cyan and Gray Dungeon Bosses (not designed)

**Spells and magic**
- [ ] Letter typed; spell recognised (`SpellSystem`)
- [x] ★ Spell cast, one general sound at least — `spell_cast`
- [ ] Hex cast and burst (`HexSystem`)
- [ ] Wish spent (`WishSystem`)
- [ ] Cursed Run begins; a dodge or attack misfires (`CursedRunSystem`)
- [ ] Three Room: slot filled, slot cracks. Borrows `player_death`
- [ ] Dragon Spirit

**People and companions**
- [x] ★ Dialogue opens, advances — `dialogue_open`, `dialogue_advance`
- [ ] Dialogue closes; perhaps a voice blip per speaker
- [x] A miniboss is beaten — `miniboss_fanfare`
- [x] A freed Captive joins — `character_join`
- [ ] The Smith forges the Cinder Hammer (`SmithSystem`). Only the refusal has a sound
- [ ] Companion recruited; companion hurt or killed
- [ ] Errand accepted and paid (`ErrandSystem`)
- [ ] Witch: curse lands (`polymorph` covers the change), errand given, heart handed in (rework)
- [ ] Leshy, Fairy King, Storyteller, each a possible signature

**Menus**
- [x] ★ Menu open, move, choose, close (`MenuSystem`) — `menu_open` `menu_move` `menu_choose` `menu_close`
- [ ] Switching weapon slot (`sword_draw` exists for this). The swap menu has a sound
- [ ] Tab inventory, Bottles column
- [ ] Title screen start, game over
- [ ] CLI keystroke

## D. Borrowed: sounds, but with something else's voice

Works today, and the user hasn't objected to any of these. Replace when a better one turns up.

- [ ] `coin_plink` for shopkeepers, goblins, the Weapons Master, Fisherman, parry lessons, Fairies, and coins tossed in a Well or Fountain
- [ ] `boss_defeat` for Well and Fountain blessings
- [ ] `dungeon_key_use` for Hero Caches and six Dungeon puzzle beats, one of them a hidden descent opening
- [ ] `player_death` in the Three Room
- [ ] `weapon_pickup` for shop purchases
- [ ] `goo_hit` for the slime trap's burst, and for goo being spat or landing
- [ ] `hit` for maze walls, maze traps and ghosts
- [ ] `crow_drop` for the Hoardmaw swallowing bread, `crow_attack_1` for companions biting it
- [ ] `polymorph` for every change of shape
- [ ] `enemy_hit` for every companion being hit

## E. Music

- [ ] Yellow, Red and Cyan Dungeon ambient (they borrow Green's)
- [ ] Dungeon Boss track, one per Dungeon
- [ ] REST in the Red zone and the Gray zone
- [ ] Pure ending (not designed)

## F. Made, but not heard in the game

- [x] SFX candidates (`tools/sfx-editor/templates/candidates/`): thirteen rounds judged, and the approved ones are in the game (2026-12-30). Nothing is waiting for the user's ear. To hear new ones: `./sfx render <names> --out-dir renders/candidates` in `tools/sfx-editor/`, then `node tools/sfx-editor/make-review.mjs` and open `renders/review.html`
- [ ] Of the user's own deaths, `death-0` and `death-16` are approved but have no enemy
- [ ] Kept for another use: `heal-d` "for achievement/success sounds" · `water_zap-c` liked, "but not for this use case" · `fish_bite-f` "interesting but not fishing adjacent" · `hit-d` a different kind of hit · `pyramid_solve-d` liked, but not for the pyramid · `sea_snake-a`, `looter-b`, `voltaic_golem-b`, liked, but not for those enemies
- [ ] Four enemy Motifs: rat, frog, bumper, skeleton. The files are in the game, but enemy music was switched off on 2026-11-16 (`MOTIFS_ENABLED` in `EnemyMotifSystem.js`). Nothing to make; only whether 1.0 wants them

## G. Sounds the 1.0 design will need

Only the Diamond's is built. The Attuned's phrase moved to A. Listed so they are chosen with the rest, not before their design settles.

- [ ] Redemption picked up; the curse lifts; a slot mends
- [ ] The second curse: the gray power obliterates the player
- [ ] The cursed Errand: anger rising, turning violent, its miniboss fight
- [ ] Fairy King: grants fairy dust, refuses it
- [ ] A body found: Alchemist, Jeweler, Bridge Worker
- [ ] Diamond breaks into Diamond Dust (silent today)
- [ ] Holy Hammer: made holy, strikes the undead
- [ ] Maze purified
- [ ] Hoardmaw offers coins; escapes with them
- [ ] South of REST opens
