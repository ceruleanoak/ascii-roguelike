import { SPELLS } from '../data/spells.js';

/**
 * SpellSystem — detects typed spells from the keystroke buffer.
 *
 * Detection scans the buffer's suffixes from the longest inward, so the
 * longest registered word wins: GOWEST beats the WEST it ends in. Junk typed
 * before a word never blocks it ("XFIND" fires FIND); letters typed after it
 * do ("FINDE" fires nothing).
 *
 * When a spell has followUps, the system enters an awaiting state after it
 * fires. On the next buffer submission, follow-up words are checked first.
 * If matched, the follow-up response is shown and the state clears. If no
 * follow-up matches, normal spell detection runs as a fallback.
 *
 * The awaiting state resets on any room/state transition via resetAwaiting().
 *
 * Usage:
 *   this.spellSystem = new SpellSystem(this);
 *   // On buffer-clear trigger:
 *   this.spellSystem.detect(this.keyBuffer);
 *   // On room/state transition:
 *   this.spellSystem.resetAwaiting();
 *
 * Result written to game.spellResponse: { text, startTime } | null
 */
export class SpellSystem {
  constructor(game) {
    this.game = game;
    game.spellResponse = null;
    this.awaitingSpell = null; // { followUps: {...} } when waiting for a follow-up word
  }

  /** Reset the awaiting state — call on any room or state transition. */
  // A new run starts with nothing said: the text on screen, the letters typed
  // toward a word and a pending follow-up all belong to whatever came before.
  reset() {
    this.game.spellResponse = null;
    this.game.keyBuffer = [];
    this.game.keyFlashMap = {};
    this.awaitingSpell = null;
  }

  resetAwaiting() {
    this.awaitingSpell = null;
  }

  /**
   * Ask a further question: the next word is checked against `followUps`.
   * Called from a follow-up's action, which runs after the awaiting state
   * was cleared, so a follow-up can chain into another (CONSUME's true name
   * into the wish question).
   */
  awaitFollowUps(followUps) {
    this.awaitingSpell = { followUps };
  }

  /**
   * One keydown into the Spell buffer (game.keyBuffer). SPACE, Shift or
   * Enter submits the buffer to detect() and clears it, returning true; any
   * other printable key adds its letter (the buffer keeps the last 9) and
   * flashes it for ContextHints. main.js's keydown hands every key here.
   */
  takeKey(e) {
    const game = this.game;
    if (e.key === ' ' || e.key === 'Shift' || e.key === 'Enter') {
      this.detect(game.keyBuffer);
      game.keyBuffer = [];
      game.keyFlashMap = {};
      return true;
    }
    if (e.key.length === 1) {
      const upper = e.key.toUpperCase();
      game.keyBuffer.push(upper);
      if (game.keyBuffer.length > 9) game.keyBuffer.shift();
      game.keyFlashMap[upper] = performance.now();
    }
    return false;
  }

  /**
   * Scan keyBuffer from the end for a matching spell or follow-up.
   * Call before clearing the buffer.
   * @param {string[]} keyBuffer
   */
  detect(keyBuffer) {
    // If waiting for a follow-up, check that list first.
    if (this.awaitingSpell) {
      const { followUps } = this.awaitingSpell;
      for (let len = 1; len <= keyBuffer.length; len++) {
        const word = keyBuffer.slice(keyBuffer.length - len).join('');
        const entry = followUps[word];
        if (entry !== undefined) {
          let text, action;
          if (entry !== null && typeof entry === 'object' && !Array.isArray(entry) && (entry.text !== undefined || entry.action !== undefined)) {
            text = typeof entry.text === 'function' ? entry.text(this.game) : entry.text;
            action = entry.action;
          } else {
            text = typeof entry === 'function' ? entry(this.game) : entry;
          }
          // An action-only follow-up (no text) answers silently — the
          // world's response is the answer (the bridge just starts forming).
          if (text || action) {
            this.awaitingSpell = null;
            if (text) this.game.spellResponse = { text, startTime: performance.now() };
            if (action) action(this.game);
            return;
          }
        }
      }
      // No follow-up matched.
      this.awaitingSpell = null;
      this.game.spellResponse = { text: '...NOTHING.', startTime: performance.now() };
      return;
    }

    // Normal spell detection — longest suffix first (compound words win).
    for (let len = keyBuffer.length; len >= 1; len--) {
      const word = keyBuffer.slice(keyBuffer.length - len).join('');
      const spell = SPELLS[word];
      if (spell) {
        // Inside the Three Room the Three may answer for itself instead
        // (talk words, Wish Spells — ThreeVoiceSystem). An empty answer is
        // still an answer: the Spell was taken, and its success is silent.
        const voiced = this.game.threeVoiceSystem?.answer(word, spell);
        if (voiced != null) {
          if (voiced) this.game.spellResponse = { text: voiced, startTime: performance.now() };
          return;
        }
        if (this.game.knownSpells?.has(word)) this.game.castSpells.add(word);
        if (spell.followUps) {
          const active = spell.followUpsActive ? spell.followUpsActive(this.game) : true;
          if (active) {
            this.awaitingSpell = { followUps: spell.followUps };
          }
        }
        const text = typeof spell.response === 'function' ? spell.response(this.game) : spell.response;
        if (text) this.game.spellResponse = { text, startTime: performance.now() }; // null = silent spell
        if (spell.action) spell.action(this.game);
        return;
      }
    }

    // Dynamic fallback: naming an entity describes it. Two forms —
    //   LOOK<NAME>   the ritual form (fits names up to 5 letters; the 9-char
    //                buffer cannot hold LOOK plus anything longer)
    //   <NAME>       the bare word, matched against the whole buffer exactly,
    //                so substrings and stray prefixes never half-fire
    // Scans suffixes outward like static detection, so junk letters before
    // LOOK don't block it; registered LOOK* words never reach this path (the
    // loop above already returned on them).
    const enemies = this.game._activeEnemies?.() ?? [];
    if (!enemies.length) return;
    for (let len = 5; len <= keyBuffer.length; len++) {
      const word = keyBuffer.slice(keyBuffer.length - len).join('');
      if (!word.startsWith('LOOK')) continue;
      const text = this._describeEntity(enemies, word.slice(4));
      if (text) {
        this.game.spellResponse = { text, startTime: performance.now() };
      }
      // Whether it resolved or not, a LOOK phrase is answered here once —
      // an unknown name is a wrong guess, not a prompt.
      return;
    }
    const text = this._describeEntity(enemies, keyBuffer.join(''));
    if (text) {
      this.game.spellResponse = { text, startTime: performance.now() };
    }
  }

  /**
   * Resolve a typed name against the given enemies. Both call sites pass a
   * whole fragment (the LOOK-form remainder, or the entire buffer for the
   * bare-word form) and matching is whole-name equality after stripping
   * non-alphanumerics — so substrings never half-fire ("OPERATE" is not RAT).
   *
   * The gate is literacy, not bookkeeping: nothing tracks what the player has
   * "seen" — the word only resolves if an enemy whose name matches is actually
   * in the room right now, and typing it at all requires knowing the name. The
   * player's mental save file does the gating.
   *
   * @param {Array} enemies enemies on the player's active layer
   * @param {string} name typed fragment to resolve
   * @returns {string|null} description text, or null when nothing answers
   */
  _describeEntity(enemies, name) {
    const wanted = name.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!wanted) return null;
    for (const e of enemies) {
      const ename = (e.data?.name ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      // A true name names the beast too (LOOK ENEMY is where it is learned;
      // speaking it back here keeps the two forms of address consistent).
      const truename = (e.data?.trueName ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if ((ename && ename === wanted) || (truename && truename === wanted)) {
        return e.data?.spellDescription || ename + '.';
      }
    }
    return null;
  }
}
