/**
 * ParryIndicator - the ']' drawn while a parry holder's parry window is
 * active: on the side it guards (toward its target for a timed enemy parry,
 * its guardAngle for a held one), else one cell above. One helper for both holders (enemy parryMechanic
 * and the player's Buckler), so the tell reads the same from either side.
 * Called from ExploreRenderer (surface enemies + player; enemies also reach
 * it through the interior PiP via renderEnemy) and the Hut/Maze interior
 * overlays for the player.
 */

import { GRID } from '../../game/GameConfig.js';
import { isHeldParryUp } from '../../entities/enemyMechanics/ParryMechanic.js';

const DEFAULT_PARRY_COLOR = '#eeeeff';

// How far in front of a parry holder its guard is drawn, in cells.
const GUARD_REACH = 0.6;

/**
 * `cfg` is the holder's parryMechanic config. No-op unless parry is active.
 * `target` is who a timed parry faces (an enemy faces its target — the same
 * direction ParryMechanic.catches measures its arc toward); without one the
 * ']' stands above the holder (the player's Buckler).
 */
export function drawParryIndicator(renderer, holder, cfg, target = null) {
  if (!holder?.parryActive) return;
  // A held parry (Phalanx) has a front, and a timed one (Duelist) faces its
  // target: the ']' stands on the guard side, turned so the bracket's back
  // faces outward. Where it is drawn is where the blow is turned aside.
  const cx = holder.position.x + GRID.CELL_SIZE / 2;
  const cy = holder.position.y + GRID.CELL_SIZE / 2;
  let a = null;
  if (cfg?.held) {
    if (!isHeldParryUp(holder)) return;
    a = holder.guardAngle ?? 0;
  } else if (target?.position) {
    a = Math.atan2(target.position.y - holder.position.y, target.position.x - holder.position.x);
  }
  if (a !== null) {
    renderer.drawEntityRotated(
      cx + Math.cos(a) * GRID.CELL_SIZE * GUARD_REACH,
      cy + Math.sin(a) * GRID.CELL_SIZE * GUARD_REACH,
      ']',
      cfg?.parryColor || DEFAULT_PARRY_COLOR,
      a
    );
    return;
  }
  renderer.drawEntity(
    cx,
    cy - GRID.CELL_SIZE,
    ']',
    cfg?.parryColor || DEFAULT_PARRY_COLOR
  );
}
