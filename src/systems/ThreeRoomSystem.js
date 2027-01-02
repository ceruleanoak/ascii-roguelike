import { GRID, GAME_STATES } from '../game/GameConfig.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import { WipMarker } from '../entities/WipMarker.js';
import { captureDeath } from './DeathLedgerSystem.js';
import { breakOnDeathPassives } from './ConsumableSlotBreaks.js';
import { ITEM_TYPES } from '../data/items.js';

/**
 * ThreeRoomSystem — the source room, its offerings, and what the door lets out.
 *
 * Discovery paths (both route into the neutral `threeRoom` script):
 *   Accidental — three consecutive north traversals. The streak counts real
 *                exits taken; turning east or west is what breaks it. Going
 *                home does not: REST is where a run stocks up, and every other
 *                thing the player is building toward survives the trip, so an
 *                insistence on north has no business being the exception.
 *   Inevitable — once per run, gray depth 3 replaces the north exit's letter
 *                with '3' (stamped by ExitSystem.generateExits; the exit
 *                object carries `threeRoom: true`, which the north-exit block
 *                in main.js intercepts).
 *
 * Division of labor inside the room: the neutral script builds the static
 * geometry (the slot cluster, the shut door); this system owns everything
 * alive — the offerings placed into the slots, the music that thickens with
 * each one, the gate on the door, and the staged arrival of Death behind it.
 * ThreeSlotGlobeSystem owns only the choosing; the judging is here.
 *
 * Contact routes through _resolveContactDeath(), which keeps REVIVE/CONTINUE
 * (the wish-cheat the Voice tempts) live exactly as for any other death.
 */

// North traversals in a row before the world runs out.
const NORTH_STREAK_TRIGGER = 3;

// ── The Barricade ───────────────────────────────────────────────────────────
//
// Insisting north three times is the ask; insisting is not enough. The approach
// is barricaded, but not by anything this system names: a run that has gone
// north twice in a row has insisted, and BarricadeSystem answers insistence in
// any direction with whatever the exit letter's colour asks for. The Three
// Room's approach is gated because it is a streak, not because it is north.
//
// Nothing about that is generous, and that is deliberate: the approach can ask
// for a tool the run never found, the same way the Globe of Offerings can only
// hand back glyphs the run actually touched.
//
// What stays here is the streak count, because the third north is what summons
// the source and that is this system's business alone.

// Death — behind the shut door, beyond naming. It wears the game's own
// executable: ☠, PURE ROGUE (the CLI's relaunch glyph), drawn giant. A
// deliberate exception to the printable-ASCII rule for background objects,
// ratified by the user; '&' (live scatter vegetation) and '¥' came before it.
const DEATH_CHAR = '☠';
const DEATH_COLOR = '#dddddd';
// Drawn DEATH_SCALE cells tall, centered on its cell (ThreeRoomRenderer).
const DEATH_SCALE = 3;

// How it moves once it walks is the Death Fight's (DeathFightSystem).
// Contact distance for the kill, center to center. Deep inside the skull, so
// Death overlaps the player for a moment before it takes them: time to strike.
const DEATH_KILL_RADIUS = 6;
// The struck area: most of the drawn glyph, far wider than the kill.
const DEATH_HITBOX = Math.round(GRID.CELL_SIZE * DEATH_SCALE * 0.7);

// ── The offering ────────────────────────────────────────────────────────────
//
// Each slot answers to one register of the Power of 3 and accepts only that
// register's FORM. Getting the form wrong is what curses the run; getting it
// right is merely permitted.
//
//   top   — Instinct    — a weapon or a trap (anything quick-slotted)
//   left  — Experience  — armor
//   right — Convention  — a consumable
//
// Two whole-set readings sit on top of that, and the order they are tested in
// is load-bearing. The true 3 is a strict INSTANCE of the power trio's form
// pattern (the Holy Hammer is a weapon, Spectacles are armor, Mana
// Potion is a consumable), so it satisfies both rules at once — test identity first or
// the south answer can never fire.
//
//   power trio  (any weapon / any armor / any consumable) — feeds the Voice,
//                opens the way north, and what stands there is Death.
//   the true 3  (these items exactly; the top slot takes only the Holy Hammer) — liberates the path south of
//                REST: the run ends by permission rather than by dying.
// Each slot lists the item types its form accepts. Instinct takes whatever
// goes in a quick slot: a trap (the Sticky Tripline) is wielded like a weapon.
const SLOT_FORMS = [
  [ITEM_TYPES.WEAPON, ITEM_TYPES.TRAP],
  [ITEM_TYPES.ARMOR],
  [ITEM_TYPES.CONSUMABLE]
];
// Each slot lists every glyph that counts as its true offering.
const TRUE_THREE = [
  ['⫧'],       // top   — Holy Hammer (not the Onyx or Cinder Hammer it is forged from)
  ['⊙'],       // left  — Spectacles
  ['🜛'],       // right — Mana Potion
];

const SLOT_COUNT = 3;

// The THREE's line when the last slot completes a power trio. Split so each
// line fits the 2× spell layer (≤18 chars).
const POWER_TRIO_CALL = 'AT LAST.\nCOME RECEIVE\nYOUR REWARD.';

// Filled slots hold the offered glyph. A refused one keeps it too — grayed,
// inside a cracked frame — so the mistake stays legible instead of being
// replaced by a generic crack mark. The frame is drawn by ThreeRoomRenderer.
const SLOT_CRACKED_COLOR = '#5a5a5a';

// What comes up when a slot cracks. Far enough out to ring the whole cluster
// rather than crowd it, and few enough that a second crack visibly doubles it.
const CURSE_RISE_COUNT = 5;
const CURSE_RISE_RADIUS = GRID.CELL_SIZE * 4.5;

// The room's three loops. The music thickens as offerings land — one track
// per stage, swapped at the loop boundary so the change lands on the beat.
const MUSIC_TRACKS = ['three-1.mp3', 'three-2.mp3', 'three-3.mp3'];

// ── The Death cinematic ─────────────────────────────────────────────────────
//
// Opening the door used to spawn Death inside its own kill radius: the player
// pressed SPACE from interaction range, Death appeared at the door, and the
// kill landed inside a quarter second — nothing was ever seen. It is staged
// now. The darkening uses the game's stepped-fade idiom (ScreenFadeSystem's
// quantized opacity), not a smooth ramp.
const DARKEN_STEPS = 5;
const DARKEN_STEP_MS = 240;
// Death stands at the edge of the dark before it starts walking.
const ARRIVAL_HOLD_MS = 900;

/** Distance from `point` to the segment `a`–`b`. */
function distanceToSegment(point, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const along = lengthSq === 0 ? 0
    : Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSq));
  return Math.hypot(point.x - (a.x + dx * along), point.y - (a.y + dy * along));
}

export class ThreeRoomSystem {
  constructor() {
    this._northStreak = 0;
    this.cinematic = null;
  }

  // ── Discovery: N×3 ──────────────────────────────────────────────────────────

  /**
   * Record a north traversal. Returns true on the traversal that summons the
   * source room (the caller warps there instead of generating deeper); the
   * streak consumes itself so wandering back and insisting again can re-find it.
   *
   * A Cursed run is never answered. The streak still counts — insisting north
   * is not what the curse takes away — but the world has stopped replying, so
   * the third north is just another room.
   *
   * A zone boss room's north is never answered either: it is the way out of a
   * finished zone (often forced gray), and the pre-boss gate's forced north
   * into the boss room would otherwise line it up as the third. Leaving the
   * boss room breaks the streak.
   *
   * The forced 'B' gate in front of a boss or miniboss is the same promise
   * from the other side: its north is the boss, and the gate lifted any
   * Barricade across that lane (BarricadeSystem.liftForGate). Answering it
   * with the source room would skip the boss and reach the Three unguarded,
   * so leaving through the gate breaks the streak too. The Gray's own forced
   * norths (GrayZoneSystem.applyForcedNorth) are no insistence of the player's
   * either, and `exit.gate` marks every one of them.
   */
  recordNorthTraversal(game) {
    if (game?.currentRoom?.isZoneBossRoom || game?.currentRoom?.exits?.north?.gate) {
      this.breakStreak();
      return false;
    }
    this._northStreak += 1;
    if (game?.cursedRun) return false;
    if (this._northStreak >= NORTH_STREAK_TRIGGER) {
      this._northStreak = 0;
      return true;
    }
    return false;
  }

  /**
   * Turning aside forgets the insistence — east or west, the two ways out that
   * are not north. A trip through REST is not turning aside and does not reach
   * here; the streak dies with the run instead, in hardReset().
   */
  breakStreak() {
    this._northStreak = 0;
  }

  /** Full run-scoped reset — death/title. */
  hardReset() {
    this.breakStreak();
    this.cinematic = null;
  }

  // ── The offerings ───────────────────────────────────────────────────────────

  /** The room's slot objects in register order: top, left, right. */
  _slots(room) {
    const found = [];
    for (const obj of room?.backgroundObjects || []) {
      if (typeof obj.threeSlot === 'number') found[obj.threeSlot] = obj;
    }
    return found;
  }

  /** Every slot holds an offering — right or wrong. The door also needs none cracked. */
  _allFilled(room) {
    const slots = this._slots(room);
    return slots.length === SLOT_COUNT && slots.every(s => s?.threeFilled);
  }

  /**
   * SPACE near a slot (dispatched by NeutralRoomSystem.handleSpacePress). Hands off to
   * the globe, which owns the choosing; placement comes back to placeOffering.
   * @returns {boolean} true when the press was consumed
   */
  handleSlotPress(game, slot) {
    return game.threeSlotGlobeSystem.open(slot);
  }

  /**
   * An offering lands. Writes the glyph into the slot, judges its form, and
   * thickens the music. Judging the whole set waits until all three are in.
   */
  placeOffering(game, slot, char, data) {
    const room = game.currentRoom;
    if (!slot || slot.threeFilled) return;

    slot.threeFilled = true;
    slot.threeOffering = char;

    const correctForm = !!data && SLOT_FORMS[slot.threeSlot].includes(data.type);

    if (correctForm) {
      slot.char = char;
      slot.animationChar = char;
      slot.color = data.color || '#ffffff';
      slot.animationColor = slot.color;
    } else {
      // Refused. The offering stays where it was put, drained of its color
      // inside a cracked frame — the run has to keep looking at it.
      slot.char = char;
      slot.animationChar = char;
      slot.color = SLOT_CRACKED_COLOR;
      slot.animationColor = SLOT_CRACKED_COLOR;

      // The crack is the curse. It lands on the wrong placement, not on the
      // finished set — the remaining two slots can still be filled, but the
      // door stays shut on a cracked set: only three right offerings open it.
      this._crack(game, room, slot);
    }

    this._advanceMusic(game, room);
    game.renderer.markBackgroundDirty();

    // A power trio — three right forms, not the true 3 — calls the player
    // through the door. The true 3 answers elsewhere, and a cracked set is
    // not answered at all.
    if (this.readOffering(room) === 'power-trio') {
      game.spellResponse = { text: POWER_TRIO_CALL, startTime: performance.now() };
    }
  }

  /** True while slot `idx` holds nothing: no offering, no crack. */
  isSlotOpen(room, idx) {
    const slot = this._slots(room)[idx];
    return !!slot && !slot.threeFilled;
  }

  /**
   * GIVE (ThreeVoiceSystem): an empty slot cracks with nothing in it. It
   * counts as filled for the door, curses the run and thickens the music,
   * the same as a refused offering. GIVE has spent its wish already, so it
   * passes `spendWish: false` for the curse's own (CursedRunSystem.begin).
   * @returns {boolean} false when the slot was not open
   */
  crackSlot(game, idx, { spendWish = true } = {}) {
    const room = game.currentRoom;
    if (!this.isSlotOpen(room, idx)) return false;
    const slot = this._slots(room)[idx];
    slot.threeFilled = true;
    slot.threeOffering = null;
    this._crack(game, room, slot, { spendWish });
    this._advanceMusic(game, room);
    game.renderer.markBackgroundDirty();
    return true;
  }

  /** A slot cracks: the frame goes gray (ThreeRoomRenderer) and the run is Cursed. */
  _crack(game, room, slot, { spendWish = true } = {}) {
    slot.threeCracked = true;
    game.cursedRunSystem.recordCrack(); // a broken slot
    this._beginCurse(game, room, { spendWish });
  }

  /**
   * A slot cracked, so the run is Cursed from here on.
   *
   * Two things happen and they are separate on purpose. The flag (set by
   * CursedRunSystem.begin, the one way into the curse) is the one
   * the rest of the game reads — the world stops offering this room, REST
   * starts decaying, EXPLORE starts going gray — and it is set exactly once,
   * because a second wrong offering does not curse an already-cursed run any
   * harder. The Undead are the visible half, and they DO come up again with
   * every crack: three refused slots means three rings of them, so the room
   * shows how much was gotten wrong without anyone being told.
   *
   * They rise around the cluster rather than around the one bad slot. What was
   * refused is the offering, but what is answering is the object.
   */
  _beginCurse(game, room, { spendWish = true } = {}) {
    // The first crack begins the curse — wish, shake, flash, Curse Mark — the
    // same way every trigger does (CursedRunSystem.begin); later cracks are
    // no-ops there.
    game.cursedRunSystem.begin(game, { spendWish });

    const { x, y } = this._clusterCenter(room);
    game.undeadSystem.rise(game, x, y, CURSE_RISE_COUNT, { radius: CURSE_RISE_RADIUS });
  }

  /** Middle of the slot cluster, read off the slots so it follows the layout. */
  _clusterCenter(room) {
    const slots = this._slots(room).filter(Boolean);
    if (!slots.length) return { x: GRID.WIDTH / 2, y: GRID.HEIGHT / 2 };
    let sx = 0, sy = 0;
    for (const s of slots) { sx += s.position.x; sy += s.position.y; }
    return { x: sx / slots.length, y: sy / slots.length };
  }

  /**
   * The whole-set reading, once every slot holds an offering. Identity is
   * tested before form — see the TRUE_THREE comment for why the order matters.
   * @returns {'true-three'|'power-trio'|'refused'}
   */
  readOffering(room) {
    const slots = this._slots(room);
    if (slots.length !== SLOT_COUNT || !slots.every(s => s?.threeFilled)) return 'refused';
    if (slots.some(s => s.threeCracked)) return 'refused';

    if (slots.every((s, i) => TRUE_THREE[i].includes(s.threeOffering))) return 'true-three';
    return 'power-trio';
  }

  // ── Music ───────────────────────────────────────────────────────────────────

  /** Track index for the room's current state: one per offering landed. */
  _musicStage(room) {
    const filled = this._slots(room).filter(s => s?.threeFilled).length;
    return Math.min(filled, MUSIC_TRACKS.length - 1);
  }

  _trackPath(idx) {
    return `${import.meta.env.BASE_URL}assets/audio/${MUSIC_TRACKS[idx]}`;
  }

  /**
   * Entering the room takes the music over. Mono track filling both dual-layer
   * slots with the bassline muted — the same override MazeSystem uses, which
   * keeps the zone-music graph intact so leaving can hand it straight back.
   * Called from NeutralRoomSystem.onEnter; no-ops in every other room.
   */
  onRoomEnter(game) {
    const room = game.currentRoom;
    if (!room?.isThreeRoom) return;
    if (!game.audioSystem.isZoneMusicActive()) return;

    const track = this._trackPath(this._musicStage(room));
    game.audioSystem.switchMusic(track, track)
      .then(() => game.audioSystem.setLayer2Enabled(false));
  }

  /**
   * An offering landed — move to the next loop. Swapped at the loop boundary
   * so the change lands on the beat rather than cutting the current bar off;
   * the three bounces are the same length, so the boundary lines up exactly.
   */
  _advanceMusic(game, room) {
    if (!game.audioSystem.isZoneMusicActive()) return;
    const track = this._trackPath(this._musicStage(room));
    game.audioSystem.switchMusicAtLoopEnd(track, track)
      .then(() => game.audioSystem.setLayer2Enabled(false));
  }

  /**
   * Leaving hands the zone its music back. Forced, because the override above
   * never touched currentMusicZone (same reason MazeSystem forces it).
   * Called from the neutral-room exit path.
   */
  onRoomExit(game, room) {
    if (!room?.isThreeRoom) return;

    // The cinematic seals this room, so leaving mid-scene is not reachable
    // from inside it — but a wish-revive lands the player back in it and
    // can walk them out. Left set, a stale cinematic would black out the next
    // Three Room this run finds (N×3 can summon it again) before its door was
    // ever touched.
    this.cinematic = null;
    game.deathFightSystem.reset();

    // The Undead risen around a cracked slot belong to this room. The curse
    // they announce does not go with them — game.cursedRun outlives the room,
    // and later phases raise their own in the graveyard and in REST.
    game.undeadSystem.clear();

    if (!game.audioSystem.isZoneMusicActive()) return;
    game.audioSystem.switchZoneMusic(game.currentRoom?.zone || 'green', import.meta.env.BASE_URL, true);
  }

  /**
   * Where retreating south out of the Three Room lands.
   *
   * Normally back into the EXPLORE room the player left, which is what the
   * saved state is for. On a Cursed run the world does not give that back —
   * the retreat walks all the way home, and the run's depth goes with it.
   * REST is where the curse shows itself next, so that is where it puts you.
   */
  retreatsToRest(game, room) {
    return !!room?.isThreeRoom && !!game.cursedRun;
  }

  /**
   * The return exit, when the run is Cursed: the retreat walks home to REST.
   * The saved EXPLORE state is dropped on purpose — the retreat is a retreat,
   * and it costs the depth it was bought at. Only that depth progress is
   * forfeited: the run's quick-slot loadout is not part of the cost and is
   * saved same as any other REST entry (bug #276).
   * Dispatched from NeutralRoomSystem.handleExits; true when it took the exit.
   */
  takeCursedRetreat(game, room) {
    if (!this.retreatsToRest(game, room)) return false;
    game.saveRestLoadout();
    game.savedExploreState = null;
    this.onRoomExit(game, room);
    game.stateMachine.transition(GAME_STATES.REST);
    return true;
  }

  // ── The door ────────────────────────────────────────────────────────────────

  /**
   * SPACE near the shut door (dispatched by NeutralRoomSystem.handleSpacePress).
   * The door opens only on three offerings rightly placed — a power trio or
   * the true 3. A cracked set never opens it, so the Death Fight behind it is
   * always met by an uncursed run. Returns true when the press was consumed.
   */
  handleDoorPress(game) {
    const room = game.currentRoom;
    const door = room?.backgroundObjects?.find(o => o.threeDoor);
    if (!door) return false;
    // Open, it holds nothing of its own; the true 3's WIP Marker stands in it.
    if (door._opened) return game.dialogueSystem.tryOpenNearby();

    // Refused silently while the pattern is unfinished, like every other
    // non-instructive gate in the game.
    if (!this._allFilled(room)) return false;
    if (this.readOffering(room) === 'refused') return false;

    door._opened = true;
    // The way north stands open.
    door.char = '.';
    door.animationChar = '.';
    door.hasCollision = false;
    const { col, row } = door.threeDoorCell;
    if (room.collisionMap?.[row]) room.collisionMap[row][col] = false;

    // What is behind the door depends on what was offered. The power trio
    // buys the north answer, and the north answer is Death.
    // The true 3 is the one set that opens the door and is spared — its way
    // out was never north; it is south of REST, which Phase 2 unseals.
    // Until then a WIP Marker stands in the open doorway.
    if (this.readOffering(room) === 'true-three') {
      door.char = ' ';
      door.animationChar = ' ';
      game.neutralCharacters.push(new WipMarker(door.position.x, door.position.y));
    } else {
      this._beginCinematic(game);
    }

    game.renderer.markBackgroundDirty();
    return true;
  }

  // ── Death, staged ───────────────────────────────────────────────────────────

  /**
   * The room goes out in steps, leaving the player lit and alone; Death then
   * stands up out of the dark at the far end and starts walking.
   *
   * The way back is shut first. Opening the door is a decision, not a look —
   * once it is made the room stops being somewhere the player can leave.
   */
  _beginCinematic(game) {
    this._sealReturn(game.currentRoom);
    this.cinematic = { phase: 'darkening', elapsed: 0, opacity: 0 };
  }

  /**
   * Close the entry edge behind the player. Clearing the exit flag is what
   * does the work in three places at once — the border draws solid over the
   * gap, the return warp zone stops being painted, and handleExits'
   * return branch reads the same flag and refuses to fire. The collision cell
   * is set by hand because ExitSystem.updateExitCollisions only writes cells
   * for exits that still exist, so a cleared flag would otherwise leave the
   * gap walkable under a wall that looks closed.
   */
  _sealReturn(room) {
    if (!room?.exits) return;
    const edge = room.returnExit || 'south';
    if (!room.exits[edge]) return;

    room.exits[edge] = false;
    const cx = Math.floor(GRID.COLS / 2);
    const cy = Math.floor(GRID.ROWS / 2);
    const cell = { north: [0, cx], south: [GRID.ROWS - 1, cx],
                   west: [cy, 0], east: [cy, GRID.COLS - 1] }[edge];
    if (cell && room.collisionMap?.[cell[0]]) room.collisionMap[cell[0]][cell[1]] = true;
  }

  /**
   * Spawn Death as far from the player as the room allows. Once the room has
   * gone black there is no geometry left to respect — only the distance, and
   * the distance is the whole point of the scene. Spawning it at the door
   * (which is where the player is standing to have opened it) is what made
   * the original kill instant.
   */
  _releaseDeath(game) {
    const room = game.currentRoom;
    const best = this._farCorner(game.player);

    const death = new BackgroundObject(DEATH_CHAR, best.x, best.y);
    death.isDeath = true;
    death.drawScale = DEATH_SCALE;
    death.color = DEATH_COLOR;
    death.animationColor = DEATH_COLOR;
    death.hasCollision = false;
    // Struck, never harmed: the puzzleSignal contract (BackgroundObject.takeDamage)
    // keeps its HP and pulses glitterHit on every hit, which update() turns
    // into the knockback. Same setup as the dungeon's switch fixtures.
    death.puzzleSignal = true;
    death.indestructible = false;
    death.hp = 1;
    death.maxHp = 1;
    death.width = DEATH_HITBOX;
    death.height = DEATH_HITBOX;
    death.hitboxOffsetX = (GRID.CELL_SIZE - DEATH_HITBOX) / 2;
    death.hitboxOffsetY = (GRID.CELL_SIZE - DEATH_HITBOX) / 2;
    death.speed = 0;
    death.knockback = { vx: 0, vy: 0, timer: 0 };
    room.backgroundObjects.push(death);
    // Nothing from before the dark carries into the fight.
    game.combatSystem.clear();
    game.renderer.markBackgroundDirty();
  }

  /** The room corner farthest from the player, where Death stands up. */
  _farCorner(p) {
    const margin = GRID.CELL_SIZE * 1.5;
    const corners = [
      { x: margin, y: margin },
      { x: GRID.WIDTH - margin, y: margin },
      { x: margin, y: GRID.HEIGHT - margin },
      { x: GRID.WIDTH - margin, y: GRID.HEIGHT - margin }
    ];
    let best = corners[0];
    let bestDist = -1;
    for (const c of corners) {
      const d = Math.hypot(c.x - p.position.x, c.y - p.position.y);
      if (d > bestDist) { bestDist = d; best = c; }
    }
    return best;
  }

  /**
   * The player was brought back while Death is in the room: by a wish or
   * Death's CONTINUE (WishSystem.executeRevive), or by a Death Save
   * (DeathSaveSystem.tryDeathSave). Whatever killed them, Death goes back to
   * the far corner and starts from a standstill.
   *
   * A fight still standing goes on where it was: an enemy's kill never ends
   * it, and Death's CONTINUE keeps it through the touch. Otherwise the touch
   * ended it (_resolveContactDeath), and the room goes back to the moment
   * Death arrived: the fight to begin again, and nothing left in the room from
   * the one that killed the player.
   */
  onRevive(game) {
    const room = game.currentRoom;
    if (!room?.isThreeRoom) return;
    const death = room.backgroundObjects?.find(o => o.isDeath);
    if (!death) return;

    const corner = this._farCorner(game.player);
    death.position.x = corner.x;
    death.position.y = corner.y;
    death.speed = 0;
    death.knockback = { vx: 0, vy: 0, timer: 0 };
    death.glitterHit = false;

    if (game.deathFightSystem.resume()) {
      // The touch lifted the dark, and Death is only drawn in it.
      this.cinematic = { phase: 'chasing', elapsed: 0, opacity: 1 };
      game.renderer.markBackgroundDirty();
      return;
    }

    game.deathFightSystem.reset();
    room.enemies = (room.enemies || []).filter(e => {
      if (!e.deathFightEnemy) return true;
      game.physicsSystem.removeEntity(e);
      return false;
    });
    game.combatSystem.clear();

    this.cinematic = { phase: 'arriving', elapsed: 0, opacity: 1 };
    game.renderer.markBackgroundDirty();
  }

  /** Stepped darkness for the cinematic — quantized, never a smooth ramp. */
  _steppedOpacity(elapsed) {
    const step = Math.min(Math.floor(elapsed * 1000 / DARKEN_STEP_MS), DARKEN_STEPS);
    return step / DARKEN_STEPS;
  }

  // ── Runtime ─────────────────────────────────────────────────────────────────

  /**
   * Per-frame tick while the player is inside the Three Room. Drives the
   * cinematic and, once Death is walking, homes it at the player — straight
   * line, through walls, no leash, no ceiling on how long it follows. Called
   * from NeutralRoomSystem.updateScriptedRoom; inert in every other room.
   */
  update(dt, game) {
    const room = game.currentRoom;
    if (!room?.isThreeRoom || !room.backgroundObjects) return;
    const p = game.player;
    if (!p || p.hp <= 0) return;

    const cin = this.cinematic;
    if (cin) {
      cin.elapsed += dt;
      if (cin.phase === 'darkening') {
        cin.opacity = this._steppedOpacity(cin.elapsed);
        if (cin.opacity >= 1) {
          cin.phase = 'arriving';
          cin.elapsed = 0;
          this._releaseDeath(game);
        }
        return;
      }
      if (cin.phase === 'arriving') {
        // It is simply there, and it waits a moment before it comes.
        if (cin.elapsed * 1000 >= ARRIVAL_HOLD_MS) {
          cin.phase = 'chasing';
          cin.elapsed = 0;
        }
        return;
      }
    }

    const death = room.backgroundObjects.find(o => o.isDeath);
    if (!death) return;

    // Blows are the shared world tick's, against Death and the fight's
    // enemies alike. How Death moves, and what the fight brings, is the
    // Death Fight's.
    const from = { x: death.position.x, y: death.position.y };
    game.deathFightSystem.update(dt, death);

    // Measured along the frame's whole step: a dash covers more ground in one
    // frame than the kill is wide.
    if (distanceToSegment(p.position, from, death.position) < DEATH_KILL_RADIUS) {
      // It cannot be blocked, dodged, or tanked — its touch is the end.
      p.hp = 0;
      // Beyond naming: clear the record so the ledger does not credit
      // whatever last hit the player before the door shut.
      p._lastDamageCause = null;
      this._resolveContactDeath(game);
    }
  }

  /**
   * Death's touch resolves here rather than through the shared world tick's
   * hp<=0 catch-all, because it is the end outright: no Fairy in a Bottle,
   * no Phoenix Feather. Same audio, same ledger, same
   * transition into GAME_OVER. Keeps
   * REVIVE/CONTINUE live; the wish-revive lands back in this room when the
   * death happened here (WishSystem.executeRevive).
   */
  _resolveContactDeath(game) {
    console.log('💀 Death reached the player.');
    // Hearts break here too, or a wish-revive out of this room would keep them.
    breakOnDeathPassives(game.inventorySystem, game.player);
    captureDeath(game);
    // The Ending reads the fight's phase, so it is named before the reset.
    game.endingSystem.markDeath();
    game.audioSystem.stop();
    game.audioSystem.playSFX('player_death');
    game.combatSystem.clear();
    this.cinematic = null;
    if (!game.deathFightSystem.onPlayerDeath()) game.deathFightSystem.reset();
    game.stateMachine.transition(GAME_STATES.GAME_OVER);
  }
}
