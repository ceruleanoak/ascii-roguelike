import { ZONES, ZONE_COLORS } from '../data/zones.js';
import { ROOM_TYPES } from '../game/GameConfig.js';
import { SECRET_PATTERNS } from '../data/exitLetters.js';

// Zone hazards (red lava, yellow storms + water, cyan ice + deep snow) step up
// every 3 depths — the same cadence as enemy difficulty (Enemy depthMultiplier,
// RoomGenerator maxEnemies). Depths 0-2 → 0, 3-5 → 1, 6-8 → 2, 9-11 → 3.
export const HAZARD_DEPTH_STEP = 3;
export function hazardStep(depth) {
  return Math.max(0, Math.floor((depth || 0) / HAZARD_DEPTH_STEP));
}

// Utility function to blend two hex colors
export function blendColors(color1, color2, percent) {
  // percent = 0 means 100% color1, percent = 1 means 100% color2
  const parseHex = (hex) => {
    const clean = hex.replace('#', '');
    return {
      r: parseInt(clean.substring(0, 2), 16),
      g: parseInt(clean.substring(2, 4), 16),
      b: parseInt(clean.substring(4, 6), 16)
    };
  };

  const c1 = parseHex(color1);
  const c2 = parseHex(color2);

  const r = Math.round(c1.r + (c2.r - c1.r) * percent);
  const g = Math.round(c1.g + (c2.g - c1.g) * percent);
  const b = Math.round(c1.b + (c2.b - c1.b) * percent);

  const toHex = (n) => {
    const hex = n.toString(16);
    return hex.length === 1 ? '0' + hex : hex;
  };

  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export class ZoneSystem {
  constructor() {
    this.currentZone = 'green'; // Default starting zone
    this.pathHistory = []; // Last 10 exit choices (objects with {letter, color, direction})
    this.roomsSinceRest = 0;

    // Gray zone unlock tracking (green zone only)
    this.consecutiveGreenRooms = 0;

    // Per-zone captive tracking
    this.lastColoredZone = null; // Track last colored zone (red/cyan/yellow)
    this.roomsClearedInCurrentZone = 0; // Rooms cleared in current colored zone
    this.clearedZones = new Set(); // Zones that have given their captive

    // Specific miniboss encounters (zone.bossPool entry IDs, e.g. 'giant_slime',
    // 'bone_legion') defeated this run. Persists across REST like clearedZones —
    // a beaten miniboss stays beaten until death resets the run. Encounter IDs
    // are unique across zones in BOSS_ENCOUNTERS, so a flat set is sufficient.
    this.defeatedMinibossEncounters = new Set();

    // Leshy chase tracking (green zone only)
    this.leshyChaseActive = false;
    this.leshyChaseCount = 0;
    this.leshyLastExitDirection = null; // 'north', 'east', 'west'
    this.leshyChaseNoCredit = false; // Leshy fled a burning bush: following doesn't tick

    // River-follow chase tracking (yellow zone only) — independent of Leshy's
    // fields above; tracks a distinct trigger (matching a room's river flow
    // direction on exit) and must not cross-contaminate with Leshy's state.
    this.riverChaseActive = false;
    this.riverChaseCount = 0;
    this.riverLastExitDirection = null; // 'north', 'east', 'west'

    // Boss tracking — persists for the entire run
    this.defeatedBosses = new Set(); // zones whose boss has been killed this run
    this.bossRoomPending = false;    // true once threshold reached, until room is generated
    // Zones whose Boss fight was started early, below bossDepth — the Frosted
    // Maw woken in the Aquifer's lake arena at cyan depth 1. Depth alone
    // would never re-force that Boss room after a character-swap respawn.
    this.engagedBosses = new Set();
  }

  recordExit(exitObject, direction = null) {
    this.pathHistory.push({
      letter: exitObject.letter,
      color: exitObject.color,
      direction // 'north' | 'east' | 'west' — ExitSystem._eastOwesOcean
    });
    if (this.pathHistory.length > 10) {
      this.pathHistory.shift(); // Keep only last 10
    }
  }

  /** Force the next call to checkZoneTransition() to return a specific zone. */
  forceNextZone(zone) {
    this._forcedZone = zone;
  }

  // Consuming read: clears any forced zone. Only the room-generation path in
  // enterExploreState may call this — every other reader (renderers, blend
  // helpers, room counters) must use peekZoneTransition() or the force set for
  // the NEXT room gets eaten mid-warp by a render frame.
  checkZoneTransition() {
    const zone = this.peekZoneTransition();
    this._forcedZone = null;
    return zone;
  }

  peekZoneTransition() {
    // Forced override (e.g. ridge north exit → gray zone)
    if (this._forcedZone) {
      return this._forcedZone;
    }

    // Gray zone is sticky: once entered, every transition stays gray until
    // resetOnRest()/resetOnDeath() restore green ("RETURN IS NOT GIVEN HERE.")
    if (this.currentZone === 'gray') {
      return 'gray';
    }

    // Gray zone: 10 consecutive rooms in green zone only
    if (this.consecutiveGreenRooms >= 10) {
      return 'gray';
    }

    // Completed zone (this zone's own boss already defeated, e.g. the Goo
    // Dragon at green L15): a single exit whose color points at another zone
    // transitions there immediately, skipping the usual 3-consecutive streak.
    // A completed zone's own rooms only ever offer 1 own-color exit anyway
    // (ExitSystem.assignExitColors), so the other 2 are always meant as an
    // immediate way out, not the start of a streak. Universal — applies to
    // whichever zone's defeatedBosses entry this is, not just green.
    if (this.defeatedBosses.has(this.currentZone) && this.pathHistory.length > 0) {
      const zone = ZONES[this.currentZone];
      const lastColor = this.pathHistory[this.pathHistory.length - 1].color;
      if (lastColor !== zone.exitColor) {
        const targetZone = Object.keys(ZONE_COLORS).find(c => ZONE_COLORS[c] === lastColor);
        if (targetZone && zone.alternativeZones.includes(targetZone)) {
          return targetZone;
        }
      }
    }

    // Inside a colored zone, an exit in that zone's own color keeps you there.
    // The 3-consecutive streak below is the requirement to ENTER a zone, not
    // to stay in it — without this, a zone entered via the completed-zone
    // shortcut above (1 exit, not 3) fell through to the green default on its
    // very next own-color exit (red A → red D landed in a green D room).
    // Blue/gray are excluded: blue's forced chain and gray's stickiness own
    // their own continuation rules.
    if (['red', 'cyan', 'yellow'].includes(this.currentZone) && this.pathHistory.length > 0) {
      const lastColor = this.pathHistory[this.pathHistory.length - 1].color;
      if (lastColor === ZONES[this.currentZone].exitColor) return this.currentZone;
    }

    // Color matching: 3 consecutive same color
    if (this.pathHistory.length >= 3) {
      const last3Colors = this.pathHistory.slice(-3).map(exit => exit.color);

      if (last3Colors.every(c => c === ZONE_COLORS.red)) return 'red';
      if (last3Colors.every(c => c === ZONE_COLORS.cyan)) return 'cyan';
      if (last3Colors.every(c => c === ZONE_COLORS.yellow)) return 'yellow';
    }

    return 'green'; // Default
  }

  getProgressionColor() {
    const currentZone = this.peekZoneTransition();
    const currentZoneColor = ZONES[currentZone].exitColor;

    if (this.pathHistory.length === 0) return null;

    // Check last 1-2 exits for progression pattern
    const last2 = this.pathHistory.slice(-2);

    // If last 2 both same non-zone color → mid-progression
    if (last2.length === 2 &&
        last2[0].color === last2[1].color &&
        last2[0].color !== currentZoneColor) {
      return last2[0].color;
    }

    // If last 1 is non-zone color → started progression
    const last1 = this.pathHistory[this.pathHistory.length - 1];
    if (last1.color !== currentZoneColor) {
      return last1.color;
    }

    return null; // No active progression
  }

  // Get progression blend data for visual transitions
  // Returns: { targetZone: string, blendPercent: number } or null
  getProgressionBlend() {
    const currentZone = this.peekZoneTransition();
    const currentZoneColor = ZONES[currentZone].exitColor;

    if (this.pathHistory.length === 0) {
      return null;
    }

    // Count consecutive matching colored exits (max 3 for full transition)
    let consecutiveCount = 0;
    let targetColor = null;

    for (let i = this.pathHistory.length - 1; i >= 0 && i >= this.pathHistory.length - 3; i--) {
      const exitColor = this.pathHistory[i].color;

      // Skip if it matches current zone (not a progression)
      if (exitColor === currentZoneColor) {
        break;
      }

      // First colored exit or matching previous
      if (targetColor === null) {
        targetColor = exitColor;
        consecutiveCount = 1;
      } else if (exitColor === targetColor) {
        consecutiveCount++;
      } else {
        break; // Different color, stop counting
      }
    }

    if (consecutiveCount === 0 || targetColor === null) {
      return null;
    }

    // Find target zone name from color
    let targetZone = null;
    for (const [zoneName, zoneData] of Object.entries(ZONES)) {
      if (zoneData.exitColor === targetColor) {
        targetZone = zoneName;
        break;
      }
    }

    if (!targetZone) {
      return null;
    }

    // Calculate blend percentage:
    // 1 exit = 25%, 2 exits = 50%, 3 exits = full zone transition (handled by checkZoneTransition)
    const blendPercent = consecutiveCount === 1 ? 0.25 : consecutiveCount === 2 ? 0.5 : 1.0;

    return {
      targetZone,
      blendPercent
    };
  }

  // Border stripe color for staging rooms: the 1st/2nd consecutive exit toward
  // another zone stripes the perimeter with that zone's border color, in step
  // with the background blend. Null outside a partial progression.
  getStagingStripeColor() {
    const progressionBlend = this.getProgressionBlend();
    if (!progressionBlend || progressionBlend.blendPercent >= 1) return null;
    return ZONES[progressionBlend.targetZone].borderColor;
  }

  incrementRoomCount() {
    this.roomsSinceRest++;

    // Track consecutive green zone rooms for gray zone unlock
    const currentZone = this.peekZoneTransition();
    if (currentZone === 'green') {
      this.consecutiveGreenRooms++;
    } else if (currentZone !== 'gray') {
      // Reset counter if entering colored zone (red/cyan/yellow)
      // Don't reset if already in gray zone (allow staying in gray)
      this.consecutiveGreenRooms = 0;
    }

    // River-follow chase must be completed within one continuous yellow-zone
    // visit — leaving yellow zone mid-streak drops the progress rather than
    // letting it resume later.
    if (currentZone !== 'yellow') {
      this.resetRiverChase();
    }
  }

  recordRoomClear(currentZone) {
    // Track captive progress based on current zone border color (where you ARE)
    // Not based on exit color - zone transitions happen after 3 consecutive colored exits
    // All zones except gray have captive tracking
    if (currentZone !== 'gray') {
      // If we entered a different zone, reset counter
      if (currentZone !== this.lastColoredZone) {
        this.lastColoredZone = currentZone;
        this.roomsClearedInCurrentZone = 0;
      }

      // Increment counter for current zone
      this.roomsClearedInCurrentZone++;
    }
  }

  shouldSpawnCaptive(currentZone, room) {
    // Gray zone doesn't have captive tracking
    if (currentZone === 'gray') {
      return false;
    }

    // Must have just defeated a miniboss (not the zone-ending boss)
    if (!room?.isMiniboss) {
      return false;
    }

    // Must not have already rescued captive from this zone
    if (this.clearedZones.has(currentZone)) {
      return false;
    }

    return true;
  }

  markZoneCleared(currentZone) {
    this.clearedZones.add(currentZone);
  }

  // ── Specific miniboss lockout ───────────────────────────────────────────────
  // Distinct from clearedZones (which only tracks the one-time captive reward,
  // set after the FIRST miniboss win). This tracks each individual bossPool
  // encounter so a zone with multiple minibosses (e.g. green's Giant Slime +
  // Goblin Army) keeps offering B rooms for the ones not yet beaten, and only
  // stops entirely once every pool entry has fallen.

  /** Record a specific bossPool encounter (e.g. 'giant_slime') as defeated this run. */
  markMinibossEncounterDefeated(encounterId) {
    if (encounterId) this.defeatedMinibossEncounters.add(encounterId);
  }

  /**
   * Dispatch hook for the room-clear handler: locks out the room's specific
   * miniboss encounter, if it had one. Separate from the one-time captive
   * award (shouldSpawnCaptive/markZoneCleared) — this fires on every miniboss
   * clear, not just the zone's first.
   */
  recordMinibossRoomClear(room) {
    if (room?.isMiniboss && room.bossEncounterId) {
      this.markMinibossEncounterDefeated(room.bossEncounterId);
    }
  }

  /** The zone's bossPool entries not yet defeated this run. */
  getAvailableBossPool(zone) {
    const pool = ZONES[zone]?.bossPool;
    if (!pool) return [];
    return pool.filter(id => !this.defeatedMinibossEncounters.has(id));
  }

  /**
   * True once a zone that HAS a defined bossPool has had every entry defeated
   * this run. Zones with no bossPool (e.g. yellow) are never "exhausted" —
   * they rely on the generic fallback boss instead, which isn't tracked here.
   */
  isMinibossPoolExhausted(zone) {
    const pool = ZONES[zone]?.bossPool;
    return !!pool && pool.length > 0 && this.getAvailableBossPool(zone).length === 0;
  }

  // ── Boss tracking ──────────────────────────────────────────────────────────

  /**
   * Returns true when the player has reached the boss depth threshold
   * for the given zone and the boss has not yet been defeated this run.
   */
  isBossReady(zone, depth) {
    if (this.defeatedBosses.has(zone)) return false;
    if (this.engagedBosses.has(zone)) return true;
    const threshold = ZONES[zone]?.bossDepth;
    if (!threshold) return false;
    return depth >= threshold;
  }

  /** A Boss fight began below bossDepth; the next fresh room in `zone` is its Boss room until it dies. */
  markBossEngaged(zone) {
    this.engagedBosses.add(zone);
  }

  markBossDefeated(zone) {
    this.defeatedBosses.add(zone);
    this.bossRoomPending = false;
  }

  /** Used by ExitSystem to prevent a defeated zone's color from appearing. */
  isZoneDefeated(zone) {
    return this.defeatedBosses.has(zone);
  }

  /** Green's zone Boss is the Goo Dragon (L15); its defeat opens the endgame exit rules. */
  isGooDragonDefeated() {
    return this.defeatedBosses.has('green');
  }

  /**
   * Zones that have a Boss (a bossDepth) whose Boss is still standing this
   * run. Once the Goo Dragon is down this is some subset of red/cyan/yellow —
   * the only colors ExitSystem may still paint on an exit. Gray and blue have
   * no Boss, so they never appear here.
   */
  undefeatedBossZones() {
    return Object.keys(ZONES).filter(z => ZONES[z].bossDepth != null && !this.defeatedBosses.has(z));
  }

  /** True once every zone Boss (green/red/cyan/yellow) has fallen this run. */
  allZoneBossesDefeated() {
    return this.undefeatedBossZones().length === 0;
  }

  // ── Miniboss gating (depth 9 mandatory encounter) ──────────────────────────

  /** True when the room being generated must be a forced miniboss room. */
  isMinibossRequired(zone, depth) {
    return zone !== 'gray' && depth === 9 && !this.clearedZones.has(zone);
  }

  /**
   * Zone-boss / miniboss room-type override, evaluated on every fresh room
   * entry — mid-EXPLORE transitions AND leaving REST. The leavingRest case
   * matters because a character-swap respawn preserves zoneDepths, so a
   * player who died in the boss room must walk straight back into it rather
   * than into a regular room at the same depth.
   *
   * Returns { roomType, isZoneBossRoom } when an override applies, else null.
   */
  resolveForcedRoomType(game, currentZone, roomTransition, leavingRest) {
    const enteringFreshRoom = roomTransition || leavingRest;
    if (!enteringFreshRoom) return null;
    const depth = game.zoneDepths[currentZone];

    if (this.isBossReady(currentZone, depth)) {
      console.log(`[Boss] Zone boss triggered for ${currentZone} at depth ${depth}`);
      // Transition boss music: anticipation mini-loop → full 5-track sequence.
      // If anticipation is running, bossSequencePending queues the switch at
      // the next track boundary; otherwise (fresh entry, e.g. post-respawn or
      // cheat menu) it starts immediately.
      game.audioSystem.scheduleBossSequence();
      return { roomType: ROOM_TYPES.BOSS, isZoneBossRoom: true };
    }

    if (this.isMinibossRequired(currentZone, depth)) {
      return { roomType: ROOM_TYPES.BOSS, isZoneBossRoom: false };
    }

    return null;
  }

  // ── Secret-pattern rewards (B-A-T, B-O-S-S, ...) ───────────────────────────

  /**
   * Dispatches a completed SECRET_PATTERNS room-type override. Called from
   * enterExploreState right after zoneDepths bookkeeping, before
   * resolveForcedRoomType runs — so a legacy rewardType override (e.g.
   * bat_belfry) replaces the room the completing exit itself leads to,
   * exactly as before.
   *
   * Sequence rewards (e.g. B-O-S-S's depth_jump) are NOT applied here —
   * see applySequenceReward, called later in the same transition, once
   * this room's own type/depth have already been resolved. The room
   * reached by the completing exit must still be a normal room for its
   * own letter; the reward only affects the *next* room entry.
   *
   * Returns { roomType } for the legacy rewardType-based rooms, or null.
   */
  applySecretPatternReward(game, secretPattern, zone) {
    if (!secretPattern) return null;
    const data = SECRET_PATTERNS[secretPattern];
    if (!data) return null;

    if (data.rewardType === 'bat_belfry') return { roomType: 'BAT_BELFRY' };
    return null;
  }

  /**
   * Applies a completed sequence's reward (currently only depth_jump).
   * Called from enterExploreState AFTER this transition's room has already
   * been resolved and generated, so the write to game.zoneDepths only
   * takes effect starting the *next* room entry — the room reached by the
   * completing exit itself stays a normal room for its own letter.
   */
  applySequenceReward(game, secretPattern, zone) {
    if (!secretPattern) return;
    const data = SECRET_PATTERNS[secretPattern];
    if (!data) return;

    const reward = data.sequence?.reward;
    if (reward?.kind === 'depth_jump') this._applyDepthJumpReward(game, zone, reward);
  }

  /**
   * B-O-S-S completion: jumps zoneDepths[zone] to just before (or, per
   * zoneOverrides, exactly at) the zone's bossDepth, so the *next*
   * resolveForcedRoomType call lands the player in the boss/miniboss room
   * exactly as if they'd walked there normally.
   */
  _applyDepthJumpReward(game, zone, reward) {
    const bossDepth = ZONES[zone]?.bossDepth;
    if (bossDepth == null) return;             // gray/blue: no zone boss, no-op
    if (this.defeatedBosses.has(zone)) return;  // boss already down: silent no-op
    const offset = reward.zoneOverrides?.[zone] ?? reward.depthOffset ?? 0;
    const targetDepth = bossDepth + offset;
    if ((game.zoneDepths[zone] || 0) >= targetDepth) return; // forward-only, never rewind
    game.zoneDepths[zone] = targetDepth;
  }

  /**
   * Pre-boss gate: depth (bossDepth - 1) cleared → north-only 'B' exit +
   * anticipation music. Uses >= (not ===) as a self-correcting safety net:
   * if the player somehow ends up clearing a non-boss room at or past
   * bossDepth with the boss still undefeated (e.g. depth-jump cheat,
   * corrupted state), the very next room is still forced to the boss via the
   * same gate rather than staying stuck.
   */
  applyPreBossGate(game) {
    const room = game.currentRoom;
    const zone = room.zone || 'green';
    const depth = game.zoneDepths[zone] || 0;
    const bossDepth = ZONES[zone]?.bossDepth;
    if (bossDepth == null || depth < bossDepth - 1 || this.defeatedBosses.has(zone)) return;
    game.preBossGateActive = true;
    room.exits.east = null;
    room.exits.west = null;
    // Color MUST match the current zone's exitColor so recordExit keeps
    // the streak intact in checkZoneTransition. ExploreRenderer paints
    // the pulse from preBossGateActive, not from this stored color.
    room.exits.north = { letter: 'B', color: ZONES[zone].exitColor, gate: true };
    // The room already generated (and may have raised a Barricade
    // across this same lane) before this retrofit existed to consult
    // it — clear any plug now blocking the forced gate (bug #298).
    game.barricadeSystem.liftForGate(room);
    game.audioSystem.startBossAnticipation();
  }

  /**
   * Re-raise the gates on a cleared gate room restored from REST. Retreating
   * south clears both gate flags and stops the anticipation music
   * (enterRestState), but the saved room comes back with its 'B' exit — so
   * without this the walk back north arrives to plain zone music, with no
   * gate pulse and no anticipation.
   */
  reapplyGatesOnRestore(game) {
    if (!game.currentRoom?.cleared) return;
    this.applyPreBossGate(game);
    this.applyPreMinibossGate(game);
    // A hero lost since this room was cleared can turn its north into the Dungeon.
    game.grayZoneSystem.applyForcedNorth();
  }

  /**
   * Depth-8 room clear steers the exit toward the depth-9 mandatory miniboss,
   * mirroring the pre-boss gate's north-only 'B' exit forcing.
   */
  applyPreMinibossGate(game) {
    const zone = game.currentRoom.zone || 'green';
    const depth = game.zoneDepths[zone] || 0;
    if (zone === 'gray' || depth !== 8 || game.preBossGateActive || this.clearedZones.has(zone)) return;
    game.preMinibossGateActive = true;
    game.currentRoom.exits.east = null;
    game.currentRoom.exits.west = null;
    game.currentRoom.exits.north = { letter: 'B', color: ZONES[zone].exitColor, gate: true };
    // Same retrofit-after-generation gap as the pre-boss gate: clear any
    // Barricade already standing across the forced lane (bug #298).
    game.barricadeSystem.liftForGate(game.currentRoom);
  }

  /** Clears both zone-boss and miniboss exit-forcing flags on room transition. */
  resetGates(game) {
    game.preBossGateActive = false;
    game.preMinibossGateActive = false;
  }

  resetOnRest() {
    this.roomsSinceRest = 0;
    this.consecutiveGreenRooms = 0; // Reset gray zone progress on rest
    this.currentZone = 'green';
    this.lastColoredZone = null;
    this.roomsClearedInCurrentZone = 0;
    this.resetLeshyChase(); // Reset chase tracking on rest
    this.resetRiverChase();
    // pathHistory persists (allows for letter pattern secrets)
    // clearedZones persists (captive rescues are permanent per run)
  }

  // `game` is optional (only needed to clear the rescued-Alchemist singleton
  // it owns, not tracked here) so existing no-arg callers stay valid.
  resetOnDeath(game) {
    // Full reset for new run
    this.roomsSinceRest = 0;
    this.consecutiveGreenRooms = 0;
    this.currentZone = 'green';
    this.pathHistory = [];
    this.lastColoredZone = null;
    this.roomsClearedInCurrentZone = 0;
    this.clearedZones.clear();
    this.defeatedMinibossEncounters.clear();
    this.defeatedBosses.clear();
    this.engagedBosses.clear();
    this.bossRoomPending = false;
    this.resetLeshyChase();
    this.resetRiverChase();
    // Quagmire captive reward (RoundCombatSystem._spawnAlchemistRescue) is a
    // per-run singleton like clearedZones above — clearing it lets a new run
    // roll the rescue outcome again instead of HutSystem finding him
    // pre-flagged `.rescued` from a run that already ended (bug #196).
    if (game) game.alchemistNPC = null;
  }

  // Get blended environment colors for current zone with progression
  getBlendedEnvironmentColors(currentZone) {
    const progressionBlend = this.getProgressionBlend();

    // No progression - return current zone colors as-is
    if (!progressionBlend) {
      return ZONES[currentZone].environmentColors;
    }

    // Blend between current zone and target zone
    const currentColors = ZONES[currentZone].environmentColors;
    const targetColors = ZONES[progressionBlend.targetZone].environmentColors;
    const percent = progressionBlend.blendPercent;

    return {
      grass: blendColors(currentColors.grass, targetColors.grass, percent),
      tree: blendColors(currentColors.tree, targetColors.tree, percent),
      background: blendColors(currentColors.background, targetColors.background, percent)
    };
  }

  // ===== Leshy Chase System (Green Zone Secret) =====

  /**
   * Start tracking a Leshy chase event
   * @param {string} exitDirection - 'north', 'east', or 'west'
   * @param {{credit?: boolean}} [opts] - credit false: the Leshy was burned
   *   out of hiding, so following it this room doesn't tick the count
   */
  startLeshyChase(exitDirection, { credit = true } = {}) {
    this.leshyChaseActive = true;
    this.leshyLastExitDirection = exitDirection;
    this.leshyChaseNoCredit = !credit;
  }

  /**
   * Record whether player followed Leshy through exit
   * @param {boolean} playerFollowed - true if player took same exit as Leshy
   * @returns {string} - 'leshyGrove' (3rd chase), 'continue' (1st/2nd chase), or 'failed' (wrong exit)
   */
  recordLeshyChase(playerFollowed) {
    if (!this.leshyChaseActive) {
      return 'failed';
    }

    if (playerFollowed) {
      // Burned out of its bush, the Leshy fled rather than led — the chase
      // carries on, but this room is not a tick.
      if (this.leshyChaseNoCredit) {
        this.leshyChaseNoCredit = false;
        return 'continue';
      }
      this.leshyChaseCount++;

      if (this.leshyChaseCount >= 3) {
        // 3rd consecutive chase - trigger Leshy Grove
        this.resetLeshyChase(); // Reset after successful grove entry
        return 'leshyGrove';
      } else {
        // 1st or 2nd chase - continue tracking
        return 'continue';
      }
    } else {
      // Player took different exit - chase failed, completely reset
      this.resetLeshyChase();
      return 'failed';
    }
  }

  /**
   * Reset all Leshy chase tracking
   */
  resetLeshyChase() {
    this.leshyChaseActive = false;
    this.leshyChaseCount = 0;
    this.leshyLastExitDirection = null;
    this.leshyChaseNoCredit = false;
  }

  // ===== River-Follow Chase System (Yellow Zone Secret) =====

  /**
   * Record whether the player exited a river room along its flow direction.
   * Unlike Leshy (started externally when the NPC reaches an exit), this
   * chase only ever advances from a successful follow — there's no separate
   * "start" call, since the room's own riverFlowDirection is the trigger.
   * @param {boolean} followed - true if the exit taken matched the room's riverFlowDirection
   * @param {string} exitDirection - the direction taken; informs the next room's forced river
   * @returns {string} - 'oasis' (3rd consecutive follow), 'continue' (1st/2nd), or 'failed'
   */
  recordRiverFollow(followed, exitDirection) {
    if (followed) {
      this.riverChaseCount++;
      if (this.riverChaseCount >= 3) {
        this.resetRiverChase();
        return 'oasis';
      }
      this.riverChaseActive = true;
      this.riverLastExitDirection = exitDirection;
      return 'continue';
    }
    this.resetRiverChase();
    return 'failed';
  }

  /**
   * Reset all river-follow chase tracking
   */
  resetRiverChase() {
    this.riverChaseActive = false;
    this.riverChaseCount = 0;
    this.riverLastExitDirection = null;
  }

  /**
   * Check if a shaking bush should spawn in this room
   * @param {string} zone - Current zone name
   * @param {boolean} cleared - Whether room is cleared
   * @returns {boolean} - true if shaking bush should spawn
   */
  shouldSpawnShakingBush(zone, cleared) {
    // Only in green zone, only in cleared rooms, not during active chase
    if (zone !== 'green' || !cleared || this.leshyChaseActive) {
      return false;
    }

    return Math.random() < 0.2;
  }

  getCurrentZoneDepth(zoneDepths) {
    return zoneDepths[this.currentZone] || 0;
  }

  // `step` is how many depths one exit advances (2 under the Cursed Belt —
  // CursedRunSystem.depthStep); a step that would overshoot the cap stops at it.
  incrementZoneDepth(zoneDepths, step = 1) {
    const zone = this.currentZone;
    // bossDepth caps boss zones; maxDepth caps bossless zones (gray's mist
    // takes the character at maxDepth instead — GrayZoneSystem).
    const cap = ZONES[zone]?.bossDepth ?? ZONES[zone]?.maxDepth;
    if (zoneDepths[zone] === 0) {
      zoneDepths[zone] = 1;
    } else if (cap == null) {
      zoneDepths[zone] += step;
    } else if (zoneDepths[zone] < cap) {
      zoneDepths[zone] = Math.min(cap, zoneDepths[zone] + step);
    }
  }

  // Serialization for persistence
  toJSON() {
    return {
      currentZone: this.currentZone,
      pathHistory: this.pathHistory,
      roomsSinceRest: this.roomsSinceRest,
      consecutiveGreenRooms: this.consecutiveGreenRooms,
      lastColoredZone: this.lastColoredZone,
      roomsClearedInCurrentZone: this.roomsClearedInCurrentZone,
      clearedZones: Array.from(this.clearedZones)
    };
  }

  fromJSON(data) {
    this.currentZone = data.currentZone || 'green';
    this.pathHistory = data.pathHistory || [];
    this.roomsSinceRest = data.roomsSinceRest || 0;
    this.consecutiveGreenRooms = data.consecutiveGreenRooms || 0;
    this.lastColoredZone = data.lastColoredZone || null;
    this.roomsClearedInCurrentZone = data.roomsClearedInCurrentZone || 0;
    this.clearedZones = new Set(data.clearedZones || []);
  }
}
