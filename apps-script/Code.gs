// KAIROS (Keeps An Intelligent Record Of Self): auto time + expense tracker backend. Paste into Extensions > Apps Script of your tracker spreadsheet.
var LEGEND = ['Sleep', 'School/Work', 'Study/Learning','Projects', 'Exercise', 'Faith', 'Social', 'Essentials', 'Rest', 'Wasted'];
var FOCUS = [1, 2, 3];
var DISTRACT_APPS = ['tiktok', 'instagram', 'youtube', 'reddit', 'x', 'facebook', 'mobile legends', 'genshin', 'clash'];
var MESSAGING_APPS = ['whatsapp', 'telegram', 'messages', 'discord', 'signal'];
var CATEGORIES = ['FOOD', 'TRANSPORT', 'EDUCATION', 'HEALTH', 'SHOPPING', 'MISCALLENEOUS'];
var EXPENSE_COL = { FOOD: 2, TRANSPORT: 3, EDUCATION: 4, HEALTH: 5, SHOPPING: 6, MISCALLENEOUS: 7 };
var EXPENSE_KEYWORDS = [ // first match wins
  [['grab', 'gojek', 'transitlink', 'simplygo', 'comfort'], 'TRANSPORT'],
  [['mcdonald', 'kopi', 'food', 'restaurant', 'cafe', 'foodpanda', 'deliveroo'], 'FOOD'],
  [['guardian', 'watsons', 'clinic', 'gym', 'hyrox'], 'HEALTH'],
  [['shopee', 'lazada', 'amazon', 'uniqlo'], 'SHOPPING'],
  [['book', 'nus', 'coursera'], 'EDUCATION']
];
var TIME_SHEET = 'TIME TRACKER', EXP_SHEET = 'EXPENDATURE TRACKER', LOG_SHEET = 'LOG'; // must match your tab names exactly
var DBS_SENDERS = ['ibanking.alert@dbs.com', 'paylah.alert@dbs.com']; // check the From: address of a DBS alert in your inbox and fix if different
var DBS_LABEL = 'kairos-logged';

// ---------- pure logic (testable in node) ----------
function _in(list, s) { return list.indexOf(String(s || '').toLowerCase().trim()) >= 0; }
function _eff(s) { return s.override != null ? s.override : s.base; }

function applyEvent(state, ev) {
  var s = { base: state.base, override: state.override == null ? null : state.override,
            overrideSource: state.overrideSource || null, phoneApp: state.phoneApp || null };
  var focus = FOCUS.indexOf(s.base) >= 0;
  if (ev.type === 'set') { s.base = ev.code; s.override = null; s.overrideSource = null; }
  else if (ev.type === 'wake') { if (s.base === 0) { s.base = 7; s.override = null; s.overrideSource = null; } } // no-op unless asleep: phone unlocks fire this all day
  else if (ev.type === 'app') {
    if (ev.state === 'open') {
      s.phoneApp = ev.app;
      if (focus && _in(MESSAGING_APPS, ev.app)) { s.override = 6; s.overrideSource = 'app'; }
      else if (focus && _in(DISTRACT_APPS, ev.app)) { s.override = 9; s.overrideSource = 'app'; }
    } else if (ev.state === 'close') {
      s.phoneApp = null;
      if (s.overrideSource === 'app' || s.overrideSource === 'camera') { s.override = null; s.overrideSource = null; }
    }
  } else if (ev.type === 'camera') {
    // ponytail: person-absent is ignored (only phone-in-frame counts); add if away-from-desk should matter.
    if (ev.phone && focus && s.override == null) {
      s.override = _in(MESSAGING_APPS, s.phoneApp) ? 6 : 9; s.overrideSource = 'camera';
    } else if (!ev.phone && s.overrideSource === 'camera') { s.override = null; s.overrideSource = null; }
  }
  return s;
}

// "12.5", 12.5, "S$12.50" or a whole bank notification ("You paid SGD 1,234.50 to GRAB on 02 Dec") -> number, else NaN.
function parseAmount(v) {
  var s = String(v == null ? '' : v);
  var m = s.match(/(?:S\$|SGD|\$)\s?([\d,]+(?:\.\d{1,2})?)/i) || s.match(/^\s*([\d,]+(?:\.\d+)?)\s*$/);
  return m ? Number(m[1].replace(/,/g, '')) : NaN;
}

// DBS alert email body -> {amount, merchant} for spending, else null (money in, or no amount).
function parseDbsAlert(body) {
  body = String(body || '');
  if (/received\s+(SGD|S\$)|credited to|incoming (paynow|transfer|fund)|refund/i.test(body)) return null;
  var amount = parseAmount(body);
  if (isNaN(amount) || amount <= 0) return null;
  var m = body.match(/To:[ \t]*(.*)/);
  return { amount: amount, merchant: m ? m[1].trim().slice(0, 80) : '' };
}

// events: sorted [{t, code}]. Returns 24 codes (or null) for the day starting dayStartMs.
// ponytail: assumes 24 fixed hours; DST days (none in Singapore) would drift.
function hourCodes(events, dayStartMs, nowMs) {
  var H = 3600000, pts = [], prior = null, out = [];
  events.forEach(function (e) { if (e.t <= dayStartMs) prior = e.code; });
  if (prior != null) pts.push({ t: dayStartMs, code: prior });
  events.forEach(function (e) { if (e.t > dayStartMs) pts.push(e); });
  for (var h = 0; h < 24; h++) {
    var hs = dayStartMs + h * H, he = Math.min(hs + H, nowMs), mins = {}, best = null, bm = 0;
    for (var i = 0; i < pts.length && he > hs; i++) {
      var a = Math.max(pts[i].t, hs), b = Math.min(i + 1 < pts.length ? pts[i + 1].t : Infinity, he);
      if (b > a) mins[pts[i].code] = (mins[pts[i].code] || 0) + (b - a);
    }
    for (var c in mins) if (mins[c] > bm) { bm = mins[c]; best = Number(c); }
    out.push(best);
  }
  return out;
}

// ---------- Apps Script glue ----------
function _props() { return PropertiesService.getScriptProperties(); }
function _load() {
  var raw = _props().getProperty('STATE');
  return raw ? JSON.parse(raw) : { base: 0, override: null, overrideSource: null, phoneApp: null };
}
function _ss() { return SpreadsheetApp.getActiveSpreadsheet(); }
function _sheet(name) {
  var sh = _ss().getSheetByName(name);
  if (!sh) throw new Error('No tab named "' + name + '". Tabs found: ' +
    _ss().getSheets().map(function (s) { return '"' + s.getName() + '"'; }).join(', ') +
    '. Rename the tab or fix the name at the top of Code.gs.');
  return sh;
}
function _str(v, n) { return typeof v === 'string' ? v.slice(0, n) : ''; }
function _out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function _view(s) { var e = _eff(s); return { ok: true, base: s.base, override: s.override, effective: e, label: LEGEND[e] }; }
function _authed(t) { var k = _props().getProperty('TOKEN'); return !!k && t === k; }

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (!_authed(p.token)) return _out({ ok: false, error: 'unauthorized' });
  var v = _view(_load()); v.legend = LEGEND; return _out(v);
}

function doPost(e) {
  var d;
  try { d = JSON.parse(e.postData.contents); } catch (x) { return _out({ ok: false, error: 'bad json' }); }
  if (!d || !_authed(d.token)) return _out({ ok: false, error: 'unauthorized' });
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var s = _load(), note = '', ev;
    if (d.type === 'set') {
      if (!(typeof d.code === 'number' && d.code % 1 === 0 && d.code >= 0 && d.code <= 9)) return _out({ ok: false, error: 'bad code' });
      ev = { type: 'set', code: d.code };
    } else if (d.type === 'wake') ev = { type: 'wake' };
    else if (d.type === 'app') {
      var app = _str(d.app, 40);
      if (!app || (d.state !== 'open' && d.state !== 'close')) return _out({ ok: false, error: 'bad app' });
      ev = { type: 'app', app: app, state: d.state }; note = app + ' ' + d.state;
    } else if (d.type === 'camera') ev = { type: 'camera', phone: d.phone === true };
    else if (d.type === 'expense') {
      var amt = parseAmount(d.amount != null ? d.amount : d.text); // `text` = forwarded bank notification
      if (!isFinite(amt) || amt <= 0 || amt > 1e6) return _out({ ok: false, error: 'bad amount' });
      var merchant = _str(d.merchant || d.text, 80), cat = _str(d.category, 20).toUpperCase();
      if (cat && CATEGORIES.indexOf(cat) < 0) return _out({ ok: false, error: 'bad category' });
      cat = cat || _categorize(merchant);
      _addExpense(amt, cat, merchant);
      _log(s, 'expense', amt + ' ' + cat + ' ' + merchant);
      return _out(_view(s));
    } else return _out({ ok: false, error: 'bad type' });
    var n = applyEvent(s, ev);
    _props().setProperty('STATE', JSON.stringify(n));
    if (_eff(n) !== _eff(s) || ev.type === 'set' || ev.type === 'wake') _log(n, ev.type, note);
    _writeRecent();
    return _out(_view(n));
  } finally { lock.releaseLock(); }
}

function _categorize(m) {
  m = m.toLowerCase();
  for (var i = 0; i < EXPENSE_KEYWORDS.length; i++)
    for (var j = 0; j < EXPENSE_KEYWORDS[i][0].length; j++)
      if (m.indexOf(EXPENSE_KEYWORDS[i][0][j]) >= 0) return EXPENSE_KEYWORDS[i][1];
  return 'MISCALLENEOUS';
}

function _logSheet() {
  var sh = _ss().getSheetByName(LOG_SHEET);
  if (!sh) sh = _ss().insertSheet(LOG_SHEET);
  if (sh.getLastRow() === 0) sh.appendRow(['time', 'effective', 'base', 'override', 'type', 'note']); // writeDay skips row 1
  return sh;
}
function _log(s, type, note) {
  _logSheet().appendRow([new Date(), _eff(s), s.base, s.override == null ? '' : s.override, type, note]);
}

function _dayRow(sheet, date) {
  var tz = _ss().getSpreadsheetTimeZone(), want = Utilities.formatDate(date, tz, 'yyyy-MM-dd');
  var col = sheet.getRange(2, 1, 366, 1).getValues();
  for (var i = 0; i < col.length; i++)
    if (col[i][0] instanceof Date && Utilities.formatDate(col[i][0], tz, 'yyyy-MM-dd') === want) return i + 2;
  return 0;
}

function _addExpense(amt, cat, merchant, date) {
  var sh = _sheet(EXP_SHEET), row = _dayRow(sh, date || new Date());
  if (!row) throw new Error('date not found in expense sheet');
  var c = sh.getRange(row, EXPENSE_COL[cat]);
  c.setValue((Number(c.getValue()) || 0) + amt);
  if (merchant) {
    var n = sh.getRange(row, 9), old = String(n.getValue() || '');
    n.setValue(old ? old + '; ' + merchant : merchant);
  }
}

function importDbsEmails() {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var query = 'from:(' + DBS_SENDERS.join(' OR ') + ') -label:' + DBS_LABEL + ' newer_than:7d';
    var label = GmailApp.getUserLabelByName(DBS_LABEL) || GmailApp.createLabel(DBS_LABEL);
    // alerts share a subject so Gmail threads them: a new alert re-surfaces an already-labelled thread, hence the DBS_LAST watermark
    var last = Number(_props().getProperty('DBS_LAST')) || 0, max = last;
    GmailApp.search(query, 0, 50).forEach(function (thread) {
      thread.getMessages().forEach(function (msg) {
        var t = msg.getDate().getTime();
        if (t <= last) return;
        if (t > max) max = t;
        var p = parseDbsAlert(msg.getPlainBody());
        if (!p) { console.log('unparsed: ' + msg.getSubject()); return; }
        try { _addExpense(p.amount, _categorize(p.merchant), p.merchant || 'DBS', msg.getDate()); }
        catch (x) { console.error('import failed: ' + msg.getSubject() + ': ' + x); }
      });
      thread.addLabel(label); // also when unparseable/failed, so it isn't retried forever
    });
    if (max > last) _props().setProperty('DBS_LAST', String(max));
  } finally { lock.releaseLock(); }
}

function writeDay(date) {
  var tz = _ss().getSpreadsheetTimeZone();
  var start = Utilities.parseDate(Utilities.formatDate(date, tz, 'yyyy-MM-dd'), tz, 'yyyy-MM-dd').getTime();
  var sh = _sheet(TIME_SHEET), row = _dayRow(sh, date);
  if (!row) return;
  // ponytail: reads whole log each time; fine for a year of events, trim if it gets slow.
  var rows = _logSheet().getDataRange().getValues().slice(1);
  var events = rows.filter(function (r) { return r[0] instanceof Date; })
    .map(function (r) { return { t: r[0].getTime(), code: Number(r[1]) }; })
    .sort(function (a, b) { return a.t - b.t; });
  var codes = hourCodes(events, start, Date.now());
  codes.forEach(function (c, h) { if (c != null) sh.getRange(row, 2 + h).setValue(c); });
}
function _writeRecent() { var now = new Date(); writeDay(now); writeDay(new Date(now.getTime() - 86400000)); }
function tick() { _writeRecent(); }

function installTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (['tick', 'importDbsEmails'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('tick').timeBased().everyHours(1).create();
  ScriptApp.newTrigger('importDbsEmails').timeBased().everyMinutes(15).create();
}

// Trial run before 2027: fills 2026 dates so today's row exists. Run setupYear() on 1 Jan to reset for 2027.
function setupTrial2026() { setupYear(2026); }

function setupYear(year) {
  year = year || 2027;
  var n = ((year % 4 === 0 && year % 100 !== 0) || year % 400 === 0) ? 366 : 365;
  var dates = [];
  for (var i = 0; i < n; i++) dates.push([new Date(year, 0, 1 + i)]);
  [TIME_SHEET, EXP_SHEET].forEach(function (name) {
    var sh = _sheet(name), last = sh.getMaxRows();
    if (last > n + 1) sh.getRange(n + 2, 1, last - n - 1, 1).clearContent();
    sh.getRange(2, 1, n, 1).setValues(dates);
  });
  var t = _sheet(TIME_SHEET), x = _sheet(EXP_SHEET);
  t.getRange(2, 2, t.getMaxRows() - 1, 25).clearContent(); // B:Z
  x.getRange(2, 2, x.getMaxRows() - 1, 6).clearContent();  // B:G
  x.getRange(2, 9, x.getMaxRows() - 1, 1).clearContent();  // I
  t.getRange('AA2:AB11').setValues(LEGEND.map(function (l, i) { return [i, l]; }));
}

if (typeof module !== 'undefined') module.exports = { applyEvent: applyEvent, hourCodes: hourCodes, parseAmount: parseAmount, parseDbsAlert: parseDbsAlert, LEGEND: LEGEND };
