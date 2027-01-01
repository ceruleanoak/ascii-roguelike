// MistBattleSystem — the Mist Battle (the false ending). In Act 1 the player
// commands the three lost characters at once, as one Trine; in Act 2 the
// three fight each other with no input, and the mist takes the victor.
//
// Act 1's shape (see claudedocs/zone-cosmology.md, "The False Ending — the
// Mist Battle"):
// - Three real `Player` bodies. `game.player` is the Primary — a pointer, not a
//   fixed body — so every existing Primary-only path (throw/drop, consumables,
//   pickup, interactions, HUD) keeps working untouched. The other two bodies
//   are Flanks, owned here.
// - The Trine is a triangle whose apex (the Primary) points where the Primary
//   faces; Flanks hold the two back corners, each facing its own nearest
//   enemy (_aimFlank).
// - Flanks mirror the Primary: same attack press (each with its own weapon,
//   aimed at its own target), same slot on 1/2/3, and a roll in the same
//   direction with their own character's roll type.
// - Rotate (triple-tap SPACE) turns the Trine clockwise: `game.player` is
//   repointed at the back-left body and the gear slots swap with it.
// - Only the Primary takes damage: enemies target it alone, and nothing hurts
//   a Flank (hurt, _applyDot). A Primary at 0 HP goes Dormant instead of
//   dying: it hands off to an awake Flank, rides along in its corner, and
//   wakes at full HP after DORMANT_TIME. Only a Primary falling with no awake
//   Flank left ends the run.
// - Each body carries its own character type and its own gear. The global
//   InventorySystem gear slots always mirror the Primary; a Flank's passive
//   armor/consumable stats are projected onto it by briefly loading its gear
//   (see _projectGear).
//
// The fight: a warm-up of mixed gray waves (_updateWaves), then the Grasp
// (GraspSystem) — a climb up a mountain that ends at the Summit, where the
// camera closes in and the Gray King comes (startKing).
//
// The Gray King ('@', data GRAY_KING) is Act 1's last foe: the Trine fights
// it under the player's hand while it wears the Gray Crown. Its fall drops
// the crown; the first Trine body to reach it wears it and turns gray, and
// CROWN_HOLD seconds later Act 2 begins (startAct2). From the crown's drop
// on, the weapon glyphs above the bodies are not drawn: the crown is the
// only glyph above a head (TrineDraw).
//
// Act 2 (startAct2, the Act 2 sections below, AI in mistBattle/autoBattle.js):
// - Three fresh bodies, built from the snapshots (full HP, snapshotted gear),
//   each standing exactly where its Act 1 body stood, facing the same way.
// - They fight each other over the crown: the others go for the wearer; a
//   wearer that falls drops it for the next to take.
// - Seeded: the battle's generator is seeded from the snapshots' content and
//   swapped in for Math.random through every Act 2 update tick (runTick), so
//   the same three lost characters fight the same fight.
// - Every body uses its own consumables and death saves (_withBody).
// - No input: every key is swallowed (handleKeydown).
// - When one body stands wearing the crown, the mist closes over it
//   (GrayZoneSystem.closeOver) and the run resets to the title. No text, no
//   credits.
//
// Reached two ways: the third character the gray mist takes
// (GrayZoneSystem._finalizeMistOut hands `game.graySnapshots` to enterArena),
// and the CheatMenu BOSSES entries (test snapshots: the CheatMenu TRINE
// picks, random where nothing is picked). Both build the arena through
// enterArena.
import { GAME_STATES, GRID, PHYSICS, ROOM_TYPES } from '../game/GameConfig.js';
import { ENDINGS } from './EndingSystem.js';
import { ZONES, ZONE_COLORS } from '../data/zones.js';
import { GRAY_KING } from '../data/enemies.js';
import { blendColors } from './ZoneSystem.js';
import { Player } from '../entities/Player.js';
import { isLeaping } from './leap.js';
import { Enemy } from '../entities/Enemy.js';
import { Item } from '../entities/Item.js';
import { ITEMS, ITEM_TYPES, WEAPON_TYPES, AFFINITY_POOLS } from '../data/items.js';
import { CHARACTER_TYPES } from '../data/characters.js';
import { PUZZLE_ROOM_TEMPLATES } from '../data/dungeonPuzzleTemplates.js';
import { steerToward } from './npcSteering.js';
import { PlayerInputSystem } from './PlayerInputSystem.js';
import { tryDeathSave } from './DeathSaveSystem.js';
import { createPlayerStatusSlots } from './StatusEffectSystem.js';
import { canMirror, mirrorPress, mirrorRelease, mirrorAutoAttack, tickMirroredWeapon, reportHit } from './mirroredWeapon.js';
import { createExplosion } from '../entities/Particle.js';
import { DEATH_CAUSES } from '../data/deathCauses.js';
import { DemoSystem } from './DemoSystem.js';
import { createBrain, driveBody, resolveRivalHits, facingToward } from './mistBattle/autoBattle.js';
import { enemyNearestPoint } from './enemyHitTest.js';
import { emptyPick, fillSnapshots, picksFromSnapshots } from './mistBattle/testSnapshots.js';

const CELL = GRID.CELL_SIZE;
// Trine geometry, in cells, measured from the Primary along its facing.
const FLANK_BACK = 2;
const FLANK_SIDE = 1.5;
// Flanks run a little faster than the Primary so drift (and later, rolls)
// always closes back up; inside SETTLE_RADIUS they ease in proportionally
// instead of overshooting and jittering around the slot.
const FLANK_SPEED_MULT = 1.2;
const SETTLE_RADIUS = CELL;
const ARRIVE_EPSILON = 1.5;
// How long each body's newly held weapon glyph shows above it after a 1/2/3
// swap (seconds).
const SWAP_FLASH_TIME = 0.6;
// ROTATE_TAPS SPACE presses, each within ROTATE_TAP_WINDOW seconds of the
// last, are a Rotate: the first presses attack, the last one rotates.
const ROTATE_TAPS = 3;
const ROTATE_TAP_WINDOW = 0.25;
// After a Rotate the new Primary glides up into the old apex position over
// this many seconds, so the triangle turns in place instead of the whole
// Trine stepping back a corner with every Rotate.
const ROTATE_GLIDE_TIME = 0.2;
// Warm-up waves: when fewer than WAVE_FLOOR enemies remain, WAVE_SIZE more
// arrive after WAVE_DELAY seconds, until the Grasp turns them off
// (`wavesEnabled`, after its WARMUP_WAVES).
const WAVE_FLOOR = 3;
const WAVE_SIZE = 4;
const WAVE_DELAY = 1.5;
// Mist clearing (mistClearings): each living body clears the mist this many
// times the zone's vision radius, so the whole Trine reads at once.
const BODY_MIST_RADIUS_MULT = 1.5;
// Seconds a Dormant Trine body lies still before it wakes at full HP.
const DORMANT_TIME = 15;

/** How many characters the gray mist takes before the Mist Battle begins. */
export const MIST_BATTLE_LOST = 3;
// The Gray King comes this many cells ahead of the Trine's apex (north: the
// Trine faces up the climb), on the nearest free cell to that spot.
const KING_DISTANCE = 5;
// Seconds the Trine stands still between a body taking the crown and Act 2.
const CROWN_HOLD = 1.5;
// The Gray King comes white and fades to its gray (GRAY_KING.color) over
// KING_FADE_TIME seconds, in KING_FADE_STEPS flat bands: no smooth color
// gradient, the same stepped look as the alpha quantization (ASCIIRenderer).
const KING_FADE_FROM = '#ffffff';
const KING_FADE_TIME = 1.2;
const KING_FADE_STEPS = 4;
// Seconds the victor stands before the mist starts to close.
const VICTOR_HOLD = 1.5;
// An Act 2 fight still going after this many seconds is ended by the mist
// anyway: the wearer (else the body with the largest share of its HP left)
// is the one it takes last.
const STALEMATE_TIME = 90;
// A body whose center comes this close to the fallen Gray Crown wears it.
const CROWN_REACH = GRID.CELL_SIZE * 0.75;

// FNV-1a over the snapshots' content: the Act 2 seed. Same three lost
// characters with the same gear → same seed → same fight.
function snapshotSeed(snapshots) {
  let hash = 0x811c9dc5;
  const text = JSON.stringify(snapshots);
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

// Weapons that can't mirror (canMirror: bat, charge hammer, gem wand,
// mana weapons) stay out of all three loadouts: Rotate can promote any body
// to Primary, so every body draws from the same pools. A real mist-out
// snapshot can still carry one; _makeWeapon leaves that slot empty.

// Utility = the weapon families the dungeon puzzle rooms teach on their
// pedestals (whip, boomerang, torch today). Derived from the templates rather
// than a hand-kept list so a new trial's weapon joins the pool automatically.
// A pedestal weapon expands to its whole family: a boomerang to every
// `boomerang` item, anything else to every item sharing its weaponSubtype.
function isUtilityWeapon(data, pedestalData) {
  return pedestalData.some(p =>
    (p.boomerang && data.boomerang) ||
    (p.weaponSubtype && p.weaponSubtype === data.weaponSubtype)
  );
}

function buildLoadoutPools() {
  const pedestalData = Object.values(PUZZLE_ROOM_TEMPLATES)
    .map(t => t.pedestal?.weaponChar && ITEMS[t.pedestal.weaponChar])
    .filter(Boolean);

  const pools = { melee: [], ranged: [], utility: [], armor: [], consumables: [] };
  for (const [char, data] of Object.entries(ITEMS)) {
    if (data.type !== ITEM_TYPES.WEAPON || !canMirror(data)) continue;
    if (isUtilityWeapon(data, pedestalData)) pools.utility.push(char);
    else if (data.weaponType === WEAPON_TYPES.MELEE) pools.melee.push(char);
    else if (data.weaponType === WEAPON_TYPES.GUN || data.weaponType === WEAPON_TYPES.BOW) pools.ranged.push(char);
  }

  // Armor and consumables come from the drop pools — the gear a character
  // could actually have been carrying — not every authored entry.
  const armor = new Set();
  const consumables = new Set();
  for (const affinity of Object.values(AFFINITY_POOLS)) {
    for (const chars of Object.values(affinity.armor || {})) chars.forEach(c => armor.add(c));
    for (const chars of Object.values(affinity.consumables || {})) chars.forEach(c => consumables.add(c));
  }
  pools.armor = [...armor].filter(c => ITEMS[c]?.type === ITEM_TYPES.ARMOR);
  pools.consumables = [...consumables].filter(c => ITEMS[c]?.type === ITEM_TYPES.CONSUMABLE);
  return pools;
}

export class MistBattleSystem {
  constructor(game) {
    this.game = game;
    this.pools = null; // built lazily on first start — ITEMS is static, so once is enough
    // Test tooling, kept outside reset() so it survives rooms and runs: the
    // CheatMenu TRINE picks the BOSSES entries build from
    // (mistBattle/testSnapshots.js), and the snapshots of the last battle
    // started, which the TRINE folder can pin to fight it again.
    this.testPicks = [emptyPick(), emptyPick(), emptyPick()];
    this.lastBattleSnapshots = null;
    this.reset();
  }

  /** True while a Trine exists in the current room. */
  get active() {
    return this.members.length > 0;
  }

  // Room-scoped teardown (RESET_REGISTRY `mistBattleSystem.reset`): leaving the
  // arena ends the battle. Flank bodies are dropped from physics here; the
  // room-scope physicsSystem.clear also covers them, but a re-start inside the
  // same room (re-selecting the cheat entry) must not leave stale bodies.
  reset() {
    for (const member of this.members || []) {
      if (member.body !== this.game.player) this.game.physicsSystem?.removeEntity(member.body);
    }
    // Clockwise ring order. members[(primaryIndex + k) % 3] holds Trine slot k:
    // 0 = apex (Primary), 1 = back-right, 2 = back-left — clockwise when the
    // apex points up.
    this.members = [];
    this.primaryIndex = 0;
    // Last frame's Primary roll state, for the mirrored-dodge edge (_mirrorDodge).
    this.leadRollCooldown = 0;
    this.leadSliding = false;
    // Game-time clock for the Rotate tap window (deterministic, pauses with the game).
    this.clock = 0;
    this.lastSpacePress = -Infinity;
    this.spaceTaps = 0;
    this.glide = null; // { x, y, timer } — the new Primary's run to the old apex
    this.waveTimer = 0;
    // The Grasp ends the warm-up by turning the waves off once it has counted
    // enough of them.
    this.wavesEnabled = true;
    this.wavesSpawned = 0;
    // 1 = the Trine's fight; 2 = the lost characters' auto-battle (startAct2).
    this.act = 1;
    // The snapshots this battle was built from (start); Act 2 rebuilds its
    // bodies from them.
    this.snapshots = null;
    // Act 2: the seeded generator runTick swaps in, the arena center goals
    // are leashed to, the fight clock, rival attack → bodies it is done with,
    // and the ending ({ timer, closing, closed }) once one body stands.
    this.rng = null;
    this.arena = null;
    this.act2Clock = 0;
    this.rivalResolved = new WeakMap();
    this.ending = null;
    // The Gray King while it stands, then the Gray Crown it drops — { x, y }
    // its center on the ground, `wearer` the member wearing it — and the
    // seconds left of the still beat between the crown's taking and Act 2.
    this.king = null;
    this.crown = null;
    this.crownHold = 0;
    // Seconds the King has stood since it came (its white-to-gray fade).
    this.kingFadeTime = 0;
  }

  /**
   * Lost-character snapshots for the test entries, from the TRINE picks
   * (testPicks): three distinct character types, each with 1 melee + 1 ranged
   * + 1 utility weapon, one armor and one consumable, every part not picked
   * rolled at random. Same shape as a `game.graySnapshots` entry.
   */
  rollTestSnapshots() {
    return fillSnapshots(this.testPicks, this.loadoutPools(), Object.keys(CHARACTER_TYPES));
  }

  /** The gear a test snapshot draws from, by kind (melee, ranged, utility, armor, consumables). */
  loadoutPools() {
    this.pools ??= buildLoadoutPools();
    return this.pools;
  }

  /** Pin three snapshots as the TRINE picks, so the test entries build exactly them. */
  pinTestSnapshots(snapshots) {
    this.testPicks = picksFromSnapshots(snapshots);
  }

  /** Clear the TRINE picks: the test entries roll every part again. */
  clearTestPicks() {
    this.testPicks = [emptyPick(), emptyPick(), emptyPick()];
  }

  /**
   * Build the Trine from three snapshots. The existing `game.player` becomes
   * the first member (and Primary) so its wiring (godMode, physics, collision
   * map) carries over; the other two are fresh Flank bodies standing on it —
   * they steer out to their corners, which keeps a spawn inside wall geometry
   * from ever trapping one.
   */
  start(snapshots = null) {
    snapshots ??= this.rollTestSnapshots(); // null as well as omitted
    const game = this.game;
    this.reset();
    this.snapshots = snapshots.slice(0, 3);
    this.lastBattleSnapshots = this.snapshots;

    const primary = game.player;
    snapshots.slice(0, 3).forEach((snap, i) => {
      let body = primary;
      if (i > 0) {
        body = new Player(primary.position.x, primary.position.y);
        body.godMode = primary.godMode;
        body.setCollisionMap(primary.collisionMap);
        game.physicsSystem.addEntity(body);
      }
      game.characterSystem.applyCharacterTypeTo(body, snap.characterType);
      body.quickSlots = snap.quickSlots.map(s => this._makeWeapon(s, body));
      body.activeSlotIndex = 0;
      body.destroyedSlots = [false, false, false];
      body.hp = body.maxHp;
      this.members.push({
        body,
        characterType: snap.characterType,
        swapFlash: 0,
        gear: this._makeGear(snap, body),
        brain: createBrain(),
        fallen: false,
        dormant: 0, // seconds left Dormant (Act 1); 0 = awake
        taken: false, // taken by the Rising Mist: gone for Act 1 and Act 2
      });
    });

    this.primaryIndex = 0;
    game.activeCharacterType = this.members[0].characterType;
    for (const member of this.members) this._projectGear(member);
    this._loadGear(this.members[this.primaryIndex]);
    game.updateUI();
    game.graspSystem.begin(game.currentRoom);
  }

  /** Every awake body, the Primary first (Dormant bodies are not counted). */
  livingBodies() {
    const lead = this.primary;
    if (!lead) return [];
    const out = lead.body.hp > 0 ? [lead.body] : [];
    for (const { body } of this.flanks()) out.push(body);
    return out;
  }

  /**
   * Every body still in the arena, awake or Dormant: what the mist parts
   * around and the climb's rock blocks.
   */
  presentBodies() {
    return this.members.filter(m => m.body.hp > 0 || m.dormant > 0).map(m => m.body);
  }

  /**
   * Damage on a Trine body from a source CombatSystem doesn't resolve (the
   * Grasp). Only the Primary and Held bodies take damage: a hit on a Flank
   * passes through (returns false). Goes through Player.takeDamage, so armor,
   * i-frames and the roll apply; a Primary that drops is caught by
   * _catchPrimaryDeath, and a Held body that drops goes Dormant.
   */
  hurt(body, damage, source, from) {
    if (this.act === 1 && body !== this.game.player && !this.isHeld(body)) return false;
    const result = body.takeDamage(damage, source);
    if (result !== false) reportHit(this.game, body, result, damage, from, 0);
    if (body !== this.game.player && body.hp <= 0) {
      const member = this.members.find(m => m.body === body);
      if (member && this.act === 1) this._goDormant(member);
      else if (member) this._fall(member);
    }
    return result;
  }

  /**
   * Open the Mist Battle arena: a gray combat room holding a Trine built from
   * `snapshots` (random test loadouts when omitted or null). Depth is pinned below
   * ZONES.gray.maxDepth so applyRoomSwap's grayZoneSystem.onRoomEnter doesn't
   * arm the mist-out. The Trine is built AFTER applyRoomSwap — the swap's
   * room-scope reset clears physics and the previous Trine, so building it
   * first would lose the Flanks. `graspPhase` (optional, test entries) skips
   * the warm-up straight to a Grasp phase.
   */
  enterArena(snapshots = null, graspPhase = null) {
    snapshots ??= this.rollTestSnapshots();
    const game = this.game;
    game.bossSystem.deactivate();
    const zone = 'gray';
    game.zoneSystem.currentZone = zone;
    const depth = Math.max(1, (ZONES[zone]?.maxDepth ?? 10) - 1);
    game.zoneDepths[zone] = depth;
    game.roomGenerator.setDepth(depth);

    // Generate around the south spawn (one of the cells createCollisionMap
    // guarantees clear), then move the Primary to a spot with room for the
    // whole Trine — the back corners would sit in the south wall otherwise.
    // The south spawn stays the fallback.
    const southSpawn = { x: Math.floor(GRID.COLS / 2) * CELL, y: (GRID.ROWS - 3) * CELL };
    const newRoom = game.roomGenerator.generateRoom(ROOM_TYPES.COMBAT, southSpawn, zone, null);
    const spawnPos = this.findSpawnAnchor(newRoom) ?? southSpawn;

    game.currentRoom = newRoom;
    game.player.position.x = spawnPos.x;
    game.player.position.y = spawnPos.y;
    game.player.facing = { x: 0, y: -1 };
    game.player.setCollisionMap(newRoom.collisionMap);
    game.interiorManager.reset();
    game.applyRoomSwap(newRoom);

    this.start(snapshots);
    if (graspPhase) game.graspSystem.skipTo(graspPhase);
    game.audioSystem.switchZoneMusic(zone, import.meta.env.BASE_URL);
  }

  // ── The Gray King ────────────────────────────────────────────────────

  /**
   * The Summit: the camera has closed in, and the Gray King comes to the
   * Trine wearing the Gray Crown — the last fight under the player's hand.
   */
  startKing() {
    this.king = this._spawnKing();
  }

  // The Gray King, wired the way RoundCombatSystem wires a wave enemy, on
  // the free cell nearest KING_DISTANCE cells north of the Primary.
  _spawnKing() {
    const game = this.game;
    const room = game.currentRoom;
    const lead = game.player.position;
    const spot = this._freeCellNear(room, Math.round(lead.x / CELL), Math.round(lead.y / CELL) - KING_DISTANCE)
      ?? { x: Math.round((GRID.COLS / 2) * CELL - CELL / 2), y: Math.round((GRID.ROWS / 2) * CELL - CELL / 2) };
    const king = new Enemy('@', spot.x, spot.y, room.depth ?? 0, GRAY_KING);
    king.color = KING_FADE_FROM; // the instance's color; GRAY_KING itself is never touched
    this.kingFadeTime = 0;
    king.setCollisionMap(room.collisionMap);
    king.setBackgroundObjects(room.backgroundObjects);
    king.setSteamClouds?.(game.steamClouds);
    king.setTarget?.(game.player);
    king.setGame?.(game);
    king.setRoom?.(room);
    game.roomGenerator.addEnemyToRoom(room, king);
    game.physicsSystem.addEntity(king);
    return king;
  }

  // The free cell (no wall, no background object, off the room's edge)
  // nearest (col, row), as top-left pixel coords; null when there is none.
  _freeCellNear(room, col, row) {
    const map = room.collisionMap;
    if (!map) return null;
    const rows = map.length;
    const cols = map[0]?.length ?? 0;
    const occupied = new Set();
    for (const obj of room.backgroundObjects || []) {
      occupied.add(`${Math.floor(obj.position.x / CELL)},${Math.floor(obj.position.y / CELL)}`);
    }
    for (let ring = 0; ring < Math.max(rows, cols); ring++) {
      for (let dr = -ring; dr <= ring; dr++) {
        for (let dc = -ring; dc <= ring; dc++) {
          if (Math.max(Math.abs(dr), Math.abs(dc)) !== ring) continue;
          const c = col + dc;
          const r = row + dr;
          if (r < 1 || r >= rows - 1 || c < 1 || c >= cols - 1) continue;
          if (map[r][c] || occupied.has(`${c},${r}`)) continue;
          return { x: c * CELL, y: r * CELL };
        }
      }
    }
    return null;
  }

  // ── Act 2 ─────────────────────────────────────────────────────────────

  /**
   * A body has worn the crown and the hold is over: Act 1 ends. Each Trine
   * body is replaced by a fresh one built from its snapshot, standing where
   * it stood and facing the same way; the wearer's keeps the crown. From
   * here the battle runs itself, seeded.
   */
  startAct2() {
    const game = this.game;
    this.act = 2;
    for (const k of ['w', 'a', 's', 'd', 'space', 'shift', 'tab']) game.keys[k] = false;
    for (const k of Object.keys(game.arrowKeys)) game.arrowKeys[k] = false;
    game.consumableTriggerSystem.disarm();

    // Whatever Act 1 left in the arena goes: its enemies, its attacks, and
    // the rock the climb left standing (shattered, the way breakLoose
    // shatters the room). The fight starts on open ground every time.
    const room = game.currentRoom;
    room.enemies.length = 0;
    game.combatSystem.clear();
    const grasp = game.graspSystem;
    for (const piece of grasp.climb.scenery) {
      grasp.burst(piece.x + piece.w / 2, piece.y + piece.h / 2, 6);
    }
    grasp.climb.scenery = [];

    // The Act 1 bodies leave; the fresh ones take their places.
    const old = this.members;
    const wearerIndex = old.indexOf(this.crown?.wearer);
    for (const { body } of old) game.physicsSystem.removeEntity(body);
    const collisionMap = game.player.collisionMap;
    this.rng = DemoSystem.mulberry32(snapshotSeed(this.snapshots));
    this.act2Clock = 0;
    this.rivalResolved = new WeakMap();
    this.ending = null;
    this.glide = null;

    // A body the Rising Mist took (takeByMist) stays gone: Act 2 rebuilds
    // only the ones it left.
    const kept = this.snapshots.map((snap, i) => ({ snap, from: old[i] })).filter(k => !k.from.taken);
    this.members = kept.map(({ snap, from: { body: from } }) => {
      const body = new Player(from.position.x, from.position.y);
      body.setCollisionMap(collisionMap);
      game.physicsSystem.addEntity(body);
      game.characterSystem.applyCharacterTypeTo(body, snap.characterType);
      body.quickSlots = snap.quickSlots.map(s => this._makeWeapon(s, body));
      body.activeSlotIndex = 0;
      body.destroyedSlots = [false, false, false];
      body.hp = body.maxHp;
      body.facing = { x: from.facing.x, y: from.facing.y };
      return {
        body, characterType: snap.characterType, swapFlash: 0,
        gear: this._makeGear(snap, body), brain: createBrain(), fallen: false, dormant: 0,
      };
    });
    // The fight stays where it starts: its goals are leashed to the middle
    // of the bodies as they stand.
    const n = this.members.length;
    this.arena = {
      x: this.members.reduce((sum, m) => sum + m.body.position.x, 0) / n + CELL / 2,
      y: this.members.reduce((sum, m) => sum + m.body.position.y, 0) / n + CELL / 2,
    };

    this.primaryIndex = 0;
    game.player = this.members[0].body;
    game.activeCharacterType = this.members[0].characterType;
    for (const member of this.members) this._projectGear(member);
    this._loadGear(this.primary);
    const wearer = wearerIndex >= 0 ? kept.findIndex(k => k.from === old[wearerIndex]) : -1;
    if (wearer >= 0) this._crown(this.members[wearer]);
    game.updateUI();
  }

  /**
   * Where the Gray Crown is drawn (TrineDraw) and the mist parts around it:
   * { x, y, worn } — the center of the head wearing it (the King's, then a
   * body's), or of the spot it lies on. Null before the King comes.
   */
  crownSpot() {
    const wearer = this.king ?? this.crown?.wearer?.body;
    if (wearer) return { x: wearer.position.x + CELL / 2, y: wearer.position.y + CELL / 2, worn: true };
    if (!this.crown) return null;
    return { x: this.crown.x, y: this.crown.y, worn: false };
  }

  // The King's color from white to gray, a band at a time; once there it is
  // left alone, so a status tint the Enemy applies to itself isn't fought.
  _fadeKing(deltaTime) {
    if (this.kingFadeTime >= KING_FADE_TIME) return;
    this.kingFadeTime = Math.min(KING_FADE_TIME, this.kingFadeTime + deltaTime);
    const band = Math.floor((this.kingFadeTime / KING_FADE_TIME) * KING_FADE_STEPS) / KING_FADE_STEPS;
    this.king.color = blendColors(KING_FADE_FROM, GRAY_KING.color, band);
  }

  // The King is down (or gone): the crown falls where it stood. On the
  // ground, the first living body to reach it wears it.
  _updateCrown() {
    const king = this.king;
    if (king) {
      if (king.hp > 0 && this.game._activeEnemies().includes(king)) return;
      this.crown = { x: king.position.x + CELL / 2, y: king.position.y + CELL / 2, wearer: null };
      this.king = null;
      return;
    }
    const crown = this.crown;
    if (!crown || crown.wearer) return;
    // The first body to reach it wears it; ring order breaks a same-frame tie.
    for (const member of this.members) {
      const body = member.body;
      if (body.hp <= 0) continue;
      const dist = Math.hypot(body.position.x + CELL / 2 - crown.x, body.position.y + CELL / 2 - crown.y);
      if (dist <= CROWN_REACH) {
        this._crown(member);
        return;
      }
    }
  }

  // `member` wears the Gray Crown, and its body turns gray. Taken in Act 1,
  // it starts the still beat before Act 2 (CROWN_HOLD).
  _crown(member) {
    this.crown.wearer = member;
    member.body.color = ZONE_COLORS.gray;
    member.body.baseColor = ZONE_COLORS.gray;
    if (this.act === 1) this.crownHold = CROWN_HOLD;
  }

  // Act 2 is over once no body stands, or once the one body left wears the
  // crown. A lone body with the crown on the ground walks to it.
  _isOver() {
    const living = this.livingBodies();
    if (living.length === 0) return true;
    return living.length === 1 && this.crown?.wearer?.body === living[0];
  }

  /**
   * Whether the bodies are out of the player's hands (main.js movement lock:
   * no WASD; every key swallowed): Act 2, and the still beat before it.
   */
  holdsTrine() {
    return this.active && (this.act === 2 || this.crownHold > 0);
  }

  /**
   * Run one update tick (main.js's GameLoop callback). During Act 2 the
   * battle's seeded generator stands in for Math.random for the whole tick,
   * so every random draw the fight makes — AI choices, accuracy rolls,
   * dodges, crits — comes from the seed. Rendering runs outside the tick and
   * keeps the real Math.random.
   */
  runTick(tick) {
    if (!this.rng || this.act !== 2) return tick();
    this._withSeed(tick);
    // The mist has closed over the victor (_updateEnding): the Crown Ending.
    // It waits until the tick that closed the mist has run, and the battle
    // stands down first so no later tick re-enters this.
    if (this.ending?.closed) {
      this.reset();
      this.game.endingSystem.endInMist(ENDINGS.CROWN);
    }
  }

  // Run `fn` with the battle's seeded generator standing in for Math.random.
  _withSeed(fn) {
    const realRandom = Math.random;
    Math.random = this.rng;
    try {
      return fn();
    } finally {
      Math.random = realRandom;
    }
  }

  /** Act 2 and the beat before it take no input: every key is swallowed. True when consumed. */
  handleKeydown(e) {
    if (!this.holdsTrine()) return false;
    e.preventDefault();
    return true;
  }

  // Run `fn` with `member` standing in as game.player (its character type
  // the active one) and its gear loaded in the global slots, so player-bound
  // paths (consumable auto-triggers and windups, death saves, _tickBody) act
  // on that body. Raw slot swaps, not a
  // projection: re-projecting every frame would re-arm per-room passives.
  _withBody(member, fn) {
    const game = this.game;
    const primary = this.primary;
    if (member === primary) return fn();
    this._stashGear(primary);
    this._loadSlots(member);
    game.player = member.body;
    // Character-keyed bonuses (Weapons Master training) read the active type.
    game.activeCharacterType = member.characterType;
    try {
      return fn();
    } finally {
      game.player = primary.body;
      game.activeCharacterType = primary.characterType;
      this._stashGear(member);
      this._loadSlots(primary);
    }
  }

  /**
   * Run `fn` with `body` as game.player, for a player-bound path outside
   * this system that touches a body directly (PhysicsSystem's liquid
   * effects): game.player itself runs `fn` as is, and an Act 2 body stands
   * in through _withBody, so the effect lands on that body and its gear
   * (bug #534). Returns whether `fn` ran — false for anything else, Act 1
   * Flanks included (they mirror the Primary and nothing hurts them).
   */
  asPlayerBody(body, fn) {
    if (body === this.game.player) {
      fn();
      return true;
    }
    const member = this.act === 2 ? this.members.find(m => m.body === body) : null;
    if (!member) return false;
    this._withBody(member, fn);
    return true;
  }

  // Each frame of Act 2, after combat: rival hits, then every body at 0 HP
  // gets its death save or falls. A fallen game.player hands the pointer to
  // the next living body. The ending starts once _isOver.
  _resolveAct2() {
    const game = this.game;
    const living = this.members.filter(m => m.body.hp > 0);
    for (const member of living) {
      const rivals = living.filter(m => m !== member).map(m => m.body);
      resolveRivalHits(game, member.body, rivals, this.rivalResolved);
    }
    for (const member of this.members) {
      const body = member.body;
      if (body.hp > 0 || member.fallen) continue;
      if (this._withBody(member, () => tryDeathSave(game))) continue;
      member.fallen = true;
      if (member === this.primary) {
        const next = this.members.findIndex(m => m.body.hp > 0);
        if (next >= 0) this._promote(next);
        this.glide = null;
      }
      this._fall(member);
    }
    if (!this.ending && this._isOver()) this._beginEnding();
  }

  // One crowned body stands (or none): it holds still a moment, then the mist
  // closes over it and the run ends at the title.
  _beginEnding() {
    this.ending = { timer: VICTOR_HOLD, closing: false, closed: false };
    for (const body of this.livingBodies()) {
      body.heldItem?.cancelChargeAndReload?.();
      body.velocity.vx = 0;
      body.velocity.vy = 0;
    }
  }

  // The stalemate cap (STALEMATE_TIME): the mist ends the fight with the
  // wearer — else the body holding the largest share of its HP — as the one
  // left standing, crowned.
  _endStalemate() {
    const living = this.members.filter(m => m.body.hp > 0);
    if (living.length === 0) return this._beginEnding();
    const share = (m) => m.body.hp / m.body.maxHp;
    const wearer = this.crown?.wearer;
    const victor = wearer && wearer.body.hp > 0
      ? wearer
      : living.reduce((best, m) => (share(m) > share(best) ? m : best), living[0]);
    for (const member of living) {
      if (member === victor) continue;
      member.fallen = true;
      member.body.hp = 0;
      this._fall(member);
    }
    const index = this.members.indexOf(victor);
    if (index !== this.primaryIndex) this._promote(index);
    this.glide = null;
    if (victor !== wearer) this._crown(victor);
    this._beginEnding();
  }

  _updateEnding(deltaTime) {
    const ending = this.ending;
    for (const body of this.livingBodies()) {
      body.velocity.vx = 0;
      body.velocity.vy = 0;
    }
    if (ending.closing) return;
    ending.timer -= deltaTime;
    if (ending.timer > 0) return;
    ending.closing = true;
    this.game.grayZoneSystem.closeOver(() => { ending.closed = true; });
  }

  // rest-parity: absent because the Mist Battle only exists in its EXPLORE arena.
  _updateAct2(deltaTime) {
    const game = this.game;
    this.act2Clock += deltaTime;
    for (const member of this.members) {
      if (member.swapFlash > 0) member.swapFlash = Math.max(0, member.swapFlash - deltaTime);
    }
    if (!this.ending && this.act2Clock >= STALEMATE_TIME) this._endStalemate();
    if (!this.ending) {
      this._updateCrown();
      if (this._isOver()) this._beginEnding();
    }

    const living = this.members.filter(m => m.body.hp > 0);
    const crown = this.crown;
    // On the ground, the crown is what every body makes for.
    const seek = crown && !crown.wearer ? { x: crown.x, y: crown.y } : null;
    for (const member of living) {
      const body = member.body;
      // game.player's own tick (Player.update, DoT, held weapon, consumables)
      // runs in main.js; the other two tick here.
      if (body !== game.player) {
        this._applyDot(member, body.update(deltaTime));
        this._withBody(member, () => this._tickBody(deltaTime));
      }
      if (this.ending || body.hp <= 0) continue;
      driveBody(game, member, this._rivalsOf(member, living), this.arena, deltaTime,
        { fire: this._fireAsPlayer, punch: this._punch, onSlotSwitch: this._flashSwap, seek });
    }
    // The bodies shoulder each other apart instead of stacking, pushed after
    // steering so the push rides this frame's physics step.
    if (!this.ending) game.physicsSystem.resolveBodyContacts(this.members.filter(m => m.body.hp > 0).map(m => m.body));
    if (this.ending) this._updateEnding(deltaTime);
  }

  // Who `member` goes for: the crown's wearer; the wearer itself (or anyone,
  // while the crown lies on the ground) goes for every other body.
  _rivalsOf(member, living) {
    const wearer = this.crown?.wearer;
    if (wearer && wearer !== member && wearer.body.hp > 0) return [wearer.body];
    return living.filter(m => m !== member && m.body.hp > 0).map(m => m.body);
  }

  // The player-bound paths main.js runs each frame for game.player, run for
  // another Act 2 body while it stands in as game.player (_withBody): its
  // armor passives (Splinter, Wings' word, the boots' charge, a robe's
  // aura), its dagger's roll-end stab, its held weapon's tick and swing
  // effects, and its consumables. A body fights the same whichever seat it
  // holds (bug #533). Act 1 Flanks don't run these: they mirror the
  // Primary's attacks (tickMirroredWeapon) and nothing hurts them.
  _tickBody(deltaTime) {
    const game = this.game;
    const body = game.player;
    game.armorEffectsSystem.updateSplinter();
    game.wingsSystem.update();
    game.floatingBootsSystem.update(deltaTime);
    game.characterSystem.triggerDaggerRollAttack();
    game.characterSystem.tickHeldItem(deltaTime);
    game.inventorySystem.update(deltaTime, body, game.currentRoom, game.combatSystem, game.steamClouds, game.particles);
    game.armorEffectsSystem.updateRobeAura(deltaTime, body, game.currentRoom, game.particles);
  }

  _flashSwap = (member) => {
    member.swapFlash = SWAP_FLASH_TIME;
  };

  /**
   * A spawn cell for an apex-up Trine: the cell nearest the room center whose
   * whole footprint (apex row plus the rows behind it, FLANK_SIDE either side)
   * is free of walls and background objects. A canonical exit spawn alone
   * isn't enough — the south one sits two rows off the wall, exactly where the
   * back corners land. Returns top-left pixel coords, or null when no cell
   * fits (the caller keeps its own spawn).
   */
  findSpawnAnchor(room) {
    const map = room.collisionMap;
    if (!map) return null;
    const rows = map.length;
    const cols = map[0]?.length ?? 0;
    const occupied = new Set();
    for (const obj of room.backgroundObjects || []) {
      occupied.add(`${Math.floor(obj.position.x / CELL)},${Math.floor(obj.position.y / CELL)}`);
    }
    const halfWidth = Math.ceil(FLANK_SIDE);
    const clear = (c, r) => {
      for (let row = r - 1; row <= r + FLANK_BACK + 1; row++) {
        for (let col = c - halfWidth; col <= c + halfWidth; col++) {
          if (row < 0 || row >= rows || col < 0 || col >= cols) return false;
          if (map[row][col] || occupied.has(`${col},${row}`)) return false;
        }
      }
      return true;
    };
    const centerCol = Math.floor(cols / 2);
    const centerRow = Math.floor(rows / 2);
    const maxRing = Math.max(rows, cols);
    for (let ring = 0; ring < maxRing; ring++) {
      for (let dr = -ring; dr <= ring; dr++) {
        for (let dc = -ring; dc <= ring; dc++) {
          if (Math.max(Math.abs(dr), Math.abs(dc)) !== ring) continue;
          const c = centerCol + dc;
          const r = centerRow + dr;
          if (clear(c, r)) return { x: c * CELL, y: r * CELL };
        }
      }
    }
    return null;
  }

  _makeItem(char, body) {
    return new Item(char, body.position.x, body.position.y);
  }

  // A quick slot from a snapshot. A weapon that can't mirror would sit dead
  // in a Flank's hands and in every Act 2 body's, so the slot is left empty
  // instead. The snapshot itself is untouched: the Act 2 seed is hashed from
  // it, and the same snapshots still build the same bodies.
  _makeWeapon(slot, body) {
    if (!slot) return null;
    const data = ITEMS[slot.char];
    if (data?.type === ITEM_TYPES.WEAPON && !canMirror(data)) return null;
    return this._makeItem(slot.char, body);
  }

  // A member's own gear, from its snapshot. `windups` holds its consumables'
  // pending throws (InventorySystem.consumableWindups while loaded).
  _makeGear(snap, body) {
    const consumables = snap.consumables || [];
    return {
      armor: snap.armor ? this._makeItem(snap.armor.char, body) : null,
      consumables: consumables.map(c => (c ? this._makeItem(c.char, body) : null)),
      spent: consumables.map(() => false),
      cooldowns: consumables.map(() => 0),
      windups: [],
    };
  }

  /**
   * Where the mist parts, for GrayZoneSystem.renderMist: a circle around every
   * living body, `radius` (the zone's current vision radius, in pixels) ×
   * BODY_MIST_RADIUS_MULT, plus the Grasp's parts, scaled by `scale` (the
   * radius's share of its base) so a closing mist closes over them too.
   * Empty when no battle is running — the mist parts around the player alone.
   */
  mistClearings(radius, scale) {
    if (!this.active) return [];
    const out = [];
    for (const body of this.presentBodies()) {
      out.push({ x: body.position.x + CELL / 2, y: body.position.y + CELL / 2, r: radius * BODY_MIST_RADIUS_MULT });
    }
    // The Gray King, and the Gray Crown wherever it lies.
    const crown = this.crownSpot();
    if (crown) out.push({ x: crown.x, y: crown.y, r: radius * BODY_MIST_RADIUS_MULT });
    out.push(...this.game.graspSystem.mistClearings(scale));
    return out;
  }

  /** The member whose body is `game.player`. */
  get primary() {
    return this.members[this.primaryIndex] ?? null;
  }

  /**
   * Every awake non-Primary member in the Trine, in ring order. Dormant
   * members are skipped, and so are Held ones.
   */
  flanks() {
    const out = [];
    for (let k = 1; k < this.members.length; k++) {
      const member = this.members[(this.primaryIndex + k) % this.members.length];
      if (member.body.hp > 0 && !this.isHeld(member.body)) out.push(member);
    }
    return out;
  }

  /**
   * Whether a Great Hand holds this body. A Held body is out of the Trine: it
   * neither mirrors the Primary nor holds its corner, and can't be Rotated to,
   * until the hand lets it go and it runs back to its slot.
   */
  isHeld(body) {
    return body.grabbedBy?.isGraspUnit === true;
  }

  /**
   * A Great Hand has just caught `body` (greatHands.grab). If it was the
   * Primary, control passes to the next free body; with none free, the
   * Primary stays held.
   */
  onHeld(body) {
    if (body !== this.game.player) return;
    body.acceleration.ax = 0;
    body.acceleration.ay = 0;
    // The new Primary holds its ground: gliding to the old apex would run it
    // straight into the hand.
    if (this.rotate()) this.glide = null;
  }

  // Put a member's gear into the global InventorySystem slots. Those slots are
  // the Primary's by contract (HUD, SPACE-armed consumables, death saves all
  // read them), so this is only ever left loaded for the Primary.
  _loadGear(member) {
    this._loadSlots(member);
    this.game.inventorySystem.applyEquipmentEffectsToPlayer(member.body);
  }

  // The slot swap alone, without projecting stats onto the body.
  _loadSlots(member) {
    const inv = this.game.inventorySystem;
    const slots = inv.maxConsumableSlots;
    const fit = (list, fill) => Array.from({ length: slots }, (_, i) => list[i] ?? fill);
    inv.equippedArmor = member.gear.armor;
    inv.equippedConsumables = fit(member.gear.consumables, null);
    inv.spentConsumableSlots = fit(member.gear.spent, false);
    inv.consumableCooldowns = fit(member.gear.cooldowns, 0);
    inv.consumableWindups = member.gear.windups;
  }

  // Project a Flank's passive gear stats (defense, resists, passives) onto its
  // body by loading its gear through the one sanctioned path,
  // EquipmentEffectsSystem.apply, then putting the Primary's gear back.
  _projectGear(member) {
    this._loadGear(member);
    const primary = this.primary;
    if (primary && primary !== member) this._loadGear(primary);
  }

  /** Trine slot k's target position (top-left of the body), relative to the Primary. */
  _slotPosition(k) {
    const lead = this.game.player;
    const fx = lead.facing.x;
    const fy = lead.facing.y;
    const len = Math.hypot(fx, fy) || 1;
    const nx = fx / len;
    const ny = fy / len;
    if (k === 0) return { x: lead.position.x, y: lead.position.y };
    // Right of facing is (-ny, nx); slot 1 = back-right, slot 2 = back-left.
    const side = k === 1 ? 1 : -1;
    return {
      x: lead.position.x - nx * FLANK_BACK * CELL + -ny * side * FLANK_SIDE * CELL,
      y: lead.position.y - ny * FLANK_BACK * CELL + nx * side * FLANK_SIDE * CELL,
    };
  }

  // ── Mirrored attacks ──────────────────────────────────────────────────
  // Flanks fire with the Primary, Galaga-style: the same press, the same
  // facing, each with its own held weapon. A Flank's weapon runs the carrier
  // pattern (CampNPCSystem._tryAttack): `use(body)` / `releaseBow()` build the
  // attack from that body's position, and CombatSystem resolves it. The
  // Primary-only damage modifier (shrines, Frog Coin, training — all read
  // `game.player`) is deliberately not applied to Flank attacks. The press,
  // repeat, release and tick shapes are shared with the Dragon Spirit's Echo
  // (mirroredWeapon.js).

  _fire = (attack) => {
    if (attack) this.game.combatSystem.createAttack(attack, this.game._activeEnemies());
  };

  // An Act 2 body's attack lands as the player's does (fireAttack: the
  // damage modifier and the green action cooldown), read off that body
  // standing in as game.player. Its windups already take the same path
  // through _tickBody's tickHeldItem.
  _fireAsPlayer = (member, attack) => {
    if (attack) this._withBody(member, () => this.game.characterSystem.fireAttack(attack));
  };

  // An empty-handed Act 2 body's Punch, thrown with its own gear worn so its
  // armor's punchDamage hardens it (bug #532).
  _punch = (member) => {
    this._withBody(member, () => this.game.punchSystem.tryPunch(member.body));
  };

  /** SPACE press, right after the Primary's attack (main.js handleSpacePress). */
  onAttackPress() {
    if (!this.active) return;
    for (const { body } of this.flanks()) mirrorPress(body, this._fire);
  }

  /** SPACE release: loose every charged Flank bow (mirrors handleSpaceRelease). */
  onAttackRelease() {
    if (!this.active) return;
    for (const { body } of this.flanks()) mirrorRelease(body, this._fire);
  }

  /**
   * 1/2/3 select the slot on every body at once, and each body flashes its
   * newly held weapon above it so the three loadouts read at a glance.
   * Called after main.js has switched the Primary's slot.
   */
  onSelectSlot(index) {
    if (!this.active) return;
    for (const member of this.members) {
      const body = member.body;
      if (body.hp <= 0) continue;
      if (body !== this.game.player && !body.destroyedSlots?.[index]) {
        if (index !== body.activeSlotIndex) body.heldItem?.cancelChargeAndReload?.();
        body.activeSlotIndex = index;
      }
      member.swapFlash = SWAP_FLASH_TIME;
    }
  }

  // ── Rotate ────────────────────────────────────────────────────────────
  // Triple-tap SPACE turns the Trine clockwise one slot: the back-left Flank
  // becomes the Primary at the apex, the old Primary drops to back-right. The
  // first two taps attack as usual; the third rotates instead.

  /**
   * Called on every SPACE press, ahead of every other SPACE use (pickup,
   * containers, the attack), so each tap counts toward the triple-tap.
   * Returns true when the press completed one and Rotated (the press is
   * consumed). Outside EXPLORE (GAME_OVER after the Trine falls) no tap counts.
   */
  tryRotate() {
    if (!this.active || this.game.stateMachine.getCurrentState() !== GAME_STATES.EXPLORE) return false;
    if (this.act === 2) return true; // Act 2 takes no input: SPACE does nothing
    const inWindow = this.clock - this.lastSpacePress <= ROTATE_TAP_WINDOW;
    this.spaceTaps = inWindow ? this.spaceTaps + 1 : 1;
    this.lastSpacePress = this.clock;
    if (this.spaceTaps < ROTATE_TAPS) return false;
    this.spaceTaps = 0; // the next tap starts a fresh run
    this.lastSpacePress = -Infinity;
    return this.rotate();
  }

  /** Promote the next living member clockwise (back-left first) to Primary. */
  rotate() {
    const n = this.members.length;
    let next = -1;
    for (let k = n - 1; k >= 1; k--) { // back-left (n-1) before back-right
      const idx = (this.primaryIndex + k) % n;
      const body = this.members[idx].body;
      if (body.hp > 0 && !this.isHeld(body)) { next = idx; break; }
    }
    if (next < 0) return false;
    this._promote(next);
    return true;
  }

  _promote(index) {
    const game = this.game;
    const outgoing = this.primary;
    this._stashGear(outgoing);
    // The outgoing body stops answering input; formation steering takes over.
    outgoing.body.acceleration.ax = 0;
    outgoing.body.acceleration.ay = 0;
    outgoing.body.heldItem?.cancelChargeAndReload?.();

    this.glide = { x: outgoing.body.position.x, y: outgoing.body.position.y, timer: ROTATE_GLIDE_TIME };
    this.primaryIndex = index;
    const incoming = this.primary;
    // Keep the Trine's heading: the new apex faces where the old one did.
    incoming.body.facing.x = outgoing.body.facing.x;
    incoming.body.facing.y = outgoing.body.facing.y;
    game.player = incoming.body;
    game.activeCharacterType = incoming.characterType;
    this._loadGear(incoming);
    this.leadRollCooldown = incoming.body.dodgeRoll.cooldownTimer;
    this.leadSliding = incoming.body.continuousRollActive;
    game.updateUI();
  }

  // Copy the global gear slots (the Primary's live gear — consumables may
  // have been spent or cooled down since they were loaded) back onto the member.
  _stashGear(member) {
    const inv = this.game.inventorySystem;
    member.gear.armor = inv.equippedArmor;
    member.gear.consumables = [...inv.equippedConsumables];
    member.gear.spent = [...inv.spentConsumableSlots];
    member.gear.cooldowns = [...inv.consumableCooldowns];
    member.gear.windups = inv.consumableWindups;
  }

  _updateGlide(deltaTime, minSpeed) {
    const glide = this.glide;
    if (!glide) return;
    const body = this.game.player;
    glide.timer -= deltaTime;
    const dist = Math.hypot(glide.x - body.position.x, glide.y - body.position.y);
    if (body.dodgeRoll.active || isLeaping(body)) {
      this.glide = null; // a roll takes over the body
      return;
    }
    if (glide.timer <= 0 || dist < ARRIVE_EPSILON) {
      // Stop on the mark — the glide's speed would otherwise coast past it.
      body.velocity.vx = 0;
      body.velocity.vy = 0;
      this.glide = null;
      return;
    }
    steerToward(this.game, body, glide.x, glide.y, Math.max(minSpeed, dist / glide.timer));
  }

  // ── Mirrored dodge ────────────────────────────────────────────────────
  // When the Primary rolls, every Flank rolls the same way with its OWN
  // character's roll (hide, blink, damage, sprint...). Detected as an edge on
  // the Primary's state rather than hooked into CharacterSystem.updateDodge,
  // so every way a roll starts is covered: a standard roll re-arms
  // dodgeRoll.cooldownTimer (blink included — it is instant, so `active`
  // alone can miss it), and Green Ranger's continuous slide raises
  // continuousRollActive instead.
  _mirrorDodge() {
    const lead = this.game.player;
    const rolled = lead.dodgeRoll.cooldownTimer > this.leadRollCooldown;
    const slid = lead.continuousRollActive && !this.leadSliding;
    this.leadRollCooldown = lead.dodgeRoll.cooldownTimer;
    this.leadSliding = lead.continuousRollActive;

    let direction = null;
    if (rolled) direction = lead.dodgeRoll.direction;
    else if (slid) direction = this._unit(lead.velocity.vx, lead.velocity.vy) ?? lead.facing;
    if (direction) {
      const enemies = this.game._activeEnemies();
      for (const { body } of this.flanks()) {
        if (body.dodgeRoll.active || isLeaping(body)) continue;
        if (!body.startDodgeRoll({ x: direction.x, y: direction.y }, enemies)) continue;
        if (body.pendingBlink) {
          this.game.warpSystem.resolveBlinkTeleport(body.pendingBlink, body);
          body.pendingBlink = null;
        }
      }
    }

    // A roll curves with held input (CharacterSystem.updateDodge); Flanks
    // curve with the Primary's so the Trine keeps its shape mid-roll.
    if (lead.dodgeRoll.active) {
      for (const { body } of this.flanks()) {
        if (body.dodgeRoll.active) body.dodgeRoll.direction = lead.dodgeRoll.direction;
      }
    }
  }

  _unit(x, y) {
    const len = Math.hypot(x, y);
    return len > 0 ? { x: x / len, y: y / len } : null;
  }

  // ── Combat against the Trine ──────────────────────────────────────────
  // Only the Primary takes damage. CombatSystem already resolves enemy attacks
  // against `game.player` alone, so enemy hits need nothing here; the Grasp's
  // own damage goes through hurt(), which passes over the Flanks.

  /**
   * Called from main.js right after CombatSystem.update, before the death
   * check. Returns true when the Primary fell and the Trine caught it (a death
   * save fired or a living Flank was promoted) — main.js must then skip its
   * death path this frame.
   */
  resolveCombat() {
    if (!this.active) return false;
    if (this.act === 2) {
      // Act 2 owns every fall, the last one included: main.js's death path
      // never runs here.
      this._resolveAct2();
      return true;
    }
    this.game.graspSystem.resolveContact();
    return this._catchPrimaryDeath();
  }

  // The Primary is down. An equipped death save gets its normal chance
  // first. With a Flank still awake the Trine doesn't end: the next awake
  // body is promoted and the old Primary goes Dormant in its corner. With
  // no Flank (every other body Held or Dormant) the Trine is over: the other
  // bodies go out with it, and the Primary dies through main.js's normal
  // path (#531).
  _catchPrimaryDeath() {
    const primary = this.primary;
    if (!primary || primary.body.hp > 0) return false;
    if (tryDeathSave(this.game)) return true;
    // No free Flank, but a body still alive in a Great Hand: the hand lets it
    // go and it takes the apex, rather than the Trine falling with it in hand.
    if (this.flanks().length === 0) {
      for (const { body } of this.members) {
        if (body.hp > 0 && this.isHeld(body)) this.game.graspSystem.releaseHeld(body);
      }
    }
    if (this.flanks().length === 0) {
      this._extinguishOthers(primary);
      return false;
    }
    this.rotate();
    this._goDormant(primary);
    this.glide = null; // the new Primary holds its ground; the apex is empty
    return true;
  }

  /**
   * The Rising Mist (grasp/risingMist.js) takes `body` for good: it bursts,
   * leaves physics and every roster (_fall), and Act 2 doesn't rebuild it
   * (startAct2). A Dormant body goes as it lies. A Primary hands off to an
   * awake Flank first; with none, it drops to 0 HP and _catchPrimaryDeath
   * ends the Trine the usual way (an equipped death save still gets its
   * chance, and a saved body isn't taken). Returns whether a body was taken.
   */
  takeByMist(body) {
    if (this.act !== 1) return false;
    const member = this.members.find(m => m.body === body);
    if (!member || member.taken) return false;
    if (member === this.primary) {
      if (!this.rotate()) {
        body.hp = 0;
        return true;
      }
      this.glide = null; // the new Primary holds its ground
    }
    member.taken = true;
    member.dormant = 0;
    this._fall(member);
    return true;
  }

  // The Trine has fallen: every body but the Primary (Held or Dormant) drops
  // to 0 HP and bursts. A hand holding one lets go of a body at 0 HP on its
  // own (greatHands.resolveGrabs).
  _extinguishOthers(primary) {
    for (const member of this.members) {
      if (member === primary || !this.presentBodies().includes(member.body)) continue;
      member.dormant = 0;
      this._fall(member);
    }
  }

  // A body at 0 HP lies Dormant: it stays in physics and keeps its corner of
  // the Trine, but does nothing else (flanks(), rotate() and the Grasp's
  // targeting all skip hp <= 0) until _updateDormant wakes it. Its Status
  // Effects end here, the way death ends them: a body that wakes at full HP
  // wakes clean, not still burning from the blow that put it down.
  _goDormant(member) {
    const body = member.body;
    body.hp = 0;
    body.velocity.vx = 0;
    body.velocity.vy = 0;
    body.heldItem?.cancelChargeAndReload?.();
    body.statusEffects = createPlayerStatusSlots();
    body.emberStacks = 0;
    body.emberStackTimer = 0;
    member.dormant = DORMANT_TIME;
  }

  /** How far a Dormant member is toward waking, 0 → 1 (drawTrine's fade). */
  dormantRecovery(member) {
    return 1 - member.dormant / DORMANT_TIME;
  }

  _updateDormant(deltaTime) {
    for (const member of this.members) {
      if (member.dormant <= 0) continue;
      member.dormant = Math.max(0, member.dormant - deltaTime);
      if (member.dormant === 0) member.body.hp = member.body.maxHp;
    }
  }

  // A member leaves the fight: burst, out of physics, out of every roster
  // (flanks(), rotate() and the draw all skip hp <= 0).
  _fall(member) {
    const game = this.game;
    const body = member.body;
    body.hp = 0;
    body.velocity.vx = 0;
    body.velocity.vy = 0;
    body.heldItem?.cancelChargeAndReload?.();
    game.physicsSystem.removeEntity(body);
    // A fallen wearer drops the crown where it fell, for the next to take.
    if (this.crown?.wearer === member) {
      this.crown = { x: body.position.x + CELL / 2, y: body.position.y + CELL / 2, wearer: null };
    }
    const burst = createExplosion(body.position.x + CELL / 2, body.position.y + CELL / 2, 20, body.color);
    game.particles.push(...burst);
    for (const particle of burst) game.physicsSystem.addEntity(particle);
  }

  // Keep the arena fed: mixed gray-zone enemies, topped up through the
  // Quagmire's live wave spawner.
  _updateWaves(deltaTime) {
    const room = this.game.currentRoom;
    if (!this.wavesEnabled) return;
    if (!room || room.enemies.length >= WAVE_FLOOR) {
      this.waveTimer = WAVE_DELAY;
      return;
    }
    this.waveTimer -= deltaTime;
    if (this.waveTimer > 0) return;
    this.waveTimer = WAVE_DELAY;
    this.game.roundCombatSystem.spawnWave(room, WAVE_SIZE);
    this.wavesSpawned++;
  }

  // Burn/poison ticks a non-Primary body's own Player.update reports (the
  // Primary's go through StatusEffectSystem.applyPlayerDot, which is
  // game.player-bound). Act 2 only: in Act 1 only the Primary takes damage,
  // so a Flank carrying a burn from its turn at the apex doesn't tick it.
  // A body burned to 0 HP falls in _resolveAct2, after its death save.
  _applyDot(member, tick) {
    if (!tick || this.act === 1) return;
    const body = member.body;
    if (tick.burnDamage) body.takeDamage(tick.burnDamage, { isBullet: false, element: 'burn', cause: DEATH_CAUSES.burn });
    if (tick.poisonDamage) body.takeDamage(tick.poisonDamage, { isBullet: false, element: 'poison', cause: DEATH_CAUSES.poison });
  }

  // A Flank faces its nearest living enemy that can be hurt (eight
  // directions, the Act 2 bodies' facingToward), so its mirrored attacks
  // fly at its own target.
  // With nothing to aim at it keeps the Primary's facing. A swing keeps the
  // facing it started with, as the Primary's does while SPACE is held.
  _aimFlank(body, lead) {
    if (PlayerInputSystem.swingHoldsFacing(body.heldItem)) return;
    const cx = body.position.x + CELL / 2;
    const cy = body.position.y + CELL / 2;
    let best = null;
    let bestDist = Infinity;
    for (const enemy of this.game._activeEnemies()) {
      if (enemy.hp <= 0 || enemy.isDying || enemy.graspRemoved || (enemy.plane ?? 0) !== 0) continue;
      // A part no blow can hurt right now (a Great Hand rising or holding)
      // isn't worth facing.
      if (enemy.isVulnerable?.() === false) continue;
      // Aim at the nearest point of its art (a Great Hand's hitbox middle
      // can sit in the empty part of its frame); an ordinary enemy keeps its
      // hitbox middle.
      const at = enemy.getHitbox
        ? enemyNearestPoint(enemy, cx, cy, 'hitbox')
        : { x: enemy.position.x + CELL / 2, y: enemy.position.y + CELL / 2 };
      const dx = at.x - cx;
      const dy = at.y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist < bestDist) { bestDist = dist; best = { dx, dy }; }
    }
    const facing = best ? facingToward(best.dx, best.dy) : null;
    if (facing && (facing.x !== 0 || facing.y !== 0)) {
      body.facing.x = facing.x;
      body.facing.y = facing.y;
    } else {
      body.facing.x = lead.facing.x;
      body.facing.y = lead.facing.y;
    }
  }

  // Act 1's end: the Gray King's crown, and once a body wears it the still
  // beat before Act 2: every body stands where it is (no formation
  // steering) until CROWN_HOLD runs out. True while the beat holds.
  _updateCrownHold(deltaTime) {
    if (this.king) this._fadeKing(deltaTime);
    if (this.king || (this.crown && !this.crown.wearer)) this._updateCrown();
    if (this.crownHold <= 0) return false;
    for (const body of this.presentBodies()) {
      body.velocity.vx = 0;
      body.velocity.vy = 0;
      body.acceleration.ax = 0;
      body.acceleration.ay = 0;
    }
    this.crownHold = Math.max(0, this.crownHold - deltaTime);
    if (this.crownHold === 0) this.startAct2();
    return true;
  }

  // rest-parity: absent because the Mist Battle only exists in its EXPLORE arena.
  update(deltaTime) {
    if (!this.active) return;
    if (this.act === 2) {
      this._updateAct2(deltaTime);
      return;
    }
    const game = this.game;
    const lead = game.player;
    const flankSpeed = PHYSICS.PLAYER_SPEED * FLANK_SPEED_MULT;
    this.clock += deltaTime;

    for (const member of this.members) {
      if (member.swapFlash > 0) member.swapFlash = Math.max(0, member.swapFlash - deltaTime);
    }
    this._updateDormant(deltaTime);
    this._mirrorDodge();
    this._updateGlide(deltaTime, flankSpeed);

    this._updateWaves(deltaTime);
    game.graspSystem.update(deltaTime);
    if (this._updateCrownHold(deltaTime)) return;

    for (let k = 1; k < this.members.length; k++) {
      const member = this.members[(this.primaryIndex + k) % this.members.length];
      const body = member.body;
      const dormant = member.dormant > 0;
      if (body.hp <= 0 && !dormant) continue;
      if (!dormant) {
        this._applyDot(member, body.update(deltaTime));
        // Held, it's out of the Trine: no aiming, no mirrored attacks.
        if (!this.isHeld(body)) {
          this._aimFlank(body, lead);
          tickMirroredWeapon(game, body, deltaTime, this._fire);
          mirrorAutoAttack(game, body, this._fire);
        }
      }
      // A Dormant body is carried along in its corner so the Trine keeps its shape.
      if (body.dodgeRoll.active || isLeaping(body)) continue; // the roll owns velocity; drift back afterward
      if (body.grabbed) continue; // a Great Hand holds it (GraspSystem)

      const slot = this._slotPosition(k);
      const dist = Math.hypot(slot.x - body.position.x, slot.y - body.position.y);
      if (dist < ARRIVE_EPSILON) {
        body.velocity.vx = 0;
        body.velocity.vy = 0;
        continue;
      }
      const speed = dist < SETTLE_RADIUS ? flankSpeed * (dist / SETTLE_RADIUS) : flankSpeed;
      steerToward(game, body, slot.x, slot.y, speed);
    }
  }
}
