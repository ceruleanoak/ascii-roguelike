import { BIRDS, DIVE_MISS_OFFSET } from '../data/birds.js';
import { GRID } from '../game/GameConfig.js';
import { enemyDistance, enemyNearestPoint } from '../systems/enemyHitTest.js';
import { isFeed } from '../systems/feed.js';
import { INGREDIENTS } from '../data/items.js';
import { isCompanionTarget } from '../systems/companionTargets.js';

const SCARE_RADIUS = GRID.CELL_SIZE * 1.6;
const FLEE_SPEED = 90;
const RETURN_SPEED = 35;
const FLEE_DURATION = 1.4;
const RETURN_ARRIVE_DIST = 4;
const IDLE_BOB_AMP = 1.5;
const IDLE_BOB_FREQ = 1.8;

// Bread-seeking — crows path toward the loaf and "eat" it on contact.
// Search radius is generous (whole room) since there should only ever be a
// handful of bread items dropped at once.
const BREAD_SEEK_SPEED = 55;
const BREAD_EAT_DIST = GRID.CELL_SIZE * 0.7;

// Loot-seeking (nuisance theft) — an idle wild crow that spots a dropped
// ingredient or item nearby swoops down and steals it. Radius is bounded
// (unlike bread's whole-room search) so it reads as "noticed something
// shiny close by," not a room-wide magnet on every combat drop.
const LOOT_SEEK_RADIUS = GRID.CELL_SIZE * 6;
const LOOT_SEEK_SPEED = 60;
const LOOT_GRAB_DIST = GRID.CELL_SIZE * 0.7;
// Smitten (GLOSSARY.md): how near the player, carrying crow Feed, has to come
// before a perched crow takes off after it, and how close it then hovers.
const SMITTEN_NOTICE_RADIUS = GRID.CELL_SIZE * 6;
const SMITTEN_FOLLOW_DIST = GRID.CELL_SIZE * 1.5;
const SMITTEN_SPEED = 55;

// Companion tuning. Orbit radius is wider for enemies (don't crowd combat)
// and tighter for pickup items (so the visual cue reads clearly).
const COMPANION_FOLLOW_SPEED = 80;
const COMPANION_INGREDIENT_SPEED = 110;
const COMPANION_PICKUP_DIST = GRID.CELL_SIZE * 0.6;
const COMPANION_ORBIT_ANG_SPEED = 3.2; // rad/sec
const COMPANION_ORBIT_RADIUS_ENEMY = GRID.CELL_SIZE * 1.8;
const COMPANION_ORBIT_RADIUS_ITEM = GRID.CELL_SIZE * 1.2;
const COMPANION_SHOULDER_OFFSET = { x: -GRID.CELL_SIZE * 0.55, y: -GRID.CELL_SIZE * 0.5 };
const COMPANION_SHOULDER_SNAP_DIST = GRID.CELL_SIZE * 0.25;

// Idle crow — drops a hoarded shiny if marked, otherwise just a quiet world detail.
// State machine: 'idle' → 'fleeing' (scared by weapon) → 'returning' → 'idle'.
// Background-object chars the crow is happy to settle on/near.
const PERCH_CHARS = new Set(['&', 'Y']); // tree, stump
const PERCH_SEARCH_RADIUS = GRID.CELL_SIZE * 9;
const PERCH_OFFSET = GRID.CELL_SIZE * 0.6; // sit slightly above the tree glyph
// Fence pieces (yard props by name, data/yards.js) are perches too: a crow
// lands on a post or along a rail, sitting just on top of the low wood.
const FENCE_PERCH_PROPS = new Set(['post', 'rail', 'vrail']);
const FENCE_PERCH_OFFSET = GRID.CELL_SIZE * 0.3;

// How far above an object a crow sits on it, or null if it isn't a perch.
function perchOffsetFor(obj) {
  if (PERCH_CHARS.has(obj.char)) return PERCH_OFFSET;
  if (obj.typeId === 'yard_prop' && FENCE_PERCH_PROPS.has(obj.data?.name)) return FENCE_PERCH_OFFSET;
  return null;
}

// Dive-attack tuning (companions). Coordinated by main.js: only ONE companion
// dives at a time, after a sustained orbit telegraph. Crows keep orbiting
// during the windup so the approach angle varies (indirect feel), then dash.
// Miss rate is rolled at launch — diveDir is offset so the dash whiffs past.
const DIVE_HIT_DIST = GRID.CELL_SIZE * 0.7;

// Follower-flock tuning. After a feed event, all room crows (plus existing
// followers) become followers: fly to the eat point first ('interested'),
// then drift around the player at distance, occasionally perching nearby.
const INTEREST_SPEED = 70;
const INTEREST_ARRIVE_DIST = GRID.CELL_SIZE * 0.8;
const FOLLOW_SPEED = 45;
const FOLLOW_TARGET_DIST = GRID.CELL_SIZE * 5;     // preferred orbit radius around player
const FOLLOW_ANG_SPEED = 1.2;                       // rad/sec drift around player
const FOLLOW_TELEPORT_DIST = GRID.CELL_SIZE * 22;   // out-of-room → snap to room edge
const PERCH_CHECK_INTERVAL = 1.2;                   // seconds between landing attempts
const PERCH_CHANCE = 0.45;                          // per check, when player is slow
const PERCH_LEAVE_DIST = GRID.CELL_SIZE * 10;       // if player gets this far, take off
const PLAYER_SLOW_THRESHOLD = 40;                   // px/sec — under this, perches allowed

// Companion HP: only bonded companion crows (game.companionCrows) are ever
// hit — wild/follower crows aren't enemy targets. Mirrors NPCRat's MAX_HP=5.
const MAX_HP = 5;
const INVULNERABILITY_DURATION = 0.5;
// Shared low-hp blink tuning — see getLowHealthBlinkColor. Same values as
// NPCRat's (non-golem companions share the convention).
const LOW_HP_BLINK_THRESHOLD = 0.25;
const LOW_HP_BLINK_PERIOD_MS = 200;
// Abandon: hp hits 0 → the crow permanently leaves the flock, flying to the
// nearest room edge before CompanionSystem drops it from game.companionCrows.
// Mirrors NPCRat's permaFlee, but crows have no collision/pathfinding so this
// is a straight-line steer — time-boxed the same way so a stalled run still ends.
const ABANDON_SPEED = 140;
const ABANDON_ARRIVE_DIST = 8;
const ABANDON_TIMEOUT = 4.0;

export class Crow {
  constructor(x, y, { hoardItem = null, kind = 'crow' } = {}) {
    // Which bird this is (src/data/birds.js): its look and its dive.
    this.kind = kind;
    const bird = BIRDS[kind];
    this.dive = bird.dive;
    this.lureOnly = bird.lureOnly;
    // Came to a Snipe Charm, not to Feed: it was never fed, so its leaving
    // costs the player no standing with the crows (fedCrowCount).
    this.charmed = false;

    this.position = { x, y };
    this.homePosition = { x, y };
    this.originalHome = { x, y };
    this.velocity = { vx: 0, vy: 0 };

    this.char = bird.char;
    this.color = bird.color;
    this.width = GRID.CELL_SIZE;
    this.height = GRID.CELL_SIZE;
    this.plane = 0;

    // Gilded (dungeon-vault reward): gold-tinted render + combat elevation.
    // Flipped only by CompanionSystem (setPetsGilded); initialized here,
    // never lazy-assigned.
    this.gilded = false;

    // Snared: caught by a Snare Trap, rooted in place permanently (mirrors
    // Enemy.isSnared's pinnedDuration===Infinity semantics — no un-snare path,
    // the room reset is the only way out). A snared crow ignores bread/loot/
    // flee entirely; see the early-out at the top of update().
    this.snared = false;
    // Enraged: flipped on every OTHER room crow the instant one of them gets
    // snared (see CompanionSystem.snareCrow). Once set, never clears for the
    // room — same "once provoked, always aggro'd" convention as Enemy.enraged.
    // Driven by CompanionSystem.updateCrows via the companion dive machinery
    // below (beginDive/updateDive), aimed at the player instead of an enemy.
    this.enraged = false;
    // Heartbroken (GLOSSARY.md): hurt while Smitten. Never Smitten again, and
    // Feed never tames it — set by CompanionSystem, never cleared.
    this.heartbroken = false;
    // Seconds to the next heart a Smitten crow floats (CompanionSystem).
    this.smittenHeartTimer = 0;

    // State machine:
    //   'idle' → 'fleeing' (scared by weapon/player) → 'returning' → 'idle'
    //   'idle'/'returning'/'fleeing' → 'seekingBread' on bread sighted → eats → promoted to companion.
    //   'idle'/'returning' → 'smitten' while the player carries crow Feed nearby → 'returning' once not.
    this.state = 'idle';
    this.fleeTimer = 0;
    this.bobPhase = Math.random() * Math.PI * 2;
    this.wingPhase = Math.random() * Math.PI * 2;
    // One-shot flag set whenever the crow leaves a perch (wild flee or companion
    // take-off). Consumed and cleared by main.js to trigger the takeoff SFX.
    this.takeoffPending = false;

    // hoardItem: ingredient glyph this crow carries (e.g. '●', '1', 'c'), or null.
    // Dropped exactly once on the crow's first scare; the matching-color pixel
    // is constructed by the caller via new Ingredient(glyph, ...).
    this.hoardItem = hoardItem;
    this.droppedHoard = false;

    // Reference to the Item entity this crow is paths toward; cleared on eat
    // or if the target is consumed/removed by something else.
    this.breadTarget = null;

    // Companion mode — set by becomeCompanion() when any crow eats bread.
    // Wild crows live in room.crows; companions live on game.companionCrows
    // and travel across rooms.
    this.mode = 'wild';
    this.companionTask = 'perched';    // 'ingredient' | 'enemy' | 'item' | 'perched'
    this.companionTarget = null;       // ingredient/enemy/item entity
    this.companionOrbitPhase = Math.random() * Math.PI * 2;
    // Carried ingredient glyph; set when a companion grabs a shiny off the
    // ground, cleared when it perches on the player and "gives" it over.
    // Only one at a time — a carrying companion ignores other ingredients.
    // Wild crows reuse this same field for stolen ground ingredients (see
    // loot-seeking below) — the beak render and the scare-drop path don't
    // need to care which case put a glyph here.
    this.carriedIngredient = null;

    // Stolen ground Item (weapon/armor/consumable) reference — wild-crow
    // theft only. Kept as the actual entity (removed from game.items while
    // carried) rather than a glyph so the original identity survives the
    // steal-and-recover round trip; a re-glyphed Ingredient wouldn't be the
    // same thing. Only one carried slot total: this, carriedIngredient, and
    // an un-dropped hoardItem are mutually exclusive.
    this.carriedItem = null;

    // Target of an in-progress loot theft ('seekingLoot' state); cleared on
    // grab or if something else consumes/removes the target first.
    this.lootTarget = null;

    // Follower mode — flock that trails the player after a feeding event.
    // becomeFollower() flips this on; followers live on game.followerCrows.
    // followerSubstate: 'interested' (flying to feed point) → 'follow' (orbit
    // player) → 'perched' (landed on a nearby tree/stump, will resume on player move).
    this.followerSubstate = null;
    this.followerInterestPoint = null;
    this.followerPerchCheckTimer = Math.random() * PERCH_CHECK_INTERVAL;
    this.followerOrbitPhase = Math.random() * Math.PI * 2;

    // Dive-attack state (companions). Coordinated by main.js when 2+ companions
    // are orbiting the same enemy. Mirrors boar charge: windup → charging → cooldown.
    this.diveState = 'idle';
    this.diveTarget = null;
    this.diveDir = { x: 0, y: 0 };
    this.diveWindupTimer = 0;
    this.diveDurationTimer = 0;
    this.diveCooldownTimer = 0;
    this.diveHasHit = false;
    this.diveWillMiss = false;
    this.companionShoulderIndex = 0; // assigned by main.js; spreads multi-perch
    this.bondingTimer = 0;           // becomeCompanion sets this; locks the crow to the shoulder for the duration

    // Physics flags so PhysicsSystem leaves us alone (we manage our own motion).
    this.hasCollision = false;
    this.boundToGrid = false;
    this.friction = false;

    // Wired by CompanionSystem on promotion (setGame) — only companions ever
    // need it, for the takeDamage hit-sfx.
    this.game = null;
    this.maxHp = MAX_HP;
    this.hp = MAX_HP;
    this.invulnerabilityTimer = 0;
    // Abandon: see takeDamage / _startAbandon.
    this.abandoning = false;
    this.abandonTargetPos = null;
    this.abandonReached = false;
    this.abandonTimer = 0;
  }

  setGame(game) { this.game = game; }

  // One-way promotion: wild crow → companion. Caller is responsible for
  // pulling this crow out of room.crows and parking it on game.companionCrows.
  becomeCompanion() {
    this.mode = 'companion';
    this.state = 'idle';
    this.breadTarget = null;
    this.velocity.vx = 0;
    this.velocity.vy = 0;
    this.bondingTimer = 3.0;
  }

  // Shared companion hook: snap to the player on room entry and clear transient
  // state. Each companion type implements its own onRoomEnter so main.js can
  // dispatch all companions through one unified call site.
  onRoomEnter(player) {
    if (!player) return;
    // Mid-abandon-flight — let it finish leaving instead of snapping back to
    // the shoulder. CompanionSystem prunes it once abandonReached flips.
    if (this.abandoning) return;
    // Heal on room transition, same convention as NPCRat/GolemCompanion.
    this.hp = this.maxHp;
    this.invulnerabilityTimer = 0;
    const offset = this._shoulderOffset();
    this.position.x = player.position.x + offset.x;
    this.position.y = player.position.y + offset.y;
    this.velocity.vx = 0;
    this.velocity.vy = 0;
    this.diveState = 'idle';
    this.diveTarget = null;
    this.diveCooldownTimer = 0;
    this.companionTarget = null;
    this.companionTask = 'perched';
  }

  // Convert/redirect a crow into the player's flock. Caller pulls room crows
  // out of currentRoom.crows on first feed; on subsequent feeds, existing
  // followers get their interest point retargeted to the new feed location.
  // Triggered by any successful feed event (not just promotion).
  becomeFollower(feedX, feedY) {
    this.mode = 'follower';
    this.followerSubstate = 'interested';
    this.followerInterestPoint = { x: feedX, y: feedY };
    this.state = 'idle';
    this.breadTarget = null;
    this.velocity.vx = 0;
    this.velocity.vy = 0;
  }

  // Damage handler for bonded companion crows — CompanionSystem's
  // applyEnemyDamageToCompanionCrows is the only caller. Mirrors NPCRat/
  // GolemCompanion.takeDamage: i-frames, gilded immunity, and a one-way
  // "abandon" transition at 0 hp instead of dying outright — a crow flies off
  // rather than perma-fleeing on foot.
  takeDamage(amount, attacker = null) {
    if (this.invulnerabilityTimer > 0) return false;
    if (this.gilded) return false;
    if (this.abandoning) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.invulnerabilityTimer = INVULNERABILITY_DURATION;
    this.game?.audioSystem?.playSFX?.('enemy_hit', 0.6);
    if (this.hp <= 0) this._startAbandon();
    return { damaged: true };
  }

  // Fly to the nearest room edge and leave the flock. CompanionSystem prunes
  // this crow from game.companionCrows once abandonReached flips true.
  _startAbandon() {
    this.abandoning = true;
    this.abandonReached = false;
    this.abandonTimer = 0;
    this.diveState = 'idle';
    this.diveTarget = null;
    const minX = GRID.CELL_SIZE * 2;
    const minY = GRID.CELL_SIZE * 2;
    const maxX = GRID.WIDTH - GRID.CELL_SIZE * 2;
    const maxY = GRID.HEIGHT - GRID.CELL_SIZE * 2;
    const { x, y } = this.position;
    const candidates = [
      { d: x - minX, p: { x: minX, y } },
      { d: maxX - x, p: { x: maxX, y } },
      { d: y - minY, p: { x, y: minY } },
      { d: maxY - y, p: { x, y: maxY } }
    ];
    this.abandonTargetPos = candidates.reduce((a, b) => (b.d < a.d ? b : a)).p;
  }

  // Per-frame abandon-flight driver, called from updateAsCompanion in place
  // of the normal companion FSM once abandoning is set.
  _updateAbandon(deltaTime) {
    this.wingPhase += deltaTime * 10;
    this.abandonTimer += deltaTime;
    if (this.abandonTimer >= ABANDON_TIMEOUT) { this.abandonReached = true; return; }
    const target = this.abandonTargetPos;
    if (!target) { this.abandonReached = true; return; }
    const dx = target.x - this.position.x;
    const dy = target.y - this.position.y;
    const dist = Math.hypot(dx, dy);
    if (dist < ABANDON_ARRIVE_DIST) { this.abandonReached = true; return; }
    this.position.x += (dx / dist) * ABANDON_SPEED * deltaTime;
    this.position.y += (dy / dist) * ABANDON_SPEED * deltaTime;
  }

  // White blink during iframes — same cadence Enemy/NPCRat/GolemCompanion use.
  getIframeFlashColor() {
    if (this.invulnerabilityTimer <= 0) return null;
    const blinkCycle = Math.floor(this.invulnerabilityTimer / 0.08);
    return blinkCycle % 2 === 0 ? '#ffffff' : null;
  }

  // Red pulse once hp drops to/under 25% of max (0 hp, mid-abandon-flight,
  // included) — shared convention for every non-golem companion.
  getLowHealthBlinkColor() {
    if (this.hp > this.maxHp * LOW_HP_BLINK_THRESHOLD) return null;
    const cycle = Math.floor(performance.now() / LOW_HP_BLINK_PERIOD_MS);
    return cycle % 2 === 0 ? '#ff0000' : null;
  }

  // isAttack: true for weapon contact (melee/projectile), false for passive
  // proximity (player nearby). Only attacks knock a carried item loose;
  // spooking a crow off a perch just by walking past shouldn't shake out loot.
  scare(fromX, fromY, isAttack = false) {
    const wasIdle = this.state === 'idle';

    // Already airborne? Refresh the flee timer and reflag as fleeing,
    // but don't drop twice and don't bother repicking direction unless idle.
    if (!wasIdle) {
      this.state = 'fleeing';
      this.fleeTimer = FLEE_DURATION;
      return isAttack ? this._takeCarriedItem() : null;
    }

    const dx = this.position.x - fromX;
    const dy = this.position.y - fromY;
    const len = Math.hypot(dx, dy) || 1;
    // Bias upward — crows take to the air, not sideways along the floor.
    const nx = dx / len;
    const ny = (dy / len) - 0.6;
    const nlen = Math.hypot(nx, ny) || 1;

    this.velocity.vx = (nx / nlen) * FLEE_SPEED + (Math.random() - 0.5) * 40;
    this.velocity.vy = (ny / nlen) * FLEE_SPEED + (Math.random() - 0.5) * 40;

    this.state = 'fleeing';
    this.fleeTimer = FLEE_DURATION;
    this.takeoffPending = true;

    return isAttack ? this._takeCarriedItem() : null;
  }

  // Whatever this crow is currently holding — a preset spawn hoard glyph, a
  // stolen ground ingredient glyph, or a stolen ground Item entity — as a
  // small descriptor so the caller knows how to materialize the drop.
  // Checked in priority order; only one slot is ever occupied at a time, and
  // taking clears it so a second call (or a second scare) returns null.
  // Shared by scare() (weapon knocks it loose) and companion promotion
  // (a freshly-tamed crow hands over whatever it was still carrying).
  _takeCarriedItem() {
    if (this.hoardItem && !this.droppedHoard) {
      this.droppedHoard = true;
      return { kind: 'ingredient', glyph: this.hoardItem };
    }
    if (this.carriedIngredient) {
      const glyph = this.carriedIngredient;
      this.carriedIngredient = null;
      return { kind: 'ingredient', glyph };
    }
    if (this.carriedItem) {
      const ref = this.carriedItem;
      this.carriedItem = null;
      return { kind: 'item', ref };
    }
    return null;
  }

  // `feedCarrier`: the player's position while they carry crow Feed in a
  // quick slot (Smitten), else null.
  update(deltaTime, backgroundObjects = [], otherCrows = [], breadItems = [], onAteBread = null, lootItems = [], onGrabLoot = null, feedCarrier = null) {
    // Snared crows are rooted — no bread/loot/flee, just a stuck idle bob.
    // Enraged crows are driven separately by CompanionSystem (dive machinery),
    // which skips this method entirely for them.
    if (this.snared) {
      this.wingPhase += deltaTime * 10;
      this.bobPhase += deltaTime * IDLE_BOB_FREQ;
      return;
    }

    this.wingPhase += deltaTime * 10;

    // Bread sighting overrides idle/returning. Fleeing crows still finish
    // their flee arc first — getting shot at is a higher signal than food.
    if (breadItems.length && !this.heartbroken && this.state !== 'fleeing' && this.state !== 'seekingBread') {
      const nearest = this._pickClosestBread(breadItems);
      if (nearest) {
        this.breadTarget = nearest;
        this.state = 'seekingBread';
      }
    }

    // Loot sighting (nuisance theft) — wild-only, and only from a standing
    // idle perch (bread above and an active flee/return both take priority).
    // One carried slot at a time: a beak already full of hoard or a previous
    // grab ignores further loot until it's handed off or scared loose.
    if (
      this.mode === 'wild' &&
      this.state === 'idle' &&
      lootItems.length &&
      !(this.hoardItem && !this.droppedHoard) &&
      !this.carriedIngredient &&
      !this.carriedItem
    ) {
      const nearest = this._pickClosestLoot(lootItems);
      if (nearest) {
        this.lootTarget = nearest;
        this.state = 'seekingLoot';
      }
    }

    // Smitten: a wild crow drawn off its perch by the Feed the player carries.
    if (this.mode === 'wild' && !this.heartbroken && feedCarrier
        && (this.state === 'idle' || this.state === 'returning')
        && Math.hypot(feedCarrier.x - this.position.x, feedCarrier.y - this.position.y) <= SMITTEN_NOTICE_RADIUS) {
      this.state = 'smitten';
      this.smittenHeartTimer = 0;
      this.takeoffPending = true;
    }

    if (this.state === 'smitten') {
      if (!feedCarrier || this.heartbroken) {
        this.homePosition = this._choosePerch(backgroundObjects, otherCrows);
        this.state = 'returning';
        return;
      }
      const dx = feedCarrier.x - this.position.x;
      const dy = feedCarrier.y - this.position.y;
      const dist = Math.hypot(dx, dy);
      if (dist > SMITTEN_FOLLOW_DIST) {
        this.velocity.vx = (dx / dist) * SMITTEN_SPEED;
        this.velocity.vy = (dy / dist) * SMITTEN_SPEED;
        this.position.x += this.velocity.vx * deltaTime;
        this.position.y += this.velocity.vy * deltaTime;
      } else {
        this.velocity.vx = 0;
        this.velocity.vy = 0;
      }
      return;
    }

    if (this.state === 'seekingLoot') {
      const target = this.lootTarget;
      if (!target || target.consumed || target.destroyed) {
        this.lootTarget = null;
        this.state = 'returning';
      } else {
        const dx = target.position.x - this.position.x;
        const dy = target.position.y - this.position.y;
        const dist = Math.hypot(dx, dy);
        if (dist < LOOT_GRAB_DIST) {
          this.lootTarget = null;
          target.consumed = true;
          if (onGrabLoot) onGrabLoot(target, this);
          // Settle in place — caller can recycle a perch on next idle cycle.
          this.homePosition = { x: this.position.x, y: this.position.y };
          this.state = 'returning';
        } else {
          const speed = LOOT_SEEK_SPEED;
          this.velocity.vx = (dx / dist) * speed;
          this.velocity.vy = (dy / dist) * speed;
          this.position.x += this.velocity.vx * deltaTime;
          this.position.y += this.velocity.vy * deltaTime;
        }
      }
      return;
    }

    if (this.state === 'seekingBread') {
      // Target may have been picked up / despawned by something else
      const target = this.breadTarget;
      if (!target || target.consumed || target.destroyed) {
        this.breadTarget = null;
        this.state = 'returning';
      } else {
        const dx = target.position.x - this.position.x;
        const dy = target.position.y - this.position.y;
        const dist = Math.hypot(dx, dy);
        if (dist < BREAD_EAT_DIST) {
          this.breadTarget = null;
          target.consumed = true;
          if (onAteBread) onAteBread(target, this);
          // Settle in place — caller can recycle a perch on next idle cycle.
          this.homePosition = { x: this.position.x, y: this.position.y };
          this.state = 'returning';
        } else {
          const speed = BREAD_SEEK_SPEED;
          this.velocity.vx = (dx / dist) * speed;
          this.velocity.vy = (dy / dist) * speed;
          this.position.x += this.velocity.vx * deltaTime;
          this.position.y += this.velocity.vy * deltaTime;
        }
      }
      return;
    }

    if (this.state === 'idle') {
      this.bobPhase += deltaTime * IDLE_BOB_FREQ;
      // Bob is rendered as an offset — base position stays put so home math is stable.
      return;
    }

    if (this.state === 'fleeing') {
      this.position.x += this.velocity.vx * deltaTime;
      this.position.y += this.velocity.vy * deltaTime;

      // Clamp inside playable area, deflect velocity gently off the walls.
      const minX = GRID.CELL_SIZE * 2;
      const minY = GRID.CELL_SIZE * 2;
      const maxX = GRID.WIDTH - GRID.CELL_SIZE * 2;
      const maxY = GRID.HEIGHT - GRID.CELL_SIZE * 2;
      if (this.position.x < minX) { this.position.x = minX; this.velocity.vx = Math.abs(this.velocity.vx) * 0.6; }
      if (this.position.x > maxX) { this.position.x = maxX; this.velocity.vx = -Math.abs(this.velocity.vx) * 0.6; }
      if (this.position.y < minY) { this.position.y = minY; this.velocity.vy = Math.abs(this.velocity.vy) * 0.6; }
      if (this.position.y > maxY) { this.position.y = maxY; this.velocity.vy = -Math.abs(this.velocity.vy) * 0.6; }

      this.fleeTimer -= deltaTime;
      if (this.fleeTimer <= 0) {
        // Pick a new perch — nearest tree/stump, else nearest wall edge, else original spot.
        this.homePosition = this._choosePerch(backgroundObjects, otherCrows);
        this.state = 'returning';
      }
      return;
    }

    if (this.state === 'returning') {
      const dx = this.homePosition.x - this.position.x;
      const dy = this.homePosition.y - this.position.y;
      const dist = Math.hypot(dx, dy);
      if (dist < RETURN_ARRIVE_DIST) {
        this.position.x = this.homePosition.x;
        this.position.y = this.homePosition.y;
        this.velocity.vx = 0;
        this.velocity.vy = 0;
        this.state = 'idle';
        return;
      }
      const speed = RETURN_SPEED;
      this.velocity.vx = (dx / dist) * speed;
      this.velocity.vy = (dy / dist) * speed;
      this.position.x += this.velocity.vx * deltaTime;
      this.position.y += this.velocity.vy * deltaTime;
    }
  }

  // Prefer the nearest tree/stump within search radius; otherwise the nearest wall edge.
  // Falls back to the original spawn position when neither is available. Skips any
  // perch already claimed by another crow (within half a cell of its homePosition)
  // so flocks don't stack on the same branch.
  _choosePerch(backgroundObjects, otherCrows = []) {
    const taken = [];
    for (const other of otherCrows) {
      if (!other || other === this) continue;
      taken.push(other.homePosition);
    }
    const claimDistSq = (GRID.CELL_SIZE * 0.5) ** 2;
    const isTaken = (x, y) => taken.some(p => {
      if (!p) return false;
      const dx = p.x - x;
      const dy = p.y - y;
      return dx * dx + dy * dy < claimDistSq;
    });

    let bestPerch = null;
    let bestDistSq = PERCH_SEARCH_RADIUS * PERCH_SEARCH_RADIUS;

    for (const obj of backgroundObjects) {
      if (!obj || obj.destroyed) continue;
      const offset = perchOffsetFor(obj);
      if (offset === null) continue;
      const perchX = obj.position.x;
      const perchY = obj.position.y - offset;
      if (isTaken(perchX, perchY)) continue;
      const dx = obj.position.x - this.position.x;
      const dy = obj.position.y - this.position.y;
      const distSq = dx * dx + dy * dy;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        bestPerch = { x: perchX, y: perchY };
      }
    }

    if (bestPerch) return bestPerch;

    // No tree nearby — pick the nearest wall edge, one cell inside the border.
    const inset = GRID.CELL_SIZE * 1.5;
    const candidates = [
      { x: inset,                    y: this.position.y },           // west wall
      { x: GRID.WIDTH - inset,       y: this.position.y },           // east wall
      { x: this.position.x,          y: inset },                     // north wall
      { x: this.position.x,          y: GRID.HEIGHT - inset },       // south wall
    ];
    let bestWall = null;
    let bestWallDistSq = Infinity;
    for (const c of candidates) {
      if (isTaken(c.x, c.y)) continue;
      const dx = c.x - this.position.x;
      const dy = c.y - this.position.y;
      const d = dx * dx + dy * dy;
      if (d < bestWallDistSq) { bestWallDistSq = d; bestWall = c; }
    }
    if (bestWall) return bestWall;

    return { x: this.originalHome.x, y: this.originalHome.y };
  }

  // Companion main loop. Called by main.js once per frame while
  // game.companionCrow exists and the player is in EXPLORE.
  //
  // Priority FSM (recomputed every frame):
  //   1. Path directly to nearest ingredient → auto-pickup.
  //   2. Orbit nearest enemy — waits for it to drop an ingredient (which
  //      promotes back to priority 1 next frame).
  //   3. Orbit nearest player-pickup item (weapon/armor/consumable on the
  //      ground) so the player knows it's there.
  //   4. Perch on the player's shoulder: position locks 1:1 with a tiny offset.
  //
  // ctx: { player, ingredients, enemies, items, addIngredient, room }
  updateAsCompanion(deltaTime, ctx) {
    if (this.invulnerabilityTimer > 0) {
      this.invulnerabilityTimer -= deltaTime;
      if (this.invulnerabilityTimer < 0) this.invulnerabilityTimer = 0;
    }
    // Abandon fully overrides the FSM — a crow at 0 hp is done taking orders.
    if (this.abandoning) {
      this._updateAbandon(deltaTime);
      return;
    }
    this.wingPhase += deltaTime * 7;
    if (!ctx || !ctx.player) return;

    // Dive: 'diving' fully overrides the FSM. 'windup' keeps the crow in
    // orbit around its target so the eventual dash angle is whatever orbit
    // position it happens to be at — gives the approach an indirect feel
    // instead of a stand-still-then-teleport-in pattern.
    if (this.diveState === 'diving') return;
    if (this.diveCooldownTimer > 0) this.diveCooldownTimer -= deltaTime;
    if (this.diveState === 'windup' && this.diveTarget) {
      this._orbitTarget(this.diveTarget, COMPANION_ORBIT_RADIUS_ENEMY, deltaTime);
      return;
    }

    // Bonding perch: a freshly-promoted companion rides the player's shoulder
    // for a few seconds so the player feels the moment they joined up.
    // Snaps in place (no fly-in) since they "land" the instant they eat.
    if (this.bondingTimer > 0) {
      this.bondingTimer -= deltaTime;
      this.companionTask = 'perched';
      this.companionTarget = ctx.player;
      const offset = this._shoulderOffset();
      this.position.x = ctx.player.position.x + offset.x;
      this.position.y = ctx.player.position.y + offset.y;
      return;
    }

    // Priority 1: ingredients — grab dropped shinies before anything else.
    // Skipped while already carrying: a companion ferries one at a time and
    // must return to the player to hand it off before grabbing another.
    if (!this.carriedIngredient) {
      const ingredient = this._closestPickable(ctx.ingredients, ctx.player.plane);
      if (ingredient) {
        this.companionTask = 'ingredient';
        this.companionTarget = ingredient;
        const dx = ingredient.position.x - this.position.x;
        const dy = ingredient.position.y - this.position.y;
        const dist = Math.hypot(dx, dy);
        if (dist < COMPANION_PICKUP_DIST) {
          // Lift the ingredient off the ground but DON'T add to inventory yet —
          // the crow will deliver it on perch. takeIngredient unregisters physics
          // and removes from game.ingredients without crediting the player.
          const glyph = ingredient.char;
          if (ctx.takeIngredient?.(ingredient)) {
            this.carriedIngredient = glyph;
          }
        } else {
          const s = COMPANION_INGREDIENT_SPEED;
          this.position.x += (dx / dist) * s * deltaTime;
          this.position.y += (dy / dist) * s * deltaTime;
        }
        return;
      }
    }

    // Priority 2: enemies — orbit (dive coordinated by main.js).
    // Skipped while carrying so the crow heads straight back to deliver.
    if (!this.carriedIngredient) {
      const enemy = this._closestAlive(ctx.enemies, ctx.player.plane);
      if (enemy) {
        this.companionTask = 'enemy';
        this.companionTarget = enemy;
        this._orbitTarget(enemy, COMPANION_ORBIT_RADIUS_ENEMY, deltaTime);
        return;
      }

      // Priority 3: pickup items (weapons, armor, consumables, traps)
      const item = this._closestPickable(ctx.items, ctx.player.plane, it => !isFeed(it));
      if (item) {
        this.companionTask = 'item';
        this.companionTarget = item;
        this._orbitTarget(item, COMPANION_ORBIT_RADIUS_ITEM, deltaTime);
        return;
      }
    }

    // Priority 4: perch near the player. With multiple companions, fan out
    // around the player so they don't stack — left shoulder, right shoulder,
    // overhead, alternating outward by index.
    this.companionTask = 'perched';
    this.companionTarget = ctx.player;
    const offset = this._shoulderOffset();
    const tx = ctx.player.position.x + offset.x;
    const ty = ctx.player.position.y + offset.y;
    const dx = tx - this.position.x;
    const dy = ty - this.position.y;
    const dist = Math.hypot(dx, dy);
    if (dist < COMPANION_SHOULDER_SNAP_DIST) {
      this.position.x = tx;
      this.position.y = ty;
      // Hand-off: a carrying companion deposits to inventory the moment it
      // lands on the player's shoulder. Clear before delivering so a same-
      // frame recheck doesn't double-credit.
      if (this.carriedIngredient && ctx.depositIngredient) {
        const glyph = this.carriedIngredient;
        this.carriedIngredient = null;
        ctx.depositIngredient(glyph, this);
      }
    } else {
      const s = COMPANION_FOLLOW_SPEED;
      this.position.x += (dx / dist) * s * deltaTime;
      this.position.y += (dy / dist) * s * deltaTime;
    }
  }

  // Distribute multiple companion perches around the player. Index 0 = left
  // shoulder (the default), 1 = right shoulder, 2 = overhead, then alternates
  // outward in a small arc.
  _shoulderOffset() {
    const i = this.companionShoulderIndex | 0;
    const C = GRID.CELL_SIZE;
    const base = COMPANION_SHOULDER_OFFSET;
    if (i === 0) return base;
    if (i === 1) return { x: -base.x, y: base.y };       // right shoulder
    if (i === 2) return { x: 0,       y: base.y - C * 0.4 }; // overhead
    // i >= 3: arc above the head, spread ±
    const slot = i - 3;
    const side = slot % 2 === 0 ? 1 : -1;
    const ring = Math.floor(slot / 2) + 1;
    return { x: side * C * (0.55 + ring * 0.3), y: base.y - C * (0.5 + ring * 0.2) };
  }

  // Start a dive on a specific enemy. Caller (main.js) gates this to one
  // companion at a time. `miss` is rolled at launch — a missed dive swerves
  // perpendicular to the approach so the dash visually whiffs past.
  beginDive(target, { miss = false } = {}) {
    if (!target || this.diveCooldownTimer > 0) return;
    this.diveState = 'windup';
    this.diveTarget = target;
    this.diveWindupTimer = this.dive.windup;
    this.diveHasHit = false;
    this.diveWillMiss = miss;
  }

  // Per-frame dive driver. Returns the enemy on a fresh hit so main.js can
  // apply damage + impact particles; null otherwise.
  updateDive(deltaTime) {
    this.wingPhase += deltaTime * 7;
    const target = this.diveTarget;
    if (!target || target.isDead || target.dead || target.hp <= 0) {
      this.diveState = 'idle';
      this.diveTarget = null;
      this.diveCooldownTimer = this.dive.cooldown;
      return null;
    }
    if (this.diveState === 'windup') {
      this.diveWindupTimer -= deltaTime;
      if (this.diveWindupTimer <= 0) {
        // At its nearest point — a Great Hand's art rather than its frame (enemyHitTest).
        const aim = enemyNearestPoint(target, this.position.x, this.position.y);
        const dx = aim.x - this.position.x;
        const dy = aim.y - this.position.y;
        const d = Math.hypot(dx, dy) || 1;
        let dirX = dx / d;
        let dirY = dy / d;
        // Missed dive: swerve perpendicular so the dash whiffs past the enemy.
        if (this.diveWillMiss) {
          const side = Math.random() < 0.5 ? 1 : -1;
          const px = -dirY * side;
          const py = dirX * side;
          const offset = DIVE_MISS_OFFSET / this.dive.duration / this.dive.speed;
          dirX += px * offset;
          dirY += py * offset;
          const nlen = Math.hypot(dirX, dirY) || 1;
          dirX /= nlen;
          dirY /= nlen;
        }
        this.diveDir = { x: dirX, y: dirY };
        this.diveState = 'diving';
        this.diveDurationTimer = this.dive.duration;
      }
      return null;
    }
    if (this.diveState === 'diving') {
      this.position.x += this.diveDir.x * this.dive.speed * deltaTime;
      this.position.y += this.diveDir.y * this.dive.speed * deltaTime;
      this.diveDurationTimer -= deltaTime;
      // Hit check while dashing — missed dives never connect even if
      // the swerve trajectory happens to clip the enemy hitbox.
      const hit = !this.diveWillMiss && !this.diveHasHit
        && enemyDistance(target, this.position.x, this.position.y) < DIVE_HIT_DIST;
      if (this.diveDurationTimer <= 0) {
        this.diveState = 'idle';
        this.diveTarget = null;
        this.diveCooldownTimer = this.dive.cooldown;
      }
      return hit ? target : null;
    }
    return null;
  }

  // Follower main loop. Called by main.js once per frame on every entry of
  // game.followerCrows. Substates:
  //   'interested' — fly to the feed point that triggered follower mode
  //   'follow' — orbit the player at FOLLOW_TARGET_DIST; occasionally pick
  //              a tree/stump perch nearby and switch to 'toPerch'
  //   'toPerch' — fly to the claimed perch at RETURN_SPEED (matches wild crow)
  //   'perched' — sit on the perch; take off if player wanders far
  //
  // ctx: { player, backgroundObjects, playerSpeed }
  updateAsFollower(deltaTime, ctx) {
    this.wingPhase += deltaTime * 7;
    if (!ctx || !ctx.player) return;

    // Cross-room teleport: if our position is wildly far from the player
    // (room transition just happened), snap to a random edge of the new room
    // so we "fly in" rather than stay frozen off-screen.
    const playerDx = ctx.player.position.x - this.position.x;
    const playerDy = ctx.player.position.y - this.position.y;
    if (Math.hypot(playerDx, playerDy) > FOLLOW_TELEPORT_DIST) {
      const edge = Math.floor(Math.random() * 4);
      const inset = GRID.CELL_SIZE * 2;
      if (edge === 0)      { this.position.x = inset;                  this.position.y = ctx.player.position.y + (Math.random() - 0.5) * GRID.CELL_SIZE * 4; }
      else if (edge === 1) { this.position.x = GRID.WIDTH - inset;     this.position.y = ctx.player.position.y + (Math.random() - 0.5) * GRID.CELL_SIZE * 4; }
      else if (edge === 2) { this.position.x = ctx.player.position.x + (Math.random() - 0.5) * GRID.CELL_SIZE * 4; this.position.y = inset; }
      else                 { this.position.x = ctx.player.position.x + (Math.random() - 0.5) * GRID.CELL_SIZE * 4; this.position.y = GRID.HEIGHT - inset; }
      this.followerSubstate = 'follow';
      this.followerPerchCheckTimer = PERCH_CHECK_INTERVAL;
    }

    if (this.followerSubstate === 'interested' && this.followerInterestPoint) {
      const dx = this.followerInterestPoint.x - this.position.x;
      const dy = this.followerInterestPoint.y - this.position.y;
      const dist = Math.hypot(dx, dy);
      if (dist < INTEREST_ARRIVE_DIST) {
        this.followerSubstate = 'follow';
        this.followerInterestPoint = null;
      } else {
        this.position.x += (dx / dist) * INTEREST_SPEED * deltaTime;
        this.position.y += (dy / dist) * INTEREST_SPEED * deltaTime;
      }
      return;
    }

    if (this.followerSubstate === 'perched') {
      this.bobPhase += deltaTime * IDLE_BOB_FREQ;
      // Take off if the player gets too far from this perch.
      const dpx = ctx.player.position.x - this.homePosition.x;
      const dpy = ctx.player.position.y - this.homePosition.y;
      if (Math.hypot(dpx, dpy) > PERCH_LEAVE_DIST) {
        this.followerSubstate = 'follow';
        this.followerPerchCheckTimer = PERCH_CHECK_INTERVAL * 0.5;
        this.takeoffPending = true;
      }
      return;
    }

    // 'toPerch' — fly to the claimed perch (mirrors the wild 'returning'
    // behavior so landings read as flight, not a teleport).
    if (this.followerSubstate === 'toPerch') {
      const dx = this.homePosition.x - this.position.x;
      const dy = this.homePosition.y - this.position.y;
      const dist = Math.hypot(dx, dy);
      if (dist < RETURN_ARRIVE_DIST) {
        this.position.x = this.homePosition.x;
        this.position.y = this.homePosition.y;
        this.followerSubstate = 'perched';
        return;
      }
      this.position.x += (dx / dist) * RETURN_SPEED * deltaTime;
      this.position.y += (dy / dist) * RETURN_SPEED * deltaTime;
      return;
    }

    // 'follow' — orbit the player at FOLLOW_TARGET_DIST.
    this.followerOrbitPhase += FOLLOW_ANG_SPEED * deltaTime;
    const orbitX = ctx.player.position.x + Math.cos(this.followerOrbitPhase) * FOLLOW_TARGET_DIST;
    const orbitY = ctx.player.position.y + Math.sin(this.followerOrbitPhase) * FOLLOW_TARGET_DIST;
    const dx = orbitX - this.position.x;
    const dy = orbitY - this.position.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.5) {
      this.position.x += (dx / dist) * FOLLOW_SPEED * deltaTime;
      this.position.y += (dy / dist) * FOLLOW_SPEED * deltaTime;
    }

    // Periodic perch attempt: only when player is moving slowly. Picks the
    // nearest free tree/stump and switches to 'perched' if one is in range.
    this.followerPerchCheckTimer -= deltaTime;
    if (this.followerPerchCheckTimer <= 0) {
      this.followerPerchCheckTimer = PERCH_CHECK_INTERVAL;
      const playerSpeed = ctx.playerSpeed || 0;
      if (playerSpeed < PLAYER_SLOW_THRESHOLD && Math.random() < PERCH_CHANCE) {
        const perch = this._choosePerch(ctx.backgroundObjects || [], ctx.otherFollowers || []);
        // Only commit if the perch is reasonably close to the player too — no
        // perching halfway across the map.
        const ppx = ctx.player.position.x - perch.x;
        const ppy = ctx.player.position.y - perch.y;
        if (Math.hypot(ppx, ppy) < PERCH_LEAVE_DIST * 0.8) {
          this.homePosition = perch;
          this.followerSubstate = 'toPerch';
        }
      }
    }
  }

  _orbitTarget(target, radius, deltaTime) {
    this.companionOrbitPhase += COMPANION_ORBIT_ANG_SPEED * deltaTime;
    const tx = target.position.x + Math.cos(this.companionOrbitPhase) * radius;
    const ty = target.position.y + Math.sin(this.companionOrbitPhase) * radius;
    const dx = tx - this.position.x;
    const dy = ty - this.position.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.5) {
      this.position.x = tx;
      this.position.y = ty;
      return;
    }
    const s = COMPANION_FOLLOW_SPEED;
    this.position.x += (dx / dist) * s * deltaTime;
    this.position.y += (dy / dist) * s * deltaTime;
  }

  _closestPickable(list, plane, extraFilter = null) {
    if (!list || !list.length) return null;
    let best = null;
    let bestDistSq = Infinity;
    for (const e of list) {
      if (!e || e.consumed || e.destroyed) continue;
      if (e.pickupReadyAt && e.pickupReadyAt > performance.now()) continue;
      if (e.plane !== undefined && plane !== undefined && e.plane !== plane) continue;
      if (extraFilter && !extraFilter(e)) continue;
      const dx = e.position.x - this.position.x;
      const dy = e.position.y - this.position.y;
      const d = dx * dx + dy * dy;
      if (d < bestDistSq) { bestDistSq = d; best = e; }
    }
    return best;
  }

  _closestAlive(list, plane) {
    if (!list || !list.length) return null;
    let best = null;
    let bestDistSq = Infinity;
    for (const e of list) {
      if (!isCompanionTarget(e) || e.isDead || e.dead || e.hp <= 0) continue;
      if (e.plane !== undefined && plane !== undefined && e.plane !== plane) continue;
      const d = enemyDistance(e, this.position.x, this.position.y) ** 2;
      if (d < bestDistSq) { bestDistSq = d; best = e; }
    }
    return best;
  }

  _pickClosestBread(breadItems) {
    let best = null;
    let bestDistSq = Infinity;
    for (const it of breadItems) {
      if (!it || it.consumed || it.destroyed) continue;
      const dx = it.position.x - this.position.x;
      const dy = it.position.y - this.position.y;
      const d = dx * dx + dy * dy;
      if (d < bestDistSq) { bestDistSq = d; best = it; }
    }
    return best;
  }

  // Like _pickClosestBread, but bounded to LOOT_SEEK_RADIUS — theft should
  // read as "spotted something nearby," not a whole-room magnet.
  _pickClosestLoot(lootItems) {
    let best = null;
    let bestDistSq = LOOT_SEEK_RADIUS * LOOT_SEEK_RADIUS;
    for (const it of lootItems) {
      if (!it || it.consumed || it.destroyed) continue;
      const dx = it.position.x - this.position.x;
      const dy = it.position.y - this.position.y;
      const d = dx * dx + dy * dy;
      if (d < bestDistSq) { bestDistSq = d; best = it; }
    }
    return best;
  }

  // Renderer reads this to nudge the y position. Idle = subtle bob; flying = wing-flap waver.
  // Companion perched on the player's shoulder rides 1:1 with the player —
  // an idle bob would visually decouple the crow from its perch.
  getRenderOffsetY() {
    if (this.mode === 'companion' && this.companionTask === 'perched') return 0;
    if (this.state === 'idle' || this.followerSubstate === 'perched') {
      return Math.sin(this.bobPhase) * IDLE_BOB_AMP;
    }
    return Math.sin(this.wingPhase) * 2;
  }

  // Renderer reads this for the beak-carry pixel: resolves whichever slot is
  // occupied (spawn hoard, ferried/stolen ingredient, or a stolen Item) into
  // a single { glyph, color } pair, or null when the beak is empty. Mirrors
  // _takeCarriedItem()'s priority order — colocated here rather than
  // duplicated in the renderer.
  getBeakVisual() {
    if (this.hoardItem && !this.droppedHoard) {
      return { glyph: this.hoardItem, color: INGREDIENTS[this.hoardItem]?.color || '#ffffff' };
    }
    if (this.carriedIngredient) {
      return { glyph: this.carriedIngredient, color: INGREDIENTS[this.carriedIngredient]?.color || '#ffffff' };
    }
    if (this.carriedItem) {
      return { glyph: this.carriedItem.char, color: this.carriedItem.color || '#ffffff' };
    }
    return null;
  }

  // True when an attack point is within scare distance.
  isWithinScareRange(x, y) {
    const dx = this.position.x - x;
    const dy = this.position.y - y;
    return (dx * dx + dy * dy) <= SCARE_RADIUS * SCARE_RADIUS;
  }
}

export { SCARE_RADIUS };
