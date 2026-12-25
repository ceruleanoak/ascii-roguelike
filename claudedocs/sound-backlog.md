# Sound Backlog

Every event in the game that has no sound of its own. The user picks and makes the sounds; this file only says where they are needed. Made 2026-12-24 by reading the code for `playSFX` calls, not by listening, so **section C needs an ear before a sound is made for it**.

**To fill a line:** put the file in `public/assets/audio/`, register it with `loadSFX('name', 'file')` in `AudioSystem.js`, and tick it here. Section A already has its call sites, so it needs only the file. Section B needs registering too. Section C needs a name and a call.

**The palette (user, 2026-12-24):** square wave and noise only, the same restriction as the soundtrack. The aim is hardware nostalgia: the onboard sound of an early-80s computer, **not** the NES and not layered console voices. The candidates read that as three square voices at 50% width, one noise channel at three fixed rates, stepped volume, nothing below 110 Hz, and no filters, FM, wavetables, triangle, sine or samples.

**Rule (user, 2026-12-24): an enemy's windup is the player's windup for the same kind of attack, altered.** Never a sound of its own. A new player windup brings its enemy version with it.

What the first review taught: no little tunes or rising arpeggios (none of 12 survived); a single unchanging beep or bare noise is too generic; dark, tense and minor work; a sound that repeats or overlaps in play (fire, thunder, crushers) must stay short and quiet.

## A. Has a placeholder (37 left of 43): only the file is missing

**Hoardmaw (Green Dungeon Boss)**
- [ ] `boss_roar` — it wakes
- [ ] `boss_slam` — jaw slam (4 moments share it)
- [ ] `boss_breath` — breath attack
- [ ] `boss_hit` — it takes damage
- [x] `armor_break` — its shell gives way
- [ ] `scale_ricochet` — a shot glances off the shell

**Storm Eye (Yellow zone boss)**
- [ ] `storm_eye_mood` `storm_eye_channel` `storm_eye_calm` — its three states changing
- [ ] `storm_eye_phase` — next phase
- [ ] `storm_eye_hit` — it takes damage
- [ ] `storm_eye_strip` — its hit scatters the player's gear
- [ ] `storm_eye_catch` — it catches the player and flings them

**Dungeon and Vault**
- [x] `dungeon_key_pickup` — Simple Key and Skull Key
- [x] `dungeon_key_use` — Lock Block, and 5 other puzzle beats that borrow it (see D)
- [ ] `pyramid_fill` — one Slot named
- [ ] `pyramid_solve` — all three named
- [ ] `crusher_slam` — Crusher Lane lands
- [x] `vault_switch`
- [ ] `vault_key_pickup` `vault_key_use`
- [ ] `vault_wall_break` — also the hut shed

**Puzzles, maze and wayfinding**
- [ ] `puzzle_pulse` `puzzle_solve` — Compass Rose
- [ ] `compass_beep` — the Compass finds something
- [ ] `maze_flood_panel` `maze_rat_nest` — maze traps spring
- [ ] `chi_buzz` — loop; the main hint for the χ-blade secret (#478)

**World**
- [ ] `cage_slam` `cage_break` — captive's cage
- [ ] `cavern_reveal` — hidden cavern opens
- [ ] `cave_in` — red U room
- [x] `rock_explode` — boulder bursts
- [ ] `barricade_lift`
- [ ] `tidal_wave_crash` — Ocean
- [ ] `zenith_gather` — Zenith room
- [ ] `mist_take` — the Gray mist takes the player
- [ ] `bone_rise` — skeletons get back up

**Player, items and trade**
- [ ] `melee_charge` — heavy melee windup
- [ ] `armor_splinter` — worn armor breaks
- [ ] `divider_shatter` — a slot divider breaks on a Cursed Run
- [ ] `jeweler_drink` — the Jeweler drinks
- [x] `shop_error` — can't afford it

**Registered but never played (3):** `puzzle_fizzle`, `plank_place`, `sword_draw`. Bridge planks and blade draws are real moments (section C); `puzzle_fizzle` has no obvious one left.

## B. Played by the code, but no sound behind the name (2 left of 6)

- [x] `craft` — 13 calls: Fireplace, Press, Alchemy, Forge, Wizard (#619)
- [ ] `pickup` — 9 calls: Alchemy, camp, Fountain, Pearl, crafting menu, Fairy (#619)
- [x] `hit` — 5 calls: maze walls and traps (#619)
- [x] `water_zap` — 2 calls: current through water (#619)
- [ ] `thunder` — 1 call: after lightning (#619)
- [x] `craft_cycle` — cycling a crafting slot; its file `sfx-craft-cycle.mp3` doesn't exist (#620)

## C. Candidates: silent, with no placeholder

★ marks the ones I'd do first: they happen constantly, or the silence hides something the player needs to know.

**Player**
- [ ] ★ Player takes damage (`PlayerDamageSystem`). Only death has a sound
- [ ] Shielded or blocked hit, staff block (`CharacterSystem`)
- [ ] ★ Status taken: burn, poison, freeze pip, Frozen, stun (`StatusEffectSystem`)
- [ ] Struggling free of a hold
- [ ] Healing; max HP up
- [ ] Low HP
- [ ] Punch swing and punch landing (`PunchSystem`)
- [ ] Footsteps, or only on water, ice and tall grass
- [ ] Character swap, and the next hero taking over after a death

**Weapons** (`playWeaponAttackSFX` in `main.js` covers blades and whips only)
- [ ] ★ Gun shot. Reloading has a sound, firing doesn't. Perhaps one each for pistol, shotgun, energy
- [ ] ★ Bow release. Only the draw has a sound
- [ ] Spear, axe, pickaxe and other non-blade swings
- [ ] Hammer impact and shockwave (`WeaponEffectsSystem`)
- [ ] Bat launch, and launched enemies hitting each other (`BatSystem`)
- [ ] Staff missile
- [ ] Gem wand casts: fire area, Blizzard, chain stun, blinding cone, grass circle, charm, force blast (`MagicSystem`)
- [ ] Out of mana, or trying to fire empty
- [ ] Boomerang and thrown weapon in flight and on return
- [ ] Weapon shatters
- [ ] Arrow or bullet hits a wall

**Consumables and traps**
- [ ] ★ Drink a potion (`ConsumableTriggerSystem`)
- [ ] ★ Eat food
- [ ] Throw or toss (`TossSystem`)
- [ ] ★ Bomb explodes. The Ripen fuse has a sound. A `bomb_explode` template already exists in the SFX editor (section F)
- [ ] Trap set down; trap springs, by kind: fire, freeze, bear (`TrapSystem` borrows `goo_hit`)
- [ ] Tripline strung, tripped, electric contact (`WireSystem`)
- [ ] Fill or empty a Bottle
- [ ] Mana potion, converting an ingredient to mana
- [ ] New consumable slot unlocked

**Rooms and exits**
- [ ] ★ Exits unlock when a room is cleared (`ExitSystem`)
- [ ] ★ Exit-letter warp, B-O-S-S (new in 1.0; its indicator isn't designed yet)
- [ ] Walking through an exit
- [ ] Hut: door in and out. Lowering the raised hut has a sound
- [ ] Stairs down and up (`DungeonSystem`); entering a cave or maze
- [ ] Dungeon Reveal: a hidden descent opens. Borrows `dungeon_key_use`
- [ ] Push Rock slides; reaches its place (`PushRockSystem`)
- [ ] Destructible objects by material: crate, pot, crystal, bush, bone
- [ ] Grass cut
- [ ] Chop a tree, mine a rock (`HarvestSystem`)
- [ ] Bridge planks laid (`RidgeSystem`; `plank_place` exists for this)
- [ ] Sinkhole opens; diving into deep water (`SinkholeSystem`, `DrownedWarrenSystem`)
- [ ] Whirlpool and Current in the Aquifer (`AquiferSystem`)
- [ ] Sunken Ship: glint reeled in, south way opens
- [ ] Charon takes the toll

**Fire, water and weather**
- [ ] ★ Something catches fire; a burning loop (`FireSystem`)
- [ ] Fire put out, Torch doused by deep water (`TorchDousing`)
- [ ] Splash into water, swimming
- [ ] Lava contact
- [ ] Wind gust loop (`WindFieldSystem`)
- [ ] Sandstorm loop and strike (`SandstormSystem`)
- [ ] Gray mist closing over

**Fishing** (`FishingSystem` is silent from start to finish)
- [ ] Cast and splash
- [ ] ★ Bite. The player has to react to it
- [ ] Catch, and fish lost
- [ ] Rusalka surfaces; her kiss

**Enemies** (only 7 of 63 have voices of their own: Slime, Giant Slime, Purple Slime, Purple Giant Slime, Frog, Mire Toad, Goblin)
- [ ] Death sound for the other 56 (`sfx.death` in `enemies.js`), by family if not one each
- [ ] ★ Attack windup or strike. Only blade and whip holders, bow draws and some leaps make a sound
- [ ] Charge attack, and hitting the wall (`ChargeMechanic`)
- [ ] Thief takes something (`ThiefMechanic`)
- [ ] Sniper beam aiming and firing (`SniperMechanic`)
- [ ] Phalanx forms
- [ ] Mimic wakes
- [ ] Tongue grapple; Sapling latch
- [ ] Enemy drinks a potion, lays a trap
- [ ] Reflect shield; armor breaks off
- [ ] Bat flock takes off
- [ ] Enemy frozen; Frozen enemy breaks

**Bosses**
- [ ] Goo Dragon: burst, spray, heads (Green)
- [ ] Rockwarden: roll, flame stream, shell (Red)
- [ ] Frosted Maw: slam, breach, ice stream, hammer (Cyan)
- [ ] Sea Serpents: surface, strike, death
- [ ] Centipede: segment splits, turns to rock
- [ ] Mist Battle: King arrives, act change, a hero falls (`MistBattleSystem`)
- [ ] The Grasp: grip, clutch, Fingers, summit (`GraspSystem`)
- [ ] Death Fight: Death arrives, horde waves (`DeathFightSystem`)
- [ ] Yellow, Red, Cyan and Gray Dungeon Bosses (not designed)

**Spells and magic**
- [ ] Letter typed; spell recognised (`SpellSystem`)
- [ ] ★ Spell cast, one general sound at least
- [ ] Hex cast and burst (`HexSystem`)
- [ ] Wish spent (`WishSystem`)
- [ ] Cursed Run begins; a dodge or attack misfires (`CursedRunSystem`)
- [ ] Three Room: slot filled, slot cracks. Borrows `player_death`
- [ ] Dragon Spirit

**People and companions**
- [ ] ★ Dialogue opens, advances, closes (`DialogueSystem`), perhaps a voice blip per speaker
- [ ] Companion recruited; companion hurt or killed
- [ ] Errand accepted and paid (`ErrandSystem`)
- [ ] Witch: curse lands (`polymorph` covers the change), errand given, heart handed in (rework)
- [ ] Leshy, Fairy King, Storyteller, each a possible signature

**Menus**
- [ ] ★ Menu open, move, choose, close (`MenuSystem`)
- [ ] Switching weapon slot (`sword_draw` exists for this). The swap menu has a sound
- [ ] Tab inventory, Bottles column
- [ ] Title screen start, game over
- [ ] CLI keystroke

## D. Borrowed: sounds, but with something else's voice

Works today. Replace when a better one turns up.

- [ ] `ricochet` plays the coin plink file
- [ ] `coin_plink` for shopkeepers, goblins, the Weapons Master, Fisherman and parry lessons
- [ ] `boss_defeat` for Well and Fountain blessings
- [ ] `dungeon_key_use` for Hero Caches and four Dungeon puzzle beats
- [ ] `player_death` in the Three Room
- [ ] `weapon_pickup` for shop purchases
- [ ] `goo_hit` for traps
- [ ] `crow_drop` for the Hoardmaw swallowing bread, `crow_attack_1` for companions biting it
- [ ] `polymorph` for every change of shape
- [ ] `enemy_hit` for every companion being hit

## E. Music

- [ ] Yellow, Red and Cyan Dungeon ambient (they borrow Green's)
- [ ] Dungeon Boss track, one per Dungeon
- [ ] REST in the Red zone and the Gray zone
- [ ] Pure ending (not designed)

## F. Made, but not heard in the game

- [ ] SFX candidates (`tools/sfx-editor/templates/candidates/`). To judge them by ear: `./sfx render <names> --out-dir renders/candidates` in `tools/sfx-editor/`, then `node tools/sfx-editor/make-review.mjs` and open `renders/review.html`. Takes c and d were reviewed 2026-12-24: 18 approved, 18 kept for edits, 33 declined and deleted, 6 not judged. Takes e, f and g are the rework, not yet judged
- [ ] Approved, waiting for a call in the game:
  - `drink-c` healing · `drink-d` power-ups and buffs
  - `gun_shot-c` the lash of a magical whip, with an impact per element layered on it · `gun_shot-d` guns that fire several bullets
  - `bomb_blast-c` · `dialogue_open-d` · `dialogue_advance-d` · `menu_choose-d`
- [ ] Kept for another use: `heal-d` achievement and success · `hit-d` a different kind of hit · `water_zap-c`, `pyramid_fill-c` and `pyramid_solve-d` no home yet
- [ ] `bomb_explode` — an SFX editor template (`tools/sfx-editor/templates/`), never rendered into the game. Made for the ★ bomb line in section C
- [ ] Four enemy Motifs: rat, frog, bumper, skeleton. The files are in the game, but enemy music was switched off on 2026-11-16 (`MOTIFS_ENABLED` in `EnemyMotifSystem.js`). Nothing to make; only whether 1.0 wants them

## G. Sounds the 1.0 design will need

Only the Diamond's is built. Listed so they are chosen with the rest, not before their design settles.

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
