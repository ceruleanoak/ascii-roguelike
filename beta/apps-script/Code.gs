/**
 * Pure Rogue beta feedback — writes Beta Notebook reports into this sheet.
 *
 * One tab per kind of report, made on first use:
 *   margin   — notes written in the moment
 *   bug      — margin notes tagged "bug"
 *   debrief  — the formal Debrief, one row per hand-in, one column per answer
 *   notebook — testers' handed-in notebooks (notes, recipes, letters)
 *
 * Setup is in beta/README.md. This script only appends rows; it never reads
 * or changes anything else in the spreadsheet.
 */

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
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      if (report.kind === 'debrief') {
        appendRow(ss, 'debrief', debriefRow(report));
        if (report.notebook) appendRow(ss, 'notebook', notebookRow(report));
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
  return row;
}

function debriefRow(r) {
  const row = common(r);
  row.handle = (r.answers && r.answers.handle) || '';
  row.pages_answered = (r.pagesAnswered || []).join(', ');
  row.notebook_attached = r.notebook ? 'yes' : 'no';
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

function notebookRow(r) {
  const n = r.notebook || {};
  return {
    received: new Date(),
    tester: r.testerId || '',
    notes: n.notes || '',
    recipes: (n.recipes || []).map(function (x) { return '[' + x.a + '] + [' + x.b + '] = [' + x.out + ']' + (x.note ? '  ' + x.note : ''); }).join('\n'),
    letters: (n.letters || []).map(function (x) { return '[' + x.glyph + '] ' + (x.note || ''); }).join('\n'),
    kept_margin_notes: (n.keptMargins || []).map(function (m) { return (m.tags || []).join(', ') + ' | ' + (m.text || ''); }).join('\n'),
  };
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
