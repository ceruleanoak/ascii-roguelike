import { GRID } from '../../game/GameConfig.js';

// Red's chained creatures (ChainedPairSystem): a chain of links from each
// post to the creature still bound to it. Drawn on the ground, under the
// creatures; a broken chain is simply gone.

const LINK_CHAR = '∘';
const LINK_COLOR = '#6a625a';
const LINK_SPACING = GRID.CELL_SIZE * 0.45;

export function drawChainedPair(renderer, game) {
  const pair = game.activeFloor?.chainedPair;
  if (!pair) return;
  const half = GRID.CELL_SIZE / 2;
  for (const creature of pair.creatures) {
    const chained = creature.chainedCreature;
    if (chained.freed || creature.hp <= 0 || creature.isDying) continue;
    const from = chained.post.obj.position;
    const dx = creature.position.x - from.x;
    const dy = creature.position.y - from.y;
    const links = Math.floor(Math.hypot(dx, dy) / LINK_SPACING);
    for (let i = 1; i < links; i++) {
      const t = i / links;
      renderer.drawEntity(from.x + dx * t + half, from.y + dy * t + half, LINK_CHAR, LINK_COLOR);
    }
  }
}
