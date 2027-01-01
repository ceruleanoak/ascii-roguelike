import { GRID } from '../game/GameConfig.js';
import { Crow } from '../entities/Crow.js';
import { isBirdLure } from './feed.js';
import { isInteriorActive, lootOnSurface, tagInteriorPlane } from './PlaneSystem.js';

// A Thunder Hawk sees from higher than a rat smells.
const SEEK_RANGE = GRID.CELL_SIZE * 10;
const TAKE_DIST = GRID.CELL_SIZE * 0.5;

/**
 * The Snipe Charm's side for the Thunder Hawk, the one bird that is an Enemy
 * while wild (crows and falcons take theirs in CompanionSystem.updateCrows).
 * A hawk near a charm the player put down stops fighting and flies to it
 * (BreadSeekMechanic, the rat's own seek), and on taking it is replaced by a
 * companion bird.
 */
export function updateCharmSeekingHawks(companionSystem) {
  const { game } = companionSystem;
  if (isInteriorActive(game)) return;
  const enemies = game.currentRoom?.enemies;
  if (!enemies?.length) return;

  const charms = game.items.filter(it =>
    it && isBirdLure(it) && it.droppedByPlayer && !it.consumed && lootOnSurface(it));
  for (const hawk of enemies.filter(e => e.char === 'h' && e.hp > 0)) {
    if (hawk.seekingBread && !charms.includes(hawk.breadTarget)) {
      hawk.seekingBread = false;
      hawk.breadTarget = null;
    }
    if (!hawk.seekingBread) {
      const charm = charms.find(c => distance(hawk, c) < SEEK_RANGE
        && !enemies.some(e => e.breadTarget === c));
      if (!charm) continue;
      hawk.seekingBread = true;
      hawk.breadTarget = charm;
      hawk.breadSeekStartTime = performance.now();
    }
    if (distance(hawk, hawk.breadTarget) < TAKE_DIST) takeCharm(companionSystem, hawk);
  }
}

function distance(a, b) {
  return Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y);
}

function takeCharm(companionSystem, hawk) {
  const { game } = companionSystem;
  const room = game.currentRoom;
  const charm = hawk.breadTarget;
  charm.consumed = true;
  game.items.splice(game.items.indexOf(charm), 1);
  game.physicsSystem.removeEntity(charm);

  for (const list of [room.enemies, room.enemiesPlane0, room.enemiesPlane1]) {
    const i = list?.indexOf(hawk) ?? -1;
    if (i !== -1) list.splice(i, 1);
  }
  game.physicsSystem.removeEntity(hawk);

  const bird = new Crow(hawk.position.x, hawk.position.y, { kind: 'hawk' });
  bird.charmed = true;
  companionSystem.promoteCrow(bird);

  const x = hawk.position.x + GRID.CELL_SIZE / 2;
  const y = hawk.position.y + GRID.CELL_SIZE / 2;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    game.particles.push(tagInteriorPlane(game, {
      x, y, vx: Math.cos(a) * 45, vy: Math.sin(a) * 45 - 15,
      life: 0.5, maxLife: 0.5, char: i % 2 ? '·' : '*', color: i % 2 ? bird.color : '#ffffff'
    }));
  }
  game.particles.push(tagInteriorPlane(game, {
    x, y: y - 4, vx: 0, vy: -22, life: 0.9, maxLife: 0.9, char: '♥', color: '#ff5577'
  }));
}
