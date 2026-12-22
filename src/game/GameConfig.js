// Game configuration and constants

export const GRID = {
  COLS: 30,
  ROWS: 30,
  CELL_SIZE: 16, // pixels per cell
  WIDTH: 480,    // 30 * 16
  HEIGHT: 480    // 30 * 16
};

// The lightning rod glyph — one shape for every conductor that stands in a room
// and carries a strike or current: the Lightning Spire (storm rooms, electric
// Imbue Pool), the Electric Poles of a circuit Barricade, and the Three
// Conductors' rods. A player who has learned the hexagon in one place reads it
// everywhere else.
export const LIGHTNING_SPIRE_CHAR = '⬢';

export const PHYSICS = {
  PLAYER_SPEED: 180,           // pixels per second (1.5x speed increase)
  PLAYER_ACCELERATION: 600,    // pixels per second squared
  ENEMY_SPEED_BASE: 80,        // base enemy speed
  ENEMY_ACCELERATION: 600,     // pixels per second squared (default; overridable per-enemy via data.acceleration)
  BULLET_SPEED: 300,           // projectile speed
  ARROW_SPEED: 250,
  ATTRACTION_RADIUS: 100,      // ingredient attraction distance
  ATTRACTION_STRENGTH: 200,    // ingredient acceleration
  PICKUP_RADIUS: 16,           // auto-pickup distance
  FRICTION: 0.9,               // velocity damping

  // Player held-weapon timers (cooldown/windup/reload/charge in Item.update)
  // tick at 2× frame time. Historical: EXPLORE accidentally ticked the held
  // item twice per frame from day one (resolved bug #88), so every weapon's
  // timing data was tuned against double-rate ticking. The duplicate call is
  // gone; this constant preserves the tuned feel and gives REST/NEUTRAL the
  // same rate (they used to tick at 1×). Effective seconds = data value / 2.
  // Do NOT remove without halving every cooldown/windup/recovery/reloadTime/
  // chargeTime in items.js AND the code-level fallbacks that feed cooldownTimer.
  WEAPON_TIMER_RATE: 2,

  // Enemy timers have the same history (resolved bug #92): enemies ticked
  // twice per frame (main.js + CombatSystem loops) from day one, so all enemy
  // timing data (attack cooldowns, windups, status durations, decisionInterval)
  // were tuned against double-rate ticking. The duplicate tick
  // is gone; the single canonical tick multiplies deltaTime by this rate to
  // preserve the tuned pacing. Effective seconds = data value / 2. Do NOT
  // remove without halving all enemy timing data in the same pass.
  ENEMY_TIMER_RATE: 2,

  // Default knockback applied to the player on damage so a hit reads clearly
  // and buys distance to decide fight-or-flight. Sources with their own tuned
  // knockback (melee windups, charges, leap landings, rock projectiles) pass
  // an explicit force instead; this is the floor for everything else.
  DEFAULT_DAMAGE_KNOCKBACK: 220,

  // Speed collisions: an enemy moving at/above this speed that hits a wall or
  // another enemy takes 1 damage and halves its own velocity (wall hits also
  // reflect the blocked axis — see PhysicsSystem.updateEntity/resolveSpeedCollisions).
  // Comfortably above ENEMY_SPEED_BASE (80) so normal movement never triggers
  // it; sits within the charge-dash range (~100-200) so charging/knocked-back
  // enemies are the ones that plow hard enough to hurt themselves.
  HIGH_SPEED_COLLISION_THRESHOLD: 140,
  // Force applied to the enemy struck in a speed collision (not the fast one).
  SPEED_COLLISION_KNOCKBACK: 180
};

// Combat-proximity camera zoom: tightens the view when an enemy closes in,
// pivoted on the player, eased with a cubic bezier. See CameraZoomSystem.
export const ZOOM = {
  SCALE: 1.75,                // 175% zoom when triggered
  MAZE_SCALE: 2.5,            // the Maze's permanent frame, tighter than any fight
  HALF_SCALE: 1.375,          // halfway between 1.0 and SCALE — used on the surface when an
                               // aggro'd enemy is nearby but the player has no weapon equipped:
                               // still some tension, but not the full combat commit (see CameraZoomSystem)
  TRIGGER_RANGE_CELLS: 6.6,   // enemy/ghost within this many cells triggers zoom (+10% over the original 6 — cowards no longer trigger it at all, see CameraZoomSystem)
  RELEASE_RANGE_CELLS: 7,     // once zoomed, enemy must clear this range (and leave the zoomed frame) before zoom releases (hysteresis — prevents flicker at the trigger boundary)
  ZOOM_OUT_DELAY_MS: 500,     // hold the zoom this long after the last detected enemy before actually releasing
  MIN_ZOOMED_MS: 5000,        // once the combat trigger zooms in, it stays in at least this long — no rapid in/out
  TRANSITION_IN_MS: 700,      // duration of the eased zoom-in transition (slower, deliberate)
  TRANSITION_OUT_MS: 700,     // duration of the eased zoom-out transition (matches zoom-in)
  TRANSITION_DEATH_MS: 180    // rapid correction back to 1.0 on player death (GAME_OVER) — the
                               // GAME_OVER screen needs to read at normal scale quickly, not ease
                               // out at the same leisurely pace as a mid-combat disengage
};

export const GAME_STATES = {
  TITLE: 'TITLE',
  REST: 'REST',
  EXPLORE: 'EXPLORE',
  COMBAT: 'COMBAT',
  NEUTRAL: 'NEUTRAL',
  GAME_OVER: 'GAME_OVER',
  ARCADE_DEMO: 'ARCADE_DEMO',
  CLI: 'CLI' // Path to Canon: the game closed, the player authoring its canon
};

/**
 * Room type registry.
 *
 * ADDING A NEW ROOM TYPE — checklist:
 *  1. Add the constant here.
 *  2. Add a case in RoomGenerator.getStructureCount() — return 0 if the room
 *     manages its own terrain, or a count range for standard wall structures.
 *     Omitting this case will trigger a console.warn and skip wall placement,
 *     but should no longer crash.
 *  3. Add a case in RoomGenerator.generateRoom()'s switch to call the room's
 *     generator method.
 *  4. If the type is triggered by an exit letter, add the letter override in
 *     generateRoom() (see the 'T' / 'A' checks above the switch).
 */
export const ROOM_TYPES = {
  COMBAT: 'COMBAT',
  BOSS: 'BOSS',
  DISCOVERY: 'DISCOVERY',
  CAMP: 'CAMP',
  TUNNEL: 'TUNNEL',
  ASCENT: 'ASCENT',
  UNDERGROUND: 'UNDERGROUND',
  BAT_BELFRY: 'BAT_BELFRY',
  HUT: 'HUT',
  SETTLEMENT: 'SETTLEMENT',
  DUNGEON: 'DUNGEON',
  MAZE: 'MAZE',
  RIDGE: 'RIDGE',
  WELL: 'WELL',
  FOUNTAIN: 'FOUNTAIN',
  PUZZLE: 'PUZZLE',
  JEWELER: 'JEWELER',
  ZENITH: 'ZENITH'
};

export const COLORS = {
  BACKGROUND: '#000000',
  GRID: '#1a1a1a',
  BORDER: '#00ff00',
  PLAYER: '#00ffff',
  ENEMY: '#ff0000',
  ITEM: '#ffff00',
  INGREDIENT: '#ff00ff',
  TEXT: '#00ff00',
  HIGHLIGHT: '#00ff0066',
  HEAL: '#33ff66'
};

export const CRAFTING = {
  STATION_Y: 15,     // row position of crafting station (centered vertically)
  LEFT_SLOT_X: 12,   // column positions (centered: block spans cols 12-18, center at col 15)
  CENTER_SLOT_X: 14,
  RIGHT_SLOT_X: 16
};

export const EQUIPMENT = {
  // Left side - Three item chests (one per quick slot)
  CHEST_X: 3,
  CHEST1_Y: 7,
  CHEST2_Y: 9,
  CHEST3_Y: 11,

  // Left side - Armor slot
  ARMOR_X: 3,
  ARMOR_Y: 14,

  // Right side - Consumable slots (index 2 / slot 3 is locked/unlockable)
  CONSUMABLE1_X: 26,
  CONSUMABLE1_Y: 8,
  CONSUMABLE2_X: 26,
  CONSUMABLE2_Y: 10,
  CONSUMABLE3_X: 26,
  CONSUMABLE3_Y: 12,
  CONSUMABLE4_X: 26,
  CONSUMABLE4_Y: 14,
  CONSUMABLE5_X: 26,
  CONSUMABLE5_Y: 16
};

export const PLAYER_STATS = {
  MAX_HP: 10,
  START_HP: 10
};

// Categorizes how a background object can be acted on. Each BACKGROUND_OBJECTS
// entry may declare an `acceptsInteractions` array using these values; objects
// without one default to ['blade','bullet','blunt'] (resource-harvest behavior).
// 'spacebar' enables direct player interaction (open container) regardless of
// whether the player is holding a weapon. 'all' is shorthand for every type.
export const INTERACTION_TYPES = {
  SPACEBAR: 'spacebar',
  BLADE: 'blade',
  BULLET: 'bullet',
  BLUNT: 'blunt',
  ALL: 'all'
};

// Brush (see GLOSSARY.md): growth that clears to anything. SPACE (armed or
// not), every melee weapon including blunt ones, and projectiles, which spend
// themselves tearing through instead of passing over. Spread into each Brush
// entry so every reader of `obj.data` sees the same rules; code that asks
// "does this yield to anything?" checks `data.kind === 'brush'`, never a char.
// Hp, drop, and dropChance stay per-entry.
const BRUSH = {
  kind: 'brush',
  bulletInteraction: 'interact-destroy',
  acceptsInteractions: ['all']
};

export const BACKGROUND_OBJECTS = {
  '%': {
    ...BRUSH,
    name: 'Shrub',
    lightweight: true, // a Rolling rock crushes it and rolls on (BoulderSystem._crushLightweight)
    color: '#228822',
    hp: 3,
    dropEffect: 'destroyObject:spawnIngredient:|',
    harvestDropChance: 0.25,
    berryChance: 0.1, // the shrub holds BERRIES_PER_SHRUB Forest Berries (InteractionSystem)
    finds: [
      { char: 'l', chance: 0.05 }, // Leaf — uncommon shrub find, rolls independently
      { char: '0', chance: 0.03 }  // Rock — rare, caught in the roots
    ],
    flammability: 'high',
    conductivity: 'none',
    slowing: 0.8,
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  '⊓': {
    name: 'Press',
    color: '#aa8855',
    solid: true,
    indestructible: true,
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  // Fireplace: unlit until a Stick is fed to it (FireplaceSystem toggles
  // `obj.burning` + recolors the instance to the lit palette rather than
  // swapping char/config — same instance-flag approach as the puzzle-signal
  // glitter objects). Never itself flammable/conductive; it's the fire source.
  '⌂': {
    name: 'Fireplace',
    color: '#886655',
    solid: true,
    indestructible: true,
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  'Π': {
    name: 'Counter',
    color: '#aa8855',
    solid: true,
    indestructible: true,
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  '⊡': {
    name: 'Table',
    color: '#aa8855',
    solid: true,
    indestructible: true,
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },

  // ── Tea Party clutter ────────────────────────────────────────────────────
  // Purely decorative, non-solid (pass-through) — the chaotic scatter of odd
  // objects filling the outer ring of the Tea Party room (see
  // NEUTRAL_ROOMS.teaParty). Color is rolled per-instance from a wild
  // palette rather than fixed here, so the base `color` below is only ever
  // the fallback if an instance somehow skips the override.
  '♤': { name: 'Stray Card', color: '#ffffff', indestructible: true, bulletInteraction: 'pass-through', flammability: 'none', conductivity: 'none' },
  '♧': { name: 'Stray Card', color: '#ffffff', indestructible: true, bulletInteraction: 'pass-through', flammability: 'none', conductivity: 'none' },
  '♛': { name: 'Toppled Queen', color: '#ffffff', indestructible: true, bulletInteraction: 'pass-through', flammability: 'none', conductivity: 'none' },
  '◑': { name: 'Stopped Clock', color: '#ffffff', indestructible: true, bulletInteraction: 'pass-through', flammability: 'none', conductivity: 'none' },
  '✿': { name: 'Wild Flower', color: '#ffffff', indestructible: true, bulletInteraction: 'pass-through', flammability: 'none', conductivity: 'none' },
  '◎': { name: 'Looking Glass', color: '#ffffff', indestructible: true, bulletInteraction: 'pass-through', flammability: 'none', conductivity: 'none' },
  '✧': { name: 'Loose Sparkle', color: '#ffffff', indestructible: true, bulletInteraction: 'pass-through', flammability: 'none', conductivity: 'none' },
  '⊔': { name: 'Spare Teacup', color: '#ffffff', indestructible: true, bulletInteraction: 'pass-through', flammability: 'none', conductivity: 'none' },

  '&': {
    name: 'Bush',
    lightweight: true, // a Rolling rock crushes it and rolls on (BoulderSystem._crushLightweight)
    color: '#336633',
    hp: 3,
    dropEffect: 'destroyObject:spawnIngredient:|',
    dropChance: 0.40,
    // Rock — rare, caught in the roots. Rolls only inside the 40% dropChance
    // (which gates the whole effect), so ~3% per cut, the Shrub's rate.
    finds: [{ char: '0', chance: 0.075 }],
    bulletInteraction: 'pass-through',
    flammability: 'high',
    conductivity: 'none',
    slowing: 0.8,
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  'Y': {
    name: 'Tree',
    color: '#336633',
    hp: 3,
    slamsAtSpeed: true, // walkable, but a launched enemy hits the trunk (PhysicsSystem)
    // Stick on 30% of harvests. harvestDropChance, not dropChance: it gates
    // only the Stick, so the sap bonus roll stays independent (see
    // InteractionSystem spawnIngredient tree branch).
    dropEffect: 'destroyObject:spawnIngredient:|',
    harvestDropChance: 0.30,
    bulletInteraction: 'block',
    flammability: 'high',
    // A tree catching like a blade of grass off one adjacent ember or a
    // passing burning rat read as too eager — direct fire-weapon damage
    // still ignites it instantly (CombatSystem bypasses the spark gate
    // entirely), but ambient sources (FireSystem.igniteObject) need this
    // many roughly-concurrent sparks first. See BackgroundObject.registerSpark.
    sparkThreshold: 3,
    conductivity: 'none',
    slowing: 0.8,
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  '0': {
    name: 'Rock',
    color: '#888888',
    solid: true,
    collisionShape: 'ellipse', // Use elliptical collision instead of rectangle
    hp: 3,
    // Multi-drop harvest: guaranteed Rock, ~7% zone mineral (green Moss, red
    // Metal, yellow gem, cyan Arrowhead), 3% Artifact. No dropChance — table is
    // internally weighted (see InteractionSystem rockHarvest + getZoneMineral).
    dropEffect: 'destroyObject:rockHarvest',
    bulletInteraction: 'interact-preserve',
    flammability: 'none',
    conductivity: 'none',
    interactions: {
      default: { animation: 'bounce', message: null },
      // Effect char is a placeholder — InteractionSystem swaps in the zone
      // mineral and limits the poke to once per rock.
      '/': { animation: 'flash', message: null, effect: 'spawnIngredient:M' }
    }
  },
  '9': {
    name: 'Fractured Rock',
    color: '#8B5A2B', // brown, distinct from Rock's gray — custom-sprite identity char only
    solid: true,
    hp: 5,
    customSprite: 'fracturedRock', // render-branch discriminator; see ExploreRenderer + fracturedRockSprite.js
    dropEffect: 'destroyObject:rockHarvest',
    bulletInteraction: 'interact-preserve',
    flammability: 'none',
    conductivity: 'none',
    interactions: {
      default: { animation: 'bounce', message: null }
    }
  },
  '=': {
    name: 'Water',
    color: '#4444ff',
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'water',
    interactions: {
      default: { animation: 'ripple', message: null }
    }
  },
  // Hummock — a wall of piled broken ice. Raised by the Frosted Maw's Freeze-Over
  // to cage the lake, so the frozen sheet is the player's only ground. Solid and
  // indestructible on purpose: the cage is the phase-2 threat, not an obstacle to
  // clear. Spawned only by BossSystem._raiseHummocks and torn down on boss death;
  // never placed by room generation, so it carries no objectWeights entry.
  '"': {
    name: 'Hummock',
    color: '#cceeff',
    solid: true,
    indestructible: true,
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'water',
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  '#': {
    name: 'Crate',
    color: '#aa8844',
    hp: 2,
    damagedChar: '-',
    dropEffect: 'destroyObject:spawnRandom',
    bulletInteraction: 'interact-destroy',
    flammability: 'medium',
    conductivity: 'none',
    acceptsInteractions: ['all'],
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  '+': {
    ...BRUSH,
    name: 'Brambles',
    lightweight: true, // a Rolling rock crushes it and rolls on (BoulderSystem._crushLightweight)
    color: '#557733',
    hp: 1,
    dropEffect: 'destroyObject:spawnIngredient:~',
    dropChance: 0.15,
    flammability: 'high',
    conductivity: 'none',
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  'ŋ': {
    name: 'Stump',
    color: '#664422',
    hp: 2,
    dropEffect: 'destroyObject:spawnIngredient:|',
    dropChance: 0.15,
    bulletInteraction: 'block',
    flammability: 'medium',
    conductivity: 'none',
    slowing: 0.5,
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  'n': {
    name: 'Mushroom',
    lightweight: true, // a Rolling rock crushes it and rolls on (BoulderSystem._crushLightweight)
    color: '#cc6666',
    hp: 1,
    dropEffect: 'destroyObject:spawnIngredient:g',
    dropChance: 0.3,
    bulletInteraction: 'interact-destroy',
    flammability: 'low',
    conductivity: 'none',
    interactions: {
      default: { animation: 'bounce', message: null }
    }
  },
  '*': {
    name: 'Crystal',
    color: '#00ffff',
    hp: 2,
    dropEffect: 'destroyObject:spawnIngredient:M',
    dropChance: 0.25,
    bulletInteraction: 'interact-preserve',
    flammability: 'none',
    conductivity: 'metal',
    interactions: {
      default: { animation: 'flash', message: null },
      '/': { animation: 'ricochet', message: null, effect: 'reflectBullet' }
    }
  },
  '◆': {
    name: 'Mana Gem',
    color: '#8844ff',
    hp: null,
    indestructible: true,
    solid: false,
    bulletInteraction: 'interact-preserve',
    flammability: 'none',
    conductivity: 'none',
    manaGem: true,
    manaGemColor: null,   // set at placement: 'red' | 'green' | 'blue' | 'yellow'
    interactions: {
      default: { animation: 'flash', message: null }
    }
  },
  'B': {
    name: 'Metal Box',
    color: '#999999',
    hp: 4,
    hitbox: { w: 0.75, h: 0.75 },   // 12×12 — heavy box, fills most of cell
    dropEffect: 'destroyObject:spawnRandom',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'metal',
    acceptsInteractions: ['all'],
    interactions: {
      default: { animation: 'clang', message: null }
    }
  },
  'Q': {
    name: 'Boulder',
    color: '#666666',
    hp: 5,
    hitbox: { w: 0.875, h: 0.875 }, // 14×14 — large immovable rock
    dropEffect: 'destroyObject:spawnMultiple:M:2',
    dropChance: 0.3,
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    interactions: {
      default: { animation: 'bounce', message: null }
    }
  },
  // Deflector rocks — right-triangle fixtures (BoulderSystem). The hypotenuse
  // is the 45° face on the OPEN pair of sides and bends a boulder 90°; the two
  // legs on the SOLID pair U-turn it back the way it came. `deflectorElbow`
  // names the open pair (equivalently, the right angle sits in the opposite
  // corner). Indestructible; the bounce itself teaches the routing rule.
  '◣': {
    name: 'Deflector (NE)',
    color: '#b08850',
    hitbox: { w: 0.875, h: 0.875 },
    collisionShape: 'triangle',
    indestructible: true,
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    boulderDeflector: true,
    deflectorElbow: 'NE',
    interactions: { default: { animation: 'clang', message: null } }
  },
  '◢': {
    name: 'Deflector (NW)',
    color: '#b08850',
    hitbox: { w: 0.875, h: 0.875 },
    collisionShape: 'triangle',
    indestructible: true,
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    boulderDeflector: true,
    deflectorElbow: 'NW',
    interactions: { default: { animation: 'clang', message: null } }
  },
  '◥': {
    name: 'Deflector (SW)',
    color: '#b08850',
    hitbox: { w: 0.875, h: 0.875 },
    collisionShape: 'triangle',
    indestructible: true,
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    boulderDeflector: true,
    deflectorElbow: 'SW',
    interactions: { default: { animation: 'clang', message: null } }
  },
  '◤': {
    name: 'Deflector (SE)',
    color: '#b08850',
    hitbox: { w: 0.875, h: 0.875 },
    collisionShape: 'triangle',
    indestructible: true,
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    boulderDeflector: true,
    deflectorElbow: 'SE',
    interactions: { default: { animation: 'clang', message: null } }
  },
  '~': {
    name: 'Puddle',
    color: '#3366ff',
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'water',
    environmental: true, // terrain, not a hittable prop — see BackgroundObject.isEnvironmental()
    interactions: {
      default: { animation: 'ripple', message: null }
    }
  },
  '.': {
    name: 'Sand',
    color: '#d4a896',
    hp: 1,
    // Scooped up, not mined: the tile darkens in place (depletedColor) and
    // sometimes leaves Sand, which the hut fireplace melts into an Empty
    // Bottle (FireplaceSystem). A scoop can also turn up a find, rolled apart
    // from the Sand; a room holds a lot of tiles, so these stay rare.
    dropEffect: 'destroyObject:spawnIngredient:D',
    harvestDropChance: 0.20,
    finds: [
      { char: 'C', chance: 0.02 }, // Clam
      { char: 'p', chance: 0.01 }  // Pearl Shard
    ],
    depletedColor: '#8a6a50',
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none',
    interactions: {
      default: { animation: 'none', message: null }
    }
  },
  'i': {
    name: 'Ice',
    color: '#aaffff',
    hp: 1,
    dropEffect: 'destroyObject:spawnIngredient:w',
    dropChance: 0.15,
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none',
    interactions: {
      default: { animation: 'slide', message: null }
    }
  },
  '!': {
    name: 'Fire',
    color: '#ff4400',
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    interactions: {
      default: { animation: 'flicker', message: null }
    }
  },
  // Stick Bundle: three Sticks tied together on a hut floor (HutSystem). SPACE
  // beside it picks it up as the ⋕ consumable (pickupItem, read by
  // InteractionSystem.openContainer). A melee hit breaks it apart into three
  // Sticks (dropEffect); bullets pass it by.
  '/': {
    name: 'Stick Bundle',
    color: '#8b4513',
    hp: 1,
    pickupItem: '⋕',
    acceptsInteractions: ['blade', 'blunt', 'spacebar'],
    dropEffect: 'spawnMultiple:|:3',
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none',
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  // Tinder: a Stick split by a blade (TinderSystem). Catching fire turns it
  // into a campfire ('!', always lit) instead of burning it away.
  // Indestructible so a torch swing lights it rather than smashing it.
  '⋀': {
    name: 'Tinder',
    color: '#a07040',
    bulletInteraction: 'pass-through',
    flammability: 'high',
    conductivity: 'none',
    indestructible: true,
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  '$': {
    name: 'Shrine',
    color: '#ffff00',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    interactions: {
      default: { animation: 'glow', message: null }
    }
  },
  'p': {
    name: 'Barrel',
    color: '#8B4513',
    hp: 2,
    damagedChar: 'P',
    dropEffect: 'destroyObject:spawnRandom',
    dropChance: 0.45,  // 65% of barrels are empty; when they do drop, uses weak rarity (mostly ingredients)
    bulletInteraction: 'interact-destroy',
    flammability: 'high',
    conductivity: 'none',
    acceptsInteractions: ['all'],
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  '⊞': {
    name: 'Chest',
    color: '#ccaa66',
    hp: 1,
    dropEffect: 'destroyObject:spawnChestLoot',
    bulletInteraction: 'interact-destroy',
    flammability: 'low',
    conductivity: 'none',
    acceptsInteractions: ['all'],
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  '8': {
    name: 'Bones',
    color: '#cccccc',
    hp: 1,
    dropEffect: 'destroyObject:spawnIngredient:b',
    dropChance: 0.2,
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none',
    interactions: {
      default: { animation: 'rattle', message: null }
    }
  },
  'T': {
    // Closed Tomb — dungeon-only stateful container (see openTomb() in
    // BackgroundObject.js). Spacebar-only, indestructible, and never
    // destroyed: opening flips it in place to the 't' (Open Tomb) entry
    // below, mirroring the Tall Grass ('|' → ',') cutGrass() pattern rather
    // than the shared destroy/'crack' path every HP-based container takes.
    // dropEffect: 'openTomb' both marks it openable (main.js's spacebar
    // container dispatch) and names the InteractionSystem.handleObjectEffect
    // branch that rolls the independent 50% ingredient / 30% Tomb Ghost spawn.
    name: 'Tomb',
    color: '#8a9088',
    hp: null,
    indestructible: true,
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none',
    acceptsInteractions: ['spacebar'],
    dropEffect: 'openTomb',
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  't': {
    // Open Tomb — post-interaction state. No dropEffect, so it's inert
    // (spacebar dispatch and openContainer() both no-op on it).
    name: 'Open Tomb',
    color: '#565c56',
    hp: null,
    indestructible: true,
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none',
    interactions: {
      default: { animation: 'none', message: null }
    }
  },
  '|': {
    name: 'Tall Grass',
    lightweight: true, // a Rolling rock crushes it and rolls on (BoulderSystem._crushLightweight)
    color: '#559944',
    // hp:2 only matters to non-blade cutters (axes, at half damage — see
    // CombatSystem's smashDamage calc). True blades (isBlade: true) never
    // touch this HP at all — BackgroundObject.takeDamage's isBlade branch
    // routes them straight to cutGrass(), an instant cut regardless of hp.
    hp: 2,
    bulletInteraction: 'pass-through',
    flammability: 'high',
    burnDuration: 1.5,
    conductivity: 'none',
    blocksVision: true,
    slowing: 0.6, // numeric multiplier: 0.6 = 40% slow (consistent with other slowing objects)
    cuttable: true,
    cutState: ',',
    dropEffect: 'cutGrass',
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  ',': {
    name: 'Cut Grass',
    color: '#667755',
    bulletInteraction: 'pass-through',
    flammability: 'high',
    burnDuration: 1.0,
    conductivity: 'none',
    blocksVision: false,
    slowing: false,
    indestructible: true,
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  'χ': {
    name: 'Mysterious χ',
    color: '#cc2222',
    // hp must be a real number, not null/indestructible — puzzleSignal's
    // takeDamage short-circuit (BackgroundObject.js) is only reached past the
    // `indestructible || hp === null` early-return, and never actually spends
    // this hp. Spawned by InteractionSystem's cutGrass chiGrass reveal;
    // ChiBladeSystem polls its glitterHit pulse to resolve the χ-blade reveal.
    hp: 1,
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none',
    blocksVision: false,
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  '-': {
    name: 'Tunnel Wall (Horizontal)',
    color: '#666666',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    tunnelWall: true,
    solid: true,
    renderOnlyOnPlane: 1, // Only render when entity is in tunnel (plane 1)
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  'I': {
    name: 'Tunnel Wall (Vertical)',
    color: '#666666',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    tunnelWall: true,
    solid: true,
    renderOnlyOnPlane: 1, // Only render when entity is in tunnel (plane 1)
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  '<': {
    name: 'Tunnel Entrance (Left)',
    color: '#888888',
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    tunnelEntrance: true,
    entranceDirection: 'left', // Enter by moving right (from left side)
    solid: false,
    alwaysRender: true, // Always visible regardless of plane
    interactions: {
      default: { animation: 'none', message: null }
    }
  },
  '>': {
    name: 'Tunnel Entrance (Right)',
    color: '#888888',
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    tunnelEntrance: true,
    entranceDirection: 'right', // Enter by moving left (from right side)
    solid: false,
    alwaysRender: true, // Always visible regardless of plane
    interactions: {
      default: { animation: 'none', message: null }
    }
  },
  '^': {
    name: 'Tunnel Entrance (Up)',
    color: '#888888',
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    tunnelEntrance: true,
    entranceDirection: 'up', // Enter by moving down (from top side)
    solid: false,
    alwaysRender: true, // Always visible regardless of plane
    interactions: {
      default: { animation: 'none', message: null }
    }
  },
  'v': {
    name: 'Tunnel Entrance (Down)',
    color: '#888888',
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    tunnelEntrance: true,
    entranceDirection: 'down', // Enter by moving up (from bottom side)
    solid: false,
    alwaysRender: true, // Always visible regardless of plane
    interactions: {
      default: { animation: 'none', message: null }
    }
  },
  'ʌ': {
    name: 'Slope (Up)',
    color: '#555555',
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    slope: true,
    slopeDirection: 'up',
    solid: false,
    interactions: {
      default: { animation: 'none', message: null }
    }
  },
  '}': {
    name: 'Cave Wall',
    color: '#554433',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    tunnelWall: true,
    solid: true,
    renderOnlyOnPlane: 1,
    interactions: {
      default: { animation: 'bounce', message: null }
    }
  },
  '⬤': {
    name: 'Sinkhole',
    color: '#4a2f6b',
    highlightColor: '#b088ff',
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    solid: false,
    acceptsInteractions: ['spacebar'],
    interactions: {
      default: { animation: 'none', message: null, effect: 'sinkholeDive' }
    }
  },
  // Plane-1-only decorative river/lake water for the Sinkhole cave system.
  // Deliberately not wired into the '~' water state machine (wetness, freezing,
  // flow animation) — this phase only needs a walkable, visually distinct trail;
  // full water parity is out of scope until the cave gets real content.
  '≈': {
    name: 'Cave River',
    color: '#3366ff',
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'water',
    indestructible: true,
    solid: false,
    renderOnlyOnPlane: 1,
    interactions: {
      default: { animation: 'ripple', message: null }
    }
  },
  '≡': {
    name: 'Hut Wall',
    color: '#5c4a2a',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    hutWall: true,
    solid: true,
    interactions: {
      default: { animation: 'bounce', message: null }
    }
  },
  '∩': {
    name: 'Hut Door',
    color: '#c8a96e',
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    hutEntrance: true,
    solid: false,
    alwaysRender: true,
    interactions: {
      default: { animation: 'none', message: null }
    }
  },
  '▓': {
    name: 'Chasm',
    color: '#1a1410',
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    chasm: true,
    solid: true,
    interactions: {
      default: { animation: 'none', message: null }
    }
  },
  '█': {
    name: 'Hut Interior',
    color: '#0a0a0a',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    hutInterior: true,
    solid: true,
    interactions: {
      default: { animation: 'none', message: null }
    }
  },
  '◯': {
    name: 'Well Stone',
    color: '#7a7060',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    wellStone: true,
    solid: true,
    interactions: {
      default: { animation: 'bounce', message: null }
    }
  },
  'ⲗ': {
    name: 'Chicken Leg',
    color: '#c8a35c',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    chickenLeg: true,
    solid: false,
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  // Dungeon stairs up — 'Ʌ', the descent's 'v' turned over, so up and down read
  // as a pair (and '^' stays the tunnel entrance / Fire Trap). Every way up uses
  // it: DungeonFloorGenerator._makeStairsUp and the Puzzle Room's exit.
  // Descents are painted by paintDescentVisual (dungeonFloorTemplates.js).
  'Ʌ': {
    name: 'Stairs Up',
    color: '#8b7355',
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    stairsUp: true,
    solid: false,
    alwaysRender: true,
    interactions: {
      default: { animation: 'none', message: null }
    }
  },
  '5': {
    name: 'Glittering Rock',
    color: '#aaddff',
    hp: 3,
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: false,
    glitteringRock: true,
    // Draws the twinkle (ExploreRenderer's per-frame glitter pass). The Secret
    // Vein Rock below shares glitteringRock but deliberately omits this — it
    // is disguised as ordinary stone, and a glint would give the secret away.
    showsGlitter: true,
    // The weapon level a hammer needs to break it (InteractionSystem
    // .resolveGlitteringRockDamage): the base Hammer bounces off, any heavier
    // hammer breaks through. The pickaxe and a breaksRock blow ignore it; declaring it
    // at all is what opens the rock to anything but the pickaxe.
    minHammerLevel: 2,
    solid: true,
    tunnelWall: false,
    renderOnlyOnPlane: 1,
    dropEffect: 'destroyObject:spawnGemstone',
    interactions: {
      default: { animation: 'bounce', message: null }
    }
  },
  // Secret vein rock — the U room's Sealed Alcove (plane 1), drawn as a red '⊙'
  // by undergroundAlcove.js (its '@' key is the player's glyph, so it is never
  // shown). Requires a pickaxe to mine (glitteringRock with no minHammerLevel
  // — see InteractionSystem.resolveGlitteringRockDamage).
  // Drops a Crystal Maul (T4 weapon) when destroyed.
  '@': {
    name: 'Secret Vein Rock',
    color: '#888888',
    hp: 3,
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: false,
    glitteringRock: true,
    solid: true,
    dropEffect: 'destroyObject:spawnWeapon:⬡',
    interactions: {
      default: { animation: 'bounce', message: null }
    }
  },
  // Ember Bush — Red Zone caldera-only harvestable. Glowing brown bush that
  // drops Fire Berry (Unicode/CONSUMABLE, see items.js) instead of a letter
  // ingredient, since Fire Berry needs the Item pickup pipeline.
  'e': {
    name: 'Ember Bush',
    color: '#cc7733',
    hp: 3,
    dropEffect: 'destroyObject:spawnIngredient:❋',
    dropChance: 0.40,
    bulletInteraction: 'pass-through',
    flammability: 'high',
    conductivity: 'none',
    slowing: 0.8,
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  // Sealed Vault Door — the two leaves of one door set into the Vault's south
  // wall, behind the hoard. It never opens and has no interaction: it exists
  // to be seen, tried, and refused. The suspicion-of-further-south rule made
  // physical (claudedocs/dungeon-boss-green.md, "sealed inner-vault door").
  // Two entries because a single cell cannot show a seam, and the seam is the
  // whole read — `[]` is a shut double door, `[` alone is a bracket.
  '[': {
    name: 'Sealed Vault Door',
    color: '#7a5c33',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    solid: true,
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  ']': {
    name: 'Sealed Vault Door',
    color: '#7a5c33',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    solid: true,
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  // Shed Door — a few-pixel-tall gap at the bottom of a Shed's wall. Only
  // entities with isSmall (frog form, tamed rat) can pass through, until the
  // Shed Key opens it into a full Hut Door. Also blocks crow flight via the
  // blocksCrows flag (crows normally skip all collision).
  '▄': {
    name: 'Shed Door',
    color: '#5c4a2a',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    solid: true,
    smallDoor: true,
    blocksCrows: true,
    hitbox: { w: 1.0, h: 0.3 },
    interactions: {
      default: { animation: 'none', message: null }
    }
  },
  // Sea Urchin — spines on the yellow Ocean's wet beach (OceanSystem). Its
  // spines hurt whatever brushes it; a storm strike or charged sea charges it,
  // and only a charged urchin breaks off (`breaksWhenCharged`) and drops a
  // loose one (V) to carry.
  '✳': {
    ...BRUSH,
    name: 'Sea Urchin',
    color: '#8a5aa8',
    hp: 1,
    breaksWhenCharged: true,
    spines: 1, // contact damage, charged or not (OceanSystem)
    dropEffect: 'destroyObject:spawnIngredient:V',
    flammability: 'none',
    conductivity: 'high',
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
};

export const BACKGROUND_OBJECT_VARIANTS = {
  // The Graveyard's divider: the unbroken wall that keeps the player in the
  // top third of the room and the Undead in the lower two. It borrows the full
  // block from Hut Interior for its render char only — a typeId replaces the
  // char's data outright, so none of that entry's hut semantics come with it.
  //
  // `slowing` is deliberately absent rather than false or 0: PhysicsSystem's
  // two movement paths both skip the solidity check for anything whose
  // data.slowing is a number, so a numeric value here would make the wall
  // walk-through while still looking solid.
  'graveyard_divider': {
    char: '█',
    name: 'Graveyard Divider',
    color: '#4a4a4a',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    solid: true,
    interactions: {
      default: { animation: 'none', message: null }
    }
  },
  // Sunken Ship hull — the wreck's planks, keel, ribs, mast and spar
  // (SunkenShipSystem). One variant for every piece: the glyph is the shape
  // (passed to the constructor), the data is the same weathered wood. Solid,
  // and stamped into the room's collisionMap, so the hold is only reached
  // through the breach in the deck.
  'ship_hull': {
    char: '=',
    name: 'Ship Hull',
    color: '#7a4a22',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    solid: true,
    interactions: {
      default: { animation: 'none', message: null }
    }
  },
  // Sunken Ship seabed — seaweed strands and planks shaken loose from the
  // wreck (SunkenShipSystem._placeSeabed). Scenery only: each stands over a
  // sea tile that keeps its water (the tile is `coveredBy` it), so nothing
  // here blocks a path, gives a breath, or takes a hit. `slowing` is absent
  // and both are pass-through, so the swimmer and an arrow cross them alike.
  'seaweed': {
    char: '}',
    name: 'Seaweed',
    color: '#2e8b57',
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    interactions: {
      default: { animation: 'none', message: null }
    }
  },
  'loose_plank': {
    char: '-',
    name: 'Loose Plank',
    color: '#5e3a1a',
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    interactions: {
      default: { animation: 'none', message: null }
    }
  },
  // Petrified Trees — the Barricade material standing in the way of the third
  // north. Wood that has already turned to stone, the color the world is
  // bending toward, and nothing but an axe gets through them: the Three Room is
  // not owed to a run that arrived without one.
  //
  // The 'Y' render char is shared with the ordinary Tree on purpose:
  // CombatSystem gates the axe requirement on the char, so the gate arrives
  // with the glyph. A typeId replaces that char's data outright, which is what
  // lets this entry keep the gate while dropping the Tree's flammability —
  // stone does not burn, and burning is not allowed to be a way around an axe.
  //
  // `slowing` is deliberately absent rather than false or 0, the same trap the
  // divider above documents: the Tree's own 0.8 would make these walk-through
  // while still looking solid.
  //
  // No `allWeaponsDamage` either. That is the Centipede arena's escape hatch so
  // no loadout can strand the player; here being stranded is the feature.
  'petrified_tree': {
    char: 'Y',
    name: 'Petrified Tree',
    color: '#888888',
    hp: 3,
    // Same guaranteed Stick as a living Tree — what is refused here is passage,
    // not the wood.
    dropEffect: 'destroyObject:spawnIngredient:|',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    solid: true,
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  'water': {
    char: '~',
    name: 'Puddle',
    color: '#3366ff',
    makesWet:    true,
    steamOnFire: true,
    conductivity: 'water',
    damaging:    false,
    damage:      0,
    slowing:     false,
    environmental: true, // terrain, not a hittable prop — see BackgroundObject.isEnvironmental()
  },
  // The Alchemy Lab's 2×2 trough (HutSystem). It used to borrow the '≈'
  // Cave River entry, which is plane-1-only, so on the hut floor (plane 0)
  // neither a weapon nor the GETWATER flood could see it. Still water, not
  // a '~' tile: nothing soaks the player, freezes or conducts, but fire heats it
  // and poison poisons it (WaterLavaHitMechanic → troughState).
  'water_trough': {
    char: '≈',
    name: 'Water Trough',
    color: '#5588dd',
    bulletInteraction: 'pass-through',
    flammability: 'none',
    indestructible: true,
    solid: false,
    makesWet:    false,
    steamOnFire: false,
    conductivity: 'none',
    damaging:    false,
    damage:      0,
    slowing:     false,
    environmental: true,
    interactions: {
      default: { animation: 'ripple', message: null }
    }
  },
  'lava': {
    char: '~',
    name: 'Lava',
    color: '#ff4400',
    makesWet:    false,
    steamOnFire: false,
    conductivity: 'none',
    damaging:    true,
    damage:      2,
    slowing:     false,
    environmental: true,
  },
  'mud_dry': {
    char: '~',
    name: 'Dry Mud',
    color: '#997755',
    makesWet:    false,
    steamOnFire: false,
    conductivity: 'none',
    damaging:    false,
    damage:      0,
    slowing:     false,
    transitionsTo: 'mud_wet',
    environmental: true,
  },
  'mud_wet': {
    char: '~',
    name: 'Wet Mud',
    color: '#664422',
    makesWet:    false,
    steamOnFire: false,
    conductivity: 'none',
    damaging:    false,
    damage:      0,
    slowing:     true,
    environmental: true,
  },
  'hot_water': {
    char: '~',
    name: 'Hot Water',
    color: '#33e6ff', // cyan — deliberately distinct from red-zone lava's orange
    makesWet:    false,
    steamOnFire: false,
    conductivity: 'none',
    damaging:    false,
    damage:      0,
    slowing:     false,
    healing:     true,
    healAmount:  1,
    healInterval: 3.0,
    environmental: true,
  },
  // The gray zone's Lake (MireLake.js). Wets like water, but every Mire tile
  // climbs wet Pips (Deep Mire, `deepWater`, twice as fast). Inert to the
  // elements: not 'water', so it never freezes, conducts or takes poison.
  'mire': {
    char: '~',
    name: 'Mire',
    color: '#777777',
    makesWet:    true,
    steamOnFire: false,
    conductivity: 'none',
    damaging:    false,
    damage:      0,
    slowing:     false,
    environmental: true,
  },
  'snow_deep': {
    char: '█',
    name: 'Deep Snow',
    color: '#ffffff',
    compactColor: '#ccffff',  // light cyan when compacted
    makesWet:    false,
    steamOnFire: false,
    conductivity: 'none',
    damaging:    false,
    damage:      0,
    slowing:     false,
    environmental: true,
  },
  // Barricade ice — the mage gate that answers to heat and to nothing else.
  //
  // The 'i' render char belongs to a base Ice entry that nothing in the game
  // ever constructs; a typeId replaces that char's data outright, so this keeps
  // the glyph and the cold colour while dropping the base entry's `slide`
  // interaction (a Barricade is stood in front of, not skated over) and its
  // `indestructible: false` default silence about what may break it.
  //
  // One HP per block, and resolveSmashRefusal turns every non-burning swing
  // away: a block is one lick of flame, six blocks are the wall. `flammability`
  // stays 'none' on purpose — ice does not catch, it melts, and the fire bypass
  // that ignites a Tree would set this alight instead of thawing it.
  'barricade_ice': {
    char: 'i',
    name: 'Barricade Ice',
    color: '#aaffff',
    hp: 1,
    // Melting leaves the water behind, which is the same answer the lava moat
    // in this family wants — the two yellow gates teach each other. It leaves
    // it as a water tile on the block's own cell, not as a dropped ingredient:
    // 'w' is Wing, not water, and a thaw that coughs up feathers says nothing.
    dropEffect: 'destroyObject:meltToWater',
    dropChance: 1.0,
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    solid: true,
    interactions: {
      default: { animation: 'melt', message: null }
    }
  },
  // Barricade Target — the cyan plug. A bullseye per block that answers to a
  // gun's bullet, a bow's arrow or a thrown dagger (TrapSystem's
  // _checkThrownDaggerTargetHit) and nothing else: BackgroundObject's
  // `shotOnly` gate turns every other damage path away (swings, bombs, rolls,
  // boulders), and handleBulletCollision bounces any other projectile — a staff
  // missile, a thrown bolt, a boomerang, an enemy's shot. One shot per block.
  // Shares '◎' with the hut's Looking Glass; the typeId swaps the data, the
  // colour tells them apart.
  'barricade_target': {
    char: '◎',
    name: 'Barricade Target',
    color: '#44ffff',
    hp: 1,
    shotOnly: true,
    bulletInteraction: 'interact-destroy',
    flammability: 'none',
    conductivity: 'none',
    solid: true,
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  // Summoning Circle — the Wizard Hut's 5×5 ring of floor glyphs
  // (HutSystem's wizard branch), where WizardSystem's bolt lands and the golem
  // appears. One variant for every cell; the per-cell char ('.', '*', 'o')
  // draws the ring. Floor, not furniture: walkable, shot passes over it.
  'summoning_circle': {
    name: 'Summoning Circle',
    color: '#aa66ff',
    indestructible: true,
    solid: false,
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none'
  },
  // The Zenith summit (Z room, src/data/zenithSummit.js). Scenery only: none
  // of it is harvested, burnt or broken; the cliffs and the cairn are solid.
  // Colours climb with altitude: mossy foot cliff, dark grass on the terrace,
  // cold slate upper cliff, dim frost on the summit. All of it stays below the
  // stations in brightness (G4); the cairn is the brightest stone, and turns
  // gold once the five have gathered (ZENITH_CAIRN_GATHERED_COLOR).
  'zenith_foot_cliff': {
    name: 'Cliff',
    color: '#5f6b45',
    indestructible: true,
    solid: true,
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none'
  },
  'zenith_upper_cliff': {
    name: 'Cliff',
    color: '#6f8196',
    indestructible: true,
    solid: true,
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none'
  },
  'zenith_steps': {
    name: 'Steps',
    color: '#a89470',
    indestructible: true,
    solid: false,
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none'
  },
  // One variant for every Yard prop (src/data/yards.js): the glyph, name, colour,
  // solidity and any customSprite arrive as overrides from YARD_PROPS. Solid props
  // also stop shots; nothing in a Yard burns, breaks or carries current.
  'yard_prop': {
    name: 'Yard',
    color: '#7a6a50',
    indestructible: true,
    solid: false,
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none'
  },
  'zenith_trail': {
    name: 'Trail',
    color: '#8c7c5a',
    indestructible: true,
    solid: false,
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none'
  },
  'zenith_scree': {
    name: 'Scree',
    color: '#6e6a5e',
    indestructible: true,
    solid: false,
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none'
  },
  'zenith_grass': {
    name: 'Grass',
    color: '#3a6a34',
    indestructible: true,
    solid: false,
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none'
  },
  'zenith_frost': {
    name: 'Frost',
    color: '#7d9aa6',
    indestructible: true,
    solid: false,
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none'
  },
  'zenith_cairn': {
    name: 'Cairn',
    color: '#cfc7ae',
    indestructible: true,
    solid: true,
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none'
  },
  // Barricade Wall — the unbreakable plug a 'trigger' or 'circuit' Barricade
  // stands in the exit gap. Solid block, because that is what the room's own
  // perimeter is: ASCIIRenderer.drawBorder paints the border as filled cells,
  // so a plug drawn as a full block reads as the wall having closed over the
  // gap rather than as something dropped in front of it.
  //
  // It used to be the rock glyph '0', which was a lie the player could act on —
  // rocks are what a hammer opens, and this one answers to nothing but its own
  // fixtures. The tint is the exit letter's colour, applied per instance by
  // BarricadeSystem._buildPlug, so the wall says which family is asking.
  'barricade_wall': {
    char: '█',
    name: 'Barricade Wall',
    color: '#666666',
    // Painted as a filled cell rather than as its glyph. Unifont's block is a
    // half-width 8x16 sprite in a 16px cell, so drawn as text it leaves a seam
    // down every column and cannot meet the border — which is a fillRect (see
    // ASCIIRenderer.drawFilledCell). The plug has to read as the wall having
    // closed over the gap, so it is drawn the way the wall is. Deep snow solves
    // the same problem with its own branch in ExploreRenderer.
    fillCell: true,
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    solid: true,
    interactions: {
      default: { animation: 'none', message: null }
    }
  },
  // Rubble Wall — the red hammer gate's plug (barricades.js HAMMER_LOCK). A
  // heap of fallen stone that gives to one thing: a rolling rock running into
  // it (BoulderSystem._strikeFixtures → BarricadeSystem.strikePlug), which
  // brings the whole plug down at once. Every swing bounces off it, and it is
  // deliberately not `bombable` — a bomb is the yellow answer, and this gate
  // asks for the Onyx Hammer and the rock staged in its lane.
  //
  // '%' rather than the rock glyph: the Barricade Wall's comment explains why a
  // plug drawn as '0' is a lie the player acts on. Rubble reads as broken
  // stone, the thing a rock smashes into, not as a rock to be swung at.
  'rubble_wall': {
    char: '%',
    name: 'Rubble Wall',
    color: '#8a6a5a',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    rockBreakable: true,
    hp: null,
    solid: true,
    interactions: {
      default: { animation: 'bounce', message: null }
    }
  },
  // Cave-in Rubble — what a red U room's Cave-in leaves where the roof came
  // down (CaveInSystem). Cave-plane only. It closes the cave the way a wall
  // does, but `bombable`: a Bomb's blast clears it (CavernSystem.bombBlast),
  // and so does a rolling rock, which breaks whatever a bomb breaks
  // (BoulderSystem._strikeFixtures). The Rubble Wall's '%' for the same
  // reason: broken stone, not a rock to swing at.
  'cave_in_rubble': {
    char: '%',
    name: 'Cave-in Rubble',
    color: '#7a6250',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    bombable: true,
    hp: null,
    solid: true,
    renderOnlyOnPlane: 1,
    interactions: {
      default: { animation: 'bounce', message: null }
    }
  },
  // Brick Wall — the red fist gate's plug (barricades.js PUNCH_LOCK). Nothing
  // but a Punch opens it (PunchSystem._strikeBrickWall → BarricadeSystem
  // .strikePlug), which brings the whole plug down at once. Every swing, shot
  // and bomb bounces off. Its glyph is a hand, the one thing that opens it: ☛
  // (U+261B) has no emoji presentation, where the fist and open hand (✊✋) do.
  // The red is hard-coded because this plug is only ever raised across a red
  // exit.
  'brick_wall': {
    char: '☛',
    name: 'Brick Wall',
    color: '#ff4400',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    punchBreakable: true,
    hp: null,
    solid: true,
    interactions: {
      default: { animation: 'bounce', message: null }
    }
  },
  // Race Button — set into the Foot Race's plug (barricades.js FOOT_RACE). A
  // solid block of the plug that a strike presses, so a pressed or unpressed
  // button never opens the lane on its own. hp is real for the puzzleSignal
  // contract, and punchBreakable lets a Punch reach it. Its glyph is the
  // switch's (triggerMachine.setTriggerVisual).
  'race_button': {
    char: '○',
    name: 'Race Button',
    color: '#888888',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    punchBreakable: true,
    hp: 1,
    solid: true,
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  // Race Flag — where the Foot Race ends. Touching it is all it asks.
  'race_flag': {
    char: '⚑',
    name: 'Race Flag',
    color: '#ff2222',
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    hp: null,
    interactions: {
      default: { animation: 'none', message: null }
    }
  },
  // Watcher Eye — the red roll gate's trigger (barricades.js EYE_LOCK; the
  // rules live in src/systems/WatcherEye.js). It shuts when it sees the player
  // come near and only a melee hit on it open counts, so its data is a wall's:
  // indestructible, solid, and turning every shot away. The glyph and colour
  // change with what it is doing (open / shut / struck) and are painted per
  // instance; the typeId keeps this data whichever glyph it is wearing.
  'watcher_eye': {
    char: 'o',
    name: 'Watcher Eye',
    color: '#ff4444',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    hp: null,
    solid: true,
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  // Hero Cache pieces (src/systems/dungeonHeroCaches.js). A Sentry Eye watches
  // a Cyan or Gray cache and raises the floor when it sees the player; like a
  // Watcher Eye it is a wall's data and is painted per instance as it looks.
  'sentry_eye': {
    char: 'o',
    name: 'Sentry Eye',
    color: '#66e0ff',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    hp: null,
    solid: true,
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  // The door of a Green or Gray timed cache: shut until its Race Button is
  // struck, and shut again when the clock runs out with the player outside.
  'cache_door': {
    char: '+',
    name: 'Cache Door',
    color: '#88cc66',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    coversWall: true,
    hp: null,
    solid: true,
    interactions: {
      default: { animation: 'bounce', message: null }
    }
  },
  // A Crusher: one cell of a Green Crusher Lane (src/systems/dungeonCrusherLanes.js),
  // jaws set in the tunnel's walls that close on the lane's beat. Walkable; the
  // frame it shows is the instance's crusherFrame, drawn by its customSprite.
  'crusher': {
    char: '▦',
    name: 'Crusher',
    color: '#6f8f6f',
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    hp: null,
    customSprite: 'crusher',
    interactions: {
      default: { animation: 'none', message: null }
    }
  },
  // A Gray cache's prize: touched, it raises max HP and one stat for the run.
  'cache_blessing': {
    char: '♥',
    name: 'Cache Blessing',
    color: '#ff5577',
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    hp: null,
    interactions: {
      default: { animation: 'none', message: null }
    }
  },
  // Electric Pole — an anchor, not an obstacle. Two flank a circuit Barricade's
  // plug, one of them already live; a tripline strung between them carries the
  // current across and the plug gives way.
  //
  // Indestructible because the answer is the wire, not the hammer, and solid so
  // it reads as a thing standing in the room rather than scenery painted on the
  // floor. Its name is what WireSystem's ELIGIBLE_ANCHOR_NAMES matches on, so
  // renaming it silently breaks every circuit gate.
  'electric_pole': {
    char: LIGHTNING_SPIRE_CHAR,
    name: 'Electric Pole',
    color: '#666666',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'metal',
    indestructible: true,
    solid: true,
    interactions: {
      default: { animation: 'clang', message: null }
    }
  },
  // Cavern Rock — the conspicuous cluster a Cavern hides behind (see
  // roomFeatures.seedCavern). It keeps the rock glyph so the cluster reads as
  // rocks, but a typeId replaces the Rock's data outright: no HP, no harvest,
  // nothing a hammer or pickaxe opens (the Onyx Hammer rolls it loose
  // instead, hammerRollable below). The darker tint and the size of the
  // cluster are the tell — a knowing player learns that rocks this stubborn
  // are guarding something.
  //
  // The '0' char still earns the Rock's narrow ellipse hitbox (BackgroundObject
  // keys it on char), so packed cells leave no gap a player can squeeze through.
  'cavern_rock': {
    char: '0',
    name: 'Cavern Rock',
    color: '#5a5a5a',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    // Unbreakable rock the Onyx Hammer knocks loose into a rolling rock
    // (BoulderSystem.isHammerRollable). Bombable and Push Rocks look the same
    // but leave this off, so the hammer does nothing to them.
    hammerRollable: true,
    hp: null,
    solid: true,
    collisionShape: 'ellipse',
    interactions: {
      default: { animation: 'bounce', message: null }
    }
  },
  // Bombable Rock — one rock in a Cavern's cluster that only a bomb
  // explosion opens. Every other damage source reads it as indestructible
  // (it shakes like its neighbours and drops nothing); CavernSystem.bombBlast
  // is the sole destroyer, and breaking it reveals the Cavern's door.
  //
  // Deliberately identical to Cavern Rock on screen: which rock gives way is
  // the secret, and the bomb is the question the player has to ask.
  'bombable_rock': {
    char: '0',
    name: 'Bombable Rock',
    color: '#5a5a5a',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    bombable: true,
    hp: null,
    solid: true,
    collisionShape: 'ellipse',
    interactions: {
      default: { animation: 'bounce', message: null }
    }
  },
  // Charged Rock — yellow U room (undergroundCharge.js): a cave wall cell that
  // holds a charge for good (`charged` with an endless chargeTimer, set by the
  // placer), so it blinks live on the foreground like the Ascent's spire. It
  // stands against the Cave Pool, and ElectricitySystem's ambient scan re-seeds
  // the water it touches each time the old charge there decays: a Charged Pool.
  'charged_rock': {
    char: '}',
    name: 'Charged Rock',
    color: '#8a7a3a',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    hp: null,
    solid: true,
    chargedRock: true,
    renderOnlyOnPlane: 1,
    interactions: {
      default: { animation: 'bounce', message: null }
    }
  },
  // Yellow's Alcove Seal: cave wall with a vein of dead metal in it. Nothing
  // breaks it but current arriving (`breaksToCurrent`, ElectricitySystem): an
  // electric hit, a charged body against it, or electrified water touching it,
  // which a thrown Bottle of Electrified Water from the Charged Pool brings.
  'alcove_seal_yellow': {
    char: '}',
    name: 'Alcove Seal',
    color: '#7a7040',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'metal',
    indestructible: true,
    hp: null,
    breaksToCurrent: true,
    solid: true,
    renderOnlyOnPlane: 1,
    interactions: {
      default: { animation: 'clang', message: null }
    }
  },
  // Alcove Seal — the door of the U room's Sealed Alcove (undergroundAlcove.js):
  // 1-3 cells of the cave wall past the deepest pocket's far wall. It keeps the
  // wall's glyph, a shade lighter, and answers to the pickaxe alone (a
  // glittering rock with no minHammerLevel, InteractionSystem.
  // resolveGlitteringRockDamage). An explosive shot or spell breaks it as it
  // breaks any glittering rock (CombatSystem.createExplosion); a Bomb's blast
  // opens Bombable rocks only. The cracked obsidian above is the tell.
  'alcove_seal': {
    char: '}',
    name: 'Alcove Seal',
    color: '#6a5a48',
    hp: 3,
    glitteringRock: true,
    solid: true,
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    renderOnlyOnPlane: 1,
    interactions: {
      default: { animation: 'bounce', message: null }
    }
  },
  // Alcove Seal, red — the red U room's seal (undergroundAlcove.js). The
  // pickaxe and Bombs do nothing to it, and a plain rolling rock bounces off;
  // only an empowered rock (one a hammer has struck, BoulderSystem) brings it
  // down, the whole seal at once. The Cave-ins drop the rocks: the hazard is
  // the key. A redder stone than the cave wall, so the eye finds it.
  'alcove_seal_red': {
    char: '}',
    name: 'Alcove Seal',
    color: '#7a4a3a',
    hp: null,
    indestructible: true,
    breaksToEmpoweredRock: true,
    solid: true,
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    renderOnlyOnPlane: 1,
    interactions: {
      default: { animation: 'bounce', message: null }
    }
  },
  // Push Rock — a 'push' trigger (src/systems/PushRock.js) that slides one
  // cell when leaned on. Deliberately identical to Cavern Rock on screen, for
  // the same reason the Bombable Rock is: the rocks around it never move, and
  // which one does is the question. Only placed by a gate that wants it.
  'push_rock': {
    char: '0',
    name: 'Push Rock',
    color: '#5a5a5a',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    hp: null,
    solid: true,
    collisionShape: 'ellipse',
    interactions: {
      default: { animation: 'bounce', message: null }
    }
  },
  // Bombable Wall — a Puzzle Room cell (template glyph 'B') that only a bomb
  // explosion opens; the Bomb Trial hides its triggers behind them. The cell
  // is also stamped solid in the floor's collisionMap, so HutInteriorOverlay
  // draws it as ordinary '≡' dungeon wall underneath this object's own '≡'.
  // CavernSystem.bombBlast is the sole destroyer and clears that collision
  // cell. Like the Bombable Rock it shakes when struck (indestructible
  // objects do) — in a room of still masonry, that shake is the tell.
  'bombable_wall': {
    char: '≡',
    name: 'Bombable Wall',
    color: '#6a4830',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    bombable: true,
    hp: null,
    solid: true,
    interactions: {
      default: { animation: 'bounce', message: null }
    }
  },
  // Lock Block — a dungeon template cell (glyph 'L') that a held key opens on
  // SPACE (DungeonPuzzleSystem._tryOpenLockBlock): a Simple Key is spent, a
  // universal key (opensAnyLock) is not. The cell is stamped solid in the
  // floor's collisionMap; coversWall tells HutInteriorOverlay to leave the
  // wall glyph off so this block reads as itself, not as masonry.
  'lock_block': {
    char: '▣',
    name: 'Lock Block',
    color: '#cc3333',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    coversWall: true,
    hp: null,
    solid: true,
    interactions: {
      default: { animation: 'bounce', message: null }
    }
  },
  // Shutter — a dungeon template cell (glyph 'S') that stays shut until its
  // room holds no counted enemies and no standing Spawn Vent, then every
  // Shutter on the floor opens at once and for good
  // (DungeonPuzzleSystem._updateShutters). Stamped solid in the floor's
  // collisionMap like a Lock Block; coversWall keeps the masonry glyph off so
  // the '+' (the roguelike closed door) reads as a door, not a wall.
  'shutter': {
    char: '+',
    name: 'Shutter',
    color: '#7f8fa6',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    coversWall: true,
    hp: null,
    solid: true,
    interactions: {
      default: { animation: 'bounce', message: null }
    }
  },
  // Trigger Block — a numbered-floor template cell (glyph 'T') that stays
  // shut until every trigger on its floor is active at once, then every
  // Trigger Block on the floor opens for good
  // (DungeonPuzzleSystem._updateFloorTriggers). What it walls off is optional
  // reward, never the floor's way on. Stamped solid like a Lock Block; the
  // barred '▥' is the Lock Block's '▣' family, read as a portcullis.
  'trigger_block': {
    char: '▥',
    name: 'Trigger Block',
    color: '#c0a060',
    bulletInteraction: 'block',
    flammability: 'none',
    conductivity: 'none',
    indestructible: true,
    coversWall: true,
    hp: null,
    solid: true,
    interactions: {
      default: { animation: 'bounce', message: null }
    }
  },
  // Spawn Vent — a dungeon template fixture (`spawners` list) that keeps up
  // to its maxAlive enemies alive at once, one more every interval seconds,
  // each born on the vent's own cell (SpawnVentSystem). Walkable and
  // breakable: melee and projectiles wear its hp down, and a broken vent
  // spawns nothing more. While one stands, Shutters stay shut.
  'spawn_vent': {
    char: '&',
    name: 'Spawn Vent',
    color: '#a060e0',
    bulletInteraction: 'interact-destroy',
    flammability: 'none',
    conductivity: 'none',
    hp: 6,
    solid: false,
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
  // Cavern Torch — one of the two lit torches every Cavern holds. Breaks in a
  // single hit; its drop is resolved by CavernSystem.dropTorchLoot (a Stick,
  // rarely Slick Oil with it). The glow is drawn from the floor's `torches`
  // fixture list, which CavernSystem snuffs the moment this object is gone.
  'cavern_torch': {
    char: '!',
    name: 'Cavern Torch',
    color: '#ffaa33',
    hp: 1,
    dropEffect: 'destroyObject:cavernTorch',
    bulletInteraction: 'pass-through',
    flammability: 'none',
    conductivity: 'none',
    solid: false,
    interactions: {
      default: { animation: 'shake', message: null }
    }
  },
};

export const WATER_COLORS = {
  normal:      '#3366ff',
  frozen:      '#ffffff',
  poisoned:    '#44bb44',
  electrified: '#cccc00',
  heated:      '#99ccff', // Heated Water — a fire-struck tile, pale as steam (HEATED_WATER_DURATION)
  deep:        '#0a1a55'  // Deep water (BackgroundObject.deepWater) — darker tint, drowning hazard
};

// Seconds a poison hit (melee or projectile) keeps one water tile poisoned
// before it reverts to normal. Was 8s; poisoned water lingered too long.
export const POISONED_WATER_DURATION = 4.0;
// Heated Water: how long a fire-struck water tile stays hot before cooling
// back to normal (WaterLavaHitMechanic.burnWater). The Alchemy Lab trough,
// once heated, never cools.
export const HEATED_WATER_DURATION = 10.0;

export const WATER_STRUCTURES = {
  CHANNEL: {
    name: 'Channel',
    pattern: [
      [false, false, false],
      [true,  false, false],
      [true,  false, false],
      [true,  false, false],
      [true,  false, false],
      [true,  false, false],
      [true,  false, false],
      [true,  false, false],
      [false, false, false]
    ],
    weight: 1.2,
    roomTypes: ['COMBAT', 'BOSS'],
    allowRotation: true
  },
  MOAT: {
    name: 'Moat',
    pattern: [
      [true, true,  true,  true,  true ],
      [true, false, false, false, true ],
      [true, false, false, false, true ],
      [true, false, false, false, true ],
      [true, true,  true,  true,  true ]
    ],
    weight: 0.7,
    roomTypes: ['BOSS', 'DISCOVERY'],
    allowRotation: false
  },
  TIDE_POOL: {
    name: 'Tide Pool',
    pattern: [
      [true, true,  true,  true ],
      [true, false, false, false],
      [true, false, false, false],
      [true, true,  true,  true ]
    ],
    weight: 1.0,
    roomTypes: ['COMBAT', 'DISCOVERY', 'CAMP'],
    allowRotation: true
  },
  CROSSING: {
    name: 'Crossing',
    pattern: [
      [false, false, true, false, false],
      [false, false, true, false, false],
      [true,  true,  true, true,  true ],
      [false, false, true, false, false],
      [false, false, true, false, false]
    ],
    weight: 0.8,
    roomTypes: ['COMBAT', 'BOSS'],
    allowRotation: false
  },
  WATER_WALL: {
    name: 'Water Wall',
    pattern: [
      [true, true, true, true, true, true, true]
    ],
    weight: 1.0,
    roomTypes: ['COMBAT', 'DISCOVERY'],
    allowRotation: true
  },
  LAKE_SMALL: {
    name: 'Lake Small',
    // ~10x8 oval filled with water: (x/5)^2 + (y/4)^2 <= 1 per cell
    // Grid is 10 cols x 9 rows, center at (4.5, 4)
    pattern: (() => {
      const rows = 9, cols = 10;
      const cx = (cols - 1) / 2, cy = (rows - 1) / 2;
      const rx = 5, ry = 4;
      return Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => {
          const dx = (c - cx) / rx, dy = (r - cy) / ry;
          return dx * dx + dy * dy <= 1.0;
        })
      );
    })(),
    weight: 1.5,
    roomTypes: ['COMBAT', 'DISCOVERY', 'CAMP'],
    allowRotation: false
  },
  LAKE_LARGE: {
    name: 'Lake Large',
    // ~14x11 oval with central 4x3 island gap
    // Grid is 14 cols x 11 rows, center at (6.5, 5)
    pattern: (() => {
      const rows = 11, cols = 14;
      const cx = (cols - 1) / 2, cy = (rows - 1) / 2;
      const rx = 7, ry = 5.5;
      // Island: cols 5-8, rows 4-6 (centered 4x3 block)
      return Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => {
          const dx = (c - cx) / rx, dy = (r - cy) / ry;
          if (dx * dx + dy * dy > 1.0) return false; // outside ellipse
          if (c >= 5 && c <= 8 && r >= 4 && r <= 6) return false; // island
          return true;
        })
      );
    })(),
    weight: 0.9,
    roomTypes: ['BOSS', 'DISCOVERY'],
    allowRotation: false
  },
  RIVER: {
    name: 'River',
    // 3 rows x 14 cols, all water — rotatable to become vertical
    pattern: [
      [true, true, true, true, true, true, true, true, true, true, true, true, true, true],
      [true, true, true, true, true, true, true, true, true, true, true, true, true, true],
      [true, true, true, true, true, true, true, true, true, true, true, true, true, true]
    ],
    weight: 1.1,
    roomTypes: ['COMBAT', 'BOSS', 'DISCOVERY'],
    allowRotation: true
  }
};

export const WALL_STRUCTURES = {
  // Small structures (3x3 to 5x5) - Quick navigation challenges

  PILLAR_CLUSTER: {
    name: 'Pillar Cluster',
    pattern: [
      [true, false, true],
      [false, false, false],
      [true, false, true]
    ],
    weight: 1.0,
    roomTypes: ['COMBAT', 'BOSS', 'DISCOVERY', 'CAMP'],
    allowRotation: false
  },

  CROSS: {
    name: 'Cross',
    pattern: [
      [false, false, true, false, false],
      [false, false, true, false, false],
      [true, true, true, true, true],
      [false, false, true, false, false],
      [false, false, true, false, false]
    ],
    weight: 1.0,
    roomTypes: ['COMBAT', 'BOSS'],
    allowRotation: false
  },

  DIAGONAL_LINE: {
    name: 'Diagonal Line',
    pattern: [
      [true, false, false, false, false],
      [false, true, false, false, false],
      [false, false, true, false, false],
      [false, false, false, true, false],
      [false, false, false, false, true]
    ],
    weight: 1.0,
    roomTypes: ['COMBAT', 'DISCOVERY', 'CAMP'],
    allowRotation: true
  },

  CHECKERBOARD: {
    name: 'Checkerboard',
    pattern: [
      [true, false, true, false, true],
      [false, true, false, true, false],
      [true, false, true, false, true]
    ],
    weight: 0.8,
    roomTypes: ['COMBAT', 'DISCOVERY'],
    allowRotation: false
  },

  // Medium structures (5x5 to 7x7) - Room dividers

  L_CORNER: {
    name: 'L-Corner',
    pattern: [
      [true, true, true, false],
      [true, false, false, false],
      [true, false, false, false],
      [false, false, false, false]
    ],
    weight: 1.0,
    roomTypes: ['COMBAT', 'DISCOVERY', 'CAMP'],
    allowRotation: true
  },

  T_JUNCTION: {
    name: 'T-Junction',
    pattern: [
      [true, true, true, true, true],
      [false, false, true, false, false],
      [false, false, true, false, false],
      [false, false, true, false, false]
    ],
    weight: 1.0,
    roomTypes: ['COMBAT', 'BOSS'],
    allowRotation: true
  },

  U_SHAPE: {
    name: 'U-Shape',
    pattern: [
      [true, false, false, false, true],
      [true, false, false, false, true],
      [true, false, false, false, true],
      [true, true, true, true, true]
    ],
    weight: 0.9,
    roomTypes: ['COMBAT', 'BOSS'],
    allowRotation: true
  },

  ZIGZAG: {
    name: 'Zigzag',
    pattern: [
      [true, true, false, false],
      [false, true, true, false],
      [false, false, true, true],
      [false, false, false, true]
    ],
    weight: 1.0,
    roomTypes: ['COMBAT', 'DISCOVERY', 'CAMP'],
    allowRotation: true
  },

  // Large structures (7x7+) - Major room features

  HOLLOW_SQUARE: {
    name: 'Hollow Square',
    pattern: [
      [true, true, true, true, true, true, true],
      [true, false, false, false, false, false, true],
      [true, false, false, false, false, false, true],
      [true, false, false, false, false, false, true],
      [true, false, false, false, false, false, true],
      [true, false, false, false, false, false, true],
      [true, true, true, true, true, true, true]
    ],
    weight: 0.6,
    roomTypes: ['BOSS'],
    allowRotation: false
  },

  PLUS: {
    name: 'Plus',
    pattern: [
      [false, false, false, true, true, false, false, false],
      [false, false, false, true, true, false, false, false],
      [false, false, false, true, true, false, false, false],
      [true, true, true, true, true, true, true, true],
      [true, true, true, true, true, true, true, true],
      [false, false, false, true, true, false, false, false],
      [false, false, false, true, true, false, false, false],
      [false, false, false, true, true, false, false, false]
    ],
    weight: 0.5,
    roomTypes: ['BOSS'],
    allowRotation: false
  },

  CORRIDOR: {
    name: 'Corridor',
    pattern: [
      [true, false, true, false, true, false, true, false, true],
      [false, false, false, false, false, false, false, false, false],
      [true, false, true, false, true, false, true, false, true]
    ],
    weight: 0.8,
    roomTypes: ['COMBAT', 'DISCOVERY'],
    allowRotation: true
  },

  ALCOVE: {
    name: 'Alcove',
    pattern: [
      [true, true, true, true, true],
      [true, false, false, false, true],
      [true, false, false, false, true],
      [true, true, false, true, true]
    ],
    weight: 1.0,
    roomTypes: ['DISCOVERY', 'CAMP'],
    allowRotation: true
  }
};

export const OBJECT_ANIMATIONS = {
  // Hit shake: a brief, small horizontal jitter that decays (2px → 1px → rest),
  // integer pixels so the pixel fonts stay crisp. Render-only (animationOffset).
  shake: { duration: 0.18, frames: [{ x: 2, y: 0 }, { x: -2, y: 0 }, { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 0 }] },
  bounce: { duration: 0.4, frames: [{ x: 0, y: -3 }, { x: 0, y: -5 }, { x: 0, y: -3 }, { x: 0, y: 0 }] },
  flash: { duration: 0.2, colorFrames: ['#ffffff', '#ffff00', '#ffffff'] },
  ripple: { duration: 0.5, frames: [{ scale: 1.0 }, { scale: 1.2 }, { scale: 1.1 }, { scale: 1.0 }] },
  crack: { duration: 0.4, frames: [{ char: '#' }, { char: '+' }, { char: '.' }, { char: ' ' }] },
  chip: { duration: 0.3, frames: [{ x: 1, y: -1 }, { x: -1, y: 1 }, { x: 0, y: 0 }] },
  clang: { duration: 0.2, colorFrames: ['#ffffff', '#aaaaaa', '#999999'] },
  ricochet: { duration: 0.3, colorFrames: ['#ffff00', '#ffffff', '#ffff00'] },
  pierce: { duration: 0.2, frames: [{ x: 2, y: 0 }, { x: -2, y: 0 }] },
  electrify: { duration: 0.3, colorFrames: ['#00ffff', '#ffff00', '#00ffff'] },
  spark: { duration: 0.2, colorFrames: ['#ffff00', '#ffffff', '#ffff00'] },
  melt: { duration: 0.6, colorFrames: ['#aaffff', '#6699ff', '#3366ff'] },
  freeze: { duration: 0.6, colorFrames: ['#3366ff', '#6699ff', '#aaffff'] },
  rattle: { duration: 0.3, frames: [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 0 }] },
  scatter: { duration: 0.4, frames: [{ x: 2, y: -2 }, { x: -2, y: 2 }, { char: '.' }, { char: ' ' }] },
  flicker: { duration: 0.3, colorFrames: ['#ff4400', '#ff8800', '#ff4400'] },
  glow: { duration: 0.4, colorFrames: ['#ffff00', '#ffffff', '#ffff00'] },
  slide: { duration: 0.3, frames: [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 0 }] },
  cutgrass: { duration: 0.25, frames: [{ char: '¦' }, { char: '`.‘' }, { char: '¸,¸' }] }
};

export const INTERACTION_RANGE = 24; // pixels

// Shared interaction radius for all NPC classes (dialogue, errands, character
// swap) — one cell tighter than the old per-file 2.5-cell TALK_RANGE.
export const NPC_INTERACTION_RANGE = GRID.CELL_SIZE * 1.5;

// Shopkeeper-specific interaction radius: the Shopkeeper stands in a sealed
// alcove behind an impassable Counter (see HutSystem.generateHutInterior),
// so the closest the player can ever stand is ~2 cells away instead of
// NPC_INTERACTION_RANGE's usual 1.5. Wide enough to cover straight-on and
// one-cell-diagonal approaches to the counter, not so wide it triggers from
// across the room.
export const SHOP_INTERACTION_RANGE = GRID.CELL_SIZE * 2.5;

// Polymorph transformation outcomes for Transmutation Wand
export const POLYMORPH_OUTCOMES = {
  backgroundObject: {
    weight: 20,
    objects: ['%', '&', '0', 'Y', 'ŋ', '*', '#', 'p', '=', 'i', '!', 'B', 'Q', '~'] // Various background objects
  },
  lesserEnemy: {
    weight: 20,
    // Spawns a level 1 enemy type scaled to current room depth
  },
  item: {
    weight: 20,
    rarityMin: 'common',
    rarityMax: 'rare'
    // Drops a random item between common and rare rarity
  },
  equivalentEnemy: {
    weight: 20
    // Swaps to a different enemy of the same tier/level
  },
  boss: {
    weight: 20
    // Spawns a BOSS enemy at current room depth - DANGER!
  }
};
