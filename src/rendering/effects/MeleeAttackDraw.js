import { GRID } from '../../game/GameConfig.js';
import { drawTelegraph } from '../../game/Telegraph.js';

const SCRATCH_TRAVEL = 6; // px the claw marks slide over their flash

/**
 * MeleeAttackDraw — the two melee passes, the player's and the enemies'.
 *
 * Lifted out of ExploreRenderer, which owned both bodies and needed nothing
 * from itself to run them but the ASCIIRenderer. ExploreRenderer still declares
 * the methods, because the interior PiP overlays call them by name with
 * hutPlane true (the render-helper pattern); what they call now is here.
 *
 * Both passes take the plane flag rather than filtering upstream: an attack
 * belongs to the surface or to an interior, and each pass is run once per plane.
 */

/**
 * The player's melee attacks.
 *
 * Two positions matter and they are not always the same one. `position` is the
 * hitbox; the glyph is normally drawn there, but an attack may set
 * `drawAboveOwner` to have its weapon held over the carrier's head instead,
 * read off the owner's root every frame so it rides the strike hop rather than
 * hanging where the swing started. An attack that does that draws its
 * `strikeChar` at the hitbox as well, so the blow still shows where it lands.
 */
export function drawPlayerMeleeAttacks(renderer, game, hutPlane = false) {
  for (const attack of game.combatSystem.getMeleeAttacks()) {
    if (!!attack.hutPlane !== hutPlane) continue;
    if (attack.telegraphDrawn) continue; // its owner's own pass draws it (the Punch)
    const useDithering = attack.shooterPlane === 1 && game.player.plane === 1;
    const anchor = (attack.drawAboveOwner && attack.owner)
      ? { x: attack.owner.position.x, y: attack.owner.position.y - GRID.CELL_SIZE }
      : attack.position;
    const cx = anchor.x + GRID.CELL_SIZE / 2;
    const cy = anchor.y + GRID.CELL_SIZE / 2;
    const scale = attack.drawScale || 1.0;
    // The hitbox's own mark. An attack whose glyph rides its carrier leaves the
    // struck cell unmarked otherwise, and a blow has to show where it lands,
    // not only who is throwing it. `strikeFlashTimer`/`strikeFlashDuration`
    // (hammerRing, shockwave) fade this out on its own short clock — independent of
    // attack.duration, which keeps the weapon glyph up for the whole flash —
    // so the mark reads as a burst at the instant of impact, not a sustained
    // decal; a strikeChar with no flash timer just draws at full opacity.
    if (attack.strikeChar && (attack.strikeFlashTimer === undefined || attack.strikeFlashTimer > 0)) {
      const flashAlpha = attack.strikeFlashDuration
        ? attack.strikeFlashTimer / attack.strikeFlashDuration
        : 1;
      const strikeScale = attack.strikeScale || 1.0;
      // Centered on the hitbox, whatever its size: a shockwave's box spans
      // its Impact Size around the carrier.
      const scx = attack.position.x + (attack.width || GRID.CELL_SIZE) / 2;
      const scy = attack.position.y + (attack.height || GRID.CELL_SIZE) / 2;
      if (strikeScale !== 1.0) {
        const ctx = renderer.fgCtx;
        const prevAlpha = ctx.globalAlpha;
        ctx.globalAlpha = flashAlpha;
        renderer.drawEntityScaled(scx, scy, attack.strikeChar, attack.color, strikeScale);
        ctx.globalAlpha = prevAlpha;
      } else if (useDithering) {
        renderer.drawTextWithAlphaDithered(scx, scy, attack.strikeChar, attack.color, flashAlpha);
      } else {
        renderer.drawTextWithAlpha(scx, scy, attack.strikeChar, attack.color, flashAlpha);
      }
    }
    if (attack.drawAngle != null) {
      if (useDithering) {
        renderer.drawEntityRotatedDithered(cx, cy, attack.char, attack.color, attack.drawAngle, scale);
      } else {
        renderer.drawEntityRotated(cx, cy, attack.char, attack.color, attack.drawAngle, scale);
      }
    } else if (scale !== 1.0) {
      renderer.drawEntityScaled(cx, cy, attack.char, attack.color, scale);
    } else {
      const drawMethod = useDithering ? 'drawEntityDithered' : 'drawEntity';
      renderer[drawMethod](cx, cy, attack.char, attack.color);
    }
  }
}

/**
 * The player's Punch (PunchSystem): the Slime's Telegraph in yellow, from the
 * windup blink through the release flash. Its live hitbox in the melee list is
 * marked `telegraphDrawn` and skipped above, so the blow draws exactly once.
 */
export function drawPunches(renderer, game, hutPlane = false) {
  for (const punch of game.punchSystem.punches) {
    if (!!punch.hutPlane !== hutPlane) continue;
    if (punch.scratch) drawScratch(renderer.fgCtx, punch);
    else drawTelegraph(renderer.fgCtx, punch);
  }
}

// Feral Gray's scratch: three claw marks, raked down from the outside of the
// hand toward the middle of the blow. ⫻'s strokes lean like a slash, so the
// glyph is turned to the facing, which leaves its top ahead of him and its
// strokes running outer-far to inner-near for the right hand; the left hand
// is its mirror.
function drawScratch(ctx, punch) {
  const progress = Math.min(1, punch.beatElapsed / punch.duration);
  const side = punch.scratch === 'left' ? -1 : 1;
  const travel = (0.5 - progress) * SCRATCH_TRAVEL;
  ctx.save();
  ctx.font = `${GRID.CELL_SIZE}px Unifont, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = punch.color;
  ctx.translate(punch.position.x + GRID.CELL_SIZE / 2, punch.position.y + GRID.CELL_SIZE / 2);
  ctx.rotate(punch.facing + Math.PI / 2);
  ctx.scale(side, 1);
  ctx.fillText('⫻', travel, -travel);
  ctx.restore();
}

/** The enemies' melee attacks, which carry their own alpha and telegraphs. */
export function drawEnemyMelee(renderer, game, hutPlane = false) {
  for (const attack of game.combatSystem.getEnemyMeleeAttacks()) {
    if (!!attack.hutPlane !== hutPlane) continue;

    // Telegraph-shaped attacks draw themselves in pixel space, off the shared
    // module, so the editor sandbox shows the identical thing.
    if (drawTelegraph(renderer.fgCtx, attack)) continue;

    const displayColor = attack.flashWhite ? '#ffffff' : attack.color;
    const alpha = attack.alpha !== undefined ? attack.alpha : 1.0;
    const cx = attack.position.x + GRID.CELL_SIZE / 2;
    const cy = attack.position.y + GRID.CELL_SIZE / 2;
    const scale = attack.drawScale || 1.0;
    if (attack.drawAngle != null) {
      const ctx = renderer.fgCtx;
      const prevAlpha = ctx.globalAlpha;
      ctx.globalAlpha = alpha;
      renderer.drawEntityRotated(cx, cy, attack.char, displayColor, attack.drawAngle, scale);
      ctx.globalAlpha = prevAlpha;
    } else if (scale !== 1.0) {
      const ctx = renderer.fgCtx;
      const prevAlpha = ctx.globalAlpha;
      ctx.globalAlpha = alpha;
      renderer.drawEntityScaled(cx, cy, attack.char, displayColor, scale);
      ctx.globalAlpha = prevAlpha;
    } else {
      renderer.drawTextWithAlpha(cx, cy, attack.char, displayColor, alpha);
    }
  }
}
