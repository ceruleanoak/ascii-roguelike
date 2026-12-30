import { GRID, COLORS } from '../game/GameConfig.js';
import { pickRandomCatch } from '../data/fishingTables.js';
import { Fisherman } from '../entities/Fisherman.js';
import { sellCatchToFisherman } from './fishermanTrade.js';

const COIN_ARC_DURATION = 0.55; // matches the well/camp-NPC coin arcs
const CAST_DELAY = 0.9;  // coin lands → fish appears
const CUT_DELAY  = 1.2;  // fish on display → fisherman cuts it open

// The cut beat is the player's Sword arc (Item.createMeleeArc), rebuilt here
// without a CombatSystem attack so it has no hitbox: a '/' at -45°/0°/+45°
// about the facing, each shown BLADE_HOLD, staggered BLADE_STEP.
const BLADE_CHAR = '/';
const BLADE_NATURAL_ANGLE = -Math.PI / 4; // '/' in Item.getMeleeDrawAngle's table
const BLADE_STEP = 0.05;                   // the Sword's patternSpeed
const BLADE_HOLD = 0.1;                    // createMeleeArc's per-hit duration
const BLADE_OFFSETS = [-Math.PI / 4, 0, Math.PI / 4];
const STRUCK_LINGER = 0.12;                // fish stays flashed white before it opens
const SWING_DURATION = BLADE_STEP * (BLADE_OFFSETS.length - 1) + BLADE_HOLD + STRUCK_LINGER;

/**
 * FishermanDemoSystem — the hut fisherman's paid lesson.
 *
 * SPACE near the hut Fisherman (after his tips have been heard once, and with a
 * coin in the wallet) has him offer the lesson; the next SPACE accepts and
 * spends the coin. No coin is ever taken unasked. He produces a fish, pauses, then demonstrates cutting it open —
 * the catch's ingredients scatter and are picked up by the normal passive
 * pickup mechanics. Teaches "a blade opens the catch" by showing, not telling.
 *
 * Hut interiors only (the shore Fisherman sells a rod instead —
 * ShoreFishermanSystem).
 */
export class FishermanDemoSystem {
  constructor(game) {
    this.game = game;
    this.state = null; // { phase: 'cast'|'cut'|'swing', timer, fisherman, fish: {char,color,x,y,drops} }
    this.coinAnim = null; // { startX, startY, endX, endY, t, spinPhase, fisherman } — interior coords
    this.offeredBy = null; // the Fisherman whose offer stands; dropped on leaving the hut
  }

  getFishMarker() {
    return this.state?.fish ?? null;
  }

  getCoinAnim() {
    return this.coinAnim;
  }

  /**
   * The cut beat's blade arc while the Fisherman swings, or null.
   * HutInteriorOverlay draws it beside the demoFish marker.
   */
  getBladeSwing() {
    if (this.state?.phase !== 'swing') return null;
    const { fisherman: f, fish } = this.state;
    const half = GRID.CELL_SIZE / 2;
    const cx = f.position.x + half;
    const cy = f.position.y + half;
    const facing = Math.atan2(fish.y - f.position.y, fish.x - f.position.x);
    const elapsed = SWING_DURATION - this.state.timer;
    const blades = [];
    BLADE_OFFSETS.forEach((offset, i) => {
      const start = i * BLADE_STEP;
      if (elapsed < start || elapsed >= start + BLADE_HOLD) return;
      const angle = facing + offset;
      blades.push({
        x: cx + Math.cos(angle) * GRID.CELL_SIZE,
        y: cy + Math.sin(angle) * GRID.CELL_SIZE,
        drawAngle: angle - BLADE_NATURAL_ANGLE
      });
    });
    // The middle blade lands on the fish's cell.
    return { char: BLADE_CHAR, color: COLORS.ITEM, blades, fishStruck: elapsed >= BLADE_STEP };
  }

  /** SPACE dispatch — returns true when the press was consumed. */
  trySpacePress() {
    const game = this.game;
    const player = game.player;
    if (!player?.inHut || !game.activeFloor) return false;

    const fisherman = game.activeFloor.npcs?.find(n => n instanceof Fisherman);
    if (!fisherman || !fisherman.coinDemoEnabled) return false;

    if (!fisherman.isInRange(player)) return false;
    // Cursed Run: no trade — the press falls through to his one line.
    if (game.cursedRun && !this.state && !this.coinAnim) return false;

    // Demo already running (or coin in flight) — swallow the press so SPACE
    // can't reopen tips dialogue over the demonstration.
    if (this.state || this.coinAnim) return true;

    // First interaction is always the tips; the trades unlock after.
    if (!fisherman.spokenOnce) return false;
    if (sellCatchToFisherman(game)) return true;
    if (!game.inventorySystem?.hasCoin()) return false;

    // He asks first; pressing SPACE again is the yes.
    if (this.offeredBy !== fisherman) {
      this.offeredBy = fisherman;
      game.dialogueSystem?.open(fisherman, ["GOT A COIN? I'LL SHOW YOU THE TRICK."]);
      return true;
    }
    this.offeredBy = null;

    // Pay: the coin arcs from player to fisherman (well/camp-NPC ritual);
    // the demonstration starts when it lands.
    game.inventorySystem.removeCoin();
    this.coinAnim = {
      startX: player.position.x + GRID.CELL_SIZE / 2,
      startY: player.position.y + GRID.CELL_SIZE / 2,
      endX: fisherman.position.x + GRID.CELL_SIZE / 2,
      endY: fisherman.position.y + GRID.CELL_SIZE / 2,
      t: 0, spinPhase: 0,
      fisherman
    };
    return true;
  }

  update(dt) {
    if (!this.game.player?.inHut) this.offeredBy = null;
    if (!this.state && !this.coinAnim) return;
    const game = this.game;

    // Player left the hut mid-demo — cancel quietly.
    if (!game.player?.inHut || !game.activeFloor) {
      this.state = null;
      this.coinAnim = null;
      return;
    }

    if (this.coinAnim) {
      this.coinAnim.t += dt;
      this.coinAnim.spinPhase += dt * 12;
      if (this.coinAnim.t >= COIN_ARC_DURATION) {
        const fisherman = this.coinAnim.fisherman;
        this.coinAnim = null;
        game.audioSystem?.playSFX?.('coin_plink');
        this._beginDemo(fisherman);
      }
      return;
    }

    this.state.timer -= dt;
    if (this.state.timer > 0) return;

    if (this.state.phase === 'cast') {
      // Fish appears beside the fisherman.
      const f = this.state.fisherman;
      const catchData = this._rollIngredientCatch();
      this.state.fish = {
        char: catchData.char,
        color: catchData.color,
        x: f.position.x - GRID.CELL_SIZE,
        y: f.position.y,
        drops: catchData.drops
      };
      this.state.phase = 'cut';
      this.state.timer = CUT_DELAY;
      return;
    }

    if (this.state.phase === 'cut') {
      // The blade comes down: the Sword arc sweeps over the fish (getBladeSwing).
      game.audioSystem?.playSFX?.('attack_blade');
      this.state.phase = 'swing';
      this.state.timer = SWING_DURATION;
      return;
    }

    // 'swing' done — the demonstration: ingredients burst out of the fish and
    // land for normal passive pickup (LootSystem tags them hutPlane automatically).
    const fish = this.state.fish;
    const scatter = () => (Math.random() - 0.5) * GRID.CELL_SIZE * 2;
    for (const dropChar of fish.drops) {
      game.lootSystem.spawnIngredientDrop(
        dropChar,
        fish.x + scatter(),
        fish.y + scatter()
      );
    }
    game.dialogueSystem?.open(this.state.fisherman, ['A BLADE OPENS THE CATCH.']);
    this.state = null;
  }

  _beginDemo(fisherman) {
    this.game.dialogueSystem?.open(fisherman, ['WATCH CLOSE.']);
    this.state = { phase: 'cast', timer: CAST_DELAY, fisherman, fish: null };
  }

  // ── PERSUADE (InfluenceSystem) ──────────────────────────────────────────────

  /** He refuses only mid-demonstration; otherwise the lesson is his to give. */
  persuadeRefusal() {
    return this.state || this.coinAnim ? 'I HAVE NOTHING.' : null;
  }

  /** The lesson, without the coin and without hearing his tips first. */
  persuade(fisherman) {
    if (!this.persuadeRefusal()) this._beginDemo(fisherman);
  }

  /**
   * Roll the hut zone's table for a catch that actually carries ingredients —
   * re-roll specials-only catches (e.g. Empty Bottle) so the lesson always
   * has something to cut open.
   */
  _rollIngredientCatch() {
    const zone = this.state.fisherman.zoneName || 'green';
    for (let i = 0; i < 8; i++) {
      const c = pickRandomCatch(zone);
      if (c?.drops?.length) return c;
    }
    return { char: 'ծ', color: '#aaddff', drops: ['m'] };
  }
}
