import { GRID } from '../../game/GameConfig.js';
import { isSpectaclesActive } from '../../data/cipher.js';
import { drawSparkle, SLOW_GLINT_CYCLE } from './SparkleEffects.js';

const C = GRID.CELL_SIZE;
// The portal turns through these, a step at a time.
const PORTAL_FRAMES = ['◜', '◝', '◞', '◟'];
const PORTAL_COLORS = ['#b48cff', '#7fd4ff'];
const FRAME_SECONDS = 0.14;

/**
 * What a Forest's two special trees show over themselves (ForestSystem): the
 * glint on the one that holds the Snipe Charm, and, only through the
 * Spectacles, the portal in the other.
 */
export function drawForest(renderer, game) {
  const forest = game.currentRoom?.forest;
  if (!forest) return;

  const { glintTree, portalTree } = forest;
  if (glintTree && !glintTree.destroyed) {
    drawSparkle(renderer, glintTree.position.x + C / 2, glintTree.position.y + C / 2, 1, SLOW_GLINT_CYCLE / 2);
  }
  if (portalTree && !portalTree.destroyed && isSpectaclesActive(game)) {
    const frame = Math.floor(performance.now() / 1000 / FRAME_SECONDS);
    const x = portalTree.position.x + C / 2;
    const y = portalTree.position.y + C / 2;
    PORTAL_COLORS.forEach((color, i) => {
      renderer.drawEntityScaled(x, y, PORTAL_FRAMES[(frame + i * 2) % 4], color, 1.5);
    });
  }
}
