// Beta Notebook — the open beta's feedback collection, in the page frame
// beside the game. Nothing in src/ reads it, and the game never speaks of it:
// it is the tester's notebook, not a screen of the game.
//
//   MARGIN    a note in the moment (the ` key or the tab), stamped with where
//             the tester is; tagged "bug" it becomes a bug report.
//   NOTEBOOK  the tester's own notes, recipes and letters. Kept in this
//             browser's storage (never in a run, never read by the game),
//             sent only when the tester ticks "share my notes with my
//             feedback as raw text" on a margin note or the Debrief.
//   DEBRIEF   the formal feedback, page by page (beta/questions.js).
//
// While the notebook is open the world is frozen through the PauseSystem's
// beta host, so writing a note never costs a life.

import { ENDPOINT, DISCUSSIONS_URL } from './config.js';
import { DEBRIEF_PAGES, PLOT_LEVELS, PLOT_COLUMNS, BUG_FIELDS, MARGIN_TAGS, AI_BRIEF } from './questions.js';
import './fresh-build.js';
import { isAiPlayOn, toggleAiPlay } from './ai-play.js';
import { betaPauseHost } from '../src/systems/PauseSystem.js';
import { sessionDeaths } from '../src/systems/DeathLedgerSystem.js';

const STORE_KEY = 'pure-rogue-beta-notebook-v1';
const BUILD = typeof __PURE_ROGUE_BUILD__ !== 'undefined' ? __PURE_ROGUE_BUILD__ : 'dev';
const NUDGE_GAP_MS = 4 * 60 * 1000; // at most one nudge on the tab every four minutes
const MAX_NOTE = 4000;

// ── Storage ─────────────────────────────────────────────────────────────────
// The tester's notebook in this browser. Wrapped like CanonStore: storage can
// be missing (private window) or throw, and then the notebook simply forgets
// on refresh.

function emptyStore() {
  return {
    testerId: `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    notes: '',
    recipes: [],
    letters: [],
    margins: [],   // every margin note the tester wrote, sent or kept
    outbox: [],    // reports waiting to go out
    debrief: {},   // answers by question id
    debriefPage: 0,
    handedIn: null,
  };
}

function load() {
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return emptyStore();
    return { ...emptyStore(), ...JSON.parse(raw) };
  } catch {
    return emptyStore();
  }
}

let store = load();
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { window.localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch { /* storage blocked */ }
  }, 200);
}

// ── Where the tester is ─────────────────────────────────────────────────────

function game() {
  return betaPauseHost()?.game ?? null;
}

function context() {
  const g = game();
  const last = sessionDeaths[sessionDeaths.length - 1] ?? null;
  let zone = null, depth = null, state = null, runMs = null;
  try {
    zone = g?.zoneSystem?.currentZone ?? null;
    depth = g?.getCurrentZoneDepth?.() ?? null;
    state = g?.stateMachine?.getCurrentState?.() ?? null;
    runMs = Math.round(g?.runTimerSystem?.getElapsedMs?.() ?? 0) || null;
  } catch { /* a half-booted game reads as unknown */ }
  return {
    build: BUILD,
    state,
    zone,
    depth,
    zoneDepths: g?.zoneDepths ? { ...g.zoneDepths } : null,
    character: g?.activeCharacterType ?? null,
    runId: g?.runId ?? null,
    runMs,
    hp: g?.player ? `${g.player.hp}/${g.player.maxHp}` : null,
    deathsThisSession: sessionDeaths.length,
    lastDeath: last ? {
      killedBy: last.killedBy?.name ?? null,
      zone: last.currentZone,
      depth: last.currentDepth,
      runMs: last.runMs,
      at: last.timestamp,
    } : null,
    browser: navigator.userAgent,
    screen: `${window.innerWidth}x${window.innerHeight}`,
  };
}

function stampText(ctx) {
  const parts = [];
  if (ctx.zone) parts.push(ctx.zone.toUpperCase());
  if (ctx.depth != null) parts.push(`L${ctx.depth}`);
  if (ctx.state) parts.push(ctx.state);
  if (ctx.runMs) parts.push(formatMs(ctx.runMs));
  if (ctx.hp) parts.push(`HP ${ctx.hp}`);
  return parts.join(' \u00b7 ') || 'title screen';
}

function formatMs(ms) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// The tester's notebook as plain text, for "share my notes with my feedback
// as raw text": what they wrote, as they wrote it, in one block.
const MAX_SHARED = 40000;
function notesAsText() {
  const parts = [];
  if (store.notes.trim()) parts.push(`NOTES\n${store.notes.trim()}`);
  const recipes = store.recipes.filter(r => r.a || r.b || r.out || r.note);
  if (recipes.length) parts.push(`RECIPES\n${recipes.map(r => `[${r.a}] + [${r.b}] = [${r.out}]${r.note ? `  ${r.note}` : ''}`).join('\n')}`);
  const letters = store.letters.filter(l => l.glyph || l.note);
  if (letters.length) parts.push(`LETTERS\n${letters.map(l => `[${l.glyph}] ${l.note}`).join('\n')}`);
  const kept = store.margins.filter(m => !m.sent);
  if (kept.length) parts.push(`KEPT MARGIN NOTES\n${kept.map(m => `${stampText(m.context)}${m.tags.length ? ` (${m.tags.join(', ')})` : ''}: ${m.text}`).join('\n')}`);
  return parts.join('\n\n').slice(0, MAX_SHARED);
}

function hasNotes() {
  return notesAsText() !== '';
}

function shareToggle() {
  if (!hasNotes()) return null;
  return el('label', { class: 'bn-check' },
    el('input', { type: 'checkbox', checked: shareNotes, onchange: e => { shareNotes = e.target.checked; } }),
    ' share my notes with my feedback as raw text');
}

let shareNotes = false;

// ── Sending ─────────────────────────────────────────────────────────────────
// Every report goes through the outbox, so nothing is lost when the endpoint
// isn't set yet, the tester is offline or the sheet turns it away. A report
// leaves the outbox only when the sheet script answers "ok" (a text/plain POST
// is a simple request, so its answer can be read). "refused" means the sheet
// will never take it (malformed or too long), so it is set aside, not retried.

function queue(kind, body) {
  const report = {
    kind,
    version: 1,
    testerId: store.testerId,
    writtenAt: new Date().toISOString(),
    ...body,
  };
  store.outbox.push(report);
  save();
  return flush();
}

let flushing = false;
let lastSend = null; // 'sent' | 'failed' | null, for the footer line
async function flush() {
  if (!ENDPOINT || flushing || store.outbox.length === 0) return { sent: 0, waiting: store.outbox.length };
  flushing = true;
  let sent = 0;
  try {
    while (store.outbox.length) {
      const report = store.outbox[0];
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ ...report, sentAt: new Date().toISOString() }),
      });
      const answer = res.ok ? (await res.text()).trim() : '';
      if (answer === 'refused') {
        (store.refused ??= []).push(store.outbox.shift());
        continue;
      }
      if (answer !== 'ok') { lastSend = 'failed'; break; }
      store.outbox.shift();
      sent++;
      lastSend = 'sent';
    }
  } catch { lastSend = 'failed'; /* offline or blocked: the rest wait for next time */ }
  flushing = false;
  save();
  renderOutbox();
  return { sent, waiting: store.outbox.length };
}

// ── Pausing the world ───────────────────────────────────────────────────────

const NOTEBOOK_MODAL = {
  handleKey() {},  // the notebook owns the keyboard while open
  render() {},     // the frozen frame shows through untouched
};
let heldPause = false;

function freezeWorld() {
  const host = betaPauseHost();
  if (!host || host.isPaused()) return; // another modal already holds the world
  if (!host.openModal(NOTEBOOK_MODAL)) return;
  heldPause = true;
  // Let go of every held key, as a modal pause does on keyup, so nothing is
  // still walking when the notebook closes.
  for (const key of ['w', 'a', 's', 'd', 'Tab', ' ', 'Shift', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
    host.handleKeyup({ key });
  }
}

function thawWorld() {
  const host = betaPauseHost();
  if (heldPause && host?.activeModal === NOTEBOOK_MODAL) host.closeModal();
  heldPause = false;
}

// ── DOM helpers ─────────────────────────────────────────────────────────────

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function chipRow(options, selected, onPick, extraClass = '') {
  return el('div', { class: `bn-chips ${extraClass}` },
    options.map(opt => el('button', {
      type: 'button',
      class: `bn-chip${opt === selected ? ' on' : ''}`,
      onclick: () => onPick(opt === selected ? null : opt),
    }, opt)));
}

function lines(value, onInput, attrs = {}) {
  const area = el('textarea', { class: 'bn-lines', rows: attrs.rows ?? 3, maxlength: MAX_NOTE, placeholder: attrs.placeholder ?? '' });
  area.value = value ?? '';
  area.addEventListener('input', () => onInput(area.value));
  return area;
}

// ── The notebook ────────────────────────────────────────────────────────────

let root, panel, tabButton, body, outboxLine;
let open = false;
let section = 'margin';
let lastNudge = 0;

function mount() {
  tabButton = el('button', { type: 'button', class: 'bn-tab', title: 'Notebook  ( ` )', onclick: () => toggle() },
    el('span', { class: 'bn-tab-glyph' }, '\u270e'),
    el('span', { class: 'bn-tab-label' }, 'notebook'),
    el('span', { class: 'bn-tab-badge', hidden: true }));
  body = el('div', { class: 'bn-body' });
  outboxLine = el('div', { class: 'bn-outbox' });
  panel = el('section', { class: 'bn-panel', 'aria-label': 'Beta notebook', hidden: true },
    el('header', { class: 'bn-head' },
      el('div', { class: 'bn-title' }, 'PURE ROGUE \u00b7 BETA NOTEBOOK'),
      el('nav', { class: 'bn-nav' },
        ['margin', 'notebook', 'debrief'].map(name => el('button', {
          type: 'button', class: 'bn-nav-btn', 'data-section': name, onclick: () => show(name),
        }, name))),
      el('button', { type: 'button', class: 'bn-close', title: 'Close (Esc)', onclick: () => toggle(false) }, '\u00d7')),
    body,
    el('footer', { class: 'bn-foot' }, outboxLine, privacyNote(), aiBrief()));
  // In the page's text before the notebook is ever opened, unseen: an AI that
  // reads the page should meet it before it plays, not when it has feedback.
  const pageBrief = el('section', { class: 'bn-ai-brief', 'aria-label': 'For AI playtesters' },
    AI_BRIEF.map(text => el('p', {}, text)));
  root = el('div', { id: 'beta-notebook' }, pageBrief, tabButton, panel);

  // Typing in the notebook never reaches the game. Keyup is left alone on
  // purpose: the game clears its held keys from it (PauseSystem.handleKeyup).
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { toggle(false); e.preventDefault(); }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && section === 'margin') { sendMargin(); e.preventDefault(); }
    e.stopPropagation();
  });

  // The ` key opens straight to a margin note, from anywhere but the CLI
  // (which owns every key) and the notebook's own text boxes.
  window.addEventListener('keydown', (e) => {
    if (e.key !== '`' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof Node && root.contains(e.target)) return;
    if (game()?.stateMachine?.getCurrentState?.() === 'CLI') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    toggle(!open, 'margin');
  }, true);

  document.body.append(root);
  renderOutbox();
  setInterval(watchRun, 1500);
  flush();
}

function toggle(force, toSection) {
  const next = force ?? !open;
  if (toSection) section = toSection;
  if (next === open) { if (next) show(section); return; }
  open = next;
  panel.hidden = !open;
  root.classList.toggle('open', open);
  if (open) {
    freezeWorld();
    clearNudge();
    show(section);
    panel.querySelector('.bn-ai-play').textContent = aiPlayLabel();
    flush();
  } else {
    thawWorld();
    document.activeElement?.blur?.();
  }
}

function show(name) {
  section = name;
  for (const b of panel.querySelectorAll('.bn-nav-btn')) b.classList.toggle('on', b.dataset.section === name);
  body.replaceChildren(name === 'margin' ? marginView() : name === 'notebook' ? notebookView() : debriefView());
  body.querySelector('textarea, input')?.focus();
}

function renderOutbox() {
  if (!outboxLine) return;
  const n = store.outbox.length;
  outboxLine.textContent = n === 0
    ? (lastSend === 'sent' ? 'Sent. Everything you sent has arrived.' : 'Nothing waiting to send.')
    : !ENDPOINT
      ? `${n} saved here. Sending isn't switched on yet, so they'll go out once it is.`
      : lastSend === 'failed'
        ? `${n} saved here. They didn't get through, so they'll go out next time you open the notebook.`
        : `${n} waiting to send.`;
}

function privacyNote() {
  return el('details', { class: 'bn-privacy' },
    el('summary', {}, 'what gets sent'),
    el('p', {}, 'Only what you send or hand in: your words, where you were in the game (zone, depth, run time, last death), the game build, your browser and screen size, and a random tester id so your notes can be read together. No name unless you give one.'),
    el('p', {}, 'Your notebook stays in this browser unless you tick "share my notes with my feedback as raw text". Clearing site data erases it.'));
}

const aiPlayLabel = () => (isAiPlayOn() ? 'turn off AI Play' : 'turn on AI Play');

function aiBrief() {
  return el('details', { class: 'bn-privacy' },
    el('summary', {}, 'playing as an AI?'),
    el('button', { type: 'button', class: 'bn-btn bn-ai-play', onclick: () => { toggle(false); toggleAiPlay(); } }, aiPlayLabel()),
    AI_BRIEF.map(text => el('p', {}, text)));
}

// ── MARGIN ──────────────────────────────────────────────────────────────────

let marginDraft = { text: '', tags: [], expected: '', often: null, bad: null, withDeath: true };

function marginView() {
  const ctx = context();
  const isBug = marginDraft.tags.includes('bug');
  const view = el('div', { class: 'bn-margin' },
    el('div', { class: 'bn-stamp', title: 'Where you are, sent with the note' }, `\u2316 ${stampText(ctx)}`),
    lines(marginDraft.text, v => { marginDraft.text = v; }, { rows: 4, placeholder: isBug ? 'What happened?' : 'What just happened, or what are you thinking?' }),
    el('div', { class: 'bn-tags' },
      MARGIN_TAGS.map(tag => el('button', {
        type: 'button',
        class: `bn-chip${marginDraft.tags.includes(tag) ? ' on' : ''}${tag === 'bug' ? ' bug' : ''}`,
        onclick: () => {
          marginDraft.tags = marginDraft.tags.includes(tag)
            ? marginDraft.tags.filter(t => t !== tag)
            : [...marginDraft.tags, tag];
          show('margin');
        },
      }, tag))),
    isBug && el('div', { class: 'bn-bug' },
      el('label', {}, 'What did you expect?'),
      lines(marginDraft.expected, v => { marginDraft.expected = v; }, { rows: 2 }),
      el('label', {}, 'How often?'),
      chipRow(BUG_FIELDS.often, marginDraft.often, v => { marginDraft.often = v; show('margin'); }),
      el('label', {}, 'How bad?'),
      chipRow(BUG_FIELDS.bad, marginDraft.bad, v => { marginDraft.bad = v; show('margin'); }, 'bn-bad'),
      ctx.lastDeath && el('label', { class: 'bn-check' },
        el('input', { type: 'checkbox', checked: marginDraft.withDeath, onchange: e => { marginDraft.withDeath = e.target.checked; } }),
        ` include my last death (${ctx.lastDeath.killedBy ?? 'unknown'}, ${ctx.lastDeath.zone ?? '?'} L${ctx.lastDeath.depth ?? '?'})`)),
    shareToggle(),
    el('div', { class: 'bn-actions' },
      el('button', { type: 'button', class: 'bn-btn primary', onclick: sendMargin }, isBug ? 'pin the bug' : 'send'),
      el('button', { type: 'button', class: 'bn-btn', onclick: keepMargin }, 'keep in my notebook')),
    el('div', { class: 'bn-hint' }, 'Ctrl+Enter sends \u00b7 Esc goes back to the game \u00b7 ` opens this any time'),
    recentMargins());
  return view;
}

function takeMargin() {
  const text = marginDraft.text.trim();
  if (!text && !marginDraft.tags.length) return null;
  const ctx = context();
  const isBug = marginDraft.tags.includes('bug');
  const entry = {
    text,
    tags: [...marginDraft.tags],
    context: isBug && !marginDraft.withDeath ? { ...ctx, lastDeath: null } : ctx,
    ...(isBug ? { expected: marginDraft.expected.trim(), often: marginDraft.often, bad: marginDraft.bad } : {}),
  };
  marginDraft = { text: '', tags: [], expected: '', often: null, bad: null, withDeath: true };
  return entry;
}

function sendMargin() {
  const entry = takeMargin();
  if (!entry) return;
  store.margins.push({ ...entry, sent: true, at: new Date().toISOString() });
  queue(entry.tags.includes('bug') ? 'bug' : 'margin', shareNotes ? { ...entry, sharedNotes: notesAsText() } : entry);
  flashDone(entry.tags.includes('bug') ? 'pinned, sending' : 'sending');
}

function keepMargin() {
  const entry = takeMargin();
  if (!entry) return;
  store.margins.push({ ...entry, sent: false, at: new Date().toISOString() });
  save();
  flashDone('kept');
}

function flashDone(word) {
  show('margin');
  const stamp = body.querySelector('.bn-stamp');
  if (stamp) { stamp.textContent = `\u2713 ${word}`; stamp.classList.add('done'); }
  renderOutbox();
}

function recentMargins() {
  const recent = store.margins.slice(-5).reverse();
  if (!recent.length) return null;
  return el('ol', { class: 'bn-recent' },
    recent.map(m => el('li', {},
      el('span', { class: 'bn-recent-where' }, stampText(m.context)),
      m.tags.length ? el('span', { class: 'bn-recent-tags' }, m.tags.join(', ')) : null,
      el('span', { class: 'bn-recent-text' }, m.text || '\u2026'),
      el('span', { class: 'bn-recent-sent' }, m.sent ? 'shared' : 'kept'))));
}

// ── NOTEBOOK ────────────────────────────────────────────────────────────────

let notebookPage = 'notes';

function notebookView() {
  const pages = { notes: notesPage, recipes: recipesPage, letters: lettersPage };
  return el('div', { class: 'bn-notebook' },
    el('div', { class: 'bn-pages' },
      Object.keys(pages).map(p => el('button', {
        type: 'button', class: `bn-page-tab${p === notebookPage ? ' on' : ''}`,
        onclick: () => { notebookPage = p; show('notebook'); },
      }, p))),
    pages[notebookPage]());
}

function notesPage() {
  return el('div', { class: 'bn-paper' },
    lines(store.notes, v => { store.notes = v; save(); }, { rows: 16, placeholder: 'Anything worth remembering. Only you see this unless you hand it in.' }));
}

function recipesPage() {
  const rows = store.recipes.map((r, i) => el('div', { class: 'bn-recipe' },
    slot(r.a, v => { r.a = v; save(); }),
    el('span', { class: 'bn-op' }, '+'),
    slot(r.b, v => { r.b = v; save(); }),
    el('span', { class: 'bn-op' }, '='),
    slot(r.out, v => { r.out = v; save(); }),
    field(r.note, v => { r.note = v; save(); }, 'what it does'),
    el('button', { type: 'button', class: 'bn-x', title: 'Cross out', onclick: () => { store.recipes.splice(i, 1); save(); show('notebook'); } }, '\u00d7')));
  return el('div', { class: 'bn-paper' },
    rows.length ? rows : el('p', { class: 'bn-empty' }, 'No recipes yet.'),
    el('button', { type: 'button', class: 'bn-btn', onclick: () => { store.recipes.push({ a: '', b: '', out: '', note: '' }); save(); show('notebook'); } }, '+ a recipe'));
}

function lettersPage() {
  const rows = store.letters.map((l, i) => el('div', { class: 'bn-letter' },
    slot(l.glyph, v => { l.glyph = v; save(); }),
    field(l.note, v => { l.note = v; save(); }, 'what it is, what it wants'),
    el('button', { type: 'button', class: 'bn-x', title: 'Cross out', onclick: () => { store.letters.splice(i, 1); save(); show('notebook'); } }, '\u00d7')));
  return el('div', { class: 'bn-paper' },
    rows.length ? rows : el('p', { class: 'bn-empty' }, 'No letters yet.'),
    el('button', { type: 'button', class: 'bn-btn', onclick: () => { store.letters.push({ glyph: '', note: '' }); save(); show('notebook'); } }, '+ a letter'));
}

function slot(value, onInput) {
  const input = el('input', { class: 'bn-slot', maxlength: 2, value: value ?? '', 'aria-label': 'glyph' });
  input.addEventListener('input', () => onInput(input.value));
  return el('span', { class: 'bn-slot-wrap' }, '[', input, ']');
}

function field(value, onInput, placeholder, cls = 'bn-field') {
  const input = el('input', { class: cls, value: value ?? '', placeholder, maxlength: 300 });
  input.addEventListener('input', () => onInput(input.value));
  return input;
}

// ── DEBRIEF ─────────────────────────────────────────────────────────────────

function answered(page) {
  return page.questions.some(q => {
    const a = store.debrief[q.id];
    if (a == null) return false;
    if (typeof a === 'string') return a.trim() !== '';
    if (typeof a === 'object') return Object.values(a).some(v => v != null && String(v).trim() !== '');
    return true;
  });
}

function debriefView() {
  if (store.handedIn) return handedInView();
  const index = Math.min(store.debriefPage, DEBRIEF_PAGES.length - 1);
  const page = DEBRIEF_PAGES[index];
  const last = index === DEBRIEF_PAGES.length - 1;
  return el('div', { class: 'bn-debrief' },
    el('div', { class: 'bn-progress', title: 'A page fills its slot once anything on it is answered' },
      DEBRIEF_PAGES.map((p, i) => el('button', {
        type: 'button',
        class: `bn-prog-slot${i === index ? ' here' : ''}${answered(p) ? ' filled' : ''}`,
        title: p.title,
        onclick: () => { store.debriefPage = i; save(); show('debrief'); },
      }, '[', answered(p) ? p.glyph : '\u00a0', ']'))),
    el('h3', { class: 'bn-page-title' }, page.title),
    page.questions.map(q => questionView(q)),
    last && handInExtras(),
    el('div', { class: 'bn-actions' },
      index > 0 && el('button', { type: 'button', class: 'bn-btn', onclick: () => turn(-1) }, '\u2190 back'),
      last
        ? el('button', { type: 'button', class: 'bn-btn primary', onclick: handIn }, 'hand it in')
        : el('button', { type: 'button', class: 'bn-btn primary', onclick: () => turn(1) }, 'next page \u2192')),
    el('div', { class: 'bn-hint' }, 'Skip anything. Your answers are kept here until you hand them in.'));
}

function turn(d) {
  store.debriefPage = Math.max(0, Math.min(DEBRIEF_PAGES.length - 1, store.debriefPage + d));
  save();
  show('debrief');
  body.scrollTop = 0;
}

function setAnswer(id, value) {
  store.debrief[id] = value;
  save();
}

function questionView(q) {
  const value = store.debrief[q.id];
  const wrap = el('div', { class: `bn-q bn-q-${q.type}` }, el('label', { class: 'bn-q-label' }, q.label));
  switch (q.type) {
    case 'text':
      wrap.append(q.short
        ? field(value, v => setAnswer(q.id, v), '', 'bn-field wide')
        : lines(value, v => setAnswer(q.id, v), { rows: 3 }));
      break;
    case 'strike': {
      const area = lines(value, v => setAnswer(q.id, v), { rows: 2 });
      area.classList.add('bn-strike');
      wrap.append(area);
      break;
    }
    case 'chips':
      wrap.append(chipRow(q.options, value, v => { setAnswer(q.id, v); show('debrief'); }));
      break;
    case 'glyph': {
      const input = el('input', { class: 'bn-slot big', maxlength: 2, value: value ?? '', 'aria-label': 'a letter' });
      input.addEventListener('input', () => setAnswer(q.id, input.value));
      wrap.append(el('span', { class: 'bn-slot-wrap big' }, '[', input, ']'));
      break;
    }
    case 'rows': {
      const answers = value ?? {};
      const table = el('div', { class: 'bn-rows' }, q.rows.map(row => el('div', { class: 'bn-row' },
        el('span', { class: 'bn-row-name' }, row),
        q.free
          ? field(answers[row], v => setAnswer(q.id, { ...(store.debrief[q.id] ?? {}), [row]: v }), 'one word')
          : chipRow(q.options, answers[row], v => { setAnswer(q.id, { ...(store.debrief[q.id] ?? {}), [row]: v }); show('debrief'); }, 'small'))));
      wrap.append(table);
      break;
    }
    case 'plot':
      wrap.append(plotView(q, value ?? {}));
      break;
  }
  return wrap;
}

// The difficulty curve, drawn the way the game draws everything: in text. One
// mark per column; a second click on a mark clears it.
function plotView(q, marks) {
  const levels = [...PLOT_LEVELS].reverse();
  const grid = el('div', { class: 'bn-plot', style: `--cols:${PLOT_COLUMNS.length}` });
  levels.forEach((level) => {
    grid.append(el('span', { class: 'bn-plot-axis' }, level));
    PLOT_COLUMNS.forEach(col => {
      const on = marks[col] === level;
      grid.append(el('button', {
        type: 'button',
        class: `bn-plot-cell${on ? ' on' : ''}`,
        title: `${col}: ${level}`,
        onclick: () => {
          const next = { ...(store.debrief[q.id] ?? {}) };
          if (next[col] === level) delete next[col]; else next[col] = level;
          setAnswer(q.id, next);
          show('debrief');
        },
      }, on ? '\u25cf' : '\u00b7'));
    });
  });
  grid.append(el('span', {}));
  PLOT_COLUMNS.forEach(col => grid.append(el('span', { class: 'bn-plot-col' }, col)));
  return grid;
}

function handInExtras() {
  return el('div', { class: 'bn-q' },
    shareToggle(),
    el('div', { class: 'bn-hint' }, `You've died ${sessionDeaths.length} time${sessionDeaths.length === 1 ? '' : 's'} this visit. That goes with your answers.`));
}

function handIn() {
  const payload = {
    answers: { ...store.debrief },
    pagesAnswered: DEBRIEF_PAGES.filter(answered).map(p => p.id),
    context: context(),
    ...(shareNotes && hasNotes() ? { sharedNotes: notesAsText() } : {}),
  };
  store.handedIn = new Date().toISOString();
  queue('debrief', payload);
  show('debrief');
}

function handedInView() {
  return el('div', { class: 'bn-debrief done' },
    el('div', { class: 'bn-progress' }, DEBRIEF_PAGES.map(p => el('span', { class: 'bn-prog-slot filled' }, '[', p.glyph, ']'))),
    el('h3', { class: 'bn-page-title' }, 'Handed in. Thank you.'),
    el('p', {}, 'Keep playing and keep writing in the margin. Every note is read.'),
    DISCUSSIONS_URL && el('p', {}, el('a', { href: DISCUSSIONS_URL, target: '_blank', rel: 'noopener' }, 'Talk about the beta in public')),
    el('div', { class: 'bn-actions' },
      el('button', { type: 'button', class: 'bn-btn', onclick: () => { store.handedIn = null; save(); show('debrief'); } }, 'change my answers and hand in again')));
}

// ── Nudges ──────────────────────────────────────────────────────────────────
// The game stays silent. The notebook's own tab, outside the game, lifts its
// pencil after a death or a first step into a new zone, at most every few
// minutes, and never speaks over play.

let seenDeaths = 0;
let seenZones = new Set();

function watchRun() {
  if (open) return;
  const g = game();
  const zone = g?.zoneSystem?.currentZone;
  let reason = null;
  if (sessionDeaths.length > seenDeaths) {
    seenDeaths = sessionDeaths.length;
    reason = seenDeaths >= 3 && !store.handedIn ? 'debrief?' : 'jot it down?';
  } else if (zone && g?.stateMachine?.getCurrentState?.() === 'EXPLORE' && !seenZones.has(zone)) {
    if (seenZones.size > 0) reason = 'first look?';
    seenZones.add(zone);
  }
  if (reason && Date.now() - lastNudge > NUDGE_GAP_MS) nudge(reason);
}

function nudge(word) {
  lastNudge = Date.now();
  const badge = tabButton.querySelector('.bn-tab-badge');
  badge.textContent = word;
  badge.hidden = false;
  tabButton.classList.add('nudge');
  if (word === 'debrief?') section = 'debrief';
}

function clearNudge() {
  tabButton.querySelector('.bn-tab-badge').hidden = true;
  tabButton.classList.remove('nudge');
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
else mount();
