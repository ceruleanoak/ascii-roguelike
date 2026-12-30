import { GRID } from '../game/GameConfig.js';
import { inSamePlane } from './PlaneSystem.js';
import { FROG_LINES } from '../data/frogLines.js';

// Walking this far from the speaker closes the box automatically.
const BREAK_RANGE = GRID.CELL_SIZE * 4;

/**
 * DialogueSystem — NPC speech in a boxed, SPACE-driven dialogue panel.
 *
 * Design intent: the narrator/genie voice owns the large center-screen
 * VentureArcade text (spells, notifications). NPC voices are deliberately
 * isolated in a bordered dialogue box so the player never confuses the two.
 *
 * Any NPC that implements `getDialogueLines(game) → string[]` is a speaker;
 * the array is its speech. One interaction tells exactly one line: SPACE near
 * a speaker opens the box on the speech's next line, and SPACE again closes
 * it. The next interaction tells the line after. A speech is asked for again
 * (getDialogueLines is called) only once the last one has been told in full,
 * so a speech's side effects fire once per telling. `npc.spokenOnce` is set
 * when a speech's last line has been told — "heard them out" — which is what
 * trade gates (Fisherman, Weapons Master) wait on. A speaker may also define
 * `onLineTold(lineIndex, game)`, called as each line is told. Rendering lives in
 * rendering/ui/DialogueBox.js.
 *
 * The rule is the same for every speaker, NPC systems included: they call
 * talk()/open() and never step lines themselves.
 */
export class DialogueSystem {
  constructor(game) {
    this.game = game;
    this.active = null; // { npc, lines, lineIndex } — the line on screen
    // npc → { lines, lineIndex } for a speech with lines still untold. Weak,
    // so a speaker dropped with its room takes its unfinished speech with it.
    this.speeches = new WeakMap();
  }

  isOpen() {
    return !!this.active;
  }

  getState() {
    return this.active;
  }

  /** True while `npc` has a speech with lines still to tell. */
  isMidSpeech(npc) {
    return this.speeches.has(npc);
  }

  /**
   * Start a new speech from `npc` (replacing any untold remainder) and tell
   * its first line.
   */
  open(npc, lines) {
    if (!Array.isArray(lines) || lines.length === 0) return false;
    this.speeches.delete(npc);
    return this._tell(npc, lines, 0);
  }

  /** One interaction with `npc`: the next line of its speech, or a new speech. */
  talk(npc) {
    const speech = this.speeches.get(npc);
    if (speech) return this._tell(npc, speech.lines, speech.lineIndex);
    return this.open(npc, npc.getDialogueLines(this.game));
  }

  /**
   * Drop what `npc` was saying: the line on screen and any untold remainder.
   * For a speaker whose subject has changed, so its next line starts a new speech.
   */
  forget(npc) {
    this.speeches.delete(npc);
    if (this.active?.npc === npc) this.close();
  }

  close() {
    this.active = null;
  }

  /** SPACE while open — the line has been told; close the box. */
  advance() {
    if (!this.active) return false;
    this.active = null;
    return true;
  }

  /** SPACE while closed — talk to a speaker in talk range. */
  tryOpenNearby() {
    const game = this.game;
    const player = game.player;
    if (!player) return false;

    for (const npc of game.interiorManager.activeNpcs()) {
      if (typeof npc.getDialogueLines !== 'function') continue;
      // A speaker whose activity owns SPACE (the Weapons Master mid Parry Lesson).
      if (npc.talkSuspended) continue;
      if (!inSamePlane(npc, player) || !npc.isInRange(player)) continue;
      if (this.talk(npc)) return true;
    }
    return false;
  }

  /**
   * SPACE from a polymorphed (frog) player. A frog is never told a speech:
   * each speaker in range says its Frog Line (data/frogLines.js) instead,
   * without advancing its speech, firing getDialogueLines side effects, or
   * setting spokenOnce — so nothing a frog hears unlocks a trade. Closing the
   * line calls the speaker's optional onFrogLineTold(game) (the Witch's
   * release).
   */
  frogSpacePress() {
    if (this.active) {
      const npc = this.active.npc;
      this.active = null;
      npc?.onFrogLineTold?.(this.game);
      return true;
    }
    const player = this.game.player;
    if (!player) return false;
    for (const npc of this.game.interiorManager.activeNpcs()) {
      const line = FROG_LINES.get(npc.constructor);
      if (!line || typeof npc.isInRange !== 'function') continue;
      if (!inSamePlane(npc, player) || !npc.isInRange(player)) continue;
      this.active = { npc, lines: [line], lineIndex: 0 };
      this.game.audioSystem?.playSFX?.('dialogue_open', 0.5);
      return true;
    }
    return false;
  }

  /** Auto-close when the player walks away from the speaker. */
  update() {
    if (!this.active) return;
    const player = this.game.player;
    const npc = this.active.npc;
    if (!player || !npc) {
      this.active = null;
      return;
    }
    const dist = Math.hypot(
      player.position.x - npc.position.x,
      player.position.y - npc.position.y
    );
    if (dist > BREAK_RANGE) this.active = null;
  }

  _tell(npc, lines, lineIndex) {
    this.active = { npc, lines, lineIndex };
    this.game.audioSystem?.playSFX?.(lineIndex === 0 ? 'dialogue_open' : 'dialogue_advance', 0.5);
    // Optional per-line hook (the Storyteller counts which lines of Story.md
    // have been heard).
    npc.onLineTold?.(lineIndex, this.game);
    if (lineIndex + 1 < lines.length) {
      this.speeches.set(npc, { lines, lineIndex: lineIndex + 1 });
    } else {
      this.speeches.delete(npc);
      npc.spokenOnce = true;
    }
    return true;
  }
}
