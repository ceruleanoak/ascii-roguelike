import { GRID, PHYSICS } from '../../game/GameConfig.js';
import { leapPathPoint } from '../../entities/enemyMechanics/LeapAttackMechanic.js';

// The line an Enemy draws across the ground it is about to cross, during the
// windup of a charge (ChargeMechanic), a leap (LeapAttackMechanic) or a
// Frost Lunge (FrostLungeMechanic). Standalone
// functions taking `renderer`, called from ExploreRenderer.renderEnemy.
//
// The line is the tell only: it fades in across the windup and is gone the
// instant the dash or the leap begins, the same rule a Telegraph Animation
// keeps (the tell never shares the screen with the strike it warned about).

const LINE_COLOR = '#ff5533';

// Alpha byte for windup progress t (0 → 1): dim at the start, bright at launch.
function windupAlpha(t) {
  const clamped = Math.max(0, Math.min(1, t));
  return Math.floor(60 + 180 * clamped).toString(16).padStart(2, '0');
}

function drawWindupLine(renderer, enemy, toX, toY, t) {
  // From the middle of the body, whatever its size (Body Cells).
  const half = GRID.CELL_SIZE * (enemy.data.bodyCells ?? 1) / 2;
  const ex = enemy.position.x + half;
  const ey = enemy.position.y + half;
  renderer.drawLine(ex, ey, toX, toY, LINE_COLOR + windupAlpha(t));
}

// Charge windup: a line toward the target, as long as the dash will run.
// chargeDuration is double-seconds (enemy timer clock), and PhysicsSystem's
// friction damps the held chargeSpeed once per frame, so the dash moves at
// speed × FRICTION.
export function drawChargeTelegraph(renderer, enemy) {
  const cfg = enemy.data?.chargeMechanic;
  if (!cfg?.enabled || !enemy.target || enemy.chargeState !== 'windup') return;
  const dx = enemy.target.position.x - enemy.position.x;
  const dy = enemy.target.position.y - enemy.position.y;
  const dist = Math.hypot(dx, dy) || 1;
  const length = cfg.chargeSpeed * PHYSICS.FRICTION * cfg.chargeDuration / PHYSICS.ENEMY_TIMER_RATE;
  const ex = enemy.position.x + GRID.CELL_SIZE / 2;
  const ey = enemy.position.y + GRID.CELL_SIZE / 2;
  const t = 1 - enemy.chargeWindupTimer / cfg.chargeWindup;
  drawWindupLine(renderer, enemy, ex + dx / dist * length, ey + dy / dist * length, t);
}

// Leap windup: a line to the cell the leap is aimed at (leapTargetX/Y, set
// when the windup starts). The aim never moves after that, so the line is
// exactly where the leap lands. A leap that dips on the way (cfg.arcSag) draws
// its curve as a run of short segments.
const CURVE_SEGMENTS = 12;

export function drawLeapTelegraph(renderer, enemy) {
  if (!enemy.data?.leapAttack?.enabled || !enemy.leapWindupActive) return;
  const duration = enemy.leapWindupDuration || 1;
  const t = 1 - enemy.leapWindupTimer / duration;
  const cfg = enemy.data.leapAttack;
  if (cfg.arcSag) {
    const half = GRID.CELL_SIZE / 2;
    const color = LINE_COLOR + windupAlpha(t);
    let from = enemy.position;
    for (let i = 1; i <= CURVE_SEGMENTS; i++) {
      const to = leapPathPoint(cfg, enemy.position.x, enemy.position.y, enemy.leapTargetX, enemy.leapTargetY, i / CURVE_SEGMENTS);
      renderer.drawLine(from.x + half, from.y + half, to.x + half, to.y + half, color);
      from = to;
    }
    return;
  }
  drawWindupLine(
    renderer, enemy,
    enemy.leapTargetX + GRID.CELL_SIZE / 2,
    enemy.leapTargetY + GRID.CELL_SIZE / 2,
    t
  );
}

// Frost Lunge windup: like the charge, a line toward the target as long as
// the lunge will run (lungeTime is double-seconds; friction damps the held
// lungeSpeed once per frame). The heading locks when the lunge begins.
export function drawFrostLungeTelegraph(renderer, enemy) {
  const cfg = enemy.data?.frostLunge;
  if (!cfg?.enabled || !enemy.target || enemy.frostLungePhase !== 'windup') return;
  const dx = enemy.target.position.x - enemy.position.x;
  const dy = enemy.target.position.y - enemy.position.y;
  const dist = Math.hypot(dx, dy) || 1;
  const length = cfg.lungeSpeed * PHYSICS.FRICTION * cfg.lungeTime / PHYSICS.ENEMY_TIMER_RATE;
  const ex = enemy.position.x + GRID.CELL_SIZE / 2;
  const ey = enemy.position.y + GRID.CELL_SIZE / 2;
  const t = 1 - enemy.frostLungeTimer / cfg.windupTime;
  drawWindupLine(renderer, enemy, ex + dx / dist * length, ey + dy / dist * length, t);
}
