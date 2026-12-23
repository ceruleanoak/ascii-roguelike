import { GRID, COLORS } from '../game/GameConfig.js';
import { ZONE_COLORS } from '../data/zones.js';
import { CURSED_RECIPES } from '../data/recipes.js';
import { ITEM_TYPES } from '../data/items.js';
import { canReachLoot } from './PlaneSystem.js';
import { formatElapsed } from './RunTimerSystem.js';
import { createWildFairy } from '../entities/FairyKing.js';
import { createDebris } from '../entities/Debris.js';
import { createDustCloud } from './WorldEffectsSystem.js';

// A Cauldron's Base Potion brews Unstable under the curse (brewedStarter).
const BASE_POTION_CHAR = '🜄';
const UNSTABLE_POTION_CHAR = '🜆';

// The Graveyard is never empty on a first look, and it thickens from there.
const GRAVEYARD_BASE = 5;
const GRAVEYARD_PER_ROOM = 2;
// A ceiling, so a long cursed run crowds the lower two thirds without turning
// them into a solid block of letters.
const GRAVEYARD_MAX = 40;

// How many rooms the curse has to be carried through before REST itself gives
// way. Long enough that the Graveyard has visibly thickened across several
// visits first — the hub going gray reads as the last thing to fall, not the
// opening move.
const REST_DECAY_ROOMS = 8;

// Halfway to the decay, Charon stops keeping his post: past this many cursed
// rooms he neither stands at REST's north exit nor takes a toll — until REST
// has given way and he comes back once to say goodbye (charonVisit).
const CHARON_FORSAKES_ROOMS = REST_DECAY_ROOMS / 2;

// A decayed REST admits the Undead through its south door one at a time — the
// pace is the point, so the player watches the hub fill while they craft
// rather than turning around to find a crowd already standing there.
const REST_STREAM_INTERVAL = 7.0;
const REST_STREAM_MAX = 12;

// How far in from the door an arrival makes for before it starts milling.
const REST_WALK_IN_CELLS = 6;

// Once REST has given way, the Graveyard Divider lies shattered: each cell's
// block becomes one of these, picked per column so every visit shows the same
// wreck. Still a wall cell each — the row keeps its collision.
const SHATTERED_DIVIDER_CHARS = ['▓', '▒', '░', '▚', '▞', '▄', '▓', '▒'];
// The shatter itself, played on the first Graveyard visit after the decay:
// debris and dust thrown off every few cells along the row.
const SHATTER_BURST_EVERY = 3;
const SHATTER_DEBRIS_PER_BURST = 4;

// Cursed recipe scrolls: a Rare drop from undead enemies, only while cursed.
const SCROLL_CHAR = '∫';
const SCROLL_DROP_CHANCE = 0.10;   // matches RARE's 10-in-100 weight against COMMON
const SCROLL_PICKUP_RADIUS = 20;   // same reach as InventorySystem.tryPickupItem
const SCROLL_REVEAL_MS = 4000;     // how long a read scroll's recipe stays up

// Misfires: the player turning on themselves as the curse deepens
// (claudedocs/three-voice-plan.md §7b). The rate climbs linearly with Curse
// Depth up to the cap, then holds — the draft curve, to be tuned by playtest.
// If the ramp should bite sooner, raise the ceiling rate or lower the cap.
const CURSE_DEPTH_CAP = 48;
const MISFIRES_PER_MINUTE_AT_CAP = 1.5;
// A delayed dodge or attack goes off this long after the press; a dropped one
// swallows presses for the same span (a dodge until its keys are let go).
const MISFIRE_DELAY = 0.4;
// A wander takes the movement keys for this long, making for the nearest
// lava, poisoned water or deep water within reach — or anywhere, if none.
const WANDER_DURATION = 0.9;
const WANDER_REACH_CELLS = 8;
// How far off an axis the wander's heading must lean before it holds that key.
const WANDER_KEY_LEAN = 0.38;
const NO_DODGE = { x: 0, y: 0 };

// The Curse Mark — the moment a run becomes Cursed, played over the player:
// they are held still while power streams in (the first PULL share of the
// mark), turning them gray; the gray holds, then fades over the last FADE
// share, and the player moves again.
const CURSE_MARK_DURATION = 4.8;
const CURSE_MARK_PULL = 0.45;
const CURSE_MARK_FADE = 0.3;
// The same white flash GIVE uses, so every way into the curse looks alike.
const CURSE_FLASH = { duration: 600, color: '#ffffff' };

/** Lava, poisoned water or deep water: where a wandering player ends up. */
function isCurseHazard(obj) {
  if (obj.char !== '~') return false;
  const isLava = obj.typeId ? obj.typeId === 'lava' : !!(obj.damaging && obj.damage);
  return isLava || !!obj.deepWater || obj.getWaterState?.() === 'poisoned';
}

/**
 * CursedRunSystem — what a Cursed run does to the rest of the world.
 *
 * The curse starts in the Three Room (ThreeRoomSystem sets `game.cursedRun`
 * when a slot cracks) but it does not stay there. Everything the flag changes
 * OUTSIDE that room is owned here, so the escalation lands in one file instead
 * of scattering conditionals through the orchestrator: REST opening its south
 * wall onto the Graveyard first, and — as the curse runs further — REST going
 * gray, no longer healing, and admitting the Undead.
 *
 * It also owns the cursed recipes' reach into the run: undead dropping
 * scrolls that show one, and the Cursed Belt's doubled depth step.
 *
 * And it owns the curse deepening in the player's own hands: the Curse Clock,
 * the broken-slot count, curse depth, and the Misfires that depth sets —
 * dropped or delayed dodges and attacks, and wanders toward hazards
 * (claudedocs/three-voice-plan.md §7b).
 *
 * Every method is a no-op on an uncursed run, so call sites stay unconditional.
 */
export class CursedRunSystem {
  constructor() {
    // Rooms explored since the curse landed. System-internal rather than a
    // game.* field, the same shape as ThreeRoomSystem's north streak: nothing
    // outside this system reads it, so it does not belong on the contract
    // surface. hardReset() is its reset home.
    this._roomsExplored = 0;

    // Counts down to the next arrival through REST's south door. Reset on
    // every REST entry (applyToRest) as well as on a full run reset.
    this._streamTimer = REST_STREAM_INTERVAL;

    // Results of the cursed recipes whose scrolls have been read this run, so
    // the next scroll shows one not yet seen. System-internal like the above.
    this._readScrolls = new Set();

    // The recipe a just-read scroll is showing ({ recipe, until }), or null.
    this.scrollReveal = null;

    // Set when Charon has said his farewell over a decayed REST: from then on
    // EXPLORE's south exit stays shut, gray, for the rest of the run.
    this._restSealed = false;

    // Set once the Graveyard Divider's shatter has been played, so later
    // visits find it already broken rather than breaking again.
    this._dividerShattered = false;

    // The Curse Clock: performance.now() when the Cursed Run began, or null.
    // A real-time delta like RunTimerSystem's, drawn gray beside it.
    this._curseStartedAt = null;

    // Three Room slots cracked this run (a wrong offering or GIVE). Counted
    // here rather than read off the room, which is gone once the player leaves.
    this._crackedThreeSlots = 0;

    // A misfire waiting on the next dodge or attack: 'drop' | 'delay' | null.
    this._misfire = null;
    // The dodge or attack a misfire is holding back:
    // { action: 'dodge'|'attack', kind: 'drop'|'delay', timer, direction }.
    this._heldAction = null;
    // A wander in progress: { dx, dy, timer } — the heading the keys are held to.
    this._wander = null;
    // Whether a dodge direction was held last frame, so only a fresh press is
    // taken by a misfire (the dodge keys are held, not pressed once).
    this._dodgeWasHeld = false;
    // True while a delayed attack is being replayed, so it isn't taken again.
    this._replayingAttack = false;
    // Seconds into the Curse Mark, or null when none is playing.
    this._markTime = null;

    // NPC kinds (their classes) Forsaken this run — see forsake(). A Set of
    // constructors, keyed the way FROG_LINES is, so every spawn site asks
    // the same question of one place. System-internal; hardReset() clears it.
    this._forsaken = new Set();
  }

  /** Full run-scoped reset — death/title. */
  hardReset() {
    this._roomsExplored = 0;
    this._streamTimer = REST_STREAM_INTERVAL;
    this._readScrolls = new Set();
    this.scrollReveal = null;
    this._restSealed = false;
    this._dividerShattered = false;
    this._curseStartedAt = null;
    this._crackedThreeSlots = 0;
    this._misfire = null;
    this._heldAction = null;
    this._wander = null;
    this._dodgeWasHeld = false;
    this._replayingAttack = false;
    this._markTime = null;
    this._forsaken = new Set();
  }

  // ── The curse begins ───────────────────────────────────────────────────────

  /**
   * The one way a run becomes Cursed: any wish spent (WishSystem.spend calls
   * this with `spendWish: false`), a Three Room slot cracking (a wrong
   * offering or GIVE) or the first CONSUME. Spends a wish when one is left,
   * starts the Curse Clock, shakes the screen, flashes white and plays the
   * Curse Mark. An already-Cursed run is untouched.
   * @returns {boolean} true when this call began the curse
   */
  begin(game, { spendWish = true } = {}) {
    if (game.cursedRun) return false;
    // Spending the wish begins the curse itself (it calls back in here with
    // spendWish: false), so with a wish left that is the whole begin.
    if (spendWish && game.wishSystem?.hasWish(game)) {
      return game.wishSystem.spend(game) && game.cursedRun;
    }
    game.cursedRun = true;
    if (this._curseStartedAt === null) this._curseStartedAt = performance.now();
    game.renderController?.screenShake?.trigger();
    game.screenFlash = { startTime: performance.now(), ...CURSE_FLASH };
    this._startMark(game);
    console.log('☠️ The run is Cursed.');
    return true;
  }

  /**
   * The Curse Mark holds the player through the AnimationSystem lock — the
   * same hold the Beeline uses, so input, exits and damage all wait it out
   * (PlayerDamageSystem skips damage while `_animLock` is set). Attack and
   * dodge presses are taken by gateAttack / gateDodge. If another animation
   * already owns the player (an exit walk), the mark only shows.
   */
  _startMark(game) {
    this._markTime = 0;
    this._misfire = null;
    this._heldAction = null;
    this._wander = null;
    const player = game.player;
    if (player && !game.animationSystem.isAnimating(player)) {
      game.animationSystem.play(player, [{ type: 'wait', duration: CURSE_MARK_DURATION }]);
    }
    // The world goes muffled while the curse lands, opening back up as the gray fades.
    game.audioSystem?.muffle(CURSE_MARK_DURATION, { release: CURSE_MARK_FADE });
  }

  /** True while the Curse Mark plays. */
  markActive() {
    return this._markTime !== null;
  }

  /**
   * How far the Curse Mark has run, as the two reads its draws need:
   * `pull` 0→1 while power streams in (then null), and `gray` 0→1→0, how far
   * the player's glyph has gone toward gray. Null when no mark is playing.
   * @returns {{pull: number|null, gray: number}|null}
   */
  markProgress() {
    if (this._markTime === null) return null;
    const f = this._markTime / CURSE_MARK_DURATION;
    const pull = f < CURSE_MARK_PULL ? f / CURSE_MARK_PULL : null;
    let gray = 1;
    if (f < CURSE_MARK_PULL) gray = f / CURSE_MARK_PULL;
    else if (f > 1 - CURSE_MARK_FADE) gray = (1 - f) / CURSE_MARK_FADE;
    return { pull, gray: Math.max(0, Math.min(1, gray)) };
  }

  // ── The Curse Clock, broken slots and curse depth ──────────────────────────

  /**
   * A Three Room slot cracked (ThreeRoomSystem._crack) — a broken slot. The
   * Curse Clock starts in begin(), whichever way the curse arrived.
   */
  recordCrack() {
    this._crackedThreeSlots++;
  }

  /** The Curse Clock in the run timer's bare digits, or null on an uncursed run. */
  formatCurseClock(game) {
    if (!game.cursedRun || this._curseStartedAt === null) return null;
    return formatElapsed(performance.now() - this._curseStartedAt);
  }

  /**
   * Every slot broken this run: cracked Three Room slots plus quick slots a
   * wish destroyed — a wish is just another way of breaking a slot, so the
   * ones spent before the curse began count too.
   */
  brokenSlots(game) {
    return this._crackedThreeSlots + (game.wishesUsed || 0);
  }

  /** Rooms explored since the curse began × broken slots. 0 on an uncursed run. */
  curseDepth(game) {
    return game.cursedRun ? this._roomsExplored * this.brokenSlots(game) : 0;
  }

  /** Misfires per minute at the current curse depth. */
  misfireRate(game) {
    return MISFIRES_PER_MINUTE_AT_CAP * Math.min(this.curseDepth(game), CURSE_DEPTH_CAP) / CURSE_DEPTH_CAP;
  }

  // ── Misfires ───────────────────────────────────────────────────────────────

  /**
   * Per frame, from the state-shared player path: run down a held action or
   * a wander, replay a delayed attack when its time comes, and otherwise roll
   * for the next misfire. One misfire at a time.
   */
  updateCurse(dt, game) {
    if (this._markTime !== null) {
      // No misfire rolls while the mark holds the player.
      this._markTime += dt;
      if (this._markTime >= CURSE_MARK_DURATION) this._markTime = null;
      return;
    }
    if (!game.cursedRun) return;
    if (this._wander) {
      this._wander.timer -= dt;
      if (this._wander.timer <= 0) this._wander = null;
    }
    const held = this._heldAction;
    if (held) {
      held.timer -= dt;
      // A held dodge is let go by gateDodge, which owns the dodge keys.
      if (held.action === 'attack' && held.timer <= 0) {
        this._heldAction = null;
        if (held.kind === 'delay') this._replayAttack(game);
      }
    }
    if (this._misfire || this._wander || this._heldAction) return;
    if (Math.random() < this.misfireRate(game) * dt / 60) this._rollMisfire(game);
  }

  /** A misfire lands: a wander now, or a dropped or delayed next action. */
  _rollMisfire(game) {
    const roll = Math.random();
    if (roll < 1 / 3) this._startWander(game);
    else this._misfire = roll < 2 / 3 ? 'drop' : 'delay';
  }

  /**
   * The dodge direction after the curse has had its say (CharacterSystem.
   * updateDodge). A misfire takes the next fresh dodge press: dropped, it
   * stays gone until the keys are let go; delayed, it goes off in its
   * original direction a moment later whether the keys are still held or not.
   */
  gateDodge(game, direction) {
    if (!game.cursedRun) return direction;
    if (this._markTime !== null) return NO_DODGE;
    const pressed = direction.x !== 0 || direction.y !== 0;
    const fresh = pressed && !this._dodgeWasHeld;
    this._dodgeWasHeld = pressed;

    const held = this._heldAction;
    if (held?.action === 'dodge') {
      if (held.kind === 'drop') {
        if (!pressed) this._heldAction = null;
        return NO_DODGE;
      }
      if (held.timer > 0) return NO_DODGE;
      this._heldAction = null;
      return held.direction;
    }

    const roll = game.player.dodgeRoll;
    if (!this._misfire || !fresh || roll.active || roll.cooldownTimer > 0) return direction;
    this._heldAction = { action: 'dodge', kind: this._misfire, timer: MISFIRE_DELAY, direction: { ...direction } };
    this._misfire = null;
    return NO_DODGE;
  }

  /**
   * True when the curse takes this attack press (CombatSystem.tryUseHeldWeapon).
   * The press that meets a misfire, and any made while it holds, are
   * swallowed; a delayed one is replayed when the hold runs out.
   */
  gateAttack(game) {
    if (!game.cursedRun || this._replayingAttack) return false;
    if (this._markTime !== null) return true;
    if (this._heldAction?.action === 'attack') return true;
    if (!this._misfire) return false;
    this._heldAction = { action: 'attack', kind: this._misfire, timer: MISFIRE_DELAY, direction: null };
    this._misfire = null;
    return true;
  }

  /** A delayed attack goes off, if the player can still swing. */
  _replayAttack(game) {
    const player = game.player;
    if (!player?.heldItem || player.heldItem.isSpent?.() || !player.canAttack()) return;
    this._replayingAttack = true;
    game.combatSystem.tryUseHeldWeapon();
    this._replayingAttack = false;
  }

  /**
   * The player walks on their own for a moment, toward the nearest lava,
   * poisoned water or deep water in reach — or in any direction, if there's
   * none to walk into.
   */
  _startWander(game) {
    const player = game.player;
    if (!player) return;
    const px = player.position.x + GRID.CELL_SIZE / 2;
    const py = player.position.y + GRID.CELL_SIZE / 2;
    let target = null;
    let nearest = WANDER_REACH_CELLS * GRID.CELL_SIZE;
    for (const obj of game._activeBackgroundObjects?.() || []) {
      if (!isCurseHazard(obj)) continue;
      const d = Math.hypot(obj.position.x + GRID.CELL_SIZE / 2 - px, obj.position.y + GRID.CELL_SIZE / 2 - py);
      if (d < nearest) { nearest = d; target = obj; }
    }
    let dx, dy;
    if (target) {
      const len = Math.max(nearest, 1);
      dx = (target.position.x + GRID.CELL_SIZE / 2 - px) / len;
      dy = (target.position.y + GRID.CELL_SIZE / 2 - py) / len;
    } else {
      const angle = Math.random() * Math.PI * 2;
      dx = Math.cos(angle);
      dy = Math.sin(angle);
    }
    this._wander = { dx, dy, timer: WANDER_DURATION };
  }

  /**
   * The movement keys a wander holds, in the shape main.js's held-keys chain
   * takes (FightSystem.heldKeys), or null when the player has their own keys.
   */
  heldKeys(game) {
    if (!this._wander || !game.cursedRun) return null;
    const { dx, dy } = this._wander;
    return { w: dy < -WANDER_KEY_LEAN, s: dy > WANDER_KEY_LEAN, a: dx < -WANDER_KEY_LEAN, d: dx > WANDER_KEY_LEAN };
  }

  /**
   * Depths one exit advances — 2 with a Cursed Belt equipped on a Cursed Run,
   * else 1. ZoneSystem.incrementZoneDepth clamps the step at the zone's cap.
   */
  /**
   * How much a worn Cursed Coin multiplies a kill's Coin chance and its
   * Gemstone drops (LootSystem.spawnLoot). 1 when uncursed or not worn.
   */
  dropRateMultiplier(game) {
    if (!game.cursedRun) return 1;
    const coin = game.player?.equippedConsumables?.find(slot => slot?.data?.dropRateMultiplier);
    return coin ? coin.data.dropRateMultiplier : 1;
  }

  /** The Cursed Coin's Passive Indicator, floated over the player when it adds a drop. */
  announceDoubledDrop(game) {
    const player = game.player;
    const coin = player?.equippedConsumables?.find(slot => slot?.data?.dropRateMultiplier);
    if (!coin) return;
    game.combatSystem?.createDamageNumber?.(
      coin.data.passiveIndicator, player.position.x, player.position.y - GRID.CELL_SIZE, coin.data.color, 1, 1.2
    );
  }

  depthStep(game) {
    if (!game.cursedRun) return 1;
    const belt = game.player?.equippedConsumables?.find(slot => slot?.data?.depthStepMultiplier);
    return belt ? belt.data.depthStepMultiplier : 1;
  }

  /**
   * An enemy died. On a Cursed Run, undead enemies have a Rare chance to drop
   * a cursed recipe scroll — until every cursed recipe has been read.
   */
  rollScrollDrop(game, enemy) {
    if (!game.cursedRun || !enemy.data?.affinities?.includes('undead')) return;
    if (this._readScrolls.size >= CURSED_RECIPES.length) return;
    if (Math.random() >= SCROLL_DROP_CHANCE) return;
    game.lootSystem.spawnItemDrop(SCROLL_CHAR, enemy.position.x, enemy.position.y, null, enemy);
  }

  /**
   * SPACE pickup: a scroll in reach is read on the spot — its recipe shows
   * for a few seconds and the scroll is gone for good. Returns true when a
   * scroll was read, so the ordinary pickup does not also run.
   */
  tryReadScroll(game) {
    const items = game.items || [];
    const now = performance.now();
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.data?.type !== ITEM_TYPES.SCROLL) continue;
      if (!canReachLoot(game, game.player, item)) continue;
      if (item.pickupReadyAt && item.pickupReadyAt > now) continue;
      if (game.physicsSystem.getDistance(game.player, item) >= SCROLL_PICKUP_RADIUS) continue;

      item.consumed = true;
      game.physicsSystem.removeEntity(item);
      items.splice(i, 1);

      // An unread recipe first; a duplicate scroll that dropped before the
      // last one was read shows one already seen.
      const recipe = CURSED_RECIPES.find(r => !this._readScrolls.has(r.result))
        ?? CURSED_RECIPES[Math.floor(Math.random() * CURSED_RECIPES.length)];
      this._readScrolls.add(recipe.result);
      this.scrollReveal = { recipe, until: now + SCROLL_REVEAL_MS };
      return true;
    }
    return false;
  }

  /** The recipe a read scroll is currently showing, or null once it has faded. */
  activeScrollReveal() {
    if (!this.scrollReveal) return null;
    if (performance.now() >= this.scrollReveal.until) {
      this.scrollReveal = null;
      return null;
    }
    return this.scrollReveal.recipe;
  }

  /**
   * A newly explored room. Only counts while cursed, because the Graveyard is
   * counting what the curse has cost, not how far the run has gone.
   */
  recordRoomExplored(game) {
    if (!game.cursedRun) return;
    this._roomsExplored++;
  }

  /**
   * How many Undead the Graveyard holds right now. It starts already occupied
   * — the curse did not arrive empty-handed — and thickens with every room
   * explored after, up to a ceiling where the lower two thirds read as full.
   */
  graveyardPopulation() {
    return Math.min(GRAVEYARD_BASE + this._roomsExplored * GRAVEYARD_PER_ROOM, GRAVEYARD_MAX);
  }

  /**
   * Has REST itself given way — gray instead of green, no longer healing, and
   * admitting the Undead through its south door?
   *
   * One predicate for all three, so the border, the heal and the spawner can
   * never disagree about which REST the player is standing in.
   */
  isRestDecayed(game) {
    return !!game.cursedRun && this._roomsExplored >= REST_DECAY_ROOMS;
  }

  /**
   * How Charon meets this REST visit on a Cursed Run — read by CharonSystem
   * on REST entry. null on an uncursed run (the plain ferryman).
   *   'cursed'   — still at his post, with his cursed line, taking his toll.
   *   'absent'   — the curse has run far enough that he no longer comes.
   *   'farewell' — REST has given way; he comes back once to say goodbye.
   */
  charonVisit(game) {
    if (!game.cursedRun) return null;
    if (this._restSealed) return 'absent';
    if (this.isRestDecayed(game)) return 'farewell';
    return this._roomsExplored >= CHARON_FORSAKES_ROOMS ? 'absent' : 'cursed';
  }

  /** Charon's farewell is spoken — REST is behind the player for good. */
  sealRest() {
    this._restSealed = true;
  }

  /**
   * Is EXPLORE's way back to REST shut? Read by the south-exit crossing, its
   * collision cell, and the renderer, which draws the shut door gray.
   */
  isRestSealed(game) {
    return !!game.cursedRun && this._restSealed;
  }

  /**
   * The color REST draws its own chrome in — the border, the crafting
   * brackets, the movement keys and their brackets. Green while the hub is
   * still the hub; the gray zone's own color once the curse has taken it,
   * because gray is what the world is bending toward and REST is the last
   * thing in it to go.
   */
  restChromeColor(game) {
    return this.isRestDecayed(game) ? ZONE_COLORS.gray : COLORS.BORDER;
  }

  /**
   * The HP a rebuilt REST player should start with, or null to let REST heal
   * the way it always has.
   *
   * REST heals as a side effect of reconstructing the Player on entry, so
   * refusing to heal means carrying the wound across that rebuild — the same
   * trick the magic meter already uses. Reads the outgoing Player, so it must
   * be called before the new one replaces it.
   */
  carryRestHp(game, priorPlayer) {
    if (!this.isRestDecayed(game)) return null;
    const hp = priorPlayer?.hp;
    return typeof hp === 'number' && hp > 0 ? hp : null;
  }

  /**
   * Fill the Graveyard's lower two thirds, replacing whatever the last visit
   * left. The population is the run's, not the room's, so it is rebuilt from
   * the counter on every entry rather than persisted with the room object.
   */
  populateGraveyard(game) {
    const room = game.currentRoom;
    if (!room?.isGraveyard) return;

    const cs = GRID.CELL_SIZE;
    const firstRow = (room.graveyardDividerRow ?? Math.floor(GRID.ROWS / 3)) + 2;
    const bounds = {
      x: cs * 2,
      y: firstRow * cs,
      w: (GRID.COLS - 4) * cs,
      h: (GRID.ROWS - 2 - firstRow) * cs
    };

    game.undeadSystem.clear();
    game.undeadSystem.fill(game, bounds, this.graveyardPopulation(), { silent: true });

    if (this.isRestDecayed(game)) this._shatterDivider(game, room);
  }

  /**
   * REST has given way, and the Graveyard Divider with it: every divider cell
   * is redrawn as rubble. The room is rebuilt on each entry, so this runs on
   * each entry too. The first time, the break is seen happening — debris and
   * dust along the row, a shake — and after that the wreck is just there.
   *
   * The cells keep their collision: the divider is broken, not opened.
   */
  _shatterDivider(game, room) {
    const cs = GRID.CELL_SIZE;
    const divider = room.backgroundObjects.filter(o => o.typeId === 'graveyard_divider');
    for (const wall of divider) {
      const col = Math.round(wall.position.x / cs);
      // A fixed hash of the column: irregular, but the same wreck every visit.
      let hash = Math.imul(col + 1, 0x85ebca6b);
      hash ^= hash >>> 13;
      hash = Math.imul(hash, 0xc2b2ae35);
      hash ^= hash >>> 16;
      wall.char = SHATTERED_DIVIDER_CHARS[(hash >>> 0) % SHATTERED_DIVIDER_CHARS.length];
    }
    game.renderer?.markBackgroundDirty();

    if (this._dividerShattered) return;
    this._dividerShattered = true;

    const color = divider[0]?.data?.color || '#4a4a4a';
    for (let i = 0; i < divider.length; i += SHATTER_BURST_EVERY) {
      const cx = divider[i].position.x + cs / 2;
      const cy = divider[i].position.y + cs / 2;
      for (const piece of createDebris(cx, cy, SHATTER_DEBRIS_PER_BURST, color)) game.debris.push(piece);
      createDustCloud(game, cx, cy, { count: 4, spread: cs });
    }
    game.renderController?.screenShake.trigger(5, 0.35);
    game.audioSystem?.playSFX('divider_shatter');
  }

  /**
   * Leaving the Graveyard. Its Undead belong to the room and go with it — the
   * curse itself does not, so `game.cursedRun` is untouched and the next entry
   * rebuilds a thicker crowd from the counter.
   */
  onRoomExit(game, room) {
    if (!room?.isGraveyard) return;
    game.undeadSystem.clear();
  }

  /**
   * REST's own per-frame tick. Inert until the hub has given way, then it
   * walks one more of the Undead up through the south door on a slow beat,
   * stopping once the room holds as many as it is meant to.
   */
  updateRest(dt, game) {
    if (!this.isRestDecayed(game)) return;
    if (game.undeadSystem.count >= REST_STREAM_MAX) return;

    this._streamTimer -= dt;
    if (this._streamTimer > 0) return;
    this._streamTimer = REST_STREAM_INTERVAL;

    const cs = GRID.CELL_SIZE;
    const doorX = Math.floor(GRID.COLS / 2) * cs;
    const doorY = (GRID.ROWS - 1) * cs;
    game.undeadSystem.enter(game, doorX, doorY, doorX, doorY - cs * REST_WALK_IN_CELLS);
  }

  /**
   * Everything the curse stamps onto REST at the moment it is entered: the
   * south wall opened onto the Graveyard, the door's arrival beat restarted,
   * and — once the hub has given way — the next EXPLORE forced gray.
   *
   * REST is rebuilt from scratch on every entry, so this runs each time rather
   * than once; the wall is a property of the run's state, not an event. Both
   * halves of it are needed: the `exits` flag is what RestRenderer's border and
   * the south-crossing check read, and the collision cell is what lets the
   * player actually stand in the gap.
   */
  applyToRest(game, room) {
    if (!game.cursedRun || !room) return;

    room.exits.south = true;
    const centerX = Math.floor(GRID.COLS / 2);
    if (room.collisionMap?.[GRID.ROWS - 1]) room.collisionMap[GRID.ROWS - 1][centerX] = false;

    // The room is entered empty (enterRestState clears the Undead), so the
    // door's beat starts over with it rather than carrying a stale countdown.
    this._streamTimer = REST_STREAM_INTERVAL;

    // Once REST has given way, EXPLORE is gray from here on. resetOnRest() has
    // just put the zone back to green a few lines above this call, so the force
    // goes in after it — and is re-applied on every entry rather than set once.
    // Only the first room needs it: ZoneSystem keeps gray sticky after that.
    if (this.isRestDecayed(game)) game.zoneSystem.forceNextZone('gray');
  }

  /**
   * A wild fairy's release (cut fairy grass, a fishing catch). Uncursed, it is
   * the healing Fairy (or, rarely, the Fairy King). On a Cursed run it comes
   * out hostile instead: the '*' Enemy, which darts in and away
   * (DartMechanic). It is `uncounted`, so a room that was already cleared
   * stays open around it.
   * `x`/`y` are the fairy's center, as the NeutralCharacter Fairy takes them.
   */
  releaseWildFairy(game, x, y) {
    if (!game.cursedRun) {
      game.neutralCharacters.push(createWildFairy(x, y, game.currentRoom?.exits || {}));
      return;
    }
    const half = GRID.CELL_SIZE / 2;
    const [fairy] = game.roomGenerator.spawnEnemiesFrom(game, null, {
      spawnChar: '*', spawnCount: 1, exactPosition: true,
      spawnerPosition: { x: x - half, y: y - half },
    });
    fairy.uncounted = true;
    game._activeEnemies().push(fairy);
  }

  // ── Forsaken NPCs ──────────────────────────────────────────────────────────

  /**
   * The starter potion a Cauldron brew yields under the curse: a Base Potion
   * comes out Unstable. Every other starter brews as it would on any run.
   */
  brewedStarter(game, starterChar) {
    return game.cursedRun && starterChar === BASE_POTION_CHAR ? UNSTABLE_POTION_CHAR : starterChar;
  }

  /**
   * A Cursed Run's NPC rule: one interaction, no reappearance. The first time
   * the player deals with an NPC on a Cursed Run, that NPC's kind is Forsaken:
   * no NPC of that kind is placed again for the rest of the run. The visit in
   * progress still finishes, so a menu that interaction opened works as
   * normal. Uncursed, this does nothing.
   */
  forsake(game, npc) {
    if (game.cursedRun && npc) this._forsaken.add(npc.constructor);
  }

  /** Whether NPC kind `Kind` (its class) has been Forsaken this Cursed Run. */
  isForsaken(game, Kind) {
    return !!game.cursedRun && this._forsaken.has(Kind);
  }

  /**
   * The Forsaken greeting for an NPC whose SPACE opens a menu (the Weapons
   * Master, Wizard, Shopkeeper, Jeweler). On a Cursed Run the first press
   * tells `line` in the DialogueBox and Forsakes the kind; every later press
   * returns false, so the caller opens its menu as normal. Uncursed, always
   * false.
   * @returns {boolean} true when the press was spent on the greeting
   */
  greet(game, npc, line) {
    if (!game.cursedRun || npc.forsakenGreeted) return false;
    npc.forsakenGreeted = true;
    this.forsake(game, npc);
    return game.dialogueSystem.open(npc, [line]);
  }

  /**
   * A Forsaken NPC that turns: `npc` leaves the world and a Risen ('Z')
   * stands where it stood — the Bridge Worker's end (RidgeSystem). The room's
   * peace was the NPC's to keep, so a no-combat room stops being one. The
   * Risen is `uncounted`, like a wild fairy (releaseWildFairy): exits that
   * were open stay open around it.
   */
  turnToRisen(game, npc) {
    const index = game.neutralCharacters.indexOf(npc);
    if (index !== -1) game.neutralCharacters.splice(index, 1);
    if (game.currentRoom) game.currentRoom.noCombat = false;
    const [risen] = game.roomGenerator.spawnEnemiesFrom(game, null, {
      spawnChar: 'Z', spawnCount: 1, exactPosition: true,
      spawnerPosition: { x: npc.position.x, y: npc.position.y },
    });
    risen.uncounted = true;
    game._activeEnemies().push(risen);
  }
}
