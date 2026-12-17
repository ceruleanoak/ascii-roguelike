// RusalkaCall — the lethal Rusalka never surfaces unannounced. Before she
// appears her voice rises from the water where she will come up, three lines
// a beat apart:
//
//   Come to me.  →  Oh, come to me.  →  Come and see.  →  she appears.
//
// A call that began because the player stood in the water (`needsWater`)
// ends the moment they step out of it, and she doesn't come: the warning is
// the wary player's chance. A call with something else behind it (a fishing
// catch, the Quagmire's last round) always ends in her arrival; the words
// only give the player time to back away from the spot.
//
// Water triggers, both in a Lake (FishingSystem.isLakeRoom) with no counted
// enemies and no fish left:
//   - the player stands in the water LAKE_WAIT seconds, or
//   - the player steps in after a Rusalka has already appeared this run
//     (rusalkaHasAppeared): the call starts at once.
//
// The call's state lives on FishingSystem (`rusalkaCall`), cleared with the
// rest of its per-room state in resetForNewRoom.

import { GRID } from '../game/GameConfig.js';

const LINES = ['Come to me.', 'Oh, come to me.', 'Come and see.'];
// Seconds between one line and the next, and from the last line to her arrival.
const LINE_INTERVAL = 1.6;
// Seconds in the water of a quiet, fished-out Lake before her first call.
const LAKE_WAIT = 6.0;
const VOICE_COLOR = '#88ffee'; // the Rusalka's own color
const VOICE_DURATION = 2.0;

/**
 * Start a call at (x, y), her surfacing spot. A call already running, or a
 * Rusalka already present, keeps it.
 */
export function beginRusalkaCall(game, x, y, { needsWater = false } = {}) {
  const fishing = game.fishingSystem;
  if (!fishing || fishing.rusalkaCall || fishing.rusalka?.alive) return;
  // The same refusals spawnRusalkaAt makes: a cursed frog's Rusalka is the healer.
  if (game.cureRusalka || game.player?.polymorphCursed || fishing.cureRusalkaThisRoom) return;
  fishing.rusalkaCall = { x, y, needsWater, line: 0, timer: 0 };
}

/**
 * Per-frame (EXPLORE). `playerInWater` is whether the player stands in a
 * liquid this frame (PhysicsSystem's water results).
 */
export function updateRusalkaCall(game, dt, playerInWater) {
  const fishing = game.fishingSystem;
  if (!fishing) return;
  _watchLake(game, fishing, dt, playerInWater);

  const call = fishing.rusalkaCall;
  if (!call) return;
  if (call.needsWater && !playerInWater) {
    fishing.rusalkaCall = null; // stepped out: she doesn't come
    return;
  }
  call.timer -= dt;
  if (call.timer > 0) return;
  if (call.line < LINES.length) {
    game.combatSystem.createDamageNumber(LINES[call.line], call.x, call.y, VOICE_COLOR, 1, VOICE_DURATION);
    call.line++;
    call.timer = LINE_INTERVAL;
    return;
  }
  fishing.rusalkaCall = null;
  fishing.spawnRusalkaAt(game, call.x, call.y);
}

// The Lake's own trigger: a quiet, fished-out Lake and a player in its water.
function _watchLake(game, fishing, dt, playerInWater) {
  const quiet = playerInWater
    && fishing.isLakeRoom(game)
    && fishing.roomCleared(game)
    && fishing.fishEntities.length === 0
    && !fishing.rusalka?.alive
    && !fishing.rusalkaCall;
  if (!quiet) {
    fishing.lakeWaterTime = 0;
    return;
  }
  fishing.lakeWaterTime += dt;
  if (fishing.rusalkaHasAppeared || fishing.lakeWaterTime >= LAKE_WAIT) {
    fishing.lakeWaterTime = 0;
    beginRusalkaCall(game, GRID.WIDTH / 2, GRID.HEIGHT / 2, { needsWater: true });
  }
}
