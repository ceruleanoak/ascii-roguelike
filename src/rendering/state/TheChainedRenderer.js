import { GRID } from '../../game/GameConfig.js';
import { ARM_REACH, CHAIN_LENGTH } from '../../entities/TheChained.js';
import { RED_CHAINED_SPEC } from '../../data/dungeonBosses/red.js';

const C = GRID.CELL_SIZE;
const COLORS = RED_CHAINED_SPEC.colors;

const CHAIN_LINKS = 16;   // links in a whole chain, however far it stretches
const LINK_GAP   = 0.55; // cells between the links of a broken stub
const STAPLE_STUB = 4;   // links left hanging from the staple once broken
const CUFF_STUB   = 3;   // and from the cuff
const SAG_DEPTH  = 2.4;  // cells a fully slack chain sags at its middle
const SWAY_AMP   = 0.9;  // cells a slack chain sways side to side
const SWAY_SPEED = 2.2;  // the Goo Dragon neck's travelling-wave speed
const RATTLE_AMP = 0.09; // cells a taut chain trembles
const RATTLE_SPEED = 41;
const STUB_SWING = 0.28; // radians a broken stub swings
const STUB_SWING_SPEED = 2.1;
const ARM_GAP    = 0.5;  // cells between arm glyphs
const ARM_SCALE  = 1.25; // arm glyphs drawn heavy
const FIST_SCALE = 1.2;
const EYE_LOOK   = 0.22; // cells an eye shifts toward what it watches
const STRAIN_SHAKE = 0.08; // cells the face trembles at the end of its chains

/**
 * TheChainedRenderer: the Chained's body (src/entities/TheChained.js). A pure
 * reader, like HoardmawRenderer: the entity decides where everything is.
 * Drawn through BossRenderer.renderBossComposite, in the interior pass.
 *
 * Back to front: the chains from each wall staple to its cuff, the arms, the
 * fists, the face. The eyes watch the quarry, the harp: a player who looks
 * sees who the Chained hates (the tell, claudedocs/dungeon-boss-red.md).
 */
export class TheChainedRenderer {
  constructor(renderer) {
    this.renderer = renderer;
  }

  render(game) {
    if (!game.activeFloor?.isVault) return;
    const chained = game.dungeonBossSystem?.theChained.chained;
    if (!chained || chained.defeated) return;

    const flash = chained.hitFlash > 0 && Math.floor(performance.now() / 1000 * 24) % 2 === 0;
    const blink = chained.getNearDeathBlinkColor();
    const tint = color => blink ?? (flash ? '#ffffff' : color);

    // The staples are wall fixtures and draw themselves (TheChainedSystem).
    for (const arm of chained.arms) this._drawChain(chained, arm);
    for (const arm of chained.arms) this._drawArm(chained, arm, tint);
    this._drawFace(chained, tint);
    this._drawHealthBar(chained);
  }

  /**
   * One chain, link by link, after the Goo Dragon's necks
   * (BossRenderer._drawBossNeck): a fixed count of links, so their spacing
   * stretches with the chain instead of links popping in and out, and a
   * travelling sway whose envelope pins both ends. With slack it sags and
   * sways; pulled to its full length it runs straight and trembles with the
   * strain. Round links alternate with links seen edge-on, which take the
   * glyph of the way the chain runs there. Broken, a stub hangs from the
   * staple and another from the cuff.
   */
  _drawChain(chained, arm) {
    const now = performance.now() / 1000;
    const wrist = this._wrist(arm);
    if (arm.broken) {
      this._drawHangingLinks(arm.staple, STAPLE_STUB, now, arm.side);
      this._drawHangingLinks(wrist, CUFF_STUB, now + 1.3, -arm.side);
      return;
    }
    const { staple } = arm;
    const dx = wrist.x - staple.x, dy = wrist.y - staple.y;
    const d = Math.hypot(dx, dy) || 1;
    const slack = Math.max(0, CHAIN_LENGTH * C - d) / (CHAIN_LENGTH * C);
    const taut = chained.chainTaut(arm);
    const sag = slack * C * SAG_DEPTH;
    const sway = slack * C * SWAY_AMP;
    const perpX = -dy / d, perpY = dx / d;
    const points = [];
    for (let i = 0; i <= CHAIN_LINKS; i++) {
      const t = i / CHAIN_LINKS;
      const envelope = Math.sin(t * Math.PI); // 0 at the staple and the cuff
      const wave = taut
        ? Math.sin(now * RATTLE_SPEED + i * 1.7) * RATTLE_AMP * C * envelope
        : Math.sin(t * Math.PI * 3 - now * SWAY_SPEED) * sway * envelope;
      points.push({
        x: staple.x + dx * t + perpX * wave,
        y: staple.y + dy * t + perpY * wave + sag * envelope,
      });
    }
    this._drawLinks(points);
  }

  /** The cuff the chain is fastened to, just above the fist. */
  _wrist(arm) {
    return { x: arm.fist.x, y: arm.fist.y - C * 0.9 };
  }

  /** A broken stub: `count` links hanging from `from`, swinging a little. */
  _drawHangingLinks(from, count, phase, lean) {
    const angle = Math.sin(phase * STUB_SWING_SPEED) * STUB_SWING + lean * 0.12;
    const points = [];
    for (let i = 0; i <= count; i++) {
      const r = i * LINK_GAP * C;
      points.push({ x: from.x + Math.sin(angle) * r, y: from.y + Math.cos(angle) * r });
    }
    this._drawLinks(points);
  }

  /** Round links on even points, edge-on links on odd ones, turned to the run. */
  _drawLinks(points) {
    const edge = RED_CHAINED_SPEC.chainEdge;
    for (let i = 1; i < points.length; i++) {
      const p = points[i];
      if (i % 2 === 0) {
        this.renderer.drawEntity(p.x, p.y, RED_CHAINED_SPEC.chainLink, COLORS.chain);
        continue;
      }
      const a = points[i - 1], b = points[Math.min(points.length - 1, i + 1)];
      const tx = b.x - a.x, ty = b.y - a.y;
      const glyph = Math.abs(ty) < Math.abs(tx) * 0.4 ? edge.flat
        : Math.abs(tx) < Math.abs(ty) * 0.4 ? edge.steep
        : tx * ty > 0 ? edge.down : edge.up;
      this.renderer.drawEntity(p.x, p.y, glyph, COLORS.chain);
    }
  }

  /** Shoulder to fist, bowed outward at the elbow; the cuff; the fist. */
  _drawArm(chained, arm, tint) {
    const s = chained.shoulder(arm);
    const f = arm.fist;
    const d = Math.hypot(f.x - s.x, f.y - s.y);
    // Its chain broken, the arm hangs straight: no bow at the elbow.
    const bend = arm.broken ? 0 : Math.max(0, ARM_REACH * C - d) * 0.25 * arm.side;
    const n = Math.max(2, Math.ceil(d / (ARM_GAP * C)));
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const x = s.x + (f.x - s.x) * t + Math.sin(Math.PI * t) * bend;
      const y = s.y + (f.y - s.y) * t;
      this.renderer.drawEntityScaled(x, y, '#', tint(COLORS.arm), ARM_SCALE);
    }
    const swinging = arm.state === 'windup' || arm.state === 'sweep';
    const cuff = this._wrist(arm);
    this.renderer.drawEntity(cuff.x, cuff.y, '=', COLORS.cuff);
    RED_CHAINED_SPEC.fist.forEach((row, r) => {
      [...row].forEach((ch, c) => {
        const x = f.x + (c - 1) * C * 0.75;
        const y = f.y + (r - 0.5) * C * 0.8;
        this.renderer.drawEntityScaled(x, y, ch, tint(swinging ? '#e07050' : COLORS.fist), FIST_SCALE);
      });
    });
  }

  _drawFace(chained, tint) {
    const shake = chained.straining && chained.step
      ? (Math.sin(performance.now() / 1000 * 53) * STRAIN_SHAKE * C) : 0;
    RED_CHAINED_SPEC.face.forEach((row, r) => {
      [...row].forEach((ch, c) => {
        if (ch === ' ') return;
        const { x, y } = chained.glyphAt(r, c);
        const teeth = ch === 'V' || (ch === '^' && r === RED_CHAINED_SPEC.face.length - 1);
        this.renderer.drawEntity(x + shake, y, ch, tint(teeth ? COLORS.teeth : COLORS.face));
      });
    });
    // The eyes look at the quarry.
    for (const [r, c, ch] of RED_CHAINED_SPEC.eyes) {
      const { x, y } = chained.glyphAt(r, c);
      const dx = chained.quarry.x - x, dy = chained.quarry.y - y;
      const d = Math.hypot(dx, dy) || 1;
      this.renderer.drawEntity(x + shake + (dx / d) * EYE_LOOK * C, y + (dy / d) * EYE_LOOK * C,
        ch, tint(COLORS.eyes));
    }
  }

  /** Shown once it has been hurt. It only ever falls: one phase. */
  _drawHealthBar(chained) {
    if (!chained.hasTakenDamage || chained.ending === 'done') return;
    const ctx = this.renderer.fgCtx;
    const BAR_W = C * 6;
    const BAR_H = 4;
    const barX = chained.position.x - BAR_W / 2;
    const barY = chained.glyphAt(0, 0).y - C * 1.2;
    ctx.fillStyle = '#333333';
    ctx.fillRect(barX, barY, BAR_W, BAR_H);
    ctx.fillStyle = COLORS.hpBar;
    ctx.fillRect(barX, barY, BAR_W * Math.max(0, chained.hp / chained.maxHp), BAR_H);
  }
}
