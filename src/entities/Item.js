import { GRID, COLORS } from '../game/GameConfig.js';
import { ITEMS, WEAPON_TYPES, TRAINING_TECHNIQUES, resolveWeaponDefaults } from '../data/items.js';
import { canonStandIn } from '../systems/CanonOverlay.js';
import { arrowCharForAngle } from './arrowGlyph.js';
import { PlayerInputSystem } from '../systems/PlayerInputSystem.js';
import { armLoopingBullet } from '../systems/LoopingBullet.js';

/**
 * Carrier interface (duck-typed)
 *
 * The melee/bow/gun attack-creation methods below (createMeleeAttack, createMeleeArc,
 * createMeleeSweep, createMeleeThrust, createMeleeMultistab, createMeleeSlam,
 * createMeleeHammerRing, createMeleeShockwave, createMeleeWhipcrack, createBullets,
 * createBurstPattern, createRingPattern, createSpiralPattern, createWavePattern,
 * createArrow, createSingleArrow) accept any object shaped like:
 *
 *   { position: {x,y}, facing: {x,y}, width, height, plane,
 *     weaponAffinities? (optional), equippedConsumables? (optional),
 *     trainedWeapons? (optional) }
 *
 * Player entities fit this naturally. CampNPC also fits it so the companion can
 * borrow the full sword/bow/gun pipeline. Wand methods are NOT part of this
 * interface — wands remain player-only.
 *
 * The parameter name `player` in these methods is historical; treat it as a
 * generic carrier.
 */

let _nextAttackId = 0;

// Forward impulse (px/s) a hammer strike adds to its carrier. Damped by
// PHYSICS.FRICTION, this carries roughly one cell before it dies out.
const HAMMER_LUNGE_SPEED = 90;

// The impact burst left on the cell a hammer strikes — the blow's own
// footprint, drawn where the damage lands rather than where the weapon is
// held. Scaled up and faded independently of the strike's full flash
// duration (see strikeFlashDuration below) so it reads as a quick impact
// crack at the instant of the hit, not a glyph that lingers with the swing.
const HAMMER_STRIKE_CHAR = '✷';
const HAMMER_STRIKE_SCALE = 1.6;
const HAMMER_STRIKE_FLASH_DURATION = 0.08;

// A shockwave weapon's Impact Size (cells on a side of the square it strikes,
// centered on the carrier) when its data names none, and the knockback the
// ring it starts deals as it sweeps past an enemy.
const DEFAULT_IMPACT_SIZE = 3;
const SHOCKWAVE_KNOCKBACK = 320;

// Aggregate oilEffect from any equipped consumables. Returns
// { onHits: string[], arrowSpeedMult: number }. onHits collects every
// equipped oil's onHit in slot order (no dedup — a weapon's own effect and
// an oil's effect, or two oils, may legitimately name the same effect; that
// just means the swing grants extra stacks of it, not that one is dropped).
// arrowSpeedMult multiplies across all oils (typically just one).
// `forBow` is false for the dagger and spear, which skip oils marked
// `bowOnly` (Poison Tips are tipped arrows, not a blade coating).
function _readEquippedOilEffect(player, forBow = true) {
  const slots = player?.equippedConsumables;
  if (!slots) return { onHits: [], arrowSpeedMult: 1 };
  const onHits = [];
  let arrowSpeedMult = 1;
  for (const c of slots) {
    const oe = c?.data?.oilEffect;
    if (!oe || (oe.bowOnly && !forBow)) continue;
    if (oe.onHit) onHits.push(oe.onHit);
    if (oe.arrowSpeedMult) arrowSpeedMult *= oe.arrowSpeedMult;
  }
  return { onHits, arrowSpeedMult };
}

// The oils a thrown Kunai carries: every equipped oil but the bowOnly ones,
// snapshotted at the throw (TrapSystem.releaseTrapThrow).
export function equippedDaggerOils(player) {
  return _readEquippedOilEffect(player, false).onHits;
}

// The melee subtypes a blade coating sticks to: their swings carry every
// equipped oil but the bowOnly ones.
const OILED_MELEE_SUBTYPES = new Set(['dagger', 'spear']);

// Whether an equipped oil does anything for this weapon: bows take every oil,
// daggers and spears every oil but the bowOnly ones, nothing else takes any.
// The quick slot bar and EquipmentSlots dim an oil slot this returns false for.
export function oilAppliesTo(oilEffect, weaponData) {
  if (!weaponData) return false;
  if (weaponData.weaponType === 'BOW') return true;
  return OILED_MELEE_SUBTYPES.has(weaponData.weaponSubtype) && !oilEffect.bowOnly;
}

export class Item {
  constructor(char, x, y) {
    char = canonStandIn(char); // a Disabled Weapon never appears — something else stands in
    this.char = char;
    this.data = resolveWeaponDefaults(ITEMS[char] || {
      char,
      name: 'Unknown',
      type: 'WEAPON',
      color: COLORS.ITEM
    });

    // Pixel-based position
    this.position = { x, y };
    this.velocity = { vx: 0, vy: 0 };
    this.acceleration = { ax: 0, ay: 0 };

    // Rendering
    this.color = this.data.color;
    this.width = GRID.CELL_SIZE;
    this.height = GRID.CELL_SIZE;

    // Physics flags
    this.hasCollision = false;
    this.boundToGrid = true;
    this.friction = true;
    // Plane while lying on the ground (PlaneSystem) — the Aquifer's Offshoot
    // loot lies on plane 1.
    this.plane = 0;
    // Set while lying where it left the player's hands (TrapSystem.placeOnGround —
    // a thrown or tossed landing, an ESCAPE drop — or knocked loose by
    // disarmPlayer). Going to REST deletes it from the saved room
    // (saveExploreRoomState), so nothing left behind waits there for the way back.
    this.droppedByPlayer = false;

    // Weapon state
    this.cooldownTimer = 0;
    // A reusable Bottle's own cooldown while drunk straight from Bottles
    // (BottlesSystem.trigger) — a slot's cooldown lives on InventorySystem.
    this.bottleCooldown = 0;
    this.windupTimer = 0;
    this.windupDuration = 0; // full length of the windup in progress (drives its charge visual)
    this.windupActive = false;
    this.pendingPlayer = null; // Store player during windup
    this.attackLockTimer = 0; // Locks movement during attack flash for locksMovement weapons

    // Bow use limit system (resets per room)
    this.maxUses = this.data.maxUses || null; // null = unlimited (for non-bows)
    this.usesRemaining = this.maxUses;

    // Trap charge system — traps only; tracks uses remaining across rooms
    this.charges = this.data.type === 'TRAP' ? (this.data.charges ?? 3) : null;

    // Bomb Bag — the one free Bomb per room (BombBagSystem refills it on
    // room exit). Starts full: a bag is never found empty.
    this.freeCharge = this.data.bombBag ? 1 : null;

    // Floating Boots — seconds of float left; drains only while the wearer is
    // over liquid (FloatingBootsSystem). Lives on the instance so a half-spent
    // pair keeps its charge across rooms.
    this.floatCharge = this.data.floatCharge ?? null;

    // Wand use limit system (resets per room)
    this.maxUsesPerRoom = this.data.maxUsesPerRoom || null; // null = unlimited
    this.wandUsesRemaining = this.maxUsesPerRoom;
    // Kunai: SHIFT throws one of these per room before the weapon itself goes.
    this.throwCharges = this.data.throwCharges || null; // null = no bundle
    this.throwChargesRemaining = this.throwCharges;

    // Bow charging system (hold to charge)
    this.isCharging = false;
    this.chargeTime = 0;
    // 1.5s default draw to reach max charge (2x arrow speed). A weapon may override
    // for a faster/slower draw feel — e.g. the Slingshot's near-instant snap shot.
    this.maxChargeTime = this.data.maxChargeTime ?? 1.5;
    this.chargingPlayer = null;
    this.lastChargeRatio = 0; // Store charge level when fired (for cooldown indicator)

    // Charge-hammer system (Crystal Maul): once-per-room mega-attack via hold-to-charge.
    // Reset to false on room entry.
    this.chargeAttackUsed = false;
  }

  getHitbox() {
    return {
      x: this.position.x,
      y: this.position.y,
      width: this.width,
      height: this.height
    };
  }

  getDisplayName() {
    let name = this.data.name;
    if (this.potionModifier === 'buff') {
      name += ' +';
    } else if (this.potionModifier === 'unstable') {
      name += ' ?';
    }
    return name;
  }

  update(deltaTime) {
    // Update cooldown (recovery after attack, OR reload after mag empties)
    if (this.cooldownTimer > 0) {
      this.cooldownTimer -= deltaTime;

      // Mid-reload: queue per-bullet SFX ticks for mechanical magazines.
      // Energy reload type is handled at the audio layer (single stoppable SFX) — no ticks here.
      if (
        this._reloading &&
        this.data.reloadTime &&
        this.data.reloadType === 'magazine'
      ) {
        const interval = this.data.reloadTime / this.maxUses;
        const elapsed = Math.max(0, this.data.reloadTime - this.cooldownTimer);
        const expected = Math.min(this.maxUses, Math.ceil(elapsed / interval));
        const delta = expected - (this._reloadTicksPlayed || 0);
        if (delta > 0) {
          this._reloadTicksPending = (this._reloadTicksPending || 0) + delta;
          this._reloadTicksPlayed = expected;
        }
      }

      // Phase transition when timer hits zero
      if (this.cooldownTimer <= 0) {
        if (this._reloading) {
          // Reload complete — refill mag
          this.usesRemaining = this.maxUses;
          this._reloading = false;
        } else if (
          this.maxUses !== null &&
          this.usesRemaining <= 0 &&
          this.data.reloadTime &&
          (this.data.weaponType === 'GUN' || this.data.weaponType === 'BOW')
        ) {
          // Normal post-fire cooldown ended on an empty mag (or a recharging
          // bow's quiver) — kick off reload phase
          this._reloading = true;
          this.cooldownTimer = this.data.reloadTime;
          this._reloadTicksPlayed = 0;
          this._reloadTicksPending = 0;
        }
      }
    }

    // Update gem-wand charging (hold to cast). Auto-completion handled by MagicSystem.
    if (this.isCharging && this.data.gemWand) {
      this.chargeTime += deltaTime;
      // Cap at the wand's required charge time (prevents runaway accumulation)
      if (this.chargeTime > this.data.chargeTime) {
        this.chargeTime = this.data.chargeTime;
      }
    }

    // Charge hammer (Crystal Maul): hold-to-charge mega-attack, auto-fires via main.js.
    if (this.isCharging && this.data.chargeHammer) {
      this.chargeTime += deltaTime;
      if (this.chargeTime > this.data.chargeTime) this.chargeTime = this.data.chargeTime;
    }

    // Bat windup: accumulate toward the full 270° charge, capped (BatSystem
    // reads chargeTime/data.chargeTime as the windup ratio).
    if (this.isCharging && this.data.batCharge) {
      this.chargeTime += deltaTime;
      if (this.chargeTime > this.data.chargeTime) this.chargeTime = this.data.chargeTime;
    }

    // Update bow charging (hold to charge) — also applies to guns flagged requiresCharge
    if (this.isCharging && (this.data.weaponType === 'BOW' || this.data.requiresCharge)) {
      this.chargeTime += deltaTime;
      if (this.chargeTime > this.maxChargeTime) {
        this.chargeTime = this.maxChargeTime; // Cap at max charge
      }
    }

    // Tick attack-phase movement lock (locksMovement weapons only)
    if (this.attackLockTimer > 0) {
      this.attackLockTimer -= deltaTime;
    }

    // Update windup (charge-up before attack)
    if (this.windupTimer > 0) {
      this.windupTimer -= deltaTime;

      // Windup complete - execute attack
      if (this.windupTimer <= 0 && this.windupActive && this.pendingPlayer) {
        this.windupActive = false;
        PlayerInputSystem.veerDizzySwing(this.pendingPlayer);
        const attack = this.executeAttack(this.pendingPlayer);
        this.pendingPlayer = null;

        // Start recovery cooldown
        this.cooldownTimer = this.data.recovery || this.data.cooldown || 0.5;

        // Lock movement through the attack flash for weapons that opt in
        if (this.data.locksMovement && attack) {
          const hits = Array.isArray(attack) ? attack : [attack];
          this.attackLockTimer = hits.reduce(
            (max, a) => Math.max(max, (a.delay || 0) + (a.duration || 0.15)),
            0
          );
        }

        return attack;
      }
    }

    return null;
  }

  canUse() {
    const cooldownReady = this.cooldownTimer <= 0 && !this.windupActive;

    // Bows + guns with a magazine: blocked when out of ammo
    if (
      this.maxUses !== null &&
      (this.data.weaponType === 'BOW' || this.data.weaponType === 'GUN')
    ) {
      return cooldownReady && this.usesRemaining > 0;
    }

    return cooldownReady;
  }

  use(player) {
    if (!this.canUse()) return null;

    // Utility items (like vault key, compass) have no attack behavior
    if (this.data.weaponType === 'UTILITY') {
      return null;
    }

    // Charge hammer: hold-to-charge mega-attack (once per room), identical lifecycle to gem wands.
    // Release before full charge cancels — no attack. Auto-fires shockwave when complete.
    // If the mega-attack has already been used this room, fall through to the normal melee path.
    if (this.data.chargeHammer && !this.chargeAttackUsed) {
      if (!this.isCharging) {
        this.isCharging = true;
        this.chargeTime = 0;
        this.chargingPlayer = player;
      }
      return null;
    }

    // Bat: hold-to-windup charge. BatSystem drives the rotating windup visual
    // and fires the release sweep on SPACE release (handleSpaceRelease).
    if (this.data.batCharge) {
      if (!this.isCharging) {
        this.isCharging = true;
        this.chargeTime = 0;
        this.chargingPlayer = player;
      }
      return null; // No attack while winding up — release fires the sweep
    }

    // Gem wands: hold-to-charge, auto-cast when chargeTime is reached (driven by MagicSystem).
    if (this.data.gemWand) {
      if (!this.isCharging) {
        this.isCharging = true;
        this.chargeTime = 0;
        this.chargingPlayer = player;
      }
      return null; // No attack while charging — MagicSystem fires it
    }

    // Bows (and chargeable guns) use the hold-to-charge system
    if (this.data.weaponType === 'BOW' || this.data.requiresCharge) {
      if (!this.isCharging) {
        this.isCharging = true;
        this.chargeTime = 0;
        this.chargingPlayer = player;
      }
      return null; // No attack while charging
    }

    // Check if weapon has windup (melee weapons typically do)
    let windup = this.data.windup || 0;

    // Apply melee windup reduction affinity (e.g. Red Warrior: 20% faster melee windup)
    const affinities = player && player.weaponAffinities;
    if (windup > 0 && affinities && affinities['melee'] && affinities['melee'].windupReduction) {
      windup *= (1 - affinities['melee'].windupReduction);
    }

    if (windup > 0) {
      // Start windup, attack will execute after windup completes
      this.windupTimer = windup;
      this.windupDuration = windup;
      this.windupActive = true;
      this.pendingPlayer = player;
      return null; // No immediate attack
    } else {
      // No windup - execute immediately
      const attack = this.executeAttack(player);

      // Set cooldown immediately for all weapons (including wands).
      // Proximity-based wands will reset cooldown in main.js if proximity check fails.
      // For guns whose mag just emptied, the reload phase begins automatically
      // when this normal cooldown reaches zero (see update()).
      let cooldown = this.data.recovery || this.data.cooldown || 0.5;
      // Apply gun fire rate bonus affinity (e.g. Yellow Mage: 20% faster gun fire rate)
      if (this.data.weaponType === 'GUN' && affinities && affinities['gun'] && affinities['gun'].fireRateBonus) {
        cooldown *= (1 - affinities['gun'].fireRateBonus);
      }
      this.cooldownTimer = cooldown;

      // Firing a gun dramatically slows the player; refreshed each shot so rapid fire stays slow.
      if (this.data.weaponType === 'GUN') {
        player.firingSlowTimer = Math.max(player.firingSlowTimer || 0, cooldown);
      }

      return attack;
    }
  }

  // Release charged weapon (called when player releases space)
  // Handles both bows and chargeable guns (requiresCharge flag).
  // A `requiresFullCharge` weapon (the slingshots) let go before its draw is
  // full cancels the draw: no shot, no ammo spent, no cooldown. Enemies,
  // which have no input cycle and loose at zero charge, pass
  // `ignoreFullCharge`.
  releaseBow({ ignoreFullCharge = false } = {}) {
    if (!this.isCharging) return null;
    const isBow = this.data.weaponType === 'BOW';
    const isChargeGun = this.data.requiresCharge && this.data.weaponType === 'GUN';
    if (!isBow && !isChargeGun) return null;

    const player = this.chargingPlayer;
    if (!player) {
      this.isCharging = false;
      return null;
    }

    // Calculate charge multiplier (0 to 1, where 1 = max charge = 2x speed)
    const chargeRatio = Math.min(this.chargeTime / this.maxChargeTime, 1.0);

    if (this.data.requiresFullCharge && chargeRatio < 1 && !ignoreFullCharge) {
      this.isCharging = false;
      this.chargeTime = 0;
      this.chargingPlayer = null;
      return null;
    }

    // Fire arrow with charge multiplier
    const attack = this.executeAttack(player, chargeRatio);

    // Store charge ratio for cooldown indicator
    this.lastChargeRatio = chargeRatio;

    // Reset charge state
    this.isCharging = false;
    this.chargeTime = 0;
    this.chargingPlayer = null;

    // Start cooldown (apply weapon affinity modifiers if player has them)
    let cooldown = this.data.cooldown || 0.5;
    const affinities = player && player.weaponAffinities;
    if (affinities && affinities['bow']) {
      if (affinities['bow'].cooldownReduction) cooldown *= (1 - affinities['bow'].cooldownReduction);
      if (affinities['bow'].cooldownPenalty)   cooldown *= (1 + affinities['bow'].cooldownPenalty);
    }
    // For chargeable guns whose mag just emptied, the reload phase begins
    // automatically when this normal cooldown reaches zero (see update()).
    this.cooldownTimer = cooldown;

    // Charge guns apply the same firing slow as instant guns.
    if (isChargeGun && player) {
      player.firingSlowTimer = Math.max(player.firingSlowTimer || 0, cooldown);
    }

    return attack;
  }

  // Called when space is released before the Crystal Maul charge completes.
  // Tap (<10% charge): treat as a regular melee attack so the weapon is usable
  //   before the mega-attack is committed. Kicks off the standard windup path.
  // Mid-charge release (>=10%): cancel with no attack (same as wand cancel).
  releaseChargeHammer() {
    if (!this.isCharging || !this.data.chargeHammer) return;
    const player = this.chargingPlayer;
    const chargeRatio = this.data.chargeTime > 0
      ? this.chargeTime / this.data.chargeTime
      : 0;
    this.isCharging = false;
    this.chargeTime = 0;
    this.chargingPlayer = null;
    if (chargeRatio < 0.10 && player && !this.windupActive && this.cooldownTimer <= 0) {
      let windup = this.data.windup || 0;
      const affinities = player.weaponAffinities;
      if (windup > 0 && affinities && affinities['melee'] && affinities['melee'].windupReduction) {
        windup *= (1 - affinities['melee'].windupReduction);
      }
      if (windup > 0) {
        this.windupTimer = windup;
        this.windupActive = true;
        this.pendingPlayer = player;
      }
    }
  }

  // Fires the charged mega-attack (shockwave). Called by main.js when chargeTime is complete.
  // Sets chargeAttackUsed so no further mega-attacks this room.
  fireChargeHammerAttack() {
    if (!this.isCharging || !this.data.chargeHammer) return null;
    const player = this.chargingPlayer;
    this.isCharging = false;
    this.chargeTime = 0;
    this.chargingPlayer = null;
    this.chargeAttackUsed = true;
    if (!player) return null;
    // Call the shockwave creator directly — avoids mutating the shared data object.
    // Inject the same subtype props that injectSubtype() would apply in createMeleeAttack,
    // so canSmash, electric, isBlade, isBlunt, isPickaxe, rollsRock, weaponLevel, cyclesExitLetter,
    // cyclesExitColor are preserved.
    const attacks = this.createMeleeShockwave(player);
    const props = {};
    if (this.data.weaponSubtype) props.weaponSubtype = this.data.weaponSubtype;
    if (this.data.electric) props.electric = this.data.electric;
    if (this.data.isBlade) props.isBlade = this.data.isBlade;
    if (this.data.isBlunt) props.isBlunt = this.data.isBlunt;
    if (this.data.canSmash) props.canSmash = this.data.canSmash;
    if (this.data.isPickaxe) props.isPickaxe = this.data.isPickaxe;
    if (this.data.rollsRock) props.rollsRock = true;
    if (this.data.weaponLevel) props.weaponLevel = this.data.weaponLevel;
    if (this.data.cyclesExitLetter) props.cyclesExitLetter = this.data.cyclesExitLetter;
    if (this.data.cyclesExitColor) props.cyclesExitColor = this.data.cyclesExitColor;
    const result = Array.isArray(attacks)
      ? attacks.map((a, idx) => {
          const merged = { ...a, ...props };
          if (idx > 0) { delete merged.cyclesExitLetter; delete merged.cyclesExitColor; }
          if (idx > 0 && props.lunge) delete merged.lunge;
          return merged;
        })
      : { ...attacks, ...props };
    this.cooldownTimer = this.data.recovery || 0.5;
    return result;
  }

  executeAttack(player, chargeRatio = 0) {
    // Return attack data based on weapon type
    switch (this.data.weaponType) {
      case 'GUN':
        return this.createBullets(player, chargeRatio);
      case 'MELEE':
        return this.createMeleeAttack(player);
      case 'BOW':
        // firesBullet: a bow-slot weapon (hold-to-draw, oil-compatible, equip-slot
        // quiver icon) whose payload is a straight bullet rather than a directional
        // arrow. Reuses the GUN bullet pipeline (ricochet, accuracy scatter, fixed
        // bulletChar) instead of createArrow. First user: Slingshot.
        return this.data.firesBullet
          ? this.createBullets(player, chargeRatio)
          : this.createArrow(player, chargeRatio);
      case 'WAND':
        return this.createWandAttack(player);
      default:
        return null;
    }
  }

  createBullets(player, chargeRatio = 0) {
    const bullets = [];
    const bulletCount = this.data.bulletCount || 1;
    // Gun training's technique ('accuracy') halves the spread and inaccuracy.
    const aim = this.trainedTechnique(player) === 'accuracy' ? 0.5 : 1;
    const spread = (bulletCount > 1 ? 0.3 : 0) * aim;
    const angle = Math.atan2(player.facing.y, player.facing.x);
    // Unique ID for this burst — lets same-burst bullets bypass enemy iframes
    const attackId = `burst_${_nextAttackId++}`;

    // One trigger pull = one ammo, regardless of pellet count or pattern
    if (this.maxUses !== null && this.usesRemaining > 0) {
      this.usesRemaining--;
      // Mag just emptied — clear reload SFX trackers so the next reload plays from tick 0
      if (this.usesRemaining <= 0) {
        this._reloadTicksPlayed = 0;
        this._reloadTicksPending = 0;
      }
    }

    // Charge-scaled chain count: 0% charge = 0 chains, 100% = 3 chains.
    // Only applied when the gun has requiresCharge + chain.
    let scaledChainCount = this.data.chainCount || 3;
    if (this.data.requiresCharge && this.data.chain) {
      scaledChainCount = Math.round(chargeRatio * 3);
    }

    // Oils apply to bows, daggers and spears only (oilAppliesTo) —
    // plain guns never read them. A BOW-classified weapon that fires bullets
    // (firesBullet, e.g. Slingshot) still counts as a bow here, mirroring
    // createSingleArrow's oil handling so an equipped oil isn't silently inert.
    const oil = this.data.weaponType === 'BOW' ? _readEquippedOilEffect(player) : { onHits: [], arrowSpeedMult: 1 };
    const primaryOnHit = this.data.onHit || oil.onHits[0] || null;
    const extraOnHit = this.data.onHit ? oil.onHits : oil.onHits.slice(1);

    // Special attack patterns
    if (this.data.attackPattern === 'burst') {
      return this.createBurstPattern(player);
    } else if (this.data.attackPattern === 'ring') {
      return this.createRingPattern(player);
    } else if (this.data.attackPattern === 'spiral') {
      return this.createSpiralPattern(player);
    } else if (this.data.attackPattern === 'wave') {
      return this.createWavePattern(player);
    }

    // Standard bullet spread
    for (let i = 0; i < bulletCount; i++) {
      // Add base spread for multi-bullet weapons, plus slight randomness for all bullets
      const baseSpread = (Math.random() - 0.5) * spread;
      const randomness = (Math.random() - 0.5) * (this.data.inaccuracy ?? 0.1) * aim;
      const spreadAngle = angle + baseSpread + randomness;

      // Spawn bullets slightly offset from player center (avoids hitting sapping enemies)
      const spawnOffset = 6;
      const spawnX = player.position.x + player.width / 2 + Math.cos(spreadAngle) * spawnOffset;
      const spawnY = player.position.y + player.height / 2 + Math.sin(spreadAngle) * spawnOffset;

      const bullet = {
        type: 'bullet',
        char: this.data.bulletChar || '·',
        drawAngle: spreadAngle,
        weaponChar: this.char,
        position: {
          x: spawnX,
          y: spawnY
        },
        velocity: {
          vx: Math.cos(spreadAngle) * (this.data.bulletSpeed || 300) * oil.arrowSpeedMult,
          vy: Math.sin(spreadAngle) * (this.data.bulletSpeed || 300) * oil.arrowSpeedMult
        },
        damage: this.data.damage,
        color: this.color,
        onHit: primaryOnHit,
        extraOnHit,
        electric: this.data.electric,
        homing: this.data.homing,
        keenAim: this.data.keenAim,  // re-aimed on spawn — see KeenAim.js
        plagueBurst: this.data.plagueBurst,  // poison cloud on hit — see WeaponEffectsSystem
        ensnares: this.data.ensnares,  // Bolo Launcher snare — see WeaponEffectsSystem
        spinRate: this.data.bulletSpin,  // glyph whirls in flight (Bolo Launcher)
        ricochet: this.data.ricochet,
        maxRicochets: this.data.maxRicochets || 3,
        wallNudgeDistance: this.data.wallNudgeDistance,  // per-weapon tangential wall-nudge override — see WallRicochetMechanic.tryTangentialNudge
        pierce: this.data.pierce,
        pierceHitEnemies: new Set(),  // enemies this shot already pierced — CombatSystem skips them
        split: this.data.split,
        splitCount: this.data.splitCount || 3,
        knockback: this.data.knockback,
        lifesteal: this.data.lifesteal,
        bulletRange: this.data.bulletRange, // authored range, else CombatSystem's default (#326)
        chain: this.data.chain && (!this.data.requiresCharge || scaledChainCount > 0),
        chainCount: scaledChainCount,
        explode: this.data.explode,
        explodeRadius: this.data.explodeRadius || 30,
        accuracy: this.data.accuracy,
        owner: player,
        shooterPlane: player.plane,
        attackId
      };

      // Orbital looping bullet: center advances along firing line, bullet revolves around it.
      if (this.data.loopOmega) armLoopingBullet(bullet, spreadAngle, this.data);

      bullets.push(bullet);
    }

    return bullets;
  }

  createBurstPattern(player) {
    // Fires 3 bullets in quick succession (handled by cooldown/timer in actual game)
    // For now, just create the bullets simultaneously
    const bullets = [];
    const angle = Math.atan2(player.facing.y, player.facing.x);
    const attackId = `burst_${_nextAttackId++}`;

    for (let i = 0; i < 3; i++) {
      const randomness = (Math.random() - 0.5) * 0.1; // ±0.05 radians (~3 degrees)
      const finalAngle = angle + randomness;

      // Spawn bullets slightly offset from player center (avoids hitting sapping enemies)
      const spawnOffset = 6;
      const spawnX = player.position.x + player.width / 2 + Math.cos(finalAngle) * spawnOffset;
      const spawnY = player.position.y + player.height / 2 + Math.sin(finalAngle) * spawnOffset;

      bullets.push({
        type: 'bullet',
        char: this.data.bulletChar || '·',
        drawAngle: finalAngle,
        weaponChar: this.char,
        position: {
          x: spawnX,
          y: spawnY
        },
        velocity: {
          vx: Math.cos(finalAngle) * (this.data.bulletSpeed || 300),
          vy: Math.sin(finalAngle) * (this.data.bulletSpeed || 300)
        },
        damage: this.data.damage,
        color: this.color,
        onHit: this.data.onHit,
        electric: this.data.electric,
        homing: this.data.homing,
        ricochet: this.data.ricochet,
        maxRicochets: this.data.maxRicochets || 3,
        wallNudgeDistance: this.data.wallNudgeDistance,  // per-weapon tangential wall-nudge override — see WallRicochetMechanic.tryTangentialNudge
        pierce: this.data.pierce,
        pierceHitEnemies: new Set(),  // enemies this shot already pierced — CombatSystem skips them
        split: this.data.split,
        splitCount: this.data.splitCount || 3,
        knockback: this.data.knockback,
        lifesteal: this.data.lifesteal,
        bulletRange: this.data.bulletRange, // authored range, else CombatSystem's default (#326)
        chain: this.data.chain,
        chainCount: this.data.chainCount || 3,
        explode: this.data.explode,
        explodeRadius: this.data.explodeRadius || 30,
        accuracy: this.data.accuracy,
        owner: player,
        shooterPlane: player.plane,
        attackId
      });
    }

    return bullets;
  }

  createRingPattern(player) {
    const bullets = [];
    const count = this.data.bulletCount || 8;
    const attackId = `burst_${_nextAttackId++}`;

    for (let i = 0; i < count; i++) {
      const baseAngle = (Math.PI * 2 / count) * i;
      const randomness = (Math.random() - 0.5) * 0.06; // ±0.03 radians (~2 degrees) - smaller for patterns
      const angle = baseAngle + randomness;

      // Spawn bullets slightly offset from player center (avoids hitting sapping enemies)
      const spawnOffset = 6;
      const spawnX = player.position.x + player.width / 2 + Math.cos(angle) * spawnOffset;
      const spawnY = player.position.y + player.height / 2 + Math.sin(angle) * spawnOffset;

      bullets.push({
        type: 'bullet',
        char: this.data.bulletChar || '·',
        drawAngle: angle,
        weaponChar: this.char,
        position: {
          x: spawnX,
          y: spawnY
        },
        velocity: {
          vx: Math.cos(angle) * (this.data.bulletSpeed || 250),
          vy: Math.sin(angle) * (this.data.bulletSpeed || 250)
        },
        damage: this.data.damage,
        color: this.color,
        onHit: this.data.onHit,
        electric: this.data.electric,
        homing: this.data.homing,
        ricochet: this.data.ricochet,
        maxRicochets: this.data.maxRicochets || 3,
        wallNudgeDistance: this.data.wallNudgeDistance,  // per-weapon tangential wall-nudge override — see WallRicochetMechanic.tryTangentialNudge
        pierce: this.data.pierce,
        pierceHitEnemies: new Set(),  // enemies this shot already pierced — CombatSystem skips them
        split: this.data.split,
        splitCount: this.data.splitCount || 3,
        knockback: this.data.knockback,
        lifesteal: this.data.lifesteal,
        bulletRange: this.data.bulletRange, // authored range, else CombatSystem's default (#326)
        chain: this.data.chain,
        chainCount: this.data.chainCount || 3,
        explode: this.data.explode,
        explodeRadius: this.data.explodeRadius || 30,
        accuracy: this.data.accuracy,
        owner: player,
        shooterPlane: player.plane,
        attackId
      });
    }

    return bullets;
  }

  createSpiralPattern(player) {
    const bullets = [];
    const count = this.data.bulletCount || 5;
    const baseAngle = Math.atan2(player.facing.y, player.facing.x);
    const attackId = `burst_${_nextAttackId++}`;

    for (let i = 0; i < count; i++) {
      const spiralAngle = baseAngle + (i * 0.4);
      const randomness = (Math.random() - 0.5) * 0.06; // ±0.03 radians (~2 degrees)
      const angle = spiralAngle + randomness;

      // Spawn bullets slightly offset from player center (avoids hitting sapping enemies)
      const spawnOffset = 6;
      const spawnX = player.position.x + player.width / 2 + Math.cos(angle) * spawnOffset;
      const spawnY = player.position.y + player.height / 2 + Math.sin(angle) * spawnOffset;

      bullets.push({
        type: 'bullet',
        char: this.data.bulletChar || '·',
        drawAngle: angle,
        weaponChar: this.char,
        position: {
          x: spawnX,
          y: spawnY
        },
        velocity: {
          vx: Math.cos(angle) * (this.data.bulletSpeed || 280),
          vy: Math.sin(angle) * (this.data.bulletSpeed || 280)
        },
        damage: this.data.damage,
        color: this.color,
        onHit: this.data.onHit,
        electric: this.data.electric,
        homing: this.data.homing,
        ricochet: this.data.ricochet,
        maxRicochets: this.data.maxRicochets || 3,
        wallNudgeDistance: this.data.wallNudgeDistance,  // per-weapon tangential wall-nudge override — see WallRicochetMechanic.tryTangentialNudge
        pierce: this.data.pierce,
        pierceHitEnemies: new Set(),  // enemies this shot already pierced — CombatSystem skips them
        split: this.data.split,
        splitCount: this.data.splitCount || 3,
        knockback: this.data.knockback,
        lifesteal: this.data.lifesteal,
        bulletRange: this.data.bulletRange, // authored range, else CombatSystem's default (#326)
        chain: this.data.chain,
        chainCount: this.data.chainCount || 3,
        explode: this.data.explode,
        explodeRadius: this.data.explodeRadius || 30,
        accuracy: this.data.accuracy,
        owner: player,
        shooterPlane: player.plane,
        attackId
      });
    }

    return bullets;
  }

  createWavePattern(player) {
    const bullets = [];
    const count = this.data.bulletCount || 5;
    const baseAngle = Math.atan2(player.facing.y, player.facing.x);
    const attackId = `burst_${_nextAttackId++}`;

    for (let i = 0; i < count; i++) {
      const spread = Math.sin(i * 0.5) * 0.6;
      const randomness = (Math.random() - 0.5) * 0.06; // ±0.03 radians (~2 degrees)
      const angle = baseAngle + spread + randomness;

      // Spawn bullets slightly offset from player center (avoids hitting sapping enemies)
      const spawnOffset = 6;
      const spawnX = player.position.x + player.width / 2 + Math.cos(angle) * spawnOffset;
      const spawnY = player.position.y + player.height / 2 + Math.sin(angle) * spawnOffset;

      bullets.push({
        type: 'bullet',
        char: this.data.bulletChar || '·',
        drawAngle: angle,
        weaponChar: this.char,
        position: {
          x: spawnX,
          y: spawnY
        },
        velocity: {
          vx: Math.cos(angle) * (this.data.bulletSpeed || 300),
          vy: Math.sin(angle) * (this.data.bulletSpeed || 300)
        },
        damage: this.data.damage,
        color: this.color,
        onHit: this.data.onHit,
        electric: this.data.electric,
        homing: this.data.homing,
        ricochet: this.data.ricochet,
        maxRicochets: this.data.maxRicochets || 3,
        wallNudgeDistance: this.data.wallNudgeDistance,  // per-weapon tangential wall-nudge override — see WallRicochetMechanic.tryTangentialNudge
        pierce: this.data.pierce,
        pierceHitEnemies: new Set(),  // enemies this shot already pierced — CombatSystem skips them
        split: this.data.split,
        splitCount: this.data.splitCount || 3,
        knockback: this.data.knockback,
        lifesteal: this.data.lifesteal,
        bulletRange: this.data.bulletRange, // authored range, else CombatSystem's default (#326)
        chain: this.data.chain,
        chainCount: this.data.chainCount || 3,
        explode: this.data.explode,
        explodeRadius: this.data.explodeRadius || 30,
        accuracy: this.data.accuracy,
        owner: player,
        shooterPlane: player.plane,
        attackId
      });
    }

    return bullets;
  }

  createMeleeAttack(player) {
    // Route to pattern-specific generators
    const pattern = this.data.attackPattern || 'default';
    const subtype = this.data.weaponSubtype; // e.g. 'hammer', 'axe', 'sword', etc.

    const injectSubtype = (result) => {
      const props = {};
      if (subtype) props.weaponSubtype = subtype;
      if (this.data.electric) props.electric = this.data.electric;
      if (this.data.isBlade) props.isBlade = this.data.isBlade;
      if (this.data.isBlunt) props.isBlunt = this.data.isBlunt;
      if (this.data.canSmash) props.canSmash = this.data.canSmash;
      if (this.data.isPickaxe) props.isPickaxe = this.data.isPickaxe;
      // breaksRock: a non-hammer blow that breaks Rock (resolveSmashRefusal):
      // the Flail, on every cell of its thrust. The Red Warrior's roll strikes
      // with it too (RollDamageMechanic).
      if (this.data.breaksRock) props.breaksRock = true;
      // Onyx Hammer: knocks an unbreakable rock loose (BoulderSystem.rollFromRest).
      if (this.data.rollsRock) props.rollsRock = true;
      if (this.data.weaponLevel) props.weaponLevel = this.data.weaponLevel;
      if (this.data.cyclesExitLetter) props.cyclesExitLetter = this.data.cyclesExitLetter;
      if (this.data.cyclesExitColor) props.cyclesExitColor = this.data.cyclesExitColor;
      if (this.data.randomOnHit) props.randomOnHit = this.data.randomOnHit;
      // WeaponEffectsSystem.onMeleeHit flags (Ice Hammer, Vine Whip, Rootstaff)
      if (this.data.shattersFrozen) props.shattersFrozen = true;
      if (this.data.healOnKill) props.healOnKill = this.data.healOnKill;
      if (this.data.pullsDisarmedGear) props.pullsDisarmedGear = true;
      if (this.data.rootDuration) props.rootDuration = this.data.rootDuration;
      // WeaponEffectsSystem.onObjectHit flag (Cinder Hammer)
      if (this.data.fellsToDust) props.fellsToDust = this.data.fellsToDust;
      // TheChainedSystem.onStapleHit flag (Cinder Hammer)
      if (this.data.breaksChains) props.breaksChains = true;
      // affinityDamageBonus flag (Holy Hammer): double damage against an affinity
      if (this.data.slaysAffinity) props.slaysAffinity = this.data.slaysAffinity;
      // A data-set lungeSpeed carries the wielder along the swing's facing
      // (Pearl Dagger, onto its keen-aimed target). CombatSystem applies any
      // attack.lunge to the owner; the hammer ring builds its own, so it's
      // never overwritten here. Multi-hit patterns lunge on the first hit only.
      const firstHit = Array.isArray(result) ? result[0] : result;
      if (this.data.lungeSpeed && firstHit && !firstHit.lunge) {
        const lungeAngle = Math.atan2(player.facing.y, player.facing.x);
        props.lunge = { vx: Math.cos(lungeAngle) * this.data.lungeSpeed, vy: Math.sin(lungeAngle) * this.data.lungeSpeed };
      }

      if (Object.keys(props).length === 0) return result;
      if (Array.isArray(result)) {
        return result.map((a, idx) => {
          const merged = { ...a, ...props };
          if (idx > 0) { delete merged.cyclesExitLetter; delete merged.cyclesExitColor; }
          return merged;
        });
      }
      return { ...result, ...props };
    };

    switch (pattern) {
      case 'arc':
        return injectSubtype(this.createMeleeArc(player));
      case 'axe':
        return injectSubtype(this.createMeleeSweep(player));
      case 'sweep':
        return injectSubtype(this.createMeleeSweep(player));
      case 'shockwave':
        return injectSubtype(this.createMeleeShockwave(player));
      case 'hammerRing':
        return injectSubtype(this.createMeleeHammerRing(player));
      case 'thrust':
        return injectSubtype(this.createMeleeThrust(player));
      case 'multistab':
        return injectSubtype(this.createMeleeMultistab(player));
      case 'whipcrack':
        return injectSubtype(this.createMeleeWhipcrack(player));
      case 'morningStar': {
        // injectSubtype stamps the item's subtype ('whip') on every hit; the
        // head is a hammer blow, so it gets its own back afterwards.
        const hits = injectSubtype(this.createMeleeMorningStar(player));
        hits[hits.length - 1].weaponSubtype = 'hammer';
        return hits;
      }
      case 'slam':
        return injectSubtype(this.createMeleeSlam(player));
      default:
        // Default single-hit attack. Fall back to the weapon's own glyph
        // (rather than '█') so the player AND any enemy wielding the same
        // weapon both swing a visually distinct character — keeps player-NPC
        // animation parity while making sword vs. axe vs. spear readable.
        const range = this.data.range || 20;
        const defaultChar = this.data.meleeChar || this.data.char || '█';
        const defaultAngle = Math.atan2(player.facing.y, player.facing.x);
        return injectSubtype({
          type: 'melee',
          char: defaultChar,
          drawAngle: this.getMeleeDrawAngle(defaultChar, defaultAngle),
          position: {
            x: player.position.x + player.facing.x * range,
            y: player.position.y + player.facing.y * range
          },
          width: this.data.attackWidth || GRID.CELL_SIZE,
          height: this.data.attackHeight || GRID.CELL_SIZE,
          damage: this.data.damage,
          duration: this.data.attackDuration || 0.1,
          color: this.color,
          onHit: this.data.onHit,
          electric: this.data.electric,
          knockback: this.data.knockback || 300,
          lifesteal: this.data.lifesteal,
          chain: this.data.chain,
          explode: this.data.explode,
          explodeRadius: this.data.explodeRadius || 40,
          owner: player,
        shooterPlane: player.plane
        });
    }
  }

  /**
   * The Weapons Master technique this carrier has earned for the weapon's
   * category, or null. Training is per-character and per-category; a category
   * with a technique trades away the usual +1 damage to get it (see
   * TRAINING_TECHNIQUES and CharacterSystem.applyGreenDamageModifier). Each
   * pattern builder decides what its own technique means.
   */
  trainedTechnique(player) {
    // Same category key as resolveWeaponCategory: the subtype, else the
    // weaponType (guns have no subtype).
    const category = this.data.weaponSubtype || this.data.weaponType;
    if (!category || !player?.trainedWeapons?.[category]) return null;
    return TRAINING_TECHNIQUES[category] || null;
  }

  createMeleeArc(player) {
    // 3-hit arc slash pattern (swords)
    const attacks = [];
    const baseAngle = Math.atan2(player.facing.y, player.facing.x);
    const distance = this.data.range || 20;
    const patternSpeed = this.data.patternSpeed || 0.05;

    const offsets = [-Math.PI / 4, 0, Math.PI / 4]; // -45°, 0°, +45°

    for (let i = 0; i < 3; i++) {
      const angle = baseAngle + offsets[i];
      const relX = Math.cos(angle) * distance;
      const relY = Math.sin(angle) * distance;

      const knockbackValue = this.data.knockback || 150;
      const meleeChar = this.data.meleeChar || '/';

      const drawScale = this.data.drawScale || 1.0;
      attacks.push({
        type: 'melee',
        char: meleeChar,
        drawAngle: this.getMeleeDrawAngle(meleeChar, angle),
        drawScale,
        position: { x: player.position.x + relX, y: player.position.y + relY },
        relX, relY,
        width: GRID.CELL_SIZE * drawScale,
        height: GRID.CELL_SIZE * drawScale,
        damage: this.data.damage,
        duration: 0.1,
        delay: i * patternSpeed,
        color: this.color,
        onHit: this.data.onHit,
        knockback: knockbackValue,
        lifesteal: this.data.lifesteal,
        owner: player,
        shooterPlane: player.plane
      });
    }

    return attacks;
  }

  createMeleeSweep(player) {
    // 5-position horizontal sweep (axes)
    const attacks = [];
    const baseAngle = Math.atan2(player.facing.y, player.facing.x);
    const distance = this.data.range || 20;
    const patternSpeed = this.data.patternSpeed || 0.04;

    const offsets = [-Math.PI / 2, -Math.PI / 4, 0, Math.PI / 4, Math.PI / 2]; // Left to right

    for (let i = 0; i < 5; i++) {
      const angle = baseAngle + offsets[i];
      const relX = Math.cos(angle) * distance;
      const relY = Math.sin(angle) * distance;
      const meleeChar = this.data.meleeChar || '═';

      attacks.push({
        type: 'melee',
        char: meleeChar,
        drawAngle: this.getMeleeDrawAngle(meleeChar, angle),
        position: { x: player.position.x + relX, y: player.position.y + relY },
        relX, relY,
        width: GRID.CELL_SIZE,
        height: GRID.CELL_SIZE,
        damage: this.data.damage,
        duration: 0.1,
        delay: i * patternSpeed,
        color: this.color,
        onHit: this.data.onHit,
        knockback: this.data.knockback || 300,
        owner: player,
        shooterPlane: player.plane
      });
    }

    return attacks;
  }

  createMeleeHammerRing(player) {
    // Two things are drawn, and they are not in the same place. The weapon's own
    // glyph is held over the carrier's head, read off the owner's root every
    // frame (drawAboveOwner) so it rides the strike hop; the struck cell draws
    // its own mark (strikeChar), because a blow whose glyph has left the hitbox
    // would otherwise land somewhere the player was never shown. The same
    // above-head glyph is also what ExploreRenderer shows during the windup
    // that precedes this attack (gated on windupActive + attackPattern
    // 'hammerRing'), so the hammer is already raised by the time this object
    // exists — this only adds the impact-frame burst at the struck cell.
    // Movement is locked by locksMovement + attackLockTimer for the flash duration.
    const facingAngle = Math.atan2(player.facing.y, player.facing.x);
    // The strike lands on the cell the carrier is facing — directly in front,
    // never a step beyond it. The weapon's data `range` says what it can be
    // swung at, not where this blow falls, so the hammer's reach is one cell flat.
    const range = GRID.CELL_SIZE;
    // Mild forward hop at the moment of the strike — the carrier commits weight
    // into the blow. Friction eats it inside the flash (~1 cell of travel at the
    // default), so it reads as a lunge, not a dash.
    const lungeSpeed = this.data.lungeSpeed ?? HAMMER_LUNGE_SPEED;

    return {
      type: 'melee',
      char: this.data.char,
      drawAboveOwner: true,
      strikeChar: HAMMER_STRIKE_CHAR,
      lunge: {
        vx: Math.cos(facingAngle) * lungeSpeed,
        vy: Math.sin(facingAngle) * lungeSpeed,
      },
      position: {
        x: player.position.x + Math.cos(facingAngle) * range,
        y: player.position.y + Math.sin(facingAngle) * range,
      },
      width: GRID.CELL_SIZE,
      height: GRID.CELL_SIZE,
      damage: this.data.damage,
      duration: 0.15,
      delay: 0,
      color: this.color,
      onHit: this.data.onHit,
      knockback: this.data.knockback || 300,
      owner: player,
      shooterPlane: player.plane,
      strikeScale: HAMMER_STRIKE_SCALE,
      strikeFlashDuration: HAMMER_STRIKE_FLASH_DURATION,
      strikeFlashTimer: HAMMER_STRIKE_FLASH_DURATION,
    };
  }

  createMeleeShockwave(player) {
    // One blow, not a timed AoE. The hit is a single square centered on the
    // carrier, `impactSize` cells on a side (the weapon's Impact Size,
    // GLOSSARY.md) — everything inside it is struck once, at the instant of
    // impact. The expanding ring this hit starts (triggerShockwave →
    // WeaponEffectsSystem.startShockwave) deals no damage: it only shakes the
    // background and knocks enemies back as it sweeps past them. The blow
    // lands with the hammer's ✷ burst, drawn at the box's center (the
    // carrier's cell), as a hammerRing's lands on the cell it strikes.
    const cs = GRID.CELL_SIZE;
    const impactSize = this.data.impactSize ?? DEFAULT_IMPACT_SIZE;
    const side = impactSize * cs;
    // Offset of the box's top-left from the carrier's cell, so the box is
    // centered on the carrier whatever its size.
    const relX = -(side - cs) / 2;
    const relY = -(side - cs) / 2;
    const cx = player.position.x + cs / 2;
    const cy = player.position.y + cs / 2;

    return [{
      type: 'melee',
      char: this.data.char,
      drawAboveOwner: true,
      strikeChar: HAMMER_STRIKE_CHAR,
      strikeScale: HAMMER_STRIKE_SCALE,
      strikeFlashDuration: HAMMER_STRIKE_FLASH_DURATION,
      strikeFlashTimer: HAMMER_STRIKE_FLASH_DURATION,
      position: { x: player.position.x + relX, y: player.position.y + relY },
      relX, relY,
      width: side,
      height: side,
      damage: this.data.damage,
      duration: 0.15,
      delay: 0,
      color: this.color,
      onHit: this.data.onHit,
      knockback: this.data.knockback || 150,
      explode: this.data.explode,
      explodeRadius: this.data.explodeRadius,
      explodeLabel: this.data.explodeLabel,
      owner: player,
      shooterPlane: player.plane,
      triggerShockwave: true,
      shockwaveOrigin: { x: cx, y: cy },
      shockwaveColor: this.color,
      shockwaveKnockback: this.data.shockwaveKnockback ?? SHOCKWAVE_KNOCKBACK,
    }];
  }

  createMeleeThrust(player) {
    // Linear forward thrust (spears)
    const attacks = [];
    const baseAngle = Math.atan2(player.facing.y, player.facing.x);
    const patternSpeed = this.data.patternSpeed || 0.05;

    const thrustChar = this.data.meleeChar || '→';
    const thrustDrawAngle = this.getMeleeDrawAngle(thrustChar, baseAngle);
    const facingX = Math.cos(baseAngle);
    // A spear takes oils the way a dagger does: the weapon's own onHit stays
    // primary and every equipped oil rides along as extraOnHit (bug #183).
    const oilOnHits = this.data.weaponSubtype === 'spear' ? _readEquippedOilEffect(player, false).onHits : [];
    const primaryOnHit = this.data.onHit || oilOnHits[0] || null;
    const extraOnHit = this.data.onHit ? oilOnHits : oilOnHits.slice(1);
    const facingY = Math.sin(baseAngle);

    for (let i = 1; i <= 3; i++) {
      const distance = i * GRID.CELL_SIZE;
      const relX = facingX * distance;
      const relY = facingY * distance;

      attacks.push({
        type: 'melee',
        char: thrustChar,
        drawAngle: thrustDrawAngle,
        position: { x: player.position.x + relX, y: player.position.y + relY },
        relX, relY,
        width: GRID.CELL_SIZE,
        height: GRID.CELL_SIZE,
        damage: this.data.damage,
        duration: 0.1,
        delay: (i - 1) * patternSpeed,
        color: this.color,
        onHit: primaryOnHit,
        extraOnHit,
        knockback: this.data.knockback ?? 300, // a spear's is 0 (SUBTYPE_DEFAULTS)
        facing: { x: facingX, y: facingY },
        distanceCrit: i === 3 && (this.data.distanceCrit || false),
        owner: player,
        shooterPlane: player.plane
      });
    }

    return attacks;
  }

  createMeleeMultistab(player) {
    // Rapid short-range stabs half a cell in front of the player (daggers).
    // Glyph is the weapon's own char rotated to face the attack direction.
    const attacks = [];
    const baseAngle = Math.atan2(player.facing.y, player.facing.x);
    const distance = this.data.range ?? GRID.CELL_SIZE * 0.5;
    const patternSpeed = this.data.patternSpeed || 0.05;
    // A stab is a single strike by default. `doubleHit` is the opt-in variable
    // that turns one swing into a two-stab combo — deliberately off on the base
    // dagger, which stabs once like any other melee weapon. A weapon can carry
    // the flag in its own data, or the carrier can earn it for the whole
    // category from the Weapons Master.
    const subtype = this.data.weaponSubtype;
    const stabs = (this.data.doubleHit || this.trainedTechnique(player) === 'doubleHit') ? 2 : 1;
    // Both stabs of a double-hit share one burst id so the follow-up lands
    // inside the enemy iframes the first stab opened (same mechanism the
    // multi-bullet weapons use). Without it the second stab is cosmetic.
    const attackId = stabs > 1 ? `burst_${_nextAttackId++}` : undefined;

    // Daggers benefit from oil augments (onHit only — speed is bow-specific).
    // The weapon's own onHit is always primary; every equipped oil onHit
    // applies too, as extraOnHit — spending a consumable slot on an oil must
    // never cost the dagger its own effect (bug #183).
    const isDagger = subtype === 'dagger';
    const oilOnHits = isDagger ? _readEquippedOilEffect(player, false).onHits : [];
    const primaryOnHit = this.data.onHit || oilOnHits[0] || null;
    const extraOnHit = this.data.onHit ? oilOnHits : oilOnHits.slice(1);

    const relX = Math.cos(baseAngle) * distance;
    const relY = Math.sin(baseAngle) * distance;
    // Fixed category default, matching every other pattern builder (sword
    // '/', axe/pickaxe '═', spear '→', whip '~') — falling back to the
    // weapon's own decorative pickup char (as this used to) breaks rotation
    // for any dagger whose glyph isn't in getMeleeDrawAngle's NATURAL_ANGLES
    // table (e.g. Icicle '⍖', Hook Sword '⌠' never rotated).
    const multistabChar = this.data.meleeChar || '↾';
    const multistabDrawAngle = this.getMeleeDrawAngle(multistabChar, baseAngle);
    // Combo finisher: only the final stab applies knockback (and full hitstop).
    // Any earlier stab uses a light hitstop so it doesn't eat the finisher's
    // 0.2s knockback window the way stacked full hitstops do.
    for (let i = 0; i < stabs; i++) {
      const isFinisher = (i === stabs - 1);
      attacks.push({
        type: 'melee',
        char: multistabChar,
        drawAngle: multistabDrawAngle,
        position: { x: player.position.x + relX, y: player.position.y + relY },
        relX, relY,
        width: GRID.CELL_SIZE * 0.75,
        height: GRID.CELL_SIZE * 0.75,
        damage: this.data.damage,
        duration: 0.08,
        delay: i * patternSpeed,
        color: this.color,
        onHit: primaryOnHit,
        extraOnHit,
        knockback: isFinisher ? (this.data.knockback || 350) : 0,
        hitstop: isFinisher ? 0.06 : 0.02,
        lifesteal: this.data.lifesteal,
        owner: player,
        shooterPlane: player.plane,
        attackId
      });
    }

    return attacks;
  }

  createMeleeWhipcrack(player) {
    // Long linear crack (whips)
    const attacks = [];
    const baseAngle = Math.atan2(player.facing.y, player.facing.x);
    const patternSpeed = this.data.patternSpeed || 0.02;
    const reach = this.data.whipReach || 5;  // crack segments, one cell each

    // What a plain whip does is take the weapon out of their hands (`disarm`);
    // it applies no status effect of its own. The stun is the whip category's
    // Weapons Master technique, earned in place of the usual +1 damage — and a
    // gem whip's own onHit (burn/freeze/poison/stun) always wins over it.
    const onHit = this.data.onHit
      || (this.trainedTechnique(player) === 'stun' ? 'stun' : undefined);

    const whipChar = this.data.meleeChar || '~';
    const whipDrawAngle = this.getMeleeDrawAngle(whipChar, baseAngle);
    for (let i = 1; i <= reach; i++) {
      const distance = i * GRID.CELL_SIZE;
      const relX = Math.cos(baseAngle) * distance;
      const relY = Math.sin(baseAngle) * distance;

      attacks.push({
        type: 'melee',
        char: whipChar,
        drawAngle: whipDrawAngle,
        position: { x: player.position.x + relX, y: player.position.y + relY },
        relX, relY,
        width: GRID.CELL_SIZE * 0.8,
        height: GRID.CELL_SIZE * 0.8,
        damage: this.data.damage,
        duration: 0.08,
        delay: (i - 1) * patternSpeed,
        color: this.color,
        onHit,
        electric: this.data.electric,
        disarm: this.data.disarm,
        knockback: this.data.knockback || 300,
        owner: player,
        shooterPlane: player.plane,
        // 1-indexed reach segment (1=nearest, 5=farthest) — lets segment-gated
        // fixtures (obj.minAttackSegment, CombatSystem's collision check)
        // react only to the whip's farthest crack, not its near segments.
        segmentIndex: i
      });
    }

    return attacks;
  }

  createMeleeMorningStar(player) {
    // A whipcrack whose farthest segment is the spiked head. The near cells
    // are the chain and hit like any whip (disarm, the trained stun); the head
    // hits like a hammer: hammer damage (data.headDamage), canSmash, the
    // hammer's impact burst, and — set by the caller after injectSubtype —
    // the hammer subtype, so it flips Tortoises, SMASHes frozen foes and
    // sends a Bumper flying. Each enemy meets one part of the lash: melee
    // hitboxes share no burst id, so a second hit would land in iframes.
    const attacks = this.createMeleeWhipcrack(player);
    const head = attacks[attacks.length - 1];
    Object.assign(head, {
      char: this.data.char,
      drawAngle: null, // the head is a ball, drawn upright — not a rotated lash cell
      width: GRID.CELL_SIZE,
      height: GRID.CELL_SIZE,
      damage: this.data.headDamage ?? this.data.damage,
      duration: 0.15,
      disarm: false,
      canSmash: true,
      strikeChar: HAMMER_STRIKE_CHAR,
      strikeScale: HAMMER_STRIKE_SCALE,
      strikeFlashDuration: HAMMER_STRIKE_FLASH_DURATION,
      strikeFlashTimer: HAMMER_STRIKE_FLASH_DURATION,
    });
    return attacks;
  }

  createMeleeSlam(player) {
    // Single massive strike with large hitbox (heavy blades)
    const baseAngle = Math.atan2(player.facing.y, player.facing.x);
    const distance = this.data.range || 24;
    const slamChar = this.data.meleeChar || '█';

    return {
      type: 'melee',
      char: slamChar,
      drawAngle: this.getMeleeDrawAngle(slamChar, baseAngle),
      position: {
        x: player.position.x + Math.cos(baseAngle) * distance,
        y: player.position.y + Math.sin(baseAngle) * distance
      },
      width: GRID.CELL_SIZE * 2,
      height: GRID.CELL_SIZE * 1.5,
      damage: this.data.damage,
      duration: 0.15,
      delay: 0,
      color: this.color,
      onHit: this.data.onHit,
      knockback: this.data.knockback || 300,
      owner: player,
      shooterPlane: player.plane ?? 0
    };
  }

  createArrow(player, chargeRatio = 0) {
    const angle = Math.atan2(player.facing.y, player.facing.x);
    const arrowCount = this.data.arrowCount || 1;
    const arrows = [];

    // Calculate speed multiplier from charge (1x to 2x)
    const speedMultiplier = 1.0 + chargeRatio; // 0% charge = 1x, 100% charge = 2x

    // Special patterns
    if (this.data.attackPattern === 'burst') {
      // Burst bow fires multiple arrows in sequence
      for (let i = 0; i < 3; i++) {
        arrows.push(this.createSingleArrow(player, angle, speedMultiplier));
      }
    } else {
      // Multi-shot or single arrow
      for (let i = 0; i < arrowCount; i++) {
        const spreadAngle = arrowCount > 1 ? angle + (i - Math.floor(arrowCount / 2)) * 0.3 : angle;
        arrows.push(this.createSingleArrow(player, spreadAngle, speedMultiplier));
      }
    }

    // Deplete one use per arrow fired so refunds (via pickup) match expenditure
    if (this.maxUses !== null && this.usesRemaining > 0) {
      this.usesRemaining = Math.max(0, this.usesRemaining - arrows.length);

      // If depleted, set a long cooldown to prevent further use — unless the
      // bow recharges (reloadTime: the Explosive Bow), whose post-fire
      // cooldown hands off to the reload phase in update() instead.
      if (this.usesRemaining <= 0 && !this.data.reloadTime) {
        this.cooldownTimer = 9999; // Effectively infinite until reset
      }
    }

    return arrows;
  }

  createSingleArrow(player, angle, speedMultiplier = 1.0) {
    // Add slight randomness to arrow direction
    const randomness = (Math.random() - 0.5) * 0.1; // ±0.05 radians (~3 degrees)
    const finalAngle = angle + randomness;

    // Equipped oil augment (Slick = +speed, Fire/Frost/Drowse = onHit). The
    // bow's own onHit is always primary; every equipped oil onHit applies too,
    // as extraOnHit — spending a consumable slot on an oil must never cost
    // the bow its own effect (bug #183).
    const oil = _readEquippedOilEffect(player);
    const primaryOnHit = this.data.onHit || oil.onHits[0] || null;
    const extraOnHit = this.data.onHit ? oil.onHits : oil.onHits.slice(1);

    // Apply speed multiplier from charge
    const baseSpeed = this.data.arrowSpeed || 250;
    const finalSpeed = baseSpeed * speedMultiplier * oil.arrowSpeedMult;

    // Calculate arrow character based on direction
    const arrowChar = arrowCharForAngle(finalAngle);

    // Spawn arrows slightly offset from player center (avoids hitting sapping enemies)
    const spawnOffset = 6;
    const spawnX = player.position.x + player.width / 2 + Math.cos(finalAngle) * spawnOffset;
    const spawnY = player.position.y + player.height / 2 + Math.sin(finalAngle) * spawnOffset;

    const isBoomerang = !!this.data.boomerang;
    // Outbound travel distance and enemy-to-enemy ricochet budget both scale with
    // bow charge (speedMultiplier = 1 + chargeRatio). Duration is derived from the
    // desired cell-distance divided by the actual flight speed, so the throw
    // distance is exact regardless of charge/oil speed effects on finalSpeed.
    const chargeRatio = Math.max(0, Math.min(1, speedMultiplier - 1));
    const boomerangMinCells = this.data.boomerangMinCells ?? 1;
    const boomerangMaxCells = this.data.boomerangMaxCells ?? 5;
    const boomerangTravelDistance =
      (boomerangMinCells + chargeRatio * (boomerangMaxCells - boomerangMinCells)) * GRID.CELL_SIZE;
    const boomerangTimer = isBoomerang ? boomerangTravelDistance / finalSpeed : 0;
    const boomerangBounces = isBoomerang
      ? Math.round(chargeRatio * (this.data.boomerangMaxRicochets ?? 3))
      : 0;

    return {
      type: 'arrow',
      char: isBoomerang ? this.char : arrowChar,
      weaponChar: this.data.bombBlast ? null : this.char,  // a Bomb arrow is spent on detonation, never picked back up
      position: {
        x: spawnX,
        y: spawnY
      },
      velocity: {
        vx: Math.cos(finalAngle) * finalSpeed,
        vy: Math.sin(finalAngle) * finalSpeed
      },
      damage: this.data.damage,
      color: this.color,
      onHit: primaryOnHit,
      extraOnHit,
      electric: this.data.electric,
      homing: this.data.homing,
      knockback: this.data.knockback,
      pierce: this.data.pierce || isBoomerang,  // Boomerang: pierce so wall/single-hit doesn't despawn it
      pierceHitEnemies: new Set(),  // enemies this shot already pierced — CombatSystem skips them
      wallNudgeDistance: this.data.wallNudgeDistance,  // per-weapon tangential wall-nudge override — see WallRicochetMechanic.tryTangentialNudge
      split: this.data.split,
      splitCount: this.data.splitCount || 3,
      explode: this.data.explode,
      explodeRadius: this.data.explodeRadius || 35,
      bombBlast: this.data.bombBlast,
      chain: this.data.chain,
      chainCount: this.data.chainCount || 2,
      shooterPlane: player.plane,
      owner: player,
      // Boomerang state
      boomerang: isBoomerang,
      boomerangTimer,                                   // counts down to return-mode flip
      boomerangHitDefer: this.data.boomerangHitDefer,
      chainRadius: this.data.chainRadius,
      boomerangStun: this.data.boomerangStun !== false, // Chakram: false — never stuns
      ricochetDamage: !!this.data.ricochetDamage,       // Chakram: every bounce deals damage
      boomerangReturning: false,
      boomerangHasHitFirst: false,
      boomerangBounceTarget: null,                      // enemy locked by post-hit bounce homing
      boomerangBouncesLeft: boomerangBounces,           // charge-scaled enemy-to-enemy ricochet budget
      drawAngle: isBoomerang ? 0 : undefined
    };
  }

  getMeleeDrawAngle(char, attackAngle) {
    // Maps each char to the attackAngle at which it looks correct without rotation.
    // drawAngle = attackAngle - naturalAngle is then applied as a canvas rotation.
    //
    // Examples:
    //   '|' looks correct (vertical) when attacking up (-π/2) → naturalAngle = -π/2
    //   '→' looks correct (rightward) when attacking right (0) → naturalAngle = 0
    //   '/' looks correct (up-right diagonal) when attacking up-right (-π/4) → naturalAngle = -π/4
    const NATURAL_ANGLES = {
      '|':  -Math.PI / 2,
      '═':  -Math.PI / 2,
      '-':  0,
      '║':  0,
      '/':  -Math.PI / 4,
      '\\': Math.PI / 4,
      '~':  0,
      '→':  0,
      '←':  Math.PI,
      '↑':  -Math.PI / 2,
      '↓':  Math.PI / 2,
      '↾':  -Math.PI / 2,
    };
    const naturalAngle = NATURAL_ANGLES[char];
    return naturalAngle !== undefined ? attackAngle - naturalAngle : null;
  }

  createWandAttack(player) {
    // Gem wands route through the magic-meter system, not the per-room use system.
    if (this.data.gemWand) {
      return this.createGemWandAttack(player);
    }

    // Check uses remaining for limited-use wands
    if (this.wandUsesRemaining !== null && this.wandUsesRemaining <= 0) {
      return null; // No attack if out of uses
    }

    // Wand-specific attack creation
    const wandType = this.char;

    switch (wandType) {
      case '\\': // Chaos Wand - proximity AOE damage
        return this.createChaosWandAttack(player);

      case '}': // Blind Wand - proximity AOE blind
        return this.createBlindWandAttack(player);

      case '>': // Transmutation Wand - polymorph bolt
        // Check uses remaining
        if (this.wandUsesRemaining !== null && this.wandUsesRemaining <= 0) {
          return null;
        }
        // Decrement uses
        if (this.wandUsesRemaining !== null) {
          this.wandUsesRemaining--;
        }
        return this.createTransmutationWandAttack(player);

      case '`': // Infusion Wand - electrical infusion missile
        // TODO: Implement in Phase 6
        return null;

      default:
        console.warn(`[WAND] Unknown wand type: ${wandType}`);
        return null;
    }
  }

  createChaosWandAttack(player) {
    // Chaos Wand requires proximity - must be near at least 1 enemy
    // This check will be done by the game/combat system, we just return the attack data
    const centerX = player.position.x + player.width / 2;
    const centerY = player.position.y + player.height / 2;

    return {
      type: 'chaos_wand',
      wandChar: this.char,
      wandName: this.data.name,
      position: { x: centerX, y: centerY },
      damage: this.data.damage,
      blastRadius: this.data.blastRadius,
      damageMin: this.data.damageMin, // Minimum damage at edge (25%)
      proximityRequired: this.data.proximityRequired,
      color: this.color,
      owner: player
    };
  }

  createBlindWandAttack(player) {
    // Blind Wand requires proximity - must be near at least 1 enemy
    const centerX = player.position.x + player.width / 2;
    const centerY = player.position.y + player.height / 2;

    return {
      type: 'blind_wand',
      wandChar: this.char,
      wandName: this.data.name,
      position: { x: centerX, y: centerY },
      effectRadius: this.data.effectRadius,
      effectDuration: this.data.effectDuration,
      proximityRequired: this.data.proximityRequired,
      color: this.color,
      owner: player
    };
  }

  createGemWandAttack(player) {
    // Phase 1: placeholder cast — returns a tagged attack object that MagicSystem
    // intercepts to deduct mana and emit a floating-text effect. Real spell logic
    // (fire AOE, blizzard, chain stun, blind cone, grass circle, charm AOE) lands
    // in Phase 2.
    const centerX = player.position.x + player.width / 2;
    const centerY = player.position.y + player.height / 2;

    return {
      type: 'gem_wand_cast',
      wandChar: this.char,
      wandName: this.data.name,
      spellEffect: this.data.spellEffect,
      manaCost: this.data.manaCost,
      position: { x: centerX, y: centerY },
      facing: { x: player.facing.x, y: player.facing.y },
      color: this.color,
      owner: player
    };
  }

  createTransmutationWandAttack(player) {
    // Transmutation Wand fires a purple polymorph bolt
    const angle = Math.atan2(player.facing.y, player.facing.x);

    // Spawn offset from player center
    const spawnOffset = 6;
    const spawnX = player.position.x + player.width / 2 + Math.cos(angle) * spawnOffset;
    const spawnY = player.position.y + player.height / 2 + Math.sin(angle) * spawnOffset;

    const speed = this.data.projectileSpeed || 180;

    return {
      type: 'transmutation_bolt',
      magic: true,
      char: '>',
      wandChar: this.char,
      wandName: this.data.name,
      position: { x: spawnX, y: spawnY },
      velocity: {
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed
      },
      color: this.color,
      owner: player
    };
  }

  // Gem-wand cast: returns attack data once chargeTime has reached data.chargeTime.
  // Caller (MagicSystem) is responsible for the mana check + deduction.
  releaseGemWand() {
    if (!this.isCharging || !this.data.gemWand) return null;
    if (this.chargeTime < this.data.chargeTime) return null;

    const player = this.chargingPlayer;
    if (!player) {
      this.isCharging = false;
      this.chargeTime = 0;
      return null;
    }

    const attack = this.executeAttack(player);

    this.isCharging = false;
    this.chargeTime = 0;
    this.chargingPlayer = null;
    this.cooldownTimer = this.data.recovery || 0.5;

    return attack;
  }

  // Spent: a trap with no charges left, or a gun or bow out of ammo that
  // never reloads (a thrown boomerang until it comes back). SPACE with a
  // spent item in hand throws the Punch, as with empty hands.
  isSpent() {
    const data = this.data;
    if (data.type === 'TRAP') return this.charges !== null && this.charges <= 0;
    return (data.weaponType === 'GUN' || data.weaponType === 'BOW')
      && this.maxUses !== null && this.usesRemaining <= 0 && !data.reloadTime;
  }

  // No shot to fire right now: an empty bow/gun (spent, or waiting on its
  // reload) or a limited wand used up for this room. A press then fires
  // nothing, so SPACE is free to touch a background object instead.
  isOutOfAmmo() {
    const data = this.data;
    const emptyMag = (data.weaponType === 'GUN' || data.weaponType === 'BOW')
      && this.maxUses !== null && this.usesRemaining <= 0;
    const emptyWand = this.wandUsesRemaining !== null && this.wandUsesRemaining <= 0;
    return emptyMag || emptyWand;
  }

  // AoE melee — the explode-on-hit maces/hammers and every shockwave swing —
  // must hold its windup the way a gem wand holds its charge: SPACE stays down
  // until the swing fires, and letting go early drops it (cancelHeldWindup).
  // The Crystal Maul is excluded; it has its own hold-to-charge mega-attack.
  holdsWindup() {
    const data = this.data;
    if (data.weaponType !== WEAPON_TYPES.MELEE || data.chargeHammer) return false;
    return !!data.explode || resolveWeaponDefaults(data).attackPattern === 'shockwave';
  }

  // SPACE released mid-windup on a weapon that holds it: the swing never
  // happens and nothing is spent. Returns true if a windup was dropped.
  cancelHeldWindup() {
    if (!this.windupActive || !this.holdsWindup()) return false;
    this.windupActive = false;
    this.windupTimer = 0;
    this.pendingPlayer = null;
    return true;
  }

  // The weapon left its carrier's hands (an enemy dropped it on stun, disarm
  // or death). An in-flight windup or charge holds the old carrier as
  // pendingPlayer/chargingPlayer — for an enemy, a position-only stand-in —
  // so it must not survive into the next hands, or the swing fires from the
  // old carrier with no velocity to recoil (bug #415).
  releaseCarrier() {
    this.windupActive = false;
    this.windupTimer = 0;
    this.pendingPlayer = null;
    this.isCharging = false;
    this.chargeTime = 0;
    this.chargingPlayer = null;
  }

  // Cancel a gem-wand charge in progress (e.g. player released space before completion).
  // No mana cost. Returns true if a charge was in progress and cancelled.
  cancelGemWandCharge() {
    if (!this.isCharging || !this.data.gemWand) return false;
    this.isCharging = false;
    this.chargeTime = 0;
    this.chargingPlayer = null;
    return true;
  }

  // Called when this weapon is being switched away from (player picks a different slot).
  // Cancels charge / windup, and forces any in-progress reload to restart from the beginning
  // when the player switches back.
  cancelChargeAndReload() {
    if (this.isCharging) {
      this.isCharging = false;
      this.chargeTime = 0;
      this.chargingPlayer = null;
    }
    if (this.windupActive) {
      this.windupActive = false;
      this.windupTimer = 0;
      this.pendingPlayer = null;
    }
    // If currently in the reload phase, restart it from the beginning.
    // (If still in the post-fire cooldown phase, leave it alone — the reload
    // will start fresh once that cooldown elapses.)
    if (this._reloading && this.data.reloadTime) {
      this.cooldownTimer = this.data.reloadTime;
      this._reloadTicksPlayed = 0;
      this._reloadTicksPending = 0;
    }
  }

  // R key: start the reload phase early on a gun whose magazine isn't full.
  // Same phase the empty-mag auto reload enters (update() above), so the
  // reload SFX, the BowChargeIndicator bar and the full-mag refill all follow
  // without anything new. Takes the full reloadTime however many rounds are
  // left. Refused mid-charge or mid-windup, so a held shot isn't thrown away.
  startManualReload() {
    if (this.data.weaponType !== 'GUN' || !this.data.reloadTime || this.maxUses === null) return false;
    if (this._reloading || this.usesRemaining >= this.maxUses) return false;
    if (this.isCharging || this.windupActive) return false;
    this._reloading = true;
    this.cooldownTimer = this.data.reloadTime;
    this._reloadTicksPlayed = 0;
    this._reloadTicksPending = 0;
    return true;
  }

  // Drain pending mechanical reload ticks (audio layer plays one SFX per tick).
  consumeReloadTicks() {
    const n = this._reloadTicksPending || 0;
    this._reloadTicksPending = 0;
    return n;
  }

  // Reset bow and wand uses when entering a new room or REST
  resetUses() {
    // Reset bow uses
    if (this.maxUses !== null) {
      this.usesRemaining = this.maxUses;
      // Also clear the infinite cooldown if bow was depleted
      if (this.cooldownTimer > 1000) {
        this.cooldownTimer = 0;
      }
      // A full magazine ends any reload in progress: the gun leaves the room
      // loaded rather than finishing a reload it no longer needs.
      if (this._reloading) {
        this._reloading = false;
        this.cooldownTimer = 0;
        this._reloadTicksPlayed = 0;
        this._reloadTicksPending = 0;
      }
    }

    // Reset wand uses
    if (this.maxUsesPerRoom !== null) {
      this.wandUsesRemaining = this.maxUsesPerRoom;
    }

    // Refill the Kunai bundle
    if (this.throwCharges !== null) {
      this.throwChargesRemaining = this.throwCharges;
    }
  }
}
