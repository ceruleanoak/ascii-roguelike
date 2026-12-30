/**
 * BossSoundSystem — gives the zone Bosses their sounds (the Storm Eye queues
 * its own, see BossSystem._drainStormEvents).
 *
 * Owned by BossSystem (`bossSystem.bossSounds`), which calls update() each
 * frame before it reads the Bosses' signals. This system only watches: it reads
 * the same signals (headRevealPending, pendingLead, pendingBossAttacks) and
 * never clears one, so a sound can't change a fight.
 *
 * What goes on for a while (the roll, the flame) is played one turn at a time
 * and not as a looping source. A turn ends by itself, so a pause or a death,
 * which both stop update(), can't leave one running.
 */

// Real seconds: BossSystem runs on the game clock, not the enemy clock. A turn
// is as long as its file.
const ROLL_TURN         = 0.32;
const ROLL_TURN_SLOWEST = 0.8;   // the gap at the last of the slowing
const FLAME_TURN        = 0.5;
const HEAD_FREE_GAP     = 0.68;  // the second head roars as the first one's roar ends
const TURN_ROUNDING     = 1e-6;  // frame times don't add up to a whole turn exactly

// Mirrored in VOLUMES in tools/sfx-editor/make-review.mjs.
const ROLL_VOLUME  = 0.3;
const FLAME_VOLUME = 0.45;

export class BossSoundSystem {
  constructor(game) {
    this.game = game;
    this.turnsLeft = {};
    this.reset();
  }

  reset() {
    // The fight is over: a turn still sounding goes with it.
    for (const name in this.turnsLeft) {
      if (this.turnsLeft[name] > 0) this._hush(name);
    }
    this.watched    = null;   // the Boss `last` was read from
    this.last       = null;   // what it was doing a frame ago
    this.heardShots = new WeakSet();   // ice shots already in the air
    this.turnsLeft  = { ancient_shell_roll: 0, ancient_shell_flame: 0 };
  }

  update(deltaTime, { dragon, heads, turtleShell, turtleHead, lakeBoss }) {
    if (lakeBoss) this._watchFrostedMaw(lakeBoss);
    else if (turtleShell) this._watchAncientShell(turtleShell, turtleHead, deltaTime);
    else if (dragon) this._watchGooDragon(dragon, heads);
  }

  // What the Boss was doing last frame. A Boss seen for the first time (the
  // fight begins, or resumes after a revive) has changed nothing yet.
  _previous(boss, now) {
    const previous = this.watched === boss ? this.last : now;
    this.watched = boss;
    this.last = now;
    return previous;
  }

  _watchGooDragon(dragon, heads) {
    // The spray is made of goo blobs; everything else it queues is the burst.
    if (dragon.pendingBossAttacks.some(attack => attack.type === 'projectile')) {
      this._play('goo_dragon_burst', 0.7);
    }
    if (dragon.pendingBossAttacks.some(attack => attack.type === 'gooBlob')) {
      this._play('goo_dragon_spray', 0.65);
    }

    // A dead head stays in the list, and says nothing.
    const alive = heads.filter(head => head.hp > 0);
    const was = this._previous(dragon, new Map(alive.map(head => [head,
      { lunging: head.isLunging, grabbing: head.isGrabbing, detached: head.detached }])));
    let headsFreed = 0;
    for (const head of alive) {
      const before = was.get(head);
      if (!before) continue;
      if (head.isLunging && !before.lunging) this._play('goo_head_lunge', 0.55);
      if (head.isGrabbing && !before.grabbing) this._play('goo_head_grab', 0.7);
      // One roar for each head, one after the other.
      if (head.detached && !before.detached) {
        this._play('goo_head_free', 0.9, HEAD_FREE_GAP * headsFreed++);
      }
      if (head.pendingBossAttacks.length > 0) this._play('goo_head_spit', 0.4);
    }
  }

  _watchAncientShell(shell, head, deltaTime) {
    const was = this._previous(shell, { flipped: shell.flipped, bounces: shell.wallBounces });
    if (shell.wallBounces > was.bounces) this._play('ancient_shell_bounce', 0.6);
    if (shell.flipped && !was.flipped) this._play('ancient_shell_flip', 0.9);
    if (shell.headRevealPending) this._play('ancient_shell_head', 0.7);

    // The slowing is the player's warning of a stop, so the turns drift apart
    // and sink as the shell loses speed.
    const speed = shell.shellState === 'rolling' ? shell.rollSpeedScale : 0;
    this._turn('ancient_shell_roll', speed > 0, deltaTime,
      Math.min(ROLL_TURN_SLOWEST, ROLL_TURN / Math.max(speed, 0.01)),
      ROLL_VOLUME * (0.4 + 0.6 * speed));

    this._turn('ancient_shell_flame', shell.breathesFlame || !!head?.breathesFlame,
      deltaTime, FLAME_TURN, FLAME_VOLUME);
  }

  _watchFrostedMaw(boss) {
    const was = this._previous(boss, {
      state: boss.state, phase: boss.phase, hammerLanded: boss.pendingIceBreak,
    });
    // BossSystem decides after this whether a hammer freezes the lake, so the
    // sound waits a frame to learn which one it was.
    if (was.hammerLanded) {
      this._play(boss.phase !== was.phase ? 'frosted_maw_freeze_over' : 'frosted_maw_hammer', 0.9);
    }
    if (boss.state !== was.state) {
      // Phase 2 comes up through the ice instead: that is the Breach's sound.
      if (was.state === 'underwater' && boss.state === 'surfaced') this._play('frosted_maw_surface', 0.6);
      if (boss.state === 'slamming') this._play('frosted_maw_leap', 0.65);
      if (boss.state === 'breaching') this._play('frosted_maw_breach_warning', 0.6);
    }
    if (boss.pendingLead) this._play('frosted_maw_breach', 1);

    // Heard as each shot leaves and not when the stream is queued: a slam
    // cancels the ones still waiting.
    for (const shot of this.game.combatSystem.getEnemyProjectiles()) {
      if (shot.owner !== boss || !shot.freezesWater || this.heardShots.has(shot)) continue;
      this.heardShots.add(shot);
      this._play('frosted_maw_ice_shot', 0.45);
    }
  }

  // Plays `name` again each `period` for as long as `on` holds. What is left is
  // counted in turns and not seconds, so a period that changes halfway (the
  // roll gathering speed) is felt at once and not a turn later. The last turn
  // is left to finish: a stop inside one would cut it to a click.
  _turn(name, on, deltaTime, period, volume) {
    if (!on) { this.turnsLeft[name] = 0; return; }
    this.turnsLeft[name] -= deltaTime / period;
    if (this.turnsLeft[name] > TURN_ROUNDING) return;
    this.turnsLeft[name] = 1;
    this._play(name, volume);
  }

  _play(name, volume, delay = 0) {
    this.game.audioSystem?.playSFX?.(name, volume, delay);
  }

  _hush(name) {
    this.game.audioSystem?.setSFXVolume?.(name, 0);
  }
}
