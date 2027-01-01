import { COLORS, GRID } from '../game/GameConfig.js';
import { isPotionIngredient } from './alchemy.js';
import { INGREDIENTS } from './ingredients.js';

// Seconds of quickened step (Player.applySpeedBoost) after eating food.
const EAT_SPEED_SECONDS = 5;

// Item types
// The Shed Key's char, shared by the Errand reward and the Shed door check.
export const SHED_KEY_CHAR = '⟜';
// The Simple Key's char, shared by the dungeon generator ('K' template cells)
// and the Lock Block check (DungeonPuzzleSystem._tryOpenLockBlock).
export const SIMPLE_KEY_CHAR = '⚩';
// Arrow Bundle: found on Dungeon floors, never carried (QuiverRefill.collectArrowBundles).
export const ARROW_BUNDLE_CHAR = '➶';

export const ITEM_TYPES = {
  WEAPON: 'WEAPON',
  ARMOR: 'ARMOR',
  CONSUMABLE: 'CONSUMABLE',
  INGREDIENT: 'INGREDIENT',
  TRAP: 'TRAP',
  // Narrative/puzzle keys (Vault Key, Skull Key): real Items, spawned and
  // picked up exactly like a weapon/armor drop, but routed by
  // InventorySystem.tryPickupItem into keyItemInventory instead of a
  // quick/equip slot — held, never equipped. See hasKeyItem/consumeKeyItem.
  KEY: 'KEY',
  // Cursed recipe scroll: read on pickup and gone (CursedRunSystem.tryReadScroll),
  // never held.
  SCROLL: 'SCROLL',
  // Golem-summon sentinel: a recipe "result" that CraftingSystem.
  // claimCraftedGolem() intercepts before any Item is ever constructed — see
  // src/data/golems.js. Never spawned into the world, never picked up; exists
  // only so tools/check-data.js's recipe-resolves-to-something gate has a
  // registry entry to find.
  GOLEM: 'GOLEM'
};

// Weapon behaviors
export const WEAPON_TYPES = {
  GUN: 'GUN',
  MELEE: 'MELEE',
  BOW: 'BOW',
  WAND: 'WAND',
  FISHING_ROD: 'FISHING_ROD'
};

// WEAPON_TIERS is derived from the `tier` field on each weapon definition
// (see buildWeaponTiers below, exported after ITEMS). Defining the ladder on
// the items themselves keeps the fountain upgrade and duplicate-upgrade
// crafting in sync automatically — a new weapon participates the moment it
// declares a `tier`, with no separate table to keep current.
//
// Naming rule: any weapon named "Dragon ___" is top tier for its weapon
// family (the family's highest populated `tier` rung), regardless of what
// its recipe chain implies. Dragon Shotgun already lands there (gun family
// tops out at 3); Dragon Blade was bumped from 2 to 3 to match the sword
// family's top rung even though it still feeds the Venom/Chaos Blade
// recipes as a mid-chain ingredient — the naming rule wins over recipe-tree
// placement. Apply this to future "Dragon ___" weapons on sight.

// Armor Flavor — the material family an armor belongs to (GLOSSARY.md).
// Equipping a piece floats its word above the player in its color
// (ArmorEffectsSystem.announceFlavor): a feeling, not a stat. Pieces with no
// material family (robes, crowns, mantles) carry no `flavor` and stay silent.
//   fur   — Fur / Leather: light, quick, slips blows (speed + dodge)
//   metal — slow, heavy, stands its ground
//   block — shields and Chain Mail: catches the blow rather than slipping it
//   bone  — sturdy, but can Splinter against weapons; its Sturdy Grip
//           (`gripIndicator`, the passive's own word) keeps anything from
//           being knocked or snatched out of the player's hands
// `masterRemark` is what the Weapons Master says on noticing the family worn
// (WeaponsMaster.getDialogueLines).
export const ARMOR_FLAVORS = {
  fur: {
    word: 'SPEED+', color: '#e0a060',
    masterRemark: 'FUR. YOU MOVE AND ROLL FASTER, BUT A BLOW GOES RIGHT THROUGH IT.'
  },
  metal: {
    word: 'HEAVY', color: '#a8c0d8',
    masterRemark: 'METAL. IT TAKES THE WORST OF A BLOW, BUT YOU MOVE AND ROLL SLOWER.'
  },
  block: {
    word: 'BLOCK+', color: '#70d8c8',
    masterRemark: 'IT CAN BLOCK A HIT OUTRIGHT. IT WON\'T HELP YOU DODGE.'
  },
  bone: {
    word: 'STURDY', color: '#f0e6c0',
    gripIndicator: 'HELD', // Sturdy Grip (ArmorEffectsSystem.holdsGrip): no disarm, no satchel snatch
    masterRemark: 'BONE IS STURDY. NOTHING GETS KNOCKED FROM YOUR HANDS, BUT A HIT CAN BREAK IT.'
  },
};

// Item definitions
// Item definitions are organized by class → type → tier:
//   WEAPON   → GUN / BOW / MELEE (subtype) → tier
//   ARMOR    → tier (T1 basic / T2 mid / T3 exotic / infused robes)
//   CONSUMABLE → role (heal / buff / movement / defensive / throwable / utility / oil)
//   TRAP     → one-shot / persistent
//
// Tier groupings for upgradable weapon classes mirror WEAPON_TIERS above.
export const ITEMS = {
  // ============================================================================
  // WEAPONS — GUN
  // ============================================================================

  // ── GUN — Tier 1 ──────────────────────────────────────────────────────────
  '¬': {
    rarity: 'common',
    char: '¬',
    tier: 1,
    name: 'Gun',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.GUN,
    damage: 1,
    cooldown: 1.2,
    maxUses: 6,
    accuracy: .85,
    reloadTime: 5,
    reloadType: 'magazine',
    color: COLORS.ITEM
  },
  '⊸': {
    rarity: 'common',
    char: '⊸',
    tier: 1,
    name: 'Sling',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.GUN,
    damage: 1,
    cooldown: 2,
    windup: .2,
    bulletSpeed: 400,
    bulletSize: 0.6,
    bulletRange: 240,
    maxUses: 5,
    accuracy: .9,
    reloadTime: 5,
    reloadType: 'magazine',
    color: '#aaaaaa'
  },

  // ── GUN — Tier 2 ──────────────────────────────────────────────────────────
  // Bolo Launcher: one whirling bolo per room (maxUses 1 with no reloadTime,
  // so the mag only refills through resetUses on room entry). The bolo snares
  // any enemy that isn't huge (boss-tier, or Troll-mass and up) — see WeaponEffectsSystem.
  '⊶': {
    rarity: 'uncommon',
    char: '⊶',
    tier: 2,
    name: 'Bolo Launcher',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.GUN,
    damage: 1,
    cooldown: 2,
    windup: .5,
    bulletChar: '⚯',
    bulletSpin: 18,          // rad/s the bolo glyph whirls in flight
    bulletSpeed: 260,
    bulletRange: 260,
    maxUses: 1,
    accuracy: .95,
    inaccuracy: 0.02,
    ensnares: true,
    color: '#c8a060'
  },
  'ᛉ': {
    rarity: 'uncommon',
    char: 'ᛉ',
    tier: 2,
    name: 'Shotgun',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.GUN,
    damage: 2,
    cooldown: 2.0,
    bulletCount: 3,
    bulletRange: 120,
    accuracy: 0.8,
    maxUses: 2,
    reloadTime: 6,
    reloadType: 'magazine',
    color: COLORS.ITEM
  },
  'X': {
    rarity: 'uncommon',
    char: 'X',
    tier: 2,
    name: 'Dual Pistols',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.GUN,
    damage: 1,
    cooldown: 0.8,
    inaccuracy: 0.7,
    accuracy: 0.75,
    maxUses: 12,
    reloadTime: 7,
    reloadType: 'magazine',
    color: COLORS.ITEM
  },
  // Plague Gun (Fester's Gun + Venom): the looping bullet poisons what it hits
  // and bursts into a poison cloud there (plagueBurst → WeaponEffectsSystem).
  '⌭': {
    rarity: 'rare',
    char: '⌭',
    tier: 3,
    name: 'Plague Gun',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.GUN,
    damage: 2,
    cooldown: 2,
    bulletChar: '*',
    bulletRange: 700,
    loopOmega: 4 * Math.PI,
    loopRadius: 10,
    loopLinearSpeed: 130,
    accuracy: 0.9,
    maxUses: null,
    onHit: 'poison',
    plagueBurst: true,
    color: '#66cc44'
  },
  'ƒ': {
    rarity: 'uncommon',
    char: 'ƒ',
    tier: 2,
    name: "Fester's Gun",
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.GUN,
    damage: 2,
    cooldown: 2.0,
    bulletChar: '*',
    bulletRange: 700,
    loopOmega: Math.PI * 4,
    loopRadius: 10,
    loopLinearSpeed: 130,
    accuracy: 0.9,
    maxUses: null,
    color: '#bb88ff'
  },

  // Stun Gun (Gun + Topaz): the electric zone flavor, capped at tier 2.
  'ᚾ': {
    rarity: 'rare',
    char: 'ᚾ',
    tier: 2,
    name: 'Stun Gun',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.GUN,
    damage: 1,
    cooldown: 0.9,
    onHit: 'stun',
    electric: true,
    electricityCharge: 12,
    bulletChar: 'ᚾ',
    maxUses: 6,
    reloadTime: 6,
    reloadType: 'energy',
    color: '#8888ff'
  },

  // ── GUN — Tier 3 ──────────────────────────────────────────────────────────
  '⌐': {
    rarity: 'rare',
    char: '⌐',
    tier: 3,
    name: 'Machine Gun',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.GUN,
    damage: 1,
    cooldown: 0.4,
    maxUses: 10,
    inaccuracy: 0.3,
    accuracy: 0.55,
    reloadTime: 10,
    reloadType: 'magazine',
    color: '#888888'
  },
  'ᚺ': {
    rarity: 'rare',
    char: 'ᚺ',
    tier: 3,
    name: 'Scatter Gun',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.GUN,
    damage: 2,
    cooldown: 2.0,
    bulletCount: 7,
    accuracy: 0.55,
    maxUses: 3,
    reloadTime: 7,
    reloadType: 'magazine',
    color: '#cccccc'
  },
  'ᚱ': {
    rarity: 'rare',
    char: 'ᚱ',
    tier: 3,
    name: 'Ricochet Rifle',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.GUN,
    damage: 2,
    cooldown: 0.6,
    ricochet: true,
    maxRicochets: 3,
    bulletChar: '○',
    maxUses: 8,
    reloadTime: 6,
    reloadType: 'magazine',
    color: '#ff88ff'
  },
  'ᚲ': {
    rarity: 'epic',
    char: 'ᚲ',
    tier: 3,
    name: 'Dragon Shotgun',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.GUN,
    damage: 2,
    cooldown: 3,
    bulletCount: 8,
    attackPattern: 'ring',
    accuracy: 0.75,
    maxUses: 2,
    reloadTime: 8,
    reloadType: 'magazine',
    color: '#ff00ff'
  },

  // ============================================================================
  // WEAPONS — BOW
  // ============================================================================

  // ── BOW — Tier 1 ──────────────────────────────────────────────────────────
  ')': {
    rarity: 'common',
    char: ')',
    tier: 1,
    name: 'Bow',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.BOW,
    damage: 3,
    cooldown: 1.5,
    maxUses: 10,  // 10 arrows per room
    critChance: 0.10,
    color: COLORS.ITEM
  },

  // ── BOW — Tier 2 ──────────────────────────────────────────────────────────
  '⇒': {
    rarity: 'uncommon',
    char: '⇒',
    tier: 2,
    name: 'Sky Bow',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.BOW,
    damage: 5,
    cooldown: 1.2,
    maxUses: 10,
    critChance: 0.10,
    color: '#00ffff'
  },
  '⋙': {
    rarity: 'uncommon',
    char: '⋙',
    tier: 3,
    name: 'Multi-Shot Bow',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.BOW,
    damage: 3,
    cooldown: 2.2,
    maxUses: 9,  // 3 trigger pulls × 3 arrows
    arrowCount: 3,
    critChance: 0.12,  // each arrow rolls independently
    color: '#ff8800'
  },

  // Chain Bow (Bow + Topaz): the electric zone flavor, capped at tier 2.
  'ᛚ': {
    rarity: 'rare',
    char: 'ᛚ',
    tier: 2,
    name: 'Chain Bow',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.BOW,
    damage: 3,
    cooldown: 2.2,
    maxUses: 5,  // Limited uses for chain lightning bow
    chain: true,
    chainCount: 2,
    onHit: 'stun',
    electric: true,
    electricityCharge: 18,
    critChance: 0.12,
    arrowChar: '~',
    color: '#ffff00'
  },

  // ── BOW — Tier 3 ──────────────────────────────────────────────────────────
  'ᛒ': {
    rarity: 'rare',
    char: 'ᛒ',
    tier: 3,
    name: 'Explosive Bow',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.BOW,
    damage: 3,
    cooldown: 2.5,
    // One arrow, then a 15s recharge (double-seconds: 30). The arrow is a
    // Bomb — it detonates with the Bomb's own blast wherever it stops
    // (ExplosionEffects.detonateBombArrow), opening Bombable Rocks too.
    maxUses: 1,
    reloadTime: 30,
    reloadType: 'magazine',
    bombBlast: true,
    arrowChar: '●',
    color: '#ff4400'
    // no critChance — AoE + 1.5× damage would be too powerful
  },
  'ᛟ': {
    rarity: 'rare',
    char: 'ᛟ',
    tier: 3,
    name: 'Homing Bow',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.BOW,
    damage: 3,
    cooldown: 2.0,
    maxUses: 5,
    homing: true,
    critChance: 0.12,  // compensates for the auto-aim skill trade-off
    arrowChar: 'ᛟ',
    color: '#ff00ff'
  },
  'ᛏ': {
    rarity: 'rare',
    char: 'ᛏ',
    tier: 3,
    name: 'Piercing Bow',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.BOW,
    damage: 3,
    cooldown: 1.8,
    maxUses: 5,
    pierce: true,
    critChance: 0.15,  // crit propagates through pierced enemies
    arrowChar: 'ᛏ',
    color: '#00ff00'
  },
  // Zelda-style boomerang: flies out, returns to player along a straight-line
  // toward their current position (no curve). First enemy hit also chain-damages
  // nearby enemies in a tight radius. One shot per room.
  '↩': {
    rarity: 'uncommon',
    char: '↩',
    tier: 1,
    name: 'Boomerang',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.BOW,
    damage: 1,
    cooldown: 1.5,
    maxUses: 1,
    critChance: 0.10,
    boomerang: true,
    boomerangMinCells: 2,         // outbound travel distance at no charge (cells)
    boomerangMaxCells: 8,         // outbound travel distance at full charge (cells)
    boomerangHitDefer: 0.18,      // seconds added to the return timer per enemy hit
    boomerangMaxRicochets: 3,     // enemy-to-enemy bounces at full charge (0 at no charge)
    chainRadius: 32,              // ~1 cell — chain damage radius around first hit
    knockback: 150,               // ricochet-only bonk (see BoomerangMechanic.onRicochetHit) — first hit and chain splash never knock back
    wallNudgeDistance: 3,         // tangential wall-nudge distance (px) — see WallRicochetMechanic.tryTangentialNudge
    color: '#ffaa44'
  },
  // Slingshot: the Sling strung onto a proper Y-frame. Still a bow-slot weapon
  // (hold-to-draw, oil-compatible, quiver icon) but firesBullet routes it through
  // Item.js's bullet pipeline instead of createArrow — a straight, non-directional
  // shot rather than an arrow. maxChargeTime overrides the 1.5s default draw;
  // requiresFullCharge means the stone only flies from a full draw — let go
  // early and the draw is cancelled (Item.releaseBow). maxUses: null — stones
  // never run out, so the full-draw rule is the only rate limit. Its Keen and
  // Pearl upgrades carry both rules.
  'Ψ': {
    rarity: 'common',
    char: 'Ψ',
    tier: 1,
    name: 'Slingshot',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.BOW,
    firesBullet: true,
    requiresFullCharge: true,
    damage: 1,
    cooldown: .7,
    maxChargeTime: 0.5,
    bulletSpeed: 450,
    bulletSize: 0.6,
    bulletRange: 260,
    maxUses: null,
    accuracy: .92,
    critChance: 0.10,
    color: '#aaaaaa'
  },
  // Keen Slingshot (Slingshot + Eye): the eye finds the shot. Each stone
  // leaves on the exact angle to the nearest live enemy on the shooter's plane
  // within bulletRange (KeenAim.js, applied in CombatSystem.addAttack);
  // with no enemy in range it flies the way the player faces, like a Slingshot.
  // The accuracy roll still applies — the eye picks the line, not the hit.
  '⋔': {
    rarity: 'uncommon',
    char: '⋔',
    tier: 2,
    name: 'Keen Slingshot',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.BOW,
    firesBullet: true,
    requiresFullCharge: true,
    keenAim: true,
    damage: 1,
    cooldown: .7,
    maxChargeTime: 0.5,
    bulletSpeed: 450,
    bulletSize: 0.6,
    bulletRange: 260,
    maxUses: null,
    accuracy: .92,
    critChance: 0.15,
    color: '#dddd66'
  },

  // Pearl Slingshot (Keen Slingshot + Pearl Shard): the pearl-smooth stone
  // ricochets off the room's border walls, and after every bounce keen aim
  // picks the nearest enemy again (CombatSystem's ricochet branch).
  '⑂': {
    rarity: 'rare',
    char: '⑂',
    tier: 3,
    name: 'Pearl Slingshot',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.BOW,
    firesBullet: true,
    requiresFullCharge: true,
    keenAim: true,
    ricochet: true,
    maxRicochets: 3,
    damage: 1,
    cooldown: .7,
    maxChargeTime: 0.5,
    bulletSpeed: 450,
    bulletSize: 0.6,
    bulletRange: 420,
    maxUses: null,
    accuracy: .92,
    critChance: 0.15,
    color: '#eeeeff'
  },

  // ============================================================================
  // WEAPONS — MELEE
  // ============================================================================

  // ── MELEE / sword — Tier 1 ────────────────────────────────────────────────
  '†': {
    rarity: 'common',
    char: '†',
    tier: 1,
    name: 'Sword',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'sword',
    damage: 2,
    windup: 0.3,
    recovery: 0.8,
    patternSpeed: 0.05,
    range: 20,
    color: COLORS.ITEM
  },

  // ── MELEE / torch — Tier 1 ────────────────────────────────────────────────
  '♨': {
    rarity: 'uncommon',
    char: '♨',
    tier: 1,
    name: 'Torch',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'torch',
    damage: 1,
    windup: 0.3,
    recovery: 0.8,
    patternSpeed: 0.05,
    range: 16,
    onHit: 'burn',
    // Deep water puts it out — carried or on the ground (TorchDousing.js).
    // The Lantern below doesn't carry it.
    dousedByDeepWater: true,
    color: '#ff8800',
  },

  // ── MELEE / torch — Lantern (Torch + Metal) ───────────────────────────────
  // The Torch in a metal cage: every stat and every torch read is the Torch's
  // (each one checks weaponSubtype 'torch', never the name). The one thing the
  // cage adds is a flame water can't put out — `lightsUnderwater` is what
  // lights an underwater room (torchLight.underwaterFogRadius), and it lacks
  // the Torch's `dousedByDeepWater`, so deep water doesn't destroy it.
  '♁': {
    rarity: 'rare',
    char: '♁',
    tier: 1,
    name: 'Lantern',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'torch',
    damage: 1,
    windup: 0.3,
    recovery: 0.8,
    patternSpeed: 0.05,
    range: 16,
    onHit: 'burn',
    lightsUnderwater: true,
    color: '#ffcc55',
  },

  // ── MELEE / sword — Legendary (uncraftable) ──────────────────────────────
  // Stats mirror Tier 1 Sword; the unique behavior lives in CombatSystem:
  // striking an exit letter cycles it forward through EXIT_LETTERS.
  '§': {
    rarity: 'epic',
    char: '§',
    tier: 1,
    name: 'Sword of the Letter',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'sword',
    damage: 2,
    windup: 0.3,
    recovery: 0.5,
    patternSpeed: 0.05,
    range: 20,
    cyclesExitLetter: true,
    color: '#cc88ff'
  },

  // ── MELEE / sword — Legendary (uncraftable) ──────────────────────────────
  // Sword of the Letter's companion weapon. Same stats, same one-hit-per-swing
  // exit-tile gate — but strikes retarget an exit's COLOR (cycleExitColor,
  // green→yellow→red→cyan→green) instead of its letter. Because
  // ZoneSystem.recordExit reads exit.color, cycling it is what actually
  // steers which zone a path of consecutive same-color exits resolves to —
  // see ExitSystem.mutateExitColor.
  '◓': {
    rarity: 'epic',
    char: '◓',
    tier: 1,
    name: 'Chromablade',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'sword',
    damage: 2,
    windup: 0.3,
    recovery: 0.5,
    patternSpeed: 0.05,
    range: 20,
    cyclesExitColor: true,
    color: '#ffffff'
  },

  // ── MELEE / sword — Legendary (uncraftable) ──────────────────────────────
  // Stats mirror Tier 1 Sword, same as '§'. Sole source: ChiBladeSystem's
  // χ-room secret (X/Crossroads room) — strike the revealed χ while 3
  // equipped items have 'x'/'X' in their char or name. opensAnyLock is read
  // by InventorySystem.hasKeyItem as a universal-key alternative to holding
  // the specific key char — never consumed, so it opens every lock/vault
  // encountered for the rest of the run.
  '☓': {
    rarity: 'epic',
    char: '☓',
    tier: 1,
    name: 'χ-blade',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'sword',
    damage: 2,
    windup: 0.3,
    recovery: 0.5,
    patternSpeed: 0.05,
    range: 20,
    opensAnyLock: true,
    color: '#dd3355'
  },

  // ── MELEE / sword — Tier 2 ────────────────────────────────────────────────
  '⫯': {
    rarity: 'uncommon',
    char: '⫯',
    tier: 1,
    name: 'Longsword',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'sword',
    damage: 2,
    windup: 0.5,
    recovery: .95,
    patternSpeed: 0.07,
    range: 30,         // 1.5× base sword reach
    drawScale: 1.3,    // strike rendered larger to telegraph the longer reach
    critChance: 0.20,
    color: '#ccccdd'
  },
  '‡': {
    rarity: 'uncommon',
    char: '‡',
    tier: 2,
    name: 'Flame Sword',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'sword',
    damage: 2,
    windup: 0.45,
    recovery: 0.8,
    patternSpeed: 0.05,
    range: 20,
    onHit: 'burn',
    color: '#ff4400'
  },
  'ᛖ': {
    rarity: 'epic',
    char: 'ᛖ',
    tier: 3, // top of the sword family — see the "Dragon ___" naming rule above
    name: 'Dragon Blade',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'sword',
    damage: 4,
    windup: 0.75,
    recovery: 0.25,
    patternSpeed: 0.05,
    range: 24,
    color: '#ff00ff'
  },
  'ᚠ': {
    rarity: 'rare',
    char: 'ᚠ',
    tier: 2,
    name: 'Lava Sword',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'sword',
    damage: 3,
    windup: 0.5,
    recovery: 0.85,
    patternSpeed: 0.05,
    range: 20,
    attackPattern: 'arc',
    onHit: 'burn',
    placesLava: true,
    color: '#ff6600'
  },
  // Lightning Sword is tier 3 (Magic Sword + Topaz): its strike is non-elemental
  // for the fountain, so as a tier 2 an unattuned fountain handed it straight
  // to a plain Sword. Magic Sword is now the Sword's plain tier-2 rung.
  'Ꞩ': {
    rarity: 'rare',
    char: 'Ꞩ',
    tier: 3,
    name: 'Lightning Sword',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'sword',
    damage: 2,
    windup: 0.4,
    recovery: 0.8,
    patternSpeed: 0.05,
    range: 20,
    callsLightning: true,
    lightningDelay: 0.6,
    lightningDamage: 4,
    lightningRadius: 19,        // ~1.2 cells
    electricityCharge: 16,
    color: '#ffee44'
  },

  // ── MELEE / sword — Tier 3 ────────────────────────────────────────────────
  'ᛠ': {
    rarity: 'epic',
    char: 'ᛠ',
    tier: 3,
    name: 'Chaos Blade',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'sword',
    damage: 4,
    windup: 0.6,
    recovery: 0.15,
    patternSpeed: 0.05,
    range: 24,
    randomOnHit: ['burn', 'poison', 'freeze', 'stun'],
    // Sword + Unstable Potion. The potion is brewed, so Home Zone can't derive
    // this; shops carry it only once green Depth 15 is reached.
    shopHome: { zone: 'green', depth: 15 },
    color: '#ff00ff'
  },

  // ── MELEE / axe — Tier 1 ──────────────────────────────────────────────────
  '⛏': {
    rarity: 'common',
    char: '⛏',
    name: 'Pickaxe',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'pickaxe',
    damage: 1,
    windup: .8,
    recovery: .5,
    attackPattern: 'axe',
    range: 22,
    isPickaxe: true,
    weaponLevel: 1,
    color: '#aaaaaa'
  },

  '⊦': {
    rarity: 'common',
    char: '⊦',
    tier: 1,
    name: 'Axe',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'axe',
    damage: 2,
    windup: 0.7,
    recovery: 0.9,
    patternSpeed: 0.04,
    range: 12,
    color: COLORS.ITEM
  },

  // ── MELEE / axe — Tier 2 ──────────────────────────────────────────────────
  '⊤': {
    rarity: 'uncommon',
    char: '⊤',
    tier: 2,
    name: 'Bone Axe',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'axe',
    damage: 3,
    windup: 0.6,
    recovery: 0.8,
    patternSpeed: 0.04,
    range: 16,
    color: '#cccccc'
  },

  // Thunder Axe (Axe + Topaz): the gem rule's electric axe, capped at tier 2.
  'ᚨ': {
    rarity: 'rare',
    char: 'ᚨ',
    tier: 2,
    name: 'Thunder Axe',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'axe',
    damage: 2,
    windup: 1.2,
    recovery: 0.6,
    patternSpeed: 0.06,
    range: 24,
    onHit: 'stun',
    electric: true,
    electricityCharge: 20,
    chain: true,
    chainCount: 2,
    color: '#ffff00'
  },

  // ── MELEE / hammer — Tier 1 ───────────────────────────────────────────────
  '⊥': {
    rarity: 'common',
    char: '⊥',
    tier: 1,
    name: 'Hammer',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'hammer',
    damage: 3,
    windup: 0.6,
    recovery: 0.8,
    range: 20,
    attackPattern: 'hammerRing',
    locksMovement: true,
    weaponLevel: 1,
    color: COLORS.ITEM
  },

  // ── MELEE / hammer — Tier 2 ───────────────────────────────────────────────
  '⟘': {
    rarity: 'uncommon',
    char: '⟘',
    tier: 2,
    name: 'Maul',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'hammer',
    damage: 3,
    windup: 0.7,
    recovery: 1.0,
    range: 20,
    attackPattern: 'hammerRing',
    locksMovement: true,
    knockback: 140,
    // The weight of the blow, not more damage: what it knocks back, it leaves Dizzy.
    onHit: 'dizzy',
    weaponLevel: 2,
    color: '#bb9966'
  },
  // Ice Hammer: the blow freezes what it strikes, and a blow that lands
  // on an already-Frozen enemy shatters it, spraying a freeze pip onto
  // everything nearby (folded in from the cut Glacier Hammer).
  'ᛜ': {
    rarity: 'rare',
    char: 'ᛜ',
    tier: 2,
    name: 'Ice Hammer',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'hammer',
    damage: 3,
    windup: 0.6,
    recovery: 1.0,
    range: 18,
    attackPattern: 'hammerRing',
    locksMovement: true,
    onHit: 'freeze',
    knockback: 250,
    shattersFrozen: true,
    weaponLevel: 2,
    color: '#00ddff'
  },
  '⬢': {
    rarity: 'rare',
    char: '⬢',
    tier: 2,
    name: 'Onyx Hammer',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'hammer',
    damage: 3,
    windup: 0.35,
    recovery: 0.8,
    range: 20,
    attackPattern: 'hammerRing',
    locksMovement: true,
    critChance: 0.35,
    weaponLevel: 2,
    // Knocks an unbreakable rock loose into a rolling rock (BoulderSystem.rollFromRest).
    rollsRock: true,
    color: '#666666'
  },
  // Hammer + Metal: the plain Hammer's ring, swung faster (shorter windup and recovery).
  '⫫': {
    rarity: 'rare',
    char: '⫫',
    tier: 2,
    name: 'Sledgehammer',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'hammer',
    damage: 3,
    windup: 0.3,
    recovery: 0.4,
    range: 20,
    attackPattern: 'hammerRing',
    locksMovement: true,
    weaponLevel: 2,
    color: '#aaaaaa'
  },
  '✺': {
    rarity: 'rare',
    char: '✺',
    tier: 2,
    name: 'Exploding Mace',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'hammer',
    damage: 4,
    windup: 1.2,
    recovery: 0.8,
    patternSpeed: 0.1,
    range: 20,
    explode: true,
    explodeRadius: 45,
    weaponLevel: 2,
    color: '#ff6600'
  },

  // Bone Crusher has no recipe — it is found, never crafted (an Errand reward).
  '⚒': {
    rarity: 'epic',
    char: '⚒',
    tier: 3,
    name: 'Bone Crusher',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'hammer',
    damage: 6,
    windup: 1.05,
    recovery: 0.2,
    attackPattern: 'shockwave',
    impactSize: 5,          // the widest blow in the family
    patternSpeed: 0.17,
    knockback: 380,
    locksMovement: true,
    weaponLevel: 3,
    range: 26,
    color: '#ffffff'
  },

  // ── MELEE / hammer — Crystal Maul (no tier; secret vein drop, U room only) ─
  '⬡': {
    rarity: 'epic',
    char: '⬡',
    name: 'Crystal Maul',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'hammer',
    damage: 8,
    windup: 0.4,
    recovery: 0.5,
    attackPattern: 'sweep',          // standard tap: axe-style sweep
    chargeAttackPattern: 'shockwave', // held charge: expanding shockwave ring
    chargeTime: 2.0,                  // seconds to hold for the mega-attack
    chargeHammer: true,               // enables hold-to-charge system in Item.js
    patternSpeed: .2,
    knockback: 480,
    weaponLevel: 4,
    range: 15,
    color: '#88eeff'
  },

  // ── MELEE / spear ─────────────────────────────────────────────────────────
  '↑': {
    rarity: 'common',
    char: '↑',
    tier: 1,
    name: 'Spear',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'spear',
    damage: 2,
    windup: 0.35,
    recovery: 0.85,
    patternSpeed: 0.06,
    // Needle-thin thrust hitbox — 50% narrower than the default cell.
    attackWidth: GRID.CELL_SIZE * 0.5,
    attackHeight: GRID.CELL_SIZE * 0.5,
    color: COLORS.ITEM
  },

  // ── MELEE / spear — Tier 2 ────────────────────────────────────────────────
  // Spear + Jaw. The spear's non-elemental tier-2 rung,
  // so an unattuned fountain has something to hand back for a Spear.
  'ⲯ': {
    rarity: 'uncommon',
    char: 'ⲯ',
    tier: 2,
    name: 'Trident',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'spear',
    damage: 2,
    windup: 0.5,
    recovery: 1.2,
    patternSpeed: 0.05,
    range: 32,
    pinning: true,
    color: '#88aaff'
  },
  '⇑': {
    rarity: 'rare',
    char: '⇑',
    tier: 3,
    name: 'War Spear',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'spear',
    damage: 3,
    windup: 0.7,
    recovery: 1.5,
    patternSpeed: 0.05,
    range: 34,
    color: '#ddaa44'
  },

  // ── MELEE / staff ─────────────────────────────────────────────────────────
  '/': {
    rarity: 'common',
    char: '/',
    tier: 1,
    name: 'Staff',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'staff',
    damage: 1,
    windup: 0.35,
    recovery: 0.55,
    patternSpeed: 0.05,
    meleeChar: '|',
    range: 28,
    color: COLORS.ITEM
  },
  'Ⲯ': {
    rarity: 'uncommon',
    // Identical to Staff — same swing, same block stance, same release sweep —
    // except higher swing damage and the block-release sweep deals 1 dmg.
    char: 'Ⲯ',
    tier: 2,
    name: 'Thick Staff',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'staff',
    damage: 2,
    windup: 0.25,
    recovery: 0.75,
    patternSpeed: 0.05,
    meleeChar: '|',
    range: 28,
    blockReleaseDamage: 1,
    color: '#aa8855'
  },
  // Flail (Dagger + Staff): a blade lashed to the staff's head. Still a
  // staff — same block stance and bare-staff missile — with the heaviest
  // swing of the line and a touch more reach. The one staff that breaks Rock
  // (breaksRock — InteractionSystem.resolveSmashRefusal). breaksRock rides
  // every cell of the staff's thrust, so it breaks rock at its full length.
  // It swings only the staff's thrust: no raised hammer windup pose.
  '⍋': {
    rarity: 'rare',
    char: '⍋',
    tier: 2,
    name: 'Flail',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'staff',
    breaksRock: true,
    damage: 3,
    windup: 0.35,
    recovery: 0.75,
    patternSpeed: 0.05,
    meleeChar: '|',
    range: 30,
    color: '#bbccdd'
  },
  'ߒ': {
    rarity: 'uncommon',
    char: 'ߒ',
    name: 'Fishing Pole',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'staff',
    isFishingRod: true,           // Enables fishing minigame when conditions are met
    damage: 1,
    windup: 0.35,
    recovery: 0.75,
    range: 32,
    knockback: 25,
    color: '#8b4513'
  },
  '⚚': {
    rarity: 'rare',
    // A Thick Staff swing (same stance, block and release sweep) that also
    // throws its bolt once per swing — one press, one bolt, re-fired on the
    // melee cooldown. The bolt fields below are read by WeaponEffectsSystem's
    // swingBolt, which the Magic Sword shares by pointing at this entry.
    char: '⚚',
    name: 'Storm Staff',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'staff',
    damage: 2,
    windup: 0.25,
    recovery: 0.75,
    patternSpeed: 0.05,
    meleeChar: '|',
    range: 28,
    blockReleaseDamage: 1,
    swingBolt: '⚚',
    boltDamage: 1,
    bulletChar: 'ϟ',
    bulletSpeed: 280,
    bulletRange: 600,
    manaCost: 1,                 // per bolt; an empty meter fizzles the bolt to a harmless spark (fizzleToSpark)
    color: '#ffcc00'
  },

  // ── MELEE / bat — Tier 2 ──────────────────────────────────────────────────
  // Hold-to-windup slugger (BatSystem owns the lifecycle): while SPACE is held
  // the swing glyph rotates slowly clockwise from 45° counter-clockwise of the
  // facing direction (the player moves at half speed while winding up),
  // stopping and blinking white at 270° (full charge). Release sweeps rapidly
  // counter-clockwise back through the wound arc; non-heavy enemies (mass < 2,
  // non-boss) hit by the sweep are launched along the contact angle. Damage and
  // launch force scale with windup level.
  '¡': {
    rarity: 'uncommon',
    char: '¡',
    tier: 1,
    name: 'Bat',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'bat',
    batCharge: true,
    damage: 2,              // at full windup; BatSystem scales down for partial charge
    chargeTime: 2.4,        // time to reach the full 270° windup
    recovery: 0.9,
    meleeChar: '❙',         // vertical like the staff's '|' so the swing angle reads the same
    range: 20,
    isBlunt: true,
    launchForce: 1100,      // at full windup; scaled by charge on release
    color: '#cc9966'
  },
  '⸘': {
    rarity: 'rare',
    // Metal Bat (Bat + Metal) — Tier 3 of the windup slugger: double damage,
    // same windup/launch behavior.
    char: '⸘',
    tier: 2,
    name: 'Metal Bat',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'bat',
    batCharge: true,
    damage: 4,
    chargeTime: 2.4,
    recovery: 0.9,
    meleeChar: '❚',         // heavier vertical bar than the wooden Bat's '❙'
    range: 20,
    isBlunt: true,
    launchForce: 1100,
    color: '#aabbcc'
  },
  '‖': {
    rarity: 'common',
    // Rubber Bat — identical windup/launch to the Bat, but deals no damage.
    // Pure crowd-control: launching (and the knocked-away chain) is the payoff.
    char: '‖',
    tier: 1,
    name: 'Rubber Bat',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'bat',
    batCharge: true,
    damage: 0,
    chargeTime: 1.4,
    recovery: 0.9,
    meleeChar: '❙',
    range: 20,
    isBlunt: true,
    launchForce: 1100,
    color: '#44dd44'
  },
  // Flag — Cloth + Stick. Pure utility: the wave deals no damage, only leaves
  // whatever it brushes dizzy (confused). Held, it turns a charge aside the
  // way a cape turns a bull — a charging enemy's ram is Deflected (no damage,
  // the charger stunned; PlayerDamageSystem.resolveGuard reads the held
  // weapon's deflectCharge). No weaponSubtype: it is no category's weapon,
  // so no Weapons Master technique or staff/sword behavior applies.
  '⚑': {
    rarity: 'uncommon',
    char: '⚑',
    tier: 1,
    name: 'Flag',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    attackPattern: 'arc',
    damage: 0,
    windup: 0.3,
    recovery: 0.6,
    patternSpeed: 0.05,
    meleeChar: '⚑',
    range: 20,
    onHit: 'dizzy',
    deflectCharge: true,
    color: '#dd3333'
  },

  // ── WAND / gem-fused (Staff + gemstone) ───────────────────────────────────
  // Gem wands consume mana from the magic meter (set up via cauldron / cheat menu).
  // Charge time is gem-specific; cast deducts manaCost and triggers the spell effect.
  // Placeholder spell logic in Phase 1 — real effects implemented in Phase 2.
  '⚝': {
    rarity: 'rare',
    char: '⚝',
    name: 'Ruby Staff',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.WAND,
    weaponSubtype: 'wand',
    gemWand: true,
    chargeTime: 3.0,
    manaCost: 4,
    spellEffect: 'fire_aoe',
    color: '#ff2244'
  },
  '⚹': {
    rarity: 'rare',
    char: '⚹',
    name: 'Sapphire Staff',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.WAND,
    weaponSubtype: 'wand',
    gemWand: true,
    chargeTime: 5.0,
    manaCost: 5,
    spellEffect: 'blizzard',
    color: '#2244ff'
  },
  '⚶': {
    rarity: 'rare',
    char: '⚶',
    name: 'Topaz Staff',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.WAND,
    weaponSubtype: 'wand',
    gemWand: true,
    chargeTime: 2.0,
    manaCost: 3,
    spellEffect: 'chain_stun',
    color: '#ffcc00'
  },
  '⚸': {
    rarity: 'rare',
    char: '⚸',
    name: 'Onyx Staff',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.WAND,
    weaponSubtype: 'wand',
    gemWand: true,
    chargeTime: 3.0,
    manaCost: 2,
    spellEffect: 'blind_cone',
    color: '#333344'
  },
  '⚘': {
    rarity: 'rare',
    char: '⚘',
    name: 'Emerald Staff',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.WAND,
    weaponSubtype: 'wand',
    gemWand: true,
    chargeTime: 2.0,
    manaCost: 1,
    spellEffect: 'grass_circle',
    color: '#00cc44'
  },
  '⚭': {
    rarity: 'rare',
    char: '⚭',
    name: 'Garnet Staff',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.WAND,
    weaponSubtype: 'wand',
    gemWand: true,
    chargeTime: 3.0,
    manaCost: 3,
    spellEffect: 'charm_aoe',
    color: '#cc2222'
  },
  '⚳': {
    rarity: 'rare',
    char: '⚳',
    name: 'Force Wand',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.WAND,
    weaponSubtype: 'wand',
    gemWand: true,
    chargeTime: 2.5,
    manaCost: 6,
    spellEffect: 'force_blast',
    color: '#aaddff'
  },

  // ── MELEE / dagger ────────────────────────────────────────────────────────
  '↾': {
    rarity: 'common',
    char: '↾',
    tier: 1,
    name: 'Dagger',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'dagger',
    damage: 1,
    windup: 0.1,
    recovery: 0.6,
    range: 20,
    patternSpeed: 0.05,
    color: '#cccccc'
  },
  // Fortune Dagger: the green well's answer to a Lucky Coin (WellSystem), and
  // green's Justice (legendOfThree.js). A Dagger that, while held in the quick
  // slots, carries the luck blessing a raw coin in a green well grants, and
  // raises every kill's Coin chance (luck.js).
  '↥': {
    rarity: 'rare',
    char: '↥',
    tier: 2,
    name: 'Fortune Dagger',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'dagger',
    luckBlessing: true,
    coinDropChance: 0.25,
    damage: 1,
    windup: 0.1,
    recovery: 0.6,
    range: 20,
    patternSpeed: 0.05,
    color: '#ffd700'
  },
  // Keen Dagger (Dagger + Eye; the Cyan Rogue's Starter Weapon): the eye
  // finds the stab. While the windup runs, facing turns to the nearest live
  // enemy within keenAimCells (KeenAim.updateKeenStrike); with none in reach
  // it stabs the way the player faces, like a Dagger.
  '↿': {
    rarity: 'uncommon',
    char: '↿',
    tier: 2,
    name: 'Keen Dagger',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'dagger',
    keenAim: true,
    keenAimCells: 2,
    damage: 1,
    windup: 0.1,
    recovery: 1.0,   // slower than the plain Dagger's 0.6 — the Cyan Rogue's stab line was too rapid
    range: 20,
    patternSpeed: 0.05,
    color: '#66dddd'
  },
  // Pearl Dagger (Keen Dagger + Pearl Shard): the eye reaches twice as far,
  // and the stab carries the wielder onto the target (lungeSpeed → attack.lunge
  // in Item.createMeleeAttack).
  '⥣': {
    rarity: 'rare',
    char: '⥣',
    tier: 3,
    name: 'Pearl Dagger',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'dagger',
    keenAim: true,
    keenAimCells: 4,
    lungeSpeed: 90,
    damage: 1,
    windup: 0.1,
    recovery: 1.0,   // slower than the plain Dagger's 0.6 — the Cyan Rogue's stab line was too rapid
    range: 20,
    patternSpeed: 0.05,
    color: '#ddeeff'
  },
  // Dagger + Jaw: the jaw-bone hook catches and twists, so every stab leaves the target dizzy.
  '⌠': {
    rarity: 'uncommon',
    char: '⌠',
    tier: 2,
    name: 'Hook Sword',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'dagger',
    damage: 1,
    windup: 0.1,
    recovery: 0.6,
    range: 20,
    patternSpeed: 0.05,
    onHit: 'dizzy',
    color: '#dddddd'
  },
  // Kunai (Dagger + Dagger): SPACE stabs as a plain dagger. SHIFT throws one
  // from the bundle instead of the weapon itself — `throwCharges` a room, each
  // carrying the equipped oils (TrapSystem.releaseTrapThrow). With the bundle
  // spent, SHIFT throws the Kunai like any weapon. Either throw is instant:
  // no charge, always full distance (`instantThrow`, TrapSystem.startTrapCharge).
  '⚲': {
    rarity: 'uncommon',
    char: '⚲',
    tier: 2,
    name: 'Kunai',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'dagger',
    damage: 1,
    windup: 0.15,
    recovery: 0.6,
    range: 20,
    patternSpeed: 0.05,
    throwCharges: 3,
    instantThrow: true,
    color: '#8899aa'
  },

  // ── MELEE / whip ──────────────────────────────────────────────────────────
  '≋': {
    rarity: 'uncommon',
    char: '≋',
    tier: 1,
    name: 'Whip',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'whip',
    damage: 1,
    windup: 0.5,
    recovery: 1.45,
    patternSpeed: 0.02,
    range: 40,
    meleeChar: '~',
    color: '#8b4513'
  },

  // ── Recipe-tree upgrades (claudedocs/recipe-gap-analysis.md) ─────────────
  // Swing/hit extras (swingBolt, dustBurst, shattersFrozen, healOnKill,
  // pullsDisarmedGear, rootDuration) are handled in WeaponEffectsSystem.js.

  // Magic Sword (Sword + Mana): the Sword's plain tier-2 rung. Every swing
  // also throws the Storm Staff's bolt, read live from its '⚚' entry —
  // mana cost included, so a dry meter means a plain swing.
  '⸸': {
    rarity: 'uncommon',
    char: '⸸', tier: 2, name: 'Magic Sword',
    type: ITEM_TYPES.WEAPON, weaponType: WEAPON_TYPES.MELEE, weaponSubtype: 'sword',
    damage: 2, windup: 0.35, recovery: 0.8, patternSpeed: 0.05, range: 20,
    swingBolt: '⚚',
    color: '#cc88ff'
  },
  // Diamond Longsword (Longsword + Diamond Dust): plain tier 2, a crit edge.
  '⟡': {
    rarity: 'rare',
    char: '⟡', tier: 2, name: 'Diamond Longsword',
    type: ITEM_TYPES.WEAPON, weaponType: WEAPON_TYPES.MELEE, weaponSubtype: 'sword',
    damage: 3, windup: 0.5, recovery: 0.8, patternSpeed: 0.07, range: 30,
    drawScale: 1.3, critChance: 0.4,
    color: '#ccffff'
  },
  // Icicle (Dagger + Ice): stabs like a plain dagger; thrown, it shatters
  // into an ice burst that freezes everything around where it lands
  // (TrapSystem._landThrownWeapon).
  '⍖': {
    rarity: 'uncommon',
    char: '⍖', tier: 2, name: 'Icicle',
    type: ITEM_TYPES.WEAPON, weaponType: WEAPON_TYPES.MELEE, weaponSubtype: 'dagger',
    damage: 1, windup: 0.15, recovery: 0.6, range: 20, patternSpeed: 0.05,
    throwBurst: { onHit: 'freeze', radius: 60 },
    color: '#aaeeff'
  },
  // Ice Axe (Axe + Ice): freezing axe.
  '⍑': {
    rarity: 'uncommon',
    char: '⍑', tier: 2, name: 'Ice Axe',
    type: ITEM_TYPES.WEAPON, weaponType: WEAPON_TYPES.MELEE, weaponSubtype: 'axe',
    damage: 2, windup: 0.65, recovery: 0.9, patternSpeed: 0.04, range: 16,
    onHit: 'freeze',
    color: '#88ccff'
  },
  // Spore Mace (Exploding Mace + Pollen): every swing also bursts a
  // sleep-dust cloud at the head.
  '⁂': {
    rarity: 'rare',
    char: '⁂', tier: 3, name: 'Spore Mace',
    type: ITEM_TYPES.WEAPON, weaponType: WEAPON_TYPES.MELEE, weaponSubtype: 'hammer',
    damage: 4, windup: 0.6, recovery: 0.3, patternSpeed: 0.1, range: 20,
    explode: true, explodeRadius: 45, explodeLabel: 'PUFF!', weaponLevel: 3,
    dustBurst: { status: 'sleep', duration: 3.0, color: '#ffe566' },
    color: '#ddcc44'
  },
  // Cinder Hammer (an Onyx Hammer and a gem, at the Smith's): a burning hammer. Its hits are fire
  // (grass, Tinder and torches catch), it lights a fireplace like the Torch,
  // and a tree or bush it hits falls to dust with Bone Dust's blind.
  '⫪': {
    rarity: 'rare',
    char: '⫪', tier: 3, name: 'Cinder Hammer',
    type: ITEM_TYPES.WEAPON, weaponType: WEAPON_TYPES.MELEE, weaponSubtype: 'hammer',
    damage: 3, windup: 0.35, recovery: 0.8, range: 20,
    attackPattern: 'hammerRing', locksMovement: true, critChance: 0.35, weaponLevel: 3,
    rollsRock: true,
    onHit: 'burn',
    lightsFireplaces: true,
    fellsToDust: 'ᐧ',
    // The one weapon that breaks the Chained's chains, struck at the staple in
    // the wall (TheChainedSystem.onStapleHit; dungeon-boss-red.md).
    breaksChains: true,
    // Only the Smith makes it (SmithSystem): never a tier-up, a transmuted drop
    // or a stand-in for a Disabled Weapon.
    forgedOnly: true,
    color: '#555555'
  },
  // Holy Hammer: JUDGMENT, Red's pure item (zone-cosmology.md, "The pure
  // three"). The Smith forges it from the Cinder Hammer and Sacred Alloy
  // (SmithSystem; dungeon-boss-red.md). The Cinder Hammer's weight without
  // its fire, and double damage against the undead (affinityDamageBonus.js).
  '⫧': {
    rarity: 'epic',
    char: '⫧', tier: 3, name: 'Holy Hammer',
    type: ITEM_TYPES.WEAPON, weaponType: WEAPON_TYPES.MELEE, weaponSubtype: 'hammer',
    damage: 3, windup: 0.35, recovery: 0.8, range: 20,
    attackPattern: 'hammerRing', locksMovement: true, critChance: 0.5, weaponLevel: 3,
    rollsRock: true,
    slaysAffinity: 'undead',
    forgedOnly: true,
    color: '#f2e6b8'
  },
  // Slag Maul (Maul + Slag): the impact leaves a lava patch.
  '⟂': {
    rarity: 'rare',
    char: '⟂', tier: 3, name: 'Slag Maul',
    type: ITEM_TYPES.WEAPON, weaponType: WEAPON_TYPES.MELEE, weaponSubtype: 'hammer',
    damage: 3, windup: 0.8, recovery: 1, range: 20,
    attackPattern: 'hammerRing', locksMovement: true, knockback: 140, weaponLevel: 3,
    placesLava: true,
    color: '#cc6633'
  },
  // Rootstaff (Thick Staff + Root): a thrust roots the enemy in place.
  '⸾': {
    rarity: 'rare',
    char: '⸾', tier: 3, name: 'Rootstaff',
    type: ITEM_TYPES.WEAPON, weaponType: WEAPON_TYPES.MELEE, weaponSubtype: 'staff',
    damage: 2, windup: 0.25, recovery: 0.75, patternSpeed: 0.05,
    meleeChar: '|', range: 28, blockReleaseDamage: 1,
    rootDuration: 2.0,
    color: '#77aa44'
  },
  // Bullwhip (Whip + Thick Fur): plain tier 2, a longer, harder crack.
  '⥊': {
    rarity: 'rare',
    char: '⥊', tier: 2, name: 'Bullwhip',
    type: ITEM_TYPES.WEAPON, weaponType: WEAPON_TYPES.MELEE, weaponSubtype: 'whip',
    damage: 2, windup: 0.5, recovery: 1.45, patternSpeed: 0.02, range: 40,
    meleeChar: '~', whipReach: 6,
    color: '#6b3a1a'
  },
  // Vine Whip (Whip + Moss): disarmed gear flies to the wielder.
  '∻': {
    rarity: 'rare',
    char: '∻', tier: 2, name: 'Vine Whip',
    type: ITEM_TYPES.WEAPON, weaponType: WEAPON_TYPES.MELEE, weaponSubtype: 'whip',
    damage: 1, windup: 0.5, recovery: 1.45, patternSpeed: 0.02, range: 40,
    meleeChar: '~', pullsDisarmedGear: true,
    color: '#5a8a3a'
  },
  // Morning Star (Whip + Metal): a whip's lash with a hammer blow at its tip.
  // The chain cells crack like the whip (disarm); the farthest cell is the
  // spiked head (Item.createMeleeMorningStar), which lands as a hammer.
  '✹': {
    rarity: 'rare',
    char: '✹', tier: 2, name: 'Morning Star',
    type: ITEM_TYPES.WEAPON, weaponType: WEAPON_TYPES.MELEE, weaponSubtype: 'whip',
    attackPattern: 'morningStar',
    damage: 1, headDamage: 3, windup: 0.5, recovery: 1.45, patternSpeed: 0.02, range: 40,
    meleeChar: '~',
    color: '#aaaaaa'
  },
  // Chakram (Boomerang + Metal): a metal ring that cuts instead of bonks.
  // Every enemy it bounces to takes its low damage (ricochetDamage), but it
  // never stuns (boomerangStun: false) and never knocks back. Two more
  // bounces at full charge than the Boomerang.
  '⌾': {
    rarity: 'rare',
    char: '⌾', tier: 2, name: 'Chakram',
    type: ITEM_TYPES.WEAPON, weaponType: WEAPON_TYPES.BOW,
    damage: 1, cooldown: 1.5, maxUses: 1, critChance: 0.1,
    boomerang: true, boomerangMinCells: 2, boomerangMaxCells: 8,
    boomerangHitDefer: 0.18, boomerangMaxRicochets: 5, chainRadius: 32,
    boomerangStun: false, ricochetDamage: true,
    wallNudgeDistance: 3,
    color: '#cccccc'
  },

  // ── MELEE / whip — mana-infused (Whip + Mana Potion) — Tier 2 ─────────────
  // The whip's plain tier-2 rung, not an elemental upgrade — the lash carries
  // no damage bonus, only the confusion (dizzy) effect from the mana soaked
  // into the leather. Being non-elemental, it is what an unattuned fountain
  // hands back for a Whip. Also the required base ingredient for the
  // gem-infused (tier 3) whips below — infusing with mana first, then a
  // gemstone, is the intended crafting path to an elemental lash.
  '∾': {
    rarity: 'rare',
    char: '∾',
    tier: 2,
    name: 'Infused Whip',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'whip',
    damage: 1,
    windup: 0.5,
    recovery: 1.45,
    patternSpeed: 0.02,
    range: 40,
    meleeChar: '~',
    onHit: 'dizzy', // confusion
    color: '#aa66ff'
  },

  // ── MELEE / whip — gem-infused (Infused Whip + gemstone) — Tier 3 ─────────
  // Elemental whipcracks: long-range lash inherits the gem's status effect.
  '∿': {
    rarity: 'rare',
    char: '∿',
    tier: 3,
    name: 'Ruby Whip',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'whip',
    damage: 2,
    windup: 0.5,
    recovery: 1.85,
    patternSpeed: 0.02,
    range: 40,
    meleeChar: '~',
    onHit: 'burn',
    color: '#ff2244'
  },
  '≀': {
    rarity: 'rare',
    char: '≀',
    tier: 3,
    name: 'Sapphire Whip',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'whip',
    damage: 2,
    windup: 0.5,
    recovery: 1.85,
    patternSpeed: 0.02,
    range: 40,
    meleeChar: '~',
    onHit: 'freeze',
    color: '#2244ff'
  },
  '⤳': {
    rarity: 'rare',
    char: '⤳',
    tier: 3,
    name: 'Topaz Whip',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'whip',
    damage: 2,
    windup: 0.5,
    recovery: 1.85,
    patternSpeed: 0.02,
    range: 40,
    meleeChar: '~',
    onHit: 'stun',
    electric: true,
    electricityCharge: 14,
    color: '#ffcc00'
  },
  '∽': {
    rarity: 'rare',
    char: '∽',
    tier: 3,
    name: 'Emerald Whip',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    weaponSubtype: 'whip',
    damage: 2,
    windup: 0.5,
    recovery: 1.85,
    patternSpeed: 0.02,
    range: 40,
    meleeChar: '~',
    onHit: 'poison',
    color: '#00cc44'
  },

  // ── MELEE / unsubtyped ────────────────────────────────────────────────────
  '⌁': {
    rarity: 'common',
    char: '⌁',
    name: 'Stun Baton',
    type: ITEM_TYPES.WEAPON,
    weaponType: WEAPON_TYPES.MELEE,
    damage: 2,
    windup: 0.3,
    recovery: 0.2,
    attackPattern: 'default',
    range: 18,
    onHit: 'stun',
    knockback: 200,
    isBlunt: true,
    color: '#0088ff'
  },

  // ── Key items (held, not equipped) ────────────────────────────────────────
  // Real Items — spawned and picked up exactly like a weapon/armor drop, but
  // ITEM_TYPES.KEY routes them into InventorySystem.keyItemInventory instead
  // of a quick/equip slot (see tryPickupItem). Surfaced in the Tab overlay's
  // KEY ITEMS section, above Treasure.
  '߃': {
    rarity: 'common',
    char: '߃',
    name: 'Vault Key',
    type: ITEM_TYPES.KEY,
    color: '#cc8844'
  },
  '⚿': {
    rarity: 'common',
    char: '⚿',
    name: 'Skull Key',
    type: ITEM_TYPES.KEY,
    color: '#cc3333'
  },
  // Errand traveler's completion reward (ErrandSystem) — opens every Shed's
  // small door into a full one (HutSystem._tryShedDoor). Never consumed.
  [SHED_KEY_CHAR]: {
    char: SHED_KEY_CHAR,
    rarity: 'common',
    name: 'Shed Key',
    type: ITEM_TYPES.KEY,
    color: '#88ffcc'
  },
  // Dungeon templates place it ('K' cells); each one opens a single Lock
  // Block and is spent doing so. A universal key (data.opensAnyLock) opens
  // Lock Blocks without spending anything.
  [SIMPLE_KEY_CHAR]: {
    char: SIMPLE_KEY_CHAR,
    rarity: 'common',
    name: 'Simple Key',
    type: ITEM_TYPES.KEY,
    color: '#c8c8b0'
  },
  // What the two Sea Serpents leave in the Sunken Hold (SeaSerpentSystem).
  // Held, never equipped; what it reveals is unbuilt (planning inbox).
  '☾': {
    rarity: 'common',
    char: '☾',
    name: 'Moon Pearl',
    type: ITEM_TYPES.KEY,
    color: '#e8eef8'
  },

  // ============================================================================
  // ARMOR
  // ============================================================================
  // Each armor has a distinct mechanical identity expressed through:
  //   defense        flat damage reduction (min 1 damage always dealt)
  //   meleeResist    0–1  fraction of melee damage absorbed before defense
  //   bulletResist   0–1  chance to completely block a projectile
  //   dodgeChance    0–1  chance to fully evade any hit
  //   blockChance    0–1  chance to fully block a bullet (and melee too, if blockMelee)
  //   blockMelee     bool blockChance also rolls against melee hits, not just bullets
  //   deflectCharge  bool Guard: a charging enemy's ram does no damage and stuns the charger
  //   parryMechanic  {}   Guard: the enemy parryMechanic shape (enemies.js / ParryMechanic.js) —
  //                       windup → active window → cooldown, opened by a chasing enemy in reach;
  //                       parryArcDegrees is measured around the player's facing
  //   burnResist     0–1  fraction of burn DoT absorbed (stacks with fireImmune)
  //   reflectDamage  0–1  fraction of taken damage reflected to attacker
  //   massBonus      +N   added to base mass=1; higher = less knockback received
  //   rollCooldownMult    multiplier to dodge cooldown (< 1 faster, > 1 slower)
  //   extraIframes   +s   extra invulnerability seconds granted after dodge roll
  //   speedBoost / speedPenalty  movement speed modifiers
  //   flavor         ARMOR_FLAVORS.x  Armor Flavor — word floated on equip (see ARMOR_FLAVORS)
  //   splinterChance 0–1  Splinter: chance a landed melee hit destroys the armor (bone)
  //   punchDamage    N    the Punch's damage while worn (base 1; PunchSystem)
  //   punchKnockback px/s the Punch's knockback while worn (base 200; PunchSystem)

  // ── Tier 1: common drops / basic crafts ───────────────────────────────────
  '𐤀': {
    rarity: 'common',
    char: '𐤀', name: 'Fur Vest', type: ITEM_TYPES.ARMOR,
    flavor: ARMOR_FLAVORS.fur,
    defense: 1,
    speedBoost: 0.1,        // light — slight movement bonus
    rollCooldownMult: 0.9, // fast dodge recharge; rolls feel snappy
    spellDescription: 'SIMPLE AND NIMBLE.',
    color: '#8b4513'
  },
  '𐤅': {
    rarity: 'uncommon',
    char: '𐤅', name: 'Stitched Vest', type: ITEM_TYPES.ARMOR,
    flavor: ARMOR_FLAVORS.fur,
    defense: 2,
    speedBoost: 0.05,
    rollCooldownMult: 0.95,
    extraIframes: 0.1,      // tighter stitching trains the roll timing
    spellDescription: 'REFINED AGILITY.',
    color: '#aa6633'
  },
  '𐤌': {
    rarity: 'uncommon',
    char: '𐤌', name: 'Slime Suit', type: ITEM_TYPES.ARMOR,
    defense: 1,
    slimeImmune: true,
    meleeResist: 0.2,       // goo coating absorbs blunt and blade impacts
    burnResist: 0.5,        // wet slime suppresses fire damage
    drownRateMult: 2,       // the soaked suit drags its wearer under: deep water drowns twice as fast
    spellDescription: 'SLIPPERY AND MOIST.',
    color: '#00ff00'
  },
  '𐤎': {
    rarity: 'rare',
    char: '𐤎', name: 'Reinforced Slime Suit', type: ITEM_TYPES.ARMOR,
    defense: 2,
    slimeImmune: true,
    meleeResist: 0.3,
    burnResist: 0.7,
    drownRateMult: 2,
    spellDescription: 'EMBRACE WETNESS.',
    color: '#44ff44'
  },
  '𐤔': {
    rarity: 'uncommon',
    char: '𐤔', name: 'Bone Armor', type: ITEM_TYPES.ARMOR,
    splinterChance: 0.12,   // a landed melee hit may Splinter it (destroyed)
    flavor: ARMOR_FLAVORS.bone,
    defense: 2,
    meleeResist: 0.25,      // bone plates deflect strikes
    massBonus: 1.0,         // heavier — noticeably less knockback
    rollCooldownMult: 1.4, // rigid and bulky; dodge recharge is slower
    spellDescription: 'STURDY, BUT SLOW.',
    color: '#cccccc'
  },
  '𐤊': {
    rarity: 'rare',
    char: '𐤊', name: 'Padded Bone Armor', type: ITEM_TYPES.ARMOR,
    splinterChance: 0.06,   // padding halves the Splinter chance
    flavor: ARMOR_FLAVORS.bone,
    defense: 3,
    meleeResist: 0.3,
    massBonus: 1.5,
    rollCooldownMult: 1.5,
    spellDescription: 'NOT EASILY MOVED.',
    color: '#ddddcc'
  },

  // ── Tier 2: craftable mid-game ────────────────────────────────────────────
  '𐤂': {
    rarity: 'uncommon',
    char: '𐤂', name: 'Leather Armor', type: ITEM_TYPES.ARMOR,
    flavor: ARMOR_FLAVORS.fur,
    defense: 1,
    speedBoost: 0.2,        // lightest proper armor
    rollCooldownMult: 0.8, // fastest dodge recharge of any armor
    extraIframes: 0.15,     // trained roll technique extends protection window
    dodgeChance: 0.08,      // physical evasion — lower than Robe's magic dodge
    spellDescription: 'TUCK AND ROLL.',
    color: '#8b6914'
  },
  '𐤖': {
    rarity: 'uncommon',
    char: '𐤖', name: 'Bloom Mantle', type: ITEM_TYPES.ARMOR,
    defense: 1,
    speedBoost: 0.1,        // light woven fur + pollen
    smokeOnHit: true,       // taking a hit bursts a pollen smoke screen that blocks enemy sight lines
    spellDescription: 'POLLEN SCREEN.',
    color: '#ffe566'
  },
  '⛓': {
    rarity: 'uncommon',
    char: '⛓', name: 'Chain Mail', type: ITEM_TYPES.ARMOR,
    flavor: ARMOR_FLAVORS.block,
    defense: 2,
    bulletResist: 0.3,      // interlocked rings shed projectiles
    massBonus: 2.0,         // heavy metal — excellent knockback resistance
    rollCooldownMult: 1.65,  // rolling in chain mail is a commitment
    spellDescription: 'ARROW PROTECTION.',
    color: '#aaaaaa'
  },
  'S': {
    rarity: 'uncommon',
    char: 'S', name: 'Shield', type: ITEM_TYPES.ARMOR,
    flavor: ARMOR_FLAVORS.block,
    defense: 1,
    blockChance: 0.4,       // chance to fully negate a bullet — bullets only
    spellDescription: 'CATCHES ARROWS.',
    color: '#aaddff'
  },
  'U': {
    rarity: 'rare',
    char: 'U', name: 'Tower Shield', type: ITEM_TYPES.ARMOR,
    flavor: ARMOR_FLAVORS.block,
    defense: 2,
    blockChance: 0.3,       // lower per-hit chance, but covers melee too
    blockMelee: true,
    deflectCharge: true,    // a charging enemy's ram glances off and stuns it
    spellDescription: 'NOTHING GETS THROUGH.',
    color: '#8888ff'
  },
  '◍': {
    rarity: 'uncommon',
    char: '◍', name: 'Buckler', type: ITEM_TYPES.ARMOR,
    flavor: ARMOR_FLAVORS.block,
    defense: 1,
    speedBoost: 0.05,       // small and light — barely slows the arm
    parryMechanic: {        // same mechanic and numbers as the Duelist's parry
      enabled: true,
      parryArcDegrees: 100,
      parryDuration: 0.45,
      parryCooldown: 2.0,
      parryWindup: 0.25,
      reflectDamage: true,
      counterAttack: false, // enemy-only: a counter swing needs an AI to throw it
      parryColor: '#ccaa77',
    },
    spellDescription: 'FACE THE BLOW.',
    color: '#ccaa77'
  },
  '𐤄': {
    rarity: 'uncommon',
    char: '𐤄', name: 'Robe', type: ITEM_TYPES.ARMOR,
    armorClass: 'robe',
    defense: 1,
    dodgeChance: 0.1,     
    fireImmune: true,
    freezeImmune: true,
    rollCooldownMult: 0.95,  // floaty — decent recharge
    extraIframes: 0.35,     // magical ward extends post-roll protection
    spellDescription: 'LUCK IS ARMOR.',
    color: '#9370db'
  },
  '𐤆': {
    rarity: 'rare',
    char: '𐤆', name: 'Warplate', type: ITEM_TYPES.ARMOR,
    flavor: ARMOR_FLAVORS.metal,
    defense: 4,
    bulletResist: 0.5,
    meleeResist: 0.3,       // thick plate absorbs all physical damage types
    massBonus: 3.0,         // near-immovable; knockback barely registers
    speedPenalty: 0.2,
    rollCooldownMult: 1.95,  // dodging in full plate is nearly impossible
    spellDescription: 'A WALKING WALL.',
    color: '#4a4a4a'
  },

  // ── Tier 3: exotic / late-game ────────────────────────────────────────────
  '𐤏': {
    rarity: 'rare',
    char: '𐤏', name: 'Ninja Garb', type: ITEM_TYPES.ARMOR,
    defense: 2,
    poisonImmune: true,
    dodgeChance: 0.15,
    rollCooldownMult: 0.65,  // fastest dodge recharge in the game — ninja specialty
    extraIframes: 0.3,      // extended post-roll window for precise counters
    spellDescription: 'MOVE IN SHADOW.',
    color: '#2f2f2f'
  },
  '𐤉': {
    rarity: 'rare',
    char: '𐤉', name: 'Ember Cloak', type: ITEM_TYPES.ARMOR,
    defense: 3,
    fireImmune: true,
    burnResist: 1.0,        // no burn DoT can penetrate the cloak
    reflectDamage: 0.3,     // residual heat radiates back to attackers
    extraIframes: 0.15,     // cloak flares briefly after each hit
    spellDescription: 'RETURNS PAIN.',
    color: '#ff4500'
  },
  '𐤍': {
    rarity: 'rare',
    char: '𐤍', name: 'Ice Plate', type: ITEM_TYPES.ARMOR,
    defense: 4,
    freezeImmune: true,     // the wearer is never Frozen by a freeze pip
    freezeDamageCap: 1,     // freeze hits still land, for 1 damage at most
    slowEnemies: true,      // cold radiates outward, chilling nearby enemies
    meleeResist: 0.25,      // thick frozen plates absorb strikes
    massBonus: 2.5,
    rollCooldownMult: 1.75,  // frozen bulk — slow to recover between rolls
    spellDescription: 'ICY TO TOUCH.',
    color: '#87ceeb',
    // Share of enemy drops rolled as this item that actually drop it; the rest
    // become an ingredient instead (generateEnemyDrops). It is the only armor
    // in the ice pool, so every armor roll from a pure-ice enemy landed on it.
    dropKeep: 0.5
  },
  '𐤓': {
    rarity: 'epic',
    char: '𐤓', name: 'Dragon Scale Armor', type: ITEM_TYPES.ARMOR,
    defense: 5,
    bulletResist: 0.25,     // scales shed projectiles
    meleeResist: 0.3,       // overlapping scales deflect strikes
    burnResist: 0.8,        // dragon scales resist fire by nature
    massBonus: 2.0,
    rollCooldownMult: 1.45,
    spellDescription: 'ELEMENTAL RESISTANCE.',
    color: '#ff00ff'
  },
  // Dragon Gauntlets (Scale + Scale, Dragon Forge): scaled fists in place of
  // body armor. Light defense; the worth is the Punch — with empty hands or a
  // spent weapon it hits for punchDamage and knocks back by punchKnockback
  // (PunchSystem reads both off the equipped armor).
  '𐤕': {
    rarity: 'epic',
    char: '𐤕', name: 'Dragon Gauntlets', type: ITEM_TYPES.ARMOR,
    defense: 2,
    punchDamage: 4,
    punchKnockback: 280,
    spellDescription: 'THE BARE HAND STRIKES TRUE.',
    color: '#ff00ff'
  },

  // ── Infused robes: Robe + elemental gemstone ──────────────────────────────
  // Pulse triggers on dodge roll, once per room — not a passive timer.
  '𐤇': {
    rarity: 'epic',
    char: '𐤇', name: 'Frost Robe', type: ITEM_TYPES.ARMOR,
    armorClass: 'robe',
    defense: 1,
    dodgeChance: 0.18,
    fireImmune: true,
    freezeImmune: true,
    rollCooldownMult: 0.9,
    extraIframes: 0.35,
    particleAura: 'frost',        // ambient ice crystal particles
    rollPulse: 'freeze',          // dodge roll pulses freeze in radius (once per room)
    rollPulseDuration: 5.5,
    rollPulseRadius: 3,           // cells
    spellDescription: 'THE COLD IS ARMOR.',
    color: '#88ddff'
  },
  '𐤋': {
    rarity: 'epic',
    char: '𐤋', name: 'Flame Robe', type: ITEM_TYPES.ARMOR,
    armorClass: 'robe',
    defense: 1,
    dodgeChance: 0.18,
    fireImmune: true,
    freezeImmune: true,
    rollCooldownMult: 0.9,
    extraIframes: 0.35,
    particleAura: 'flame',        // rising ember particles
    rollPulse: 'burn',            // dodge roll ignites enemies in radius (once per room)
    rollPulseDuration: 4.0,
    rollPulseRadius: 3,
    spellDescription: 'FIRE FEARS NOTHING.',
    color: '#ff6600'
  },
  '𐤈': {
    rarity: 'epic',
    char: '𐤈', name: 'Storm Robe', type: ITEM_TYPES.ARMOR,
    armorClass: 'robe',
    defense: 1,
    dodgeChance: 0.18,
    fireImmune: true,
    freezeImmune: true,
    rollCooldownMult: 0.9,
    extraIframes: 0.35,
    particleAura: 'shock',        // crackling electric spark particles
    rollPulse: 'stun',            // dodge roll discharges stun in radius (once per room)
    rollPulseDuration: 3.0,
    rollPulseRadius: 3,
    spellDescription: 'STATIC IS KARMA.',
    color: '#88ffff'
  },
  '𐤐': {
    rarity: 'epic',
    char: '𐤐', name: 'Emerald Robe', type: ITEM_TYPES.ARMOR,
    armorClass: 'robe',
    defense: 1,
    dodgeChance: 0.18,
    freezeImmune: true,
    rollCooldownMult: 0.9,
    extraIframes: 0.35,
    particleAura: 'nature',       // soft green wisps
    gooConsume: true,             // goo pickups heal 1HP instead of going to inventory
    spellDescription: 'THE SWAMP GIVES BACK.',
    color: '#44cc44'
  },
  '𐤁': {
    rarity: 'epic',
    char: '𐤁', name: 'Blood Robe', type: ITEM_TYPES.ARMOR,
    armorClass: 'robe',
    defense: 1,
    dodgeChance: 0.18,
    fireImmune: true,
    rollCooldownMult: 0.9,
    extraIframes: 0.35,
    particleAura: 'blood',        // dark crimson droplets
    bladeKillHeal: true,          // heal 1HP when a blade kills an enemy
    spellDescription: 'BLADES REPAY.',
    color: '#cc2222'
  },
  '𐤃': {
    rarity: 'epic',
    char: '𐤃', name: 'Shadow Robe', type: ITEM_TYPES.ARMOR,
    armorClass: 'robe',
    defense: 1,
    dodgeChance: 0.25,
    rollCooldownMult: 0.8,
    extraIframes: 0.35,
    particleAura: 'shadow',       // dark drifting specks
    batTransform: true,           // dodge roll becomes rapid bat-form dash
    spellDescription: 'BECOME THE DARK.',
    color: '#555577'
  },

  '⊛': {
    rarity: 'rare',
    char: '⊛', name: 'Whirlwind Cape', type: ITEM_TYPES.ARMOR,
    defense: 1,
    rollCooldownMult: 0.85,
    whirlwindCape: true,   // dodge roll becomes a spinning attack that dizzies nearby enemies
    spellDescription: 'SPIN. DISRUPT. SURVIVE.',
    color: '#77ddff'
  },

  '⚷': {
    rarity: 'rare',
    char: '⚷', name: 'Flippers', type: ITEM_TYPES.ARMOR,
    defense: 1,
    deepWaterImmune: true, // never wet, never drowns, no extra deep-water slow, dodge roll works (matches frog form); found under an Ocean room's Push Rock; unique, so only one is held at a time
    spellDescription: 'THE DEEP HOLDS NO CLAIM.',
    color: '#3399cc'
  },

  // ── Moss Cloak: stealth bush transform ────────────────────────────────────
  // After a dodge roll ends, the player becomes "armed". Staying still (no WASD)
  // activates the cloak: player renders as a bush `%`, and enemies that haven't
  // already aggro'd cannot detect the player at any range. Moving cancels it.
  'ᐤ': {
    rarity: 'uncommon',
    char: 'ᐤ', name: 'Fur Cloak', type: ITEM_TYPES.ARMOR,
    flavor: ARMOR_FLAVORS.fur,
    defense: 1,
    dodgeChance: 0.25,      // loose fur — blows slide off
    spellDescription: 'SLIPS THE BLOW.',
    color: '#8b6914'
  },
  '𐤒': {
    rarity: 'uncommon',
    char: '𐤒', name: 'Moss Cloak', type: ITEM_TYPES.ARMOR,
    defense: 1,
    mossCloak: true,
    spellDescription: 'STILL AS A BUSH.',
    color: '#5a8a3a'
  },

  // ── Spectacles: cipher decoder, no defense ────────────────────────────────
  // Occupies the armor slot. While equipped, text in the field (what the
  // hero sees: exit letters, maze covers, Spell Signs, words on the ground)
  // flips both ways: Greek decodes to Latin, Latin encodes to Greek. Menus,
  // the inventory and other UI never translate. Trades all physical
  // protection for cipher decoding.
  '⊙': {
    rarity: 'epic',
    char: '⊙', name: 'Spectacles', type: ITEM_TYPES.ARMOR,
    defense: 0,
    spectacles: true,
    spellDescription: 'SEE THE WORLD RELABELED.',
    color: '#ddccff'
  },

  // ============================================================================
  // CONSUMABLES
  // ============================================================================

  // ── Heal ──────────────────────────────────────────────────────────────────
  '🜄': {
    rarity: 'common',
    char: '🜄', name: 'Base Potion', type: ITEM_TYPES.CONSUMABLE, bottle: true,
    effect: 'heal', amount: 1, oneShot: true,
    autoTriggerHP: 0.12, color: '#3355ff',
    leavesBottle: true,
    // Share of enemy drops rolled as this item that actually drop it; the rest
    // become an ingredient instead (generateEnemyDrops). It sits in the common
    // consumable pool of most affinities and was offered too often.
    dropKeep: 0.7
  },
  'H': {
    rarity: 'uncommon',
    char: 'H',
    name: 'Health Potion',
    type: ITEM_TYPES.CONSUMABLE, bottle: true,
    effect: 'heal',
    amount: 3,
    oneShot: true,
    autoTriggerHP: 0.12,  // Only trigger at red blinking state (HP <= 3)
    color: '#3355ff',
    leavesBottle: true
  },
  'ᒧ': {
    rarity: 'uncommon',
    char: 'ᒧ',
    name: 'Meat Jerky',
    type: ITEM_TYPES.CONSUMABLE,
    effect: 'heal',
    amount: 2,
    eatSpeedSeconds: EAT_SPEED_SECONDS,
    oneShot: true,
    stackable: true, // shares one quick slot by count — see InventorySystem.mergeStackableConsumable
    autoTriggerHP: 0.18,
    color: '#aa4422'
  },
  // Cooked Clam: a lit fireplace bakes a raw Clam (FireplaceSystem FIRE_BAKES).
  // Eaten for +1 HP, like Forest Berry; raw Clams are never eaten.
  '⌓': {
    rarity: 'uncommon',
    char: '⌓',
    name: 'Cooked Clam',
    type: ITEM_TYPES.CONSUMABLE,
    effect: 'heal',
    amount: 1,
    eatSpeedSeconds: EAT_SPEED_SECONDS,
    oneShot: true,
    stackable: true, // shares one quick slot by count — see InventorySystem.mergeStackableConsumable
    color: '#e8d8c0'
  },
  // Cooked Fish: a lit fireplace bakes a Fish (FireplaceSystem commitSelection).
  // Eaten for +3 HP and stacks; a raw Fish is carried, never eaten.
  '⍟': {
    rarity: 'uncommon',
    char: '⍟',
    name: 'Cooked Fish',
    type: ITEM_TYPES.CONSUMABLE,
    effect: 'heal',
    amount: 3,
    eatSpeedSeconds: EAT_SPEED_SECONDS,
    oneShot: true,
    stackable: true, // shares one quick slot by count — see InventorySystem.mergeStackableConsumable
    color: '#f0b080'
  },
  // Granted by every fish-type catch (all zones except Fountain) via SPACE
  // pickup — see FishingSystem.trySpacePickup / fishingTables.js's
  // directPickupItem. Cutting a fish with a blade opens its table drops instead.
  // No effect yet — carried like a Stick Bundle until a use is designed.
  '∝': {
    rarity: 'common',
    char: '∝',
    name: 'Fish',
    type: ITEM_TYPES.CONSUMABLE,
    oneShot: true,
    stackable: true, // shares one quick slot by count — see InventorySystem.mergeStackableConsumable
    color: '#7ec8e3'
  },
  // A Fish caught in an armed Empty Bottle (InteractionSystem.tryBottleFish).
  // Like the Fairy in a Bottle it lives in the Bottles store. No effect yet.
  '⍾': {
    rarity: 'uncommon',
    char: '⍾',
    name: 'Fish in a Bottle',
    type: ITEM_TYPES.CONSUMABLE, bottle: true,
    oneShot: true,
    color: '#7ec8e3'
  },
  // Dropped by cutting a Red Zone Ember Bush. Unicode/CONSUMABLE
  // (not the letter/digit ingredient tier) because it needs full consumable
  // behavior: passive torch-light while equipped+unspent (fireBerryLight,
  // see InventorySystem.applyEquipmentEffectsToPlayer) plus a manual-only
  // heal-and-consume. autoTriggerHP: 0 disables the emergency auto-trigger
  // entirely — manual SPACE-consume still bypasses the threshold check.
  '❋': {
    rarity: 'uncommon',
    char: '❋',
    name: 'Fire Berry',
    type: ITEM_TYPES.CONSUMABLE,
    effect: 'heal',
    amount: 1,
    eatSpeedSeconds: EAT_SPEED_SECONDS,
    oneShot: true,
    autoTriggerHP: 0,
    fireBerryLight: true,
    color: '#ff6633'
  },
  'z': {
    rarity: 'rare',
    char: 'z', name: 'Mending Brew', type: ITEM_TYPES.CONSUMABLE, bottle: true,
    effect: 'regen', permanentUntilRoomExit: true, regenAmount: 1, regenInterval: 1.0, oneShot: true,
    autoTriggerHP: 0.30, color: '#3355ff',
    leavesBottle: true
  },
  // Bandage (Cloth + Herb): the Mending Brew's regen without a potion base,
  // ticking at half its rate. 3 HP over 5 seconds against the Brew's 6.
  '✚': {
    rarity: 'uncommon',
    char: '✚',
    name: 'Bandage',
    type: ITEM_TYPES.CONSUMABLE,
    effect: 'regen',
    duration: 5,
    regenAmount: 1,
    regenInterval: 2.0,
    oneShot: true,
    stackable: true, // shares one quick slot by count — see InventorySystem.mergeStackableConsumable
    autoTriggerHP: 0.30,
    color: '#f0e6d2'
  },
  // Hearts — slot-holding passives, never fired. maxHpBonus raises max HP
  // (not current HP) while equipped (EquipmentEffectsSystem). breaksOnDeath:
  // the heart shatters the moment HP hits 0, whether or not a death save
  // then catches the player (ConsumableSlotBreaks.breakOnDeathPassives).
  '♥': {
    rarity: 'uncommon',
    char: '♥',
    name: 'Heart',
    type: ITEM_TYPES.CONSUMABLE,
    passive: true,
    maxHpBonus: 2,
    breaksOnDeath: true,
    color: '#ff0000'
  },
  // Heart + Scale (recipes.js).
  '♦': {
    rarity: 'epic',
    char: '♦',
    name: 'Dragon Heart',
    type: ITEM_TYPES.CONSUMABLE,
    passive: true,
    maxHpBonus: 5,
    breaksOnDeath: true,
    color: '#ff00ff'
  },

  // ── Buffs ─────────────────────────────────────────────────────────────────
  'q': {
    rarity: 'uncommon',
    char: 'q', name: 'Haste Draught', type: ITEM_TYPES.CONSUMABLE, bottle: true,
    effect: 'speed', permanentUntilRoomExit: true, oneShot: true,
    autoTriggerHP: 0.24, color: '#3355ff',
    leavesBottle: true
  },
  'x': {
    rarity: 'uncommon',
    char: 'x', name: 'Stone Skin', type: ITEM_TYPES.CONSUMABLE, bottle: true,
    effect: 'stoneskin', permanentUntilRoomExit: true, duration: 10, oneShot: true,
    autoTrigger: { criticalHP: 0.20 },
    color: '#3355ff',
    leavesBottle: true
  },
  'u': {
    rarity: 'uncommon',
    char: 'u', name: 'Battle Elixir', type: ITEM_TYPES.CONSUMABLE, bottle: true,
    effect: 'damageBuff', permanentUntilRoomExit: true, damageBonus: 2, oneShot: true,
    speedSeconds: 8,
    manualOnly: true, color: '#3355ff',
    leavesBottle: true
  },
  // Fire Essence + Scale (recipes.js, either order): a passive consumable.
  // While equipped it calls up the Echo, the player's twin, which fires every
  // mirrorable weapon a second time. A hit breaks it until the next REST
  // (DragonSpiritSystem).
  'ᛝ': {
    rarity: 'epic',
    char: 'ᛝ', name: 'Dragon Spirit', type: ITEM_TYPES.CONSUMABLE,
    passive: true, dragonSpirit: true, color: '#ff4488'
  },
  // Empty Bottle + Goo (recipes.js): a passive consumable. While equipped,
  // what each Sunken Glint hides shows through the water, darkened, and only
  // then can SPACE bring it up (SunkenGlintSystem).
  '⚇': {
    rarity: 'rare',
    char: '⚇', name: 'Goggles', type: ITEM_TYPES.CONSUMABLE,
    passive: true, goggles: true, color: '#88ddee'
  },
  '★': {
    rarity: 'uncommon',
    char: '★',
    name: 'Lucky Coin',
    type: ITEM_TYPES.CONSUMABLE,
    effect: 'luck',
    passive: true,        // Bonuses apply while equipped; never auto-fires or oneShots
    luckPassive: true,    // InventorySystem reads this to set player.luckActive
    critChance: 0.10,     // 10% chance to crit (1.5× damage) on player→enemy hits
    dodgeBonus: 0.10,     // Adds 10% dodge as a separate roll from armor dodgeChance
    color: '#ffff00'
  },
  '¤': {
    rarity: 'rare',
    char: '¤',
    name: 'Infused Coin',
    type: ITEM_TYPES.CONSUMABLE,
    effect: 'wellOffering',  // Consumed by WellSystem when tossed into a W-room well
    color: '#ffcc66'
  },
  '¶': {
    rarity: 'uncommon',
    char: '¶',
    name: 'Field Guide',
    type: ITEM_TYPES.CONSUMABLE,
    passive: true,
    fieldGuide: true,     // FieldGuideHpLabel reads this: enemy HP shown above each enemy while equipped
    color: '#f0ead6'
  },
  '⊚': {
    rarity: 'rare',
    char: '⊚',
    name: 'Frog Coin',
    type: ITEM_TYPES.CONSUMABLE,
    passive: true,
    damageBonus: 1,           // +1 damage to all attacks per equipped coin (they stack)...
    requiresWet: true,        // ...and only while the player is wet
    color: '#44bb44'
  },
  '🜛': {
    rarity: 'rare',
    char: '🜛',
    name: 'Mana Potion',
    type: ITEM_TYPES.CONSUMABLE, bottle: true,
    effect: 'manaSlot',   // Grants a temporary mana slot (no true slot required)
    oneShot: true,
    manualOnly: true,     // checkTriggerCondition's manaSlot case has no HP/proximity
                           // gate, so without this it auto-fires the frame after
                           // equip instead of waiting for select+SPACE (bug-inbox)
    duration: 30,
    color: '#8866ff'
  },
  'ᑕ': {
    rarity: 'uncommon',
    char: 'ᑕ',
    name: 'Tooth Necklace',
    type: ITEM_TYPES.CONSUMABLE,
    effect: 'crit',
    passive: true,
    critBonus: 0.05,      // +5% crit chance while equipped, added on top of Lucky Coin's
    color: '#ffffff'
  },
  // Gem Necklaces — String + an elemental gemstone (recipes.js). A very minor
  // passive affinity: each shaves a flat 1 off every hit of its element
  // (PlayerDamageSystem, after defense; the 1-damage floor still holds).
  // Same gem→element pairing as TREASURE_OFFERINGS / the gem whips and robes.
  // The Emerald is the exception: poison ticks are 1 damage, so a flat cut
  // could never land under the floor. It shortens poison instead, and eases
  // the goo slow (EquipmentEffectsSystem → StatusEffectSystem).
  'ᑌ': {
    rarity: 'rare',
    char: 'ᑌ', name: 'Ruby Necklace', type: ITEM_TYPES.CONSUMABLE,
    passive: true, elementReduction: { burn: 1 }, color: '#ff2244'
  },
  'ᑗ': {
    rarity: 'rare',
    char: 'ᑗ', name: 'Sapphire Necklace', type: ITEM_TYPES.CONSUMABLE,
    passive: true, elementReduction: { freeze: 1 }, color: '#2244ff'
  },
  'ᑘ': {
    rarity: 'rare',
    char: 'ᑘ', name: 'Topaz Necklace', type: ITEM_TYPES.CONSUMABLE,
    passive: true, elementReduction: { electric: 1 }, color: '#ffcc00'
  },
  'ᑙ': {
    rarity: 'rare',
    char: 'ᑙ', name: 'Emerald Necklace', type: ITEM_TYPES.CONSUMABLE,
    passive: true, poisonResist: 0.5, slimeResist: 0.5, color: '#00cc44'
  },
  // Rainbow Necklace — all four Gem Necklaces in one. No recipe: the Jeweler
  // strings it from Ruby + Sapphire + Topaz + Emerald + 3 coins
  // (data/jewelerWares.js). Its effects are exactly the union of the four
  // above; EquipmentEffectsSystem already sums elementReduction and
  // max-merges the resists, so it needs nothing of its own.
  'ᑚ': {
    rarity: 'epic',
    char: 'ᑚ', name: 'Rainbow Necklace', type: ITEM_TYPES.CONSUMABLE,
    passive: true, elementReduction: { burn: 1, freeze: 1, electric: 1 },
    poisonResist: 0.5, slimeResist: 0.5, color: '#ff88ff'
  },

  // ── Movement ──────────────────────────────────────────────────────────────
  // Wings — Wing + Wing. A slot-holding passive: the first damage taken in each
  // room is dodged outright (PlayerDamageSystem spends it, WingsSystem says the
  // word).
  '∞': {
    rarity: 'uncommon',
    char: '∞',
    name: 'Wings',
    type: ITEM_TYPES.CONSUMABLE,
    passive: true,
    roomDodge: true,
    passiveIndicator: 'FLUTTER',
    color: '#00ffff'
  },
  // Boots — Fur + Fur. A slot-holding passive: most of the unarmed sprint
  // speed while equipped, even with a weapon out (EquipmentEffectsSystem reads
  // passiveSprint). Also the base the other boots are crafted from (recipes.js).
  'ꙍ': {
    rarity: 'common',
    char: 'ꙍ',
    name: 'Boots',
    type: ITEM_TYPES.CONSUMABLE,
    passive: true,
    // One pair of boots at a time — Boots, Floating Boots and Rubber Boots
    // share an Exclusive Group (InventorySystem.conflictingConsumableSlot).
    exclusiveGroup: 'boots',
    // Armed move-speed multiplier. Unarmed sprint is 1.5x; Boots alone get
    // most of the way, and a Fur Vest's 1.1x on top makes ~1.5x (1.36 × 1.1).
    passiveSprint: 1.36,
    color: '#8b6914'
  },
  // Floating Boots — Boots + Wings. A slot-holding passive, never thrown: the
  // wearer floats over water, lava and mud automatically, and floatCharge
  // (seconds) drains only while there is liquid underfoot. Spent, the Wings'
  // lift is gone and the slot holds the plain Boots they were crafted from
  // (spentChar). FloatingBootsSystem owns the drain.
  'ѡ': {
    rarity: 'rare',
    char: 'ѡ',
    name: 'Floating Boots',
    type: ITEM_TYPES.CONSUMABLE,
    passive: true,
    exclusiveGroup: 'boots',
    floatCharge: 25,
    spentChar: 'ꙍ',
    color: '#ffaa44'
  },
  // Rubber Boots — Goo + Boots. A slot-holding passive, never thrown or used
  // up: while worn, the player is immune to water's elemental effects
  // (waterImmune: no wet status, no poisoned-water contact) and insulated from
  // every electric source (electricImmune: electrified water or slime, wires,
  // lightning, conduction, electric enemies' attacks — PlayerDamageSystem
  // refuses the hit and StatusEffectSystem the zap). EquipmentEffectsSystem
  // projects both onto the player.
  'ѽ': {
    rarity: 'uncommon',
    char: 'ѽ',
    name: 'Rubber Boots',
    type: ITEM_TYPES.CONSUMABLE,
    passive: true,
    exclusiveGroup: 'boots',
    waterImmune: true,
    electricImmune: true,
    color: '#ffdd44'
  },

  // ── Defensive ─────────────────────────────────────────────────────────────
  '■': {
    rarity: 'uncommon',
    char: '■',
    name: 'Metal Block',
    type: ITEM_TYPES.CONSUMABLE,
    effect: 'block',
    cooldown: 15, // Reusable with 15s cooldown
    autoTriggerHP: 0.30,
    color: '#888888'
  },
  '𐤑': {
    rarity: 'uncommon',
    char: '𐤑',
    name: 'Smoke Bomb',
    type: ITEM_TYPES.CONSUMABLE,
    effect: 'invuln',
    duration: 3.5, // 3.5 seconds of invulnerability
    cooldown: 25, // Reusable with 25s cooldown (powerful)
    color: '#aaaaaa'
  },

  // ── Throwables ────────────────────────────────────────────────────────────
  'y': {
    rarity: 'common',
    char: 'y', name: 'Firecracker', type: ITEM_TYPES.CONSUMABLE,
    effect: 'firecracker', radius: 64, oneShot: true, manualOnly: true, stackable: true, color: '#ff8800'
  },
  '⊗': {
    rarity: 'uncommon',
    char: '⊗',
    name: 'Bomb',
    type: ITEM_TYPES.CONSUMABLE,
    effect: 'explode',
    damage: 5,
    radius: 40,
    oneShot: true, // Consumed permanently
    manualOnly: true,
    color: '#ff0000'
  },
  // Water Balloon — thrown like a Bomb, same burst (radius × 2). No blast:
  // everything in the burst gets wet (burn put out), and slimes (wetDot)
  // take `slimeDamage` on top (ConsumableWindupEffects 'waterBalloon').
  '◒': {
    rarity: 'uncommon',
    char: '◒',
    name: 'Water Balloon',
    type: ITEM_TYPES.CONSUMABLE,
    effect: 'waterBalloon',
    radius: 40,
    slimeDamage: 2,
    oneShot: true,
    manualOnly: true,
    stackable: true,
    color: '#66aaff'
  },
  // Bomb Bag — earned in the dungeon's Bomb Trial. Throws Bombs (⊗): one free
  // per room, then the Bombs in the consumable list. Never spent itself; all
  // throw logic lives in BombBagSystem (no `effect` — it has none of its own).
  '⊟': {
    rarity: 'rare',
    char: '⊟',
    name: 'Bomb Bag',
    type: ITEM_TYPES.CONSUMABLE,
    bombBag: true,
    manualOnly: true,
    color: '#b5835a'
  },
  '☠': {
    rarity: 'rare',
    char: '☠',
    name: 'Cursed Skull',
    type: ITEM_TYPES.CONSUMABLE,
    effect: 'curse',
    damage: 10,
    radius: 60,
    oneShot: true, // Powerful one-time nuke
    manualOnly: true,
    color: '#ffffff'
  },
  '⊷': {
    rarity: 'uncommon',
    char: '⊷',
    name: 'Cursed Belt',
    type: ITEM_TYPES.CONSUMABLE,
    passive: true,
    depthStepMultiplier: 2,   // CursedRunSystem.depthStep: each exit advances zone depth by 2 (capped)
    color: '#aa66aa'
  },
  '¢': {
    rarity: 'uncommon',
    char: '¢',
    name: 'Cursed Coin',
    type: ITEM_TYPES.CONSUMABLE,
    passive: true,
    dropRateMultiplier: 2,    // CursedRunSystem.dropRateMultiplier: kills drop Coins and Gemstones twice as often
    passiveIndicator: 'TWOFOLD',
    color: '#aa66aa'
  },
  '∫': {
    rarity: 'uncommon',
    char: '∫',
    name: 'Cursed Recipe',
    type: ITEM_TYPES.SCROLL,  // dropped by undead on a Cursed Run (CursedRunSystem.rollScrollDrop)
    color: '#aa66aa'
  },
  'ᐧ': {
    rarity: 'uncommon',
    char: 'ᐧ',
    name: 'Bone Dust',
    type: ITEM_TYPES.CONSUMABLE,
    effect: 'panic_blind',
    oneShot: true,
    radius: 96,
    duration: 4.0,
    autoTrigger: {
      criticalHP: 0.12
    },
    color: '#cccccc'
  },
  // Poison Jar: thrown like the Jolt Jar (Unstable Potion + Slurry). Where it
  // lands it poisons every enemy in its radius and turns any water there —
  // the Alchemy Lab trough too — into Poisoned Water. The only thing that
  // poisons water: weapons, oils and enemy poison don't.
  '⊍': {
    rarity: 'uncommon',
    char: '⊍',
    name: 'Poison Jar',
    type: ITEM_TYPES.CONSUMABLE,
    effect: 'poison',
    radius: 64,
    cooldown: 10, // Reusable with 10s cooldown
    manualOnly: true,
    color: '#44ff44'
  },
  'J': {
    rarity: 'rare',
    char: 'J',
    name: 'Jolt Jar',
    type: ITEM_TYPES.CONSUMABLE,
    effect: 'jolt',
    radius: 80,   // Large AoE at impact (was room-wide)
    damage: 4,
    cooldown: 15, // Reusable with 15s cooldown
    manualOnly: true,
    color: '#ffff00'
  },
  // Loose Sea Urchin — broken off a charged urchin on the yellow Ocean's
  // beach (OceanSystem). It keeps the storm's charge: the next hit the
  // player survives sets it off, stunning every enemy close by, and it is
  // spent (ConsumableWindupEffects 'urchinShock').
  'V': {
    rarity: 'uncommon',
    char: 'V',
    name: 'Sea Urchin',
    type: ITEM_TYPES.CONSUMABLE,
    effect: 'urchinShock',
    radius: 56,
    damage: 2,
    stun: 2,
    oneShot: true,
    stackable: true, // shares one quick slot by count — see InventorySystem.mergeStackableConsumable
    color: '#b88ad8'
  },
  'v': {
    rarity: 'uncommon',
    char: 'v',
    name: 'Steam Vial',
    type: ITEM_TYPES.CONSUMABLE, bottle: true,
    effect: 'throwSteam',
    radius: 64,
    duration: 8.0,
    cooldown: 10, // Reusable with 10s cooldown
    manualOnly: true,
    color: '#aaaaaa'
  },

  // ── Utility ───────────────────────────────────────────────────────────────
  // Fletch of Arrows: a slot-holding passive, never fired. While equipped,
  // every room entry fills each quick-slot bow 3 arrows past its quiver
  // (QuiverRefill.refillQuiversForNewRoom).
  '⇈': {
    rarity: 'uncommon',
    char: '⇈',
    name: 'Fletch of Arrows',
    type: ITEM_TYPES.CONSUMABLE,
    passive: true,
    bonusArrows: 3,
    passiveIndicator: 'QUIVER FULL',
    color: '#8b4513'
  },
  // Arrow Bundle: lies on Dungeon floors, where no new room refills the
  // quiver. Walked over it is always taken, topping every quick-slot bow that
  // is short up by refillsArrows (nothing, if none is); it never goes into the inventory
  // (QuiverRefill.collectArrowBundles).
  [ARROW_BUNDLE_CHAR]: {
    rarity: 'common',
    char: ARROW_BUNDLE_CHAR,
    name: 'Arrow Bundle',
    type: ITEM_TYPES.CONSUMABLE,
    refillsArrows: 5,
    color: '#c8a060'
  },
  'T': {
    rarity: 'uncommon',
    char: 'T',
    name: 'Tonic',
    type: ITEM_TYPES.CONSUMABLE, bottle: true,
    effect: 'cleanse',
    cooldown: 8, // Reusable with 8s cooldown
    color: '#aaddff',
    leavesBottle: true
  },
  'o': {
    rarity: 'epic',
    char: 'o',
    name: 'Path Amulet',
    type: ITEM_TYPES.CONSUMABLE,
    effect: 'pathTracker',
    passive: true, // Passive effect when equipped (no activation)
    color: '#ffaa00'
  },
  '✦': {
    rarity: 'rare',
    char: '✦',
    name: 'Phoenix Feather',
    type: ITEM_TYPES.CONSUMABLE,
    effect: 'revive',
    oneShot: true, // One death save
    color: '#ff8800'
  },

  // ── Oils (pressed at hut presses; passive augments for bow/dagger/spear) ──
  // The oilEffect field marks these as augments — InventorySystem skips
  // auto-trigger; Item.js bow/dagger/spear factories read oilEffect to override
  // arrow speed and onHit.
  '🜁': {
    rarity: 'uncommon',
    char: '🜁',
    name: 'Slick Oil',
    type: ITEM_TYPES.CONSUMABLE,
    oilEffect: { arrowSpeedMult: 1.25 },
    color: '#a07040'
  },
  '🜂': {
    rarity: 'rare',
    char: '🜂',
    name: 'Fire Oil',
    type: ITEM_TYPES.CONSUMABLE,
    oilEffect: { onHit: 'burn' },
    color: '#ff4400'
  },
  '❄': {
    rarity: 'rare',
    char: '❄',
    name: 'Frost Oil',
    type: ITEM_TYPES.CONSUMABLE,
    oilEffect: { onHit: 'freeze' },
    color: '#88ddff'
  },
  '🜔': {
    rarity: 'uncommon',
    char: '🜔',
    name: 'Drowse Oil',
    type: ITEM_TYPES.CONSUMABLE,
    oilEffect: { onHit: 'sleep' },
    color: '#ffe566'
  },
  // Not pressed: crafted from Venom + Fletch of Arrows. An oil in every way
  // (passive augment, washed off by water) but bowOnly — it tips arrows, so
  // daggers and spears ignore it (Item.js _readEquippedOilEffect / oilAppliesTo).
  '⇞': {
    rarity: 'rare',
    char: '⇞',
    name: 'Poison Tips',
    type: ITEM_TYPES.CONSUMABLE,
    oilEffect: { onHit: 'poison', bowOnly: true },
    color: '#00ff44'
  },
  // Not pressed either: brewed at the Alchemy Lab from Unstable Potion + Venom.
  // The poison oil for every weapon that takes oils (no bowOnly).
  '🜕': {
    rarity: 'rare',
    char: '🜕',
    name: 'Venom Vial',
    type: ITEM_TYPES.CONSUMABLE, bottle: true,
    oilEffect: { onHit: 'poison' },
    color: '#00ff44'
  },

  // ── Bottles ───────────────────────────────────────────────────────────────
  // 'B' is the empty bottle: a slot-holding consumable with no active effect.
  // Sources: magic-potion residue (leavesBottle), fishing catch, enemy drop.
  // When equipped and the player touches a fairy at full HP, it converts to
  // 'fairy_in_a_bottle' (handled by Fairy → FountainSystem touch flow).
  // Char is 'B' (uppercase) — 'b' collides with INGREDIENTS['b'] = Bone, which
  // would mis-route through LootSystem.spawnLoot's isIngredient() check.
  'B': {
    rarity: 'common',
    char: 'B',
    name: 'Empty Bottle',
    type: ITEM_TYPES.CONSUMABLE, bottle: true,
    pawnValue: 0, // free to fill from the world, so worth nothing at the counter
    effect: 'emptyBottle',
    color: '#aaccee'
  },
  '⚱': {
    rarity: 'rare',
    char: '⚱',
    name: 'Fairy in a Bottle',
    type: ITEM_TYPES.CONSUMABLE, bottle: true,
    effect: 'revive_on_death',
    oneShot: true,
    color: '#ffaaff'
  },
  // 'Fairy King in a Bottle' — a Fairy King caught in an armed Empty Bottle
  // (InteractionSystem.tryBottleFairy). Reusable: heals on any hit the player
  // survives once the cooldown is over (healOnHit — player.hurtPending, read by
  // ConsumableTriggerSystem), or on SPACE. A fairy orbits the player while ready.
  '♔': {
    rarity: 'epic',
    char: '♔',
    name: 'Fairy King in a Bottle',
    type: ITEM_TYPES.CONSUMABLE, bottle: true,
    effect: 'heal',
    amount: 3,
    cooldown: 20,
    healOnHit: true,
    color: '#ff3fa0'
  },
  // 'Bottle of Water' — filled at a hut water trough (equipped Empty Bottle
  // + interact). Pure crafting input for the Alchemy Cauldron; not a drink.
  '🜉': {
    rarity: 'common',
    char: '🜉',
    name: 'Bottle of Water',
    type: ITEM_TYPES.CONSUMABLE, bottle: true,
    pawnValue: 0, // free to fill from the world, so worth nothing at the counter
    effect: 'cauldronInput',
    splash: 'water', oneShot: true, manualOnly: true, leavesBottle: true, // thrown: a Liquid Splash (LiquidSplash.js)
    color: '#aaddff'
  },
  // 'Bottle of Hot Water' — filled at the Red Zone caldera's hot spring
  // (equipped Empty Bottle + interact, see AlchemySystem.fillHotWaterBottle).
  // Reverts to a regular Bottle of Water after 3 room exits (instance field
  // hotWaterRoomsLeft, decremented in main.js's room-transition reset block).
  '🜊': {
    rarity: 'uncommon',
    char: '🜊',
    name: 'Bottle of Hot Water',
    type: ITEM_TYPES.CONSUMABLE, bottle: true,
    pawnValue: 0, // free to fill from the world, so worth nothing at the counter
    effect: 'cauldronInput',
    splash: 'heated', oneShot: true, manualOnly: true, leavesBottle: true, // thrown: a Liquid Splash (LiquidSplash.js)
    color: '#ff8855'
  },
  // 'Bottle of Poisoned Water' — filled from poisoned water or a poisoned
  // Alchemy Lab trough. Any ingredient brewed in it is an Unstable Potion.
  '🜋': {
    rarity: 'uncommon',
    char: '🜋',
    name: 'Bottle of Poisoned Water',
    type: ITEM_TYPES.CONSUMABLE, bottle: true,
    pawnValue: 0, // free to fill from the world, so worth nothing at the counter
    effect: 'cauldronInput',
    splash: 'poisoned', oneShot: true, manualOnly: true, leavesBottle: true, // thrown: a Liquid Splash (LiquidSplash.js)
    color: '#44bb44'
  },
  // 'Bottle of Slime' — scooped from a goo blob (AlchemySystem.fillSlimeBottle).
  // Like Poisoned Water, any ingredient brewed in it is an Unstable Potion.
  '⦿': {
    rarity: 'uncommon',
    char: '⦿',
    name: 'Bottle of Slime',
    type: ITEM_TYPES.CONSUMABLE, bottle: true,
    pawnValue: 0, // free to fill from the world, so worth nothing at the counter
    effect: 'cauldronInput',
    color: '#00ff00'
  },
  // Starter potions (Alchemy Cauldron stage 1: Bottle of Water + raw
  // ingredient). Base Potion '🜄' (above, in the main potion block) is the
  // third starter. potionModifier carries through to the true potion made
  // from this starter at Cauldron stage 2 — see AlchemySystem.
  '🜅': {
    rarity: 'uncommon',
    char: '🜅', name: 'Purified Potion', type: ITEM_TYPES.CONSUMABLE, bottle: true,
    effect: 'heal', amount: 1, oneShot: true,
    autoTriggerHP: 0.12, color: '#ffffff',
    leavesBottle: true,
    potionModifier: 'buff'
  },
  '🜆': {
    rarity: 'uncommon',
    char: '🜆', name: 'Unstable Potion', type: ITEM_TYPES.CONSUMABLE, bottle: true,
    effect: 'heal', amount: 1, oneShot: true,
    autoTriggerHP: 0.12, color: '#8833cc',
    leavesBottle: true,
    potionModifier: 'unstable'
  },

  // Special liquid bottles — discovered by interacting with background tiles
  // while holding an empty bottle (e.g., electrified water pool, magma vent, mud pit).
  'ε': {
    rarity: 'uncommon',
    char: 'ε',
    name: 'Bottle of Electrified Water',
    type: ITEM_TYPES.CONSUMABLE, bottle: true,
    pawnValue: 0, // free to fill from the world, so worth nothing at the counter
    effect: 'cauldronInput',
    splash: 'electrified', oneShot: true, manualOnly: true, leavesBottle: true, // thrown: a Liquid Splash (LiquidSplash.js)
    color: '#ffff00'
  },
  '◆': {
    rarity: 'uncommon',
    char: '◆',
    name: 'Bottle of Magma',
    type: ITEM_TYPES.CONSUMABLE, bottle: true,
    pawnValue: 0, // free to fill from the world, so worth nothing at the counter
    effect: 'cauldronInput',
    splash: 'lava', oneShot: true, manualOnly: true, leavesBottle: true, // thrown: a Liquid Splash (LiquidSplash.js)
    color: '#ff5500'
  },
  '◐': {
    rarity: 'uncommon',
    char: '◐',
    name: 'Bottle of Mud',
    type: ITEM_TYPES.CONSUMABLE, bottle: true,
    pawnValue: 0, // free to fill from the world, so worth nothing at the counter
    effect: 'cauldronInput',
    splash: 'mud', oneShot: true, manualOnly: true, leavesBottle: true, // thrown: a Liquid Splash (LiquidSplash.js)
    color: '#6b4423'
  },

  // Fountain waters — filled from an F-room pool with an equipped Empty Bottle.
  // Which one you get depends on the fountain's attunement: unattuned water is
  // plain fairy water, and each elemental gem offering re-flavours the pool
  // (electric reuses the existing 'ε' Bottle of Electrified Water). Filling is
  // free and repeatable — it neither spends the attunement nor the one treasure
  // offering per visit, so the only limit is how many Empty Bottles you carry.
  '🜈': {
    rarity: 'rare',
    char: '🜈',
    name: 'Bottle of Fairy Water',
    type: ITEM_TYPES.CONSUMABLE, bottle: true,
    effect: 'cauldronInput',
    color: '#ffaaff'
  },
  '🜍': {
    rarity: 'rare',
    char: '🜍',
    name: 'Bottle of Ember Water',
    type: ITEM_TYPES.CONSUMABLE, bottle: true,
    effect: 'cauldronInput',
    color: '#ff6633'
  },
  '🜗': {
    rarity: 'rare',
    char: '🜗',
    name: 'Bottle of Frost Water',
    type: ITEM_TYPES.CONSUMABLE, bottle: true,
    effect: 'cauldronInput',
    color: '#bbeeff'
  },
  '🜩': {
    rarity: 'rare',
    char: '🜩',
    name: 'Bottle of Blight Water',
    type: ITEM_TYPES.CONSUMABLE, bottle: true,
    effect: 'cauldronInput',
    color: '#66cc44'
  },

  // Special potions — crafted at the cauldron from special liquid bottles
  // Charged Potion: heals 1 and wards the drinker for 8s
  '!': {
    rarity: 'rare',
    char: '!',
    name: 'Charged Potion',
    type: ITEM_TYPES.CONSUMABLE, bottle: true,
    effect: 'heal', amount: 1, oneShot: true,
    autoTriggerHP: 0.12, color: '#ffff88',
    invulnSeconds: 8,
    leavesBottle: true,
    potionModifier: 'charge'
  },
  // Burning Potion: apply burn to enemies that hit the player
  '«': {
    rarity: 'rare',
    char: '«',
    name: 'Burning Potion',
    type: ITEM_TYPES.CONSUMABLE, bottle: true,
    effect: 'heal', amount: 1, oneShot: true,
    autoTriggerHP: 0.12, color: '#ff8844',
    leavesBottle: true,
    potionModifier: 'burn'
  },
  // Primal Potion: half damage repeat attack 0.5s later
  '¿': {
    rarity: 'rare',
    char: '¿',
    name: 'Primal Potion',
    type: ITEM_TYPES.CONSUMABLE, bottle: true,
    effect: 'heal', amount: 1, oneShot: true,
    autoTriggerHP: 0.12, color: '#886644',
    leavesBottle: true,
    potionModifier: 'primal'
  },

  // Bread: SPACE eats it for +2 HP; SHIFT (TossSystem) throws it to the
  // ground like any other armed consumable, which is the entire feeding
  // mechanic. Idle crows in the room — fed or not — seek the nearest
  // dropped bread; eating it flips them to 'fed' (won't flee player proximity)
  // or, if already fed, to 'companion'. manualOnly: a loaf held for feeding
  // (or the Hoardmaw's Help decoy) is never eaten behind the player's back
  // at low HP. Found commonly in huts and occasionally in chests (see
  // HutSystem, AFFINITY_POOLS).
  '⌬': {
    rarity: 'common',
    char: '⌬',
    name: 'Bread',
    type: ITEM_TYPES.CONSUMABLE,
    effect: 'heal',
    amount: 2,
    eatSpeedSeconds: EAT_SPEED_SECONDS,
    manualOnly: true,
    oneShot: true,
    stackable: true, // shares one quick slot by count — see InventorySystem.mergeStackableConsumable
    feed: true,      // crows and rats seek it on the ground — see systems/feed.js
    pawnValue: 0,
    color: '#daa520'
  },
  // Stick Bundle: three Sticks tied together. SPACE on the hut-floor bundle
  // picks it up as this consumable (InteractionSystem._pickUpBundle); using it
  // from a slot releases the Sticks at your feet (ConsumableTriggerSystem).
  // Never sold for money: a stack of bundles is firewood, not a purse.
  '⋕': {
    rarity: 'common',
    char: '⋕',
    name: 'Stick Bundle',
    type: ITEM_TYPES.CONSUMABLE,
    effect: 'releaseSticks',
    manualOnly: true,
    oneShot: true,
    stackable: true,
    pawnValue: 0,
    color: '#8b4513'
  },
  // Snipe Charm: hangs in the one tree of a Forest that glints, never crafted.
  // It does nothing in the hand. Tossed (SPACE or SHIFT), it brings a crow, a falcon or
  // a Thunder Hawk to the player's side (systems/feed.js, snipeCharm.js).
  '❧': {
    rarity: 'rare',
    char: '❧',
    name: 'Snipe Charm',
    type: ITEM_TYPES.CONSUMABLE,
    manualOnly: true,
    oneShot: true,
    birdLure: true,
    pawnValue: 0,
    color: '#d8c27a'
  },
  // Forest Berry: found in Shrubs (GameConfig berryChance), never crafted. Feed
  // for rats alone: crows pass it by, so it tames but never befriends. SPACE
  // eats it for +1 HP.
  '⁖': {
    rarity: 'common',
    char: '⁖',
    name: 'Forest Berry',
    type: ITEM_TYPES.CONSUMABLE,
    effect: 'heal',
    amount: 1,
    eatSpeedSeconds: EAT_SPEED_SECONDS,
    oneShot: true,
    stackable: true,
    feed: true,
    crowsRefuse: true,
    pawnValue: 0,
    color: '#7755dd'
  },
  // Berry Juice: three Forest Berries pressed into an Empty Bottle at the
  // Press (PressSystem). One drink heals what the three berries would, in one
  // slot, and leaves the bottle behind. Never stacks.
  '⁘': {
    rarity: 'common',
    char: '⁘',
    name: 'Berry Juice',
    type: ITEM_TYPES.CONSUMABLE, bottle: true,
    effect: 'heal',
    amount: 3,
    eatSpeedSeconds: EAT_SPEED_SECONDS,
    oneShot: true,
    leavesBottle: true,
    pawnValue: 0,
    color: '#7755dd'
  },
  // Sandwich (Bread + Meat): Feed like Bread — SHIFT throws it and crows/rats
  // eat it exactly as they eat a loaf — but SPACE eats it for a bigger heal
  // than Meat Jerky, and it auto-eats at low HP the same way. Eaten at or
  // near full HP, what would spill over max becomes Overheal, up to +5.
  '☰': {
    rarity: 'uncommon',
    char: '☰',
    name: 'Sandwich',
    type: ITEM_TYPES.CONSUMABLE,
    effect: 'heal',
    amount: 5,
    eatSpeedSeconds: EAT_SPEED_SECONDS,
    overheal: 5,
    oneShot: true,
    stackable: true,
    autoTriggerHP: 0.18,
    feed: true,
    color: '#d2a060'
  },
  // Lembas: the green bread a burning fireplace bakes from Slurry
  // (FireplaceSystem) — Slurry's Goo + Fur both come out of the Satchel, so
  // a run can cook its first heal before it fights. Feed like Bread; SPACE
  // eats it, and it auto-eats at low HP the way Meat Jerky does.
  '⏣': {
    rarity: 'uncommon',
    char: '⏣',
    name: 'Lembas',
    type: ITEM_TYPES.CONSUMABLE,
    effect: 'heal',
    amount: 2,
    eatSpeedSeconds: EAT_SPEED_SECONDS,
    oneShot: true,
    stackable: true,
    autoTriggerHP: 0.18,
    feed: true,
    pawnValue: 1,
    color: '#7fbf3f'
  },

  // Compass: armor, worn for what it finds rather than for defense (none).
  // Legend of Three green-zone "Truth" item (claudedocs/legend-of-three.md),
  // granted by the green P room (the Compass Rose), and the Pyramid's Truth
  // slot. Its Passive Indicator is "?" (CompassSystem.announceFind),
  // floated over the player with every beep. Two behavior surfaces:
  // - Dungeon (DungeonPuzzleSystem.updateCompassBeep): beeps only for the
  //   skull key (whichever floor interiorState.keySkullNode rolled) and
  //   Branch's companion-switch puzzle — not generic floor loot.
  // - Explore (CompassSystem.js + CompassIndicator.js widget): one-shot
  //   beep the moment a room's SecretEventSystem secret goes live
  //   (key_glitter/leshy_chase/chi_grass — fires at room-clear, when
  //   activeSecretEvent is actually set, not on entry; fairy_grass
  //   excluded), plus a marked room exit shown via a persistent bottom-
  //   right HUD dial (needle recomputed every frame from the live player-
  //   to-target vector). 3 *consecutive* marked-exit follows (streak
  //   resets on any deviation) force a guaranteed 'D' exit into the room
  //   reached on the 3rd follow, via ExitSystem's mutateExitLetter.
  // See docs/adr/BACKLOG.md row for the still-open architecture question
  // (fork the effect vs. one effect, multiple contexts).
  '⌖': {
    rarity: 'epic',
    char: '⌖',
    name: 'Compass',
    type: ITEM_TYPES.ARMOR,
    passive: true,
    passiveIndicator: '!',
    color: '#66ccff'
  },

  // ============================================================================
  // TRAPS
  // ============================================================================

  // ── One-shot traps ────────────────────────────────────────────────────────
  // `affinity` names the canonical elemental class (ice/fire/electric/goo/venom/…) — same
  // taxonomy as `enemy.affinities` and AFFINITY_POOLS. Used by TrapSystem._applyTrapHit
  // to gate damage+status: enemies whose affinities include the trap's affinity are IMMUNE.
  // Sleep/Charm have no elemental class so they omit `affinity` and damage everyone.
  '[': {
    rarity: 'uncommon',
    char: '[',
    name: 'Freeze Trap',
    type: ITEM_TYPES.TRAP,
    oneShot: true,
    charges: 3,
    triggerRadius: 24,
    effectRadius: 48,
    effect: 'freeze',
    affinity: 'ice',
    effectDuration: 10.0,
    color: '#00ddff'
  },
  '{': {
    rarity: 'uncommon',
    char: '{',
    name: 'Stun Trap',
    type: ITEM_TYPES.TRAP,
    oneShot: true,
    charges: 3,
    triggerRadius: 24,
    effectRadius: 96,
    effect: 'zap',
    affinity: 'electric',
    electric: true,
    electricityCharge: 24,
    effectDuration: 6.0,
    color: '#ffff00'
  },
  '^': {
    rarity: 'uncommon',
    char: '^',
    name: 'Fire Trap',
    type: ITEM_TYPES.TRAP,
    oneShot: true,
    charges: 3,
    triggerRadius: 24,
    effectRadius: 112,
    effect: 'burn',
    affinity: 'fire',
    effectDuration: 6.0,
    color: '#ff4400'
  },
  ';': {
    rarity: 'uncommon',
    char: ';',
    name: 'Sleep Bomb',
    type: ITEM_TYPES.TRAP,
    oneShot: true,
    charges: 3,
    triggerRadius: 32,
    effectRadius: 112,
    effect: 'sleep',
    effectDuration: 12.0,
    color: '#9944ff'
  },
  '∩': {
    rarity: 'uncommon',
    char: '∩',
    name: 'Snare Trap',
    type: ITEM_TYPES.TRAP,
    oneShot: true,
    charges: 3,
    triggerRadius: 24,
    effectRadius: 48,
    effect: 'snare',        // beast-affinity enemies are rooted in place permanently; others unaffected
    color: '#8b6914'
  },
  "'": {
    char: "'",
    rarity: 'uncommon',
    name: 'Charm Lure',
    type: ITEM_TYPES.TRAP,
    oneShot: true,
    charges: 3,
    triggerRadius: 32,
    effectRadius: 128,
    effect: 'charm',
    effectDuration: 24.0,          // dbl-sec (enemy status clock) = 12s real
    color: '#ff44ff'
  },
  '(': {
    rarity: 'rare',
    char: '(',
    name: 'Remote Bomb',
    type: ITEM_TYPES.TRAP,
    oneShot: true,
    remoteTrigger: true,
    charges: 3,
    effectRadius: 80,
    effect: 'remote',
    damage: 2,
    color: '#ff6600'
  },
  // Re-keyed off '●' to '◉' (bug #217): that char collided with
  // INGREDIENTS['●'] Pearl, whose Unicode char is a documented, permanent
  // exception (see TREASURE_CHARS comment) — so Slime Bomb moved instead.
  '◉': {
    rarity: 'uncommon',
    char: '◉',
    name: 'Slime Bomb',
    type: ITEM_TYPES.TRAP,
    oneShot: true,
    charges: 3,
    triggerRadius: 24,
    effectRadius: 48,
    effect: 'slow',
    affinity: 'goo',
    effectDuration: 6.0,
    color: '#00ff00'
  },

  // ── Persistent placeables ─────────────────────────────────────────────────
  '"': {
    rarity: 'uncommon',
    char: '"',
    name: 'Music Box',
    type: ITEM_TYPES.TRAP,
    oneShot: false,
    charges: 1,
    effectRadius: 80,
    effect: 'sleep',
    effectDuration: 6.0,
    activeDuration: 20.0,
    color: '#9944ff'
  },
  ':': {
    rarity: 'uncommon',
    char: ':',
    name: 'Noise-maker',
    type: ITEM_TYPES.TRAP,
    oneShot: false,
    charges: 1,
    effectRadius: 128,
    effect: 'noise',
    color: '#ffff00'
  },
  // Lightning Rod: a placeable Lightning Spire. Placed, it becomes a real
  // spire (TrapSystem._armTrap → LightningSpire.createLightningSpire): it
  // draws as the spire glyph, catches strikes and charges when struck exactly
  // as every other spire does — and every few seconds it calls a strike down
  // on itself, storm or not (LightningSpire.armPlacedRod).
  '⟟': {
    rarity: 'uncommon',
    char: '⟟',
    name: 'Lightning Rod',
    type: ITEM_TYPES.TRAP,
    oneShot: false,
    charges: 1,
    placesLightningSpire: true,
    color: '#ccccaa'
  },
  // Mana Spike: a Lightning Rod whose strikes wake an aura that fills the
  // player's meter while they stand in it (ManaSpike.js). It calls strikes only
  // in the yellow zone; elsewhere it needs lightning from another source.
  '⟒': {
    rarity: 'rare',
    char: '⟒',
    name: 'Mana Spike',
    type: ITEM_TYPES.TRAP,
    oneShot: false,
    charges: 1,
    placesLightningSpire: true,
    manaSpike: true,
    color: '#8866ff'
  },
  ']': {
    rarity: 'rare',
    char: ']',
    name: 'Tesla Coil',
    type: ITEM_TYPES.TRAP,
    oneShot: false,
    charges: 1,
    effectRadius: 64,
    effect: 'zap',
    affinity: 'electric',
    electric: true,
    electricityCharge: 20,
    tickInterval: 2.5,
    damage: 2,
    stunDuration: 0.8,
    color: '#00ffff'
  },
  // Sticky Tripline: SPACE next to an eligible anchor bites one end onto it, SPACE
  // away from one throws that end instead. Each placement after the first commits
  // a segment, up to maxVertices points (a two-segment bend). The wire slows
  // entities (goo status). One per room. WireSystem handles
  // placement; uses the standard trap `charges` mechanism so resetTrapsForNewRoom()
  // refills it each new EXPLORE room.
  '⌇': {
    rarity: 'common',
    char: '⌇',
    name: 'Sticky Tripline',
    type: ITEM_TYPES.TRAP,
    wire: true,
    wireType: 'slime',
    maxVertices: 3,
    charges: 1,
    color: '#88dd88'
  },
  // Electric Tripline: the Sticky Tripline infused with Topaz. Same two-end
  // placement, but the segment shocks on contact instead of gumming entities up —
  // WireSystem routes it through ElectricitySystem.shockEntity, so it carries the
  // zap stun, the contact damage, and electric-affinity immunity for free.
  '⏦': {
    rarity: 'uncommon',
    char: '⏦',
    name: 'Electric Tripline',
    type: ITEM_TYPES.TRAP,
    wire: true,
    wireType: 'electric',
    charges: 1,
    color: '#00ffff'
  },

  // ── Intermediate crafting materials ─────────────────────────────────────────
  '⊿': {
    rarity: 'common',
    char: '⊿',
    name: 'Axe head',
    type: ITEM_TYPES.INGREDIENT,
    color: '#aaaaaa'
  },
  '△': {
    rarity: 'common',
    char: '△',
    name: 'Arrowhead',
    type: ITEM_TYPES.INGREDIENT,
    color: '#aaaaaa'
  },

  // ── Golem-summon sentinels (src/data/golems.js) ─────────────────────────
  // Never constructed as a real Item — CraftingSystem.claimCraftedGolem()
  // claims these out of the crafting-center slot before claimCraftedItem()
  // would otherwise build one. Registered here only so the crafting-station
  // preview render (a bare glyph draw, no lookup) and tools/check-data.js's
  // recipe-resolves-to-something gate have somewhere to resolve the char.
  '♟': { rarity: 'rare', char: '♟', name: 'Slag Golem', type: ITEM_TYPES.GOLEM, color: '#5a4a42' },
  '♞': { rarity: 'rare', char: '♞', name: 'Mud Golem', type: ITEM_TYPES.GOLEM, color: '#664422' },
  '♜': { rarity: 'rare', char: '♜', name: 'Rock Golem', type: ITEM_TYPES.GOLEM, color: '#888888' },
  '♚': { rarity: 'rare', char: '♚', name: 'Metal Golem', type: ITEM_TYPES.GOLEM, color: '#aaaaaa' },
  '♗': { rarity: 'rare', char: '♗', name: 'Magma Golem', type: ITEM_TYPES.GOLEM, color: '#ff5522' },
  '♝': { rarity: 'rare', char: '♝', name: 'Fire Elemental', type: ITEM_TYPES.GOLEM, color: '#ffaa22' }
};

// Tier pools for the fountain upgrade and duplicate-upgrade crafting, derived
// from the `tier` field on each weapon. Shape mirrors the old hand-maintained
// table: { family: [ [tier-1 chars], [tier-2 chars], ... ] }, where family is
// the weapon's subtype (or weaponType for GUN/BOW/WAND). Grouping by subtype
// keeps two staffs from producing a sword result. A weapon with no `tier`
// (gem wands, pickaxe, fishing pole, …), or one that is `forgedOnly`, is absent here, so it
// has no upgrade path and the fountain hands it back. Tier gaps collapse, so
// the "next tier" is always the next populated rung.
function buildWeaponTiers() {
  const families = {};
  for (const weapon of Object.values(ITEMS)) {
    if (weapon.type !== ITEM_TYPES.WEAPON) continue;
    if (typeof weapon.tier !== 'number' || weapon.forgedOnly) continue;
    const family = weapon.weaponSubtype || weapon.weaponType;
    if (!family) continue;
    const byTier = (families[family] ||= {});
    (byTier[weapon.tier] ||= []).push(weapon.char);
  }
  const tiers = {};
  for (const [family, byTier] of Object.entries(families)) {
    tiers[family] = Object.keys(byTier)
      .map(Number)
      .sort((a, b) => a - b)
      .map(t => byTier[t]);
  }
  return tiers;
}

export const WEAPON_TIERS = buildWeaponTiers();

// Ingredients (crafting materials) live in ingredients.js; re-exported here so
// existing importers keep one entry point.
export { INGREDIENTS } from './ingredients.js';

// Subtype defaults — explicit weapon properties override these.
// The 'multistab' pattern stabs once per swing; add `doubleHit: true` to a
// weapon's own data to upgrade it into a two-stab combo.
// `disarm: true` makes a hit knock an armed enemy's carried gear loose — the
// whip's signature, and the reason a plain whip carries no status effect.
export const SUBTYPE_DEFAULTS = {
  sword:   { attackPattern: 'arc',       isBlade: true },
  axe:     { attackPattern: 'sweep' },
  spear:   { attackPattern: 'thrust',    isBlade: true, range: 28, distanceCrit: true, knockback: 0 },
  dagger:  { attackPattern: 'multistab', isBlade: true, range: 16 },
  hammer:  { attackPattern: 'shockwave', canSmash: true },
  whip:    { attackPattern: 'whipcrack', disarm: true },
  staff:   { attackPattern: 'thrust',    isBlunt: true },
  pickaxe: { attackPattern: 'thrust',    isBlade: false, isBlunt: false },
};

// Weapons Master training rewards. Training a weapon category grants +1 damage
// by default; a category listed here trades that bonus for a technique instead.
// A technique is interpreted by the pattern builder that owns the category:
//   dagger → 'doubleHit'  multistab becomes a two-stab combo rather than a
//                         single, harder stab (Item.createMeleeMultistab).
//   whip   → 'stun'       the lash gains the stun it used to have by default
//                         (Item.createMeleeWhipcrack). A gem whip already
//                         carries its own status effect, which still wins.
//   GUN    → 'accuracy'  shots fly truer: the pellet spread and the per-shot
//                         inaccuracy are halved (Item.createBullets). Keyed by
//                         weaponType — guns carry no weaponSubtype.
export const TRAINING_TECHNIQUES = {
  dagger: 'doubleHit',
  whip: 'stun',
  GUN: 'accuracy'
};

// Armor Training (Weapons Master, ARMOR → TRAIN DODGE / TRAIN DEFENSE): what
// each level adds, and what each level costs. Per character, per run
// (characterLoadout.armorTraining). `prices[level]` buys level + 1 and is a
// list of alternatives — the first the player can pay is taken. `gems` counts
// any GEM_CHARS (cheapest first); `diamond` asks for a Diamond (⧫).
export const ARMOR_TRAINING = {
  maxLevel: 3,
  perLevel: { dodge: 0.15, defense: 1 },
  prices: [
    [{ coins: 2 }],
    [{ coins: 5 }, { gems: 1 }],
    [{ diamond: 1 }, { gems: 3 }]
  ]
};

export function resolveWeaponDefaults(data) {
  if (!data.weaponSubtype) return data;
  const defaults = SUBTYPE_DEFAULTS[data.weaponSubtype];
  if (!defaults) return data;
  return { ...defaults, ...data }; // explicit values always win
}

export function getItemData(char) {
  // Two-tier rule: letters and digits are always raw ingredients.
  // Check INGREDIENTS first for letter/digit chars so that a raw ingredient
  // is never shadowed by a same-char legacy ITEMS entry.
  if (INGREDIENTS[char] && /^[a-zA-Z0-9]$/.test(char)) {
    return INGREDIENTS[char];
  }
  return ITEMS[char] || INGREDIENTS[char] || null;
}

export function isIngredient(char) {
  return INGREDIENTS[char] !== undefined;
}

export function isItem(char) {
  return ITEMS[char] !== undefined;
}

// Gemstones + Pearl — raw ingredients (Unicode-symbol legacy exception, see
// CLAUDE.md Character Encoding Rule) that read as Treasure in the Tab
// inventory overlay rather than crafting Components/Materials. Purely a
// display grouping: every char here still shows up in the crafting table
// like any other ingredient (see MenuSystem.openCraftingMenu, which lists
// game.getIngredients() unfiltered by category).
export const TREASURE_CHARS = new Set(['◇', '⬥', '⬦', '⧫', '⬧', '◈', '⬨', '●', '⚜']);

// The seven gems: the treasures less the Pearl and the Artifact. What the
// Weapons Master (Buckler, Armor Training) and the Smith (SmithSystem) take as "a gem".
export const GEM_CHARS = ['◇', '⬥', '⬦', '⧫', '⬧', '◈', '⬨'];

// Gems in the order an NPC takes them when "a gem" is the price: the least
// valuable first, so a Diamond goes last.
export const GEMS_CHEAPEST_FIRST = [...GEM_CHARS].sort(
  (a, b) => (INGREDIENTS[a]?.value ?? 0) - (INGREDIENTS[b]?.value ?? 0)
);

/**
 * What each treasure does when offered to a fairy fountain (FountainSystem).
 *
 * Four of them have an elemental affinity, and that affinity is not invented
 * here — it is the same gem→element pairing the gem whips and infused robes in
 * recipes.js already use. Offering one attunes the pool to that element, which
 * is what unlocks elemental weapon upgrades (see FountainSystem._findNextTierChar).
 *
 * The other four have no affinity, so they leave the water alone and pay out
 * immediately as a permanent run blessing instead.
 */
export const TREASURE_OFFERINGS = {
  '◈': { element: 'fire' },      // Ruby
  '⬨': { element: 'ice' },       // Sapphire
  '◇': { element: 'electric' },  // Topaz
  '⬦': { element: 'poison' },    // Emerald
  'c': { blessing: 'luck' },     // Coin
  '⬥': { blessing: 'maxHp' },    // Garnet
  '⧫': { blessing: 'sprint' },   // Diamond
  '⬧': { blessing: 'armor' },    // Onyx
};

/**
 * The element a weapon carries, or null if it is plain. Electric is checked
 * first because electric weapons also carry `onHit: 'stun'` — the stun is the
 * shock's side effect, not a separate affinity.
 */
export function weaponElement(data) {
  if (!data) return null;
  if (data.electric === true) return 'electric';
  if (data.onHit === 'burn') return 'fire';
  if (data.onHit === 'freeze') return 'ice';
  if (data.onHit === 'poison') return 'poison';
  return null;
}

/**
 * Classifies a pickup char for the Tab inventory overlay's grouping:
 * 'treasure' (coin + gems + pearl), 'components' (raw ingredients usable as
 * potion recipe inputs, see data/alchemy.js), 'materials' (everything else
 * raw), or null (weapons/armor/traps — not shown in that overlay).
 */
export function getPickupCategory(char) {
  if (char === 'c' || TREASURE_CHARS.has(char)) return 'treasure';
  if (isIngredient(char)) {
    return isPotionIngredient(char) ? 'components' : 'materials';
  }
  return null;
}

/**
 * Ground-pickup SFX for an ingredient char (LootSystem.collectIngredient).
 * A per-char `sfx` field on that char's INGREDIENTS entry always wins — the
 * hook for giving an individual gem its own sound later — otherwise treasure
 * (coin + gems + pearl) shares 'coin_pickup' and everything else falls back
 * to the generic 'ingredient_pickup'.
 */
export function resolvePickupSfx(char) {
  const data = getItemData(char);
  if (data?.sfx) return data.sfx;
  return getPickupCategory(char) === 'treasure' ? 'coin_pickup' : 'ingredient_pickup';
}

// ============================================================================
// RARITY SYSTEM
// ============================================================================

export const RARITY = {
  COMMON: 'common',
  UNCOMMON: 'uncommon',
  RARE: 'rare',
  EPIC: 'epic'
};

// Rarity weights for drop calculations
// Higher values = more likely to drop
const RARITY_WEIGHTS = {
  [RARITY.COMMON]: 100,
  [RARITY.UNCOMMON]: 30,
  [RARITY.RARE]: 10,
  [RARITY.EPIC]: 2
};

// ============================================================================
// THEMATIC DROP TABLES
// ============================================================================

// Drop tables organized by theme and rarity.
// Five categories per table: ingredients, weapons, traps, armor, consumables.
// Design rule: armor is never common. Traps are never common.
// Humanoid weapons CAN be COMMON — humans are the primary weapon-bearing enemies.
// Beasts and goo don't drop weapons (beast → none; goo → fishing pole only).
// Elemental/affinity-themed weapons (incl. matching gem wand) are isolated to their themed pools.
// Crafting is one reliable path to these items; enemy drops are a parallel path of discovery.
export const AFFINITY_POOLS = {
  undead: {
    ingredients: {
      [RARITY.COMMON]:   ['b', 'a', 'd'],    // Bone, Ash, Dust
      [RARITY.UNCOMMON]: ['k', 'e'],         // Silk, Eye
      [RARITY.RARE]:     ['j']               // Jaw
    },
    weapons: {
      [RARITY.UNCOMMON]: ['⊤'],              // Bone Axe
      [RARITY.RARE]:     ['⚸']              // Onyx Staff
    },
    traps: {
      [RARITY.UNCOMMON]: [';'],              // Sleep Bomb
      [RARITY.RARE]:     ['"']              // Music Box
    },
    armor: {
      [RARITY.UNCOMMON]: ['𐤔'],              // Bone Armor
      [RARITY.RARE]:     []
    },
    consumables: {
      [RARITY.COMMON]:   ['🜄'],              // Base Potion
      [RARITY.UNCOMMON]: [],
      [RARITY.RARE]:     []
    }
  },

  goo: {
    ingredients: {
      [RARITY.COMMON]:   ['g'],              // Goo
      [RARITY.UNCOMMON]: ['b', 'e'],         // Bone, Eye
      [RARITY.RARE]:     ['j']               // Jaw
    },
    weapons: {
      [RARITY.UNCOMMON]: ['ߒ'],              // Fishing Pole (goo's only weapon drop)
      [RARITY.RARE]:     []
    },
    traps: {
      [RARITY.UNCOMMON]: [],
      [RARITY.RARE]:     []
    },
    armor: {
      [RARITY.UNCOMMON]: ['𐤌'],              // Slime Suit
      [RARITY.RARE]:     []
    },
    consumables: {
      [RARITY.COMMON]:   ['🜄', 'y'],         // Base Potion, Firecracker
      [RARITY.UNCOMMON]: ['B'],              // Empty Bottle
      [RARITY.RARE]:     []
    }
  },

  beast: {
    ingredients: {
      [RARITY.COMMON]:   ['f', 't', 'm', 'w'], // Fur, Teeth, Meat, Wing
      [RARITY.UNCOMMON]: ['b', 'j'],           // Bone, Jaw
      [RARITY.RARE]:     ['e', 'K']            // Eye, Thick Fur
    },
    weapons: {
      [RARITY.UNCOMMON]: [],                 // beasts don't carry crafted weapons
      [RARITY.RARE]:     []
    },
    traps: {
      [RARITY.UNCOMMON]: ["'"],              // Charm Lure
      [RARITY.RARE]:     []
    },
    armor: {
      [RARITY.UNCOMMON]: ['𐤀', '𐤂'],         // Fur Vest, Leather Armor
      [RARITY.RARE]:     ['𐤏']              // Ninja Garb
    },
    consumables: {
      [RARITY.COMMON]:   ['🜄', 'y'],         // Base Potion, Firecracker
      [RARITY.UNCOMMON]: ['∞'],              // Wings
      [RARITY.RARE]:     ['♥', 'ѡ']        // Heart, Floating Boots
    }
  },

  humanoid: {
    ingredients: {
      [RARITY.COMMON]:   ['c', '~'],         // Coin, String
      [RARITY.UNCOMMON]: ['F', 'M', 'N'],    // Fire Essence, Metal (red zone owns Metal; humanoids carry scraps), Paper
      [RARITY.RARE]:     []
    },
    weapons: {
      [RARITY.COMMON]:   ['†', ')', '↑', '≋', '⊥', '⊸'],         // Sword, Bow, Spear, Whip, Hammer, Sling
      [RARITY.UNCOMMON]: ['¬', '⋙', '⫯', 'Ⲯ', 'ߒ'],                   // Gun, Multi-Shot Bow, Longsword, Thick Staff, Fishing Pole
      // Vault Key ('߃') intentionally excluded — it's a green-zone-only
      // "held, not equipped" pickup (InteractionSystem.dropsKey, from the
      // key rock RoomGenerator places by the green Vault), never a generic
      // enemy weapon drop.
      [RARITY.RARE]:     ['⇑', '✺', 'ᛟ', 'ᛏ', 'ᛉ', '⌐']              // War Spear, Exploding Mace, Homing Bow, Piercing Bow, Shotgun, Machine Gun
    },
    traps: {
      [RARITY.UNCOMMON]: ['{'],              // Stun Trap
      [RARITY.RARE]:     [']']             // Tesla Coil
    },
    armor: {
      [RARITY.UNCOMMON]: ['𐤂', '⛓'],        // Leather Armor, Chain Mail
      [RARITY.RARE]:     ['𐤆'],             // Warplate
      [RARITY.EPIC]:     ['𐤓']             // Dragon Scale Armor
    },
    consumables: {
      [RARITY.COMMON]:   ['🜄', 'y'],         // Base Potion, Firecracker
      [RARITY.UNCOMMON]: [],
      [RARITY.RARE]:     ['★']             // Lucky Coin
    }
  },

  fire: {
    ingredients: {
      [RARITY.COMMON]:   ['F', 'a'],         // Fire Essence, Ash
      [RARITY.UNCOMMON]: ['d'],              // Dust
      [RARITY.RARE]:     []
    },
    weapons: {
      [RARITY.UNCOMMON]: ['‡'],              // Flame Sword
      [RARITY.RARE]:     ['ᚠ', '⚝']  // Lava Sword, Ruby Staff
    },
    traps: {
      [RARITY.UNCOMMON]: ['^'],              // Fire Trap
      [RARITY.RARE]:     [']']             // Tesla Coil
    },
    armor: {
      [RARITY.RARE]:     ['𐤉']             // Ember Cloak
    },
    consumables: {
      [RARITY.UNCOMMON]: ['ѡ']             // Floating Boots
    }
  },

  ice: {
    ingredients: {
      [RARITY.COMMON]:   ['i', '0'],         // Ice, Rock
      [RARITY.UNCOMMON]: ['M'],              // Metal
      [RARITY.RARE]:     []
    },
    weapons: {
      [RARITY.UNCOMMON]: ['ᛜ'],   // Ice Hammer
      [RARITY.RARE]:     ['⚹']             // Sapphire Staff
    },
    traps: {
      [RARITY.UNCOMMON]: ['['],              // Freeze Trap
      [RARITY.RARE]:     []
    },
    armor: {
      [RARITY.RARE]:     ['𐤍']             // Ice Plate
    },
    consumables: {}
  },

  venom: {
    ingredients: {
      [RARITY.COMMON]:   ['v', '~'],         // Venom, String
      [RARITY.UNCOMMON]: ['g'],              // Goo
      [RARITY.RARE]:     ['h']               // Herb
    },
    weapons: {
      [RARITY.UNCOMMON]: [],
      [RARITY.RARE]:     ['⚭']  // Garnet Staff
    },
    traps: {
      [RARITY.UNCOMMON]: ["'"],              // Charm Lure
      [RARITY.RARE]:     []
    },
    armor: {},
    consumables: {}
  },

  dragon: {
    ingredients: {
      [RARITY.UNCOMMON]: ['F'],              // Fire Essence
      [RARITY.RARE]:     ['M'],              // Metal
      [RARITY.EPIC]:     ['s']               // Scale — epic everywhere; the Goo Dragon is its steady source
    },
    weapons: {
      [RARITY.RARE]:     ['ᚲ', 'ᛠ', 'ᛖ']   // Dragon Shotgun, Chaos Blade, Dragon Blade (now tier 3)
    },
    traps: {},
    armor: {
      [RARITY.UNCOMMON]: ['𐤓'],              // Dragon Scale Armor
      [RARITY.RARE]:     []
    },
    consumables: {
      [RARITY.UNCOMMON]: ['♦'],              // Dragon Heart
      [RARITY.RARE]:     []
    }
  },

  // Gemstone drops from RED zone boulders and crystal outcrops
  gemstone: {
    ingredients: {
      [RARITY.COMMON]:   ['⬥', '◇'],         // Garnet, Topaz
      [RARITY.UNCOMMON]: ['⬦', '◈', '⬨'],    // Emerald, Ruby, Sapphire
      [RARITY.RARE]:     ['⧫', '⬧']          // Diamond, Onyx
    },
    weapons: {},
    traps: {},
    armor: {},
    consumables: {}
  },

  rare_gemstone: {
    ingredients: {
      [RARITY.COMMON]:   ['⧫', '⬧'],         // Diamond, Onyx
      [RARITY.UNCOMMON]: ['◈'],              // Ruby
      [RARITY.RARE]:     ['⬦']               // Emerald
    },
    weapons: {},
    traps: {},
    armor: {},
    consumables: {}
  },

  // Grave goods from GRAY zone rocks and barrow stones. Gray's mineral
  // identity is the Artifact — the only renewable ⚜ source, and Artifacts buy
  // rare sayings in every zone. A reason to brave the mist early.
  grave: {
    ingredients: {
      [RARITY.COMMON]:   ['b', 'd'],         // Bone, Dust
      [RARITY.UNCOMMON]: ['e', 'j'],         // Eye, Jaw
      [RARITY.RARE]:     ['⚜']               // Artifact
    },
    weapons: {},
    traps: {},
    armor: {},
    consumables: {}
  },

  // Yellow zone / lightning enemies
  electric: {
    ingredients: {
      [RARITY.COMMON]:   ['◇'],              // Topaz (yellow's stone — magic zone identity)
      [RARITY.UNCOMMON]: ['M', 'c'],         // Metal, Coin (conductors; red zone owns Metal)
      [RARITY.RARE]:     ['e'],              // Eye (luminescent orb)
    },
    weapons: {
      [RARITY.UNCOMMON]: ['ᚨ', 'ᚾ'],        // Thunder Axe, Stun Gun
      [RARITY.RARE]:     ['ᛚ', '⚶'],       // Chain Bow, Topaz Staff
    },
    traps: {
      [RARITY.UNCOMMON]: ['{'],             // Stun Trap
      [RARITY.RARE]:     [']'],            // Tesla Coil
    },
    armor: {
      [RARITY.RARE]:     ['𐤈'],            // Storm Robe
    },
    consumables: {
      [RARITY.UNCOMMON]: ['J'],             // Jolt Jar
    }
  },

  // Water / wetland enemies
  aquatic: {
    ingredients: {
      [RARITY.COMMON]:   ['g', 'w'],         // Goo, Wing (fins/webbing)
      [RARITY.UNCOMMON]: ['e', 'p'],         // Eye, Pearl Shard
      [RARITY.RARE]:     ['k'],              // Silk
      [RARITY.EPIC]:     ['s'],              // Scale
    },
    weapons: {
      [RARITY.UNCOMMON]: ['≋', 'ⲯ'],        // Whip (water-lash), Trident
      [RARITY.RARE]:     [],
    },
    traps: {
      [RARITY.UNCOMMON]: [],
      [RARITY.RARE]:     []
    },
    armor: {
      [RARITY.UNCOMMON]: ['𐤌'],             // Slime Suit (water-resistant)
      [RARITY.RARE]:     []
    },
    consumables: {
      [RARITY.UNCOMMON]: ['∞'],             // Wings (dodge the first hit in each room)
      [RARITY.RARE]:     []
    }
  },

  // Forest / nature enemies (future use)
  nature: {
    ingredients: {
      [RARITY.COMMON]:   ['l', 'h'],         // Leaf, Herb
      [RARITY.UNCOMMON]: ['r', 'f'],         // Root, Fur
      [RARITY.RARE]:     ['e'],              // Eye
    },
    weapons: {
      [RARITY.UNCOMMON]: [],
      [RARITY.RARE]:     ['⚘']             // Emerald Staff
    },
    traps: {
      [RARITY.UNCOMMON]: ["'"],             // Charm Lure
      [RARITY.RARE]:     []
    },
    armor: {
      [RARITY.UNCOMMON]: ['𐤀'],             // Fur Vest
      [RARITY.RARE]:     ['𐤏'],            // Ninja Garb (forest stealth)
    },
    consumables: {
      [RARITY.COMMON]:   ['🜄'],
      [RARITY.UNCOMMON]: ['z'],             // Mending Brew
      [RARITY.RARE]:     ['∞'],            // Wings
    }
  },

  // Generic/random drops for crates, barrels, shrines, etc.
  generic: {
    ingredients: {
      [RARITY.COMMON]:   ['f', 't', 'g', 'w', 'c', 'b', 'm', '|', '~'],
      [RARITY.UNCOMMON]: ['F', 'M', 'a', 'd', 'e', 'h', 'i', 'v'],
      [RARITY.RARE]:     ['j', 'k', 'l', 'r', '0'],
      [RARITY.EPIC]:     ['s']               // Scale
    },
    weapons: {
      [RARITY.UNCOMMON]: ['¬', '†', ')'],    // Gun, Sword, Bow
      [RARITY.RARE]:     ['⚳']             // Force Wand (diamond)
    },
    traps: {
      [RARITY.UNCOMMON]: ['[', '{', '^'],    // Freeze, Stun, Fire Trap
      [RARITY.RARE]:     [']', ';']        // Tesla Coil, Sleep Bomb
    },
    armor: {
      [RARITY.UNCOMMON]: ['𐤀', '𐤔', '𐤂'],    // Fur Vest, Bone Armor, Leather Armor
      [RARITY.RARE]:     ['𐤆', '𐤏', '𐤄'],  // Warplate, Ninja Garb, Robe
      [RARITY.EPIC]:     ['𐤉', '𐤍', '𐤓']  // Ember Cloak, Ice Plate, Dragon Scale
    },
    consumables: {
      [RARITY.COMMON]:   ['🜄', '⌬', 'y'],    // Base Potion, Bread, Firecracker
      [RARITY.UNCOMMON]: [],
      [RARITY.RARE]:     ['♥', '★', '∞', '♦', 'ѡ']
    }
  }
};

// ============================================================================
// DROP SELECTION FUNCTIONS
// ============================================================================

/**
 * Get weighted random item from a rarity-organized pool
 * @param {Object} rarityPool - Object with RARITY keys containing char arrays
 * @param {Object} weights - Rarity weight multipliers (e.g., {common: 1.0, rare: 2.0})
 * @returns {string|null} - Selected character or null if pool is empty
 */
export function getWeightedRandomFromPool(rarityPool, weights = {}) {
  // Default weights favor common drops
  const defaultWeights = {
    [RARITY.COMMON]: 1.0,
    [RARITY.UNCOMMON]: 0.3,
    [RARITY.RARE]: 0.1,
    [RARITY.EPIC]: 0.02
  };

  const finalWeights = { ...defaultWeights, ...weights };

  // Cumulative-weight selection: each char's share of the total is its exact
  // fractional weight, so profiles like weak.RARE = 0.02 stay meaningful
  // instead of rounding away to zero (bug #65).
  const entries = [];
  let total = 0;

  for (const [rarity, chars] of Object.entries(rarityPool)) {
    const weight = finalWeights[rarity] || 0;
    const baseWeight = RARITY_WEIGHTS[rarity] || 1;
    const finalWeight = baseWeight * weight;
    if (finalWeight <= 0) continue;

    for (const char of chars) {
      total += finalWeight;
      entries.push({ char, cumulative: total });
    }
  }

  if (total <= 0) return null;
  const roll = Math.random() * total;
  return entries.find(entry => roll < entry.cumulative).char;
}

/**
 * Merge affinity pools into a single combined table.
 * Multiple affinities union their category/rarity arrays with deduplication.
 * @param {string[]} affinityList
 * @returns {Object} merged table with categories as keys
 */
function mergeAffinityPools(affinityList) {
  const categories = ['ingredients', 'weapons', 'traps', 'armor', 'consumables'];
  const rarities = Object.values(RARITY);
  const merged = {};
  for (const category of categories) {
    merged[category] = {};
    for (const rarity of rarities) {
      const seen = new Set();
      const chars = [];
      for (const affinity of affinityList) {
        const pool = AFFINITY_POOLS[affinity];
        for (const char of (pool?.[category]?.[rarity] ?? [])) {
          if (!seen.has(char)) { seen.add(char); chars.push(char); }
        }
      }
      merged[category][rarity] = chars;
    }
  }
  return merged;
}

/**
 * Get random drop from one or more affinity pools.
 * @param {string|string[]} affinities - Affinity name(s) (e.g., 'beast' or ['beast', 'fire'])
 * @param {string} category - 'ingredients', 'weapons', 'traps', 'armor', or 'consumables'
 * @param {Object} rarityWeights - Optional rarity weight multipliers
 * @returns {string|null} - Selected character or null
 */
export function getRandomDrop(affinities, category, rarityWeights = {}) {
  const list = Array.isArray(affinities) ? affinities : [affinities];
  const merged = mergeAffinityPools(list);
  if (!merged[category]) return null;
  return getWeightedRandomFromPool(merged[category], rarityWeights);
}

/**
 * Predefined rarity weight profiles for different enemy types
 */
export const RARITY_PROFILES = {
  // Basic enemies - mostly common drops
  weak: {
    [RARITY.COMMON]: 1.0,
    [RARITY.UNCOMMON]: 0.15,
    [RARITY.RARE]: 0.02,
    [RARITY.EPIC]: 0.0
  },

  // Standard enemies - balanced drops
  normal: {
    [RARITY.COMMON]: 1.0,
    [RARITY.UNCOMMON]: 0.4,
    [RARITY.RARE]: 0.1,
    [RARITY.EPIC]: 0.01
  },

  // Elite enemies - better rare chance
  elite: {
    [RARITY.COMMON]: 0.8,
    [RARITY.UNCOMMON]: 1.0,
    [RARITY.RARE]: 0.3,
    [RARITY.EPIC]: 0.05
  },

  // Boss enemies - favor rare/epic
  boss: {
    [RARITY.COMMON]: 0.5,
    [RARITY.UNCOMMON]: 1.0,
    [RARITY.RARE]: 1.0,
    [RARITY.EPIC]: 0.2
  }
};

/**
 * Generate drops for an enemy based on its affinities and difficulty tier.
 *
 * @param {string|string[]} affinities - One or more affinity tags (e.g., ['beast','fire']).
 *   Also accepts a plain string for backward compat with background-object dropTable lookups.
 * @param {string} tier - Difficulty tier: 'weak' | 'normal' | 'elite' | 'boss'
 * @param {number|null} dropCount - Override drop count (null = auto)
 * @returns {string[]} Array of item/ingredient chars to drop
 */
export function generateEnemyDrops(affinities, tier = 'normal', dropCount = null) {
  // Accept string (background-object backward compat) or array
  const affinityList = Array.isArray(affinities) ? affinities : [affinities].filter(Boolean);
  if (affinityList.length === 0) return [];

  const mergedTable = mergeAffinityPools(affinityList);
  const profile = RARITY_PROFILES[tier] || RARITY_PROFILES.normal;

  // Determine drop count. Tiered distributions keep drops as signal rather than noise:
  // weak enemies often drop nothing; elites are generous; bosses always drop 2 (or
  // whatever baseDropCount the caller passed in).
  let count;
  if (dropCount !== null && dropCount !== undefined) {
    count = dropCount;
  } else if (tier === 'boss') {
    count = 2;
  } else {
    const roll = Math.random();
    if (tier === 'elite') {
      count = roll < 0.15 ? 0 : roll < 0.75 ? 1 : 2;
    } else if (tier === 'weak') {
      count = roll < 0.60 ? 0 : roll < 0.98 ? 1 : 2;
    } else { // normal
      count = roll < 0.40 ? 0 : roll < 0.93 ? 1 : 2;
    }
  }

  const drops = [];

  for (let i = 0; i < count; i++) {
    // Weighted category selection: ingredients dominate; crafted items (weapons,
    // traps, armor) are meaningful but uncommon — mirrors the "drop is another
    // path to discovery" design intent. Armor is rarest since it's never common
    // within any affinity pool either.
    const categoryRoll = Math.random();
    let category;
    if      (categoryRoll < 0.77) category = 'ingredients';
    else if (categoryRoll < 0.87) category = 'consumables';
    else if (categoryRoll < 0.92) category = 'weapons';
    else if (categoryRoll < 0.97) category = 'armor';
    else                          category = 'traps';

    let drop = getWeightedRandomFromPool(mergedTable[category] ?? {}, profile);
    // data.dropKeep thins an over-offered item without emptying its pools.
    if (drop && Math.random() >= (ITEMS[drop]?.dropKeep ?? 1)) {
      drop = getWeightedRandomFromPool(mergedTable.ingredients ?? {}, profile);
    }
    if (drop) drops.push(drop);
  }

  return drops;
}
