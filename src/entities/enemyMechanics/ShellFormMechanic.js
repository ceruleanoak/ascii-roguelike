// Shell form (tortoise + shell-armored enemies). Starts in shell with 80%
// knockback resistance. Damage handler elsewhere triggers re-emergence; the
// timer here counts down to drop the shell. For ambushers, exiting the shell
// also triggers a burst.
//
// Optional shell launch (Tortoise): being struck doesn't just re-tuck the
// enemy — after a short coiled pause it erupts out of the shell as a rolling
// rush toward the striker, in miniature of the Red zone boss's ricochet roll
// (TurtleShell). Rather than inventing a second dash pipeline, the launch
// DRIVES the existing chargeMechanic FSM: it injects `chargeState = 'windup'`
// and lets ChargeMechanic own everything from there (locked direction,
// velocity override, contact hit, wall stun, cooldown). Requires the enemy to
// carry both `shellCamouflage` (gates init, where all fields below are
// created) and a `chargeMechanic` block (supplies the launch's tuning).

import { GRID } from '../../game/GameConfig.js';
import { interruptDashes } from './dashInterrupt.js';
import { commitAttack } from '../enemyDecision.js';

// _launchFromShell's answer when only the Decision Frame is missing.
const UNDECIDED = 'undecided';

export const ShellFormMechanic = {
  isEnabled(enemy) {
    return enemy.data.shellCamouflage === true;
  },

  init(enemy) {
    enemy.inShellForm = true;
    enemy.shellFormTimer = 0;
    enemy.knockbackResistance = 0.8;
    // Found out: woken, or struck. A found Tortoise tucked in its shell is no
    // longer a disguise (CameraZoomSystem, Game._isHiddenEnemy).
    enemy.hasBeenActivated = false;
    // Shell-launch bookkeeping (only read when data.shellLaunch.enabled).
    enemy.shellLaunchWasActive = true;   // spawns shelled — no phantom arm on frame one
    enemy.shellLaunchTimer = 0;
  },

  update(enemy, ctx) {
    const launch = enemy.data.shellLaunch;
    const active = enemy.inShellForm === true;

    if (launch?.enabled) {
      // Rising edge into the shell (spawn excepted via init above): arm the
      // coil. Tracked every frame so the re-tuck from takeDamage is never
      // missed, even mid-emerge.
      if (active && !enemy.shellLaunchWasActive) {
        enemy.shellLaunchTimer = launch.delay ?? 0.45;
      }
      enemy.shellLaunchWasActive = active;
    }

    if (!active || enemy.shellFormTimer <= 0) return;
    const { deltaTime } = ctx;

    // Coiled: hold the ordinary re-emerge timer while the launch counts down —
    // the tense pause IS the tell, and popping out passively mid-coil would
    // swallow it. If launch conditions fail at coil end, the timer falls
    // through to the normal countdown below (passive re-emerge).
    // The coil holds past its delay until the launch is decided (a Decision
    // Frame, enemyDecision.js).
    if (launch?.enabled && enemy.shellLaunchTimer > 0) {
      enemy.shellLaunchTimer -= deltaTime;
      if (enemy.shellLaunchTimer <= 0 && this._launchFromShell(enemy, launch) === UNDECIDED) {
        enemy.shellLaunchTimer = Number.EPSILON;
      }
      return;
    }

    enemy.shellFormTimer -= deltaTime;
    if (enemy.shellFormTimer > 0) return;

    enemy.inShellForm = false;
    enemy.knockbackResistance = 0;
    if (enemy.movementStyle === 'ambusher') {
      enemy.burstActive = true;
      enemy.burstTimer = enemy.movementConfig.burstDuration ?? 1.0;
    }
  },

  // Called from Enemy.takeDamage on a non-lethal hit: retreat into the shell
  // (which arms the shell launch on the next update). A body that can't act
  // can't duck in, so its punish window holds for every hit: one tipped out by
  // ramming a wall (ChargeMechanic's stun), flipped by a hammer
  // (HammerFlipMechanic, a stun), stunned, zapped, frozen or asleep.
  // Ducking in ends any dash in progress, like every other interrupt: a
  // Tortoise struck mid-charge stops, and only the shell launch rolls it out.
  // The same goes for a swing (its fire breath): nothing attacks from inside.
  onDamaged(enemy) {
    if (!this.isEnabled(enemy) || enemy.chargeState === 'stunned') return;
    if (enemy.isStunned() || enemy.isZapped() || enemy.isFrozen() || enemy.isFullyAsleep()) return;
    interruptDashes(enemy);
    if (enemy.stateMachine?.current === 'strike') {
      enemy.windupTimer = 0;
      enemy.stateMachine.transition(enemy, null, 'approach', 'ducked into its shell');
    }
    enemy.inShellForm = true;
    enemy.hasBeenActivated = true; // struck: the player knows it's no rock
    enemy.shellFormTimer = 2.5;
    enemy.knockbackResistance = 0.8; // Restore shell knockback reduction
    enemy.state = 'idle';
    enemy.burstActive = false;
  },

  _launchFromShell(enemy, launch) {
    const cfg = enemy.data.chargeMechanic;
    const target = enemy.target;
    // An unseen launch is an unfair hit — same on-screen rule ChargeMechanic
    // itself enforces before starting a charge. Wet/frozen shells have no
    // traction (same no-traction rule ChargeMechanic aborts on); a stunned or
    // already-charging enemy doesn't get hijacked mid-state.
    if (!cfg?.enabled || !target || enemy.chargeState !== 'idle') return;
    if (enemy.isStunned() || enemy.isFrozen() || enemy.isWet()) return;
    if (!enemy.game?.cameraZoomSystem?.isEntityOnScreen(enemy)) return;
    const dx = target.position.x - enemy.position.x;
    const dy = target.position.y - enemy.position.y;
    if (Math.sqrt(dx * dx + dy * dy) > (launch.range ?? GRID.CELL_SIZE * 6)) return;
    // Cone ignored: the striker may have hit from any side; a reactive launch
    // doesn't require first turning to face them.
    if (!enemy.hasVision(enemy.position, target.position, enemy.visionLength, { ignoreCone: true })) return;
    if (!commitAttack(enemy)) return UNDECIDED;

    // The shell opens straight into the rolling rush.
    enemy.inShellForm = false;
    enemy.knockbackResistance = 0;
    enemy.chargeState = 'windup';
    enemy.chargeWindupTimer = cfg.chargeWindup;
  }
};
