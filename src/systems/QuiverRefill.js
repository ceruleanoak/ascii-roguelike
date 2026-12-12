import { GRID } from '../game/GameConfig.js';
import { canReachLoot } from './PlaneSystem.js';

// New room = fresh arrows: every quick-slot bow, gun (and wand) refills in
// full, ending any reload in progress, then a worn Fletch of Arrows tops each
// bow past its quiver by its bonusArrows. Called on every room the player
// enters: an EXPLORE room, a neutral room, and REST.
// Returns the Fletch that acted, or null, so the caller can float its
// Passive Indicator once the room swap has settled (announceQuiverFull).
export function refillQuiversForNewRoom(player) {
  for (const item of player.quickSlots) item?.resetUses?.();
  const fletch = player.equippedConsumables?.find(c => c?.data?.bonusArrows);
  if (!fletch) return null;
  let acted = false;
  for (const item of player.quickSlots) {
    if (item?.data?.weaponType !== 'BOW' || item.maxUses === null) continue;
    item.usesRemaining = item.maxUses + fletch.data.bonusArrows;
    acted = true;
  }
  return acted ? fletch : null;
}

// The Fletch's Passive Indicator, floated over the player the way the
// Compass floats ! (CompassSystem.announceFind).
export function announceQuiverFull(game, fletch) {
  const player = game.player;
  if (!player) return;
  const data = fletch.data;
  game.combatSystem?.createDamageNumber?.(
    data.passiveIndicator, player.position.x, player.position.y - GRID.CELL_SIZE, data.color, 1, 1.2
  );
}

// Arrow Bundles (ITEMS[ARROW_BUNDLE_CHAR]): walked over, a bundle is always
// taken. It tops each quick-slot bow that is short of arrows up by its
// refillsArrows (never past the quiver); with no bow short it does nothing,
// but is taken all the same. Ticked on Dungeon floors
// (DungeonPuzzleSystem.update), where floors don't refill the quiver the way
// a new room does.
export function collectArrowBundles(game) {
  const player = game.player;
  if (!player || player.isDead) return;
  const bows = (player.quickSlots || []).filter(slot =>
    slot?.data?.weaponType === 'BOW' && slot.maxUses !== null && slot.usesRemaining < slot.maxUses);
  for (let i = game.items.length - 1; i >= 0; i--) {
    const bundle = game.items[i];
    if (!bundle.data?.refillsArrows || !canReachLoot(game, player, bundle)) continue;
    if (game.physicsSystem.getDistance(player, bundle) >= GRID.CELL_SIZE) continue;
    let added = 0;
    for (const bow of bows) {
      const gain = Math.min(bundle.data.refillsArrows, bow.maxUses - bow.usesRemaining);
      bow.usesRemaining += gain;
      if (bow.cooldownTimer > 1000) bow.cooldownTimer = 0; // clear the depletion lock, as a picked-up arrow does
      added = Math.max(added, gain);
    }
    game.items.splice(i, 1);
    bundle.consumed = true;
    game.physicsSystem.removeEntity?.(bundle);
    if (added > 0) game.combatSystem?.createDamageNumber?.(`+${added}`, bundle.position.x, bundle.position.y, bundle.data.color);
    return;
  }
}
