// KAIROS (Keeps An Intelligent Record Of Self): auto time + expense tracker backend. Paste into Extensions > Apps Script of your tracker spreadsheet.
var LEGEND = ['Sleep', 'School/Work', 'Study/Learning','Projects', 'Exercise', 'Faith', 'Social', 'Essentials', 'Rest', 'Wasted'];
var FOCUS = [1, 2, 3];
var DISTRACT_APPS = ['tiktok', 'instagram', 'youtube', 'reddit', 'x', 'facebook', 'mobile legends: bang bang', 'genshin impact', 'clash royale', 'clash of clans'];
var MESSAGING_APPS = ['whatsapp', 'telegram', 'messages', 'discord', 'signal'];
var QUIET = [0, 5]; // [from, to) hours (spreadsheet time zone) in which a phone unlock does not end Sleep
var STALE_H = 12; // an activity with no update for this long stops filling hours (they stay blank)
var CATEGORIES = ['FOOD', 'TRANSPORT', 'EDUCATION', 'HEALTH', 'SHOPPING', 'MISCALLENEOUS'];
var EXPENSE_COL = { FOOD: 2, TRANSPORT: 3, EDUCATION: 4, HEALTH: 5, SHOPPING: 6, MISCALLENEOUS: 7 };
var EXPENSE_KEYWORDS = [ // matched at the start of a word; first match wins
  [['grabfood', 'seafood', 'fairprice', 'cold storage', 'sheng siong', 'mcdonald', 'kopi', 'food', 'restaurant', 'cafe', 'foodpanda', 'deliveroo',
    'cake', 'juice', 'beverage', 'bakery', 'coffee', 'noodle', 'chicken', 'rice', 'cuisine', 'snack', 'mr bean'], 'FOOD'],
  [['grab', 'gojek', 'transitlink', 'simplygo', 'comfort', 'bus/mrt'], 'TRANSPORT'],
  [['guardian', 'watsons', 'clinic', 'gym', 'hyrox'], 'HEALTH'],
  [['shopee', 'lazada', 'amazon', 'uniqlo'], 'SHOPPING'],
  [['books', 'bookstore', 'bookshop', 'nus', 'coursera'], 'EDUCATION']
];
var PLAN_WORDS = [ // timetable label -> legend code; whole words, first match wins
  [0, 'lights out|sleep|taps'], [4, 'exercise|stretch|gym|judo|mma|run'], [5, 'qt|church|svc'], [1, 'work|lec|tut|lab|sec'],
  [6, 'relationship|social'], [3, 'projects?'], [2, 'study|read|review|revision|homework|preread(ing)?|pre-reading'],
  [7, 'reveille|wash|breakfast|brunch|lunch|dinner|tea|travel|laundry|chores|grocery|groceries|errands|admin|journal|plan|planning'],
  [8, 'rest|break|leisure']
];
var TIME_SHEET = 'TIME TRACKER', EXP_SHEET = 'EXPENDATURE TRACKER', LOG_SHEET = 'LOG'; // must match your tab names exactly
var LEDGER_SHEET = 'EXPENSE LOG'; // created automatically
var DBS_SENDERS = ['ibanking.alert@dbs.com', 'paylah.alert@dbs.com']; // check the From: address of a DBS alert in your inbox and fix if different
var DBS_LABEL = 'kairos-logged';
var FOREIGN = 'USD|EUR|GBP|JPY|AUD|NZD|CAD|CHF|CNY|HKD|TWD|KRW|THB|MYR|IDR|PHP|VND|INR';
var SIGNS = { 'US$': 'USD', 'A$': 'AUD', 'HK$': 'HKD', 'NT$': 'TWD', '\u20AC': 'EUR', '\u00A3': 'GBP' };

// ---------- pure logic (testable in node) ----------
function _norm(s) { return String(s || '').toLowerCase().trim(); }
function _in(list, s) { return list.indexOf(_norm(s)) >= 0; }
function _eff(s) { return s.override != null ? s.override : s.base; }
function _round(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }
function _safe(s) { return /^[=+\-@]/.test(s) ? "'" + s : s; } // outside text must never become a formula

function isQuiet(h) { return QUIET[0] <= QUIET[1] ? h >= QUIET[0] && h < QUIET[1] : h >= QUIET[0] || h < QUIET[1]; }

// client timestamp of an offline-queued item, trusted only if at most maxAge old (default 48h)
function eventTime(t, now, maxAge) { return typeof t === 'number' && isFinite(t) && t <= now && t >= now - (maxAge || 172800000) ? t : now; }

function applyEvent(state, ev) {
  var s = Object.assign({}, state, { override: state.override == null ? null : state.override,
            overrideSource: state.overrideSource || null, phoneApp: state.phoneApp || null });
  var focus = FOCUS.indexOf(s.base) >= 0;
  function clear() { s.override = null; s.overrideSource = null; }
  if (ev.type === 'set') { s.base = ev.code; s.baseT = ev.t; clear(); }
  else if (ev.type === 'wake') { if (s.base === 0) { s.base = 7; s.baseT = ev.t; clear(); } } // no-op unless asleep: phone unlocks fire this all day
  else if (ev.type === 'app') {
    if (ev.state === 'open') {
      s.phoneApp = ev.app;
      var msg = _in(MESSAGING_APPS, ev.app);
      if (msg || _in(DISTRACT_APPS, ev.app)) {
        if (focus) { s.override = msg ? 6 : 9; s.overrideSource = 'app'; }
      } else if (s.overrideSource === 'app') clear(); // the foreground app changed
    } else if (ev.state === 'close' && _norm(ev.app) === _norm(s.phoneApp)) { // a late close of an earlier app is ignored
      s.phoneApp = null;
      if (s.overrideSource === 'app' || s.overrideSource === 'camera') clear();
    }
  } else if (ev.type === 'camera') {
    // ponytail: person-absent is ignored (only phone-in-frame counts); add if away-from-desk should matter.
    if (ev.phone && focus && s.override == null) {
      s.override = _in(MESSAGING_APPS, s.phoneApp) ? 6 : 9; s.overrideSource = 'camera';
    } else if (!ev.phone && s.overrideSource === 'camera') clear();
  }
  return s;
}

// 12.5, "S$12.50", "USD20" or a whole bank notification -> {amount, currency}, else null. SGD wins over foreign amounts.
function parseMoney(v) {
  var s = String(v == null ? '' : v).trim(), num = '\\s?(\\d[\\d,]*(?:\\.\\d+)?)', m;
  var n = function (x) { return Number(x.replace(/,/g, '')); };
  if (/^\d[\d,]*(\.\d+)?$/.test(s)) return { amount: n(s), currency: 'SGD' };
  m = s.match(new RegExp('(?<![A-Za-z])(?:S\\$|SGD|\\$)' + num, 'i'));
  if (m) return { amount: n(m[1]), currency: 'SGD' };
  m = s.match(new RegExp('(?<![A-Za-z])(US\\$|A\\$|HK\\$|NT\\$|\u20AC|\u00A3|' + FOREIGN + ')' + num, 'i'));
  if (!m) return null;
  var c = m[1].toUpperCase();
  return { amount: n(m[2]), currency: SIGNS[c] || c };
}

// DBS alert email body -> {amount, currency, merchant} for spending, else null (money in, or no amount).
function parseDbsAlert(body) {
  body = String(body || '');
  if (new RegExp('received\\s+(SGD|S\\$|US\\$|' + FOREIGN + ')|credited to|incoming (paynow|transfer|fund)|refund', 'i').test(body)) return null;
  var line = body.match(/Amount:[ \t]*(\S.*)/i);
  var p = parseMoney(line ? line[1] : body);
  if (!p || !(p.amount > 0)) return null;
  var m = body.match(/To:[ \t]*(.*)/);
  p.merchant = m ? m[1].trim().slice(0, 80) : '';
  return p;
}

function _categorize(m) {
  for (var i = 0; i < EXPENSE_KEYWORDS.length; i++)
    if (new RegExp('(^|[^a-z0-9])(' + EXPENSE_KEYWORDS[i][0].join('|') + ')', 'i').test(m)) return EXPENSE_KEYWORDS[i][1];
  return 'MISCALLENEOUS';
}

// The same payment seen twice (phone notification + DBS email). rows: ledger rows; each can absorb one duplicate.
function findDuplicate(rows, e) {
  var taken = {};
  rows.forEach(function (r) { if (r.dupOf) taken[r.dupOf] = true; });
  return rows.filter(function (r) {
    return r.status === 'ok' && !taken[r.id] && r.id !== e.id &&
      ((r.source === 'dbs' && e.source === 'notification') || (r.source === 'notification' && e.source === 'dbs')) &&
      Math.abs(r.amount - e.amount) < 0.005 && Math.abs(r.t - e.t) <= 600000;
  })[0] || null;
}

// events: sorted [{t, code}]. Returns 24 codes (or null) for the day starting dayStartMs.
// ponytail: assumes 24 fixed hours; DST days (none in Singapore) would drift.
function hourCodes(events, dayStartMs, nowMs) {
  var H = 3600000, pts = events, out = [];
  for (var h = 0; h < 24; h++) {
    var hs = dayStartMs + h * H, he = Math.min(hs + H, nowMs), mins = {}, best = null, bm = 0;
    for (var i = 0; i < pts.length && he > hs; i++) {
      var a = Math.max(pts[i].t, hs), b = Math.min(i + 1 < pts.length ? pts[i + 1].t : Infinity, pts[i].t + STALE_H * H, he);
      if (b > a) mins[pts[i].code] = (mins[pts[i].code] || 0) + (b - a);
    }
    for (var c in mins) if (mins[c] > bm) { bm = mins[c]; best = Number(c); }
    out.push(best);
  }
  return out;
}

function planCode(label) {
  for (var i = 0; i < PLAN_WORDS.length; i++)
    if (new RegExp('\\b(' + PLAN_WORDS[i][1] + ')\\b', 'i').test(label || '')) return PLAN_WORDS[i][0];
  return null;
}

// "06:30" / "6:30 PM" -> half-hour slot 0..47, else -1
function _slot(t) {
  var m = String(t).trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]m)?$/i);
  if (!m) return -1;
  var h = m[3] ? Number(m[1]) % 12 + (m[3].toLowerCase() === 'pm' ? 12 : 0) : Number(m[1]);
  return h < 24 ? h * 2 + (Number(m[2]) >= 30 ? 1 : 0) : -1;
}

// times + labels of one timetable column -> 48 half-hour codes; times outside the listed rows are sleep
function planDay(times, labels) {
  var out = [];
  for (var i = 0; i < 48; i++) out.push(0);
  times.forEach(function (t, i) { if (_slot(t) >= 0) out[_slot(t)] = planCode(labels[i]); });
  return out;
}

function daySummary(hours, plan) {
  var filled = 0, waking = 0, good = 0, hit = 0;
  hours.forEach(function (c, h) {
    if (c == null) return;
    if (c !== 0) { waking++; if (c >= 1 && c <= 4) good++; }
    if (!plan || (plan[2 * h] == null && plan[2 * h + 1] == null)) return;
    filled++;
    if (c === plan[2 * h] || c === plan[2 * h + 1]) hit++;
  });
  return { efficiency: waking ? good / waking : null, match: filled ? hit / filled : null };
}

// ---------- Apps Script glue ----------
function _props() { return PropertiesService.getScriptProperties(); }
function _load(raw) {
  if (raw === undefined) raw = _props().getProperty('STATE');
  return raw ? JSON.parse(raw) : { base: 0, override: null, overrideSource: null, phoneApp: null };
}
function _save(s) { _props().setProperty('STATE', JSON.stringify(s)); }
function _ss() { return SpreadsheetApp.getActiveSpreadsheet(); }
var _tzMemo; // globals live for one execution only
function _tz() { return _tzMemo || (_tzMemo = _ss().getSpreadsheetTimeZone()); }
function _sheet(name) {
  var sh = _ss().getSheetByName(name);
  if (!sh) throw new Error('No tab named "' + name + '". Tabs found: ' +
    _ss().getSheets().map(function (s) { return '"' + s.getName() + '"'; }).join(', ') +
    '. Rename the tab or fix the name at the top of Code.gs.');
  return sh;
}
function _str(v, n) { return typeof v === 'string' ? v.slice(0, n) : ''; }
function _out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function _view(s) {
  var e = _eff(s);
  return { ok: true, base: s.base, override: s.override, effective: e, label: LEGEND[e], legend: LEGEND, stale: !(Date.now() - s.baseT < STALE_H * 3600000) };
}
function _authed(t) { var k = _props().getProperty('TOKEN'); return !!k && t === k; }
function _retry(x) { console.error(x); return { ok: false, error: String((x && x.message) || x), retry: true }; }

function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    var props = _props().getProperties();
    if (!props.TOKEN || p.token !== props.TOKEN) return _out({ ok: false, error: 'unauthorized' });
    var v = _view(_load(props.STATE || null));
    if (p.today === '1') v.today = _today(props.TIMETABLE || '');
    return _out(v);
  } catch (x) { return _out(_retry(x)); }
}

function doPost(e) {
  var d, lock, locked = false;
  try { d = JSON.parse(e.postData.contents); } catch (x) { return _out({ ok: false, error: 'bad json' }); }
  try {
    if (!d || !_authed(d.token)) return _out({ ok: false, error: 'unauthorized' });
    lock = LockService.getScriptLock();
    lock.waitLock(20000);
    locked = true;
    var res = _handle(d);
    SpreadsheetApp.flush(); // so a failed write is reported here, and the next request sees this one
    return _out(res);
  } catch (x) {
    return _out(_retry(x));
  } finally { if (locked) lock.releaseLock(); }
}

function _handle(d) {
  var now = Date.now(), bad = function (m) { return { ok: false, error: m }; };
  if (d.type === 'expense') {
    var money = parseMoney(d.amount != null ? d.amount : d.text); // `text` = forwarded bank notification
    if (!money || !(money.amount > 0) || money.amount > (money.currency === 'SGD' ? 1e6 : 1e10)) return bad('bad amount');
    var merchant = _str(d.merchant || d.text, 80), cat = _str(d.category, 20).toUpperCase();
    if (cat && CATEGORIES.indexOf(cat) < 0) return bad('bad category');
    var rec = _record({ id: _str(d.id, 64) || Utilities.getUuid(), t: eventTime(d.t, now, 31 * 86400000), money: money,
      category: cat || _categorize(merchant), merchant: merchant, source: d.text ? 'notification' : 'web' });
    var v = _view(_load());
    v.expense = { id: rec.id, amount: rec.amount, category: rec.category, status: rec.status };
    return v;
  }
  if (d.type === 'undo' || d.type === 'restore') {
    var id = _str(d.id, 64), row = _ledgerRows(500).filter(function (r) { return r.id === id; })[0];
    if (!row) return bad('not found');
    if (d.type === 'undo' && row.status === 'ok') _bump(row, -1, 'undone');
    if (d.type === 'restore' && (row.status === 'undone' || row.status === 'duplicate')) _bump(row, 1, 'ok');
    return _view(_load());
  }
  if (d.type === 'timetable') {
    var name = _str(d.name, 100);
    if (name && _timetables().indexOf(name) < 0) return bad('no such timetable');
    _props().setProperty('TIMETABLE', name);
    return _view(_load());
  }

  var s = _load(), note = '', ev;
  if (d.type === 'set') {
    if (!(typeof d.code === 'number' && d.code % 1 === 0 && d.code >= 0 && d.code <= 9)) return bad('bad code');
    ev = { type: 'set', code: d.code, t: eventTime(d.t, now) };
  } else if (d.type === 'wake') {
    if (isQuiet(Number(Utilities.formatDate(new Date(now), _tz(), 'H')))) return _view(s);
    ev = { type: 'wake', t: now };
  } else if (d.type === 'app') {
    var app = _str(d.app, 40);
    if (!app || (d.state !== 'open' && d.state !== 'close')) return bad('bad app');
    ev = { type: 'app', app: app, state: d.state }; note = app + ' ' + d.state;
  } else if (d.type === 'camera') ev = { type: 'camera', phone: d.phone === true };
  else return bad('bad type');

  var n = applyEvent(s, ev);
  // Sheets are written (and flushed) before STATE everywhere: if a write fails, the retry still sees a change and redoes both.
  if (ev.type === 'set' && ev.t < now - 60000) { // replayed offline tap
    if (ev.t === s.baseT && s.base === ev.code) { _fill(ev.t); return _view(s); } // already applied; finish the grid
    if (ev.t < (s.baseT || 0)) { // something newer was chosen since: history only
      _fill(ev.t, [{ t: ev.t, code: ev.code }]);
      _log({ base: ev.code, override: null }, 'set', 'offline', ev.t);
      return _view(s);
    }
    _fill(ev.t, [{ t: ev.t, code: ev.code }, { t: now, code: ev.code }]);
    _log(n, 'set', 'offline', ev.t);
    _log(n, 'set', 'offline', now); // again at now, so override rows logged in between don't win afterwards
    SpreadsheetApp.flush();
    _save(n);
    return _view(n);
  }
  var changed = ev.type === 'set' || _eff(n) !== _eff(s); // tapping the same activity again renews it (STALE_H)
  if (!changed && ['base', 'override', 'overrideSource', 'phoneApp'].every(function (k) { return n[k] == s[k]; })) return _view(s);
  if (changed) {
    _fill(now, [{ t: now, code: _eff(n) }]); // today only; the hourly tick settles yesterday
    _log(n, ev.type, note, now);
    SpreadsheetApp.flush();
  }
  _save(n);
  return _view(n);
}

function _logSheet() {
  var sh = _ss().getSheetByName(LOG_SHEET);
  if (!sh) sh = _ss().insertSheet(LOG_SHEET);
  if (sh.getLastRow() === 0) sh.appendRow(['time', 'effective', 'base', 'override', 'type', 'note']); // writeDay skips row 1
  return sh;
}
// call after _fill, which creates the tab: reads come first because a read after a write makes Sheets recalculate
function _log(s, type, note, t) {
  _sheet(LOG_SHEET).appendRow([new Date(t), _eff(s), s.base, s.override == null ? '' : s.override, type, _safe(note)]);
}

// Sorted events reaching back to `from`, reading only the end of LOG.
function _events(from) {
  var sh = _logSheet(), last = sh.getLastRow();
  for (var n = 200; ; n *= 2) {
    var start = Math.max(2, last - n + 1);
    var ev = (last < 2 ? [] : sh.getRange(start, 1, last - start + 1, 2).getValues())
      .filter(function (r) { return r[0] instanceof Date; })
      .map(function (r) { return { t: r[0].getTime(), code: Number(r[1]) }; })
      .sort(function (a, b) { return a.t - b.t; });
    if (start === 2 || (ev.length && ev[0].t <= from)) return ev;
  }
}

// The first `width` cells of a date's row -> {row, values}, or null. setupYear puts 1 Jan in row 2, so look there first.
function _day(sheet, date, width) {
  var tz = _tz(), want = Utilities.formatDate(date, tz, 'yyyy-MM-dd'), p = want.split('-');
  var is = function (v) { return v instanceof Date && Utilities.formatDate(v, tz, 'yyyy-MM-dd') === want; };
  var row = 2 + Math.round((Date.UTC(p[0], p[1] - 1, p[2]) - Date.UTC(p[0], 0, 1)) / 86400000);
  var values = sheet.getRange(row, 1, 1, width).getValues()[0];
  if (is(values[0])) return { row: row, values: values };
  var i = sheet.getRange(2, 1, 366, 1).getValues().findIndex(function (r) { return is(r[0]); }); // rows were moved
  return i < 0 ? null : { row: i + 2, values: sheet.getRange(i + 2, 1, 1, width).getValues()[0] };
}

// ---------- expenses ----------
function _ledger() {
  var sh = _ss().getSheetByName(LEDGER_SHEET);
  if (!sh) sh = _ss().insertSheet(LEDGER_SHEET);
  if (sh.getLastRow() === 0) sh.appendRow(['id', 'time', 'amount', 'category', 'merchant', 'source', 'status', 'original', 'dupOf']);
  return sh;
}

// ponytail: ids and duplicates are only looked up in the last n (500) rows; older ones can't be undone or deduped.
function _ledgerRows(n) {
  var sh = _ss().getSheetByName(LEDGER_SHEET), last = sh ? sh.getLastRow() : 0;
  if (last < 2) return [];
  var start = Math.max(2, last - n + 1);
  return sh.getRange(start, 1, last - start + 1, 9).getValues().map(function (v, i) {
    return { row: start + i, id: String(v[0]), t: v[1] instanceof Date ? v[1].getTime() : 0, amount: Number(v[2]) || 0,
      category: v[3], merchant: String(v[4]), source: v[5], status: v[6], original: String(v[7]), dupOf: String(v[8]) };
  });
}

function _toSgd(amount, currency) {
  if (currency === 'SGD') return _round(amount);
  var key = 'FX_' + currency, cache = CacheService.getScriptCache(), rate = Number(cache.get(key));
  if (!(rate > 0)) {
    var cell = _ledger().getRange('L1'); // scratch cell
    try {
      cell.setFormula('=GOOGLEFINANCE("CURRENCY:' + currency + 'SGD")');
      for (var i = 0; i < 5 && !(rate > 0); i++) {
        if (i) Utilities.sleep(1000);
        SpreadsheetApp.flush();
        var v = cell.getValue();
        if (typeof v === 'number') rate = v;
      }
    } finally { cell.clearContent(); }
    if (rate > 0) { cache.put(key, String(rate), 21600); _props().setProperty(key, String(rate)); }
    else rate = Number(_props().getProperty(key)); // last known rate
    if (!(rate > 0)) throw new Error('no exchange rate for ' + currency);
  }
  return _round(amount * rate);
}

// Adds (sign 1) or removes (-1) a ledger row from its day's totals and sets the row's status.
function _bump(x, sign, status) {
  var sh = _sheet(EXP_SHEET), day = _day(sh, new Date(x.t), 9), col = EXPENSE_COL[x.category];
  if (!day) throw new Error('date not found in expense sheet; run setupYear()');
  var total = _round((Number(day.values[col - 1]) || 0) + sign * x.amount);
  var parts = String(day.values[8] || '').split('; ').filter(String);
  var i = parts.lastIndexOf(x.merchant);
  if (sign > 0) parts.push(x.merchant); else if (i >= 0) parts.splice(i, 1);
  var flag = _sheet(LEDGER_SHEET).getRange(x.row, 7);
  // ponytail: two tabs can't be written atomically; a crash exactly between these two writes would count twice on retry.
  sh.getRange(day.row, col).setValue(total);
  flag.setValue(status);
  if (x.merchant) sh.getRange(day.row, 9).setValue(_safe(parts.join('; ')));
}

// Logs one expense exactly once per id. The row stays `failed` until the totals are updated, so a retry finishes it.
function _record(e) {
  var rows = _ledgerRows(500), old = rows.filter(function (r) { return r.id === e.id; })[0];
  if (old && old.status !== 'failed') return old;
  var x = { id: e.id, t: e.t, amount: _toSgd(e.money.amount, e.money.currency), category: e.category,
    merchant: e.merchant.replace(/;/g, ',').trim(), source: e.source };
  var dup = findDuplicate(rows, x), sh = rows.length ? _sheet(LEDGER_SHEET) : _ledger();
  var values = [_safe(x.id), new Date(x.t), x.amount, x.category, _safe(x.merchant), x.source, dup ? 'duplicate' : 'failed',
    e.money.currency === 'SGD' ? '' : e.money.currency + ' ' + e.money.amount, dup ? _safe(dup.id) : ''];
  if (old) sh.getRange(old.row, 1, 1, 9).setValues([values]); else sh.appendRow(values);
  x.row = old ? old.row : rows.length ? rows[rows.length - 1].row + 1 : 2;
  if (!dup) _bump(x, 1, 'ok');
  x.status = dup ? 'duplicate' : 'ok';
  return x;
}

function importDbsEmails() {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var query = 'from:(' + DBS_SENDERS.join(' OR ') + ') -label:' + DBS_LABEL + ' newer_than:7d';
    var label = GmailApp.getUserLabelByName(DBS_LABEL) || GmailApp.createLabel(DBS_LABEL);
    // alerts share a subject so Gmail threads them: a new alert re-surfaces an already-labelled thread, hence the DBS_LAST watermark
    var last = Number(_props().getProperty('DBS_LAST')) || 0, todo = [], failedThreads = [], mark = last, firstFail = Infinity;
    var threads = GmailApp.search(query, 0, 50);
    threads.forEach(function (thread) {
      thread.getMessages().forEach(function (msg) {
        var t = msg.getDate().getTime();
        if (t > last) todo.push({ t: t, msg: msg, thread: thread });
      });
    });
    todo.sort(function (a, b) { return a.t - b.t; }).forEach(function (m) {
      try {
        var p = parseDbsAlert(m.msg.getPlainBody());
        if (!p) console.log('unparsed: ' + m.msg.getSubject());
        else {
          _record({ id: 'gmail:' + m.msg.getId(), t: m.t, money: p, category: _categorize(p.merchant), merchant: p.merchant || 'DBS', source: 'dbs' });
          SpreadsheetApp.flush();
        }
        mark = m.t;
      } catch (x) {
        console.error('import failed: ' + m.msg.getSubject() + ': ' + x);
        firstFail = Math.min(firstFail, m.t);
        failedThreads.push(m.thread);
      }
    });
    threads.forEach(function (thread) { if (failedThreads.indexOf(thread) < 0) thread.addLabel(label); });
    mark = Math.min(mark, firstFail - 1); // failed ones are retried until they leave the 7-day search
    if (mark > last) _props().setProperty('DBS_LAST', String(mark));
  } finally { lock.releaseLock(); }
}

// ---------- time grid ----------
function _manual(note) { return String(note || '').split('\n').indexOf('manual') >= 0; }

// Simple trigger: a value typed into an hour cell wins over the tracker until it is cleared.
function onEdit(e) {
  var r = e && e.range;
  if (!r || r.getSheet().getName() !== TIME_SHEET) return;
  var top = Math.max(r.getRow(), 2), left = Math.max(r.getColumn(), 2);
  var height = r.getLastRow() - top + 1, width = Math.min(r.getLastColumn(), 25) - left + 1;
  if (height < 1 || width < 1) return;
  var g = r.getSheet().getRange(top, left, height, width), values = g.getValues();
  g.setNotes(g.getNotes().map(function (row, i) {
    return row.map(function (note, j) {
      var lines = note ? note.split('\n').filter(function (l) { return l !== 'manual'; }) : [];
      if (values[i][j] !== '') lines.push('manual');
      return lines.join('\n');
    });
  }));
}

function _dayStart(date) {
  var tz = _tz();
  return Utilities.parseDate(Utilities.formatDate(date, tz, 'yyyy-MM-dd'), tz, 'yyyy-MM-dd').getTime();
}

function writeDay(start, events) {
  var sh = _sheet(TIME_SHEET), day = _day(sh, new Date(start), 25);
  if (!day) return;
  var codes = hourCodes(events, start, Date.now()), values = day.values.slice(1), notes, changed = false;
  codes.forEach(function (c, h) {
    if (c == null || values[h] === c) return;
    notes = notes || sh.getRange(day.row, 2, 1, 24).getNotes()[0];
    if (!_manual(notes[h])) { values[h] = c; changed = true; }
  });
  if (changed) sh.getRange(day.row, 2, 1, 24).setValues([values]);
}
// Fills every day from `since` until today from LOG plus `extra` events that are about to be logged.
function _fill(since, extra) {
  var first = _dayStart(new Date(since)), now = Date.now();
  var events = _events(first).concat(extra || []).sort(function (a, b) { return a.t - b.t; });
  for (var d = first; d <= now; d += 86400000) writeDay(d, events);
}
function tick() { _fill(Date.now() - 86400000); }

// ---------- timetable and today ----------
function _timetables() {
  var own = [TIME_SHEET, EXP_SHEET, LOG_SHEET, LEDGER_SHEET];
  return _ss().getSheets().filter(function (sh) { return own.indexOf(sh.getName()) < 0 && String(sh.getRange('B1').getDisplayValue()).trim().toUpperCase() === 'MONDAY'; })
    .map(function (sh) { return sh.getName(); });
}

// _plan, remembered for 10 minutes: reading a tab's merged cells is slow and timetables rarely change
function _cachedPlan(name, dow) {
  var cache = CacheService.getScriptCache(), key = 'PLAN_' + dow + '_' + name, hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  var plan = _plan(name, dow);
  cache.put(key, JSON.stringify(plan), 600);
  return plan;
}

// 48 half-hour codes for weekday `dow` (0 = Monday) of a timetable tab
function _plan(name, dow) {
  var sh = _sheet(name), range = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 8), cells = range.getDisplayValues();
  range.getMergedRanges().forEach(function (m) {
    var top = m.getRow() - 1, left = m.getColumn() - 1;
    for (var r = top; r < Math.min(m.getLastRow(), cells.length); r++)
      for (var c = left; c < Math.min(m.getLastColumn(), 8); c++) cells[r][c] = cells[top][left];
  });
  var times = [], labels = [];
  for (var i = 1; i < cells.length && _slot(cells[i][0]) >= 0; i++) { times.push(cells[i][0]); labels.push(cells[i][1 + dow]); }
  return times.length ? planDay(times, labels) : null;
}

function _today(name) {
  var now = new Date(), time = _day(_sheet(TIME_SHEET), now, 25), exp = _day(_sheet(EXP_SHEET), now, 7);
  var hours = (time ? time.values.slice(1) : new Array(24).fill('')).map(function (v) {
    return v === '' || !LEGEND[Number(v)] ? null : Number(v);
  });
  var names = _timetables();
  if (names.indexOf(name) < 0) name = '';
  var dow = (new Date(Utilities.formatDate(now, _tz(), 'yyyy-MM-dd') + 'T00:00:00Z').getUTCDay() + 6) % 7;
  var plan = name ? _cachedPlan(name, dow) : null, sum = daySummary(hours, plan);
  var spent = exp ? exp.values.slice(1).reduce(function (a, v) { return a + (Number(v) || 0); }, 0) : 0;
  return { hours: hours, efficiency: sum.efficiency, match: sum.match, spent: _round(spent), plan: plan, timetables: names, timetable: name,
    expenses: _ledgerRows(5).reverse().map(function (r) {
      return { id: r.id, time: r.t, amount: r.amount, category: r.category, merchant: r.merchant, status: r.status, original: r.original };
    }) };
}

// ---------- setup ----------
function installTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (['tick', 'importDbsEmails'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('tick').timeBased().everyHours(1).create();
  ScriptApp.newTrigger('importDbsEmails').timeBased().everyMinutes(15).create();
}

// Copies both tracker tabs (if they hold anything) before setupYear clears them. Never overwrites an earlier copy.
function _archive(year) {
  var t = _sheet(TIME_SHEET), x = _sheet(EXP_SHEET), ss = _ss();
  var used = function (sh, col, width) {
    return sh.getRange(2, col, sh.getMaxRows() - 1, width).getValues().some(function (r) { return r.some(function (v) { return v !== ''; }); });
  };
  if (!used(t, 2, 25) && !used(x, 2, 6) && !used(x, 9, 1)) return;
  [t, x].forEach(function (sh) {
    var first = sh.getRange(2, 1).getValue();
    var base = sh.getName() + ' ' + (first instanceof Date ? Utilities.formatDate(first, _tz(), 'yyyy') : year - 1), name = base;
    for (var i = 2; ss.getSheetByName(name); i++) name = base + ' (' + i + ')';
    sh.copyTo(ss).setName(name);
  });
}

function setupYear(year) {
  year = year || new Date().getFullYear();
  try { importDbsEmails(); } catch (e) { console.error('import before reset failed: ' + e); } // late December alerts
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    _archive(year);
    SpreadsheetApp.flush();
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
    t.getRange(2, 2, t.getMaxRows() - 1, 24).clearNote();    // B:Y, drops `manual` marks
    x.getRange(2, 2, x.getMaxRows() - 1, 6).clearContent();  // B:G
    x.getRange(2, 9, x.getMaxRows() - 1, 1).clearContent();  // I
    t.getRange('AA2:AB11').setValues(LEGEND.map(function (l, i) { return [i, l]; }));
  } finally { lock.releaseLock(); }
}

if (typeof module !== 'undefined') module.exports = { applyEvent: applyEvent, hourCodes: hourCodes, parseMoney: parseMoney, parseDbsAlert: parseDbsAlert,
  categorize: _categorize, isQuiet: isQuiet, eventTime: eventTime, findDuplicate: findDuplicate, planCode: planCode, planDay: planDay, daySummary: daySummary, LEGEND: LEGEND };
