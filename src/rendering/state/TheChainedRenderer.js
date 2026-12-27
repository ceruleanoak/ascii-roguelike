import { GRID } from '../../game/GameConfig.js';
import { ARM_REACH, CHAIN_LENGTH } from '../../entities/TheChained.js';
import { RED_CHAINED_SPEC } from '../../data/dungeonBosses/red.js';

const C = GRID.CELL_SIZE;
const COLORS = RED_CHAINED_SPEC.colors;

const LINK_GAP   = 0.55; // cells between chain links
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
 * Back to front: the chains from each wall staple to its wrist, the arms, the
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

    for (const arm of chained.arms) this._drawChain(chained, arm);
    for (const arm of chained.arms) this._drawArm(chained, arm, tint);
    this._drawFace(chained, tint);
    this._drawHealthBar(chained);
  }

  /** Links from the staple to the wrist, sagging by however much slack there is. */
  _drawChain(chained, arm) {
    const { staple, fist } = arm;
    const d = Math.hypot(fist.x - staple.x, fist.y - staple.y);
    const sag = Math.max(0, CHAIN_LENGTH * C - d) * 0.35;
    const n = Math.max(2, Math.ceil(d / (LINK_GAP * C)));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = staple.x + (fist.x - staple.x) * t;
      const y = staple.y + (fist.y - staple.y) * t + Math.sin(Math.PI * t) * sag;
      this.renderer.drawEntity(x, y, i % 2 ? '-' : 'o', COLORS.chain);
    }
    this.renderer.drawEntityScaled(staple.x, staple.y, 'O', COLORS.staple, 1.2);
  }

  /** Shoulder to fist, bowed outward at the elbow; the cuff; the fist. */
  _drawArm(chained, arm, tint) {
    const s = chained.shoulder(arm);
    const f = arm.fist;
    const d = Math.hypot(f.x - s.x, f.y - s.y);
    const bend = Math.max(0, ARM_REACH * C - d) * 0.25 * arm.side;
    const n = Math.max(2, Math.ceil(d / (ARM_GAP * C)));
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const x = s.x + (f.x - s.x) * t + Math.sin(Math.PI * t) * bend;
      const y = s.y + (f.y - s.y) * t;
      this.renderer.drawEntityScaled(x, y, '#', tint(COLORS.arm), ARM_SCALE);
    }
    const swinging = arm.state === 'windup' || arm.state === 'sweep';
    this.renderer.drawEntity(f.x, f.y - C * 0.9, '=', COLORS.cuff);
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
    if (!chained.hasTakenDamage) return;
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
