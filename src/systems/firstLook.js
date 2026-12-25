// The player's first look at ground loot: nothing that takes loot off the
// ground on its own (a wild crow, a golem) may claim a piece until it has lain
// there for a grace period, so the player can get to it first if they want it.
// Timed from the first frame the piece is seen as claimable (effectively its
// drop time), and started over whenever the player puts it down again, which
// is what a pending pickupReadyAt means.
const FIRST_LOOK_MS = 2000;

/**
 * Has the player had their first look at this piece? Call it every frame for
 * every candidate, in reach or not: the call is what starts the clock.
 */
export function firstLookOver(loot, now = performance.now()) {
  if (loot.pickupReadyAt && loot.pickupReadyAt > now) {
    loot._lootSeenAt = null;
    return false;
  }
  if (loot._lootSeenAt == null) loot._lootSeenAt = now;
  return now - loot._lootSeenAt >= FIRST_LOOK_MS;
}
