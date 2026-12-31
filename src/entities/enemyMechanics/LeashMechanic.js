// Leash Mechanic — the enemy is chained to a point and can't stray past its
// chain's length. Red's Pyramid chains its two chained creatures to their
// posts this way (ChainedPairSystem, claudedocs/dungeon-boss-red.md).
//
// `enemy.leash` is { x, y, radius } in the same point space as
// `enemy.position` (top-left), or null for an enemy that isn't chained (every
// other enemy). Breaking the chain is setting it back to null.
//
// It doesn't steer: the enemy's own AI keeps choosing where to go, and at the
// end of the chain any part of its velocity that would carry it further out
// is taken away, so it strains along the circle instead of through it. A blow
// that throws it past the circle is undone at once: it lands back on the end
// of its chain. Runs every frame, knockback and pacifists included (Enemy.update,
// right after the velocity blend). No suspend signal — writes velocity and
// position only.

export const LeashMechanic = {
  isEnabled(enemy) {
    return !!enemy.leash;
  },

  update(enemy) {
    const leash = enemy.leash;
    if (!leash) return;
    const dx = enemy.position.x - leash.x;
    const dy = enemy.position.y - leash.y;
    const away = Math.hypot(dx, dy);
    if (away < leash.radius || away === 0) return;

    const nx = dx / away;
    const ny = dy / away;
    enemy.position.x = leash.x + nx * leash.radius;
    enemy.position.y = leash.y + ny * leash.radius;
    const outward = enemy.velocity.vx * nx + enemy.velocity.vy * ny;
    if (outward > 0) {
      enemy.velocity.vx -= outward * nx;
      enemy.velocity.vy -= outward * ny;
    }
  },
};
