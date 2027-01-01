// Giant Slime split-on-damage: onDamaged() (called from Enemy.takeDamage,
// mirroring GooSpewMechanic.onDamaged two lines below it) spawns a child
// slime whose HP equals the damage the boss just took. Children re-merge via
// ReformMechanic, which calls notifySplitChildGone(parent, child, true) on
// contact; EnemySpawnSystem calls it with false on a child's death instead.

// How a split child leaves the boss. Thrown well clear (LAUNCH_SPEED px/s,
// held by LAUNCH_KNOCKBACK double-seconds of knockback so the AI can't steer
// mid-flight), then it sits in Alert for HOLD_OFF double-seconds — 3 real
// seconds — before it may engage the player. A data `splitOnDamage` may set
// launchSpeed / launchDuration / holdOff to override these.
const LAUNCH_SPEED = 700;
const LAUNCH_KNOCKBACK = 0.8;
const HOLD_OFF = 6.0;

export const SplitOnDamageMechanic = {
  isEnabled(enemy) {
    return enemy.data.splitOnDamage?.enabled === true;
  },

  init(enemy) {
    enemy.splitChildren = new Set();
  },

  onDamaged(enemy, damageAmount = 1) {
    const cfg = enemy.data.splitOnDamage;
    if (!cfg?.enabled) return;
    if (!(damageAmount > 0)) return; // a 0-damage hit took no HP, so nothing splits off
    if (!enemy.splitChildren) enemy.splitChildren = new Set();
    if (!enemy.game?.enemySpawnSystem) return;

    // One child per attack; its HP equals the damage the boss just took. Kill
    // the child before it touches the boss again to make the damage stick —
    // any contact after its spawn iframes re-merges it and restores the HP.
    const childHp = Math.max(1, Math.floor(damageAmount));
    // Child spawns at the boss's center and is launched outward in a random
    // direction by registerSplitChild — no placement search needed.
    enemy.game.enemySpawnSystem.queueRequest(enemy, {
      spawnChar: cfg.spawnChar,
      spawnCount: 1,
      exactPosition: true,
      spawnerPosition: { x: enemy.position.x, y: enemy.position.y },
      _splitChildLink: {
        parent: enemy,
        childHp
      }
    });
    enemy.game?.audioSystem?.playSFX('goo_split');
  },

  // Dissolving: each wet damage-over-time tick (data.wetDot) is shed as a
  // child slime of that HP, the same as a hit — so a wet boss melts into
  // 1 HP slimes that re-merge unless they're killed.
  onStatusTicks(enemy, dotDamageEvents) {
    if (!enemy.data.splitOnDamage?.enabled || enemy.hp <= 0) return;
    for (const tick of dotDamageEvents) {
      if (tick.effect === 'wet') SplitOnDamageMechanic.onDamaged(enemy, tick.damage);
    }
  },

  registerSplitChild(parent, child, cfg) {
    if (!parent.splitChildren) parent.splitChildren = new Set();
    const split = parent.data.splitOnDamage;
    child.parentRef = parent;
    child.reformValue = cfg.childHp; // Absorbing returns exactly the HP the player failed to remove
    child.hp = cfg.childHp;
    // Launch the child away from the boss center in a random direction;
    // knockback status keeps AI from overriding the velocity mid-flight.
    const launchAngle = Math.random() * Math.PI * 2;
    const launchSpeed = split?.launchSpeed ?? LAUNCH_SPEED;
    child.velocity.vx = Math.cos(launchAngle) * launchSpeed;
    child.velocity.vy = Math.sin(launchAngle) * launchSpeed;
    child.applyStatusEffect('knockback', split?.launchDuration ?? LAUNCH_KNOCKBACK);
    // A thrown-off child doesn't come for the player at once: it lands and
    // sits in Alert for `holdOff` (and isn't spawned enraged, which would
    // skip Alert's range test). Hitting it still provokes it.
    child.enraged = false;
    child.alertDuration = split?.holdOff ?? HOLD_OFF;
    // Spawn iframes: the child appears at the boss center, inside whatever
    // attack just split it off — without these it dies instantly, and it
    // would re-merge the instant it spawned (ReformMechanic waits them out).
    // 2 real seconds (timer is in double-seconds, ENEMY_TIMER_RATE = 2).
    child.invulnerabilityTimer = 4.0;
    parent.splitChildren.add(child);
  },

  notifySplitChildGone(parent, child, absorbed) {
    if (!parent?.splitChildren) return;
    if (parent.splitChildren.has(child)) parent.splitChildren.delete(child);
    if (absorbed) SplitOnDamageMechanic.absorbChild(parent, child.reformValue || 0);
  },

  absorbChild(parent, value) {
    if (!value) return;
    const max = parent.data.hp;
    parent.hp = Math.min(max, parent.hp + value);
    parent.game?.audioSystem?.playSFX('goo_reabsorb');
  }
};
