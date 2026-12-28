/**
 * SSC CGL Study Tracker - Google Sheets backend
 * ---------------------------------------------
 * Paste this whole file into the Apps Script editor attached to your tracker
 * spreadsheet (Extensions > Apps Script), change SECRET below, then deploy it
 * as a web app. SETUP.md walks through the clicks.
 *
 * What it does
 *   doPost  - the tracker sends one day (or one weekly review) and this
 *             appends it, or overwrites the row that already holds that date.
 *   doGet   - returns the whole history as JSON so any device can load it.
 *
 * One row per date, one flat sheet, headers written on first run.
 */

/* ------------------------------------------------------------------ */
/* CHANGE THIS LINE. Pick any long random string and use the same one  */
/* in the tracker's Settings screen.                                   */
/* ------------------------------------------------------------------ */
var SECRET = 'REPLACE_WITH_YOUR_OWN_SECRET';

var SHEET_DAYS = 'Days';
var SHEET_WEEKS = 'Weekly review';

/* Column order of the Days sheet. Keep the two lists in step. */
var DAY_HEADERS = [
  'date', 'hours', 'sleep', 'energy', 'gym', 'diet',
  'mock_total', 'mock_english', 'mock_reasoning', 'mock_maths', 'mock_gk',
  'mock_negatives', 'mock_paper',
  'err_concept', 'err_calculation', 'err_silly', 'err_time',
  'weak_topic', 'tomorrow_first_block',
  'maths_hours', 'maths_pyq', 'maths_topic', 'maths_revised',
  'reasoning_hours', 'reasoning_pyq', 'reasoning_topic', 'reasoning_revised',
  'english_hours', 'english_pyq', 'english_topic', 'english_revised',
  'gk_hours', 'gk_pyq', 'gk_topic', 'gk_revised',
  'notes', 'updated_at', 'synced_at',
  'maths_revised_topic', 'reasoning_revised_topic', 'english_revised_topic', 'gk_revised_topic'
];

var WEEK_HEADERS = [
  'week_start', 'week_label', 'q1_what_cost_marks', 'q2_what_changes',
  'q3_did_you_keep_last_week', 'updated_at', 'synced_at'
];

/* ------------------------------------------------------------------ */
/* Entry points                                                        */
/* ------------------------------------------------------------------ */

function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    if (!secretOk_(p.secret)) return reply_(e, { ok: false, error: 'Wrong or missing secret.' });
    ensureSheets_();
    var payload = {
      ok: true,
      version: 1,
      days: readDays_(),
      weeks: readWeeks_(),
      serverTime: new Date().toISOString()
    };
    return reply_(e, payload);
  } catch (err) {
    return reply_(e, { ok: false, error: String(err && err.message || err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
  } catch (lockErr) {
    return reply_(e, { ok: false, error: 'Server busy, try again.' });
  }
  try {
    var raw = (e && e.postData && e.postData.contents) || '';
    var body = {};
    try {
      body = JSON.parse(raw);
    } catch (parseErr) {
      return reply_(e, { ok: false, error: 'Body was not JSON.' });
    }
    if (!secretOk_(body.secret)) return reply_(e, { ok: false, error: 'Wrong or missing secret.' });

    ensureSheets_();

    if (body.type === 'week') return reply_(e, saveWeek_(body.record || {}));
    if (body.type === 'delete') return reply_(e, deleteDay_(body.date));
    return reply_(e, saveDay_(body.record || {}));
  } catch (err) {
    return reply_(e, { ok: false, error: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

/* Run this once from the editor after deploying, to check the sheet is wired up. */
function checkSetup() {
  ensureSheets_();
  var days = readDays_();
  var weeks = readWeeks_();
  var msg = 'Setup looks OK.\n\nDays sheet: ' + Object.keys(days).length + ' rows\n' +
            'Weekly review: ' + Object.keys(weeks).length + ' rows\n' +
            'Secret is ' + (SECRET.indexOf('REPLACE_WITH') === 0 ? 'STILL THE PLACEHOLDER - change it!' : 'set.');
  Logger.log(msg);
  return msg;
}

/* ------------------------------------------------------------------ */
/* Days                                                                */
/* ------------------------------------------------------------------ */

function saveDay_(rec) {
  var date = cleanDate_(rec.date);
  if (!date) return { ok: false, error: 'Record has no valid date.' };

  var sheet = getSheet_(SHEET_DAYS, DAY_HEADERS);
  var last = sheet.getLastRow();
  var incoming = toDayRow_(rec, date);
  var incomingUpdated = String(incoming[DAY_HEADERS.indexOf('updated_at')] || '');

  if (last > 1) {
    var dates = sheet.getRange(2, 1, last - 1, 1).getValues();
    for (var i = 0; i < dates.length; i++) {
      if (cleanDate_(dates[i][0]) === date) {
        var rowIndex = i + 2;
        var storedUpdated = String(sheet.getRange(rowIndex, DAY_HEADERS.indexOf('updated_at') + 1).getValue() || '');
        if (storedUpdated && incomingUpdated && storedUpdated > incomingUpdated) {
          return { ok: true, action: 'skipped', date: date, note: 'Sheet already holds a newer copy.' };
        }
        sheet.getRange(rowIndex, 1, 1, DAY_HEADERS.length).setValues([incoming]);
        return { ok: true, action: 'updated', date: date, row: rowIndex };
      }
    }
  }
  sheet.appendRow(incoming);
  return { ok: true, action: 'appended', date: date, row: sheet.getLastRow() };
}

function deleteDay_(date) {
  var d = cleanDate_(date);
  if (!d) return { ok: false, error: 'No date to delete.' };
  var sheet = getSheet_(SHEET_DAYS, DAY_HEADERS);
  var last = sheet.getLastRow();
  if (last > 1) {
    var dates = sheet.getRange(2, 1, last - 1, 1).getValues();
    for (var i = 0; i < dates.length; i++) {
      if (cleanDate_(dates[i][0]) === d) {
        sheet.deleteRow(i + 2);
        return { ok: true, action: 'deleted', date: d };
      }
    }
  }
  return { ok: true, action: 'nothing', date: d };
}

function readDays_() {
  var sheet = getSheet_(SHEET_DAYS, DAY_HEADERS);
  var last = sheet.getLastRow();
  var out = {};
  if (last < 2) return out;
  var values = sheet.getRange(2, 1, last - 1, DAY_HEADERS.length).getValues();
  for (var i = 0; i < values.length; i++) {
    var rec = fromDayRow_(values[i]);
    if (rec && rec.date) out[rec.date] = rec;
  }
  return out;
}

function toDayRow_(rec, date) {
  var mock = rec.mock || {};
  var err = rec.errors || {};
  var sub = rec.subjects || {};
  function s(name) { return sub[name] || {}; }
  return [
    date,
    numOrBlank_(rec.hours),
    numOrBlank_(rec.sleep),
    numOrBlank_(rec.energy),
    boolOrBlank_(rec.gym),
    text_(rec.diet),
    numOrBlank_(mock.total),
    numOrBlank_(mock.en),
    numOrBlank_(mock.re),
    numOrBlank_(mock.ma),
    numOrBlank_(mock.gk),
    numOrBlank_(mock.neg),
    text_(mock.paper),
    numOrBlank_(err.concept),
    numOrBlank_(err.calc),
    numOrBlank_(err.silly),
    numOrBlank_(err.time),
    text_(rec.weakTopic),
    text_(rec.tomorrowFirst),
    numOrBlank_(s('maths').hours),
    numOrBlank_(s('maths').pyq),
    text_(s('maths').topic),
    boolOrBlank_(s('maths').revised),
    numOrBlank_(s('reasoning').hours),
    numOrBlank_(s('reasoning').pyq),
    text_(s('reasoning').topic),
    boolOrBlank_(s('reasoning').revised),
    numOrBlank_(s('english').hours),
    numOrBlank_(s('english').pyq),
    text_(s('english').topic),
    boolOrBlank_(s('english').revised),
    numOrBlank_(s('gk').hours),
    numOrBlank_(s('gk').pyq),
    text_(s('gk').topic),
    boolOrBlank_(s('gk').revised),
    text_(rec.notes),
    text_(rec.updatedAt) || new Date().toISOString(),
    new Date().toISOString(),
    text_(s('maths').revisedTopic),
    text_(s('reasoning').revisedTopic),
    text_(s('english').revisedTopic),
    text_(s('gk').revisedTopic)
  ];
}

function fromDayRow_(row) {
  var date = cleanDate_(row[0]);
  if (!date) return null;
  var mockTaken = row[6] !== '' || row[7] !== '' || row[8] !== '' || row[9] !== '' || row[10] !== '';
  return {
    date: date,
    hours: numOrNull_(row[1]),
    sleep: numOrNull_(row[2]),
    energy: numOrNull_(row[3]),
    gym: boolOrNull_(row[4]),
    diet: text_(row[5]) || null,
    mock: {
      taken: mockTaken,
      total: numOrNull_(row[6]),
      en: numOrNull_(row[7]),
      re: numOrNull_(row[8]),
      ma: numOrNull_(row[9]),
      gk: numOrNull_(row[10]),
      neg: numOrNull_(row[11]),
      paper: text_(row[12])
    },
    errors: {
      concept: numOrNull_(row[13]),
      calc: numOrNull_(row[14]),
      silly: numOrNull_(row[15]),
      time: numOrNull_(row[16])
    },
    weakTopic: text_(row[17]),
    tomorrowFirst: text_(row[18]),
    subjects: {
      maths: { hours: numOrNull_(row[19]), pyq: numOrNull_(row[20]), topic: text_(row[21]), revised: boolOrNull_(row[22]), revisedTopic: text_(row[38]) },
      reasoning: { hours: numOrNull_(row[23]), pyq: numOrNull_(row[24]), topic: text_(row[25]), revised: boolOrNull_(row[26]), revisedTopic: text_(row[39]) },
      english: { hours: numOrNull_(row[27]), pyq: numOrNull_(row[28]), topic: text_(row[29]), revised: boolOrNull_(row[30]), revisedTopic: text_(row[40]) },
      gk: { hours: numOrNull_(row[31]), pyq: numOrNull_(row[32]), topic: text_(row[33]), revised: boolOrNull_(row[34]), revisedTopic: text_(row[41]) },
    },
    notes: text_(row[35]),
    updatedAt: text_(row[36]) || null
  };
}

/* ------------------------------------------------------------------ */
/* Weekly review                                                       */
/* ------------------------------------------------------------------ */

function saveWeek_(rec) {
  var start = cleanDate_(rec.weekStart);
  if (!start) return { ok: false, error: 'Week has no valid start date.' };

  var sheet = getSheet_(SHEET_WEEKS, WEEK_HEADERS);
  var row = [
    start,
    text_(rec.label),
    text_(rec.q1),
    text_(rec.q2),
    text_(rec.q3),
    text_(rec.updatedAt) || new Date().toISOString(),
    new Date().toISOString()
  ];

  var last = sheet.getLastRow();
  if (last > 1) {
    var starts = sheet.getRange(2, 1, last - 1, 1).getValues();
    for (var i = 0; i < starts.length; i++) {
      if (cleanDate_(starts[i][0]) === start) {
        sheet.getRange(i + 2, 1, 1, WEEK_HEADERS.length).setValues([row]);
        return { ok: true, action: 'updated', weekStart: start };
      }
    }
  }
  sheet.appendRow(row);
  return { ok: true, action: 'appended', weekStart: start };
}

function readWeeks_() {
  var sheet = getSheet_(SHEET_WEEKS, WEEK_HEADERS);
  var last = sheet.getLastRow();
  var out = {};
  if (last < 2) return out;
  var values = sheet.getRange(2, 1, last - 1, WEEK_HEADERS.length).getValues();
  for (var i = 0; i < values.length; i++) {
    var start = cleanDate_(values[i][0]);
    if (!start) continue;
    out[start] = {
      weekStart: start,
      label: text_(values[i][1]),
      q1: text_(values[i][2]),
      q2: text_(values[i][3]),
      q3: text_(values[i][4]),
      updatedAt: text_(values[i][5]) || null
    };
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Plumbing                                                            */
/* ------------------------------------------------------------------ */

function secretOk_(given) {
  if (!SECRET || SECRET.indexOf('REPLACE_WITH') === 0) return false;
  return String(given || '') === SECRET;
}

function getSheet_(name, headers) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('This script must be attached to the tracker spreadsheet.');
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  } else {
    // Preserve existing column positions and append any newly introduced headers.
    // This upgrades an older Days sheet without shifting its saved rows.
    var width = Math.max(sheet.getLastColumn(), 1);
    var current = sheet.getRange(1, 1, 1, width).getValues()[0];
    var present = {};
    current.forEach(function(h) { if (h !== '' && h !== null) present[String(h)] = true; });
    var missing = headers.filter(function(h) { return !present[h]; });
    if (missing.length) {
      var lastHeader = current.length;
      while (lastHeader > 0 && (current[lastHeader - 1] === '' || current[lastHeader - 1] === null)) lastHeader--;
      var requiredColumns = lastHeader + missing.length;
      var maxColumns = sheet.getMaxColumns();
      if (maxColumns < requiredColumns) sheet.insertColumnsAfter(maxColumns, requiredColumns - maxColumns);
      sheet.getRange(1, lastHeader + 1, 1, missing.length).setValues([missing]).setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
  }
  return sheet;
}

function ensureSheets_() {
  getSheet_(SHEET_DAYS, DAY_HEADERS);
  getSheet_(SHEET_WEEKS, WEEK_HEADERS);
}

function reply_(e, obj) {
  var callback = e && e.parameter && e.parameter.callback;
  var json = JSON.stringify(obj);
  if (callback) {
    // Fallback path for browsers that block cross-origin reads: a <script> tag
    // can still load this, and the page reads the result from the callback.
    return ContentService
      .createTextOutput(String(callback).replace(/[^A-Za-z0-9_.$]/g, '') + '(' + json + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

function cleanDate_(v) {
  if (v === null || v === undefined || v === '') return '';
  if (Object.prototype.toString.call(v) === '[object Date]') {
    return Utilities.formatDate(v, Session.getScriptTimeZone() || 'Asia/Kolkata', 'yyyy-MM-dd');
  }
  var s = String(v).trim();
  var m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[1] + '-' + m[2] + '-' + m[3] : '';
}

function numOrBlank_(v) {
  if (v === null || v === undefined || v === '') return '';
  var n = Number(v);
  return isNaN(n) ? '' : n;
}

function numOrNull_(v) {
  if (v === null || v === undefined || v === '') return null;
  var n = Number(v);
  return isNaN(n) ? null : n;
}

function boolOrBlank_(v) {
  if (v === true || v === 'true' || v === 'yes' || v === 1 || v === '1') return 'yes';
  if (v === false || v === 'false' || v === 'no' || v === 0 || v === '0') return 'no';
  return '';
}

function boolOrNull_(v) {
  if (v === true || v === 'true' || v === 'yes' || v === 1 || v === '1') return true;
  if (v === false || v === 'false' || v === 'no' || v === 0 || v === '0') return false;
  return null;
}

function text_(v) {
  if (v === null || v === undefined) return '';
  return String(v).slice(0, 2000);
}
