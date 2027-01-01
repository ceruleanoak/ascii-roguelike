// A rapid attack (Feral Gray's scratches, the leap's three hits) lands faster
// than an enemy's i-frames run out. Enemy.takeDamage lets a hit through them
// when it carries the attackId of the hit that started them, but a Boss part
// (SeaSerpentSystem, GraspSystem, CentipedeSystem) takes each attackId only
// once. So every hit has an id of its own, and an enemy still flinching from
// this attack's previous hit is told the new one belongs to the same burst.
export function continueBurst(enemies, previousId, nextId) {
  for (const enemy of enemies) {
    if (enemy.invulnerabilityTimer > 0 && enemy.lastHitAttackId === previousId) {
      enemy.lastHitAttackId = nextId;
    }
  }
}
