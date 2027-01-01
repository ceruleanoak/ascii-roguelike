export const CHARACTER_TYPES = {
  'default': {
    name: 'Gold Hero',
    color: '#ffee88',
    rollType: 'dodge',
    rollDuration: 0.15,
    rollCooldown: 0.5,
    rollSpeed: 600,
    rollIframes: 0.1, // Brief tail after the roll — the baseline evade, not a safety blanket
    weaponAffinities: {} // No bonuses
  },
  'green': {
    name: 'Green Ranger',
    color: '#00ff00',
    rollType: 'dodge',
    rollDuration: 0.18,
    rollCooldown: 0.45,
    rollSpeed: 580,
    // The Ranger's roll is a sprint — repositioning, not evasion. It grants no
    // invulnerability at any point, so distance is the only defense it offers.
    rollInvulnerable: false,
    rollIframes: 0,
    // ...but while the held slide runs, it adds this dodge chance (PlayerDamageSystem).
    slideDodgeChance: 0.1,
    actionCooldownMax: 2.5,   // Shared cooldown for attacks and dodge roll
    // A hit on an enemy that hasn't detected the player is a guaranteed crit
    // (CritRoll.rollCrit); one on an enemy that has takes this penalty.
    combatDamagePenalty: 1,    // -1 flat damage
    weaponAffinities: {
      'bow': { cooldownReduction: 0.25 } // 25% faster bow fire rate
    },
    starterWeapon: '⇒' // Sky Bow — slot 1 when this character's loadout is first created
  },
  'red': {
    name: 'Red Warrior',
    color: '#ff4444',
    rollType: 'damage', // Damages + knocks back enemies; smashes background objects
    frozenRollChipMult: 2, // A roll press breaks Frozen ice twice as hard (StatusEffectSystem.struggleFrozen)
    rollDuration: 0.26,
    rollCooldown: 0.6,
    rollSpeed: 550,
    rollDizzy: 1.0, // Each ram leaves one pip of Dizzy (seconds per pip; chained rolls stack)
    weaponAffinities: {
      'melee': { windupReduction: 0.2 }, // 20% faster melee windup
      'bow': { cooldownPenalty: 0.5 }    // 50% longer bow cooldown (glass cannon trade-off)
    }
  },
  'cyan': {
    name: 'Cyan Rogue',
    color: '#44ffff',
    rollType: 'hide', // Invisibility during roll + extended hide window after
    rollDuration: 0.25,
    rollCooldown: 0.6, // Runs out inside the hide window, which blocks rolling itself (isRollReady)
    rollSpeed: 650,
    hideDuration: 1.5, // Total hidden window (matches iframe+attackBlock); enemies forget player while hidden
    backstabMultiplier: 2.5, // 2.5x damage when hitting an enemy that hasn't detected the player
    weaponAffinities: {},
    starterWeapon: '↿' // Keen Dagger — slot 1 when this character's loadout is first created
  },
  'yellow': {
    name: 'Yellow Mage',
    color: '#ffff44',
    rollType: 'blink', // Instant teleport
    rollDuration: 0, // Instant
    rollCooldown: 0.8,
    rollSpeed: 0, // Teleports instantly
    blinkDistance: 75, // Allow warping over background object walls
    weaponAffinities: {
      'gun': { fireRateBonus: 0.2 } // 20% faster gun fire rate
    },
    starterWeapon: '⚚' // Storm Staff — slot 1 when this character's loadout is first created
  },
  // Held in the Gray's Dungeon, and never announced: his gray barely differs
  // from an uncolored staircase's. He fights with his hands (PunchSystem's
  // scratch) and his leap, so he comes with no weapon.
  'gray': {
    name: 'Feral Gray',
    color: '#8c8c8c',
    rollType: 'leap', // A charged leap that pins and strikes (LeapSystem)
    rollDuration: 0.25,
    rollCooldown: 0.7,
    rollSpeed: 650,
    rollInvulnerable: false, // Damage lands on him in the air
    rollIframes: 0,
    maxHpBonus: 10, // 20 max HP from the start: no Boss can raise his the way one raises the others'
    weaponDamagePenalty: 1, // Every weapon lands 1 lower on enemies, down to 0 (weaponWeakness.js)
    weaponAffinities: {}
  }
};
