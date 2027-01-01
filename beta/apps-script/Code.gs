/**
 * Pure Rogue beta feedback — writes Beta Notebook reports into this sheet.
 *
 * One tab per kind of report, made on first use:
 *   margin   — notes written in the moment
 *   bug      — margin notes tagged "bug"
 *   debrief  — the formal Debrief, one row per hand-in, one column per answer
 *
 * A tester who ticks "share my notes with my feedback as raw text" sends their
 * notebook as plain text; it lands in that row's shared_notes column.
 *
 * Setup is in beta/README.md. This script only appends rows; it never reads
 * or changes anything else in the spreadsheet.
 */

// Leave empty when the script was opened from the Sheet (Extensions > Apps
// Script). For a script made on its own at script.google.com, put the Sheet's
// id here: the long part of its address between /d/ and /edit.
const SHEET_ID = '';

const MAX_BODY = 60000;           // characters; anything longer is refused
const KINDS = ['margin', 'bug', 'debrief'];

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) || '';
    if (!raw || raw.length > MAX_BODY) return reply('refused');
    const report = JSON.parse(raw);
    if (KINDS.indexOf(report.kind) === -1) return reply('refused');

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const ss = targetSheet();
      if (!ss) return reply('no sheet');
      if (report.kind === 'debrief') {
        appendRow(ss, 'debrief', debriefRow(report));
      } else {
        appendRow(ss, report.kind, marginRow(report));
      }
    } finally {
      lock.releaseLock();
    }
    return reply('ok');
  } catch (err) {
    return reply('error');
  }
}

// Opening the web app address in a browser answers with this status line, so
// the setup can be checked without sending anything.
function doGet() {
  let ss = null;
  try { ss = targetSheet(); } catch (err) { ss = null; }
  return reply(ss
    ? 'Beta Notebook sheet script is running. Reports go to the sheet "' + ss.getName() + '".'
    : 'The script is running, but it is not attached to a sheet. Open it from the Sheet (Extensions > Apps Script), or put the Sheet\'s id in SHEET_ID, then deploy a new version.');
}

function targetSheet() {
  return SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
}

function reply(text) {
  return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.TEXT);
}

function common(report) {
  const c = report.context || {};
  const last = c.lastDeath || {};
  return {
    received: new Date(),
    written: report.writtenAt || '',
    tester: report.testerId || '',
    build: c.build || '',
    zone: c.zone || '',
    depth: c.depth == null ? '' : c.depth,
    state: c.state || '',
    character: c.character || '',
    run_time: c.runMs ? Math.round(c.runMs / 1000) + ' s' : '',
    hp: c.hp || '',
    deaths_this_visit: c.deathsThisSession == null ? '' : c.deathsThisSession,
    last_death: last.killedBy ? last.killedBy + ' (' + (last.zone || '?') + ' L' + (last.depth == null ? '?' : last.depth) + ')' : '',
    run_id: c.runId || '',
    browser: c.browser || '',
    screen: c.screen || '',
  };
}

function marginRow(r) {
  const row = common(r);
  row.tags = (r.tags || []).join(', ');
  row.note = r.text || '';
  if (r.kind === 'bug') {
    row.expected = r.expected || '';
    row.how_often = r.often || '';
    row.how_bad = r.bad || '';
  }
  row.shared_notes = sharedNotes(r);
  return row;
}

function debriefRow(r) {
  const row = common(r);
  row.handle = (r.answers && r.answers.handle) || '';
  row.pages_answered = (r.pagesAnswered || []).join(', ');
  row.shared_notes = sharedNotes(r);
  const answers = r.answers || {};
  Object.keys(answers).forEach(function (id) {
    if (id === 'handle') return;
    const a = answers[id];
    if (a && typeof a === 'object') {
      // rows and the difficulty plot: one column per row, e.g. curve: Red
      Object.keys(a).forEach(function (k) { row[id + ': ' + k] = a[k]; });
    } else {
      row[id] = a == null ? '' : a;
    }
  });
  return row;
}

// Raw text, as the tester wrote it. One cell holds up to 50,000 characters.
function sharedNotes(r) {
  return typeof r.sharedNotes === 'string' ? r.sharedNotes.slice(0, 45000) : '';
}

// Appends a row under headers that grow as new answer ids appear, so a
// rewritten question set never needs the sheet set up again.
function appendRow(ss, name, row) {
  const sheet = ss.getSheetByName(name) || ss.insertSheet(name);
  const keys = Object.keys(row);
  let headers = sheet.getLastColumn() > 0
    ? sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0]
    : [];
  const missing = keys.filter(function (k) { return headers.indexOf(k) === -1; });
  if (missing.length) {
    headers = headers.concat(missing);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  const values = headers.map(function (h) {
    const v = row[h];
    if (v == null) return '';
    // A leading = + - @ would be read as a formula; testers' words stay words.
    return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v;
  });
  sheet.appendRow(values);
}
