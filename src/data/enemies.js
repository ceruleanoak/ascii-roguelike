import { COLORS, GRID } from '../game/GameConfig.js';

// Enemies that play the magical SFX (hit/death) when no per-enemy sfx
// override is set. Covers arcane casters and pure elemental beings;
// element-tinted beasts (Fire Bat, Frost Wolf, etc.) keep the generic sound.
export const MAGIC_SFX_NAMES = new Set([
  'Wizard', 'Shaman', 'Necromancer', 'Hex Witch', 'Alchemist',
  'Cryomancer', 'Storm Caller',
  'Fire Elemental',
  'Breeze Wisp', 'Ice Wraith', 'Frozen Construct', 'Steam Specter',
  'Spark', 'Voltaic Golem', 'Mirror Imp'
]);

// Huntable game (rooms with letterTemplates.js huntableGame: true, HuntingSystem
// stillness trigger). Not in the ENEMIES registry: they're injected by
// HuntingSystem, never by normal room generation. See GameAnimalMechanic for
// flee/burrow behavior.
export const MOOSE = {
  char: 'M',
  name: 'Moose',
  description: 'A quiet giant. It is easily startled.',
  spellDescription: 'MEAT.',
  trueName: 'ALCES',
  hp: 10,
  mass: 1.6,
  speed: 70,
  acceleration: 260,
  damage: 0,
  attackRange: 0,
  aggroRange: GRID.CELL_SIZE * 6,
  attackCooldown: Infinity,
  idleBehavior: 'stationary',
  color: '#8b6b4a',
  pacifist: true, // never enters Enemy's combat aggro/chase/attack state machine
  gameAnimal: { role: 'moose', fleeSpeedMult: 1.4 },
  affinities: ['beast'],
  tier: 'elite' // generous drop count/rarity — "bountiful meat", rare Thick Fur
};

export const RABBIT = {
  char: 'r',
  name: 'Rabbit',
  description: 'Burrows out of sight when it spots you.',
  spellDescription: 'MEAT.',
  trueName: 'LAPINUS',
  hp: 3,
  mass: 0.5,
  speed: 90,
  acceleration: 400,
  damage: 0,
  attackRange: 0,
  aggroRange: GRID.CELL_SIZE * 3,
  attackCooldown: Infinity,
  idleBehavior: 'stationary',
  color: '#dddddd',
  pacifist: true, // never enters Enemy's combat aggro/chase/attack state machine
  gameAnimal: { role: 'rabbit', fleeSpeedMult: 1.6, idleTwitch: true },
  affinities: ['beast'],
  tier: 'weak' // "1 meat, chance of fur" — modest drop count/rarity
};

// The Gray King: the Mist Battle's Act 2 opens with the three lost characters
// fighting it together; it wears the Gray Crown, and its fall drops the
// crown they then fight each other over (MistBattleSystem). Not in the
// ENEMIES registry ('@' there is the Training Dummy): only MistBattleSystem
// spawns it, by data override.
export const GRAY_KING = {
  char: '@',
  name: 'Gray King',
  description: 'Wears the crown.',
  spellDescription: 'A FAMILIAR FACE.',
  trueName: 'REGNUS',
  // Before the gray zone's hardMode +50% (45 HP, 5 damage in the arena).
  // The three bring it down together in about 8s (median over 30 seeds).
  hp: 10,
  mass: 3.0,
  // Stands its ground: knocked about, it drifted past the bodies' leash
  // (autoBattle LEASH) where their melee goals stopped short of it.
  knockbackResistance: 1,
  speed: 32,
  acceleration: 140,
  damage: 3,
  attackRange: GRID.CELL_SIZE * 2,
  aggroRange: GRID.CELL_SIZE * 40, // the whole arena: it comes for them at once
  attackCooldown: 1.3,
  attackWindup: 1.0,
  attackType: 'melee',
  decisionInterval: 0.35,
  color: '#888888', // ZONE_COLORS.gray
  affinities: ['undead', 'humanoid'],
  tier: 'boss',
  noLoot: true // it drops the crown alone (LootSystem.spawnLoot)
};

// The Giant Slime's body, shared by the green mother-slime ('M') and yellow's
// Purple Giant Slime ('8'), so the two bosses can't drift apart. Each entry
// adds its own char, color, split child and (purple only) Imbue.
const GIANT_SLIME_BODY = {
  name: 'Giant Slime',
  description: 'A bloated mother-slime. Splits when struck and reabsorbs its young.',
  spellDescription: 'SPLITS ON HIT — CHILDREN REFORM — SPEWS GOO.',
  trueName: 'MUCILAGO',
  // A full second of real time (data is double-seconds, so 2.0; the
  // default is 0.3) — pairs with the forced leap in
  // Enemy.takeDamage/LeapAttackMechanic.tryTrigger: every landed hit buys
  // the player exactly this long before the boss leaps at them.
  invulnerabilityDuration: 2.0,
  hp: 20,
  speed: 30,
  acceleration: 50,
  damage: 2,
  attackRange: GRID.CELL_SIZE * 2.5,
  aggroRange: GRID.CELL_SIZE * 10,
  attackCooldown: 1.4,
  attackWindup: 1.0,
  windupImmune: true,
  attackType: 'melee',
  decisionInterval: 0.7,
  color: '#00cc00',
  // The Slime's box at the big Size: the mother-slime's bite takes a block
  // of ground the size of her reach, where the shapeless windup was one
  // cell. windupImmune, so as with the Slime, reading the Area is the answer.
  telegraph: { area: 'box', size: 'big', animation: 'blink' },
  // Re-authored rather than left on the chaser preset (stateDefaults.js) so
  // the bite is a real strike.bands entry, not the empty `{}` every
  // un-re-authored melee chaser gets. One band today — `within` matches
  // attackRange and the array's lone entry is always picked regardless of
  // distance (strike.js pickBand's last-band fallback), so this changes
  // nothing observable; it's the wiring landing on the enemy the ADR
  // backlog row (2026-08-01, strike.bands damage/knockback/duration) named
  // as its motivating case, not a second attack. leapAttack below stays a
  // separate Mechanic — it has its own airborne arc and shockwave that a
  // Strike band cannot express, and collapsing it into the spine is out of
  // scope for this pass (spine plan §4).
  states: {
    alert: { movement: 'wander' },
    approach: { movement: 'close' },
    strike: {
      bands: [
        { within: GRID.CELL_SIZE * 2.5, attack: 'bite', windup: 1.0 }
      ]
    },
    recover: { duration: 0.4, variant: 'retreat', speed: 0.5 },
    search: {}
  },
  splitOnDamage: {
    enabled: true,
    // Children re-merge on any contact with the boss once their spawn
    // iframes end (ReformMechanic) — no separate merge cooldown.
    spawnChar: 'o'
  },
  gooSpewCone: {
    enabled: true,
    damageThreshold: 5,     // Trigger after this much cumulative damage
    chargeUpTime: 1.2,      // Telegraph windup before spew
    coneAngle: Math.PI * 0.6,  // ~108° spread
    blobCount: 7,
    blobSpeed: 110,
    blobDecel: 2.0
  },
  leapAttack: {
    enabled: true,
    takeoffSfx: 'slime_jump',
    triggerRangeMin: GRID.CELL_SIZE * 4,    // Only leap when player is outside melee range
    triggerRangeMax: GRID.CELL_SIZE * 12,   // Don't leap from across the map
    cooldown: 5.0,
    windupTime: 1.2,                         // Compression telegraph before launch
    airTime: 1.4,                            // Seconds airborne — long enough for the player to read the arc and reposition
    arcLift: GRID.CELL_SIZE * 5,             // Peak visual lift height during arc — clearly above other entities
    landRadius: GRID.CELL_SIZE * 1.4,        // Direct-hit impact zone on landing — kept tight to the rendered body so a hit always looks earned
    landDamage: 3,
    landKnockback: 320,                      // Px/s for the direct landing contact hit
    shockwaveMaxRadius: GRID.CELL_SIZE * 8,
    shockwaveSpeed: GRID.CELL_SIZE * 14,     // ~224 px/s; ring crosses landing zone in ~1s
    shockwaveDamage: 0,                      // Cosmetic ring only — damage limited to contact (landRadius)
    shockwaveKnockback: 140,                 // Mild push as the ring sweeps past
    trailDropOnLanding: true                 // Spawn a slime trail puddle at the landing site
  },
  // Water undoes it: while wet it can't leap (LeapAttackMechanic) and
  // dissolves like its young (wetDot), each tick shed as a 1 HP slime
  // (SplitOnDamageMechanic.onStatusTicks). A Water Balloon or its own
  // arena pools both do it.
  wetDot: true,
  elementalAffinity: { immunity: ['poison'], statusImmunity: ['burn'], weakness: { freeze: 2.0, blade: 2.0 } },
  freezePermanent: true,
  affinities: ['goo'],
  sfx: { hit: 'goo_hit', death: ['goo_death_1', 'goo_death_2'] },
  tier: 'boss'
};

// Enemy definitions
// Note: 1 unit = GRID.CELL_SIZE = 16 pixels
//
// trueName — the enemy's secret name, revealed by LOOK ENEMY and answered by
// CALL/COMMAND <trueName> (CommandSystem permanently charms the speaker's
// target; max three answer at once). Names speak to the enemy's nature in old
// tongues (Latin or Germanic roots) and always begin with the enemy's char:
// letter chars take a same-initial word; digit chars ('3','6','0','1') answer
// to their number spoken in German — numbers are wild things, and their names
// are the wild words for them. Symbol chars ('@','^') are named by nature
// alone — no alphabet begins them. Boss-tier names are knowable but refuse
// command. Names must stay typable on the 9-char keystroke buffer: A–Z only,
// nine letters or fewer, unique across the registry (CALL resolves by exact
// suffix match).
export const ENEMIES = {

  // --- Training dummy (pacifist, indestructible; see Enemy.js pacifist branch) ---
  '@': {
    char: '@',
    name: 'Training Dummy',
    trueName: 'SCUTUM',
    description: 'Harmless.',
    spellDescription: 'USELESS.',
    hp: 20,
    speed: 0,
    damage: 0,
    attackRange: 0,
    attackCooldown: Infinity,
    color: COLORS.PLAYER,
    idleBehavior: 'stationary',
    isDummy: true,
    pacifist: true, // never enters Enemy's combat aggro/chase/attack state machine
    knockbackResistance: 1, // immune to hit knockback — stays pinned to its stick
    drops: []
  },

  // ============================================================
  // GREEN ZONE — forest / verdant
  // ============================================================

  // --- Beast ---

  'r': {
    char: 'r',
    name: 'Rat',
    sfx: { death: 'death_5' },
    description: 'Surprisingly social. Loves coins. Loves food more.',
    spellDescription: 'MILD LOYALTY.',
    trueName: 'RATTUS',
    mass: 0.5,
    hp: 2,
    speed: 80,
    acceleration: 400,  // Darty, reactive — changes direction quickly
    damage: 1,
    attackRange: GRID.CELL_SIZE * 1.75,  // Closes a touch tighter than 2u — was missing too often
    aggroRange: GRID.CELL_SIZE * 8,   // 8 units detection
    attackCooldown: 1.0,
    attackWindup: 1.0,  // Minimum 1 second telegraph
    attackType: 'melee',
    decisionInterval: 0.4,  // Moderately smart (reassess every 0.4s)
    color: '#888888',
    grassStealth: true,  // Invisible in tall grass
    // Same Area as the Slime — one cell of ground is the shared lesson at depth
    // 1. Only the choreography differs: the rat's danger runs out along its
    // lunge. No `size`, so the small box: a rat threatens where it bites.
    telegraph: { area: 'box', animation: 'clap', attackShape: 'v' },
    recover: { variant: 'jumpBack' },  // Darty and skittish — flinches off after biting
    affinities: ['beast'],
    motif: { name: 'rat', bars: 2 },
    tier: 'weak',
    // Steals coin instead of biting whenever the player is carrying any (see
    // ThiefMechanic) — bite is untouched otherwise. Taking damage OR a
    // successful grab permanently flips the rat to pure flight.
    thiefMechanic: { enabled: true },
    // Walks to a dropped loaf and turns into a tamed rat (CompanionSystem).
    tameableByBread: true
  },

  'P': {
    char: 'P',
    // Renders as a green-tinted 'r' rather than a new glyph — same family,
    // signaled tougher by color alone, so the player's rat-shape memory
    // carries straight over. See Enemy.js's `displayChar` field.
    displayChar: 'r',
    name: 'Plague Rat',
    sfx: { death: 'death_5' },
    description: 'A rat whose bite festers.',
    spellDescription: 'UNTRUSTWORTHY.',
    trueName: 'PESTIS',
    mass: 0.5,
    hp: 4,
    speed: 80,
    acceleration: 400,
    damage: 2,
    attackRange: GRID.CELL_SIZE * 1.75,
    aggroRange: GRID.CELL_SIZE * 8,
    attackCooldown: 1.0,
    attackWindup: 1.3,
    attackType: 'melee',
    decisionInterval: 0.4,
    color: '#9acd32',   // sickly yellow-green — the tier tell, glyph stays 'r'
    grassStealth: true,
    telegraph: { area: 'box', animation: 'clap', attackShape: 'v' },
    recover: { variant: 'jumpBack' },
    affinities: ['beast', 'venom'],
    tier: 'normal',
    onHit: 'poison',
    poisonDuration: 4.0,
    thiefMechanic: { enabled: true },
    tameableByBread: true
  },

  '7': {
    char: '7',
    sfx: { death: 'death_maze_rat' },
    // The Rat family's 'r', tinted the Maze's water-blue (see Plague Rat).
    // Only ever released by a Rat Nest in a deep Maze (MazeTrapSystem) —
    // no zone spawn table lists it.
    displayChar: 'r',
    name: 'Maze Rat',
    description: 'A rat of the deep Maze. It swims, and its bite festers.',
    spellDescription: 'PESTERING.',
    trueName: 'NATATOR',
    mass: 0.5,
    hp: 3,
    speed: 75,
    acceleration: 400,
    damage: 1,
    attackRange: GRID.CELL_SIZE * 1.75,
    aggroRange: GRID.CELL_SIZE * 8,
    attackCooldown: 1.0,
    attackWindup: 1.1,
    attackType: 'melee',
    decisionInterval: 0.4,
    color: '#5fa8b8',
    telegraph: { area: 'box', animation: 'clap', attackShape: 'v' },
    recover: { variant: 'jumpBack' },
    affinities: ['beast', 'venom'],
    tier: 'normal',
    onHit: 'poison',
    poisonDuration: 3.0,
    swimAffinity: true,   // the flood doesn't drown it, and water doesn't slow it
    mazePathing: true     // runs the corridors cell by cell (MazePathingMechanic)
  },

  '3': {
    char: '3',
    name: 'Monkey',
    sfx: { death: 'death_4' },
    description: 'Greedy and nimble. ',
    spellDescription: 'COWARDLY.',
    trueName: 'DREI',
    mass: 0.6,
    hp: 6,
    speed: 100,
    acceleration: 500,  // Agile — quick to close and quick to bolt
    damage: 1,
    attackRange: GRID.CELL_SIZE * 1.75,
    aggroRange: GRID.CELL_SIZE * 9,
    attackCooldown: 1.4,
    attackWindup: 0.9,
    attackType: 'melee',
    decisionInterval: 0.3,
    color: '#996633',
    telegraph: { area: 'box', animation: 'clap', attackShape: 'v' },
    recover: { variant: 'jumpBack' },
    movementStyle: 'jumper',
    movementConfig: {
      jumpInterval: 0.7,
      jumpSpeed: 150,
      jumpDuration: 0.2,
      zigzagStrength: 0.6
    },
    affinities: ['beast'],
    tier: 'normal',
    // Steals like Rat (see ThiefMechanic) but goes for the satchel instead
    // of coin, and with a leap instead of its bite: while the player carries
    // an ingredient or a weapon, it leaps from out of bite range and the
    // landing ejects up to 3 ingredients (keeping 1) and knocks the held
    // weapon away. Up close it bites like any melee enemy. Taking damage OR
    // a successful grab permanently flips it to pure flight, same as Rat.
    thiefMechanic: { enabled: true, steals: 'satchel' },
    leapAttack: {
      enabled: true,
      steal: true,
      triggerRangeMin: GRID.CELL_SIZE,
      triggerRangeMax: GRID.CELL_SIZE * 7,
      cooldown: 6.0,
      windupTime: 1.0,
      airTime: 1.2,
      arcLift: GRID.CELL_SIZE,  // A minor arc, the Frost Wolf's
      landRadius: GRID.CELL_SIZE * 1.5
    }
  },

  '^': {
    char: '^',
    name: 'Bat',
    sfx: { death: 'death_6' },
    description: 'Latches to flesh and drains steadily.',
    spellDescription: 'DRAINS. HANGS ON.',
    trueName: 'BLODSUGA',
    mass: 0.4,
    hp: 2,
    speed: 70,
    acceleration: 600,  // Very snappy — bats dart and change direction instantly
    damage: 1,  // Not used for sap attacks
    attackRange: GRID.CELL_SIZE * 1.5,  // 1.5 units (faster, closer)
    aggroRange: GRID.CELL_SIZE * 10,    // 10 units (very aware)
    attackCooldown: 1.2,
    attackWindup: 1.2,  // Telegraph before latching dive
    attackType: 'sap',  // Sapping attack - locks to player
    sapDamage: 1,  // Fixed 1 damage per tick (not scaled by depth)
    sapDamageInterval: 1.0,  // Deal damage every 1 second while sapping
    decisionInterval: 0.4,  // Very smart (fast reactions)
    color: '#444444',
    float: true,  // Flies — unaffected by lava, water, and mud
    movementStyle: 'kiter',
    movementConfig: {
      kiteDistance: GRID.CELL_SIZE * 3,
      retreatThreshold: GRID.CELL_SIZE * 1.5,
    },
    flockBehavior: {           // Idle: roost on trees or fly as a flock (FlockMechanic)
      perchChance: 0.5,                     // per-flock roll: roosting colony vs airborne flock
      perchObjects: ['Y', 'ŋ'],             // trees and stumps — crow-style perches
      perchSearchRadius: GRID.CELL_SIZE * 6,
      rePerchChance: 0.02,                  // per-second odds a calm flyer settles back onto a perch
      swirlRadius: GRID.CELL_SIZE * 2,      // innermost follower orbit; each layer +70%
      swirlTurnRate: 2.2,                   // rad/sec follower orbit / leader weave
      swirlSpeed: 55,                       // idle flight speed (chase speed is 70)
      sweepPlayerEvery: 3,                  // every 3rd sweep crosses the player; rest roam wide
      sweepOvershoot: GRID.CELL_SIZE * 8,   // player-sweep waypoint lands this far past them
      sweepJitter: GRID.CELL_SIZE * 4,      // player-sweep perpendicular scatter
      sweepWeaveRatio: 0.5                  // sine weave along the sweep (0 = beeline)
    },
    knockbackMultiplier: 0.4, // Barely moves you — it wants to stick, not knock
    affinities: ['beast'],
    tier: 'weak'
  },

  'g': {
    char: 'g',
    name: 'Frog',
    description: 'Zigzag jumper. Snaps its tongue when close.',
    spellDescription: 'WEAK TO SHOCK AND FIRE.',
    trueName: 'GRODA',
    mass: 0.5,
    hp: 5,
    speed: 130,
    acceleration: 800,   // High decel so it stops crisply between jumps
    damage: 1,
    attackRange: GRID.CELL_SIZE * 2.5,  // 2.5 units (must get close for tongue)
    aggroRange: GRID.CELL_SIZE * 10,
    attackCooldown: 2.2,
    attackWindup: 0.5,
    attackType: 'tongue',
    decisionInterval: 0.3,
    color: '#44bb44',
    waterAffinity: true,
    swimAffinity: true,  // Bypasses water speed reduction; uses higher jump speed instead
    grassStealth: true,  // Invisible in tall grass
    movementStyle: 'jumper',
    movementConfig: {
      // Land params
      jumpInterval: 0.85,
      jumpSpeed: 130,
      jumpDuration: 0.17,
      zigzagStrength: 0.75,  // Deterministic left-right alternation strength
      // Water params (faster, longer glide)
      waterJumpInterval: 1.3,
      waterJumpSpeed: 190,
      waterJumpDuration: 0.30
    },
    elementalAffinity: {
      // Frog form (player polymorph) shares the burn weakness — PlayerDamageSystem reads it from here.
      weakness: { 'shock': 2.0, 'burn': 2.0 }
    },
    affinities: ['beast', 'aquatic'],
    sfx: { hit: 'frog', death: 'frog' },
    motif: { name: 'frog', bars: 2 },
    recover: { variant: 'retreat', duration: 0.5 },  // Hops back after the snap; the slow-on-hit lives in CombatSystem's tongue collision, not here
    tier: 'weak'
  },

  // The gray Lake's Frog (MireLake.js): one lives in each Mire lake, and
  // fishing the Mire pulls up another. Never in the spawn tables.
  'p': {
    char: 'p',
    displayChar: 'g',
    name: 'Mire Toad',
    description: 'A giant toad that never leaves the mire. Its tongue drags you in; its bite is worse.',
    spellDescription: 'HEAVY AND SLOW.',
    trueName: 'PALUSTRIS',
    bodyCells: 2,               // Body Cells: a 2×2 body, glyph drawn twice as large
    mass: 6.0,
    knockbackResistance: 1,     // Hits never throw it out of the Mire
    hp: 24,
    speed: 50,
    acceleration: 400,
    // The bite: a heavy snap over the Troll's trapezoid, from a long, still windup.
    damage: 6,
    attackRange: GRID.CELL_SIZE * 2.5,  // From its center: the trapezoid's reach
    aggroRange: GRID.CELL_SIZE * 10,
    attackCooldown: 2.6,
    attackWindup: 2.4,          // 1.2s visible (longer than the Troll's 1.8), stopped
    windupMovement: 'stop',
    attackType: 'melee',
    // The Troll's 'big' trapezoid, pushed out half a cell to start at the
    // mouth of a 2×2 body (shapes are measured from the body's center) and
    // widened near the mouth to match it.
    telegraph: {
      warnShape: { kind: 'trapezoid', length: 2.25, nearWidth: 1.5, farWidth: 3.25, offset: 0.7 },
      hitShape: { kind: 'trapezoid', length: 2.0, nearWidth: 1.25, farWidth: 2.75, offset: 0.75 },
      animation: 'blink',
      attackShape: 'W',
      attackShapeTurn: 90
    },
    decisionInterval: 0.4,
    color: '#6b7a5a',
    waterAffinity: true,
    swimAffinity: true,
    waterBound: true,           // Never leaves the Mire — see WaterBoundMechanic
    // Its tongue (GrappleTongueMechanic) reels the player in through the Mire
    // to the bite.
    grappleTongue: {
      minRange: 2.5, maxRange: 9,   // cells
      extendSpeed: 260, pullSpeed: 26,
      damage: 3,
      cooldowns: { initial: 2.5, miss: 5.0, hit: 7.0 }
    },
    movementStyle: 'jumper',
    movementConfig: {
      // Slow, heavy hops. Mire isn't water to _isOnWater, so these are its only params.
      jumpInterval: 1.8,
      jumpSpeed: 70,
      jumpDuration: 0.35,
      zigzagStrength: 0.3
    },
    // The Sea Snake's preset minus `search` (bug #360): a shore mark it can
    // never reach would stall it.
    states: {
      alert: { movement: 'wander' },
      approach: { movement: 'close' },
      strike: {},
      recover: { duration: 0.6, variant: 'retreat', speed: 0.4 }
    },
    elementalAffinity: {
      resistance: { 'physical': 0.25 },   // Heavily armored hide
      weakness: { 'shock': 1.5 }
    },
    affinities: ['beast', 'aquatic'],
    sfx: { hit: 'frog', death: 'frog' },
    tier: 'elite'
  },

  'T': {
    char: 'T',
    name: 'Troll',
    sfx: { death: 'death_23' },
    description: 'Slow and steady. Each blow staggers. It does not tire.',
    spellDescription: 'TIRELESS AND SLOW.',
    trueName: 'THRYMR',
    mass: 2.5,
    hp: 15,
    speed: 23,
    acceleration: 70,   // Very heavy — once moving it's hard to stop
    damage: 4,
    attackRange: GRID.CELL_SIZE * 2.5,  // 2.5 units (heavy reach)
    aggroRange: GRID.CELL_SIZE * 7,     // 7 units (slow to notice)
    attackCooldown: 2.2,
    attackWindup: 1.8,  // Heavy swing - longer telegraph
    windupMovement: 'advance',  // Shambles forward during the long telegraph
    attackType: 'melee',
    decisionInterval: 1.5,  // Dumb brute (very slow reactions)
    color: '#00aa00',
    recover: { variant: 'knockback', duration: 0.6 },  // Staggers off its own heavy swing
    // Larger trapezoid hitbox — drafted in tools/enemy-editor, never synced
    // into production until now (resolved bug #300).
    telegraph: {
      area: 'trapezoid',
      size: 'big',
      animation: 'blink',
      attackShape: 'T',
      attackShapeTurn: 90
    },
    windupImmune: true,
    isImpact: true,
    affinities: ['humanoid'],
    tier: 'elite'
  },

  'b': {
    char: 'b',
    name: 'Boar',
    sfx: { hit: 'beast_hit', death: 'death_7' },
    description: 'Charges in a straight line. Stuns itself on walls.',
    spellDescription: 'CHARGES. STUNS ON WALL.',
    trueName: 'BERSERK',
    mass: 1.5,
    hp: 5,
    speed: 45,
    acceleration: 300,
    damage: 2,
    attackRange: GRID.CELL_SIZE * 2,
    aggroRange: GRID.CELL_SIZE * 8,
    attackCooldown: 2.5,
    attackWindup: 1.0,
    attackType: 'melee',
    decisionInterval: 0.6,
    color: '#995533',
    grassStealth: true,
    // Melee only. The charge runs on its own `chargeState` machine in
    // EnemyUpdateSystem and resolves damage directly, so it never reaches the
    // melee attack list and is untouched by this block.
    telegraph: { area: 'box', animation: 'slap' },
    chargeMechanic: {
      enabled: true,
      chargeSpeed: 160,       // ~2.5× base speed
      chargeDuration: 0.5,    // Max charge duration before losing steam
      chargeWindup: 0.8,      // Telegraph before charge begins
      cooldown: 3.5,          // Time before it can charge again
      wallStunDuration: 1.5,  // Seconds stunned after hitting a solid
      chargeRange: GRID.CELL_SIZE * 7  // Must be within range to initiate charge
    },
    idleBehavior: 'wander',
    elementalAffinity: {
      resistance: { 'stun': 0.6 },
      weakness: { 'freeze': 1.5 }
    },
    affinities: ['beast'],
    tier: 'normal'
  },


  // --- Venom ---

  // No enemies built at this time
  
  // --- Goo ---

  'o': {
    char: 'o',
    name: 'Slime',
    description: 'Leaves a slick trail that slows anything caught in it.',
    spellDescription: 'WEAK TO BLADES.',
    trueName: 'OLJA',
    hp: 3,
    speed: 20,
    acceleration: 200,
    damage: 1,
    attackRange: GRID.CELL_SIZE * 2,  // 2 units
    aggroRange: GRID.CELL_SIZE * 6,   // 6 units (slower, shorter range)
    attackCooldown: 1.2,
    attackWindup: 1.0,  // Clear 1-second telegraph
    windupImmune: true,  // Cannot be interrupted
    windupMovement: 'advance',  // Keep closing during windup so a backing player stays in range
    attackType: 'melee',
    decisionInterval: 0.8,  // Dumb enemy (slow reaction time)
    color: '#00ff00',
    // The player's first Telegraph. `blink` is stated rather than left to
    // default: the still tell is the choice, not an oversight. windupImmune
    // means reading the Area is the only answer, which is why this is the
    // enemy that teaches the Area at all.
    telegraph: { area: 'box', animation: 'blink' },
    // Burn won't take on goo; a fire weapon's hit still lands (statusImmunity).
    elementalAffinity: { immunity: ['poison'], statusImmunity: ['burn'], weakness: { freeze: 2.0 } },
    freezePermanent: true,
    wetDot: true,  // wet pips are damage over time (EnemyStatusEffects)
    mergeOnContact: true,  // two Slimes that touch become one (MergeMechanic)
    affinities: ['goo'],
    sfx: { hit: 'goo_hit', death: ['goo_death_1', 'goo_death_2'] },
    tier: 'weak'
  },

  '9': {
    char: '9',
    // The Slime's 'o' in purple: split from the Purple Giant Slime. Where a
    // green Slime freezes, a purple one takes the element (Imbue,
    // ImbuePoolSystem). No zone spawn table lists it.
    displayChar: 'o',
    name: 'Purple Slime',
    description: 'A slime that drinks lightning, frost and fire, and gives them back.',
    spellDescription: 'WEAK TO BLADES.',
    trueName: 'NEUN',
    hp: 3,
    speed: 20,
    acceleration: 200,
    damage: 1,
    attackRange: GRID.CELL_SIZE * 2,
    aggroRange: GRID.CELL_SIZE * 6,
    attackCooldown: 1.2,
    attackWindup: 1.0,
    windupImmune: true,
    windupMovement: 'advance',
    attackType: 'melee',
    decisionInterval: 0.8,
    color: '#aa55ff',
    telegraph: { area: 'box', animation: 'blink' },
    elementalAffinity: { immunity: ['poison'], statusImmunity: ['burn'], weakness: { freeze: 2.0 } },
    freezePermanent: true,
    wetDot: true,
    mergeOnContact: true,
    imbue: { enabled: true, duration: 10.0 },
    affinities: ['goo'],
    sfx: { hit: 'goo_hit', death: ['goo_death_1', 'goo_death_2'] },
    tier: 'weak'
  },

  'M': {
    char: 'M',
    ...GIANT_SLIME_BODY
  },

  '8': {
    char: '8',
    // The Giant Slime in yellow's Imbue Pool room, purple where green's is
    // green: a purple slime takes an element where a green one only freezes
    // (Imbue, ImbuePoolSystem). Its split children are Purple Slimes.
    displayChar: 'M',
    ...GIANT_SLIME_BODY,
    name: 'Purple Giant Slime',
    description: 'A bloated mother-slime that drinks lightning, frost and fire.',
    trueName: 'ACHT',
    color: '#aa55ff',
    splitOnDamage: { ...GIANT_SLIME_BODY.splitOnDamage, spawnChar: '9' },
    // Imbue: takes electric/ice/fire for `duration` s (ImbuePoolSystem).
    imbue: { enabled: true, duration: 10.0 }
  },


  // --- Humanoid ---

  'G': {
    char: 'G',
    name: 'Goblin',
    description: 'Keeps its distance with a bow, but drops it fast for any better weapon it finds on the ground.',
    spellDescription: 'WANTS YOUR LOOT.',
    trueName: 'GRABEN',
    hp: 7,
    speed: 50,
    damage: 2,
    attackRange: GRID.CELL_SIZE * 6,  // 6 units (ranged)
    aggroRange: GRID.CELL_SIZE * 10,  // 10 units (ranged awareness)
    attackCooldown: 1.8,
    attackWindup: 2.0,  // 1s real telegraph (double-seconds, ENEMY_TIMER_RATE)
    attackType: 'ranged',
    projectileType: 'arrow',
    movementStyle: 'keeper',  // Maintains bow range; swapped to chaser when a melee weapon is equipped
    decisionInterval: 0.45,  // Moderately smart
    color: '#00aa00',
    itemUsage: {
      enabled: true,
      canPickup: true,
      pickupRange: GRID.CELL_SIZE * 3,
      // Goblins covet any weapon, plus health pots. Pickup priority compares
      // weapon damage against current loadout — see evaluateItemPickup.
      preferredItems: [')', '†', '⫯', '⊤', '↑', '↾', 'H'],
      useRange: GRID.CELL_SIZE * 8,
      useCooldown: 2.0,
      maxItems: 2,
      dropOnDeath: true,
      useConsumablesAt: 0.4
    },
    // An emptied bow (10 arrows per room) turns it coward until the quiver
    // refills — see QuiverRechargeMechanic. rechargeTime is double-seconds.
    quiverRecharge: { enabled: true, rechargeTime: 20.0 },
    // When spawned as a Brute follower, leaderRef gets set on the instance and
    // this orbits the leader at formationRadius. Standalone goblins have no
    // leaderRef so the block is inert.
    followLeader: {
      enabled: true,
      formationRadius: GRID.CELL_SIZE * 3,
      nearPlayerRange: GRID.CELL_SIZE * 10,
      orbitSpeed: 1.2
    },
    // Per-instance random spawn loadout (RoomGenerator rolls this for standalone
    // goblins so they appear with assorted basic weapons). Bow-dominant: duped
    // entries weight the pool so most goblins carry a bow; melee variants are
    // the occasional outlier rather than the norm.
    spawnEquipment: {
      chance: 1.0,
      weapons: [')', ')', ')', ')', ')', ')', ')', '†', '⊤', '↑']
    },
    affinities: ['humanoid'],
    sfx: { hit: 'hit_humanoid', aggro: 'goblin_aggro', death: 'death_13' },
    tier: 'normal'
  },

  // Betrayed Errand traveler (feature-inbox): not spawned by normal room
  // generation — ErrandSystem._becomeHostile() spawns this the moment the
  // player lands a hit on the ErrandCharacter NPC (Errand-only attackability
  // special case), and again on any later re-entry into an E room for the
  // rest of the run (see roomFeatures.spawnRoomNeutralCharacters). Fast and
  // near-unhittable rather than dangerous per hit — the punishment for
  // attacking a trade partner is losing the trade, not a tough fight. Killing
  // it drops its purse and ends the traveler for the run
  // (ErrandSystem.rollSlainDrops).
  'E': {
    char: 'E',
    sfx: { death: 'death_betrayed_traveler' },
    name: 'Betrayed Traveler',
    description: 'Once a trade partner — now it only wants blood, and it is very hard to land a hit on.',
    spellDescription: 'THE DEAL IS OFF.',
    trueName: 'PRODITOR',
    mass: 0.5,
    hp: 4,
    speed: 130,          // Fastest in the roster — "moves very quickly"
    acceleration: 700,
    damage: 4,
    attackRange: GRID.CELL_SIZE * 1.5,
    aggroRange: GRID.CELL_SIZE * 10,
    attackCooldown: 0.6,
    attackWindup: 0.3,
    attackType: 'melee',
    decisionInterval: 0.25,
    color: '#ff4444',
    telegraph: { area: 'box', animation: 'clap', attackShape: 'v' },
    recover: { variant: 'jumpBack' },
    affinities: ['humanoid'],
    tier: 'normal',
    // "Almost always successfully avoid player attacks" — see the dodgeChance
    // check in Enemy.takeDamage().
    dodgeChance: 0.9
  },

  'B': {
    char: 'B',
    sfx: { hit: 'hit_humanoid', death: 'death_goblin_brute' },
    // Reads as his pack's letter, drawn big (size = tier, like the Giant
    // Slime's huge o) — see Enemy.js's `displayChar` field.
    displayChar: 'G',
    name: 'Goblin Brute',
    description: 'A hulking goblin chief. Bashes with a stone hammer and calls his pack.',
    spellDescription: 'RALLIES. CHARGES. SMASHES.',
    trueName: 'BOLVERK',
    mass: 2,
    hp: 22,
    // Slower than his pack (Goblins 70) so the "player is distant" rally
    // trigger still fires, but no longer a crawl: at 44 / acceleration 70
    // friction held him to 38 px/s against the player's 180.
    speed: 56,
    acceleration: 220,
    damage: 3,
    attackRange: GRID.CELL_SIZE * 2.5,
    aggroRange: GRID.CELL_SIZE * 12,
    attackCooldown: 1.8,
    attackWindup: 1.2,
    windupMovement: 'advance',
    attackType: 'melee',
    decisionInterval: 0.7,
    color: '#117711',
    // The stone hammer: a big circle slam the size of his 2.5-cell reach,
    // where the shapeless swing was one cell and missed at range. Impact, so
    // a Staff block doesn't turn it (as with the Troll's slam).
    telegraph: { area: 'circle', size: 'big', animation: 'blink' },
    isImpact: true,
    chargeMechanic: {
      enabled: true,
      // The Bash is the bursty moment: 240 px/s (216 after friction) for
      // 0.75 dbl-sec covers ~5 cells, the full chargeRange it triggers from,
      // so a ram started at range reaches glyph contact (130 × 0.55 fell
      // two cells short of the player it was aimed at).
      chargeSpeed: 240,
      chargeWindup: 1.2,             // Big telegraph — readable
      chargeDuration: 0.75,
      damageMult: 1.5,               // Bash lands harder than the hammer swing
      cooldown: 5.0,
      wallStunDuration: 1.6,
      chargeRange: GRID.CELL_SIZE * 5
    },
    rallyCall: {
      enabled: true,
      triggerDistance: GRID.CELL_SIZE * 10,  // Player must be > this from chief
      cooldown: 6.0,
      indicatorDuration: 1.0,
      indicatorChar: '!',
      indicatorColor: '#ff3333',
      followerBoostMultiplier: 1.3,  // +30% speed
      followerBoostDuration: 2.0,
      packLossSpeedMax: 2.0          // chief's own speed: 1× with full pack → 2× with none left
    },
    elementalAffinity: { weakness: { stun: 1.5 } },
    affinities: ['humanoid'],
    tier: 'boss'
  },

  'O': {
    char: 'O',
    name: 'Ogre',
    sfx: { death: 'death_8' },
    description: 'A slow, heavy brute armed with whatever bludgeon it finds. Hits harder than it looks.',
    spellDescription: 'BIG. HITS HARD.',
    trueName: 'ORCUS',
    mass: 2,
    hp: 11,
    speed: 25,
    acceleration: 80,   // Heavy momentum — slow to start and slow to turn
    damage: 3,
    attackRange: GRID.CELL_SIZE * 2.5,  // 2.5 units (heavy reach)
    aggroRange: GRID.CELL_SIZE * 7,     // 7 units (slower reaction)
    attackCooldown: 1.5,
    attackWindup: 1.2,  // Slow heavy attack - longer telegraph
    windupMovement: 'advance',  // Lumbers forward during telegraph
    attackType: 'melee',
    decisionInterval: 0.7,  // Dumb brute (slow to react)
    color: '#aa5500',
    itemUsage: {
      enabled: true,
      canPickup: true,
      pickupRange: GRID.CELL_SIZE * 2,
      preferredItems: ['/', '|', 'H'],  // Heavy weapons, health
      useRange: GRID.CELL_SIZE * 3,
      useCooldown: 2.0,
      maxItems: 1,
      dropOnDeath: true,
      useConsumablesAt: 0.3
    },
    affinities: ['humanoid'],
    tier: 'normal'
  },

  'L': {
    char: 'L',
    sfx: { hit: 'hit_humanoid', death: 'death_looter' },
    name: 'Looter',
    description: 'Takes what it finds. Fights with whatever that is.',
    spellDescription: 'LOOTS ON SIGHT.',
    trueName: 'LATRO',
    hp: 6,
    speed: 50,
    damage: 2,
    attackRange: GRID.CELL_SIZE * 2,  // 2 units (melee)
    aggroRange: GRID.CELL_SIZE * 8,   // 8 units
    attackCooldown: 1.2,
    attackWindup: 1.0,  // Minimum 1 second telegraph
    attackType: 'melee',
    decisionInterval: 0.3,
    color: '#ccaa00',
    itemUsage: {
      enabled: true,
      canPickup: true,
      pickupRange: GRID.CELL_SIZE * 4,
      preferredItems: ['-', '/', '|', 'H', 'c'],  // Weapons, health, coins
      useRange: GRID.CELL_SIZE * 3,
      useCooldown: 1.5,
      maxItems: 3,
      dropOnDeath: true,
      useConsumablesAt: 0.3
    },
    affinities: ['humanoid'],
    tier: 'normal'
  },

  'd': {
    char: 'd',
    name: 'Duelist',
    sfx: { hit: 'hit_humanoid', death: 'death_20' },
    description: 'Dances side to side within reach between attacks, then parries the attack and counters.',
    spellDescription: 'WATCH THE FLASH.',
    trueName: 'DIMICATOR',
    hp: 7,
    speed: 44,
    acceleration: 360,
    mass: 0.85,
    damage: 3,
    attackRange: GRID.CELL_SIZE * 2,
    aggroRange: GRID.CELL_SIZE * 9,
    attackCooldown: 1.6,
    attackWindup: 1.0,
    windupMovement: 'advance',  // Steps forward on the swing — closes the gap it created
    attackType: 'melee',
    decisionInterval: 0.30,
    color: '#99aacc',
    movementStyle: 'keeper',            // keeper strafe fields; Approach swaps the verb to the dance
    movementConfig: {
      danceStep: 0.45                   // seconds on each side before the step turns
    },
    approach: { movement: 'dance' },    // closes to reach, then steps side to side between attacks
    parryMechanic: {
      enabled: true,
      parryArcDegrees: 100,    // Narrower than original — angling matters
      parryDuration: 0.45,     // Shorter window — less forgiving
      parryCooldown: 2.0,      // More frequent; safe windows are denser too
      parryWindup: 0.25,
      reflectDamage: true,
      counterAttack: false,    // The jab after the windup is its counter, not an instant swing
      parryColor: '#ffffff',
      chargeOnParry: true,     // A caught blow drops the guard into the charge windup, then the jab
    },
    chargeMechanic: {
      enabled: true,
      chargeSpeed: 140,        // ~3× base — fast, but not freight-train heavy
      chargeWindup: 0.35,      // Brief en-garde before the lunge
      chargeDuration: 0.4,     // A lunge, not a sustained push
      cooldown: 3.0,
      wallStunDuration: 1.2,
      chargeRange: GRID.CELL_SIZE * 6,
      initialDelay: 1.2
    },
    idleBehavior: 'wander',
    knockbackMultiplier: 0.6,  // Precision fighter — stays in your face, no escape
    elementalAffinity: {
      resistance: { 'stun': 0.4 }  // Reduced: sophisticated ranged play is rewarded
    },
    affinities: ['humanoid'],
    tier: 'normal'
  },

  'W': {
    char: 'W',
    sfx: { hit: 'hit_17', death: 'death_wizard' },
    name: 'Wizard',
    description: 'Casts from a distance. Patient and very precise.',
    spellDescription: 'PRECISE FROM AFAR.',
    trueName: 'WYRDA',
    hp: 8,
    speed: 30,
    damage: 3,
    attackRange: GRID.CELL_SIZE * 8,  // 8 units (longest range)
    aggroRange: GRID.CELL_SIZE * 12,  // 12 units (magical senses)
    attackCooldown: 2.5,
    attackWindup: 1.0,
    windupMovement: 'retreat',  // Backs away while casting — hard to close on
    attackType: 'magic',
    movementStyle: 'keeper',
    movementConfig: {
      preferredRange: GRID.CELL_SIZE * 7,
      rangeTolerance: GRID.CELL_SIZE * 2
    },
    decisionInterval: 0.3,
    color: '#8800ff',
    affinities: ['humanoid'],
    tier: 'elite'
  },

  'K': {
    char: 'K',
    name: 'Knight',
    sfx: { death: 'death_21' },
    description: 'Armored and disciplined — carries a potion for when the fight turns against it.',
    spellDescription: 'ARMORED. HAS AN ITEM.',
    trueName: 'KNECHT',
    mass: 1.5,
    hp: 13,
    speed: 33,
    acceleration: 120,  // Heavy armor — not as snappy as light enemies
    damage: 4,
    attackRange: GRID.CELL_SIZE * 2,  // 2 units
    aggroRange: GRID.CELL_SIZE * 9,   // 9 units (vigilant)
    attackCooldown: 1.3,
    attackWindup: 1.0,  // Minimum 1 second telegraph
    attackType: 'melee',
    decisionInterval: 0.35,  // Trained warrior (tactical)
    color: '#aaaaaa',
    itemUsage: {
      enabled: true,
      canPickup: true,
      pickupRange: GRID.CELL_SIZE * 2,
      preferredItems: ['-', '/', '|', 'H', '𐤔'],  // Swords, health, armor (𐤔 Bone Armor)
      useRange: GRID.CELL_SIZE * 3,
      useCooldown: 1.5,
      maxItems: 2,
      dropOnDeath: true,
      useConsumablesAt: 0.4
    },
    affinities: ['humanoid'],
    tier: 'elite'
  },

  'a': {
    char: 'a',
    name: 'Shaman',
    sfx: { death: 'death_17' },
    description: 'Buffs nearby allies. It flees toward its kin, not away from you.',
    spellDescription: 'EMPOWERS ITS KIN.',
    trueName: 'AUGUR',
    hp: 5,              // Glass cannon once isolated
    speed: 55,          // Fast enough to actually reach allies before you catch it
    acceleration: 400,  // Snappy — hard to corner
    mass: 0.6,          // Light — knockback disrupts its positioning
    damage: 1,          // A weak hex from behind its pack — the buff stays the real threat
    attackRange: GRID.CELL_SIZE * 10, // Reaches past its preferredRange (9) so the standoff can still bite
    aggroRange: GRID.CELL_SIZE * 12,  // Activates early — starts fleeing before you close in
    attackCooldown: 4.0,
    attackWindup: 2.0,  // 1s real telegraph (double-seconds, ENEMY_TIMER_RATE)
    attackType: 'magic',
    decisionInterval: 0.3,
    color: '#cc8800',  // More saturated — reads as "important"
    movementStyle: 'keeper',
    movementConfig: {
      preferredRange: GRID.CELL_SIZE * 9,  // Stays at far edge — behind its pack
      rangeTolerance: GRID.CELL_SIZE * 1   // Tight: always actively repositioning
    },
    // Recover counts as an attack underway, which holds the Decision Frame
    // clock. Holding it for the whole hex cooldown would starve the buff
    // pulse (it commits through the same clock), so the Shaman leaves Recover
    // after a short step back and pulses between hexes.
    recover: { variant: 'retreat', duration: 0.4, holdCooldown: false },
    buffMechanic: {
      enabled: true,
      buffRadius: GRID.CELL_SIZE * 4,   // Tighter — must physically reach the cluster
      buffCooldown: 4.0,                // Faster cycle = more visible danger windows
      buffWindup: 0.9,
      buffs: ['speed', 'damage'],
      speedMultiplier: 1.6,
      damageMultiplier: 1.5,
      buffDuration: 3.5
    },
    spawning: {
      enabled: true,
      spawnChar: 'r',           // Weak ally on death — the "last rites" pulse
      spawnCooldown: 9999,      // Never spawns during life
      maxSpawns: 1,
      maxLifetimeSpawns: 1,
      spawnRange: GRID.CELL_SIZE * 1.5,
      spawnWindup: 0,
      spawnCount: 1,
      spawnOnDeath: true
    },
    idleBehavior: 'wander',
    knockbackMultiplier: 1.8,  // Light frame — big knockback separates it from allies
    elementalAffinity: {
      weakness: { 'freeze': 2.0 }  // Freeze it mid-run to interrupt the pulse
    },
    affinities: ['humanoid'],
    tier: 'elite'
  },


  // --- Aberration ---

  'm': {
    char: 'm',
    name: 'Mimic',
    sfx: { death: 'death_11' },
    description: 'Disguised as a floor item. Re-disguises between attacks.',
    spellDescription: 'WATCH FOR MOVEMENT.',
    trueName: 'MIMUS',
    mass: 0.9,
    hp: 6,
    speed: 75,
    acceleration: 550,  // Explosive direction changes — hard to track mid-lunge
    damage: 4,
    attackRange: GRID.CELL_SIZE * 2,
    aggroRange: GRID.CELL_SIZE * 12,  // Watches from far — it chose its spot
    attackCooldown: 3.8,  // Long cooldown: the rhythm IS the window
    attackWindup: 1.2,
    windupMovement: 'stop',  // Freezes during windup — looks like a static object
    attackType: 'melee',
    decisionInterval: 0.25,
    color: '#cc8800',
    // Its sticky tongue (GrappleTongueMechanic) — only while revealed.
    grappleTongue: {
      minRange: 2.5, maxRange: 9,   // cells
      extendSpeed: 320, pullSpeed: 22,
      damage: 5,
      cooldowns: { initial: 3.0, miss: 6.0, hit: 8.0 }
    },
    mimicMechanic: {
      enabled: true,
      revealRadius: GRID.CELL_SIZE * 2.0,   // Tighter — rewards players who pause early
      revealFlashDuration: 0.35,
      disguiseChars: ['⊞'],                   // Always looks like a chest
      redisguiseCooldown: {
        reDisguiseDistance: GRID.CELL_SIZE * 8,  // Player must back off 8 cells
        redisguiseDuration: 2.2                  // Time at distance before re-disguise fires
      }
    },
    movementStyle: 'ambusher',
    movementConfig: {
      wakeRadius: GRID.CELL_SIZE * 2.0,
      burstSpeed: 165,    // Sharp initial lunge
      burstDuration: 0.3  // Stops hard — mimics a stationary object between lunges
    },
    idleBehavior: 'stationary',
    elementalAffinity: {
      weakness: { 'stun': 2.0 },              // Shapeshifter's weakness: locked in one form
      resistance: { 'burn': 0.5, 'freeze': 0.5 }  // Adapts to temperature
    },
    affinities: ['generic'],
    tier: 'elite',
    // A chest that bites still pays out: two Coins, always, on top of its
    // affinity loot (LootSystem rolls authored `drops` in addition).
    drops: [{ char: 'c', chance: 1.0 }, { char: 'c', chance: 1.0 }]
  },


  // ============================================================
  // RED ZONE — fire / scorched
  // ============================================================

  // --- Fire ---
  // Retired from the roster (2026-08 roster revision): Ember Sprite 'E' and
  // Pyroclast 'p' — both were stat-only variants of the keeper/kiter fire
  // archetype with no mechanical idea of their own. Fire Elemental 'F' carries
  // the keeper-fire slot alone now.

  'l': {
    char: 'l',
    name: 'Magma Slug',
    sfx: { death: 'death_8' },
    description: 'Circles you in tightening rings of fire, and bursts into flying embers when it dies — finish it from a step back.',
    spellDescription: 'STEP INSIDE THE RING.',
    trueName: 'LIMAX',
    mass: 1.5,
    hp: 5,
    speed: 38,           // Up from 25 — needs lateral speed to maintain orbit arc
    acceleration: 180,   // Low-ish: momentum-heavy turns, arc has visible inertia
    damage: 2,
    attackRange: GRID.CELL_SIZE * 2,
    aggroRange: GRID.CELL_SIZE * 8,
    attackCooldown: 2.2,
    attackWindup: 1.2,
    windupMovement: 'advance',  // Crashes inward during telegraph — visible commitment
    windupImmune: true,         // a five-flame cone is an area to sidestep — hitting it doesn't cancel it
    attackType: 'fire',
    decisionInterval: 0.5,
    color: '#ff4400',
    lavaImmune: true,
    movementStyle: 'kiter',
    movementConfig: {
      kiteDistance: GRID.CELL_SIZE * 3.2,       // Tight orbit: 3 cells, close enough to threaten
      retreatThreshold: GRID.CELL_SIZE * 2.0,   // Retreats if player steps inside 2 cells
    },
    trailMechanic: {
      enabled: true,
      trailType: 'fire',
      trailInterval: 0.5,       // Fewer, deliberate puddles — ring segments, not smear
      trailDuration: 5.0,       // Lasts one full orbit before fading
      trailRadius: GRID.CELL_SIZE * 1.0
    },
    deathExplosion: {
      enabled: true,
      projectileCount: 6,
      projectileType: 'fire',
      speed: 90,
      damage: 1,
      deathDelay: 0.8
    },
    elementalAffinity: {
      weakness: { 'freeze': 2.5, 'wet': 1.8 }
    },
    affinities: ['fire'],
    tier: 'weak'
  },

  '%': {
    char: '%',
    name: 'Bumper',
    sfx: { death: 'death_18' },
    description: 'Harmless to touch, and that is the problem — it flings you hard. It will not set foot on lava, but it will happily throw you in.',
    spellDescription: 'IT DOES NOT BITE. IT SHOVES.',
    trueName: 'PULSUS',
    hp: 6,
    speed: 42,
    acceleration: 260,
    damage: 0,
    attackType: 'none',    // no ordinary attack — contact is the whole threat (BumpMechanic)
    attackRange: 0,
    aggroRange: GRID.CELL_SIZE * 8,
    decisionInterval: 0.4,
    color: '#ffaa55',
    movementStyle: 'chaser',
    bump: {
      force: 550,          // ~5 cells on bare ground, ~3.9 on grass (the ground slow factor shortens it);
                           // 1100 (a full Rubber Bat launch) threw the player a third of a bare U room
      duration: 0.45,      // Bump Flight, matching the bat launch's knockback window
      cooldown: 0.6        // real seconds between bumps from the same Bumper
    },
    lavaShy: true,         // paths around lava, never steps on it, walks out if thrown in
    lavaImmune: true,      // ...and takes no lava damage while it's there
    // Near melee range it hops onto where the player stood: the hop lands
    // softly, and the bump on arrival is the hit. Timings are enemy-timer
    // data (÷2 real): ~0.7s visible squat, a 2s cooldown.
    leapAttack: {
      enabled: true,
      hop: true,
      counterLeap: false,
      triggerRangeMin: GRID.CELL_SIZE * 1.5,
      triggerRangeMax: GRID.CELL_SIZE * 3,
      cooldown: 4.0,
      windupTime: 1.4,
      airTime: 0.6,
      arcLift: GRID.CELL_SIZE * 0.75
    },
    // Most weapons barely move it; a hammer sends it flying.
    knockbackTaken: { default: 0.25, bySubtype: { hammer: 2.0 } },
    affinities: ['fire'],
    motif: { name: 'bumper', bars: 2 },
    tier: 'weak'
  },

  '*': {
    char: '*',
    sfx: { death: 'death_fairy' },
    // A wild fairy released on a Cursed run (CursedRunSystem.releaseWildFairy)
    // in place of the healing NeutralCharacter Fairy — same glyph and pink.
    // No zone spawn table lists it.
    name: 'Fairy',
    description: 'On a Cursed run a fairy does not heal. It darts in and away.',
    spellDescription: 'IT WILL NOT HEAL YOU.',
    mass: 0.2,
    hp: 2,
    speed: 90,
    acceleration: 600,
    damage: 1,
    attackType: 'none',    // no ordinary attack — the dart's contact is the whole threat (DartMechanic)
    attackRange: 0,
    aggroRange: GRID.CELL_SIZE * 10,
    decisionInterval: 0.3,
    color: '#ffaaff',
    float: true,
    // Between darts it keeps its distance — the flee half of the pattern.
    movementStyle: 'kiter',
    movementConfig: {
      kiteDistance: GRID.CELL_SIZE * 4,
      retreatThreshold: GRID.CELL_SIZE * 2,
    },
    dart: {
      triggerRange: GRID.CELL_SIZE * 6,
      tellTime: 0.4,       // a fifth of a real second, held still
      speed: 260,
      dartTime: 1.0,
      retreatSpeed: 200,
      retreatTime: 0.6,
      cooldown: 2.0,       // one real second between darts
      knockback: 250
    },
    affinities: [],
    tier: 'weak'
  },

  'F': {
    char: 'F',
    name: 'Fire Elemental',
    sfx: { death: 'death_9' },
    description: 'Flame with a will of its own. Keeps its distance and hurls fire at everything in reach.',
    spellDescription: 'FLAME WITH INTENT.',
    trueName: 'FLAMMA',
    hp: 9,
    speed: 35,
    damage: 3,
    attackRange: GRID.CELL_SIZE * 5,  // 5 units (ranged fire)
    aggroRange: GRID.CELL_SIZE * 9,   // 9 units
    attackCooldown: 1.5,
    attackWindup: 1.0,  // Minimum 1 second telegraph
    windupImmune: true,  // five-flame cone — dodge it, a hit doesn't cancel it
    attackType: 'fire',
    movementStyle: 'keeper',  // Stays at flame range; too close and it backs off
    movementConfig: {
      strafeFlipInterval: 1.75,  // Reverses its orbit on a cadence — restless flame, not a wind-up toy
    },
    decisionInterval: 0.4,
    color: '#ff4400',
    elementalAffinity: {
      resistance: { 'stun': 0.5 },
      weakness: { 'freeze': 2.0, 'wet': 1.5 }
    },
    affinities: ['fire'],
    tier: 'normal'
  },


  // --- Beast ---

  'f': {
    char: 'f',
    // Reads as a bat: same '^' glyph as the green Bat, told apart by its red.
    // See Enemy.js's `displayChar` field.
    displayChar: '^',
    name: 'Fire Bat',
    sfx: { death: 'death_6' },
    description: 'Latches to flesh and sets it alight. Faster than its forest kin.',
    spellDescription: 'DRAINS. BURNS. QUICK.',
    trueName: 'FURAX',
    mass: 0.4,
    hp: 5,
    speed: 90,          // Bat is 70 — the fire bat is the quicker flyer
    acceleration: 600,  // Same snappy darting as the Bat
    damage: 1,  // Not used for sap attacks
    attackRange: GRID.CELL_SIZE * 1.5,
    aggroRange: GRID.CELL_SIZE * 10,
    attackCooldown: 1.2,
    attackWindup: 1.2,  // Telegraph before latching dive
    attackType: 'sap',  // Sapping attack - locks to player
    sapDamage: 1,
    sapDamageInterval: 1.0,
    sapBurnDuration: 2.0,  // Each sap tick that lands sets the player burning (CombatSystem)
    decisionInterval: 0.4,
    color: '#ff3322',
    float: true,  // Flies — unaffected by lava, water, and mud
    lavaImmune: true,
    movementStyle: 'kiter',
    movementConfig: {
      kiteDistance: GRID.CELL_SIZE * 3,
      retreatThreshold: GRID.CELL_SIZE * 1.5,
    },
    flockBehavior: {           // Same roost/flock idle as the Bat (FlockMechanic)
      perchChance: 0.5,
      perchObjects: ['Y', 'ŋ'],
      perchSearchRadius: GRID.CELL_SIZE * 6,
      rePerchChance: 0.02,
      swirlRadius: GRID.CELL_SIZE * 2,
      swirlTurnRate: 2.2,
      swirlSpeed: 70,                       // Bat swirls at 55 — scaled with its chase speed
      sweepPlayerEvery: 3,
      sweepOvershoot: GRID.CELL_SIZE * 8,
      sweepJitter: GRID.CELL_SIZE * 4,
      sweepWeaveRatio: 0.5
    },
    knockbackMultiplier: 0.4, // Barely moves you — it wants to stick, not knock
    elementalAffinity: {
      weakness: { 'freeze': 1.8, 'wet': 1.5 }
    },
    affinities: ['beast', 'fire'],
    tier: 'weak'
  },

  't': {
    char: 't',
    name: 'Tortoise',
    sfx: { death: 'death_25' },
    description: 'Hides as a rock until you get close, then rolls its shell straight at you when struck. In lava, it breathes fire instead.',
    spellDescription: 'SHELL. FIRE. LAVA.',
    trueName: 'TESTUDO',
    mass: 2.0,
    hp: 8,
    speed: 55,
    acceleration: 120,
    damage: 1,
    attackRange: GRID.CELL_SIZE * 3,
    aggroRange: GRID.CELL_SIZE * 5,
    attackCooldown: 2.0,
    attackWindup: 1.0,  // Fixed: was 0.8, below minimum 1.0
    attackType: 'melee',
    strikesOnlyInLava: true,  // the melee slot is only its lava fire breath — on land, damage comes from the charging body alone
    decisionInterval: 1.2,
    color: '#886633',
    grassStealth: true,
    shellCamouflage: true,
    lavaImmune: true,
    movementStyle: 'ambusher',
    movementConfig: {
      wakeRadius: GRID.CELL_SIZE * 3,
      burstSpeed: 60,
      burstDuration: 0.6
    },
    idleBehavior: 'stationary',
    // Shell launch: being struck re-tucks the Tortoise (ShellFormMechanic),
    // and after a short coiled pause it erupts into this rolling rush — the
    // Ancient Turtle's ricochet-roll (zone boss, L10) in miniature, teaching
    // the shell-comes-at-you lesson a full zone early.
    chargeMechanic: {
      enabled: true,
      chargeSpeed: 130,          // Rolling rush — halved from 260: was near-undodgeable at close range
      chargeDuration: 0.9,
      chargeWindup: 1.4,         // ~0.7s real behind the red line telegraph — was 0.35, too short to read
      cooldown: 5.0,
      wallStunDuration: 2.5,     // Tips out of the shell on impact — generous punish window, mirrors Rockwarden's
      chargeRange: GRID.CELL_SIZE * 6,
      deflectable: true          // Rolls off BoulderSystem's deflector triangles — the same fixtures the Ancient Shell boss uses
    },
    shellLaunch: {
      enabled: true,
      delay: 0.45,               // Coiled pause before it comes out of the shell
      range: GRID.CELL_SIZE * 6
    },
    hammerFlip: { duration: 3.0 }, // A hammer blow tips it onto its back: stunned, shell-less, open to every hit (HammerFlipMechanic)
    elementalAffinity: {
      // No physical resistance: the shell already stops every blow, and out of it the body is soft.
      weakness: { 'freeze': 1.5, 'wet': 1.5 }
    },
    affinities: ['beast', 'fire'],
    tier: 'normal'
  },


  // --- Gemstone ---

  '0': {
    char: '0',
    name: 'Living Rock',
    sfx: { death: 'death_8' },
    description: 'Indistinguishable from scenery — until it moves. Charges like a boulder; stuns on walls.',
    spellDescription: 'STONE THAT MOVES.',
    trueName: 'NULL',
    mass: 4.0,
    hp: 11,
    speed: 50,
    acceleration: 40,  // Lower: harder to stop, punishes impatience
    damage: 4,
    attackRange: GRID.CELL_SIZE * 2,
    aggroRange: GRID.CELL_SIZE * 8,  // Wider: wakes earlier
    attackCooldown: 2.5,
    attackWindup: 1.2,
    windupMovement: 'advance',
    attackType: 'melee',
    decisionInterval: 0.8,
    color: '#996633',
    grassStealth: true,   // Hides in tall grass until triggered
    movementStyle: 'ambusher',
    movementConfig: {
      wakeRadius: GRID.CELL_SIZE * 3,
      burstSpeed: 160,  // 3.2× base — burst into chargeMechanic territory
      burstDuration: 0.9
    },
    idleBehavior: 'stationary',
    chargeMechanic: {
      enabled: true,
      chargeSpeed: 160,
      chargeWindup: 0.6,   // Quick — commits to charge fast after reveal
      chargeDuration: 1.2, // Sustained push across the room
      cooldown: 4.0,
      wallStunDuration: 2.0,  // Longer than Boar — heavier stone = longer vulnerability
      chargeRange: GRID.CELL_SIZE * 5
    },
    deathExplosion: {
      enabled: true,
      projectileCount: 3,
      projectileType: 'rock',
      speed: 60,
      damage: 1,
      deathDelay: 0.8
    },
    elementalAffinity: {
      resistance: { 'physical': 0.5, 'poison': 0.8, 'burn': 0.7 },
      weakness: { 'magic': 1.5 }
    },
    affinities: ['gemstone'],
    tier: 'normal'
  },

  'R': {
    char: 'R',
    sfx: { hit: 'hit_rockwarden', death: 'death_rattle', burst: 'death_rockwarden' },
    name: 'Rockwarden',
    description: 'Sleeps as a boulder until you cross it. Charges like a landslide. On death, it erupts.',
    spellDescription: 'MAGIC SHATTERS IT.',
    trueName: 'RISI',
    mass: 5.0,
    hp: 18,
    speed: 22,
    acceleration: 50,
    damage: 6,
    attackRange: GRID.CELL_SIZE * 3,
    aggroRange: GRID.CELL_SIZE * 10,
    attackCooldown: 2.2,
    attackWindup: 1.6,
    windupMovement: 'advance',
    attackType: 'melee',
    decisionInterval: 0.9,
    color: '#aa8855',
    shellCamouflage: true,   // Indistinguishable from '0' rock object when stationary
    movementStyle: 'ambusher',
    movementConfig: {
      wakeRadius: GRID.CELL_SIZE * 5,
      burstSpeed: 70,
      burstDuration: 0.9
    },
    idleBehavior: 'stationary',
    chargeMechanic: {
      enabled: true,
      chargeSpeed: 200,          // ~9× base — genuine freight-train moment
      chargeDuration: 0.65,      // Crosses real estate before stopping
      chargeWindup: 1.8,         // Long shudder telegraph — boss weight earns it
      cooldown: 5.0,
      wallStunDuration: 2.5,     // Generous safe window — primary counterplay
      chargeRange: GRID.CELL_SIZE * 10,
      initialDelay: 1.2,
      nearDeathCooldownMultiplier: 0.5   // Below 30% HP (where the blink starts) it charges twice as often — cornered landslide
    },
    deathExplosion: {
      enabled: true,
      projectileCount: 8,
      projectileType: 'rock',
      speed: 110,
      damage: 2,
      deathDelay: 0.8
    },
    elementalAffinity: {
      resistance: { 'physical': 0.5, 'burn': 0.6 },
      weakness: { 'magic': 2.0, 'wet': 1.5 }
    },
    affinities: ['gemstone'],
    tier: 'boss'
  },


  // --- Humanoid ---

  'k': {
    char: 'k',
    name: 'Miner',
    sfx: { hit: 'hit_humanoid', death: 'death_20' },
    description: 'Swings a heavy pickaxe that sends you flying — usually into a hazard.',
    spellDescription: 'HIGH KNOCKBACK HIT.',
    trueName: 'KNACKEN',
    mass: 2.0,
    hp: 7,
    speed: 28,
    acceleration: 100,
    damage: 4,
    // Grown to cover both Strike bands below — Strike is only ever entered
    // within attackRange, so the far band's ring slam needs the range to
    // reach past the old point-blank swing distance.
    attackRange: GRID.CELL_SIZE * 4.5,
    aggroRange: GRID.CELL_SIZE * 7,
    attackCooldown: 1.8,
    attackWindup: 1.2,
    windupMovement: 'advance',
    attackType: 'melee',
    decisionInterval: 0.6,
    color: '#888866',
    knockbackMultiplier: 3.5,   // Very high knockback on hit
    isImpact: true,             // Heavy blow — bypasses staff block
    recover: { variant: 'stationary' },   // Plants after a swing — a heavy tool-user doesn't backpedal like a skittish beast
    // Two attack choices by range: point-blank keeps the original pickaxe
    // swing untouched; mid-range gets a big-windup ring slam whose safe
    // dodge is INTO the Miner, not away — a stand-your-ground intelligent
    // humanoid punishing both closeness (swing) and distance (slam).
    strike: {
      bands: [
        { within: GRID.CELL_SIZE * 2.5 },   // point-blank: unchanged swing
        {
          telegraph: { area: 'ring', animation: 'radiate' },
          movement: 'still',   // plants for the read instead of advancing through it
          windup: 2.2,         // big windup — "get out of the way"
          damage: 5,
          knockback: 900,
          // The answer to the slam is stepping inside the ring, not hitting
          // first: a hit during this band's windup doesn't cancel it (its
          // point-blank swing above still breaks on damage).
          windupImmune: true
        }
      ]
    },
    elementalAffinity: {
      resistance: { 'physical': 0.6, 'stun': 0.8 },
      weakness: { 'magic': 1.5 }
    },
    affinities: ['humanoid'],
    tier: 'normal'
  },

  // Red zone squad. Two to four spawn together (RoomGenerator → spawnPhalanx) and
  // form up on sight: PhalanxMechanic owns the Formation, the held parry is
  // ParryMechanic's `held` variant.
  '4': {
    char: '4',
    name: 'Phalanx',
    sfx: { hit: 'hit_humanoid', death: 'death_phalanx' },
    description: 'Spears behind shields, two to four abreast. Seen, they close ranks; only a back takes a blow.',
    spellDescription: 'FORMS A WALL. STRIKE FROM BEHIND.',
    trueName: 'VIER',
    mass: 1.6,
    hp: 6,
    speed: 30,              // ×1.3 once the spear converts it (weaponConversion.js)
    acceleration: 160,
    damage: 2,
    attackRange: GRID.CELL_SIZE * 1.5,   // replaced by the spear's reach on equip
    aggroRange: GRID.CELL_SIZE * 7,
    attackCooldown: 2.2,
    attackWindup: 0,
    attackType: 'melee',
    decisionInterval: 0.6,
    color: '#c8964a',
    // Authored whole (stateDefaults.js): the Alert that never holds and the
    // Approach roll are why.
    states: {
      // Wanders even with the player near — a member that rolled "wander"
      // instead of Search (approach.searchChance) really does wander.
      alert: { movement: 'wander', listen: false },
      // Losing sight, each member rolls: Search the mark, or let it go.
      approach: { movement: 'close', searchChance: 0.5 },
      // The beat before the thrust, guard still up: the read.
      anticipate: { duration: 0.8, breakIf: { outOfBand: true } },
      strike: {},
      // Plants after the thrust, guard down — the opening.
      recover: { duration: 1.0, variant: 'stationary' },
      search: {},
    },
    // The front. Held, not cycled: up whenever the Phalanx isn't thrusting or
    // recovering, and only melee from inside the arc is turned aside.
    parryMechanic: {
      enabled: true,
      held: true,
      parryArcDegrees: 180,
      parryWindup: 0.5,        // raising it again after a thrust or a stun
      parryCooldown: 1.0,      // after a stun or knockback breaks it
      parryColor: '#e0c890'
    },
    phalanx: {
      enabled: true,
      squadSize: { min: 2, max: 4 },   // rolled per squad
      formations: ['line', 'ring'],
      spacing: GRID.CELL_SIZE * 1.25,
      thinkInterval: 0.8,      // how often the squad re-decides (enemy-timer seconds)
      headingTurnRate: 0.7,    // radians per enemy-timer second the Formation turns
      guardTurnRate: 1.6,      // radians per enemy-timer second one guard turns
      strikeStagger: 1.2,      // the others' spears wait this long after a thrust
      advanceSpeedMult: 0.6    // the Formation closes slower than a member walks
    },
    // Every Phalanx carries a Spear. It never picks anything up.
    itemUsage: {
      enabled: true,
      canPickup: false,
      preferredItems: [],
      useRange: GRID.CELL_SIZE * 2,
      useCooldown: 1.5,
      maxItems: 1,
      dropOnDeath: true,
      useConsumablesAt: 0
    },
    spawnEquipment: { chance: 1.0, weapons: ['↑'] },
    elementalAffinity: {
      resistance: { 'burn': 0.7 }
    },
    affinities: ['humanoid'],
    tier: 'normal'
  },

  // Zone-tagged 2026-08: moved out of ROOM-SPECIFIC — it spawns from Red's
  // depth tables (L3-11) and is Red-roster content, not room furniture.

  '6': {
    char: '6',
    name: 'Bomb',
    sfx: { death: 'death_19' },
    description: 'Flees at the sight of you, swelling fatter every time it slips away. Corner it enough times and it stops running.',
    spellDescription: 'GROWS UNSEEN. EXPLODES CORNERED.',
    trueName: 'SECHS',
    mass: 0.7,
    hp: 5,
    speed: 58,             // faster than Magma Slug's kite (38), slower than Trap Goblin's flee (72) —
                            // has to actually break sightlines to earn lookback growth
    acceleration: 380,
    attackType: 'none',    // no ordinary attack — detonation is entirely RipenMechanic-owned
    attackRange: 0,
    aggroRange: GRID.CELL_SIZE * 9,
    decisionInterval: 0.3,
    color: '#dd3333',
    lavaImmune: true,
    // No `approach`/`search` — both of Alert's transition doors fall through
    // to `flee` (EnemyStateMachine's FALLBACK), same wildcard Trap Goblin
    // uses. RipenMechanic retroactively declares both once growth maxes at
    // 3 — the one-time archetype flip from prey to predator.
    states: {
      alert: {},
      flee: { lookbackInterval: 1.6 },   // snappier than the 2.0 default so growth reads responsively
      lookback: {},   // required — see EnemyStateMachine's FALLBACK comment on the flee/lookback asymmetry
      withdraw: { duration: 0.6 }
    },
    ripenMechanic: {
      enabled: true,
      growDuration: 3.0,        // double-seconds (1.5s real) — waggle+expand animation per attempt
      waggleAngle: 15,          // degrees, spec-literal
      waggleCycles: 3,
      growthScales: [1.0, 1.2, 1.45, 1.75],   // render scale at growth level 0..3
      blinkDelay: 2.0,          // double-seconds (1.0s real) — doubled from the spec-literal 1.0
      detonateRange: GRID.CELL_SIZE * 1.25,
      detonateDamage: 8,        // point-blank hit — bumped from the spec-literal 5 per playtest feedback ("should be... devastating")
      shockwaveMaxRadius: GRID.CELL_SIZE * 5,   // was 3.5 — reads as a large blast, not a puff
      shockwaveSpeed: 220,
      shockwaveDamage: 6,       // falls off slightly vs. the point-blank hit
      shockwaveKnockback: 320,
      burnDuration: 3.0         // real seconds — ignites anything caught in the blast (matches Firecracker's burn duration)
    },
    idleBehavior: 'wander',
    elementalAffinity: {
      weakness: { 'freeze': 2.0 }
    },
    affinities: ['beast'],
    // Once primed, its blink is its windup, and damage doesn't cancel it —
    // killing it mid-blink sets it off where it dies (RipenMechanic.onKilled).
    windupImmune: true,
    // Killed before it primes, a Bomb also drops a Bomb. One that detonated
    // doesn't (LootSystem reads `ripenDetonated`) — that bomb is spent.
    drops: [{ char: '⊗', chance: 1.0 }],
    tier: 'weak'
  },


  // ============================================================
  // CYAN ZONE — ice / frozen
  // ============================================================

  // --- Ice ---

  'c': {
    char: 'c',
    name: 'Breeze Wisp',
    sfx: { death: 'death_9' },
    description: 'Its touch pushes, not wounds — in groups, they take turns knocking you between them.',
    spellDescription: 'PUSHES, NOT STABS.',
    trueName: 'CALIGO',
    mass: 0.3,
    hp: 3,
    speed: 55,           // Fast enough to orbit and reposition between pushes
    acceleration: 600,   // Snappy — ghostly direction changes
    damage: 1,
    attackRange: GRID.CELL_SIZE * 2,
    aggroRange: GRID.CELL_SIZE * 10,  // Wide: pack needs to form from across the room
    attackCooldown: 2.0,  // Longer: each push is an event, not spam
    attackWindup: 1.2,    // Wisp brightens before releasing gust
    attackType: 'melee',
    decisionInterval: 0.35,
    color: '#aaeeff',
    small: true,           // Hides under deep snow — visible as cyan bump
    movementStyle: 'kiter',
    movementConfig: {
      kiteDistance: GRID.CELL_SIZE * 3.5,    // Orbiting radius — just outside melee
      retreatThreshold: GRID.CELL_SIZE * 2,  // Scoots back if player rushes
    },
    packCoordination: true,   // Wisps triangulate from different angles — chain-push emerges naturally
    knockbackMultiplier: 5.0,
    isImpact: true,           // Wind can't be blocked by staff
    float: true,              // Stands on ice tiles it pushes you toward
    elementalAffinity: {
      weakness: { 'burn': 2.0 }
    },
    affinities: ['ice'],
    tier: 'weak'
  },

  'X': {
    char: 'X',
    sfx: { death: 'death_ice_wraith' },
    name: 'Ice Wraith',
    description: 'A pale ghost of cold. Latches on and chills from within.',
    spellDescription: 'CLINGS AND CHILLS.',
    trueName: 'XENOS',
    mass: 0.5,
    hp: 3,
    speed: 45,
    acceleration: 450,  // Light and ghostly — quick direction changes
    damage: 1,
    attackRange: GRID.CELL_SIZE * 1.5,  // 1.5 units
    aggroRange: GRID.CELL_SIZE * 8,     // 8 units
    attackCooldown: 1.2,
    attackWindup: 1.0,  // Fixed: was 0.8, below minimum 1.0
    attackType: 'sap',  // Freezing touch - locks to player
    sapDamage: 1,
    sapDamageInterval: 1.2,  // Slower than bat
    decisionInterval: 0.4,
    color: '#88ddff',
    small: true,           // Hides under deep snow — visible as cyan bump
    float: true,  // Ghostly — drifts over ground hazards
    packCoordination: true,  // Multiple wraiths coordinate latching to exhaust the player
    // Frost Lunge (FrostLungeMechanic): hold, loose a Frost Line (1 freeze pip),
    // then rush to latch — the float speed alone never caught a walking player.
    frostLunge: {
      enabled: true,
      triggerRangeMin: GRID.CELL_SIZE * 2,
      triggerRangeMax: GRID.CELL_SIZE * 6,
      windupTime: 0.6,
      lineSpeed: 260,
      lungeSpeed: 220,
      lungeTime: 0.9,
      cooldown: 4.0,
      initialDelay: 1.5
    },
    elementalAffinity: {
      weakness: { 'burn': 2.0, 'magic': 1.5 }
    },
    affinities: ['ice', 'undead'],
    tier: 'weak'
  },

  'I': {
    char: 'I',
    sfx: { hit: 'hit_ice_golem', death: 'death_rattle', burst: 'death_ice_golem' },
    name: 'Ice Golem',
    description: 'A sleeping glacier, woken by footsteps close by and by the pickaxe. Its frozen shell reflects projectiles — but drops the shield to strike.',
    spellDescription: 'REFLECTS. THEN STRIKES.',
    trueName: 'ISSKAPTR',
    mass: 5,
    hp: 20,
    speed: 14,
    acceleration: 40,   // Glacial inertia — barely moves, hard to stop
    damage: 4,
    attackRange: GRID.CELL_SIZE * 2.5,  // 2.5 units (heavy reach)
    // A beast of very small senses: it notices only what comes right up to it.
    aggroRange: GRID.CELL_SIZE * 2,
    visionLength: GRID.CELL_SIZE * 3,
    attackCooldown: 2.5,
    attackWindup: 1.2,  // Long telegraph — read the windup
    windupMovement: 'advance',  // Heavy golem keeps closing during windup
    attackType: 'melee',
    decisionInterval: 0.8,
    color: '#aaddff',
    // Mining is heard: a pickaxe on stone anywhere on its plane leaves it a
    // memory mark at the stone, and it walks there (miningMark.js).
    hearsMining: true,
    // Dormant until disturbed: a target MOVING within 2 cells (one standing
    // still, or creeping by in short steps, goes unnoticed: 60 px/s is a third
    // of the player's walk), a hit, or
    // mining heard. Losing the target, it gives up and settles back to sleep
    // where it stands: Search abandons to Withdraw, Withdraw ends at once in
    // Dormant. No Alert: it never wanders. The mark may be across the room
    // at a glacier's pace, so Search does not go stale on the way.
    states: {
      dormant: { wake: { radius: GRID.CELL_SIZE * 2, onMotion: 60, onDamage: true, onMark: true } },
      approach: { movement: 'close' },
      strike: {},
      recover: { duration: 0.4, variant: 'retreat', speed: 0.5 },
      search: { staleAfter: 60 },
      withdraw: { duration: 0, to: 'dormant' },
    },
    reflectShield: {
      enabled: true,
      arcDegrees: 360,
      shieldDuration: 999,         // Effectively permanent — drops only during attack windup
      dropsDuringWindup: true,     // The punish window: shield is down for the whole telegraph
      shieldCooldown: 2.5,         // Drops for 2.5s during attack
      reflectDamageBonus: 1.5,     // Ice shards hurt
      shieldPhaseMovement: false,  // Doesn't retreat — it's a walking glacier
      shieldColor: '#aaeeff'
    },
    // Death Blast: blinks over its blast circle, then the whole circle goes
    // off at once and freezes what it catches (DeathExplosion.js)
    deathExplosion: {
      enabled: true,
      style: 'blast',
      element: 'freeze',
      radius: 56,
      damage: 2,
      status: 'freeze',
      statusDuration: 1.5,
      // Real seconds (EnemyUpdateSystem ticks dyingTimer with raw deltaTime).
      // Walking out of the 56px circle from melee range takes ~0.7s at the
      // armed walk (~89 px/s), so 1.0 left no time to notice the blink.
      deathDelay: 1.8
    },
    elementalAffinity: {
      resistance: { 'stun': 0.6, 'poison': 0.8 },
      weakness: { 'burn': 2.0 }
    },
    affinities: ['ice'],
    tier: 'normal'
  },

  'U': {
    char: 'U',
    name: 'Frozen Construct',
    sfx: { death: 'death_15' },
    description: 'An ice shell immune to poison and slow to stagger — shatters into shards when it finally breaks.',
    spellDescription: 'IMMUNE TO COLD.',
    trueName: 'UNDIQUE',
    mass: 2,
    hp: 9,
    speed: 22,
    acceleration: 75,   // Heavy construct — deliberate movement
    damage: 3,
    attackRange: GRID.CELL_SIZE * 2,  // 2 units (melee)
    aggroRange: GRID.CELL_SIZE * 8,   // 8 units
    attackCooldown: 1.6,
    attackWindup: 1.2,
    windupMovement: 'advance',
    attackType: 'melee',
    decisionInterval: 0.6,
    color: '#99ddff',
    trailMechanic: {
      enabled: true,
      trailType: 'ice',
      trailInterval: 0.5,
      trailDuration: 5.5,
      trailRadius: GRID.CELL_SIZE * 1.0
    },
    deathExplosion: {
      enabled: true,
      projectileCount: 5,
      projectileType: 'freeze',
      speed: 60,
      damage: 1,
      spreadAngle: 360,
      deathDelay: 0.8
    },
    elementalAffinity: {
      immunity: ['poison'],
      resistance: { 'physical': 0.5, 'stun': 0.8 },
      weakness: { 'burn': 2.0, 'magic': 1.3 }
    },
    affinities: ['ice'],
    tier: 'normal'
  },

  'u': {
    char: 'u',
    name: 'Glacier Crab',
    sfx: { death: 'death_10' },
    description: 'Lays ice as it moves. Charges across its own frozen ground. Shatters into shards on death.',
    spellDescription: 'ICE TRAIL. ICE SHARDS.',
    trueName: 'UNCUS',
    mass: 2.0,
    hp: 8,
    speed: 28,            // Slow baseline — danger only when charging
    acceleration: 90,     // Low: heavy-body feel between charges
    damage: 2,
    attackRange: GRID.CELL_SIZE * 2.5,
    aggroRange: GRID.CELL_SIZE * 8,
    attackCooldown: 2.0,
    attackWindup: 1.2,
    windupMovement: 'stop',
    attackType: 'melee',
    decisionInterval: 0.65,
    color: '#88ccff',
    movementStyle: 'chaser',   // Between charges: simple pursuit, no kiting
    idleBehavior: 'stationary',
    chargeMechanic: {
      enabled: true,
      chargeSpeed: 110,         // ~4× base speed — perceptibly faster, distinct from Boar
      chargeDuration: 0.6,
      chargeWindup: 0.6,        // Quicker than Boar — scarier in tight rooms
      cooldown: 5.0,
      wallStunDuration: 2.0,    // Longer than Boar — heavier body, bigger payoff
      chargeRange: GRID.CELL_SIZE * 7,
      initialDelay: 0.8
    },
    trailMechanic: {
      enabled: true,
      trailType: 'ice',
      suppressInDeepSnow: true, // Glides over deep snow; scores only bare ground
      trailInterval: 0.4,
      trailDuration: 7.0,       // Long-lived — accumulates as fight drags on
      trailRadius: GRID.CELL_SIZE * 1.1
    },
    deathExplosion: {
      enabled: true,
      projectileCount: 6,
      projectileType: 'freeze',
      speed: 65,
      damage: 1,
      spreadAngle: 360,
      deathDelay: 0.8
    },
    elementalAffinity: {
      weakness: { 'burn': 2.0, 'stun': 1.5 }
    },
    affinities: ['ice', 'aquatic'],
    tier: 'normal'
  },


  // --- Beast ---

  'w': {
    char: 'w',
    name: 'Frost Wolf',
    sfx: { death: 'death_22' },
    description: 'A pack hunter. It waits for its mates before striking.',
    spellDescription: 'HUNTS WITH OTHERS.',
    trueName: 'WULFGAR',
    hp: 4,
    speed: 60,
    damage: 2,
    attackRange: GRID.CELL_SIZE * 2,  // 2 units (melee)
    aggroRange: GRID.CELL_SIZE * 9,   // 9 units (keen senses)
    attackCooldown: 1.2,
    attackWindup: 1,
    attackType: 'melee',
    decisionInterval: 0.3,  // Pack hunter intelligence
    color: '#aaddff',
    movementStyle: 'kiter',
    movementConfig: {
      kiteDistance: GRID.CELL_SIZE * 4,     // Maintain 4 units from player
      retreatOn: 'harmed',                  // Backs off to the ring only after it is hit
      dive: false,                          // Circles and leaps rather than closing to bite —
                                            // until its Patience runs out (moveKiter)
    },
    // Circles at leap range until it has held there holdTime (enemy timer
    // seconds, half of real time; less for each aggroed packmate), then
    // pounces. Its crouch is the tell.
    leapAttack: {
      enabled: true,
      counterLeap: false,                   // A struck wolf keeps its distance discipline
      triggerRangeMin: GRID.CELL_SIZE * 3,
      triggerRangeMax: GRID.CELL_SIZE * 7,
      holdTime: 1.5,
      holdPerMate: 0.3,
      holdMin: 0.3,
      cooldown: 3.0,
      windupTime: 0.9,
      airTime: 0.6,
      arcLift: GRID.CELL_SIZE,
      landRadius: GRID.CELL_SIZE * 1.2,
      landDamage: 2,
      landKnockback: 160,
      shockwaveMaxRadius: GRID.CELL_SIZE * 2,
      shockwaveSpeed: GRID.CELL_SIZE * 8,
      shockwaveDamage: 0,
      shockwaveKnockback: 0
    },
    // Aggro held continuously for 8s brings one more wolf in at a random exit.
    reinforcement: { after: 8.0 },
    packCoordination: true,  // Shares detection & memory marks with all wolves in room
    // Aggro doubles its pace: the chase (Approach) and the run to a memory
    // mark (Search) move at 2× speed; the wander stays at its base 60.
    approach: { speed: 2 },
    search: { speed: 2 },
    elementalAffinity: {
      weakness: { 'burn': 1.8 }
    },
    affinities: ['beast', 'ice'],
    tier: 'weak'
  },

  'y': {
    char: 'y',
    name: 'Yeti',
    sfx: { death: 'death_8' },
    description: 'Massive and relentless. It falls twice before staying down — each rise brings a frenzy.',
    spellDescription: 'FALLS TWICE. RAGES.',
    trueName: 'YMIR',
    mass: 2.5,
    hp: 10,
    speed: 18,
    acceleration: 65,   // Massive inertia — slow to start, hard to stop
    damage: 3,
    attackRange: GRID.CELL_SIZE * 2.5,  // 2.5 units (heavy reach)
    aggroRange: GRID.CELL_SIZE * 7,     // 7 units
    attackCooldown: 2.2,
    attackWindup: 1.2,  // Slow heavy attacks
    windupMovement: 'advance',  // Crashes forward during telegraph
    attackType: 'melee',
    decisionInterval: 0.7,  // Slow thinker
    color: '#eeffff',
    chargeMechanic: {
      enabled: true,
      chargeSpeed: 100,
      chargeWindup: 1.0,
      chargeDuration: 0.7,
      cooldown: 5.0,
      wallStunDuration: 2.0,
      chargeRange: GRID.CELL_SIZE * 6
    },
    trailMechanic: {
      enabled: true,
      trailType: 'ice',
      trailInterval: 0.6,
      trailDuration: 5.0,
      trailRadius: GRID.CELL_SIZE * 1.0
    },
    riseAgain: {
      riseDelay: 3.0,
      riseHpFraction: 0.4,
      pileChar: '8',
      maxRises: 2,
      frenzyOnRise: true,
      frenzyDuration: 3.0,
      frenzyDamageMultiplier: 2.0,
      frenzySpeedMultiplier: 1.5
    },
    elementalAffinity: {
      resistance: { 'physical': 0.6, 'stun': 0.7 },
      weakness: { 'burn': 2.0 }
    },
    affinities: ['beast', 'ice'],
    tier: 'normal'
  },


  // --- Humanoid ---

  'C': {
    char: 'C',
    name: 'Cryomancer',
    sfx: { death: 'death_17' },
    description: 'A caster of ice. Summons wraiths while it still lives.',
    spellDescription: 'CASTS AND SUMMONS.',
    trueName: 'CANDOR',
    hp: 8,
    speed: 28,
    damage: 3,
    attackRange: GRID.CELL_SIZE * 6,  // 6 units (ranged ice magic)
    aggroRange: GRID.CELL_SIZE * 10,  // 10 units
    attackCooldown: 2,
    attackWindup: 1,
    attackType: 'magic',
    movementStyle: 'kiter',
    movementConfig: {
      kiteDistance: GRID.CELL_SIZE * 5,
      retreatThreshold: GRID.CELL_SIZE * 3,
    },
    decisionInterval: 0.35,
    color: '#66ccff',
    trailMechanic: {
      enabled: true,
      trailType: 'ice',
      trailInterval: 0.55,
      trailDuration: 5.0,
      trailRadius: GRID.CELL_SIZE * 0.9
    },
    elementalAffinity: {
      weakness: { 'burn': 1.8 }
    },
    spawning: {
      enabled: true,
      spawnChar: 'X',  // Spawns Ice Wraiths
      spawnCooldown: 9.0,
      maxSpawns: 2,
      maxLifetimeSpawns: 4,
      spawnRange: GRID.CELL_SIZE * 4,
      spawnWindup: 1.3,
      spawnCount: 1,
      spawnOnDeath: false
    },
    affinities: ['ice', 'humanoid'],
    tier: 'elite'
  },

  'D': {
    char: 'D',
    sfx: { hit: 'hit_humanoid', death: 'death_frozen_duelist', parry: 'parry_frozen_duelist' },
    name: 'Frozen Duelist',
    description: 'An ice-wreathed fencer. Its parry is always raised — only the attack windup creates an opening.',
    spellDescription: 'WATCH THE FLASH.',
    trueName: 'DUXGLACIE',
    mass: 0.9,
    hp: 10,
    speed: 38,
    acceleration: 300,
    damage: 3,
    attackRange: GRID.CELL_SIZE * 2,
    aggroRange: GRID.CELL_SIZE * 9,
    attackCooldown: 2.0,
    attackWindup: 1.0,
    windupMovement: 'advance',
    attackType: 'melee',
    decisionInterval: 0.35,
    color: '#88ccee',
    movementStyle: 'keeper',
    movementConfig: {
      preferredRange: GRID.CELL_SIZE * 4,
      rangeTolerance: GRID.CELL_SIZE * 1.0
    },
    parryMechanic: {
      enabled: true,
      parryArcDegrees: 360,       // Always raised — full coverage
      parryDuration: 1.5,         // Long active window
      parryCooldown: 3.0,         // Long cooldown = big punish window
      parryWindup: 0.8,           // Telegraph before parry activates
      reflectDamage: false,       // Doesn't reflect melee — just blocks
      counterAttack: true,        // Counters on successful parry
      chargeOnParry: false,
      parryColor: '#aaeeff'
    },
    elementalAffinity: {
      resistance: { 'stun': 0.5 },
      weakness: { 'burn': 1.8 }
    },
    affinities: ['ice', 'humanoid'],
    tier: 'elite'
  },


  // --- Fire ---

  'x': {
    char: 'x',
    sfx: { death: 'death_steam_specter' },
    name: 'Steam Specter',
    description: 'Dives close to burst steam, then retreats through the cloud.',
    spellDescription: 'CLOUD LINGERS. DODGE OUT.',
    trueName: 'XIPHIAS',
    mass: 0.4,
    hp: 5,
    speed: 45,
    acceleration: 350,
    damage: 2,
    attackRange: GRID.CELL_SIZE * 2.5,  // Must close to near-melee to burst
    aggroRange: GRID.CELL_SIZE * 9,
    attackCooldown: 3.0,   // Long cooldown: dive → burst → retreat → hover → repeat
    attackWindup: 1.2,
    windupMovement: 'advance',  // Visibly surges forward — clear "incoming" signal
    windupImmune: true,         // the steam burst always comes — a hit doesn't cancel it: "DODGE OUT."
    attackType: 'magic',
    decisionInterval: 0.4,
    color: '#dddddd',
    small: true,           // Hides under deep snow — visible as cyan bump
    float: true,
    movementStyle: 'kiter',
    movementConfig: {
      kiteDistance: GRID.CELL_SIZE * 5,       // Retreat distance after burst
      retreatThreshold: GRID.CELL_SIZE * 2,
    },
    steamCloud: {
      enabled: true,
      cloudRadius: GRID.CELL_SIZE * 3.0,  // Larger: the lingering cloud is the primary danger
      scaldDuration: 3.0,
      slowDuration: 4.0,                   // Slow outlasts the scald — hazard zone persists
      clearIceTiles: true                  // Melts Glacier Crab ice patches on burst
    },
    elementalAffinity: {
      weakness: { 'wet': 1.8 }
    },
    recover: { variant: 'hide', duration: 0.8 },  // "Retreats through the cloud" — vanishes into it
    affinities: ['fire', 'ice'],
    tier: 'normal'
  },


  // ============================================================
  // YELLOW ZONE — lightning / storm
  // ============================================================

  // --- Electric ---

  'e': {
    char: 'e',
    name: 'Spark',
    sfx: { death: 'death_24' },
    description: 'A jittering ball of lightning. Teleports in zigzags — hard to read.',
    spellDescription: 'PURE VOLTAGE.',
    trueName: 'ELECTRON',
    mass: 0.5,
    hp: 3,
    speed: 90,            // High base — the jump speed feels electric
    damage: 1,
    attackRange: GRID.CELL_SIZE * 2,
    aggroRange: GRID.CELL_SIZE * 9,
    attackCooldown: 1.5,
    attackWindup: 1.0,
    attackType: 'magic',
    magicMissileCount: 1, // one bolt, not the Wizard's spread
    movementStyle: 'jumper',
    movementConfig: {
      jumpInterval: 0.9,
      jumpSpeed: 260,
      jumpDuration: 0.45,
      arcHeight: GRID.CELL_SIZE * 1.6,  // Parabolic visual lift — peaks mid-flight
      zigzagStrength: 0.85,  // Strong deterministic zigzag — chaotic but learnable
      waterGlide: true       // Over water it stops hopping and glides (JumpMechanic)
    },
    acceleration: 700,
    decisionInterval: 0.2,
    color: '#ffff88',
    float: true,
    // Death Blast: the spark stops jittering, blinks over its blast circle
    // and discharges all at once (DeathExplosion.js)
    deathExplosion: {
      enabled: true,
      style: 'blast',
      element: 'magic',
      radius: 36,
      damage: 1,
      deathDelay: 0.8
    },
    elementalAffinity: {
      weakness: { 'wet': 2.0 }
    },
    affinities: ['electric'],
    tier: 'weak'
  },

  'V': {
    char: 'V',
    sfx: { death: 'death_voltaic_golem' },
    name: 'Voltaic Golem',
    description: 'Towers over everything. Discharges in all directions.',
    spellDescription: 'WIDE DISCHARGE.',
    trueName: 'VASTATOR',
    mass: 2.5,
    hp: 12,
    speed: 20,
    acceleration: 70,   // Heavy metal construct — slow to change direction
    damage: 3,
    attackRange: GRID.CELL_SIZE * 4,  // 4 units (AOE discharge)
    aggroRange: GRID.CELL_SIZE * 8,   // 8 units
    attackCooldown: 2.5,
    attackWindup: 1.5,
    windupMovement: 'advance',
    attackType: 'magic',
    movementStyle: 'keeper',
    movementConfig: {
      preferredRange: GRID.CELL_SIZE * 3,
      rangeTolerance: GRID.CELL_SIZE * 1.5
    },
    decisionInterval: 0.65,
    color: '#ffaa00',
    chargeMechanic: {
      enabled: true,
      chargeSpeed: 120,
      chargeWindup: 1.2,
      chargeDuration: 0.6,
      cooldown: 6.0,
      wallStunDuration: 1.8,
      chargeRange: GRID.CELL_SIZE * 7
    },
    elementalAffinity: {
      resistance: { 'physical': 0.5, 'magic': 0.7 },
      weakness: { 'wet': 2.5 }
    },
    affinities: ['electric'],
    tier: 'normal'
  },

  'i': {
    char: 'i',
    sfx: { death: 'death_mirror_imp', parry: 'parry_mirror_imp' },
    name: 'Mirror Imp',
    description: 'Shield down — it advances. Shield up — it retreats and reflects.',
    spellDescription: 'RUSH WHILE IT BACKS AWAY.',
    trueName: 'IMAGO',
    mass: 0.7,
    hp: 6,
    speed: 42,
    acceleration: 320,
    damage: 3,
    attackRange: GRID.CELL_SIZE * 2,
    aggroRange: GRID.CELL_SIZE * 9,
    attackCooldown: 1.5,
    attackWindup: 1.2,
    windupMovement: 'stop',
    attackType: 'melee',
    movementStyle: 'keeper',
    movementConfig: {
      preferredRange: GRID.CELL_SIZE * 5,   // Shield-UP: back away to reflect range
      rangeTolerance: GRID.CELL_SIZE * 1.5
    },
    decisionInterval: 0.35,
    color: '#ccddff',
    reflectShield: {
      enabled: true,
      arcDegrees: 160,            // Wide arc: the retreat makes facing reliable
      shieldDuration: 2.2,        // Up: long enough to back off and hold position
      shieldCooldown: 1.8,        // Up: meaningful open window — commit to rush it
      shieldColor: '#ffffff',
      reflectDamageBonus: 0.5,
      shieldPhaseMovement: true   // Retreats directly away from player while shield is up
    },
    elementalAffinity: {
      weakness: { 'burn': 1.5, 'freeze': 1.3 }
    },
    affinities: ['electric'],
    tier: 'elite'
  },

  'z': {
    char: 'z',
    sfx: { hit: 'hit_17', death: 'death_storm_caller' },
    name: 'Storm Caller',
    description: 'Commands lightning from afar. Calls sparks to defend itself.',
    spellDescription: 'COMMANDS SPARKS.',
    trueName: 'ZEUS',
    hp: 9,
    speed: 30,
    damage: 3,
    attackRange: GRID.CELL_SIZE * 7,  // 7 units (long range)
    aggroRange: GRID.CELL_SIZE * 11,  // 11 units
    attackCooldown: 2.2,
    attackWindup: 1,
    attackType: 'magic',  // Lightning strikes
    movementStyle: 'keeper',  // Calls storms from max range; summons sparks as shields
    decisionInterval: 0.3,  // Intelligent caster
    color: '#ffcc00',
    elementalAffinity: {
      weakness: { 'wet': 1.8 }
    },
    spawning: {
      enabled: true,
      spawnChar: 'e',  // Spawns Sparks
      spawnCooldown: 10.0,
      maxSpawns: 3,
      maxLifetimeSpawns: 6,
      spawnRange: GRID.CELL_SIZE * 5,
      spawnWindup: 1.4,
      spawnCount: 1,
      spawnOnDeath: true,
      spawnOnDeathCount: 2
    },
    affinities: ['electric', 'humanoid'],
    tier: 'elite'
  },


  // --- Beast ---

  'j': {
    char: 'j',
    name: 'Volt Spider',
    sfx: { death: 'death_11' },
    description: 'Hunts in packs. Its bite arcs between nearby targets.',
    spellDescription: 'BITE ARCS BETWEEN.',
    trueName: 'JORMUN',
    hp: 5,
    speed: 48,
    damage: 2,
    attackRange: GRID.CELL_SIZE * 2,  // 2 units (melee)
    aggroRange: GRID.CELL_SIZE * 9,   // 9 units
    attackCooldown: 1.3,
    attackWindup: 1,
    attackType: 'melee',  // Chain lightning on hit
    decisionInterval: 0.3,  // Pack hunter intelligence (same as wolves)
    color: '#dddd00',
    movementStyle: 'kiter',
    movementConfig: {
      kiteDistance: GRID.CELL_SIZE * 3.5,     // Maintain 3.5 units from player
      retreatThreshold: GRID.CELL_SIZE * 2.5, // Retreat if player within 2.5 units during hover
    },
    packCoordination: true,  // Shares detection & memory marks with all spiders in room
    elementalAffinity: {
      weakness: { 'wet': 1.8, 'burn': 1.3 }
    },
    affinities: ['beast', 'electric'],
    tier: 'weak'
  },

  // The Ent: a tree that had enough (src/entities/Ent.js, ForestSystem). Never
  // in a spawn table: cutting or burning the Forest is what brings it. Its
  // steps, its refusal of every hit but fire, and its clock live in the class.
  '2': {
    char: '2',
    displayChar: 'Y',
    name: 'Ent',
    description: 'The wood, walking. Blades and blows mean nothing to it.',
    spellDescription: 'IT COUNTED.',
    trueName: 'SILVANUS',
    bodyCells: 3,               // Body Cells: a 3×3 body
    mass: 20,
    knockbackResistance: 1,
    windupImmune: true,
    hp: 30,
    speed: 0,                   // its steps move it, never its velocity
    damage: 4,
    attackRange: 0,
    aggroRange: GRID.COLS * GRID.CELL_SIZE,
    attackCooldown: 999,
    attackWindup: 0,
    attackType: 'melee',
    decisionInterval: 0.5,
    color: '#5f8f3a',
    // Where each step lands: read by the shared leap telegraph and landing
    // (LungeTelegraphDraw, EnemyUpdateSystem._handleLeapLand).
    leapAttack: {
      enabled: true,
      landRadius: GRID.CELL_SIZE * 1.6,
      landDamage: 4,
      landKnockback: 260,
      shockwaveMaxRadius: GRID.CELL_SIZE * 3.2,
      shockwaveSpeed: 140,
      shockwaveDamage: 1,
      shockwaveKnockback: 160,
      landSfx: 'boss_slam'
    },
    elementalAffinity: {
      weakness: { 'burn': 1.5 }
    },
    affinities: ['nature'],
    tier: 'boss'                // nothing swallows, pins or hexes it
  },

  'h': {
    char: 'h',
    name: 'Thunder Hawk',
    sfx: { death: 'death_14' },
    description: 'A predator that dives like a bolt from above.',
    spellDescription: 'DIVES FROM ABOVE.',
    trueName: 'HAVOC',
    hp: 6,
    speed: 70,
    acceleration: 600,                // The Bat's snap: darts and turns at once
    damage: 2,
    attackRange: GRID.CELL_SIZE * 5,  // 5 units (lightning bolt)
    aggroRange: GRID.CELL_SIZE * 12,  // 12 units (aerial view)
    attackCooldown: 1.8,
    attackWindup: 1,
    attackType: 'ranged',
    decisionInterval: 0.3,
    color: '#ffee44',
    float: true,
    movementStyle: 'kiter',
    movementConfig: {
      kiteDistance: GRID.CELL_SIZE * 5,
      retreatThreshold: GRID.CELL_SIZE * 2.5,
    },
    flockBehavior: {             // Idle: the Bat's flight, roosting on trees or sweeping the room
      spawnsAlone: true,                    // a hunter, not a colony
      perchChance: 0.5,
      perchObjects: ['Y', 'ŋ'],
      perchSearchRadius: GRID.CELL_SIZE * 6,
      rePerchChance: 0.02,
      swirlRadius: GRID.CELL_SIZE * 2,
      swirlTurnRate: 2.2,
      swirlSpeed: 55,
      sweepPlayerEvery: 3,
      sweepOvershoot: GRID.CELL_SIZE * 8,
      sweepJitter: GRID.CELL_SIZE * 4,
      sweepWeaveRatio: 0.5
    },
    // The dive: a long swoop onto the spot the player stood on, dipping low
    // on the way. The curved line it draws in the windup is the path it flies.
    leapAttack: {
      enabled: true,
      counterLeap: false,
      triggerRangeMin: GRID.CELL_SIZE * 2,
      triggerRangeMax: GRID.CELL_SIZE * 10,
      cooldown: 5.0,
      windupTime: 1.4,           // 0.7 real seconds at full health
      airTime: 1.2,
      arcSag: GRID.CELL_SIZE * 1.25,
      landRadius: GRID.CELL_SIZE * 1.2,
      landDamage: 2,
      landKnockback: 200,
      shockwaveMaxRadius: GRID.CELL_SIZE * 1.5,
      shockwaveSpeed: GRID.CELL_SIZE * 8,
      shockwaveDamage: 0,
      shockwaveKnockback: 0
    },
    knockbackMultiplier: 2.0,
    isImpact: true,              // Its bolt bypasses staff block
    elementalAffinity: {
      weakness: { 'wet': 1.8 }
    },
    affinities: ['beast', 'electric'],
    tier: 'normal'
  },


  // --- Humanoid ---

  'n': {
    char: 'n',
    name: 'Trap Goblin',
    sfx: { hit: 'hit_humanoid', death: 'death_13' },
    description: 'Runs at the sight of you. The floor behind it is the danger.',
    spellDescription: 'FLEES AND TRAPS.',
    trueName: 'NIDHOGG',
    mass: 0.6,
    hp: 4,
    speed: 72,            // Fast enough to keep distance
    acceleration: 420,
    // A basic bite, reached only when cornered (flee.cornered below) — it
    // never hunts with it; traps stay the threat at any other range.
    damage: 1,
    attackType: 'melee',
    attackRange: GRID.CELL_SIZE * 1.5,
    attackCooldown: 1.2,
    attackWindup: 0.8,    // 0.4 real seconds — a short tell, it's already panicking
    aggroRange: GRID.CELL_SIZE * 12,
    decisionInterval: 0.55,
    color: '#ccaa00',
    // No `approach`/`search` — both of Alert's transition doors fall through
    // to `flee` instead (EnemyStateMachine's FALLBACK), the wildcard-state
    // mechanism that makes a coward run rather than hunt.
    states: {
      // `requirePursuit` on alert/withdraw: the flee -> lookback -> useTrap
      // episode is meant to be one-shot — lay the trap, get clear, settle —
      // and repeat only for a player who is genuinely still chasing, not one
      // who merely happens to still be visible or in range. useTrap.exit()
      // resets detection flags to look like a freshly-spawned enemy (so the
      // goblin can still notice a target it isn't facing), which reopens
      // both of Alert's doors — sight *and* proximity, the latter needing no
      // facing at all — the instant the next state is entered. Against a
      // stationary player that's a false positive: `requirePursuit` makes
      // both doors additionally require the target to have closed real
      // distance since the current alert/withdraw visit began, so "still
      // there" no longer reads as "still coming."
      alert: { requirePursuit: true },
      // `cornered` covers the gap Lookback doesn't: Lookback only fires a
      // trap once the goblin has actually broken line of sight, so a player
      // fast or cornering enough to close to point-blank range while still
      // plainly visible got no reaction at all — free hits on a "runs at the
      // sight of you" enemy. Cornered, it bites: `cornerTo` defaults to
      // `anticipate`, which (undeclared) falls through to `strike`, and
      // `cornerRange` defaults to `attackRange` — the flipped Rat's exact
      // path (ThiefMechanic). Traps come only from Lookback's confirmed
      // barrier now; before the bite, a cornered goblin dropped a trap at its
      // own feet here (`cornerTo: 'useTrap'`).
      flee: { cornered: true },
      lookback: {},
      // Reached only from the cornered branch above. 'close' turns it to face
      // the player during the windup — it arrives straight from Flee, still
      // facing away, and 'still' would hold that (same reason as the flipped
      // Rat's ThiefMechanic). Strike's `recover` → `approach` both fall back
      // to `flee`, so after the bite it runs again.
      strike: { movement: 'close' },
      // useTrap hands off to withdraw, not straight to alert, so there is a
      // real non-frozen gap (movement: 'back', never moveStill regardless of
      // range — withdraw.js) before anything re-checks for the player at
      // all, rather than the same-tick re-check landing directly in alert
      // used to allow.
      useTrap: { to: 'withdraw' },
      withdraw: { duration: 1.4, requirePursuit: true }  // 0.7 real seconds
    },
    trapLayerMechanic: {
      enabled: true,
      windup: 0.7,          // 0.35 real seconds — lets moveStill's decelerate-to-zero
                             // (accelRate 420) actually play out as a visible skid
                             // instead of firing same-frame as a teleport-stop
      trapTypes: ['slow', 'slow', 'fire', 'freeze', 'stun'],  // slow sets up; fire/freeze/stun punish stopping
      // The player walks into a goblin's trap: every Trap Goblin turns Sprung
      // and runs in for the bite, for up to 8.0 (4 real seconds) — long enough
      // to cross its aggro range while a Slime Bomb's goo still holds the player.
      sprungDuration: 8.0
    },
    idleBehavior: 'wander',
    elementalAffinity: {
      immunity: ['burn'],
      weakness: { 'freeze': 1.5 }
    },
    affinities: ['humanoid'],
    tier: 'weak'
  },

  'q': {
    char: 'q',
    name: 'Alchemist',
    sfx: { hit: 'hit_humanoid', death: 'death_12' },
    description: 'Circles at range. The color it throws tells you what it\'s carrying.',
    spellDescription: 'KILL FOR THE POTION.',
    trueName: 'QUINTA',
    hp: 6,
    speed: 38,
    acceleration: 260,
    mass: 0.7,
    damage: 2,
    attackRange: GRID.CELL_SIZE * 6,
    aggroRange: GRID.CELL_SIZE * 9,
    attackCooldown: 2.4,     // Longer: the circle is the danger window
    attackWindup: 1.2,
    windupMovement: 'retreat',  // Backs away while holding the bottle — visible commit
    attackType: 'ranged',
    projectileType: 'potion',
    movementStyle: 'kiter',
    movementConfig: {
      kiteDistance: GRID.CELL_SIZE * 5.5,   // One unit outside AOE radius
      retreatThreshold: GRID.CELL_SIZE * 3.5,
    },
    decisionInterval: 0.4,
    color: '#ddaa00',
    potionMechanic: {
      enabled: true,
      potionTable: [
        { color: '#ff4400', effect: 'burn',      label: 'fire'      },
        { color: '#4488ff', effect: 'freeze',    label: 'freeze'    },
        { color: '#44cc44', effect: 'poison',    label: 'poison'    },
        { color: '#aa44cc', effect: 'confusion', label: 'confusion' }
      ],
      aoeRadius: GRID.CELL_SIZE * 2.5,
      dropLastThrown: true,     // On death: drops ingredient matching last thrown potion type
    },
    elementalAffinity: {
      immunity: ['burn']
    },
    affinities: ['humanoid'],
    tier: 'normal'
  },

  // Quagmire final-round outcome (RoundCombatSystem._spawnHag) — the "Hag
  // keeps whatever wanders too far south" outcome the rescued Alchemist
  // references. Copies the 'q' Alchemist's kiter+ranged-potion shape
  // (kiter movement already reads as "roaming," ranged-potion mechanic
  // already exists) rather than inventing new AI; only the potion table
  // differs — one entry, a polymorph curse instead of an elemental debuff.
  'Q': {
    char: 'Q',
    sfx: { hit: 'hit_humanoid', death: 'death_hag' },
    name: 'Hag',
    description: 'Circles at range. Her potion doesn\'t burn or freeze — it curses.',
    spellDescription: 'DON\'T LET THE CURSE LAND.',
    trueName: 'QUELEN',
    hp: 6,
    speed: 38,
    acceleration: 260,
    mass: 0.7,
    damage: 2,
    attackRange: GRID.CELL_SIZE * 6,
    aggroRange: GRID.CELL_SIZE * 9,
    attackCooldown: 2.4,     // Longer: the circle is the danger window
    attackWindup: 1.2,
    windupMovement: 'retreat',  // Backs away while holding the bottle — visible commit
    attackType: 'ranged',
    projectileType: 'potion',
    movementStyle: 'kiter',
    movementConfig: {
      kiteDistance: GRID.CELL_SIZE * 5.5,   // One unit outside AOE radius
      retreatThreshold: GRID.CELL_SIZE * 3.5,
    },
    decisionInterval: 0.4,
    color: '#668833',
    potionMechanic: {
      enabled: true,
      potionTable: [
        { color: '#668833', effect: 'polymorph', label: 'curse' }
      ],
      aoeRadius: GRID.CELL_SIZE * 2.5,
      dropLastThrown: true,     // On death: drops ingredient matching last thrown potion type
    },
    elementalAffinity: {
      immunity: ['burn']
    },
    affinities: ['humanoid'],
    tier: 'normal'
  },

  'H': {
    char: 'H',
    name: 'Hex Witch',
    sfx: { death: 'death_17' },
    description: 'Curses and retreats. She waits for confusion to do the work.',
    spellDescription: 'CHASE HER AFTER THE CURSE LANDS.',
    trueName: 'HAEGTES',
    hp: 8,
    speed: 38,
    acceleration: 260,
    damage: 3,
    attackRange: GRID.CELL_SIZE * 4,   // Down from 5: must close to curse range
    aggroRange: GRID.CELL_SIZE * 11,   // Spots player first, plans approach
    attackCooldown: 2.5,
    attackWindup: 1.2,
    windupMovement: 'advance',  // Walks into curse range during windup — the approach IS the telegraph
    attackType: 'magic',
    movementStyle: 'kiter',
    movementConfig: {
      kiteDistance: GRID.CELL_SIZE * 6,
      retreatThreshold: GRID.CELL_SIZE * 3,
    },
    decisionInterval: 0.3,
    color: '#cc44cc',
    hexMechanic: {
      enabled: true,
      curseTypes: ['invert', 'dim', 'silence'],
      curseDuration: 4.0,
      learnSpellOnDeath: 'HEX'
    },
    elementalAffinity: {
      resistance: { 'magic': 0.5 },
      weakness: { 'freeze': 1.5 }
    },
    affinities: ['humanoid'],
    tier: 'elite'
  },


  // ============================================================
  // GRAY ZONE — undead
  // ============================================================

  // --- Undead ---

  'S': {
    char: 'S',
    sfx: { death: 'death_skeleton' },
    name: 'Skeleton',
    description: 'Bones raised from old violence, with nothing left in them for poison to take hold of.',
    spellDescription: 'WAS ALIVE ONCE.',
    trueName: 'SKELETOS',
    hp: 6,
    speed: 35,
    damage: 2,
    attackRange: GRID.CELL_SIZE * 2,  // 2 units
    aggroRange: GRID.CELL_SIZE * 8,   // 8 units
    attackCooldown: 1.1,
    attackWindup: 1.0,  // Minimum 1 second telegraph
    attackType: 'melee',
    decisionInterval: 0.5,  // Average intelligence
    color: '#eeeeee',
    elementalAffinity: { immunity: ['poison', 'lifesteal', 'burn'] },  // Bone — nothing left to poison, no blood to drink, no flesh to burn
    affinities: ['undead'],
    motif: { name: 'skeleton', bars: 4 },
    tier: 'weak'
  },

  'N': {
    char: 'N',
    sfx: { hit: 'hit_17', death: 'death_necromancer' },
    name: 'Necromancer',
    description: 'Raises the dead. Kill it before its army grows.',
    spellDescription: 'KILLS YOUR KILLS.',
    trueName: 'NEKYIA',
    hp: 9,
    speed: 25,
    damage: 2,
    attackRange: GRID.CELL_SIZE * 6,  // 6 units (magic)
    aggroRange: GRID.CELL_SIZE * 10,  // 10 units
    attackCooldown: 2.0,
    attackWindup: 1.0,  // Minimum 1 second telegraph
    attackType: 'magic',
    // One looping shot, flown the way Fester's Gun ('ƒ') flies its bullet.
    magicMissileCount: 1,
    loopOmega: Math.PI * 4,
    loopRadius: 10,
    loopLinearSpeed: 130,
    movementStyle: 'keeper',  // Retreats to casting range while summoning reinforcements
    decisionInterval: 0.4,
    color: '#9944ff',
    spawning: {
      enabled: true,
      spawnChar: 'S',
      spawnCooldown: 8.0,
      maxSpawns: 3,
      maxLifetimeSpawns: 6,
      spawnRange: GRID.CELL_SIZE * 4,
      spawnWindup: 1.5,
      spawnCount: 1,
      spawnOnDeath: false
    },
    affinities: ['undead', 'humanoid'],
    tier: 'elite'  // Same table as Skeleton, better rare drop chance
  },

  'Z': {
    char: 'Z',
    sfx: { death: 'death_risen' },
    name: 'Risen',
    description: 'It falls, and then it gets back up.',
    spellDescription: 'KILL IT TWICE.',
    trueName: 'ZOE',
    hp: 8,
    speed: 22,                         // Shambling — slow but it never stops coming
    damage: 3,
    attackRange: GRID.CELL_SIZE * 2,   // 2 units
    aggroRange: GRID.CELL_SIZE * 12,   // 12 units — relentless, spots you across the room
    attackCooldown: 1.4,
    attackWindup: 1.0,  // Minimum 1 second telegraph
    attackType: 'melee',
    decisionInterval: 0.6,  // Dim — easy to juke, impossible to discourage
    color: '#ccddcc',
    // First death collapses it into a bone pile that rises again at half HP
    // unless the pile is destroyed (or burned out by DoT) before the timer.
    riseAgain: {
      riseDelay: 4.0,
      riseHpFraction: 0.5,
      pileChar: '8'        // Renders as the zone's bone piles — hide in plain sight
    },
    elementalAffinity: {
      weakness: { 'burn': 1.5 }   // Fire lays the dead to rest for good
    },
    affinities: ['undead'],
    tier: 'weak'
  },

  'A': {
    char: 'A',
    sfx: { death: 'death_mourner' },
    name: 'Mourner',
    description: 'Where it grieves, the mist closes in.',
    spellDescription: 'THE MIST FOLLOWS IT.',
    trueName: 'ACHERON',
    hp: 7,
    speed: 30,
    damage: 2,
    attackRange: GRID.CELL_SIZE * 5,   // 5 units (magic)
    aggroRange: GRID.CELL_SIZE * 10,   // 10 units
    attackCooldown: 2.2,
    attackWindup: 1.2,
    attackType: 'magic',
    movementStyle: 'keeper',
    decisionInterval: 0.4,
    color: '#9999bb',
    float: true,  // Ghostly — drifts over ground hazards
    mistThicken: 2,  // Each living Mourner pulls the gray-zone mist in by 2 cells (GrayZoneSystem)
    affinities: ['undead'],
    tier: 'weak'
  },

  'J': {
    char: 'J',
    sfx: { death: 'death_gravejumper' },
    name: 'Gravejumper',
    description: 'It does not walk. It pounces from plot to plot.',
    spellDescription: 'NEVER A STRAIGHT LINE.',
    trueName: 'JACTATOR',
    hp: 4,
    speed: 48,
    damage: 2,
    attackRange: GRID.CELL_SIZE * 2,   // 2 units
    aggroRange: GRID.CELL_SIZE * 10,   // 10 units
    attackCooldown: 1.1,
    attackWindup: 1.0,
    attackType: 'melee',
    movementStyle: 'jumper',
    movementConfig: {
      jumpInterval: 0.9,
      jumpSpeed: 230,
      jumpDuration: 0.4,
      arcHeight: GRID.CELL_SIZE * 1.4,  // Parabolic visual lift — peaks mid-flight
      zigzagStrength: 0.9   // Hard deterministic zigzag — learn the rhythm or get flanked
    },
    decisionInterval: 0.3,
    color: '#aaffcc',
    affinities: ['undead'],
    tier: 'weak'
  },

  'Y': {
    char: 'Y',
    sfx: { death: 'death_barrow_tyrant' },
    name: 'Barrow Tyrant',
    description: 'An old king of the mound — hurls bone from a distance, and nothing interrupts the throw.',
    spellDescription: 'IT DOES NOT FLINCH.',
    trueName: 'YNGVI',
    mass: 3.0,            // Barrow-heavy — shrugs off most knockback
    hp: 14,
    speed: 26,
    damage: 4,
    attackRange: GRID.CELL_SIZE * 7,   // 7 units (hurled bone)
    aggroRange: GRID.CELL_SIZE * 11,   // 11 units
    attackCooldown: 2.0,
    attackWindup: 1.3,
    windupImmune: true,   // Cannot be interrupted — reposition, don't trade
    attackType: 'ranged',
    movementStyle: 'keeper',
    decisionInterval: 0.4,
    color: '#ffffcc',     // Bright bone — deliberately contrasts the dark 'Y' stumps
    affinities: ['undead', 'humanoid'],
    tier: 'elite'
  },


  // ============================================================
  // ROOM-SPECIFIC
  // ============================================================

  // --- Ocean ---

  's': {
    char: 's',
    sfx: { death: 'death_sea_snake' },
    name: 'Sea Snake',
    description: 'Never leaves the water. Spits fire from it, and stabs with a trident if it carries one.',
    spellDescription: 'LOVES THE WATER.',
    trueName: 'SERPENS',
    hp: 3,
    speed: 38,
    damage: 2,
    attackRange: GRID.CELL_SIZE * 6,   // 6 units (fire bolt, shot from the water)
    aggroRange: GRID.CELL_SIZE * 8,    // 8 units
    attackCooldown: 1.8,
    attackWindup: 1.0,
    attackType: 'ranged',
    // Fire bolt: burn element for immunity/resist only. It must never steam or
    // smoke the water it's shot across — enemy shots don't run
    // WaterLavaHitMechanic (player projectiles only); keep it that way.
    projectileType: 'fire',
    decisionInterval: 0.4,
    color: '#00bbcc',
    waterAffinity: true,               // Prefers water; never avoids it while wandering
    waterBound: true,                  // Never leaves it — see WaterBoundMechanic
    // The derived preset minus `search`: the snake responds only on sight and
    // never pursues. Search steered it toward a last-known mark, which for a
    // shore target is on land it can never reach — it stalled there, unable
    // to turn back to a player it could see (bug #360). With Search
    // undeclared, every door into it falls back to Alert, whose sight door
    // re-engages.
    states: {
      alert: { movement: 'wander' },
      approach: { movement: 'close' },
      strike: {},
      recover: { duration: 0.4, variant: 'retreat', speed: 0.5 }
    },
    // Some carry a Trident: held in reserve for a player who comes within its
    // reach (CloseQuartersMechanic), dropped on death. They never pick
    // anything up.
    itemUsage: {
      enabled: true,
      canPickup: false,
      preferredItems: [],
      useRange: GRID.CELL_SIZE * 2,
      useCooldown: 1.5,
      maxItems: 1,
      dropOnDeath: true,
      useConsumablesAt: 0,
      closeQuarters: true
    },
    spawnEquipment: {
      chance: 0.12,   // was 0.35 — Tridents came too easily (1/3 the rate)
      weapons: ['ⲯ']
    },
    // Rarely, the Goggles it sees through the water with (SunkenGlintSystem).
    drops: [{ char: '⚇', chance: 0.05 }],
    elementalAffinity: {
      resistance: { 'freeze': 0.6 },
      weakness: { 'burn': 1.5 }
    },
    affinities: ['venom', 'aquatic'],
    tier: 'weak'
  },

  // --- Cyan mini-boss ---

  '1': {
    char: '1',
    sfx: { hit: 'hit_humanoid', death: 'death_sniper' },
    name: 'Sniper',
    description: 'Watches from a distance and vanishes if you approach. Once it locks on, the shot is instant.',
    spellDescription: 'FIRES FROM AFAR.',
    trueName: 'EINS',
    mass: 4.0,
    hp: 22,
    speed: 18,
    acceleration: 40,
    damage: 4,
    attackRange: GRID.CELL_SIZE * 40,   // vision-gated, not range-gated — see sniperMechanic.visionRange
    aggroRange: GRID.CELL_SIZE * 40,
    attackType: 'custom',               // fully driven by SniperMechanic; standard attack pipeline no-ops
    decisionInterval: 0.9,
    color: '#44ffff',
    idleBehavior: 'stationary',
    wetFootprints: true,               // walking wet leaves prints (WorldEffectsSystem) — tracks it while hidden
    sniperMechanic: {
      enabled: true,
      nearRange: GRID.CELL_SIZE * 5,
      hideDelay: 0.5,
      hiddenMoveSpeed: 54,             // 3x base speed while repositioning unseen
      visionRange: GRID.CELL_SIZE * 40,
      visionLockTime1: 2.0,
      visionLockTime2: 1.0,
      telegraphTime: 0.5,
      beamFadeTime: 0.6,
      beamDamage: 4,
      reticuleSpeed: 220,              // faster than player move (180), slower than dodge roll (~297)
      disturbRadius: GRID.CELL_SIZE * 2,
      cooldownAfterFire: 2.0,
      meleeRange: GRID.CELL_SIZE * 1.5,
      daggerDamage: 3,
      daggerWindup: 0.4,
      daggerCooldown: 1.2
    },
    elementalAffinity: {
      resistance: { 'freeze': 0.5 },
      weakness: { 'burn': 1.5 }
    },
    affinities: ['frost'],
    tier: 'boss'
  }
};

// Enemy spawn tables by depth (legacy - used for fallback)
export const SPAWN_TABLES = {
  0: ['r', 'o'],                              // Depth 0-1: Easy enemies
  2: ['r', 'o', '^', 'G'],                    // Depth 2-4: Add bats and goblins (G has item pickup)
  5: ['o', '^', 'G', 'S', 'L'],                // Depth 5-7: Add looter
  8: ['G', 'S', 'O', 'W', 'F', 'N'],          // Depth 8-10: Add fire elemental, necromancer
  11: ['S', 'O', 'W', 'K', 'N', 'G'],         // Depth 11-14: Add knight (K has item pickup)
  15: ['O', 'W', 'K', 'T', 'F', 'N', 'G', 'L']  // Depth 15+: All enemies (the Ice Golem is a Dungeon Band's)
};

// Zone-specific spawn tables (independent difficulty progression per zone)
export const ZONE_SPAWN_TABLES = {
  'green': {
    // Forest/verdant theme - NO fire/ice/lightning enemies
    0: ['r', 'o'],                                       // L1-2: Rats, Slimes (Boar too common at 1-in-3; first appears L3+)
    3: ['r', 'o', '^', 'G', 'g', 'b', 'P', '3'],      // L3-5: Add Bats, Goblins, Frogs, Boars, Plague Rats, Monkeys
    6: ['o', '^', 'G', 'S', 'g', 'b', 'm', 'P', '3'], // L6-8: Add Skeletons, Mimics ('M' Giant Slime is now boss-only)
    9: ['G', 'S', 'O', 'W', 'g', 'a', 'd', 'P', '3'], // L9-11: Add Ogres, Wizards, Shamans, Duelists
    12: ['S', 'O', 'G', 'W', 'K', 'T', 'L', 'a', 'd'] // L12+: Add Knights, Trolls, Looters, Shamans, Duelists
  },

  // Red/cyan/yellow cap at depth 10 (bossDepth) and only offer zone changes
  // at multiples of 3 (ExitSystem.ZONE_CHANGE_DEPTH_STEP), so their bands sit
  // on those gates — 0/3/6/9 — and stop at 9: an L12 band would never spawn.
  'red': {
    // Fire/scorched theme - NO green/ice enemies
    0: ['l', '%'],                                 // L1-2: Magma Slugs (intro trail mechanic), Bumpers (intro lava spacing)
    3: ['f', 't', 'l', '6', '4'],                  // L3-5: Add Fire Bats, Tortoises, Bombs, Phalanx squads
    6: ['f', '0', 'F', 't', 'k', 'l', '6', '4', 'd'], // L6-8: Add Living Rocks, Fire Elementals, Miners, Duelists
    9: ['f', '0', 'F', 'S', 't', 'k', '6', 'R', '4', 'd'] // L9-10: Add Skeletons (charred bones), Rockwardens
  },

  'cyan': {
    // Ice/frozen theme - NO fire enemies
    0: ['w', 'c'],                          // L1-2: Frost Wolves, Breeze Wisps (intro push)
    3: ['w', 'X', 'c'],                    // L3-5: Add Ice Wraiths
    6: ['X', 'w', 'U', 'u'],               // L6-8: Add Frozen Constructs, Glacier Crabs
    9: ['w', 'U', 'C', 'u', 'x', 'D', 'y'] // L9-10: Add Cryomancers, Steam Specters, Frozen Duelists, Yetis
  },

  'yellow': {
    // Lightning/storm theme - NO water/wet enemies
    0: ['e', 'n'],                          // L1-2: Sparks, Trap Goblins (intro trap reading)
    3: ['e', 'j', 'n', 'q'],               // L3-5: Add Volt Spiders, Alchemists
    6: ['j', 'e', 'h', 'q', 'n'],          // L6-8: Add Thunder Hawks, Alchemists, Trap Goblins
    9: ['j', 'h', 'V', 'q', 'i', 'H', 'z'] // L9-10: Add Voltaic Golems, Mirror Imps, Hex Witches, Storm Callers
  },

  'gray': {
    // Undead theme — the zone caps at depth 10 (lost in the mist), so the
    // bands compress: every tier matters.
    0: ['S', 'Z'],                          // L1-2: Skeletons, Risen (intro rise-again)
    3: ['S', 'Z', 'N', 'A'],                // L3-5: Add Necromancers, Mourners (mist pressure)
    6: ['Z', 'N', 'A', 'J'],                // L6-8: Add Gravejumpers
    9: ['N', 'A', 'J', 'Y']                 // L9-10: Elite undead — Barrow Tyrants
  }
};

export function getEnemyData(char) {
  return ENEMIES[char] || null;
}

// True-name lookup for CALL/COMMAND (see CommandSystem). Exact match against
// the registry's trueName field; returns the data block or null.
export function findEnemyDataByTrueName(trueName) {
  const wanted = (trueName || '').toUpperCase();
  if (!wanted) return null;
  return Object.values(ENEMIES).find(d => d.trueName === wanted) || null;
}

export function getSpawnTable(depth) {
  // Find the highest depth threshold that's <= current depth
  const thresholds = Object.keys(SPAWN_TABLES)
    .map(Number)
    .sort((a, b) => b - a);

  for (const threshold of thresholds) {
    if (depth >= threshold) {
      return SPAWN_TABLES[threshold];
    }
  }

  return SPAWN_TABLES[0];
}

export function getRandomEnemy(depth) {
  const table = getSpawnTable(depth);
  const char = table[Math.floor(Math.random() * table.length)];
  return char;
}

// Dungeon Bands: enemies a zone adds to its spawn band only on a Dungeon
// floor's own roster, keyed by depth threshold like ZONE_SPAWN_TABLES. A
// band lists only the additions, so it never stands alone and cutting an
// enemy from it can't empty a floor.
export const DUNGEON_BANDS = {
  // The Ice Golem sleeps until something moves fast near it: a lone thing
  // found in a Dungeon or the U room's cave, never one of an open room's crowd.
  'cyan': {
    9: ['I']
  }
};

// The band of `bands` (threshold -> roster) that covers `depth`: the highest
// threshold at or below it. Null when `bands` is missing or none is reached.
function bandAt(bands, depth) {
  if (!bands) return null;
  const threshold = Object.keys(bands).map(Number).sort((a, b) => b - a).find(t => depth >= t);
  return threshold === undefined ? null : bands[threshold];
}

// Get random enemy for specific zone (zone-aware spawning)
// `excluded` lists Enemy chars a room keeps out of its random spawns (a letter
// template's `excludedEnemies`). Returns null when the exclusion empties the
// band, so callers skip the spawn.
export function getZoneRandomEnemy(depth, zoneType, excluded = null) {
  const zoneTables = ZONE_SPAWN_TABLES[zoneType];
  if (!zoneTables) {
    // Fallback to legacy depth-based spawning for unknown zones
    return getRandomEnemy(depth);
  }

  let table = bandAt(zoneTables, depth) ?? zoneTables[0];
  if (excluded?.length) table = table.filter(c => !excluded.includes(c));
  if (table.length === 0) return null;
  return table[Math.floor(Math.random() * table.length)];
}

// A random enemy for a Dungeon floor's own roster: the zone's band plus its
// Dungeon Band at this depth.
export function getDungeonRandomEnemy(depth, zoneType) {
  const zoneTables = ZONE_SPAWN_TABLES[zoneType];
  if (!zoneTables) return getRandomEnemy(depth);
  const table = [...(bandAt(zoneTables, depth) ?? zoneTables[0]), ...(bandAt(DUNGEON_BANDS[zoneType], depth) ?? [])];
  return table[Math.floor(Math.random() * table.length)];
}

// Boss enemies (2x stats). Zone-aware: B-room fallbacks must pull from the
// zone's own table, not the legacy depth table (off-theme spawns otherwise).
export function createBossEnemy(depth, zoneType = null) {
  const baseChar = zoneType ? getZoneRandomEnemy(depth, zoneType) : getRandomEnemy(depth);
  const baseData = getEnemyData(baseChar);

  return {
    ...baseData,
    hp: baseData.hp * 2,
    damage: baseData.damage * 2,
    isBoss: true,
    color: '#ff00ff'
  };
}

// ============================================================
// BOSS ENCOUNTERS — picked from zone.bossPool by RoomGenerator
// ============================================================
// Each encounter specifies a list of spawns. Each spawn has:
//   char        — ENEMIES key
//   count       — how many of this enemy to spawn
//   role        — 'boss' | 'leader' | 'follower' (used by spawnBossEncounter for placement)
//   equippedWeapon (optional) — pre-equip a weapon char (Item.js key)
// arenaSpacing controls placement: 'center' (single boss), 'formation' (leader at
// center with followers in a ring at the leader's formationRadius).
export const BOSS_ENCOUNTERS = {
  giant_slime: {
    spawns: [
      { char: 'M', count: 1, role: 'boss' }
    ],
    arenaSpacing: 'center'
  },
  // Yellow's alternate Giant Slime — its own encounter id so defeating green's
  // giant_slime doesn't lock yellow's B room out of its boss (per-run lockout
  // is keyed on the encounter id). Fights in the Imbue Pool room.
  imbue_slime: {
    spawns: [
      { char: '8', count: 1, role: 'boss' }
    ],
    arenaSpacing: 'center'
  },
  sniper: {
    spawns: [
      { char: '1', count: 1, role: 'boss' }
    ],
    arenaSpacing: 'center'
  },
  goblin_army: {
    // Followers are regular Goblins (G), each scavenged a different weapon.
    // Three melee goblins form a perpendicular wall between the Brute and the
    // player; the bow goblin stays back per its keeper movement style.
    spawns: [
      { char: 'B', count: 1, role: 'leader' },
      { char: 'G', count: 1, role: 'follower', equippedWeapon: '†' },   // Sword
      { char: 'G', count: 1, role: 'follower', equippedWeapon: '↑' },   // Spear
      { char: 'G', count: 1, role: 'follower', equippedWeapon: '⫯' },   // Longsword
      { char: 'G', count: 1, role: 'follower', equippedWeapon: ')' }    // Bow (ranged)
    ],
    arenaSpacing: 'formation'
  },

  // ── Gray zone mini-bosses ─────────────────────────────────────────────────
  bone_legion: {
    // Necromancer at the center of a skeleton ring. Skeletons have no
    // followLeader data so they break formation and chase immediately —
    // the wall lunges while the Necromancer keeps raising more.
    spawns: [
      { char: 'N', count: 1, role: 'leader' },
      { char: 'S', count: 4, role: 'follower' }
    ],
    arenaSpacing: 'formation'
  },
  grave_tyrant: {
    spawns: [
      { char: 'Y', count: 1, role: 'boss' }
    ],
    arenaSpacing: 'center'
  }
};
