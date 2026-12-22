// Dormant — asleep until something wakes it.
//
// Today this is `state === 'rest'`, which only ambushers ever enter and which
// every status guard in the ladder destroys: a stun overwrites `'rest'` with
// `'idle'` and the ambush is gone for the rest of the room. Here an interrupt
// never changes which State is current, so being stunned while dormant leaves
// the enemy dormant.
//
// Also the home for the Sniper's `hidden` and the Flock's `perch` once those
// private FSMs collapse into the spine — both are "not participating yet", which
// is one concept, not three.
import { GRID } from '../../game/GameConfig.js';
import { moveStill } from '../enemyMovement.js';

// A sleeper's Z: one every SNORE_SECONDS (enemy timers tick double-seconds).
const SNORE_SECONDS = 1.6;
const SNORE_COLOR = '#aaccff';

const speedOf = body => Math.hypot(body?.velocity?.vx ?? 0, body?.velocity?.vy ?? 0);

export default {
  id: 'dormant',

  update(enemy, ctx, machine) {
    moveStill(enemy);
    // A sleeper (Asleep, enemySleep.js) breathes Z's: each drifts up and to
    // the side, growing as it fades.
    if (machine.configFor('dormant')?.asleep && Math.floor(machine.timer / SNORE_SECONDS)
        !== Math.floor((machine.timer - machine.dt) / SNORE_SECONDS)) {
      enemy.game?.combatSystem?.createDamageNumber('z', enemy.position.x + GRID.CELL_SIZE * 0.3,
        enemy.position.y - GRID.CELL_SIZE * 0.4, SNORE_COLOR, 0.6, 1.6, { driftX: 9, growTo: 1.4 });
    }
  },

  next(enemy, ctx, machine) {
    const cfg = machine.configFor('dormant') ?? {};
    const wake = cfg.wake ?? {};
    // Damage wakes it regardless of distance, if the enemy declares that — an
    // ambusher shot from across the room should not keep sleeping.
    if (wake.onDamage && machine.wounded) {
      return { id: 'approach', cause: 'woken by damage' };
    }
    if (cfg.asleep && machine.alarmed) {
      return { id: 'approach', cause: 'woken by an alarm' };
    }
    // Mining heard leaves a memory mark (miningMark.js); an Enemy that wakes
    // to it goes to the mark rather than at the target.
    if (wake.onMark && machine.marked && enemy.lastKnownPosition) {
      return { id: 'search', cause: 'woken by mining' };
    }
    const radius = wake.radius ?? GRID.CELL_SIZE * 4;
    // A sleeper sleeps through a Cyan Rogue slipping by hidden.
    const unheard = cfg.asleep && enemy.target?.dodgeRoll?.hideTimer > 0;
    // `onMotion` (px/s): only a target moving at least this fast wakes it. One
    // standing still inside the radius goes unnoticed (the Ice Golem).
    const still = wake.onMotion != null && speedOf(enemy.target) < wake.onMotion;
    if (ctx.distance < radius && ctx.samePlane && !unheard && !still) {
      return { id: 'approach', cause: `target within ${Math.round(radius)}px` };
    }
    return null;
  },

  exit(enemy, ctx, machine) {
    // A sleeper wakes plain: the burst and the rage are the ambush's.
    if (machine.configFor('dormant')?.asleep) return;
    // Waking is what arms the burst — the one-shot speed window that makes the
    // ambush worth the wait. The burst's own numbers live on Approach, which is
    // where they are spent; only the arming belongs here, because waking is the
    // moment the window opens. Reading them across States keeps them in one
    // place rather than splitting speed from duration.
    enemy.enraged = true;
    const burst = machine.configFor('approach')?.burst;
    if (burst) {
      enemy.hasBeenActivated = true;
      enemy.burstActive = true;
      enemy.burstTimer = burst.duration ?? 1.0;
    }
    if (enemy.inShellForm !== undefined) {
      enemy.inShellForm = false;
      enemy.knockbackResistance = 0;
    }
  },

  thresholds(enemy, cfg) {
    const radius = cfg?.wake?.radius ?? GRID.CELL_SIZE * 4;
    return [{ label: 'wake', px: radius, color: '#cc9933' }];
  },
};
