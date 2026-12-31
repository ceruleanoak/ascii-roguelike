// The Rising Mist (working name, pending a glossary term) — the Fingers'
// penalty for reaching the bottom (Thomas, 2026-12-29: "a burgeoning mist
// from the bottom that takes one member of the trine if enveloped").
//
// - It rises from the south edge, MIST_RISE_SPEED rows a second, while any
//   Finger's tip is at the floor, up to MIST_MAX_ROWS (half the screen), and
//   holds where it got to while no tip is down: a perpetual menace for the
//   rest of the Fingers.
// - A body is enveloped when its top edge is inside the mist. The first one
//   enveloped is taken for good (MistBattleSystem.takeByMist), awake or
//   Dormant; then nothing is taken for MIST_TAKE_IMMUNITY seconds.
// - Once the Fingers phase passes it sinks back off the screen at
//   MIST_SINK_SPEED and takes no one.
//
// State lives on the GraspSystem as `risingMist` (create(), reset with it).
import { GRID } from '../../game/GameConfig.js';
import { GRASP_TUNING as T } from '../../data/grasp.js';

const CS = GRID.CELL_SIZE;

export function create() {
  return { rows: 0, immune: 0, taken: 0 };
}

/** The y (px) of the mist's top edge; the south edge when it has no height. */
export function topY(grasp) {
  return (GRID.ROWS - grasp.risingMist.rows) * CS;
}

/**
 * Per frame, from GraspSystem.update. `rising` is true in the Fingers phase,
 * `tipDown` whether any Finger's tip is at the floor.
 */
export function update(grasp, dt, rising, tipDown) {
  const m = grasp.risingMist;
  if (m.immune > 0) m.immune = Math.max(0, m.immune - dt);
  if (!rising) {
    m.rows = Math.max(0, m.rows - T.MIST_SINK_SPEED * dt);
    return;
  }
  if (tipDown) m.rows = Math.min(T.MIST_MAX_ROWS, m.rows + T.MIST_RISE_SPEED * dt);
}

/**
 * After physics (GraspSystem.resolveContact): the first present body whose
 * top edge is inside the mist is taken. Only while the mist is rising-phase
 * live, has height, and is past its immunity.
 */
export function resolveTakes(grasp, rising) {
  const m = grasp.risingMist;
  if (!rising || m.rows <= 0 || m.immune > 0) return;
  const top = topY(grasp);
  const body = grasp.mist.presentBodies().find(b => b.position.y >= top);
  if (!body) return;
  if (grasp.mist.takeByMist(body)) {
    m.immune = T.MIST_TAKE_IMMUNITY;
    m.taken++;
  }
}
