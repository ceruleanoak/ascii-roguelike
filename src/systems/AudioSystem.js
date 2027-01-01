/**
 * AudioSystem - Web Audio API music system
 *
 * Features:
 * - Single-track mode for title screen (Web Audio API with sample-accurate loop point)
 * - Dual-layer mode for gameplay (Web Audio API for perfect sync)
 * - Gapless looping using AudioBufferSourceNode
 * - Dynamic layer 2 muting based on game state
 * - Layer 3 over the green pair, by zone depth
 * - Handles browser autoplay policies
 *
 * Both modes use Web Audio API exclusively — no HTML5 Audio elements.
 */

// Zones with a dedicated REST-mode track. A zone with no entry here falls
// back to the existing behavior: REST keeps the zone's EXPLORE dual-layer
// track loaded and mutes layer 2, so layer 1 alone serves as the "peaceful"
// fallback (see AudioSystem.switchRestMusic / enterRestState in main.js).
const REST_MUSIC_PATHS = {
  green: 'assets/audio/rest-green.mp3',
  cyan: 'assets/audio/rest-cyan.mp3',
  yellow: 'assets/audio/rest-yellow.mp3'
};

// Zones whose EXPLORE music is a sequence of whole tracks rather than a
// dual-layer stem pair. Sequential music never cuts mid-track: the combat
// flag only decides which track plays *next*, at the current one's end.
//
//   calmNext[i]   — track to play after track i while no enemies are engaged
//   combatNext[i] — track to play after track i while combat is active
//
// Red is a three-part set (A/B out of combat, B/C in combat); yellow is the
// two-part form (A alone out of combat, B alone in combat).
// Per-Dungeon music, keyed by the Zone whose D room the Dungeon sits in.
//   ambient — plays across the whole interior, every Floor
//   boss    — swaps in while the Vault encounter is live; null keeps ambient
//             playing through the fight (no dedicated bounce authored yet)
// Every Dungeon has music from day one: a zone with no entry here borrows
// DUNGEON_MUSIC_FALLBACK. Giving a Dungeon (or its Dungeon Boss) its own
// track is a file in public/assets/audio/ plus one entry here — no code.
const DUNGEON_MUSIC = {
  green: { ambient: 'assets/audio/dungeon-green.mp3', boss: null },
  gray:  { ambient: 'assets/audio/dungeon-gray.mp3',  boss: null }
};
const DUNGEON_MUSIC_FALLBACK = DUNGEON_MUSIC.green;

// Every music track in the game (dual-layer stems and sequence tracks alike)
// is authored at this same tempo, 4/4. muteLayer2Immediately() uses it to
// quantize the combat→calm cutoff to a bar boundary instead of chopping the
// bassline off at an arbitrary instant.
const MUSIC_BPM = 94;
const BEATS_PER_BAR = 4;
const BAR_DURATION = (60 / MUSIC_BPM) * BEATS_PER_BAR;

// Whole bars in a bounce. Every bounce carries a few tens of ms of MP3
// padding past its last bar line (a 4-bar loop is 10.272s, not 4 × 2.553),
// so this rounds rather than floors.
function barsIn(duration) {
  return Math.max(1, Math.round(duration / BAR_DURATION));
}

// REST ↔ EXPLORE music swaps land on the music clock's next 2-bar line (see
// switchMusicOnTwoBarLine): the outgoing music finishes its current 2-bar
// segment and the incoming track starts on the downbeat after it. Every
// bounce is a whole number of 2-bar segments (2, 4, 6, 8 or 12 bars), so a
// pass's end is always one of these lines.
const SWAP_BARS = 2;

// Enemy Motif timing (see startMotif). Lookahead is how far ahead of a
// segment boundary the next segment gets scheduled; the cut fade is short
// enough to read as an immediate stop without clicking; a voice whose
// segment no longer agrees with the music's bar grid by more than the drift
// tolerance is re-entered on the next bar (the tolerance absorbs the few ms
// a chained sequence track starts late, since it starts from onended).
const MOTIF_LOOKAHEAD = 0.25;
const MOTIF_CUT_FADE = 0.012;
const MOTIF_DRIFT_TOLERANCE = 0.05;

// Zones whose EXPLORE music is one mono track (no combat stem). It fills both
// dual-layer slots and layer 2 stays muted while it plays — combat in these
// zones doesn't layer the music (setLayer2Enabled holds it down).
const MONO_ZONE_MUSIC = {
  gray: 'assets/audio/gray.mp3'
};

// Green's layer 3: a stem that plays over the green pair, in and out of
// combat, while the zone depth is within minDepth..maxDepth. `over` names the
// layer 1 it belongs to, so nothing else that fills the dual-layer slots
// (REST, Maze, Dungeon, THREE room) ever picks it up. Unlike layer 2 it is
// never cut off early: when combat ends it plays its 8-bar phrase out, then
// goes silent for `cooldownBars`. A fight that has lasted `extendedBars`
// trades it for `intensePath`, the same 8 bars played harder, at the next
// phrase top. A swap on a bar line (into REST, say) lets it play the phrase
// out over the new track; only music that cuts in at once (a boss, the title)
// stops it mid-phrase.
const LAYER3_MUSIC = {
  over: 'assets/audio/layer1.mp3',
  path: 'assets/audio/layer3.mp3',
  intensePath: 'assets/audio/layer3b.mp3',
  minDepth: 6,
  maxDepth: 14,
  cooldownBars: 8,
  extendedBars: 8
};

const SEQUENCE_MUSIC = {
  red: {
    tracks: ['assets/audio/red-a.mp3', 'assets/audio/red-b.mp3', 'assets/audio/red-c.mp3'],
    calmNext:   [1, 0, 0], // A→B, B→A, C→A
    combatNext: [1, 2, 1]  // A→B, B→C, C→B
  },
  yellow: {
    tracks: ['assets/audio/yellow-a.mp3', 'assets/audio/yellow-b.mp3'],
    calmNext:   [0, 0], // A→A, B→A
    combatNext: [1, 1]  // A→B, B→B
  }
};

export class AudioSystem {
  constructor() {
    // Mode: 'single' (title screen) or 'dual' (gameplay)
    this.mode = null;

    // Shared Web Audio API context
    this.audioContext = null;
    // The Muffle Bus: every music and SFX gain feeds this lowpass → gain pair
    // on its way out (_output). Open (Nyquist, unity) except while muffle()
    // pulls it down. Built per AudioContext; dispose() drops it.
    this.muffleFilter = null;
    this.muffleGain = null;

    // Single-track mode
    this.singleBuffer = null;
    // True once the title track's load has settled (decoded or failed) —
    // the title waits on it before it shows the launch button or takes input.
    this.singleTrackReady = false;
    // SFX fetches still in flight (loadSFX); the arcade demo waits for zero.
    this.sfxPending = 0;
    this.singleSource = null;
    this.singleGain = null;
    this.loopStart = 0;

    // Dual-layer mode
    this.layer1Buffer = null;
    this.layer2Buffer = null;
    this.layer1Source = null;
    this.layer2Source = null;
    this.layer1Gain = null;
    this.layer2Gain = null;
    this.layer2Muted = true;
    this.playbackStartTime = 0;
    this.pendingLayer2State = null;

    // Layer 3 (see LAYER3_MUSIC). layer1Path says which pair is loaded;
    // layer3Buffer and layer3IntenseBuffer are the bounces as decoded,
    // layer3Fitted (keyed by those) the same music laid out on layer 1's loop
    // length (_fitLayer3); zoneDepth is set every frame.
    this.layer1Path = null;
    this.layer3Buffer = null;
    this.layer3IntenseBuffer = null;
    this.layer3Fitted = new Map();
    this.layer3Source = null;
    this.layer3StartTime = 0; // AudioContext time layer3Source's first phrase starts
    this._layer3Sources = new WeakSet(); // every source started as layer 3, so a swap can tell it apart (_releaseMusicSourcesAt)
    this.layer3BusyUntil = 0; // AudioContext time a phrase playing out ends
    this.layer3Intense = false; // layer3Source is the intense version
    this.fightStartedAt = null; // AudioContext time, null out of combat
    this.layer3Gain = null; // 1, or 0 during the cooldown after combat
    this.layer3ReturnAt = 0; // AudioContext time the latest cooldown ends
    this.zoneDepth = 0;

    // Sound effects
    this.sfxBuffers = {};
    this.sfxTakes = {}; // name → { takes, next }, for a sound with several takes
    this.sfxGain = null;
    this.sfxVolume = 0.5;
    this.stoppableSources = {};
    // Per-SFX GainNodes created once at loadSFX time, reused across plays.
    // This avoids creating a new GainNode on every playSFX call, which
    // generates GC pressure that compounds over long sessions.
    this.sfxNodeGains = {};
    // Limit concurrent plays of the same one-shot SFX to prevent node storms
    // when many enemies aggro simultaneously.
    this.sfxActiveSources = {}; // name → AudioBufferSourceNode[]
    this.sfxMaxConcurrent = 4;

    // Boss music (sequential playlist mode)
    this.bossBuffers = [];            // AudioBuffer[5] — tracks 1–5
    this.bossLoopBuffer = null;       // AudioBuffer — stinger after boss damage
    this.bossSequenceIndex = 0;       // current track index (0–4)
    this.bossSequenceSource = null;   // current AudioBufferSourceNode
    this.bossLoopPending = false;     // boss took damage — queue stinger next
    this.bossLoopPlaying = false;     // stinger currently playing
    this.bossAnticipationActive = false; // true = mini-loop mode (tracks 0–1 only)
    this.bossSequencePending = false; // true = switch to full 5-track at next boundary

    // Sequential zone music (see SEQUENCE_MUSIC) — whole tracks chained at
    // their own boundaries instead of dual-layer stems mixed live.
    this.zoneSequenceBuffers = {};    // zone → AudioBuffer[], one per track
    this.zoneSequenceSource = null;   // current AudioBufferSourceNode
    this.zoneSequenceIndex = 0;       // index into the active zone's tracks
    this.sequenceZone = null;         // zone whose sequence is playing
    this.zoneCombatActive = false;    // updated by setLayer2Enabled while sequential

    // Dungeon interior override — path of the mono track currently standing in
    // for zone music, so repeated floor swaps can re-assert it without
    // restarting playback. Null whenever zone music owns the output.
    this.dungeonTrack = null;

    // Music clock for chained tracks (zone sequences, boss tracks): when the
    // current track started, how long it is, and how many bars of the
    // continuous chain came before it. Dual-layer loops derive the same
    // thing from playbackStartTime instead. See _musicPass.
    this.trackStartTime = 0;
    this.trackDuration = 0;
    this.trackBarBase = 0;

    // Enemy Motifs (GLOSSARY: Motif) — name → { buffer, bars } once decoded
    // (null while in flight), and name → live voice. See startMotif.
    this.motifBuffers = {};
    this.motifVoices = {};

    // Shared state
    this.isPlaying = false;
    this.autoplayBlocked = false;
    this.userInteractionListener = null;
    this.autoResumeListener = null;
    this.visibilityChangeListener = null;
    this.masterVolume = 0.7;

    // Auto-resume throttle — see armAutoResume for why both guards exist.
    this._resumeInFlight = false;
    this._lastResumeAttempt = 0;

    // Wedged-context watchdog — see armStallWatchdog.
    this._stallWatchdogTimer = null;
    this._lastWatchdogTime = -1;
    this._stallReported = false;

    // Tracks which zone's music is currently loaded (for zone-specific music switching)
    this.currentMusicZone = 'green';

    // True when the currently loaded dual-layer buffers are a dedicated
    // REST track (rather than the zone's EXPLORE track). Lets switchZoneMusic
    // know to force a reload back to the EXPLORE track even when the zone
    // itself hasn't changed (e.g. green REST → green EXPLORE).
    this.inRestMode = false;

    // Generation counter claimed by switchMusic/_switchDualAtLine before
    // their async fetch+decode. Two of these can be issued back-to-back
    // (e.g. the death/restart path fires hardResetDualLayers, then
    // enterRestState synchronously fires a second switch before the first
    // has resolved) — without this guard, whichever call resolves later
    // calls startDualSources() on top of the other's still-playing sources
    // instead of replacing them, producing doubled/overlapping music.
    // Each call captures the post-increment value and checks it again after
    // its await; a mismatch means a newer call has taken over, so it bails
    // out before touching the audio graph.
    this._musicLoadId = 0;

    // Scheduled music swaps (switchMusicOnTwoBarLine, switchMusicAtLoopEnd,
    // switchToZoneSequence with onTwoBarLine). The load id of a scheduled
    // swap still fetching/decoding (null when none) — setLayer2Enabled records
    // the wanted state instead of scheduling against the outgoing track, and
    // the swap applies it on landing. The AudioContext time the latest
    // scheduled swap lands (null when none) — layer 2 changes requested
    // before then land on it too. The outgoing sources still sounding until
    // their scheduled stop, mapped to that stop time, so an immediate swap
    // or a boss track can cut them instead of letting them overlap.
    this._swapLoadId = null;
    this._swapAt = null;
    this._outgoingSources = new Map();
  }

  /**
   * Path to a zone's dedicated REST track, or undefined if the zone has no
   * dedicated REST music (caller should keep the EXPLORE-track fallback).
   * @param {string} zone - 'green' | 'cyan' | 'red'
   */
  getRestMusicPath(zone) {
    return REST_MUSIC_PATHS[zone];
  }

  /**
   * Load single-track music for title screen (Web Audio API with sample-accurate loop point)
   * @param {string} audioPath - Path to audio file
   * @param {number} loopStart - Time in seconds to loop back to (default 0)
   * @param {number} volume - Volume level 0.0 to 1.0 (default 0.7)
   */
  async loadSingleTrack(audioPath, loopStart = 0, volume = 0.7) {
    this.dispose();

    this.mode = 'single';
    this.masterVolume = volume;
    this.loopStart = loopStart;

    this.audioContext = new (window.AudioContext || window.webkitAudioContext)();

    this.singleGain = this.audioContext.createGain();
    this.singleGain.gain.value = volume;
    this.singleGain.connect(this._output());

    this.sfxGain = this.audioContext.createGain();
    this.sfxGain.gain.value = this.sfxVolume;
    this.sfxGain.connect(this._output());

    this.armAutoResume();
    this.armStallWatchdog();

    const loadId = this._musicLoadId;
    try {
      const audioData = await this.fetchAudioBuffer(audioPath);
      this.singleBuffer = await this.audioContext.decodeAudioData(audioData);
    } catch (error) {
      console.error('[Audio] Failed to load single track:', error);
    }
    // A failed load still settles, so a missing file never locks the title.
    // A dispose() during the fetch bumps _musicLoadId; that load is stale.
    if (loadId === this._musicLoadId) this.singleTrackReady = true;
  }

  /**
   * Register a one-shot listener that resumes the AudioContext on the
   * first user gesture of any kind. Browsers require a user gesture to
   * transition the context from 'suspended' → 'running'; without this,
   * SFX silently no-op until the player clicks the launch button.
   *
   * Idempotent — repeat calls do nothing. The listener removes itself
   * once the context is running.
   */
  armAutoResume() {
    if (this.autoResumeListener || !this.audioContext) return;

    // Kept armed for the full lifetime of the AudioContext. Browsers (Chrome in
    // particular) re-suspend the context when the tab is hidden or backgrounded,
    // so a one-shot listener that disarms on first success will miss future
    // suspensions. The listener is cheap — it only calls resume() when needed.
    // Throttled: at most one resume() attempt per RESUME_RETRY_MS, and never a
    // second while the first is still pending. Both guards matter because the
    // listener is bound to keydown — keyboard auto-repeat fires ~30 events/sec
    // while a movement key is held, so a context that gets suspended mid-session
    // (device change, power event) would otherwise receive an unbounded stream
    // of concurrent resume() calls against the very stream we're trying to
    // recover, for as long as the player keeps holding a key.
    const RESUME_RETRY_MS = 1000;
    const tryResume = () => {
      if (!this.audioContext || this.audioContext.state === 'running') return;
      if (this._resumeInFlight) return;

      const now = performance.now();
      if (now - this._lastResumeAttempt < RESUME_RETRY_MS) return;
      this._lastResumeAttempt = now;
      this._resumeInFlight = true;

      // After a system sleep, resume() can stay pending indefinitely (WebKit
      // in particular) — and with the in-flight guard set, every later key
      // press would then be ignored and audio stays dead for the session.
      // Race it against a timeout so a hung attempt frees the guard and the
      // next gesture retries.
      const RESUME_TIMEOUT_MS = 1500;
      let settled = false;
      const release = () => {
        if (settled) return;
        settled = true;
        this._resumeInFlight = false;
      };
      setTimeout(release, RESUME_TIMEOUT_MS);
      this.audioContext.resume().then(release, release);
    };

    // Wake signals: tab visible again, page restored (bfcache / wake from
    // sleep). Clear the throttle so the attempt runs immediately rather than
    // being swallowed by a stale timestamp from before the sleep.
    const onWake = () => {
      if (document.visibilityState !== 'visible') return;
      this._lastResumeAttempt = -Infinity;
      tryResume();
    };

    // The context can leave 'running' on its own ('suspended', or WebKit's
    // 'interrupted' on sleep / audio-device change). Reset the throttle so the
    // very next gesture retries.
    this.audioContext.onstatechange = () => {
      if (this.audioContext?.state !== 'running') this._lastResumeAttempt = -Infinity;
    };

    this.autoResumeListener = tryResume;
    this.visibilityChangeListener = onWake;
    document.addEventListener('pointerdown', tryResume);
    document.addEventListener('keydown', tryResume);
    document.addEventListener('touchstart', tryResume, { passive: true });
    document.addEventListener('visibilitychange', onWake);
    window.addEventListener('pageshow', onWake);
  }

  /**
   * Watchdog for a wedged AudioContext.
   *
   * Chrome can leave a tab's audio output dead for the rest of the tab's life:
   * a faint click, then silence for both music and SFX, not restored by a
   * reload — only a new window brings audio back. Because a reload builds a
   * brand-new document *and* a brand-new AudioContext and still comes up
   * silent, the broken state lives below the page (renderer process / audio
   * stream), not in anything this class holds.
   *
   * The failure is invisible from JS: the context keeps reporting
   * state === 'running' while its clock stops advancing, so every call site
   * here goes on happily scheduling sources into a stream nobody hears. This
   * samples currentTime on a slow interval and logs one diagnostic line the
   * first time the clock stalls, so the next occurrence leaves evidence
   * (frozen clock vs. suspended state vs. graph problem) instead of a
   * mystery. No recovery is attempted: a reload is a stronger reset than
   * anything this class could do in-page and it doesn't help, so rebuilding
   * the context here would be re-decoding every buffer for no known gain.
   */
  armStallWatchdog() {
    if (this._stallWatchdogTimer || !this.audioContext) return;

    // Long enough that a sample is never confused with a normal render hiccup;
    // short enough to land within a few seconds of the player noticing.
    const SAMPLE_MS = 4000;

    this._lastWatchdogTime = this.audioContext.currentTime;
    this._stallWatchdogTimer = setInterval(() => {
      const ctx = this.audioContext;
      if (!ctx) return;

      const now = ctx.currentTime;
      const stalled = ctx.state === 'running' && now === this._lastWatchdogTime;
      this._lastWatchdogTime = now;

      if (!stalled) {
        // Clock is advancing again (or the context is legitimately suspended) —
        // re-arm the report so a second stall in the same session is also logged.
        this._stallReported = false;
        return;
      }

      if (this._stallReported) return;
      this._stallReported = true;
      console.error(
        '[Audio] AudioContext clock has stalled while state === "running" — ' +
        'tab audio is wedged below the page. Diagnostics:',
        {
          currentTime: now,
          sampleRate: ctx.sampleRate,
          // Chrome reports 0 output latency once the output stream is gone.
          outputLatency: ctx.outputLatency,
          baseLatency: ctx.baseLatency,
          mode: this.mode,
          isPlaying: this.isPlaying,
          uptimeMinutes: +(performance.now() / 60000).toFixed(1)
        }
      );
    }, SAMPLE_MS);
  }

  disarmStallWatchdog() {
    if (this._stallWatchdogTimer) {
      clearInterval(this._stallWatchdogTimer);
      this._stallWatchdogTimer = null;
    }
    this._lastWatchdogTime = -1;
    this._stallReported = false;
  }

  disarmAutoResume() {
    if (this.autoResumeListener) {
      document.removeEventListener('pointerdown', this.autoResumeListener);
      document.removeEventListener('keydown', this.autoResumeListener);
      document.removeEventListener('touchstart', this.autoResumeListener);
      this.autoResumeListener = null;
    }
    if (this.visibilityChangeListener) {
      document.removeEventListener('visibilitychange', this.visibilityChangeListener);
      window.removeEventListener('pageshow', this.visibilityChangeListener);
      this.visibilityChangeListener = null;
    }
  }

  /**
   * Load dual-layer music for gameplay (Web Audio API)
   * @param {string} layer1Path - Path to layer 1 (always playing)
   * @param {string} layer2Path - Path to layer 2 (toggled in EXPLORE mode)
   * @param {number} masterVolume - Master volume 0.0 to 1.0 (default 0.7)
   */
  async loadMusic(layer1Path, layer2Path, masterVolume = 0.7) {
    this.dispose();

    this.mode = 'dual';
    this.masterVolume = masterVolume;

    this.audioContext = new (window.AudioContext || window.webkitAudioContext)();

    // SFX gain is created unconditionally so sound effects work even if music fails to load
    this.sfxGain = this.audioContext.createGain();
    this.sfxGain.gain.value = this.sfxVolume;
    this.sfxGain.connect(this._output());

    this.armAutoResume();
    this.armStallWatchdog();

    try {
      const [layer1Data, layer2Data] = await Promise.all([
        this.fetchAudioBuffer(layer1Path),
        this.fetchAudioBuffer(layer2Path)
      ]);

      [this.layer1Buffer, this.layer2Buffer] = await Promise.all([
        this.audioContext.decodeAudioData(layer1Data),
        this.audioContext.decodeAudioData(layer2Data)
      ]);

      this.layer1Path = layer1Path;

      this.layer1Gain = this.audioContext.createGain();
      this.layer2Gain = this.audioContext.createGain();

      this.layer1Gain.connect(this._output());
      this.layer2Gain.connect(this._output());

      this.layer3Gain = this.audioContext.createGain();
      this.layer3Gain.connect(this.layer1Gain);

      this.layer1Gain.gain.value = this.masterVolume;
      this.layer2Gain.gain.value = 0; // Start muted

      return true;
    } catch (error) {
      console.error('[Audio] Failed to load dual-layer music:', error);
      return false;
    }
  }

  /**
   * Fetch audio file as ArrayBuffer
   * @param {string} path - Path to audio file
   * @returns {Promise<ArrayBuffer>}
   */
  async fetchAudioBuffer(path) {
    const response = await fetch(path);
    if (!response.ok) {
      throw new Error(`Failed to fetch audio: ${path}`);
    }
    return await response.arrayBuffer();
  }

  /**
   * Load a sound effect
   * @param {string} name - SFX identifier (e.g., 'aggro', 'destroy')
   * @param {string|string[]|null} path - Path to SFX file. An array is several
   *   takes of one sound: playSFX goes through them in turn, so a sound heard
   *   often doesn't repeat exactly. Null registers a placeholder.
   */
  async loadSFX(name, path) {
    if (!this.audioContext) {
      console.warn('[Audio] Cannot load SFX - audio context not initialized');
      return false;
    }

    // Placeholder registration: a null path marks the name as known so call
    // sites can ship before the asset exists. playSFX silently no-ops on it.
    if (path === null) {
      this.sfxBuffers[name] = null;
      return true;
    }

    this.sfxPending++;
    try {
      const takes = await Promise.all([path].flat().map(async (takePath) =>
        this.audioContext.decodeAudioData(await this.fetchAudioBuffer(takePath))));
      this.sfxBuffers[name] = takes[0];
      if (takes.length > 1) this.sfxTakes[name] = { takes, next: 0 };

      // Create a persistent GainNode for this SFX name (reused across all plays)
      // so playSFX never has to allocate one at call time.
      if (!this.sfxNodeGains[name]) {
        const g = this.audioContext.createGain();
        g.gain.value = 1.0;
        g.connect(this.sfxGain);
        this.sfxNodeGains[name] = g;
      }

      this.sfxActiveSources[name] = [];
      return true;
    } catch (error) {
      console.error(`[Audio] Failed to load SFX ${name}:`, error);
      return false;
    } finally {
      this.sfxPending--;
    }
  }

  /**
   * Play a sound effect (one-shot, allows multiple overlapping instances)
   * @param {string} name - SFX identifier
   * @param {number} volume - Volume multiplier 0.0 to 1.0 (default 1.0)
   */
  /**
   * Where music and SFX gains connect: the Muffle Bus input, built on first
   * use for the current AudioContext.
   * @returns {AudioNode}
   */
  _output() {
    if (!this.muffleFilter) {
      const ctx = this.audioContext;
      this.muffleFilter = ctx.createBiquadFilter();
      this.muffleFilter.type = 'lowpass';
      this.muffleFilter.frequency.value = ctx.sampleRate / 2;
      this.muffleFilter.Q.value = Math.SQRT1_2; // flat passband, no resonant bump
      this.muffleGain = ctx.createGain();
      this.muffleGain.gain.value = 1;
      this.muffleFilter.connect(this.muffleGain);
      this.muffleGain.connect(ctx.destination);
    }
    return this.muffleFilter;
  }

  /**
   * Muffle everything for `seconds`: the highs close down to `cutoff` and
   * the level dips over `attack`, hold, then open back up over `release`,
   * ending exactly at `seconds`. Speed and pitch are untouched, so the music
   * stays on its bar grid. A new call replaces one already running.
   * @param {number} seconds - total length, release included
   * @param {{cutoff?: number, level?: number, attack?: number, release?: number}} [shape]
   */
  muffle(seconds, { cutoff = 450, level = 0.6, attack = 0.2, release = 0.3 } = {}) {
    if (!this.audioContext || !this.muffleFilter) return;
    const now = this.audioContext.currentTime;
    const open = this.audioContext.sampleRate / 2;
    const closedAt = now + Math.min(attack, seconds);
    const releaseAt = now + Math.max(attack, seconds - release);
    const end = now + seconds;
    const freq = this.muffleFilter.frequency;
    const gain = this.muffleGain.gain;
    for (const param of [freq, gain]) {
      const current = param.value;
      param.cancelScheduledValues(now);
      param.setValueAtTime(current, now);
    }
    // Frequency moves on an exponential ramp, which is how the ear hears it.
    freq.exponentialRampToValueAtTime(cutoff, closedAt);
    freq.setValueAtTime(cutoff, releaseAt);
    freq.exponentialRampToValueAtTime(open, end);
    gain.linearRampToValueAtTime(level, closedAt);
    gain.setValueAtTime(level, releaseAt);
    gain.linearRampToValueAtTime(1, end);
  }

  // The buffer playSFX plays next. Takes go in turn rather than at random: a
  // demo replay seeds Math.random, and whether a sound plays must not move it.
  _nextTake(name) {
    const entry = this.sfxTakes[name];
    if (!entry) return this.sfxBuffers[name];
    const buffer = entry.takes[entry.next];
    entry.next = (entry.next + 1) % entry.takes.length;
    return buffer;
  }

  /** `delay` in seconds, for a sound that waits its turn after another. */
  playSFX(name, volume = 1.0, delay = 0) {
    // Registered placeholder (asset not authored yet) — silent no-op.
    if (name in this.sfxBuffers && this.sfxBuffers[name] === null) return;
    if (!this.sfxBuffers[name] || !this.audioContext || !this.sfxGain) {
      console.warn(`[Audio] Cannot play SFX: ${name} (not loaded or context unavailable)`);
      return;
    }
    // Drop SFX while the AudioContext is suspended (autoplay-blocked).
    // start(0) on a suspended context queues the source; when the user
    // finally interacts and the context resumes, every queued source fires
    // at once — producing a burst of stale sounds. Better to silently drop.
    if (this.audioContext.state !== 'running') return;

    try {
      // Evict oldest concurrent instance if at limit, to prevent node storms
      // (e.g. many enemies aggroing in the same frame).
      const active = this.sfxActiveSources[name] || (this.sfxActiveSources[name] = []);
      if (active.length >= this.sfxMaxConcurrent) {
        const oldest = active.shift();
        try { oldest.stop(); } catch (_) {}
        oldest.disconnect();
      }

      const source = this.audioContext.createBufferSource();
      source.buffer = this._nextTake(name);

      // Reuse the persistent per-SFX GainNode instead of allocating a new one.
      // If a non-default volume is requested, adjust it on the shared node
      // (fine because concurrent same-SFX plays at different volumes are not needed).
      const gainNode = this.sfxNodeGains[name];
      if (gainNode && volume !== gainNode.gain.value) {
        gainNode.gain.value = volume;
      }

      if (gainNode) {
        source.connect(gainNode);
      } else {
        // Fallback: direct connect (sfxNodeGains not yet populated for this name)
        source.connect(this.sfxGain);
      }

      active.push(source);
      source.start(delay ? this.audioContext.currentTime + delay : 0);

      source.onended = () => {
        source.disconnect();
        const idx = active.indexOf(source);
        if (idx !== -1) active.splice(idx, 1);
      };
    } catch (error) {
      console.error(`[Audio] Error playing SFX ${name}:`, error);
    }
  }

  /**
   * Play a sound effect that can be stopped before it finishes.
   * Stops any previous instance of the same name before playing.
   * @param {string} name - SFX identifier
   * @param {number} volume - Volume multiplier 0.0 to 1.0 (default 1.0)
   */
  playStoppableSFX(name, volume = 1.0) {
    if (!this.sfxBuffers[name] || !this.audioContext || !this.sfxGain) return;
    if (this.audioContext.state !== 'running') return;

    this.stopSFXByName(name);

    try {
      const source = this.audioContext.createBufferSource();
      source.buffer = this.sfxBuffers[name];

      // Reuse the persistent per-SFX GainNode when available.
      // Stoppable SFX are single-instance so sharing the gain node is safe.
      const persistentGain = this.sfxNodeGains[name];
      let gainNode;
      if (persistentGain) {
        persistentGain.gain.value = volume;
        gainNode = persistentGain;
        source.connect(gainNode);
      } else {
        gainNode = this.audioContext.createGain();
        gainNode.gain.value = volume;
        source.connect(gainNode);
        gainNode.connect(this.sfxGain);
      }

      // Only store the gainNode reference if we created a temporary one (needs cleanup)
      this.stoppableSources[name] = { source, gainNode: persistentGain ? null : gainNode };

      source.onended = () => {
        const entry = this.stoppableSources[name];
        if (entry && entry.source === source) {
          if (entry.gainNode) entry.gainNode.disconnect();
          delete this.stoppableSources[name];
        }
        source.disconnect();
      };

      source.start(0);
    } catch (error) {
      console.error(`[Audio] Error playing stoppable SFX ${name}:`, error);
    }
  }

  /**
   * Stoppable SFX with playbackRate scaled so the sample plays in exactly
   * `targetSeconds`. Pitch shifts with rate (resampling, not time-stretching).
   * Used for charge cues whose length matches gameplay timers.
   */
  playStoppableSFXStretched(name, targetSeconds, volume = 1.0) {
    if (!this.sfxBuffers[name] || !this.audioContext || !this.sfxGain) return;
    if (this.audioContext.state !== 'running') return;
    if (!(targetSeconds > 0)) return;

    this.stopSFXByName(name);

    try {
      const source = this.audioContext.createBufferSource();
      source.buffer = this._nextTake(name);
      source.playbackRate.value = source.buffer.duration / targetSeconds;

      const persistentGain = this.sfxNodeGains[name];
      let gainNode;
      if (persistentGain) {
        persistentGain.gain.value = volume;
        gainNode = persistentGain;
        source.connect(gainNode);
      } else {
        gainNode = this.audioContext.createGain();
        gainNode.gain.value = volume;
        source.connect(gainNode);
        gainNode.connect(this.sfxGain);
      }

      this.stoppableSources[name] = { source, gainNode: persistentGain ? null : gainNode };

      source.onended = () => {
        const entry = this.stoppableSources[name];
        if (entry && entry.source === source) {
          if (entry.gainNode) entry.gainNode.disconnect();
          delete this.stoppableSources[name];
        }
        source.disconnect();
      };

      source.start(0);
    } catch (error) {
      console.error(`[Audio] Error playing stretched SFX ${name}:`, error);
    }
  }

  /**
   * Play a looping sound effect (e.g. a proximity buzz). Loops until
   * stopSFXByName(name) is called. Restarts the loop if it's already
   * playing — call this once to start, then use setLoopingSFXVolume for
   * per-frame volume updates without retriggering playback.
   * @param {string} name - SFX identifier
   * @param {number} volume - Volume multiplier 0.0 to 1.0 (default 1.0)
   */
  playLoopingSFX(name, volume = 1.0) {
    if (!this.sfxBuffers[name] || !this.audioContext || !this.sfxGain) return;
    if (this.audioContext.state !== 'running') return;

    this.stopSFXByName(name);

    try {
      const source = this.audioContext.createBufferSource();
      source.buffer = this.sfxBuffers[name];
      source.loop = true;

      const persistentGain = this.sfxNodeGains[name];
      let gainNode;
      if (persistentGain) {
        persistentGain.gain.value = volume;
        gainNode = persistentGain;
        source.connect(gainNode);
      } else {
        gainNode = this.audioContext.createGain();
        gainNode.gain.value = volume;
        source.connect(gainNode);
        gainNode.connect(this.sfxGain);
      }

      this.stoppableSources[name] = { source, gainNode: persistentGain ? null : gainNode };

      source.onended = () => {
        const entry = this.stoppableSources[name];
        if (entry && entry.source === source) {
          if (entry.gainNode) entry.gainNode.disconnect();
          delete this.stoppableSources[name];
        }
        source.disconnect();
      };

      source.start(0);
    } catch (error) {
      console.error(`[Audio] Error playing looping SFX ${name}:`, error);
    }
  }

  /**
   * Adjust the live volume of an active looping SFX without retriggering
   * playback. No-ops if the loop isn't currently running under this name.
   * @param {string} name - SFX identifier
   * @param {number} volume - Volume multiplier 0.0 to 1.0
   */
  setLoopingSFXVolume(name, volume) {
    const entry = this.stoppableSources[name];
    if (!entry) return;
    const gainNode = this.sfxNodeGains[name] || entry.gainNode;
    if (gainNode) gainNode.gain.value = volume;
  }

  /**
   * Change the volume of a one-shot SFX while it sounds. The next playSFX()
   * sets its own.
   */
  setSFXVolume(name, volume) {
    const gainNode = this.sfxNodeGains[name];
    if (gainNode) gainNode.gain.value = volume;
  }

  /**
   * Stop a named stoppable SFX if it's currently playing.
   * @param {string} name - SFX identifier
   */
  stopSFXByName(name) {
    const entry = this.stoppableSources[name];
    if (entry) {
      try { entry.source.stop(); } catch (_) {}
      // Explicitly disconnect temp gain node immediately rather than waiting for onended
      if (entry.gainNode) {
        try { entry.gainNode.disconnect(); } catch (_) {}
      }
      delete this.stoppableSources[name];
    }
  }

  /**
   * Set SFX master volume
   * @param {number} volume - Volume 0.0 to 1.0
   */
  setSFXMasterVolume(volume) {
    this.sfxVolume = Math.max(0, Math.min(1, volume));
    if (this.sfxGain) {
      this.sfxGain.gain.value = this.sfxVolume;
    }
  }

  /**
   * Start playing music (handles both single and dual modes)
   */
  play() {
    if (this.isPlaying) return;

    if (this.mode === 'single') {
      this.playSingleTrack();
    } else if (this.mode === 'dual') {
      this.playDualLayer();
    }
  }

  /**
   * Play single-track music (Web Audio API)
   */
  playSingleTrack() {
    if (!this.singleBuffer) return;

    const resume = this.audioContext.state === 'suspended'
      ? this.audioContext.resume()
      : Promise.resolve();

    resume.then(() => {
      const source = this.audioContext.createBufferSource();
      source.buffer = this.singleBuffer;
      source.loop = true;
      source.loopStart = this.loopStart;
      source.loopEnd = this.singleBuffer.duration;
      source.connect(this.singleGain);
      source.start(0);

      this.singleSource = source;
      this.isPlaying = true;
      this.autoplayBlocked = false;
    }).catch(() => {
      console.warn('[Audio] Autoplay blocked - will start on first user interaction');
      this.autoplayBlocked = true;
      this.setupAutoplayUnblock();
    });
  }

  /**
   * Play dual-layer music (Web Audio API)
   */
  playDualLayer() {
    if (!this.layer1Buffer || !this.layer2Buffer) return;

    if (this.audioContext.state === 'suspended') {
      this.audioContext.resume().then(() => {
        this.startDualSources();
      }).catch(() => {
        console.warn('[Audio] Autoplay blocked - will start on first user interaction');
        this.autoplayBlocked = true;
        this.setupAutoplayUnblock();
      });
    } else {
      this.startDualSources();
    }
  }

  /**
   * Create and start dual audio source nodes simultaneously
   */
  startDualSources() {
    // Always start layer 2 silenced — cancel any leftover scheduled ramps
    this.layer2Muted = true;
    this.layer2Gain.gain.cancelScheduledValues(this.audioContext.currentTime);
    this.layer2Gain.gain.value = 0;

    this._startDualSourcesAt(this.audioContext.currentTime);

    if (this.pendingLayer2State !== null) {
      const pendingState = this.pendingLayer2State;
      this.pendingLayer2State = null;
      this.setLayer2Enabled(pendingState);
    }
  }

  /**
   * Create the looping dual-layer source pair for the current buffers and
   * start it at AudioContext time `t` (now, or a scheduled swap's line).
   * Leaves layer 2's gain to the caller.
   * @param {number} t - AudioContext time
   */
  _startDualSourcesAt(t) {
    this.layer1Source = this.audioContext.createBufferSource();
    this.layer2Source = this.audioContext.createBufferSource();

    this.layer1Source.buffer = this.layer1Buffer;
    this.layer2Source.buffer = this.layer2Buffer;

    this.layer1Source.loop = true;
    this.layer2Source.loop = true;

    this.layer1Source.connect(this.layer1Gain);
    this.layer2Source.connect(this.layer2Gain);

    this.layer1Source.start(t);
    this.layer2Source.start(t);

    this.playbackStartTime = t;
    this.isPlaying = true;
    this.autoplayBlocked = false;

    // A cooldown is timed on the outgoing pair's bars; it ends with that pair.
    this._endLayer3CooldownAt(t);
    // A phrase still playing out over the swap comes first; setZoneDepth
    // brings layer 3 back in after it.
    if (this.layer3BusyUntil <= t && this._layer3Wanted()) this._startLayer3At(t);
  }

  /**
   * Combat ended: let layer 3 play its phrase out, then silence it for
   * LAYER3_MUSIC.cooldownBars. The intense version hands back to layer 3 as
   * it goes silent. Layer 3 keeps looping underneath, so it comes back in
   * phase. If it is silent already (a fight that began and ended inside the
   * last cooldown), the bars count from `cutAt` instead. They are counted in
   * loops of the pair, padding included, which puts the return on the same
   * bar line of a later loop.
   * @param {number} cutAt - AudioContext time of the line layer 2 stops on
   */
  _coolLayer3(cutAt) {
    if (!this.layer3Gain) return;
    if (this.layer3Source && this.layer3Gain.gain.value > 0) {
      cutAt = this._layer3PhraseEnd();
      if (this.layer3Intense) {
        this._releaseSourceAt('layer3Source', cutAt);
        this._startLayer3At(cutAt);
      }
    }
    const loopLength = this.layer1Buffer.duration;
    const returnAt = cutAt + LAYER3_MUSIC.cooldownBars / barsIn(loopLength) * loopLength;
    const now = this.audioContext.currentTime;
    const gain = this.layer3Gain.gain;
    const fadeTime = 0.05;
    const level = gain.value;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(level, now);
    gain.setValueAtTime(level, Math.max(now, cutAt - fadeTime));
    gain.linearRampToValueAtTime(0, cutAt);
    gain.setValueAtTime(0, returnAt);
    gain.linearRampToValueAtTime(1, returnAt + 0.01);
    this.layer3ReturnAt = returnAt;
  }

  /**
   * End a cooldown early, at `t`; one that is over by then is left alone.
   * @param {number} t - AudioContext time
   */
  _endLayer3CooldownAt(t) {
    if (!this.layer3Gain || this.layer3ReturnAt <= t) return;
    this.layer3Gain.gain.cancelScheduledValues(t);
    this.layer3Gain.gain.setValueAtTime(1, t);
    this.layer3ReturnAt = t;
  }

  /**
   * Record the current zone depth and bring layer 3 in or out to match.
   * Called every frame. It comes in on the pair's next loop start, the same
   * line layer 2 enters on, always from its top, and goes out at the end of
   * its phrase.
   * Also times the fight, for the switch to layer 3's intense version.
   * @param {number} depth - zone depth, 0 outside EXPLORE
   */
  setZoneDepth(depth) {
    this.zoneDepth = depth;
    if (this.mode !== 'dual' || this.layer2Muted) {
      this.fightStartedAt = null;
    } else {
      this.fightStartedAt ??= this.audioContext.currentTime;
    }

    const wanted = this._layer3Wanted();
    if (wanted === !!this.layer3Source) {
      if (wanted) this._intensifyLayer3();
      return;
    }
    if (wanted) {
      // Not over a phrase still playing out from the last time it was wanted.
      this._startLayer3At(Math.max(this._nextDualLoopStart(), this.layer3BusyUntil));
    } else {
      this.layer3BusyUntil = this._layer3PhraseEnd();
      this._releaseSourceAt('layer3Source', this.layer3BusyUntil);
    }
  }

  /**
   * Once the fight is an extended one, switch layer 3 to its intense version
   * at the end of the phrase playing now. Scheduled only just ahead of that
   * line, so a fight that ends earlier in the phrase never has to undo it.
   */
  _intensifyLayer3() {
    if (this.layer3Intense || !this.layer3IntenseBuffer || this.fightStartedAt === null) return;
    const now = this.audioContext.currentTime;
    const phraseEnd = this._layer3PhraseEnd();
    const lookahead = 0.25;
    if (phraseEnd - now > lookahead) return;
    if (phraseEnd - this.fightStartedAt < LAYER3_MUSIC.extendedBars * BAR_DURATION) return;
    this._releaseSourceAt('layer3Source', phraseEnd);
    this._startLayer3At(phraseEnd, true);
  }

  /** When layer 3's current phrase ends, or its first starts if still ahead. */
  _layer3PhraseEnd() {
    const now = this.audioContext.currentTime;
    if (this.layer3StartTime >= now) return this.layer3StartTime;
    const length = this.layer3Source.buffer.duration;
    return this.layer3StartTime + Math.ceil((now - this.layer3StartTime) / length) * length;
  }

  /** True when the green pair is playing at a depth layer 3 covers. */
  _layer3Wanted() {
    return this.mode === 'dual' && !!this.layer1Source && !!this.layer3Buffer &&
      !!this.layer1Path?.endsWith(LAYER3_MUSIC.over) &&
      this.zoneDepth >= LAYER3_MUSIC.minDepth && this.zoneDepth <= LAYER3_MUSIC.maxDepth;
  }

  /**
   * When the dual-layer pair next starts a loop: its first start if a
   * scheduled swap hasn't sounded yet, else the end of the loop playing now.
   */
  _nextDualLoopStart() {
    const now = this.audioContext.currentTime;
    if (this.playbackStartTime >= now || !this.layer1Buffer) return Math.max(now, this.playbackStartTime);
    const length = this.layer1Buffer.duration;
    return this.playbackStartTime + Math.ceil((now - this.playbackStartTime) / length) * length;
  }

  /**
   * Start layer 3 looping from its top at AudioContext time `t`, a loop start
   * of the pair under it. Its gain feeds layer 1's, so it follows music volume.
   * @param {number} t
   * @param {boolean} [intense] - play the intense version
   */
  _startLayer3At(t, intense = false) {
    const source = this.audioContext.createBufferSource();
    source.buffer = this._fitLayer3(intense ? this.layer3IntenseBuffer : this.layer3Buffer);
    source.loop = true;
    source.connect(this.layer3Gain);
    source.start(t);
    this._layer3Sources.add(source);
    this.layer3Source = source;
    this.layer3StartTime = t;
    this.layer3Intense = intense;
  }

  /**
   * Layer 3 laid out on layer 1's loop length. The bounce is 8 bars over a
   * 4-bar pair, and each bounce ends in its own MP3 padding, so two loops of
   * layer 1 outlast one of layer 3 by about 48ms: looped as decoded, it would
   * slip that much further out of time on every pass. Here each 4-bar stretch
   * starts exactly where a layer 1 loop does. A stretch that runs into the
   * next one is cut on the bar line with a short fade, and the rest of the
   * loop (the padding, silent in layer 1 too) stays empty.
   * @param {AudioBuffer} stem - either version, as decoded
   * @returns {AudioBuffer}
   */
  _fitLayer3(stem) {
    const loopLength = this.layer1Buffer.length;
    const fitted = this.layer3Fitted.get(stem);
    if (fitted?.loopLength === loopLength) return fitted.buffer;

    const barsPerLoop = barsIn(this.layer1Buffer.duration);
    const loops = Math.max(1, Math.round(barsIn(stem.duration) / barsPerLoop));
    const stretch = Math.round(barsPerLoop * BAR_DURATION * stem.sampleRate);
    const fade = Math.round(0.005 * stem.sampleRate);
    const buffer = this.audioContext.createBuffer(stem.numberOfChannels, loopLength * loops, stem.sampleRate);

    for (let channel = 0; channel < stem.numberOfChannels; channel++) {
      const from = stem.getChannelData(channel);
      const to = buffer.getChannelData(channel);
      for (let i = 0; i < loops; i++) {
        const isLast = i === loops - 1;
        const length = Math.min(isLast ? loopLength : stretch, loopLength);
        const part = from.slice(i * stretch, i * stretch + length);
        if (!isLast) {
          for (let k = 1; k <= fade && k <= part.length; k++) part[part.length - k] *= (k - 1) / fade;
        }
        to.set(part, i * loopLength);
      }
    }
    this.layer3Fitted.set(stem, { loopLength, buffer });
    return buffer;
  }

  /**
   * Hand every zone-music source now playing (the dual-layer pair or the
   * sequence track) over to the outgoing set, scheduled to stop at `t`, so
   * the incoming music can start on the same instant. A sequence track's
   * onended is replaced, so stopping it never advances the sequence.
   * Sources already outgoing with a later stop are pulled in to `t`, except
   * a layer 3 being heard: that one plays its phrase out over the new music.
   * @param {number} t - AudioContext time the outgoing music ends
   */
  _releaseMusicSourcesAt(t) {
    // In a cooldown layer 3 is silent, and the swap ends the cooldown: left
    // running, it would come back in mid-phrase over the new music.
    const layer3Heard = this.layer3Gain?.gain.value > 0;
    if (this.layer3Source && layer3Heard) {
      this.layer3BusyUntil = this._layer3PhraseEnd();
      this._releaseSourceAt('layer3Source', this.layer3BusyUntil);
    }
    for (const [source, stopAt] of this._outgoingSources) {
      if (layer3Heard && this._layer3Sources.has(source)) continue;
      if (stopAt > t) {
        try { source.stop(t); } catch (_) {}
        this._outgoingSources.set(source, t);
      }
    }
    for (const prop of ['layer1Source', 'layer2Source', 'layer3Source', 'zoneSequenceSource']) {
      this._releaseSourceAt(prop, t);
    }
  }

  /**
   * Hand one playing source over to the outgoing set, stopping at `t`.
   * @param {string} prop - the field holding the source; cleared here
   * @param {number} t - AudioContext time it ends
   */
  _releaseSourceAt(prop, t) {
    const source = this[prop];
    if (!source) return;
    source.onended = () => {
      source.disconnect();
      this._outgoingSources.delete(source);
    };
    try { source.stop(t); } catch (_) {}
    this._outgoingSources.set(source, t);
    this[prop] = null;
  }

  /**
   * Cut every outgoing source now and forget the scheduled swap. Called by
   * every path that replaces the music immediately (stop, boss tracks), so
   * a swap still waiting on its line can't sound under the replacement.
   */
  _cutOutgoingSources() {
    for (const source of this._outgoingSources.keys()) {
      source.onended = null;
      try { source.stop(); } catch (_) {}
      source.disconnect();
    }
    this._outgoingSources.clear();
    this.layer3BusyUntil = 0;
    this._swapAt = null;
  }

  /**
   * Apply the recorded layer 2 state (layer2Muted) at a scheduled swap's
   * time `t`: layer 2 keeps whatever it is doing on the outgoing track until
   * the swap, then steps to on/off together with the incoming sources.
   * @param {number} t - AudioContext time of the swap
   */
  _setLayer2At(t) {
    if (!this.layer2Gain) return;
    const gain = this.layer2Gain.gain;
    gain.cancelScheduledValues(t);
    gain.setValueAtTime(this.layer2Muted ? 0 : this.masterVolume, t);
  }

  /**
   * Stop music and clean up sources
   */
  stop() {
    this.stopAllMotifs();
    this._cutOutgoingSources();
    if (this.mode === 'single') {
      if (this.singleSource) {
        try { this.singleSource.stop(); } catch (_) {}
        this.singleSource.disconnect();
        this.singleSource = null;
      }
    } else if (this.mode === 'dual') {
      if (this.layer1Source) {
        try { this.layer1Source.stop(); } catch (_) {}
        this.layer1Source.disconnect();
        this.layer1Source = null;
      }
      if (this.layer2Source) {
        try { this.layer2Source.stop(); } catch (_) {}
        this.layer2Source.disconnect();
        this.layer2Source = null;
      }
      if (this.layer3Source) {
        try { this.layer3Source.stop(); } catch (_) {}
        this.layer3Source.disconnect();
        this.layer3Source = null;
      }
    } else if (this.mode === 'sequence') {
      if (this.bossSequenceSource) {
        this.bossSequenceSource.onended = null;
        try { this.bossSequenceSource.stop(); } catch (_) {}
        this.bossSequenceSource.disconnect();
        this.bossSequenceSource = null;
      }
    } else if (this.mode === 'zoneSequence') {
      // The sequence's zone and combat flag die with its source, so a later
      // switchMusic() back to dual-layer can't leave them pointing at a
      // sequence that is no longer playing. Nothing resumes a sequence from
      // stop() — play() only restores 'single'/'dual' — so there is no state
      // here worth preserving.
      this._stopZoneSequenceSource();
      this.sequenceZone = null;
      this.zoneCombatActive = false;
    }
    this.isPlaying = false;
    this.removeAutoplayUnblock();
  }

  /**
   * Toggle layer 2 (bassline) on/off (dual mode only)
   * When enabling, waits until the next loop start for perfect sync
   * When disabling, waits until the current loop ends for smooth musical transition
   * @param {boolean} enabled - True to unmute layer 2, false to mute
   */
  setLayer2Enabled(enabled) {
    if (this.mode === 'zoneSequence') {
      this.setZoneCombatActive(enabled);
      return;
    }
    if (this.mode !== 'dual' || !this.layer2Gain) return;
    // A mono zone track has no combat stem; layer 2 is the same audio, so
    // unmuting it would only double the volume. Interior overrides (a
    // Dungeon track) keep their own behavior.
    if (enabled && MONO_ZONE_MUSIC[this.currentMusicZone] && !this.inRestMode && !this.dungeonTrack) {
      enabled = false;
    }

    if (!this.isPlaying) {
      this.pendingLayer2State = enabled;
      return;
    }
    if (this._deferLayer2ToSwap(enabled)) return;

    const combatEnded = !enabled && !this.layer2Muted;
    this.layer2Muted = !enabled;

    const currentTime = this.audioContext.currentTime;
    const fadeTime = 0.1;
    const loopDuration = this.layer1Buffer.duration;
    const elapsedTime = currentTime - this.playbackStartTime;
    const currentPositionInLoop = elapsedTime % loopDuration;
    const timeUntilLoopEnd = loopDuration - currentPositionInLoop;

    this.layer2Gain.gain.cancelScheduledValues(currentTime);

    if (enabled) {
      const nextLoopStartTime = currentTime + timeUntilLoopEnd;
      this.layer2Gain.gain.setValueAtTime(0, currentTime);
      this.layer2Gain.gain.setValueAtTime(0, nextLoopStartTime);
      this.layer2Gain.gain.linearRampToValueAtTime(this.masterVolume, nextLoopStartTime + fadeTime);
      // A new fight ends the cooldown: layer 3 comes back in with layer 2.
      this._endLayer3CooldownAt(nextLoopStartTime);
    } else {
      const loopEndTime = currentTime + timeUntilLoopEnd;
      this.layer2Gain.gain.setValueAtTime(this.layer2Gain.gain.value, currentTime);
      this.layer2Gain.gain.setValueAtTime(this.masterVolume, loopEndTime - fadeTime);
      this.layer2Gain.gain.linearRampToValueAtTime(0, loopEndTime);
      if (combatEnded) this._coolLayer3(loopEndTime);
    }
  }

  /**
   * Mute layer 2 for a sudden state change (e.g., last enemy killed), bypassing
   * the full loop-end wait of setLayer2Enabled(false). A truly instant cutoff
   * still chops the bassline off mid-phrase and throws off the beat, so this
   * quantizes to the next bar boundary instead — every track shares the same
   * 94 BPM 4/4 tempo (see BAR_DURATION), so a bar is at most ~2.5s away, far
   * quicker than waiting for the whole loop while still landing on a gap.
   * Does not affect the enable path.
   */
  muteLayer2Immediately() {
    if (this.mode === 'zoneSequence') {
      this.setZoneCombatActive(false);
      return;
    }
    if (this.mode !== 'dual' || !this.layer2Gain) return;
    if (this._deferLayer2ToSwap(false) || this.layer2Muted) return;

    this.layer2Muted = true;
    const currentTime = this.audioContext.currentTime;
    const fadeTime = 0.05;

    // The music clock's bar line, not a plain multiple of BAR_DURATION: each
    // loop's MP3 padding would push that ~59ms further off the beat.
    const cutoffTime = this._nextBarLine(currentTime) ?? currentTime;

    this.layer2Gain.gain.cancelScheduledValues(currentTime);
    this.layer2Gain.gain.setValueAtTime(this.layer2Gain.gain.value, currentTime);
    this.layer2Gain.gain.setValueAtTime(this.layer2Gain.gain.value, Math.max(currentTime, cutoffTime - fadeTime));
    this.layer2Gain.gain.linearRampToValueAtTime(0, cutoffTime);
    this._coolLayer3(cutoffTime);
  }

  /**
   * A layer 2 change asked for while a scheduled swap is pending belongs to
   * the incoming track, not the outgoing one: scheduling it against the
   * outgoing loop would land it at a time unrelated to the swap. While the
   * swap is still decoding, record the state (the swap applies it on
   * landing); once it is scheduled but not yet sounding, apply it at the
   * swap's time.
   * @param {boolean} enabled
   * @returns {boolean} True if the change was deferred to the swap
   */
  _deferLayer2ToSwap(enabled) {
    if (this._swapLoadId !== null && this._swapLoadId === this._musicLoadId) {
      this.layer2Muted = !enabled;
      return true;
    }
    if (this._swapAt !== null && this._swapAt > this.audioContext.currentTime) {
      this.layer2Muted = !enabled;
      this._setLayer2At(this._swapAt);
      return true;
    }
    return false;
  }

  /**
   * Get current layer 2 state
   * @returns {boolean} True if layer 2 is enabled
   */
  isLayer2Enabled() {
    return !this.layer2Muted;
  }

  /**
   * Switch dual-layer music tracks without restarting the audio context.
   * Stops current playback, swaps buffers, and resumes with the same layer 2 state.
   * @param {string} layer1Path - Path to new layer 1
   * @param {string} layer2Path - Path to new layer 2
   */
  async switchMusic(layer1Path, layer2Path) {
    if (!this.isZoneMusicActive()) return false;

    // Coming from a sequential zone there is no meaningful layer2 state to
    // preserve — the caller (usually setLayer2Enabled on the next room enter)
    // will set combat layering correctly for the destination zone.
    const wasLayer2Enabled = this.mode === 'dual' && !this.layer2Muted;

    this.stop();
    this.mode = 'dual';

    // Claim this load — see _musicLoadId in the constructor for why.
    const loadId = ++this._musicLoadId;

    try {
      const [layer1Data, layer2Data] = await Promise.all([
        this.fetchAudioBuffer(layer1Path),
        this.fetchAudioBuffer(layer2Path)
      ]);
      const [newLayer1Buffer, newLayer2Buffer] = await Promise.all([
        this.audioContext.decodeAudioData(layer1Data),
        this.audioContext.decodeAudioData(layer2Data)
      ]);

      // Superseded by a newer switchMusic/switchMusicAtLoopEnd call while we
      // were fetching/decoding — let that call own playback instead of
      // stacking a second pair of sources on top of it.
      if (loadId !== this._musicLoadId) return false;

      this.layer1Buffer = newLayer1Buffer;
      this.layer2Buffer = newLayer2Buffer;
      this.layer1Path = layer1Path;

      this.startDualSources();
      if (wasLayer2Enabled) {
        this.setLayer2Enabled(true);
      }
      return true;
    } catch (error) {
      console.error('[Audio] Failed to switch music:', error);
      return false;
    }
  }

  /**
   * Hard reset to dual-layer mode with layer 2 muted. Used on true game-over
   * so the next run starts from a clean musical state regardless of where the
   * player died (active layer 2, non-green zone buffers, or mid-boss sequence).
   */
  async hardResetDualLayers(layer1Path, layer2Path) {
    if (this.mode === 'sequence') {
      this.stopBossMusic();
    }
    if (this.mode === 'zoneSequence') {
      this.stopZoneSequence();
    }
    this.dungeonTrack = null; // dying in a Dungeon skips the normal exit path
    this.layer2Muted = true;
    if (this.layer2Gain && this.audioContext) {
      const t = this.audioContext.currentTime;
      this.layer2Gain.gain.cancelScheduledValues(t);
      this.layer2Gain.gain.value = 0;
    }
    return this.switchMusic(layer1Path, layer2Path);
  }

  /**
   * Switch music to match a zone, skipping the swap when already on that
   * zone's track. Skipped entirely while boss sequence mode is active
   * (anticipation or full fight).
   * `force` bypasses the currentMusicZone equality checks — used by interior
   * exits (e.g. the maze) to restore zone music after a non-zone override,
   * since currentMusicZone is never touched while inside the interior.
   * @param {string} zone - a SEQUENCE_MUSIC zone, a MONO_ZONE_MUSIC zone,
   *                        'cyan', or anything else (which maps to the green
   *                        dual-layer track)
   * @param {string} base - BASE_URL prefix
   * @param {boolean} force - bypass the already-on-this-zone check
   */
  switchZoneMusic(zone, base, force = false) {
    if (!this.isZoneMusicActive()) return;
    // Zone music is taking the output back — any Dungeon override is over.
    this.dungeonTrack = null;
    // Leaving a dedicated REST track always requires a reload, even when the
    // zone itself didn't change (green REST → green EXPLORE both report
    // currentMusicZone === 'green', so the equality checks below would
    // otherwise skip the swap back to the EXPLORE track). That swap — to a
    // dual-layer track or a red/yellow sequence alike — lands on the REST
    // track's next 2-bar line instead of cutting it off mid-bar.
    const cameFromRest = this.inRestMode;
    if (cameFromRest) {
      this.inRestMode = false;
      force = true;
    }
    const swap = (l1, l2) => cameFromRest ? this.switchMusicOnTwoBarLine(l1, l2) : this.switchMusic(l1, l2);
    if (SEQUENCE_MUSIC[zone] && (force || this.currentMusicZone !== zone)) {
      if (this.switchToZoneSequence(zone, cameFromRest)) {
        this.currentMusicZone = zone;
      }
    } else if (zone === 'cyan' && (force || this.currentMusicZone !== 'cyan')) {
      this.currentMusicZone = 'cyan';
      swap(`${base}assets/audio/cyan-layer1.mp3`, `${base}assets/audio/cyan-layer2.mp3`);
    } else if (MONO_ZONE_MUSIC[zone] && (force || this.currentMusicZone !== zone)) {
      this.currentMusicZone = zone;
      const url = `${base}${MONO_ZONE_MUSIC[zone]}`;
      swap(url, url);
      this.setLayer2Enabled(false);
    } else if (zone !== 'cyan' && !SEQUENCE_MUSIC[zone] && !MONO_ZONE_MUSIC[zone]
               && (force || this.currentMusicZone === 'cyan'
                   || SEQUENCE_MUSIC[this.currentMusicZone]
                   || MONO_ZONE_MUSIC[this.currentMusicZone])) {
      this.currentMusicZone = 'green';
      swap(`${base}assets/audio/layer1.mp3`, `${base}assets/audio/layer2.mp3`);
    }
  }

  /**
   * Seamlessly swap the currently playing dual-layer track for another,
   * scheduling the old sources to stop and the new ones to start exactly at
   * the current track's loop boundary rather than cutting it off mid-loop.
   * Falls back to an immediate switchMusic() when nothing is currently
   * playing to synchronize against.
   * @param {string} layer1Path
   * @param {string} layer2Path
   */
  switchMusicAtLoopEnd(layer1Path, layer2Path) {
    const loopEndAfter = (t) => {
      if (this.mode !== 'dual' || !this.layer1Buffer || !this.isPlaying) return null;
      const loopDuration = this.layer1Buffer.duration;
      const elapsed = t - this.playbackStartTime;
      const posInLoop = ((elapsed % loopDuration) + loopDuration) % loopDuration;
      return t + (loopDuration - posInLoop);
    };
    return this._switchDualAtLine(layer1Path, layer2Path, loopEndAfter);
  }

  /**
   * Swap zone music for a dual-layer track on the music clock's next 2-bar
   * line (SWAP_BARS): the outgoing music — a dual-layer loop or a red/yellow
   * sequence track — finishes its current 2-bar segment and the new track
   * starts on the downbeat after it. The REST ↔ EXPLORE swap, both ways.
   * Falls back to an immediate switchMusic() when nothing is playing to
   * synchronize against.
   * @param {string} layer1Path
   * @param {string} layer2Path
   */
  switchMusicOnTwoBarLine(layer1Path, layer2Path) {
    return this._switchDualAtLine(layer1Path, layer2Path, (t) => this._swapLineAfter(t));
  }

  /**
   * The line a scheduled swap requested at AudioContext time `t` lands on:
   * a swap already scheduled but not yet sounding (so a second swap lands
   * on the same instant instead of measuring against music that hasn't
   * started), else the music clock's next 2-bar line. Null when no zone
   * music is playing.
   * @param {number} t - AudioContext time
   * @returns {number|null}
   */
  _swapLineAfter(t) {
    if (this._swapAt !== null && this._swapAt > t) return this._swapAt;
    return this._nextBarLine(t, SWAP_BARS);
  }

  /**
   * Shared body of the scheduled dual-layer swaps: fetch + decode the new
   * pair, then hand the playing music over to it at `lineAfter(now)` —
   * measured after decoding, so the swap lands on the grid even when the
   * decode takes a while. The recorded layer 2 state (see
   * _deferLayer2ToSwap) is applied on the same instant.
   * @param {string} layer1Path
   * @param {string} layer2Path
   * @param {(t: number) => number|null} lineAfter - swap time for a request
   *   at AudioContext time t, or null when there is nothing to sync against
   */
  async _switchDualAtLine(layer1Path, layer2Path, lineAfter) {
    if (!this.audioContext || lineAfter(this.audioContext.currentTime) === null) {
      return this.switchMusic(layer1Path, layer2Path);
    }

    // Claim this load — see _musicLoadId in the constructor for why.
    const loadId = ++this._musicLoadId;
    this._swapLoadId = loadId;

    try {
      const [layer1Data, layer2Data] = await Promise.all([
        this.fetchAudioBuffer(layer1Path),
        this.fetchAudioBuffer(layer2Path)
      ]);
      const [newLayer1Buffer, newLayer2Buffer] = await Promise.all([
        this.audioContext.decodeAudioData(layer1Data),
        this.audioContext.decodeAudioData(layer2Data)
      ]);

      // Superseded while fetching/decoding (see switchMusic) — bail out
      // before scheduling stops/starts against a graph a newer call now owns.
      if (loadId !== this._musicLoadId) return false;
      this._swapLoadId = null;

      // The music can have stopped while decoding; then start now.
      const now = this.audioContext.currentTime;
      const line = lineAfter(now);
      const startAt = line === null ? now : Math.max(line, now);

      this._releaseMusicSourcesAt(startAt);
      if (this.mode === 'zoneSequence') {
        // A sequence carries no layer 2 state worth keeping (see switchMusic).
        this.sequenceZone = null;
        this.zoneCombatActive = false;
        this.layer2Muted = true;
      }
      this.mode = 'dual';

      this.layer1Buffer = newLayer1Buffer;
      this.layer2Buffer = newLayer2Buffer;
      this.layer1Path = layer1Path;
      this._startDualSourcesAt(startAt);
      this._setLayer2At(startAt);
      this._swapAt = startAt;
      return true;
    } catch (error) {
      if (this._swapLoadId === loadId) this._swapLoadId = null;
      console.error('[Audio] Failed to schedule music swap:', error);
      return false;
    }
  }

  /**
   * Resolve a zone's dual-layer buffer paths for REST: its dedicated REST
   * track (used for both layers — layer 2 stays muted) if one exists,
   * otherwise the zone's EXPLORE track as the "peaceful" fallback. Sets
   * inRestMode accordingly and switches to it immediately (used for the
   * boss-retreat path, where the boss 'sequence' that held the output has
   * already been stopped, so there is no music left to synchronize against).
   * @param {string} zone
   * @param {string} base - BASE_URL prefix
   */
  loadRestBuffers(zone, base) {
    const restPath = this.getRestMusicPath(zone);
    this.inRestMode = !!restPath;
    // The fallback is the green EXPLORE track whatever the zone — record that,
    // or a red retreat leaves currentMusicZone === 'red' and switchZoneMusic
    // skips the swap back to the red sequence on the way back in.
    if (!restPath) this.currentMusicZone = 'green';
    const [l1, l2] = restPath
      ? [`${base}${restPath}`, `${base}${restPath}`]
      : [`${base}assets/audio/layer1.mp3`, `${base}assets/audio/layer2.mp3`];
    return this.switchMusic(l1, l2);
  }

  /**
   * The Dungeon music entry for a zone — its own if it has one, otherwise the
   * shared fallback. Always returns a spec, so callers never branch on
   * "does this dungeon have music".
   * @param {string} zone - zone the Dungeon's D room sits in
   * @returns {{ambient: string, boss: ?string}}
   */
  getDungeonMusic(zone) {
    return DUNGEON_MUSIC[zone] || DUNGEON_MUSIC_FALLBACK;
  }

  /**
   * Override zone music with a Dungeon interior track. The track is mono, so
   * it fills both dual-layer slots with layer 2 muted (the maze/REST pattern)
   * — interior combat doesn't drive layering the way surface rooms do.
   *
   * Idempotent by design: re-asserting the track already playing is a no-op,
   * so DungeonSystem can call this on every Floor activation without the
   * music restarting each time the player takes a staircase.
   * The override is released by switchZoneMusic — zone music reclaiming the
   * output IS the end of the override — so Dungeon exit only has to restore
   * zone music, with force=true since currentMusicZone was never touched
   * while the override was up (the same contract the maze follows).
   * @param {string} path - DUNGEON_MUSIC path (no BASE_URL prefix)
   * @param {string} base - BASE_URL prefix
   * @returns {boolean} True if a swap was started
   */
  switchToDungeonTrack(path, base) {
    if (!this.isZoneMusicActive() || this.dungeonTrack === path) return false;
    this.dungeonTrack = path;
    const url = `${base}${path}`;
    this.switchMusic(url, url).then(() => this.setLayer2Enabled(false));
    return true;
  }

  /**
   * Switch to a zone's dedicated REST track, if one exists, letting the
   * currently playing EXPLORE track finish its 2-bar segment before cutting
   * over (via switchMusicOnTwoBarLine). No-ops (leaving the current EXPLORE
   * buffers with layer 2 muted as the fallback) when the zone has no REST
   * track — see REST_MUSIC_PATHS. Layer 2 muting is left to the caller's
   * existing setLayer2Enabled(false) (enterRestState), which — called
   * synchronously right after this, while the swap is still decoding — is
   * recorded and lands on the swap itself (see _deferLayer2ToSwap).
   * @param {string} zone - 'green' | 'cyan' | 'red'
   * @param {string} base - BASE_URL prefix
   */
  switchRestMusic(zone, base) {
    if (this.mode !== 'dual') return;
    const restPath = this.getRestMusicPath(zone);
    if (!restPath || (this.inRestMode && this.currentMusicZone === zone)) return;
    this.inRestMode = true;
    this.currentMusicZone = zone;
    this.switchMusicOnTwoBarLine(`${base}${restPath}`, `${base}${restPath}`);
  }

  /**
   * REST entry while a sequential zone (red/yellow) owns the output — the
   * 'zoneSequence' counterpart of switchRestMusic. A zone with a dedicated
   * REST track swaps to it (bug #257: yellow's sequence used to keep playing
   * in the hub) on the sequence's next 2-bar line, the same hand-over the
   * dual-layer zones get (a stopped sequence has no line to wait for, so the
   * swap then starts at once). A zone without one keeps its sequence, the
   * same EXPLORE carryover dual zones get — but a death arrives here after
   * stop() killed the sequence source, so it restarts. Left dead, REST stays silent, and so
   * does the walk back into the zone: switchZoneMusic skips a zone that
   * currentMusicZone says is already playing.
   * @param {string} base - BASE_URL prefix
   */
  restFromZoneSequence(base) {
    if (this.mode !== 'zoneSequence') return;
    const zone = this.currentMusicZone;
    const restPath = this.getRestMusicPath(zone);
    if (restPath) {
      this.inRestMode = true;
      const url = `${base}${restPath}`;
      // mode → 'dual' when the swap lands
      this.switchMusicOnTwoBarLine(url, url).then(() => this.setLayer2Enabled(false));
    } else if (!this.zoneSequenceSource) {
      this.switchToZoneSequence(zone);
    }
  }

  /**
   * Set master volume
   * @param {number} volume - Volume 0.0 to 1.0
   */
  setVolume(volume) {
    this.masterVolume = Math.max(0, Math.min(1, volume));

    if (this.mode === 'single' && this.singleGain) {
      this.singleGain.gain.value = this.masterVolume;
    } else if (this.mode === 'dual') {
      if (this.layer1Gain) this.layer1Gain.gain.value = this.masterVolume;
      if (this.layer2Gain && !this.layer2Muted) this.layer2Gain.gain.value = this.masterVolume;
    }
  }

  /**
   * Get current master volume
   * @returns {number} Volume level 0.0 to 1.0
   */
  getVolume() {
    return this.masterVolume;
  }

  /**
   * Set up listener to start music on first user interaction
   */
  setupAutoplayUnblock() {
    if (this.userInteractionListener) return;

    this.userInteractionListener = () => {
      if (!this.autoplayBlocked) return;

      if (this.audioContext) {
        this.audioContext.resume().then(() => {
          if (!this.isPlaying) {
            if (this.mode === 'single') this.playSingleTrack();
            else if (this.mode === 'dual') this.startDualSources();
          }
          this.removeAutoplayUnblock();
        }).catch(err => {
          console.error('[Audio] Failed to resume after user interaction:', err);
        });
      }
    };

    document.addEventListener('keydown', this.userInteractionListener, { once: true });
    document.addEventListener('click', this.userInteractionListener, { once: true });
  }

  /**
   * Remove autoplay unblock listeners
   */
  removeAutoplayUnblock() {
    if (this.userInteractionListener) {
      document.removeEventListener('keydown', this.userInteractionListener);
      document.removeEventListener('click', this.userInteractionListener);
      this.userInteractionListener = null;
    }
  }

  /**
   * Check if music is currently playing
   * @returns {boolean}
   */
  isCurrentlyPlaying() {
    return this.isPlaying;
  }

  /**
   * Load the full gameplay SFX set. Idempotent — subsequent calls are no-ops
   * so REST entry and arcade-demo entry can both call this without re-fetching.
   * Requires an AudioContext (created by loadSingleTrack or loadMusic).
   * @param {string} base - BASE_URL prefix
   */
  loadGameplaySFX(base) {
    if (!this.audioContext || this.gameplaySFXLoaded) return;
    this.gameplaySFXLoaded = true;
    this.loadSFX('aggro', `${base}assets/audio/sfx-aggro.mp3`);
    this.loadSFX('destroy', `${base}assets/audio/sfx-destroy.mp3`);
    this.loadSFX('roll', `${base}assets/audio/sfx-roll.mp3`);
    this.loadSFX('attack_blade', `${base}assets/audio/sfx-attack-blade.mp3`);
    this.loadSFX('attack_whip', `${base}assets/audio/sfx-attack-whip.mp3`);
    this.loadSFX('charge_bow', `${base}assets/audio/sfx-charge-bow.mp3`);
    this.loadSFX('wand_charge', `${base}assets/audio/sfx-wand-charge.wav`);
    this.loadSFX('player_death', `${base}assets/audio/sfx-player-death.mp3`);
    this.loadSFX('craft_cycle', `${base}assets/audio/sfx-craft-cycle.wav`);
    this.loadSFX('craft', `${base}assets/audio/sfx-craft.wav`);
    this.loadSFX('hit', `${base}assets/audio/sfx-hit.wav`);                // maze walls, traps and ghosts
    this.loadSFX('water_zap', [`${base}assets/audio/sfx-water-zap-1.wav`, `${base}assets/audio/sfx-water-zap-2.wav`]);    // current runs through water
    this.loadSFX('pickup', [`${base}assets/audio/sfx-pickup-1.wav`, `${base}assets/audio/sfx-pickup-2.wav`]);             // crafting menu, Alchemy, camp, Fountain, Pearl, fairy
    this.loadSFX('thunder', [`${base}assets/audio/sfx-thunder-1.wav`, `${base}assets/audio/sfx-thunder-2.wav`]);  // a strike lands (LightningStrikeSystem)
    this.loadSFX('mag_reload', `${base}assets/audio/sfx-mag-reload.mp3`);
    this.loadSFX('energy_charge', `${base}assets/audio/sfx-energy-charge.wav`);
    this.loadSFX('enemy_hit', [`${base}assets/audio/sfx-enemy-hit-1.wav`, `${base}assets/audio/sfx-enemy-hit-2.wav`]);
    this.loadSFX('goo_hit', `${base}assets/audio/sfx-goo-hit.wav`);
    this.loadSFX('goo_death_1', `${base}assets/audio/sfx-goo-death-1.mp3`);
    this.loadSFX('goo_death_2', `${base}assets/audio/sfx-goo-death-2.mp3`);
    this.loadSFX('ghost_spawn', `${base}assets/audio/sfx-ghost-spawn.wav`);
    this.loadSFX('frog', `${base}assets/audio/sfx-frog.wav`);
    this.loadSFX('parry', `${base}assets/audio/sfx-parry.wav`);  // any parry catching a blow (ParryMechanic.playParrySound)
    this.loadSFX('parry_frozen_duelist', `${base}assets/audio/sfx-parry-frozen-duelist.wav`);
    this.loadSFX('parry_mirror_imp', `${base}assets/audio/sfx-parry-mirror-imp.wav`);  // its shield turning a shot back (ReflectShieldMechanic)
    this.loadSFX('hut_lower', `${base}assets/audio/sfx-hut-lower.wav`);
    this.loadSFX('polymorph', `${base}assets/audio/sfx-polymorph.wav`);
    this.loadSFX('wave_1', `${base}assets/audio/sfx-wave-01.wav`);
    this.loadSFX('wave_2', `${base}assets/audio/sfx-wave-03.wav`);
    this.loadSFX('wave_3', `${base}assets/audio/sfx-wave-05.wav`);
    this.loadSFX('shore_wave', [`${base}assets/audio/sfx-shore-wave-1.wav`, `${base}assets/audio/sfx-shore-wave-2.wav`, `${base}assets/audio/sfx-shore-wave-3.wav`]);  // taken in turn with wave_1..3 (OceanSystem)
    this.loadSFX('wave_recede', `${base}assets/audio/sfx-wave-recede.wav`);  // the sea draws back (oceanTide.js, oceanLowTide.js)
    this.loadSFX('weapon_pickup', `${base}assets/audio/sfx-weapon-pickup.wav`);
    this.loadSFX('boss_defeat', `${base}assets/audio/sfx-boss-defeat.wav`);
    this.loadSFX('coin_plink', `${base}assets/audio/sfx-coin-plink.wav`);
    this.loadSFX('ricochet', [`${base}assets/audio/sfx-ricochet-1.wav`, `${base}assets/audio/sfx-ricochet-2.wav`, `${base}assets/audio/sfx-ricochet-3.wav`]);
    this.loadSFX('lightning', `${base}assets/audio/sfx-lightning.wav`);
    this.loadSFX('chest_open', `${base}assets/audio/sfx-chest-open.wav`);
    this.loadSFX('crow_takeoff_1', `${base}assets/audio/sfx-crow-1.wav`);
    this.loadSFX('crow_takeoff_2', `${base}assets/audio/sfx-crow-2.wav`);
    this.loadSFX('magic_death', `${base}assets/audio/sfx-magic-death.wav`);
    this.loadSFX('ingredient_pickup', `${base}assets/audio/sfx-ingredient-pickup.wav`);
    this.loadSFX('coin_pickup', `${base}assets/audio/sfx-coin-pickup.wav`);
    this.loadSFX('fairy_pickup', `${base}assets/audio/sfx-fairy-pickup.wav`);
    this.loadSFX('fairy_transform', `${base}assets/audio/sfx-fairy-transform.wav`);
    this.loadSFX('slime_jump', `${base}assets/audio/sfx-slime-jump.wav`);
    this.loadSFX('crow_drop', `${base}assets/audio/sfx-crow-drop.wav`);
    this.loadSFX('crow_attack_1', `${base}assets/audio/sfx-crow-attack-1.wav`);
    this.loadSFX('crow_attack_2', `${base}assets/audio/sfx-crow-attack-2.wav`);
    this.loadSFX('crow_attack_3', `${base}assets/audio/sfx-crow-attack-3.wav`);
    this.loadSFX('goo_split', `${base}assets/audio/sfx-goo-split.wav`);
    this.loadSFX('goo_reabsorb', `${base}assets/audio/sfx-goo-reabsorb.wav`);
    this.loadSFX('beast_hit', `${base}assets/audio/sfx-beast-hit.wav`);
    this.loadSFX('goblin_aggro', `${base}assets/audio/sfx-goblin-aggro.wav`);
    this.loadSFX('slot_swap', `${base}assets/audio/sfx-slot-swap.wav`);
    this.loadSFX('magic_hit', `${base}assets/audio/sfx-magic-hit.wav`);
    this.loadSFX('bomb_ripen', `${base}assets/audio/sfx-bomb-ripen.wav`);
    // Gray zone.
    this.loadSFX('mist_take', [`${base}assets/audio/sfx-mist-take-1.wav`, `${base}assets/audio/sfx-mist-take-2.wav`]);   // depth-10 mist-out sequence
    this.loadSFX('jeweler_drink', `${base}assets/audio/sfx-jeweler-drink.wav`); // the parched Jeweler drinks the water given
    this.loadSFX('zenith_gather', `${base}assets/audio/sfx-zenith-gather.wav`); // the Zenith Gathering's five motes set off for the center
    this.loadSFX('bone_rise', [`${base}assets/audio/sfx-bone-rise-1.wav`, `${base}assets/audio/sfx-bone-rise-2.wav`]);   // Risen reassembling from its bone pile
    this.loadSFX('chained_step', null);  // the Chained's weighted step lands
    this.loadSFX('chained_swing', null); // the Chained's arm comes round
    this.loadSFX('chain_break', null);   // one of the Chained's chains breaks (TheChainedSystem)
    this.loadSFX('attuned_break', null); // the Chained breaks the Attuned apart overhead
    // P-room puzzles + key items. A null path is a placeholder: playSFX no-ops on it.
    this.loadSFX('puzzle_pulse', [`${base}assets/audio/sfx-puzzle-pulse-1.wav`, `${base}assets/audio/sfx-puzzle-pulse-2.wav`]);  // correct listening-stone strike
    this.loadSFX('puzzle_fizzle', null); // wrong stone — sequence reset
    this.loadSFX('maze_flood_panel', `${base}assets/audio/sfx-maze-flood-panel.wav`); // a Flood Panel fires (MazeTrapSystem)
    this.loadSFX('maze_rat_nest', [`${base}assets/audio/sfx-maze-rat-nest-1.wav`, `${base}assets/audio/sfx-maze-rat-nest-2.wav`]);    // a Rat Nest releases its brood (MazeTrapSystem)
    this.loadSFX('puzzle_solve', [`${base}assets/audio/sfx-puzzle-solve-1.wav`, `${base}assets/audio/sfx-puzzle-solve-2.wav`]);  // puzzle solved, spirit rises
    this.loadSFX('barricade_lift', [`${base}assets/audio/sfx-barricade-lift-1.wav`, `${base}assets/audio/sfx-barricade-lift-2.wav`]); // a trigger Barricade's plug gives way
    this.loadSFX('plank_place', null);   // Platform plank laid over deep water
    // AoE melee held windup (Item.holdsWindup).
    this.loadSFX('melee_charge', [`${base}assets/audio/sfx-melee-charge-1.wav`, `${base}assets/audio/sfx-melee-charge-2.wav`]);
    this.loadSFX('sword_draw', null);    // § drawn from the islet stone
    this.loadSFX('cavern_reveal', [`${base}assets/audio/sfx-cavern-reveal-1.wav`, `${base}assets/audio/sfx-cavern-reveal-2.wav`]); // a bomb opens a Bombable Rock onto a Cavern door
    this.loadSFX('cage_slam', `${base}assets/audio/sfx-cage-slam.wav`);  // a Captive's cage lands (Cage Drop)
    this.loadSFX('tidal_wave_crash', [`${base}assets/audio/sfx-tidal-wave-crash-1.wav`, `${base}assets/audio/sfx-tidal-wave-crash-2.wav`, `${base}assets/audio/sfx-tidal-wave-crash-3.wav`, `${base}assets/audio/sfx-tidal-wave-crash-4.wav`]);  // the red Ocean's Tidal Wave hits the west wall (oceanTide.js)
    this.loadSFX('crusher_slam', [`${base}assets/audio/sfx-crusher-slam-1.wav`, `${base}assets/audio/sfx-crusher-slam-2.wav`]);  // a Crusher Lane's jaws close (dungeonCrusherLanes.js)
    this.loadSFX('divider_shatter', [`${base}assets/audio/sfx-divider-shatter-1.wav`, `${base}assets/audio/sfx-divider-shatter-2.wav`]);  // the Graveyard Divider breaks as REST gives way
    this.loadSFX('cage_rattle', null);   // the player struggles against the bars (BreakoutSystem)
    this.loadSFX('cage_break', `${base}assets/audio/sfx-cage-break.wav`);  // a Captive's cage is broken apart
    // Hoardmaw (green dungeon boss).
    this.loadSFX('boss_roar', [`${base}assets/audio/sfx-boss-roar-1.wav`, `${base}assets/audio/sfx-boss-roar-2.wav`]);       // ambush wake / phase-3 pile heaved back out
    this.loadSFX('boss_slam', [`${base}assets/audio/sfx-boss-slam-1.wav`, `${base}assets/audio/sfx-boss-slam-2.wav`]);       // lid slam impact, ambush snap, swallow spit
    this.loadSFX('boss_breath', [`${base}assets/audio/sfx-boss-breath-1.wav`, `${base}assets/audio/sfx-boss-breath-2.wav`]);     // Gold Breath curse lands (phase-2 entry)
    this.loadSFX('boss_hit', [`${base}assets/audio/sfx-boss-hit-1.wav`, `${base}assets/audio/sfx-boss-hit-2.wav`]);        // bribe refused / pile struck home
    this.loadSFX('armor_break', [`${base}assets/audio/sfx-armor-break-1.wav`, `${base}assets/audio/sfx-armor-break-2.wav`]);     // coin scale chipped loose, or re-absorbed
    this.loadSFX('armor_splinter', `${base}assets/audio/sfx-armor-splinter.wav`);  // Bone armor Splinters on a melee hit
    this.loadSFX('scale_ricochet', [`${base}assets/audio/sfx-scale-ricochet-1.wav`, `${base}assets/audio/sfx-scale-ricochet-2.wav`]);  // a hit the armor turned away; grab broken
    // Storm Eye (yellow zone Boss). Templates: tools/sfx-editor/templates/candidates/storm/.
    this.loadSFX('storm_eye_mood_cyclone', `${base}assets/audio/sfx-storm-eye-mood-cyclone.wav`);  // windup: one intake per Storm Form, so the ear can name what is coming
    this.loadSFX('storm_eye_mood_gale', `${base}assets/audio/sfx-storm-eye-mood-gale.wav`);
    this.loadSFX('storm_eye_mood_thundercloud', `${base}assets/audio/sfx-storm-eye-mood-thundercloud.wav`);
    this.loadSFX('storm_eye_mood_blackHole', `${base}assets/audio/sfx-storm-eye-mood-black-hole.wav`);
    this.loadSFX('storm_eye_channel', `${base}assets/audio/sfx-storm-eye-channel.wav`);  // attack fires: the eye turns ⛭
    this.loadSFX('storm_eye_calm', [`${base}assets/audio/sfx-storm-eye-calm-1.wav`, `${base}assets/audio/sfx-storm-eye-calm-2.wav`]);  // the wind dies — the opening
    this.loadSFX('storm_eye_phase', `${base}assets/audio/sfx-storm-eye-phase.wav`);  // Boss Phase escalation
    this.loadSFX('storm_eye_hit', [`${base}assets/audio/sfx-storm-eye-hit-1.wav`, `${base}assets/audio/sfx-storm-eye-hit-2.wav`]);  // struck during the calm
    this.loadSFX('storm_eye_ward', `${base}assets/audio/sfx-storm-eye-ward.wav`);  // struck outside the calm: nothing
    this.loadSFX('storm_eye_strip', `${base}assets/audio/sfx-storm-eye-strip.wav`);  // Cyclone core tears the gear loose
    this.loadSFX('storm_eye_catch', `${base}assets/audio/sfx-storm-eye-catch.wav`);  // Black Hole core catch + fling
    this.loadSFX('storm_wind_cyclone', `${base}assets/audio/sfx-storm-wind-cyclone.wav`);  // the wind itself, one turn at a time (WindFieldSystem)
    this.loadSFX('storm_wind_gale', `${base}assets/audio/sfx-storm-wind-gale.wav`);
    this.loadSFX('storm_wind_thundercloud', `${base}assets/audio/sfx-storm-wind-thundercloud.wav`);
    this.loadSFX('storm_wind_blackHole', `${base}assets/audio/sfx-storm-wind-black-hole.wav`);
    this.loadSFX('spike_ball_spit', `${base}assets/audio/sfx-spike-ball-spit.wav`);  // the Gale's last shot leaves the eye
    this.loadSFX('spike_ball_knock', [`${base}assets/audio/sfx-spike-ball-knock-1.wav`, `${base}assets/audio/sfx-spike-ball-knock-2.wav`]);  // struck by a melee blow
    this.loadSFX('spike_ball_land', [`${base}assets/audio/sfx-spike-ball-land-1.wav`, `${base}assets/audio/sfx-spike-ball-land-2.wav`]);  // iron bouncing on the floor
    this.loadSFX('spike_ball_charge', `${base}assets/audio/sfx-spike-ball-charge.wav`);  // current takes hold of it
    this.loadSFX('spike_ball_boss_hit', `${base}assets/audio/sfx-spike-ball-boss-hit.wav`);  // knocked into the eye, storm broken
    // Elemental projectiles in flight (ProjectileSoundSystem).
    this.loadSFX('ice_tinkle', `${base}assets/audio/sfx-ice-tinkle.wav`);  // one shot in the air
    this.loadSFX('ice_tinkle_many', `${base}assets/audio/sfx-ice-tinkle-many.wav`);  // more than one
    // The other zone Bosses (BossSoundSystem).
    this.loadSFX('goo_dragon_burst', `${base}assets/audio/sfx-goo-dragon-burst.wav`);  // Goo Dragon: a fan of shots
    this.loadSFX('goo_dragon_spray', [`${base}assets/audio/sfx-goo-dragon-spray-1.wav`, `${base}assets/audio/sfx-goo-dragon-spray-2.wav`]);  // three goo blobs
    this.loadSFX('goo_head_lunge', `${base}assets/audio/sfx-goo-head-lunge.wav`);  // a side head lunges
    this.loadSFX('goo_head_grab', [`${base}assets/audio/sfx-goo-head-grab-1.wav`, `${base}assets/audio/sfx-goo-head-grab-2.wav`]);  // and catches the player
    this.loadSFX('goo_head_free', `${base}assets/audio/sfx-goo-head-free.wav`);  // a head tears loose: one roar each
    this.loadSFX('goo_head_spit', [`${base}assets/audio/sfx-goo-head-spit-1.wav`, `${base}assets/audio/sfx-goo-head-spit-2.wav`]);  // a loose head spits
    this.loadSFX('ancient_shell_roll', `${base}assets/audio/sfx-ancient-shell-roll.wav`);  // Ancient Shell: one turn, played again for as long as it rolls
    this.loadSFX('ancient_shell_bounce', [`${base}assets/audio/sfx-ancient-shell-bounce-1.wav`, `${base}assets/audio/sfx-ancient-shell-bounce-2.wav`, `${base}assets/audio/sfx-ancient-shell-bounce-3.wav`]);  // it strikes a wall
    this.loadSFX('ancient_shell_head', [`${base}assets/audio/sfx-ancient-shell-head-1.wav`, `${base}assets/audio/sfx-ancient-shell-head-2.wav`]);  // the head comes out and draws breath
    this.loadSFX('ancient_shell_flame', `${base}assets/audio/sfx-ancient-shell-flame.wav`);  // one gust, played again for as long as the flame runs
    this.loadSFX('ancient_shell_flip', `${base}assets/audio/sfx-ancient-shell-flip.wav`);  // thrown onto its back: Boss Phase 2
    this.loadSFX('frosted_maw_surface', `${base}assets/audio/sfx-frosted-maw-surface.wav`);  // Frosted Maw: up out of open water
    this.loadSFX('frosted_maw_freeze_over', `${base}assets/audio/sfx-frosted-maw-freeze-over.wav`);  // the slam that turns the lake to ice
    this.loadSFX('frosted_maw_breach_warning', `${base}assets/audio/sfx-frosted-maw-breach-warning.wav`);  // held under the ice, as long as the telegraph
    this.loadSFX('frosted_maw_breach', [`${base}assets/audio/sfx-frosted-maw-breach-1.wav`, `${base}assets/audio/sfx-frosted-maw-breach-2.wav`, `${base}assets/audio/sfx-frosted-maw-breach-3.wav`, `${base}assets/audio/sfx-frosted-maw-breach-4.wav`]);  // up through the ice
    this.loadSFX('frosted_maw_ice_shot', [`${base}assets/audio/sfx-frosted-maw-ice-shot-1.wav`, `${base}assets/audio/sfx-frosted-maw-ice-shot-2.wav`]);  // one shot of the ice stream
    this.loadSFX('frosted_maw_leap', `${base}assets/audio/sfx-frosted-maw-leap.wav`);  // up out of the water, down on its hammer
    this.loadSFX('frosted_maw_hammer', `${base}assets/audio/sfx-frosted-maw-hammer.wav`);  // the hammer lands and its wave crosses the lake
    // Dungeon keys.
    this.loadSFX('dungeon_key_pickup', `${base}assets/audio/sfx-dungeon-key-pickup.wav`); // Simple Key or Skull Key taken
    this.loadSFX('dungeon_key_use', `${base}assets/audio/sfx-dungeon-key-use.wav`);    // Key consumed at the Vault door
    // Vault Key (green zone) — held, not equipped (same "held, not equipped"
    // pattern as the dungeon key above; see InteractionSystem.canUnlockVault).
    this.loadSFX('vault_key_pickup', [`${base}assets/audio/sfx-vault-key-pickup-1.wav`, `${base}assets/audio/sfx-vault-key-pickup-2.wav`]);   // Key-dropping object destroyed
    this.loadSFX('vault_key_use', [`${base}assets/audio/sfx-vault-key-use-1.wav`, `${base}assets/audio/sfx-vault-key-use-2.wav`]);      // Key consumed unlocking the vault door
    // Per-zone Vault unlock, non-key methods (K room retired 2026-09-20 —
    // see RoomGenerator's VAULT_UNLOCK_BY_ZONE).
    this.loadSFX('vault_wall_break', [`${base}assets/audio/sfx-vault-wall-break-1.wav`, `${base}assets/audio/sfx-vault-wall-break-2.wav`]);   // Red zone: boulder/bomb/roll breaks the wall
    this.loadSFX('cave_in', `${base}assets/audio/sfx-cave-in.wav`);            // The red U room's roof comes down (CaveInSystem._collapse)
    this.loadSFX('rock_explode', `${base}assets/audio/sfx-rock-explode.wav`);       // Rolling rock runs into another rock (BoulderSystem._burst)
    this.loadSFX('vault_switch', `${base}assets/audio/sfx-vault-switch.wav`);       // Cyan zone: buried switch activated
    this.loadSFX('compass_beep', `${base}assets/audio/sfx-compass-beep.wav`);       // Compass ping (item present on floor)
    this.loadSFX('pyramid_fill', [`${base}assets/audio/sfx-pyramid-fill-1.wav`, `${base}assets/audio/sfx-pyramid-fill-2.wav`, `${base}assets/audio/sfx-pyramid-fill-3.wav`]);       // Legend of Three slot filled
    this.loadSFX('pyramid_solve', [`${base}assets/audio/sfx-pyramid-solve-1.wav`, `${base}assets/audio/sfx-pyramid-solve-2.wav`]);      // All 3 slots filled
    // Shop. Purchase-confirm reuses 'coin_plink'.
    this.loadSFX('shop_error', `${base}assets/audio/sfx-shop-error.wav`);         // barter toggle rejected (can't afford/don't own)
    this.loadSFX('attuned_phrase', [`${base}assets/audio/sfx-attuned-phrase-1.wav`, `${base}assets/audio/sfx-attuned-phrase-2.wav`]);     // the Attuned plays a phrase to an enemy (AttunedSystem)
    this.loadSFX('chi_buzz', `${base}assets/audio/sfx-chi-buzz.wav`);           // proximity buzz — hidden χ in the X room
    // The player: hurt, and a harmful status landing (PlayerSoundSystem).
    this.loadSFX('player_hurt', [`${base}assets/audio/sfx-player-hurt-1.wav`, `${base}assets/audio/sfx-player-hurt-2.wav`]);
    this.loadSFX('status_taken', [`${base}assets/audio/sfx-status-taken-1.wav`, `${base}assets/audio/sfx-status-taken-2.wav`]);
    // Weapons (weaponSounds.js). The magical lash plays under the element a whip carries.
    this.loadSFX('gun_single', [`${base}assets/audio/sfx-gun-single-1.wav`, `${base}assets/audio/sfx-gun-single-2.wav`]);
    this.loadSFX('gun_spread', `${base}assets/audio/sfx-gun-spread.wav`);
    this.loadSFX('bow_release', [`${base}assets/audio/sfx-bow-release-1.wav`, `${base}assets/audio/sfx-bow-release-2.wav`]);
    this.loadSFX('whip_magic', `${base}assets/audio/sfx-whip-magic.wav`);
    this.loadSFX('whip_fire', `${base}assets/audio/sfx-whip-fire.wav`);
    this.loadSFX('whip_ice', `${base}assets/audio/sfx-whip-ice.wav`);
    this.loadSFX('whip_poison', `${base}assets/audio/sfx-whip-poison.wav`);
    this.loadSFX('whip_lightning', [`${base}assets/audio/sfx-whip-lightning-1.wav`, `${base}assets/audio/sfx-whip-lightning-2.wav`]);
    this.loadSFX('catch_fire', [`${base}assets/audio/sfx-catch-fire-1.wav`, `${base}assets/audio/sfx-catch-fire-2.wav`, `${base}assets/audio/sfx-catch-fire-3.wav`, `${base}assets/audio/sfx-catch-fire-4.wav`, `${base}assets/audio/sfx-catch-fire-5.wav`]);  // a room object catches fire (FireSystem)
    this.loadSFX('enemy_escape', `${base}assets/audio/sfx-enemy-escape.wav`);  // an enemy leaves by an open exit (EnemyUpdateSystem)
    // Enemy deaths (`sfx.death` in enemies.js) and hits (hitSound.js). The
    // numbered ones can serve several enemies; the named ones belong to one.
    // tools/sfx-editor/pair-hits.mjs cuts some of the hits out of their deaths.
    for (const n of [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17, 18, 19, 20, 21, 22, 23, 24, 25]) {
      this.loadSFX(`death_${n}`, `${base}assets/audio/sfx-death-${n}.wav`);
    }
    this.loadSFX('death_phalanx', [`${base}assets/audio/sfx-death-12.wav`, `${base}assets/audio/sfx-death-21.wav`]);
    for (const name of ['maze_rat', 'rockwarden', 'ice_golem', 'betrayed_traveler', 'fairy', 'skeleton', 'risen', 'gravejumper', 'necromancer', 'looter', 'voltaic_golem', 'storm_caller', 'mourner', 'barrow_tyrant', 'hag', 'mirror_imp', 'sniper', 'goblin_brute', 'wizard', 'frozen_duelist', 'ice_wraith', 'steam_specter', 'sea_snake']) {
      this.loadSFX(`death_${name}`, `${base}assets/audio/sfx-death-${name.replaceAll('_', '-')}.wav`);
    }
    for (const name of [4, 5, 6, 8, 9, 10, 11, 14, 15, 17, 18, 19, 21, 22, 23, 25, 'humanoid', 'maze_rat', 'rockwarden', 'ice_golem', 'risen', 'gravejumper', 'voltaic_golem', 'mourner', 'barrow_tyrant', 'mirror_imp', 'sea_snake']) {
      const file = `${base}assets/audio/sfx-hit-${String(name).replaceAll('_', '-')}`;
      this.loadSFX(`hit_${name}`, [`${file}-1.wav`, `${file}-2.wav`]);
    }
    this.loadSFX('hit_24', `${base}assets/audio/sfx-hit-24-1.wav`);
    for (const name of ['betrayed_traveler', 'fairy', 'skeleton', 'ice_wraith', 'steam_specter']) {
      this.loadSFX(`hit_${name}`, `${base}assets/audio/sfx-hit-${name.replaceAll('_', '-')}.wav`);
    }
    // A corpse that shakes and then bursts: its death as the shake begins, then the burst.
    this.loadSFX('death_rattle', `${base}assets/audio/sfx-death-rattle.wav`);  // Rockwarden and Ice Golem, whose own sound is the burst
    this.loadSFX('death_burst', [`${base}assets/audio/sfx-death-burst-1.wav`, `${base}assets/audio/sfx-death-burst-2.wav`]);  // the ring of projectiles (DeathExplosion.js)
    this.loadSFX('miniboss_fanfare', [`${base}assets/audio/sfx-miniboss-fanfare-1.wav`, `${base}assets/audio/sfx-miniboss-fanfare-2.wav`]);  // a miniboss room is cleared (ExitSystem)
    // Enemies: a melee windup or charge begins (windupSound.js); a tongue shoots out.
    this.loadSFX('enemy_windup', [`${base}assets/audio/sfx-enemy-windup-1.wav`, `${base}assets/audio/sfx-enemy-windup-2.wav`, `${base}assets/audio/sfx-enemy-windup-3.wav`]);
    this.loadSFX('punch_swing', [`${base}assets/audio/sfx-punch-swing-1.wav`, `${base}assets/audio/sfx-punch-swing-2.wav`]);  // combatSounds.js, down to heal
    this.loadSFX('punch_hit', [`${base}assets/audio/sfx-punch-hit-1.wav`, `${base}assets/audio/sfx-punch-hit-2.wav`]);
    this.loadSFX('hit_blocked', `${base}assets/audio/sfx-hit-blocked.wav`);
    this.loadSFX('shot_wall', `${base}assets/audio/sfx-shot-wall.wav`);
    this.loadSFX('tree_chop', `${base}assets/audio/sfx-tree-chop.wav`);
    this.loadSFX('rock_mine', [`${base}assets/audio/sfx-rock-mine-1.wav`, `${base}assets/audio/sfx-rock-mine-2.wav`]);
    this.loadSFX('grass_cut', `${base}assets/audio/sfx-grass-cut.wav`);
    this.loadSFX('crystal_break', `${base}assets/audio/sfx-crystal-break.wav`);
    this.loadSFX('heal', `${base}assets/audio/sfx-heal.wav`);  // a passive gives HP back in one go
    this.loadSFX('heal_tick', [`${base}assets/audio/sfx-heal-tick-1.wav`, `${base}assets/audio/sfx-heal-tick-2.wav`]);  // and bit by bit
    this.loadSFX('wood_break', `${base}assets/audio/sfx-wood-break.wav`);  // a Crate or Barrel
    this.loadSFX('spear_thrust', [`${base}assets/audio/sfx-spear-thrust-1.wav`, `${base}assets/audio/sfx-spear-thrust-2.wav`]);  // weaponSounds.js, with axe_swing
    this.loadSFX('axe_swing', `${base}assets/audio/sfx-axe-swing.wav`);
    this.loadSFX('hammer_impact', `${base}assets/audio/sfx-hammer-impact.wav`);  // the charged blow only (MagicSystem)
    this.loadSFX('hammer_swing', [`${base}assets/audio/sfx-hammer-swing-1.wav`, `${base}assets/audio/sfx-hammer-swing-2.wav`]);  // weaponSounds.js
    this.loadSFX('enemy_strike', [`${base}assets/audio/sfx-enemy-strike-1.wav`, `${base}assets/audio/sfx-enemy-strike-2.wav`]);  // windupSound.js, with charge_wall
    this.loadSFX('charge_wall', `${base}assets/audio/sfx-charge-wall.wav`);
    this.loadSFX('thief_steal', [`${base}assets/audio/sfx-thief-steal-1.wav`, `${base}assets/audio/sfx-thief-steal-2.wav`]);  // ThiefMechanic
    this.loadSFX('low_hp', `${base}assets/audio/sfx-low-hp.wav`);  // PlayerSoundSystem
    this.loadSFX('mana_empty', `${base}assets/audio/sfx-mana-empty.wav`);  // a gem wand without the mana for it (MagicSystem)
    this.loadSFX('tongue', [`${base}assets/audio/sfx-tongue-1.wav`, `${base}assets/audio/sfx-tongue-2.wav`]);  // an enemy's, or the player's as a frog
    // World.
    this.loadSFX('room_exit', `${base}assets/audio/sfx-room-exit.wav`);  // Game.animateExitWarp
    this.loadSFX('rusalka_appear', `${base}assets/audio/sfx-rusalka-appear.wav`);  // (FishingSystem.spawnRusalkaAt)
    this.loadSFX('charon_toll', `${base}assets/audio/sfx-charon-toll.wav`);  // each ingredient Charon takes (CharonSystem)
    this.loadSFX('character_join', `${base}assets/audio/sfx-character-join.wav`);  // a freed Captive joins (CaptiveSystem)
    this.loadSFX('bomb_blast', `${base}assets/audio/sfx-bomb-blast.wav`);
    this.loadSFX('exits_unlock', [`${base}assets/audio/sfx-exits-unlock-1.wav`, `${base}assets/audio/sfx-exits-unlock-2.wav`, `${base}assets/audio/sfx-exits-unlock-3.wav`]);
    this.loadSFX('fish_cast', [`${base}assets/audio/sfx-fish-cast-1.wav`, `${base}assets/audio/sfx-fish-cast-2.wav`, `${base}assets/audio/sfx-fish-cast-3.wav`]);
    this.loadSFX('fish_bite', `${base}assets/audio/sfx-fish-bite.wav`);
    this.loadSFX('spell_cast', [`${base}assets/audio/sfx-spell-cast-1.wav`, `${base}assets/audio/sfx-spell-cast-2.wav`]);
    // Consumables (ConsumableTriggerSystem): food, a healing drink, a buff.
    this.loadSFX('eat', [`${base}assets/audio/sfx-eat-1.wav`, `${base}assets/audio/sfx-eat-2.wav`]);
    this.loadSFX('drink_heal', `${base}assets/audio/sfx-drink-heal.wav`);
    this.loadSFX('drink_buff', `${base}assets/audio/sfx-drink-buff.wav`);
    this.loadSFX('bandage', `${base}assets/audio/sfx-bandage.wav`); // wrapping a Bandage
    // Dialogue box and menus.
    this.loadSFX('dialogue_open', `${base}assets/audio/sfx-dialogue-open.wav`);
    this.loadSFX('dialogue_advance', `${base}assets/audio/sfx-dialogue-advance.wav`);
    this.loadSFX('menu_open', [`${base}assets/audio/sfx-menu-open-1.wav`, `${base}assets/audio/sfx-menu-open-2.wav`, `${base}assets/audio/sfx-menu-open-3.wav`, `${base}assets/audio/sfx-menu-open-4.wav`]);
    this.loadSFX('menu_move', [`${base}assets/audio/sfx-menu-move-1.wav`, `${base}assets/audio/sfx-menu-move-2.wav`, `${base}assets/audio/sfx-menu-move-3.wav`, `${base}assets/audio/sfx-menu-move-4.wav`]);
    this.loadSFX('menu_choose', `${base}assets/audio/sfx-menu-choose.wav`);
    this.loadSFX('menu_close', [`${base}assets/audio/sfx-menu-close-1.wav`, `${base}assets/audio/sfx-menu-close-2.wav`, `${base}assets/audio/sfx-menu-close-3.wav`, `${base}assets/audio/sfx-menu-close-4.wav`]);
  }

  /**
   * Load all 6 boss audio tracks (tracks 1–5 + the loop stinger).
   * Must be called after loadMusic() so the AudioContext exists.
   * Fire-and-forget: resolves silently if files are missing.
   * @param {string} base - BASE_URL prefix
   */
  async loadBossTracks(base) {
    if (!this.audioContext) return;
    try {
      const paths = [1, 2, 3, 4, 5].map(n => `${base}assets/audio/boss-${n}.mp3`);
      const [trackDatas, loopData] = await Promise.all([
        Promise.all(paths.map(p => this.fetchAudioBuffer(p))),
        this.fetchAudioBuffer(`${base}assets/audio/boss-loop.mp3`)
      ]);
      this.bossBuffers = await Promise.all(
        trackDatas.map(d => this.audioContext.decodeAudioData(d))
      );
      this.bossLoopBuffer = await this.audioContext.decodeAudioData(loopData);
    } catch (e) {
      console.error('[Audio] Failed to load boss tracks:', e);
    }
  }

  /**
   * Start boss anticipation music: sequential mini-loop of tracks 1→2→1→2→...
   * Stops the current dual-layer playback and enters sequence mode.
   */
  startBossAnticipation() {
    if (!this._bossTracksPlayable()) {
      console.warn('[Audio] Boss tracks not loaded yet');
      return;
    }
    // Stop any red/yellow zoneSequence source — otherwise it keeps playing
    // underneath the boss track since it isn't one of layer1Source/layer2Source (#283).
    this._stopZoneSequenceSource();
    // Cancel any zone/REST track still fetching (e.g. the REST track from a
    // retreat, when the player turns straight back into the gate room) — it
    // would otherwise start its dual sources on top of the boss track.
    ++this._musicLoadId;
    // …and music a scheduled swap left sounding until its line.
    this._cutOutgoingSources();
    // Stop current dual-layer sources
    for (const prop of ['layer1Source', 'layer2Source', 'layer3Source']) {
      if (this[prop]) {
        try { this[prop].stop(); } catch (_) {}
        this[prop].disconnect();
        this[prop] = null;
      }
    }
    this.isPlaying = false;
    this.mode = 'sequence';
    this.bossAnticipationActive = true;
    this.bossSequencePending = false;
    this.bossLoopPending = false;
    this.bossLoopPlaying = false;
    this._startBossTrack(0);
  }

  /**
   * Queue transition from anticipation mini-loop to full 5-track sequence.
   * Transition happens at the next natural track boundary.
   * If not in anticipation mode, starts full sequence immediately.
   */
  scheduleBossSequence() {
    if (this.bossAnticipationActive) {
      this.bossSequencePending = true;
    } else {
      // startBossSequence, not _beginFullBossSequence: with no anticipation
      // running we may still be in 'dual'/'zoneSequence' mode, and only
      // startBossSequence stops those sources and enters 'sequence' mode.
      this.startBossSequence();
    }
  }

  /**
   * True when the boss sequence can actually play: boss buffers decoded and
   * the shared layer1Gain output exists (it stays null if loadMusic failed).
   */
  _bossTracksPlayable() {
    return this.bossBuffers.length > 0 && !!this.layer1Gain;
  }

  /**
   * Start the full 5-track boss sequence immediately (direct entry / cheat menu).
   * If already in sequence mode, restarts from track 0.
   */
  startBossSequence() {
    if (!this._bossTracksPlayable()) {
      console.warn('[Audio] Boss tracks or music output not ready — keeping zone music');
      return;
    }
    if (this.mode === 'sequence') {
      this._beginFullBossSequence();
    } else {
      // Stop any red/yellow zoneSequence source and cancel any in-flight
      // zone/REST track load — same reasoning as startBossAnticipation() above.
      this._stopZoneSequenceSource();
      ++this._musicLoadId;
      this._cutOutgoingSources();
      // Stop dual-layer playback and enter sequence mode
      for (const prop of ['layer1Source', 'layer2Source', 'layer3Source']) {
        if (this[prop]) {
          try { this[prop].stop(); } catch (_) {}
          this[prop].disconnect();
          this[prop] = null;
        }
      }
      this.isPlaying = false;
      this.mode = 'sequence';
      this.bossAnticipationActive = false;
      this.bossSequencePending = false;
      this.bossLoopPending = false;
      this.bossLoopPlaying = false;
      this._startBossTrack(0);
    }
  }

  /**
   * Switch from anticipation mini-loop to full 5-track sequence at track 0.
   */
  _beginFullBossSequence() {
    this.bossAnticipationActive = false;
    this.bossSequencePending = false;
    this._startBossTrack(0);
  }

  /**
   * Play a specific boss track (0-indexed). Sets up onended callback for auto-advance.
   * @param {number} index - Track index (0–4)
   * @param {boolean} continues - True when chained from the previous track's
   *   end (keeps the music clock's bar count running; see _startChainedTrack)
   */
  _startBossTrack(index, continues = false) {
    if (this.bossSequenceSource) {
      this.bossSequenceSource.onended = null;
      try { this.bossSequenceSource.stop(); } catch (_) {}
      this.bossSequenceSource.disconnect();
    }
    this.bossSequenceIndex = index;
    const source = this.audioContext.createBufferSource();
    source.buffer = this.bossBuffers[index];
    source.loop = false;
    source.connect(this.layer1Gain); // reuse existing gain node at masterVolume
    source.onended = () => this._onBossTrackEnded();
    this._startChainedTrack(source, continues);
    this.bossSequenceSource = source;
    this.isPlaying = true;
  }

  /**
   * Called when the current boss track ends. Advances the playlist,
   * handles anticipation→fight transitions, and plays the damage stinger.
   */
  _onBossTrackEnded() {
    if (this.mode !== 'sequence') return;

    // Anticipation → full fight transition (boss room was entered)
    if (this.bossSequencePending) {
      this.bossSequencePending = false;
      this.bossAnticipationActive = false;
      this._startBossTrack(0, true);
      return;
    }

    // Damage stinger (only in full fight mode, not during anticipation)
    if (this.bossLoopPending && !this.bossAnticipationActive) {
      this.bossLoopPending = false;
      this.bossLoopPlaying = true;
      const source = this.audioContext.createBufferSource();
      source.buffer = this.bossLoopBuffer;
      source.loop = false;
      source.connect(this.layer1Gain);
      source.onended = () => {
        this.bossLoopPlaying = false;
        if (this.mode === 'sequence') this._startBossTrack(0, true);
      };
      this._startChainedTrack(source, true);
      this.bossSequenceSource = source;
      return;
    }

    // Normal advancement — mini-loop wraps at 2, full sequence wraps at 5
    const wrapAt = this.bossAnticipationActive ? 2 : this.bossBuffers.length;
    this._startBossTrack((this.bossSequenceIndex + 1) % wrapAt, true);
  }

  /**
   * Signal that the boss took damage. Queues the loop stinger after the current track.
   * Idempotent — multiple rapid hits don't stack additional stingers.
   */
  onBossDamaged() {
    if (this.mode !== 'sequence' || this.bossAnticipationActive) return;
    this.bossLoopPending = true;
  }

  /**
   * Stop all boss music and reset to idle dual mode so normal music handling
   * can take over (e.g., on death or run reset).
   */
  stopBossMusic() {
    if (this.bossSequenceSource) {
      this.bossSequenceSource.onended = null;
      try { this.bossSequenceSource.stop(); } catch (_) {}
      this.bossSequenceSource.disconnect();
      this.bossSequenceSource = null;
    }
    this.bossAnticipationActive = false;
    this.bossSequencePending = false;
    this.bossLoopPending = false;
    this.bossLoopPlaying = false;
    this.bossSequenceIndex = 0;
    if (this.mode === 'sequence') this.mode = 'dual';
    this.isPlaying = false;
  }

  /**
   * Load every sequential zone's tracks (see SEQUENCE_MUSIC) for playback,
   * and green's layer 3 (see LAYER3_MUSIC).
   * Fire-and-forget — a zone whose files are missing is simply left unloaded
   * and falls back to the green dual-layer track via switchToZoneSequence.
   * @param {string} base - BASE_URL prefix
   */
  async loadZoneTracks(base) {
    if (!this.audioContext) return;
    const loadLayer3 = (path, field) => this.fetchAudioBuffer(`${base}${path}`)
      .then(data => this.audioContext.decodeAudioData(data))
      .then(buffer => { this[field] = buffer; })
      .catch(e => console.error(`[Audio] Failed to load ${path}:`, e));
    const layer3 = Promise.all([
      loadLayer3(LAYER3_MUSIC.path, 'layer3Buffer'),
      loadLayer3(LAYER3_MUSIC.intensePath, 'layer3IntenseBuffer')
    ]);
    await Promise.all(Object.entries(SEQUENCE_MUSIC).map(async ([zone, spec]) => {
      try {
        const datas = await Promise.all(
          spec.tracks.map(path => this.fetchAudioBuffer(`${base}${path}`))
        );
        this.zoneSequenceBuffers[zone] = await Promise.all(
          datas.map(d => this.audioContext.decodeAudioData(d))
        );
      } catch (e) {
        console.error(`[Audio] Failed to load ${zone} tracks:`, e);
      }
    }));
    await layer3;
  }

  /**
   * Switch to a zone's sequential music, starting at its first track (A).
   * Stops whatever is currently playing — dual-layer sources or another
   * zone's sequence — and enters mode='zoneSequence'.
   * Requires loadZoneTracks() to have completed and a layer1Gain to exist.
   * @param {string} zone - a key of SEQUENCE_MUSIC
   * @param {boolean} onTwoBarLine - hand over on the playing music's next
   *   2-bar line (the REST → EXPLORE swap, see switchMusicOnTwoBarLine)
   *   instead of cutting it now
   * @returns {boolean} True if the sequence started
   */
  switchToZoneSequence(zone, onTwoBarLine = false) {
    const buffers = this.zoneSequenceBuffers[zone];
    if (!buffers?.length) {
      console.warn(`[Audio] ${zone} tracks not loaded yet`);
      return false;
    }
    if (!this.layer1Gain) return false;

    // Cancel any track still fetching (a REST swap the player walked straight
    // back out of) — it would otherwise land its dual sources over the
    // sequence.
    ++this._musicLoadId;

    // Stop whatever plays now — dual sources, or a sequence already running
    // when crossing between two sequential zones (red ↔ yellow) — on the
    // swap's line, or at once.
    const now = this.audioContext.currentTime;
    const line = onTwoBarLine ? this._swapLineAfter(now) : null;
    const startAt = line === null ? now : Math.max(line, now);
    this._releaseMusicSourcesAt(startAt);

    this.mode = 'zoneSequence';
    this.sequenceZone = zone;
    this.zoneCombatActive = false;
    this._startZoneTrack(0, false, startAt);
    this._swapAt = startAt;
    return true;
  }

  /**
   * Stop sequential playback and revert mode to 'dual' so dual-layer
   * APIs (switchMusic, setLayer2Enabled) can take over again.
   */
  stopZoneSequence() {
    this.stop();
    if (this.mode === 'zoneSequence') this.mode = 'dual';
  }

  /**
   * True while zone music owns playback — dual-layer or sequential, as
   * opposed to the title screen ('single') or a boss fight ('sequence').
   * Callers that swap zone music must check this first.
   */
  isZoneMusicActive() {
    return this.mode === 'dual' || this.mode === 'zoneSequence';
  }

  /**
   * Update the combat-active flag for sequential routing.
   * Takes effect at the end of the currently playing track (sequential music
   * never cuts mid-track); the per-zone calmNext/combatNext tables in
   * SEQUENCE_MUSIC decide where each boundary leads.
   */
  setZoneCombatActive(active) {
    if (this.mode !== 'zoneSequence') return;
    this.zoneCombatActive = !!active;
  }

  /**
   * Tear down the current sequence source without touching mode or flags.
   * Clearing onended first keeps the teardown from advancing the sequence.
   */
  _stopZoneSequenceSource() {
    if (!this.zoneSequenceSource) return;
    this.zoneSequenceSource.onended = null;
    try { this.zoneSequenceSource.stop(); } catch (_) {}
    this.zoneSequenceSource.disconnect();
    this.zoneSequenceSource = null;
  }

  /**
   * Start playing the active zone's track at the given index.
   * Sets up onended to advance via _onZoneTrackEnded().
   * @param {number} index - Track index into the zone's SEQUENCE_MUSIC tracks
   * @param {boolean} continues - True when chained from the previous track's
   *   end (keeps the music clock's bar count running; see _startChainedTrack)
   * @param {?number} at - AudioContext start time; null starts now
   */
  _startZoneTrack(index, continues = false, at = null) {
    this._stopZoneSequenceSource();
    this.zoneSequenceIndex = index;
    const source = this.audioContext.createBufferSource();
    source.buffer = this.zoneSequenceBuffers[this.sequenceZone][index];
    source.loop = false;
    source.connect(this.layer1Gain);
    source.onended = () => this._onZoneTrackEnded();
    this._startChainedTrack(source, continues, at);
    this.zoneSequenceSource = source;
    this.isPlaying = true;
  }

  /**
   * Decide and play the next track at the boundary, per the active zone's
   * calmNext/combatNext table.
   */
  _onZoneTrackEnded() {
    if (this.mode !== 'zoneSequence') return;
    const spec = SEQUENCE_MUSIC[this.sequenceZone];
    if (!spec) return;
    const table = this.zoneCombatActive ? spec.combatNext : spec.calmNext;
    this._startZoneTrack(table[this.zoneSequenceIndex], true);
  }

  // ============================================================
  // Music clock
  // ============================================================

  /**
   * Start a chained (non-looping) music track now and record it on the music
   * clock. A track chained from the previous one's end continues the bar
   * count, so a Motif longer than the track (a 4-bar Motif over 1-bar boss
   * tracks) keeps its phrase instead of restarting on every track; a fresh
   * start resets it.
   * @param {AudioBufferSourceNode} source - Source with its buffer assigned
   * @param {boolean} continues - True when chained from the previous track
   * @param {?number} at - AudioContext start time (a scheduled swap's line);
   *   null starts now
   */
  _startChainedTrack(source, continues, at = null) {
    const startTime = at ?? this.audioContext.currentTime;
    this.trackBarBase = continues ? this.trackBarBase + barsIn(this.trackDuration) : 0;
    this.trackStartTime = startTime;
    this.trackDuration = source.buffer.duration;
    source.start(startTime);
  }

  /**
   * The music pass playing at AudioContext time `t` — one loop of a
   * dual-layer track, or one chained sequence track: its start time, length,
   * and how many bars of the continuous music came before it. Bar lines sit
   * at start + i × BAR_DURATION for i < barsIn(length); the MP3 padding after
   * the last one belongs to no bar. Null when no zone/boss music is playing,
   * or when a loop-end swap has been scheduled but not landed yet (the old
   * pass's own clock is gone by then).
   * @param {number} t - AudioContext time
   * @returns {{start: number, length: number, barBase: number} | null}
   */
  _musicPass(t) {
    if (!this.audioContext || !this.isPlaying) return null;

    let anchor, length, barBase;
    if (this.mode === 'dual' && this.layer1Source && this.layer1Buffer) {
      anchor = this.playbackStartTime;
      length = this.layer1Buffer.duration;
      barBase = 0;
    } else if ((this.mode === 'zoneSequence' && this.zoneSequenceSource) ||
               (this.mode === 'sequence' && this.bossSequenceSource)) {
      anchor = this.trackStartTime;
      length = this.trackDuration;
      barBase = this.trackBarBase;
    } else {
      return null;
    }

    const elapsed = t - anchor;
    if (elapsed < 0 || !(length > 0)) return null;
    // A dual loop repeats its buffer. A chained track past its end hasn't
    // been followed yet (the next one starts from onended); assume it
    // starts on the boundary at the same length — the voice's drift check
    // in tickMotifs corrects it if that turns out wrong.
    const passIndex = Math.floor(elapsed / length);
    return {
      start: anchor + passIndex * length,
      length,
      barBase: barBase + passIndex * barsIn(length)
    };
  }

  /**
   * The first bar line at or after `t` on the music's grid, or null when no
   * music is playing. A time inside the padding after a pass's last bar line
   * rolls to the next pass's start. `every` > 1 takes only every n-th line
   * of the continuous bar count (2 → the next 2-bar line, see SWAP_BARS);
   * a pass's end always counts, since every bounce is whole 2-bar segments.
   * @param {number} t - AudioContext time
   * @param {number} [every=1] - bars per line
   */
  _nextBarLine(t, every = 1) {
    const pass = this._musicPass(t);
    if (!pass) return null;
    let bar = Math.ceil((t - pass.start) / BAR_DURATION - 1e-3);
    const offBeat = (pass.barBase + bar) % every;
    if (offBeat) bar += every - offBeat;
    return bar >= barsIn(pass.length) ? pass.start + pass.length : pass.start + bar * BAR_DURATION;
  }

  // ============================================================
  // Enemy Motifs (GLOSSARY: Motif)
  // ============================================================

  /**
   * Decode Motif bounces (`assets/audio/motif-<name>.mp3`) into this
   * AudioContext. Names already loaded or in flight are skipped, so calling
   * this again is cheap. A Motif's length in bars is authored, not read from
   * its bounce: a 2-bar melody is often bounced as 4 bars (release tail,
   * export range), and only the authored bars ever play.
   * @param {string} base - BASE_URL prefix
   * @param {{name: string, bars: number}[]} motifs - Enemy data `motif` fields
   */
  loadMotifs(base, motifs) {
    if (!this.audioContext) return;
    const context = this.audioContext;
    for (const { name, bars } of motifs) {
      if (name in this.motifBuffers) continue;
      this.motifBuffers[name] = null;
      this.fetchAudioBuffer(`${base}assets/audio/motif-${name}.mp3`)
        .then(data => context.decodeAudioData(data))
        .then(buffer => {
          // dispose() swapped the context out from under this load.
          if (context !== this.audioContext) return;
          this.motifBuffers[name] = { buffer, bars };
        })
        .catch(error => console.error(`[Audio] Failed to load motif ${name}:`, error));
    }
  }

  /**
   * Start looping a Motif in sync with the music. It enters at the next bar
   * line, in phase: at the music's bar 3 a 4-bar Motif comes in at its own
   * bar 3. No-op if the voice is already running or its bounce isn't
   * decoded yet (the per-frame caller simply asks again).
   *
   * The loop is a chain of one-shot segments rather than `source.loop`.
   * Each segment ends on the music's own boundaries, either the Motif's
   * phrase end or the music pass end, whichever comes first. So the
   * voice re-anchors on every music loop or track change, and the MP3
   * padding on both bounces never adds up to drift.
   * @param {string} name - Motif name
   */
  startMotif(name) {
    if (this.motifVoices[name] || !this.motifBuffers[name]) return;
    if (!this.audioContext || this.audioContext.state !== 'running' || !this.layer1Gain) return;

    // Its own gain so a cut can fade just this voice; fed into the music
    // bus so it follows music volume.
    const gain = this.audioContext.createGain();
    gain.connect(this.layer1Gain);
    this.motifVoices[name] = { name, gain, sources: [], segment: null, nextAt: null };
  }

  /**
   * Cut a Motif now — a fade of a few ms rather than a hard stop, so
   * it doesn't click. Also cancels a segment scheduled for later.
   * @param {string} name - Motif name
   */
  stopMotif(name) {
    const voice = this.motifVoices[name];
    if (!voice) return;
    delete this.motifVoices[name];
    if (!this.audioContext) return;

    const now = this.audioContext.currentTime;
    const cutAt = now + MOTIF_CUT_FADE;
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
    voice.gain.gain.linearRampToValueAtTime(0, cutAt);
    for (const source of voice.sources) {
      // A segment scheduled to start after cutAt never sounds.
      try { source.stop(cutAt); } catch (_) {}
    }
    setTimeout(() => voice.gain.disconnect(), (MOTIF_CUT_FADE + 0.05) * 1000);
  }

  /** Cut every running Motif (music stopped, context going away). */
  stopAllMotifs() {
    for (const name of Object.keys(this.motifVoices)) this.stopMotif(name);
  }

  /** Names of the Motifs currently running. */
  activeMotifs() {
    return Object.keys(this.motifVoices);
  }

  /**
   * Per-frame Motif upkeep: schedule each voice's next segment once it is
   * within MOTIF_LOOKAHEAD, and re-enter any voice the music has jumped
   * away from (a boss track or immediate swap starting mid-segment).
   */
  tickMotifs() {
    if (!this.audioContext) return;
    const now = this.audioContext.currentTime;

    for (const name of Object.keys(this.motifVoices)) {
      let voice = this.motifVoices[name];

      // The segment sounding now was laid against a music pass; if the music
      // now says a different pass is playing, it restarted out from under
      // the voice. Cut and re-enter on the next bar of the new grid. Not
      // checked until the segment's pass is due to have started: a chained
      // track starts a few ms after its boundary, and until it does the
      // music still reports the outgoing track.
      const segment = voice.segment;
      if (segment && now >= segment.passStart + MOTIF_DRIFT_TOLERANCE && now < segment.end) {
        const pass = this._musicPass(now);
        if (pass && Math.abs(pass.start - segment.passStart) > MOTIF_DRIFT_TOLERANCE) {
          this.stopMotif(name);
          this.startMotif(name);
          voice = this.motifVoices[name];
          if (!voice) continue;
        }
      }

      if (voice.nextAt === null) {
        // Not entered yet (or re-entering): wait for the music's next bar line.
        voice.nextAt = this._nextBarLine(now);
        if (voice.nextAt === null) continue;
      }
      if (voice.nextAt - now < MOTIF_LOOKAHEAD) {
        this._scheduleMotifSegment(voice, voice.nextAt);
      }
    }
  }

  /**
   * Lay one segment of a Motif starting on the bar line at `t`. The Motif bar
   * is the music's continuous bar count mod the Motif's length, so the voice
   * is always in phase with the music. The segment ends at the Motif's
   * phrase end, or at the music pass end if that comes first. The last
   * segment of a pass runs on through the pass's padding tail, so it
   * reaches the next pass start without a gap.
   */
  _scheduleMotifSegment(voice, t) {
    const motif = this.motifBuffers[voice.name];
    // Sampled a hair past t so a bar line that lands exactly on a pass
    // boundary resolves to the new pass rather than the old one's end.
    let pass = this._musicPass(t + 1e-3);
    if (!motif || !pass) {
      voice.nextAt = null; // music stopped or is mid-swap — re-enter later
      return;
    }
    // A t inside the padding tail after the pass's last bar line is the next
    // pass's downbeat arriving early: a chained track starts from onended a
    // few ms after the boundary this segment was timed against.
    if (t - pass.start > barsIn(pass.length) * BAR_DURATION - MOTIF_DRIFT_TOLERANCE) {
      pass = {
        start: pass.start + pass.length,
        length: pass.length,
        barBase: pass.barBase + barsIn(pass.length)
      };
    }

    const barInPass = Math.min(
      Math.round(Math.max(0, t - pass.start) / BAR_DURATION),
      barsIn(pass.length) - 1
    );
    const motifBar = (pass.barBase + barInPass) % motif.bars;
    const offset = motifBar * BAR_DURATION;
    const passEnd = pass.start + pass.length;
    let end = Math.min(t + (motif.bars - motifBar) * BAR_DURATION, passEnd);
    if (passEnd - end < BAR_DURATION / 2) end = passEnd;

    // A frame hitch can leave t already past; Web Audio would then start
    // the segment from `offset` late, out of phase. Skip ahead to keep phase
    // (or past the whole segment, if the hitch outlasted it).
    const late = Math.max(0, this.audioContext.currentTime - t);
    if (late >= end - t) {
      voice.segment = null;
      voice.nextAt = end;
      return;
    }

    // The segment may run on into the music pass's padding tail, but the
    // Motif's audio stops at its own phrase end: the bounce often continues
    // past it (a 2-bar melody bounced as 4 bars), and that material must
    // never sound. The stop lands mid-waveform, so it fades over a few ms
    // instead of clicking. A segment cut short by a pass end mid-phrase
    // (a 4-bar Motif over 1-bar boss tracks) carries straight on into the
    // next segment's audio, so it doesn't fade.
    const phraseEnd = t + motif.bars * BAR_DURATION - offset;
    const playEnd = Math.min(end, phraseEnd);
    const fade = this.audioContext.createGain();
    if (playEnd >= phraseEnd - 1e-6) {
      fade.gain.setValueAtTime(1, Math.max(t + late, playEnd - MOTIF_CUT_FADE));
      fade.gain.linearRampToValueAtTime(0, playEnd);
    }
    fade.connect(voice.gain);

    const source = this.audioContext.createBufferSource();
    source.buffer = motif.buffer;
    source.connect(fade);
    source.onended = () => {
      source.disconnect();
      fade.disconnect();
      const index = voice.sources.indexOf(source);
      if (index !== -1) voice.sources.splice(index, 1);
    };
    source.start(t + late, offset + late, Math.max(0, playEnd - t - late));

    voice.sources.push(source);
    voice.segment = { start: t, end, passStart: pass.start };
    voice.nextAt = end;
  }

  /**
   * Clean up all resources
   */
  dispose() {
    this.stop();
    this.removeAutoplayUnblock();
    this.disarmAutoResume();
    this.disarmStallWatchdog();
    this._resumeInFlight = false;
    this._lastResumeAttempt = 0;
    // Invalidate any in-flight switchMusic/switchMusicAtLoopEnd load so its
    // resolution (against a context we're about to close) is a no-op.
    this._musicLoadId++;

    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }

    this.singleBuffer = null;
    this.singleTrackReady = false;
    this.singleGain = null;
    this.layer1Buffer = null;
    this.layer2Buffer = null;
    this.layer1Path = null;
    this.layer3Buffer = null;
    this.layer3IntenseBuffer = null;
    this.layer3Fitted.clear();
    this.fightStartedAt = null;
    this.layer3Gain = null;
    this.layer3ReturnAt = 0;
    this.layer1Gain = null;
    this.layer2Gain = null;
    this.sfxGain = null;
    this.muffleFilter = null;
    this.muffleGain = null;
    this.sfxBuffers = {};
    this.sfxNodeGains = {};
    this.sfxActiveSources = {};
    // Reset so loadGameplaySFX re-fetches into the new AudioContext.
    // Without this, a demo→title→launch sequence leaves the flag set while
    // dispose() wipes the buffers, so REST entry's loadGameplaySFX short-circuits
    // and the main game runs with no SFX.
    this.gameplaySFXLoaded = false;
    this.bossBuffers = [];
    this.bossLoopBuffer = null;
    this.zoneSequenceBuffers = {};
    this.zoneSequenceSource = null;
    this.sequenceZone = null;
    this.dungeonTrack = null;
    this.motifBuffers = {};
    this.motifVoices = {};
    this.mode = null;
  }
}
