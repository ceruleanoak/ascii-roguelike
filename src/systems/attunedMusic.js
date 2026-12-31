import { GRID } from '../game/GameConfig.js';
import { enemyNearestPoint, enemyOverlapsBox, enemyVisualAnchor } from './enemyHitTest.js';

/**
 * The Attuned's attack: one phrase of music, three sine waves of notes that
 * travel side by side toward an enemy.
 *
 * Like the golem's Fire Bolt (golemFireBolt.js) it stays out of
 * CombatSystem.createAttack, which is the player's projectile pipeline (crit
 * rolls off the owner, lifesteal, the Green penalty). AttunedSystem holds the
 * phrases in flight; AttunedDraw draws them.
 *
 * The waves pass through enemies and stop at walls, each note on its own. A
 * phrase hurts an enemy once, however many of its notes touch it.
 *
 * Turned (TheChainedSystem, every chain broken), the same music is played at
 * the player: a phrase `atPlayer` touches only the player, once.
 */

const C = GRID.CELL_SIZE;

export const MUSIC_DAMAGE = 1;        // a crow's dive does the same
export const MUSIC_REACH = C * 8;

const WAVES = [-1, 0, 1];
const WAVE_GAP = C * 1.25;            // between neighbouring waves
const WAVE_HEIGHT = C * 0.5;
const WAVE_LENGTH = C * 3;
const NOTES_PER_WAVE = 7;
const NOTE_SPACING = C * 0.5;         // along the wave, so each bubbles out after the last
const NOTE_SPEED = 130;
const NOTE_BOX = C * 0.6;
const NOTE_CHARS = ['♪', '°', '°'];

function wallAt(collisionMap, x, y) {
  const cells = collisionMap[Math.floor(y / C)];
  const col = Math.floor(x / C);
  // Off the grid is a wall too.
  return !cells || col < 0 || col >= cells.length || !!cells[col];
}

/** The middle of the harp (or any one-cell body) at `position`. */
const middle = ({ x, y }) => ({ x: x + C / 2, y: y + C / 2 });

/** The point of `enemy` nearest to `from`, as a cell middle to aim at. */
function aimPoint(from, enemy) {
  return middle(enemyNearestPoint(enemy, from.x, from.y));
}

/** The middle of the player's body. */
const playerMiddle = p => ({ x: p.position.x + p.width / 2, y: p.position.y + p.height / 2 });

/** Whether music played at `position` reaches `enemy` with no wall between. */
export function canPlayTo(collisionMap, position, enemy) {
  return canPlayToward(collisionMap, middle(position), aimPoint(position, enemy));
}

/** Whether music played at `position` reaches the player with no wall between. */
export function canPlayToPlayer(collisionMap, position, player) {
  return canPlayToward(collisionMap, middle(position), playerMiddle(player));
}

function canPlayToward(collisionMap, from, to) {
  const away = Math.hypot(to.x - from.x, to.y - from.y);
  if (away > MUSIC_REACH) return false;
  const steps = Math.ceil(away / (C / 2));
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    if (wallAt(collisionMap, from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t)) return false;
  }
  return true;
}

/** Start a phrase from `position` toward `enemy`. */
export function playPhrase(position, enemy) {
  return phraseToward(middle(position), aimPoint(position, enemy), enemy.plane ?? 0);
}

/** Start a phrase from `position` at the player: the Attuned turned. */
export function playPhraseAtPlayer(position, player) {
  return { ...phraseToward(middle(position), playerMiddle(player), player.plane ?? 0), atPlayer: true };
}

function phraseToward(from, to, plane) {
  const away = Math.hypot(to.x - from.x, to.y - from.y);
  // Right on top of the enemy there is no direction to take: play to the right.
  const dir = away > 0 ? { x: (to.x - from.x) / away, y: (to.y - from.y) / away } : { x: 1, y: 0 };
  const notes = [];
  for (const wave of WAVES) {
    for (let i = 0; i < NOTES_PER_WAVE; i++) {
      notes.push({
        wave,
        char: NOTE_CHARS[i % NOTE_CHARS.length],
        travelled: -i * NOTE_SPACING, // below zero it hasn't left the harp yet
        x: from.x,
        y: from.y,
      });
    }
  }
  return { from, dir, plane, notes, struck: new Set(), atPlayer: false };
}

/** Move a phrase on and land it. Returns false once its last note is gone. */
export function advancePhrase(phrase, dt, game, collisionMap, enemies) {
  const { from, dir, plane, struck } = phrase;
  phrase.notes = phrase.notes.filter(note => {
    note.travelled += NOTE_SPEED * dt;
    if (note.travelled < 0) return true;
    if (note.travelled > MUSIC_REACH) return false;
    const aside = note.wave * WAVE_GAP
      + Math.sin((note.travelled / WAVE_LENGTH) * Math.PI * 2) * WAVE_HEIGHT;
    note.x = from.x + dir.x * note.travelled - dir.y * aside;
    note.y = from.y + dir.y * note.travelled + dir.x * aside;
    if (wallAt(collisionMap, note.x, note.y)) return false;

    const box = { x: note.x - NOTE_BOX / 2, y: note.y - NOTE_BOX / 2, width: NOTE_BOX, height: NOTE_BOX };
    if (phrase.atPlayer) {
      const player = game.player;
      if (!struck.has(player) && (player.plane ?? 0) === plane && touchesPlayer(player, box)) {
        struck.add(player);
        strikePlayer(game, player);
      }
      return true;
    }
    for (const enemy of enemies) {
      if (struck.has(enemy) || (enemy.plane ?? 0) !== plane || !enemyOverlapsBox(enemy, box)) continue;
      struck.add(enemy);
      strike(game, enemy);
    }
    return true;
  });
  return phrase.notes.length > 0;
}

// takeDamage returns false under its gates (shell form, iframes) and
// `{ dodged }` for a dodge; neither shows a number ([damage-number-desync]).
function strike(game, enemy) {
  const result = enemy.takeDamage(MUSIC_DAMAGE);
  if (!result || result.dodged) return;
  const at = enemyVisualAnchor(enemy);
  game.combatSystem.createDamageNumber(MUSIC_DAMAGE, at.x, at.y, game.attunedSystem.harp.color);
}

function touchesPlayer(player, box) {
  const { x, y } = player.position;
  return box.x < x + player.width && box.x + box.width > x
    && box.y < y + player.height && box.y + box.height > y;
}

// The harp is the attacker, so a death to it names the Attuned on the
// tombstone. A dodge or iframes let a phrase through harmlessly.
function strikePlayer(game, player) {
  if (player.invulnerabilityTimer > 0 || player.dodgeRoll?.active) return;
  player.takeDamage(MUSIC_DAMAGE, { attacker: game.attunedSystem.harp });
}
