// KAIROS (Keeps An Intelligent Record Of Self): auto time + expense tracker backend. Paste into Extensions > Apps Script of your tracker spreadsheet.
var LEGEND = ['Sleep', 'School/Work', 'Study/Learning','Projects', 'Exercise', 'Faith', 'Social', 'Essentials', 'Rest', 'Wasted'];
var COLORS = ['#6474b8', '#6ea8ff', '#b58cff', '#2ed3c6', '#7ddc5a', '#ffd84d', '#ff8fd0', '#c9a27a', '#9aa4b8', '#ff4d4d']; // keep in sync with web/index.html
var FOCUS = [1, 2, 3];
var STALE_H = 12; // an activity with no update for this long stops filling hours (they stay blank)
var NIGHT_END = 5; // nothing tapped between midnight and this hour: asleep since midnight
var CATEGORIES = ['FOOD', 'TRANSPORT', 'EDUCATION', 'HEALTH', 'SHOPPING', 'MISCALLENEOUS'];
var EXPENSE_COL = { FOOD: 2, TRANSPORT: 3, EDUCATION: 4, HEALTH: 5, SHOPPING: 6, MISCALLENEOUS: 7 };
var EXPENSE_KEYWORDS = [ // matched at the start of a word; first match wins
  [['grabfood', 'grabmart', 'foodpanda', 'deliveroo', 'seafood', 'fairprice', 'ntuc', 'cold storage', 'sheng siong', 'giant', 'donki', 'don don donki', '7-eleven', 'cheers',
    'breakfast', 'brunch', 'lunch', 'dinner', 'supper', 'meal', 'hawker', 'canteen', 'kopitiam', 'koufu', 'bistro', 'kitchen', 'grill', 'eatery', 'diner', 'steak',
    'mcdonald', 'kfc', 'subway', 'starbucks', 'ya kun', 'toast box', 'saizeriya', "stuff'd", 'stuffd', 'wok hey', 'genki', 'din tai fung', 'astons', 'swensen',
    'liho', 'koi', 'chagee', 'gong cha', 'boost', 'mr bean', 'old chang kee', 'jollibee', 'mos burger', 'wingstop', 'sushi', 'ramen', 'pizza', 'burger', 'pasta',
    'mala', 'curry', 'laksa', 'prata', 'dim sum', 'bak kut teh', 'nasi', 'toast', 'bubble tea', 'milk tea', 'teh', 'drink', 'dessert', 'gelato', 'ice cream', 'pastry',
    'boba', 'yakiniku', 'sukiya', 'yoshinoya', 'mixue', 'luckin', 'breadtalk', 'four leaves', 'f&b',
    'kopi', 'food', 'restaurant', 'cafe', 'cake', 'juice', 'beverage', 'bakery', 'coffee', 'noodle', 'chicken', 'rice', 'cuisine', 'snack'], 'FOOD'],
  [['grab', 'gojek', 'tada', 'ryde', 'cdg', 'zig', 'transitlink', 'simplygo', 'smrt', 'sbs transit', 'ez-link', 'ezlink', 'comfort', 'bus/mrt', 'taxi', 'parking', 'petrol', 'shell', 'esso', 'caltex', 'spc'], 'TRANSPORT'],
  [['guardian', 'watsons', 'unity', 'pharmacy', 'clinic', 'polyclinic', 'hospital', 'dental', 'dentist', 'doctor', 'medical', 'physio', 'gym', 'bft', 'stronghold', 'activesg', 'hyrox', 'vitamin', 'supplement'], 'HEALTH'],
  [['shopee', 'lazada', 'amazon', 'uniqlo', 'decathlon', 'daiso', 'muji', 'ikea', 'cotton on', 'h&m', 'zara', 'nike', 'adidas', 'challenger', 'courts', 'harvey norman', 'sephora', 'miniso', 'taobao', 'qoo10', 'tiktok shop'], 'SHOPPING'],
  [['books', 'bookstore', 'bookshop', 'kinokuniya', 'popular', 'stationery', 'textbook', 'nus', 'coursera', 'udemy', 'edx', 'tuition'], 'EDUCATION']
];
var PLAN_WORDS = [ // timetable label -> legend code; whole words, first match wins
  [0, 'lights out|sleep|taps'], [4, 'exercise|stretch|gym|judo|mma|run'], [5, 'qt|church|svc'], [1, 'work|lec|tut|lab|sec|supp|obs'],
  [6, 'relationship|social|astronomy'], [3, 'projects?|calibur'], [2, 'study|read|review|revision|homework|preread(ing)?|pre-reading'],
  [7, 'reveille|wash|breakfast|brunch|lunch|dinner|tea|travel|laundry|chores|grocery|groceries|errands|admin|journal|plan|planning'],
  [8, 'rest|break|leisure']
];
var TIME_SHEET = 'TIME TRACKER', EXP_SHEET = 'EXPENDATURE TRACKER', LOG_SHEET = 'LOG'; // must match your tab names exactly
var LEDGER_SHEET = 'EXPENSE LOG'; // created automatically
var DASH_SHEET = 'DASHBOARD'; // optional; formulas only
var GOALS_SHEET = 'GOALS'; // optional; created by setupGoals() or setupYear()
var HABITS_SHEET = 'HABITS'; // created automatically for daily count/check-in quests
var PENALTY_WASTE_H = 1; // trigger Penalty when Wasted hours today exceed this (2+ h)
var PENALTY_RECOVERY_MIN = 60; // minutes of focus work (codes 1-3) required to clear Penalty
var DEFAULT_GOALS = [ // daily quests; edit freely in the GOALS tab
  ['Daily Exercise', 'hours', '4', 1, 365, 'h', ''],
  ['Quiet Time & Reflection', 'count', '', 0.5, 182.5, 'h', ''],
  ['Daily Reading (1/mo)', 'count', '', 0.5, 182.5, 'h', ''],
  ['Self Improvement / Learning', 'hours', '2,3', 1, 365, 'h', ''],
  ['Zero Wasted Time', 'max_hours', '9', 0, 100, 'h', ''],
  ['7h Uninterrupted Rest', 'hours', '0', 7, 2555, 'h', ''],
  ['Water Consumption', 'count', '', 2.5, 912.5, 'L', ''],
  ['Daily Budget', 'spend', '', 25, 9000, 'S$', '']
];
var DBS_SENDERS = ['ibanking.alert@dbs.com', 'paylah.alert@dbs.com']; // check the From: address of a DBS alert in your inbox and fix if different
var GRAB_SENDER = 'no-reply@grab.com'; // e-receipts
var DBS_LABEL = 'kairos-logged';
var FOREIGN = 'USD|EUR|GBP|JPY|AUD|NZD|CAD|CHF|CNY|HKD|TWD|KRW|THB|MYR|IDR|PHP|VND|INR';
var SIGNS = { 'US$': 'USD', 'A$': 'AUD', 'HK$': 'HKD', 'NT$': 'TWD', '\u20AC': 'EUR', '\u00A3': 'GBP' };

// ---------- pure logic (testable in node) ----------
function _eff(s) { return s.override != null ? s.override : s.base; }
function _round(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }
function _safe(s) { return /^[=+\-@]/.test(s) ? "'" + s : s; } // outside text must never become a formula
// 40% colour on white: light enough for black text in Sheets and Excel, same hue as COLORS in web/index.html
function _tint(hex) {
  return '#' + [1, 3, 5].map(function (i) {
    return ('0' + Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.4 + 255 * 0.6).toString(16)).slice(-2);
  }).join('');
}

// client timestamp of an offline-queued item, trusted only if at most maxAge old (default 48h)
function eventTime(t, now, maxAge) { return typeof t === 'number' && isFinite(t) && t <= now && t >= now - (maxAge || 172800000) ? t : now; }

// `set` = a tap; `camera` = a focus check. A phone in frame during focus work counts as Wasted until it is gone.
// ponytail: person-absent is ignored (only phone-in-frame counts); add if away-from-desk should matter.
function applyEvent(state, ev) {
  var s = Object.assign({}, state, { override: null });
  if (ev.type === 'set') {
    if (ev.code !== s.base || !(ev.t - s.baseT < STALE_H * 3600000)) s.since = ev.t; // tapping the same activity again keeps its start
    s.base = ev.code; s.baseT = ev.t;
  } else if (ev.phone && FOCUS.indexOf(s.base) >= 0) s.override = 9;
  return s;
}

// 12.5, "S$12.50", "USD20" or a whole bank alert -> {amount, currency}, else null. SGD wins over foreign amounts.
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

function _stripHtml(html) {
  return String(html || '').replace(/<!--[\s\S]*?-->|<(style|script|title)[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, '\n')
    .replace(/&nbsp;|&#160;/g, ' ').replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(n); }).replace(/&amp;/g, '&')
    .replace(/[ \t]*\n(?:\s*\n)+/g, '\n');
}

// DBS alert email body -> {amount, currency, merchant} for spending, else null (money in, or no amount).
function parseDbsAlert(body) {
  body = String(body || '');
  if (new RegExp('received\\s+(SGD|S\\$|US\\$|' + FOREIGN + ')|credited to|incoming (paynow|transfer|fund)|refund', 'i').test(body)) return null;
  var line = body.match(/(?:Transaction\s+)?Amount:[ \t]*\r?\n?[ \t]*([^\r\n]+)/i);
  var p = parseMoney(line ? line[1] : body);
  if (!p || !(p.amount > 0)) return null;
  var m = body.match(/(?:^|[\r\n])[ \t]*(?:To|Merchant):[ \t]*\r?\n?[ \t]*([^\r\n]+)/i);
  p.merchant = m ? m[1].trim().slice(0, 80) : '';
  return p;
}

// Grab e-receipt (HTML) -> {amount, currency, merchant}, else null (another kind of email, a top-up or a free ride).
function parseGrabReceipt(subject, html) {
  if (!/e-?receipt|made a payment to|postpaid payment to|fee paid off/i.test(subject)) return null;
  var text = _stripHtml(html);
  var lines = text.split('\n').map(function (l) { return l.trim(); }).filter(String), top = lines.slice(0, 15).join('\n');
  if (/top[ -]?up|refund/i.test(top)) return null;
  // the labelled total, not the fare or a discount; PayLater shows the price as "Payable amount"
  var m = lines.join('\n').match(/^(?:total|total paid|amount paid|you paid|payable amount):?\s+((?:S\$|SGD|RM|MYR|THB)\s*\d[\d,]*(?:\.\d+)?)$/im);
  var p = m && parseMoney(m[1].replace(/\s/g, '').replace(/^RM/i, 'MYR'));
  if (!p || !(p.amount > 0)) return null;
  var shop = lines.indexOf('Payment to') + 1 || lines.indexOf('Ordered from') + 1;
  p.merchant = shop && lines[shop] ? lines[shop].slice(0, 80) : /^grabmart$/im.test(top) ? 'GrabMart' : /^grabfood$|enjoyed your food|great meal/im.test(top) ? 'GrabFood' : 'Grab ride';
  return p;
}

function _merchantKey(m) {
  var k = String(m || '').toLowerCase().replace(/\s+/g, ' ').trim();
  return k.length >= 2 && k !== 'dbs' ? k : '';
}

function _memoryCategory(m, rows) {
  var key = _merchantKey(m);
  if (!key || !rows) return null;
  for (var i = rows.length - 1; i >= 0; i--) {
    var r = rows[i];
    if (r.status === 'ok' && r.category && r.category !== 'MISCALLENEOUS' && _merchantKey(r.merchant) === key) return r.category;
  }
  return null;
}

function _contextCategory(labels, slot, amount) {
  if (!labels || slot == null || slot < 0 || slot >= 48 || !(amount > 0)) return null;
  if (amount <= 60) {
    for (var d = -1; d <= 1; d++)
      if (slot + d >= 0 && slot + d < 48 && /\b(breakfast|brunch|lunch|dinner|supper|tea)\b/i.test(labels[slot + d] || '')) return 'FOOD';
  }
  if (amount <= 40 && /\btravel\b/i.test(labels[slot] || '')) return 'TRANSPORT';
  return null;
}

function _categorize(m, rows, ctx) {
  var mem = _memoryCategory(m, rows);
  if (mem) return mem;
  for (var i = 0; i < EXPENSE_KEYWORDS.length; i++)
    if (new RegExp('(^|[^a-z0-9])(' + EXPENSE_KEYWORDS[i][0].join('|') + ')', 'i').test(m)) return EXPENSE_KEYWORDS[i][1];
  return (ctx && _contextCategory(ctx.labels, ctx.slot, ctx.amount)) || 'MISCALLENEOUS';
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

// one timetable column spread over the 48 half-hours of a day; `rest` fills the times it doesn't list
function _halfHours(times, values, rest) {
  var out = new Array(48).fill(rest);
  times.forEach(function (t, i) { if (_slot(t) >= 0) out[_slot(t)] = values[i]; });
  return out;
}
function planDay(times, labels) { return _halfHours(times, labels.map(planCode), 0); } // unlisted times are sleep

// An activity runs on until the next tap, so a forgotten one spoils a day. Two of them are known anyway: School/Work when the
// timetable starts it, and Sleep at midnight. They count as tapped if nothing was logged since (for Sleep: until NIGHT_END) and the
// event before still runs (STALE_H): with no more taps at all, the hours go blank about a day later.
// `events`: LOG, back to midnight at least; `codes`: today's plan in half-hours, or null. -> an event for applyEvent, or null
function missedTap(events, codes, day, now) {
  var H = 3600000, night = day + NIGHT_END * H, missed = function (code, t, until) {
    var last = events.filter(function (e) { return e.t < until; }).pop();
    return last && last.code !== code && last.t < t && t - last.t < STALE_H * H ? { type: 'set', code: code, t: t } : null;
  };
  var ev = now >= night && !(codes && codes[0]) ? missed(0, day, night) : null; // unless the plan has something on at midnight
  for (var i = 0; !ev && codes && i < 48 && day + i * H / 2 <= now; i++)
    if (codes[i] === 1 && codes[i - 1] !== 1) ev = missed(1, day + i * H / 2, Infinity);
  return ev;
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

function _isoShift(iso, deltaDays) {
  var d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

// Parses GOALS sheet rows (including header row 0) into normalized goal objects.
function parseGoalRows(rows) {
  var out = [];
  for (var i = 1; rows && i < rows.length; i++) {
    var r = rows[i], name = String(r[0] == null ? '' : r[0]).trim();
    var type = String(r[1] == null ? '' : r[1]).trim().toLowerCase();
    if (!name || ['hours', 'max_hours', 'spend', 'count', 'check'].indexOf(type) < 0) continue;
    var codes = String(r[2] == null ? '' : r[2]).split(',').map(function (s) { return s.trim(); }).filter(String).map(Number)
      .filter(function (c) { return c % 1 === 0 && c >= 0 && c <= 9; });
    var daily = r[3] === '' || r[3] == null || isNaN(Number(r[3])) ? null : Number(r[3]);
    var annual = r[4] === '' || r[4] == null || isNaN(Number(r[4])) ? null : Number(r[4]);
    var unit = String(r[5] == null ? '' : r[5]).trim() || (type === 'spend' ? 'S$' : (type === 'check' || type === 'count') ? '' : 'h');
    var done = r[6] === '' || r[6] == null || isNaN(Number(r[6])) ? 0 : Number(r[6]);
    out.push({ row: i + 1, name: name, type: type, codes: codes, daily: daily, annual: annual, unit: unit, done: done });
  }
  return out;
}

// Evaluates daily targets, annual pace, 28-day consistency strip, and 12-month consistency rates.
// days: [{ iso, month (0..11), logged, counts (len 10), spent }] sorted ascending up to todayIso.
function questProgress(goals, days, todayIso, yearDays) {
  var y = Number(todayIso.slice(0, 4));
  var m0 = Number(todayIso.slice(5, 7)) - 1, d0 = Number(todayIso.slice(8, 10));
  yearDays = yearDays || (((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0) ? 366 : 365);
  var dayOfYear = Math.round((Date.UTC(y, m0, d0) - Date.UTC(y, 0, 1)) / 86400000) + 1;
  var paceFrac = Math.min(1, Math.max(0, dayOfYear / yearDays));
  var byIso = {}, upToToday = [];
  (days || []).forEach(function (d) {
    if (d.iso <= todayIso) { byIso[d.iso] = d; upToToday.push(d); }
  });
  var todayDay = byIso[todayIso] || { iso: todayIso, month: m0, logged: false, counts: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], spent: 0 };
  var yesterdayIso = _isoShift(todayIso, -1), yesterdayDay = byIso[yesterdayIso] || null;
  var valOf = function (g, d) {
    if (g.type === 'spend') return _round(d.spent || 0);
    if (g.type === 'count') return _round((d.habits && d.habits[g.name]) || 0);
    if (g.type === 'check') return g.done;
    var sum = 0;
    for (var i = 0; i < g.codes.length; i++) sum += (d.counts && d.counts[g.codes[i]]) || 0;
    return sum;
  };
  var isCap = function (g) { return g.type === 'max_hours' || g.type === 'spend'; };
  var hitOf = function (g, v) { return isCap(g) ? v <= g.daily : v >= g.daily; };
  var tracked = function (g, d) {
    if (g.type === 'spend') return !!(d.logged || d.spent > 0);
    if (g.type === 'count') return !!(d.logged || (d.habits && d.habits[g.name] > 0));
    return !!d.logged;
  };
  var dailyGoals = goals.filter(function (g) { return g.daily != null && g.type !== 'check'; });
  var dayCleared = function (d) {
    return dailyGoals.every(function (g) { return hitOf(g, valOf(g, d)); });
  };
  var windowStart = _isoShift(todayIso, -27);
  var items = goals.map(function (g) {
    var cap = isCap(g), cur = valOf(g, todayDay), ytd = g.type === 'check' ? g.done : 0;
    var hits = 0, total = 0, monthHit = new Array(12).fill(0), monthTot = new Array(12).fill(0);
    if (g.type !== 'check') {
      upToToday.forEach(function (d) {
        var v = valOf(g, d);
        ytd += v;
        if (g.daily == null || !tracked(g, d)) return;
        var hit = hitOf(g, v);
        // Count past logged days plus today only once settled (hit for targets, breached for caps)
        if (d.iso < todayIso || (cap ? !hit : hit)) {
          total++;
          monthTot[d.month]++;
          if (hit) { hits++; monthHit[d.month]++; }
        }
      });
    }
    ytd = _round(ytd);
    var expected = g.annual > 0 ? _round(g.annual * paceFrac) : null;
    var delta = expected != null ? _round(ytd - expected) : null;
    var onPace = expected != null ? (cap ? ytd <= expected : ytd >= expected) : null;
    var recent = [];
    if (g.daily != null && g.type !== 'check') {
      for (var k = 0; k < 28; k++) {
        var iso = _isoShift(windowStart, k);
        if (iso.slice(0, 4) !== todayIso.slice(0, 4)) continue;
        var rd = byIso[iso];
        if (!rd || !tracked(g, rd)) recent.push({ d: iso, v: 0, s: -1 });
        else {
          var rv = valOf(g, rd), rh = hitOf(g, rv);
          recent.push({ d: iso, v: rv, s: rh ? 1 : 0 });
        }
      }
    }
    var months = g.daily != null && g.type !== 'check' ? monthTot.map(function (t, mi) { return t ? _round(monthHit[mi] / t) : null; }) : null;
    var todayHit = g.daily != null && g.type !== 'check' ? hitOf(g, cur) : null;
    return {
      name: g.name, type: g.type, daily: g.daily, annual: g.annual, unit: g.unit,
      cur: cur, ytd: ytd, expected: expected, delta: delta, onPace: onPace,
      hit: todayHit, breached: cap && g.daily != null && cur > g.daily,
      consistency: total ? { hits: hits, total: total, pct: hits / total } : null,
      recent: recent, months: months
    };
  });
  var dailyDone = dailyGoals.filter(function (g) { return hitOf(g, valOf(g, todayDay)); }).length;
  var todayCleared = dailyGoals.length > 0 && dailyDone === dailyGoals.length;
  var streak = 0, cursor = yesterdayIso;
  while (dailyGoals.length && byIso[cursor] && byIso[cursor].logged && dayCleared(byIso[cursor])) {
    streak++;
    cursor = _isoShift(cursor, -1);
  }
  if (todayCleared) streak++;
  var yesterdayFailed = dailyGoals.length > 0 && !!yesterdayDay && !!yesterdayDay.logged && !dayCleared(yesterdayDay);
  return {
    items: items,
    daily: { done: dailyDone, total: dailyGoals.length, cleared: todayCleared, streak: streak, yesterdayFailed: yesterdayFailed, yesterdayIso: yesterdayIso, todayWasted: (todayDay.counts && todayDay.counts[9]) || 0 },
    year: y, dayOfYear: dayOfYear, yearDays: yearDays, paceFrac: paceFrac
  };
}

// Minutes of focus work (codes in FOCUS) logged between sinceMs and nowMs.
function recoveryMinutes(events, sinceMs, nowMs) {
  var H = 3600000, ms = 0, pts = events || [];
  for (var i = 0; i < pts.length; i++) {
    if (FOCUS.indexOf(pts[i].code) < 0) continue;
    var a = Math.max(pts[i].t, sinceMs);
    var b = Math.min(i + 1 < pts.length ? pts[i + 1].t : Infinity, pts[i].t + STALE_H * H, nowMs);
    if (b > a) ms += b - a;
  }
  return Math.floor(ms / 60000);
}

// Pure state machine for Hardcore Penalty & Focus Recovery.
function evalPenalty(penalty, quests, events, nowMs, localHour, todayIso) {
  var p = Object.assign({ active: false, reason: '', since: 0, targetMin: PENALTY_RECOVERY_MIN, count: 0, lastMissDay: '', lastWasteDay: '', lastWasteH: 0 }, penalty || {});
  if (p.active) {
    var doneMin = recoveryMinutes(events, p.since, nowMs);
    if (doneMin >= p.targetMin) return { state: Object.assign({}, p, { active: false, clearedAt: nowMs }), doneMin: p.targetMin, changed: 'clear' };
    return { state: p, doneMin: doneMin, changed: null };
  }
  if (quests && quests.daily) {
    var wasted = quests.daily.todayWasted || 0;
    if (wasted > PENALTY_WASTE_H && (p.lastWasteDay !== todayIso || wasted > p.lastWasteH)) {
      return {
        state: Object.assign({}, p, { active: true, reason: wasted + ' h wasted today', since: nowMs, lastWasteDay: todayIso, lastWasteH: wasted, count: p.count + 1 }),
        doneMin: 0, changed: 'start'
      };
    }
    if (quests.daily.yesterdayFailed && localHour >= 6 && p.lastMissDay !== quests.daily.yesterdayIso) {
      return {
        state: Object.assign({}, p, { active: true, reason: 'Missed Daily Quest (' + quests.daily.yesterdayIso + ')', since: nowMs, lastMissDay: quests.daily.yesterdayIso, count: p.count + 1 }),
        doneMin: 0, changed: 'start'
      };
    }
  }
  return { state: p, doneMin: 0, changed: null };
}

// ---------- Apps Script glue ----------
function _props() { return PropertiesService.getScriptProperties(); }
function _load(raw) {
  if (raw === undefined) raw = _props().getProperty('STATE');
  return raw ? JSON.parse(raw) : { base: 0, override: null };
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
function _penaltyRaw(raw) {
  try { return raw ? JSON.parse(raw) : { active: false, reason: '', since: 0, targetMin: PENALTY_RECOVERY_MIN, count: 0, lastMissDay: '', lastWasteDay: '', lastWasteH: 0 }; }
  catch (x) { return { active: false, reason: '', since: 0, targetMin: PENALTY_RECOVERY_MIN, count: 0, lastMissDay: '', lastWasteDay: '', lastWasteH: 0 }; }
}
function _penaltyPublic(p, doneMin) {
  return { active: !!p.active, reason: p.reason || '', since: p.since || 0, doneMin: doneMin || 0, targetMin: p.targetMin || PENALTY_RECOVERY_MIN, count: p.count || 0 };
}
function _notifyPenalty(started, p, props) {
  props = props || _props().getProperties();
  var url = started ? props.PENALTY_WEBHOOK : (props.PENALTY_CLEAR_WEBHOOK || props.PENALTY_WEBHOOK);
  if (url) {
    try {
      UrlFetchApp.fetch(url, {
        method: 'post', contentType: 'application/json', muteHttpExceptions: true,
        payload: JSON.stringify(started
          ? { event: 'penalty_start', active: true, reason: p.reason, targetMin: p.targetMin, count: p.count, at: p.since }
          : { event: 'penalty_clear', active: false, reason: p.reason, count: p.count, at: p.clearedAt || Date.now() })
      });
    } catch (x) { console.error('penalty webhook failed: ' + x); }
  }
  if (started && props.PENALTY_EMAIL) {
    try {
      GmailApp.sendEmail(props.PENALTY_EMAIL, 'KAIROS Penalty Triggered',
        'Reason: ' + p.reason + '\nRecovery required: ' + (p.targetMin || PENALTY_RECOVERY_MIN) + ' min focus (codes 1-3).');
    } catch (x) { console.error('penalty email failed: ' + x); }
  }
}
function _syncPenalty(props, events, quests, nowMs) {
  var cur = _penaltyRaw(props.PENALTY), tz = _tz(), d = new Date(nowMs);
  var todayIso = Utilities.formatDate(d, tz, 'yyyy-MM-dd');
  var localHour = Number(Utilities.formatDate(d, tz, 'H'));
  var evs = events || (cur.active ? _events(cur.since) : []);
  var res = evalPenalty(cur, quests, evs, nowMs, localHour, todayIso);
  if (res.changed) {
    var raw = JSON.stringify(res.state);
    _props().setProperty('PENALTY', raw);
    props.PENALTY = raw;
    _notifyPenalty(res.changed === 'start', res.state, props);
  }
  return _penaltyPublic(res.state, res.doneMin);
}
function _view(s, penalty) {
  var e = _eff(s);
  var out = { ok: true, base: s.base, override: s.override, effective: e, label: LEGEND[e], legend: LEGEND, since: s.since || s.baseT,
    stale: !(Date.now() - s.baseT < STALE_H * 3600000) };
  if (penalty) out.penalty = penalty;
  return out;
}
function _authed(t) { var k = _props().getProperty('TOKEN'); return !!k && t === k; }
function _retry(x) { console.error(x); return { ok: false, error: String((x && x.message) || x), retry: true }; }

function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    var props = _props().getProperties();
    if (!props.TOKEN || p.token !== props.TOKEN) return _out({ ok: false, error: 'unauthorized' });
    var pen = _penaltyRaw(props.PENALTY);
    var penPub = _penaltyPublic(pen, pen.active ? recoveryMinutes(_events(pen.since), pen.since, Date.now()) : 0);
    var v = _view(_load(props.STATE || null), penPub);
    if (p.today === '1') {
      v.today = _today(props.TIMETABLE || '', props);
      if (v.today.penalty) v.penalty = v.today.penalty;
    }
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
    var props = _props().getProperties();
    var res = _handle(d, props);
    lock.releaseLock(); locked = false;
    // saves the page a second request; the change is stored by now, so a failure here must not look like a failed save
    if (res.ok && d.today === true) try { res.today = _today(props.TIMETABLE || '', props); if (res.today.penalty) res.penalty = res.today.penalty; } catch (x) { console.error(x); }
    return _out(res);
  } catch (x) {
    return _out(_retry(x));
  } finally { if (locked) lock.releaseLock(); }
}

function _handle(d, props) {
  var now = Date.now(), bad = function (m) { return { ok: false, error: m }; };
  var s = _load(props ? props.STATE || null : undefined);
  if (d.type === 'expense') {
    var money = parseMoney(d.amount);
    if (!money || !(money.amount > 0) || money.amount > (money.currency === 'SGD' ? 1e6 : 1e10)) return bad('bad amount');
    var merchant = _str(d.merchant, 80), cat = _str(d.category, 20).toUpperCase();
    if (cat && CATEGORIES.indexOf(cat) < 0) return bad('bad category');
    var rec = _record({ id: _str(d.id, 64) || Utilities.getUuid(), t: eventTime(d.t, now, 31 * 86400000), money: money,
      category: cat, merchant: merchant, source: 'web', timetable: (props && props.TIMETABLE) || '' });
    SpreadsheetApp.flush();
    var v = _view(s);
    v.expense = { id: rec.id, amount: rec.amount, category: rec.category, status: rec.status };
    return v;
  }
  if (d.type === 'undo' || d.type === 'restore') {
    var id = _str(d.id, 64), row = _ledgerRows(500).filter(function (r) { return r.id === id; })[0];
    if (!row) return bad('not found');
    if (d.type === 'undo' && row.status === 'ok') { _bump(row, -1, 'undone'); SpreadsheetApp.flush(); }
    if (d.type === 'restore' && row.status === 'undone') { _bump(row, 1, 'ok'); SpreadsheetApp.flush(); }
    return _view(s);
  }
  if (d.type === 'recat') {
    var rid = _str(d.id, 64), rcat = _str(d.category, 20).toUpperCase();
    if (CATEGORIES.indexOf(rcat) < 0) return bad('bad category');
    var rrow = _ledgerRows(500).filter(function (r) { return r.id === rid; })[0];
    if (!rrow) return bad('not found');
    if (rrow.category !== rcat && (rrow.status === 'ok' || rrow.status === 'undone')) { _recat(rrow, rcat); SpreadsheetApp.flush(); }
    return _view(s);
  }
  if (d.type === 'timetable') {
    var name = _str(d.name, 100);
    if (name && _timetables().indexOf(name) < 0) return bad('no such timetable');
    _props().setProperty('TIMETABLE', name);
    if (props) props.TIMETABLE = name;
    return _view(s);
  }
  if (d.type === 'goal') {
    var gsh = _ss().getSheetByName(GOALS_SHEET);
    if (!gsh) return bad('no goals tab');
    var gname = _str(d.name, 100), delta = Number(d.delta);
    if (!gname || !isFinite(delta) || delta === 0 || Math.abs(delta) > 1000) return bad('bad goal update');
    var grow = parseGoalRows(gsh.getDataRange().getValues()).filter(function (g) { return (g.type === 'check' || g.type === 'count') && g.name === gname; })[0];
    if (!grow) return bad('no such goal');
    if (grow.type === 'count') {
      var tz = _tz(), todayIso = Utilities.formatDate(new Date(now), tz, 'yyyy-MM-dd');
      var hsh = _habitsSheet(), hLast = hsh.getLastRow(), foundRow = 0, curVal = 0;
      if (hLast >= 2) {
        var hVals = hsh.getRange(2, 1, hLast - 1, 3).getValues();
        for (var hi = 0; hi < hVals.length; hi++) {
          var hv0 = hVals[hi][0];
          var hIso = hv0 instanceof Date ? Utilities.formatDate(hv0, tz, 'yyyy-MM-dd') : String(hv0 == null ? '' : hv0).trim();
          if (hIso === todayIso && String(hVals[hi][1] == null ? '' : hVals[hi][1]).trim() === gname) {
            foundRow = hi + 2;
            curVal = Number(hVals[hi][2]) || 0;
            break;
          }
        }
      }
      var nextVal = _round(Math.max(0, curVal + delta));
      if (foundRow) hsh.getRange(foundRow, 3).setValue(nextVal);
      else {
        hsh.appendRow([todayIso, gname, nextVal]);
        hsh.getRange(hsh.getLastRow(), 1).setNumberFormat('@');
      }
      SpreadsheetApp.flush();
      return _view(s);
    }
    if (delta % 1 !== 0) return bad('bad goal update');
    var nextDone = Math.max(0, grow.done + delta);
    gsh.getRange(grow.row, 7).setValue(nextDone);
    SpreadsheetApp.flush();
    return _view(s);
  }

  var ev;
  if (d.type === 'set') {
    if (!(typeof d.code === 'number' && d.code % 1 === 0 && d.code >= 0 && d.code <= 9)) return bad('bad code');
    ev = { type: 'set', code: d.code, t: eventTime(d.t, now) };
  } else if (d.type === 'camera') ev = { type: 'camera', phone: d.phone === true };
  else return bad('bad type');

  var n = applyEvent(s, ev);
  // Sheets are written (and flushed) before STATE everywhere: if a write fails, the retry still sees a change and redoes both.
  if (ev.type === 'set' && ev.t < now - 60000) { // replayed offline tap
    if (ev.t === s.baseT && s.base === ev.code) { _fill(ev.t); SpreadsheetApp.flush(); return _view(s); } // already applied; finish the grid
    if (ev.t < (s.baseT || 0)) { // something newer was chosen since: history only
      _fill(ev.t, [{ t: ev.t, code: ev.code }]);
      _log({ base: ev.code, override: null }, 'set', 'offline', ev.t);
      SpreadsheetApp.flush();
      // "started earlier" on the page. ponytail: another activity in between is not looked for; read LOG back if that ever matters.
      if (ev.code === s.base && ev.t < (s.since || s.baseT)) { s.since = ev.t; _save(s); }
      return _view(s);
    }
    _fill(ev.t, [{ t: ev.t, code: ev.code }, { t: now, code: ev.code }]);
    _log(n, 'set', 'offline', ev.t);
    _log(n, 'set', 'offline', now); // again at now, so override rows logged in between don't win afterwards
    SpreadsheetApp.flush();
    _save(n);
    return _view(n);
  }
  if (ev.type !== 'set' && _eff(n) === _eff(s)) return _view(s); // tapping the same activity again does count: it renews it (STALE_H)
  _fill(now, [{ t: now, code: _eff(n) }]); // today only; the hourly tick settles yesterday
  _log(n, ev.type, '', now);
  SpreadsheetApp.flush();
  _save(n);
  var penAfter = null;
  if (props && (_ss().getSheetByName(GOALS_SHEET) || _penaltyRaw(props.PENALTY).active)) {
    try { penAfter = _syncPenalty(props, null, _questsSnapshot(now), now); } catch (x) { console.error(x); }
  }
  return _view(n, penAfter);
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
    var raw = last < 2 ? [] : sh.getRange(start, 1, last - start + 1, 6).getValues();
    // ignore backdated offline/auto rows when deciding if `from` is covered
    var covered = start === 2 || raw.some(function (r) { return r[0] instanceof Date && !r[5] && r[0].getTime() <= from; });
    var ev = raw.filter(function (r) { return r[0] instanceof Date; })
      .map(function (r) { return { t: r[0].getTime(), code: Number(r[1]) }; })
      .sort(function (a, b) { return a.t - b.t; });
    if (covered) return ev;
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
  if (sh.getLastRow() === 0) sh.appendRow(['id', 'time', 'amount', 'category', 'merchant', 'source', 'status', 'original']);
  return sh;
}

// ponytail: ids are only looked up in the last n (500) rows; older ones can't be undone.
function _ledgerRows(n) {
  var sh = _ss().getSheetByName(LEDGER_SHEET), last = sh ? sh.getLastRow() : 0;
  if (last < 2) return [];
  var start = Math.max(2, last - n + 1);
  return sh.getRange(start, 1, last - start + 1, 8).getValues().map(function (v, i) {
    return { row: start + i, id: String(v[0]), t: v[1] instanceof Date ? v[1].getTime() : 0, amount: Number(v[2]) || 0,
      category: v[3], merchant: String(v[4]), source: v[5], status: v[6], original: String(v[7]) };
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
  sh.getRange(day.row, col).setValue(total || '');
  flag.setValue(status);
  if (x.merchant) sh.getRange(day.row, 9).setValue(_safe(parts.join('; ')));
}

// Moves an expense from its current category column to `cat` (if active) and updates EXPENSE LOG.
function _recat(x, cat) {
  if (x.status === 'ok') {
    var sh = _sheet(EXP_SHEET), day = _day(sh, new Date(x.t), 9);
    if (!day) throw new Error('date not found in expense sheet; run setupYear()');
    var oldCol = EXPENSE_COL[x.category], newCol = EXPENSE_COL[cat];
    var oldTotal = _round((Number(day.values[oldCol - 1]) || 0) - x.amount);
    var newTotal = _round((Number(day.values[newCol - 1]) || 0) + x.amount);
    sh.getRange(day.row, oldCol).setValue(oldTotal || '');
    sh.getRange(day.row, newCol).setValue(newTotal || '');
  }
  _sheet(LEDGER_SHEET).getRange(x.row, 4).setValue(cat);
}

// Logs one expense exactly once per id. The row stays `failed` until the totals are updated, so a retry finishes it.
function _record(e, rows) {
  rows = rows || _ledgerRows(500);
  var old = rows.filter(function (r) { return r.id === e.id; })[0];
  if (old && old.status !== 'failed') return old;
  var merch = e.merchant.replace(/;/g, ',').trim();
  var sgd = _toSgd(e.money.amount, e.money.currency);
  var cat = e.category || _categorize(merch, rows);
  if (!e.category && cat === 'MISCALLENEOUS' && e.timetable) {
    var ctx = _planContext(e.timetable, e.t);
    if (ctx) cat = _categorize(merch, rows, { labels: ctx.labels, slot: ctx.slot, amount: sgd });
  }
  var x = { id: e.id, t: e.t, amount: sgd, category: cat, merchant: merch, source: e.source };
  var sh = rows.length ? _sheet(LEDGER_SHEET) : _ledger();
  var values = [_safe(x.id), new Date(x.t), x.amount, x.category, _safe(x.merchant), x.source, 'failed',
    e.money.currency === 'SGD' ? '' : e.money.currency + ' ' + e.money.amount];
  if (old) sh.getRange(old.row, 1, 1, 8).setValues([values]); else sh.appendRow(values);
  x.row = old ? old.row : rows.length ? rows[rows.length - 1].row + 1 : 2;
  x.status = 'failed';
  if (old) Object.assign(old, x); else rows.push(x);
  _bump(x, 1, 'ok');
  x.status = 'ok';
  return x;
}

// Paying Grab by card gives a bank alert and a receipt: true if the other one of the two is already counted.
function _twin(p, t, source, rows) {
  return p.currency === 'SGD' && (rows || _ledgerRows(500)).some(function (r) {
    return r.status === 'ok' && r.source === (source === 'grab' ? 'dbs' : 'grab') && r.amount === _round(p.amount) && Math.abs(r.t - t) < 7200000 &&
      /^grab/i.test(source === 'grab' ? r.merchant : p.merchant);
  });
}

// bank alerts and Grab receipts
function importDbsEmails() {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    // Do not exclude -label: here — DBS card alerts share a subject so Gmail groups new alerts into already-labelled threads.
    var query = '(from:(' + DBS_SENDERS.join(' OR ') + ') OR (from:' + GRAB_SENDER + ' subject:(receipt OR payment OR fee))) newer_than:7d';
    var props = _props().getProperties();
    // payees that aren't spending, such as your own wallet: exact names, separated by commas
    var skip = String(props.SKIP_PAYEES || '').toLowerCase().split(',').map(function (s) { return s.trim(); }).filter(String);
    var timetable = props.TIMETABLE || '';
    var seen = JSON.parse(props.MAIL_SEEN || '{}');
    var label = GmailApp.getUserLabelByName(DBS_LABEL) || GmailApp.createLabel(DBS_LABEL);
    var now = Date.now(), cutoff = now - 7 * 86400000, todo = [], failedThreads = [], seenDirty = false;
    var threads = GmailApp.search(query, 0, 50);
    var rows = threads.length ? _ledgerRows(500) : [], done = {};
    rows.forEach(function (r) { if (r.status !== 'failed' && r.id.indexOf('gmail:') === 0) done[r.id.slice(6)] = 1; });
    threads.forEach(function (thread) {
      thread.getMessages().forEach(function (msg) {
        var id = msg.getId(), t = msg.getDate().getTime();
        if (t >= cutoff && !seen[id] && !done[id]) todo.push({ id: id, t: t, msg: msg, thread: thread });
      });
    });
    todo.sort(function (a, b) { return a.t - b.t; }).forEach(function (m) {
      try {
        var source = m.msg.getFrom().indexOf(GRAB_SENDER) >= 0 ? 'grab' : 'dbs';
        var p = source === 'grab' ? parseGrabReceipt(m.msg.getSubject(), m.msg.getBody()) : parseDbsAlert(m.msg.getPlainBody() || _stripHtml(m.msg.getBody()));
        if (!p) console.log('unparsed: ' + m.msg.getSubject());
        else if (skip.indexOf(p.merchant.toLowerCase()) >= 0 || _twin(p, m.t, source, rows)) console.log('skipped: ' + m.msg.getSubject());
        else {
          _record({ id: 'gmail:' + m.id, t: m.t, money: p, category: '', merchant: p.merchant || 'DBS', source: source, timetable: timetable }, rows);
          SpreadsheetApp.flush();
        }
        seen[m.id] = m.t; seenDirty = true;
      } catch (x) {
        console.error('import failed: ' + m.msg.getSubject() + ': ' + x);
        failedThreads.push(m.thread);
      }
    });
    threads.forEach(function (thread) { if (failedThreads.indexOf(thread) < 0) thread.addLabel(label); });
    Object.keys(seen).forEach(function (k) { if (seen[k] < now - 8 * 86400000) { delete seen[k]; seenDirty = true; } });
    if (seenDirty) _props().setProperty('MAIL_SEEN', JSON.stringify(seen));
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
      if (String(values[i][j]).trim() !== '') lines.push('manual');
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
function _fill(since, extra, base) {
  var first = _dayStart(new Date(since)), now = Date.now();
  var events = (base || _events(first - STALE_H * 3600000)).concat(extra || []).sort(function (a, b) { return a.t - b.t; });
  for (var d = first; d <= now; d += 86400000) writeDay(d, events);
}
// hourly trigger
function tick() {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var now = Date.now(), day = _dayStart(new Date(now)), first = _dayStart(new Date(now - 86400000));
    var props = _props().getProperties(), name = props.TIMETABLE || '';
    var plan = _timetables().indexOf(name) >= 0 ? _planToday(name) : null;
    var events = _events(first - STALE_H * 3600000), ev = missedTap(events, plan && plan.codes, day, now);
    _fill(now - 86400000, ev ? [ev] : [], events);
    if (ev) _log({ base: ev.code, override: null }, 'set', 'auto', ev.t);
    SpreadsheetApp.flush();
    if (ev && events[events.length - 1].t < ev.t) {
      var ns = applyEvent(_load(props.STATE || null), ev);
      _save(ns); props.STATE = JSON.stringify(ns);
    } // else you were up before this ran: history only
    if (_ss().getSheetByName(GOALS_SHEET) || _penaltyRaw(props.PENALTY).active) {
      try {
        var pevs = ev ? events.concat([ev]).sort(function (a, b) { return a.t - b.t; }) : events;
        _syncPenalty(props, pevs, _questsSnapshot(now), now);
      } catch (x) { console.error(x); }
    }
  } finally { lock.releaseLock(); }
}

// ---------- timetable and today ----------
// remembered for 10 minutes while the tabs stay the same: looking into every tab is slow
function _timetables() {
  var own = [TIME_SHEET, EXP_SHEET, LOG_SHEET, LEDGER_SHEET, DASH_SHEET, GOALS_SHEET, HABITS_SHEET], cache = CacheService.getScriptCache();
  var tabs = _ss().getSheets(), all = tabs.map(function (sh) { return sh.getName(); }), hit = JSON.parse(cache.get('TABS') || '{}');
  if (String(hit.all) === String(all)) return hit.names;
  var names = all.filter(function (n, i) { return own.indexOf(n) < 0 && String(tabs[i].getRange('B1').getDisplayValue()).trim().toUpperCase() === 'MONDAY'; });
  cache.put('TABS', JSON.stringify({ all: all, names: names }), 600);
  return names;
}

// _plan, remembered for 10 minutes: reading a tab's merged cells is slow and timetables rarely change
function _cachedPlan(name, dow) {
  var cache = CacheService.getScriptCache(), key = 'PLAN2_' + dow + '_' + name, hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  var plan = _plan(name, dow);
  cache.put(key, JSON.stringify(plan), 600);
  return plan;
}

function _planToday(name) {
  return _cachedPlan(name, (new Date(Utilities.formatDate(new Date(), _tz(), 'yyyy-MM-dd') + 'T00:00:00Z').getUTCDay() + 6) % 7);
}

function _planContext(name, t) {
  if (!name || _timetables().indexOf(name) < 0) return null;
  var tz = _tz(), d = new Date(t), ds = Utilities.formatDate(d, tz, 'yyyy-MM-dd');
  var dow = (new Date(ds + 'T00:00:00Z').getUTCDay() + 6) % 7;
  var plan = _cachedPlan(name, dow);
  if (!plan || !plan.labels) return null;
  var slot = Math.floor((t - Utilities.parseDate(ds, tz, 'yyyy-MM-dd').getTime()) / 1800000);
  return slot >= 0 && slot < 48 ? { labels: plan.labels, slot: slot } : null;
}

function _timetableCells(sh) {
  var w = Math.min(sh.getMaxColumns(), 8), range = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), w), cells = range.getDisplayValues();
  range.getMergedRanges().forEach(function (m) {
    var top = m.getRow() - 1, left = m.getColumn() - 1;
    for (var r = top; r < Math.min(m.getLastRow(), cells.length); r++)
      for (var c = left; c < Math.min(m.getLastColumn(), w); c++) cells[r][c] = cells[top][left];
  });
  for (var end = 1; end < cells.length && _slot(cells[end][0]) >= 0; end++) {}
  return { cells: cells, end: end, width: w };
}

// weekday `dow` (0 = Monday) of a timetable tab in half-hours -> {codes, labels}, or null
function _plan(name, dow) {
  var t = _timetableCells(_sheet(name)), times = [], labels = [];
  for (var i = 1; i < t.end; i++) { times.push(t.cells[i][0]); labels.push(t.cells[i][1 + dow] || ''); }
  return times.length ? { codes: planDay(times, labels), labels: _halfHours(times, labels, '') } : null;
}

function _clearQHist() {
  try { CacheService.getScriptCache().remove('QHIST_' + Utilities.formatDate(new Date(), _tz(), 'yyyy-MM-dd')); } catch (x) {}
}

function _parseTimeRow(vals) {
  var counts = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], logged = false;
  for (var h = 0; h < 24; h++) {
    var v = vals[h];
    if (String(v == null ? '' : v).trim() === '' || typeof v === 'boolean') continue;
    var c = Number(v);
    if (LEGEND[c]) { counts[c]++; logged = true; }
  }
  return { counts: counts, logged: logged };
}

function _parseExpRow(vals) {
  var s = 0;
  for (var i = 0; i < 6; i++) s += Number(vals[i]) || 0;
  return _round(s);
}

function _habitsSheet() {
  var sh = _ss().getSheetByName(HABITS_SHEET);
  if (!sh) sh = _ss().insertSheet(HABITS_SHEET);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, 3).setNumberFormat('@').setFontWeight('bold').setValues([['date', 'quest', 'value']]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function _readHabits(year) {
  var sh = _ss().getSheetByName(HABITS_SHEET), out = {};
  if (!sh || sh.getLastRow() < 2) return out;
  var tz = _tz(), vals = sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues();
  vals.forEach(function (r) {
    var v0 = r[0];
    var iso = v0 instanceof Date ? Utilities.formatDate(v0, tz, 'yyyy-MM-dd') : String(v0 == null ? '' : v0).trim();
    var quest = String(r[1] == null ? '' : r[1]).trim();
    if (!iso || !quest || iso.slice(0, 4) !== year) return;
    if (!out[iso]) out[iso] = {};
    out[iso][quest] = _round(Number(r[2]) || 0);
  });
  return out;
}

function _readGoals() {
  var sh = _ss().getSheetByName(GOALS_SHEET);
  return sh ? parseGoalRows(sh.getDataRange().getValues()) : [];
}

function _questsSnapshot(nowMs, timeRow, expRow) {
  var goals = _readGoals();
  if (!goals.length) return null;
  var tz = _tz(), now = new Date(nowMs), todayIso = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  var year = todayIso.slice(0, 4), cache = CacheService.getScriptCache(), ckey = 'QHIST_' + todayIso;
  var habitsByIso = _readHabits(year);
  var hist = null;
  try { var hit = cache.get(ckey); if (hit) hist = JSON.parse(hit); } catch (x) {}
  if (!hist) {
    var byIso = {}, tSh = _sheet(TIME_SHEET), eSh = _sheet(EXP_SHEET);
    var tLast = Math.min(tSh.getMaxRows() - 1, 366), eLast = Math.min(eSh.getMaxRows() - 1, 366);
    var tVals = tLast > 0 ? tSh.getRange(2, 1, tLast, 25).getValues() : [];
    tVals.forEach(function (r) {
      if (!(r[0] instanceof Date)) return;
      var iso = Utilities.formatDate(r[0], tz, 'yyyy-MM-dd');
      if (iso.slice(0, 4) !== year || iso >= todayIso) return;
      var tr = _parseTimeRow(r.slice(1));
      byIso[iso] = { iso: iso, month: Number(iso.slice(5, 7)) - 1, logged: tr.logged, counts: tr.counts, spent: 0 };
    });
    var eVals = eLast > 0 ? eSh.getRange(2, 1, eLast, 7).getValues() : [];
    eVals.forEach(function (r) {
      if (!(r[0] instanceof Date)) return;
      var iso = Utilities.formatDate(r[0], tz, 'yyyy-MM-dd');
      if (iso.slice(0, 4) !== year || iso >= todayIso) return;
      var sp = _parseExpRow(r.slice(1));
      if (!byIso[iso]) byIso[iso] = { iso: iso, month: Number(iso.slice(5, 7)) - 1, logged: false, counts: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], spent: 0 };
      byIso[iso].spent = sp;
    });
    Object.keys(habitsByIso).forEach(function (iso) {
      if (iso >= todayIso) return;
      if (!byIso[iso]) byIso[iso] = { iso: iso, month: Number(iso.slice(5, 7)) - 1, logged: false, counts: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], spent: 0 };
      byIso[iso].habits = habitsByIso[iso];
    });
    hist = Object.keys(byIso).sort().map(function (k) { return byIso[k]; });
    try { cache.put(ckey, JSON.stringify(hist), 600); } catch (x) {}
  }
  var tToday = timeRow ? _parseTimeRow(timeRow) : (function () { var td = _day(_sheet(TIME_SHEET), now, 25); return td ? _parseTimeRow(td.values.slice(1)) : { counts: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], logged: false }; })();
  var eToday = expRow ? _parseExpRow(expRow) : (function () { var ed = _day(_sheet(EXP_SHEET), now, 7); return ed ? _parseExpRow(ed.values.slice(1)) : 0; })();
  var days = hist.concat([{ iso: todayIso, month: Number(todayIso.slice(5, 7)) - 1, logged: tToday.logged, counts: tToday.counts, spent: eToday, habits: habitsByIso[todayIso] || {} }]);
  var yn = Number(year), yDays = ((yn % 4 === 0 && yn % 100 !== 0) || yn % 400 === 0) ? 366 : 365;
  return questProgress(goals, days, todayIso, yDays);
}

function _today(name, props) {
  var now = new Date(), time = _day(_sheet(TIME_SHEET), now, 25), exp = _day(_sheet(EXP_SHEET), now, 7);
  var timeRow = time ? time.values.slice(1) : new Array(24).fill('');
  var expRow = exp ? exp.values.slice(1) : new Array(6).fill('');
  var hours = timeRow.map(function (v) {
    return String(v).trim() === '' || typeof v === 'boolean' || !LEGEND[Number(v)] ? null : Number(v);
  });
  var names = _timetables();
  if (names.indexOf(name) < 0) name = '';
  var plan = (name && _planToday(name)) || { codes: null, labels: null }, sum = daySummary(hours, plan.codes);
  var spent = _parseExpRow(expRow);
  var quests = null, penalty = null;
  props = props || _props().getProperties();
  var pen = _penaltyRaw(props.PENALTY);
  if (_ss().getSheetByName(GOALS_SHEET) || pen.active) {
    try {
      quests = _questsSnapshot(now.getTime(), timeRow, expRow);
      penalty = _penaltyPublic(pen, pen.active ? recoveryMinutes(_events(pen.since), pen.since, now.getTime()) : 0);
    } catch (x) { console.error(x); }
  }
  return { hours: hours, efficiency: sum.efficiency, match: sum.match, spent: _round(spent), plan: plan.codes, labels: plan.labels, timetables: names, timetable: name,
    quests: quests, penalty: penalty,
    expenses: _ledgerRows(100).sort(function (a, b) { return b.t - a.t; }).slice(0, 5).map(function (r) { // emails can arrive late, so not by row
      return { id: r.id, time: r.t, amount: r.amount, category: r.category, merchant: r.merchant, status: r.status, original: r.original };
    }) };
}

// ---------- setup ----------
function installTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (['tick', 'importDbsEmails'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('tick').timeBased().everyHours(1).create();
  ScriptApp.newTrigger('importDbsEmails').timeBased().everyMinutes(15).create();
}

// Creates a tracker tab with its header row if it is missing (true if it did). An existing tab only gets the columns it lacks.
function _ensureTab(name, headers) {
  var sh = _ss().getSheetByName(name), made = !sh;
  if (made) sh = _ss().insertSheet(name);
  var have = sh.getMaxColumns();
  if (have < headers.length) sh.insertColumnsAfter(have, headers.length - have);
  if (!made) return false;
  sh.getRange(1, 1, 1, headers.length).setNumberFormat('@').setFontWeight('bold').setValues([headers]); // '@' (text): Sheets would turn "12am" into a time
  sh.getRange(2, 1, 366, 1).setNumberFormat('ddd, d mmm yy');
  sh.setFrozenRows(1);
  return true;
}

// Copies both tracker tabs and the dashboard (if they hold anything) before setupYear clears them. Never overwrites an earlier copy.
function _archive(year) {
  var t = _sheet(TIME_SHEET), x = _sheet(EXP_SHEET), ss = _ss();
  var used = function (sh, col, width) {
    return sh.getRange(2, col, sh.getMaxRows() - 1, width).getValues().some(function (r) { return r.some(function (v) { return v !== ''; }); });
  };
  if (!used(t, 2, 25) && !used(x, 2, 6) && !used(x, 9, 1)) return;
  var first = t.getRange(2, 1).getValue(), was = first instanceof Date ? Utilities.formatDate(first, _tz(), 'yyyy') : year - 1;
  var keep = function (sh) {
    var base = sh.getName() + ' ' + was, name = base;
    for (var i = 2; ss.getSheetByName(name); i++) name = base + ' (' + i + ')';
    return sh.copyTo(ss).setName(name);
  };
  keep(t); keep(x);
  var dash = ss.getSheetByName(DASH_SHEET);
  if (!dash) return;
  var v = dash.getDataRange().getValues(); // its formulas follow the live tabs, so the copy gets plain values
  keep(dash).getRange(1, 1, v.length, v[0].length).setValues(v);
}

function _applyColours() {
  var t = _sheet(TIME_SHEET), leg = t.getRange('AA2:AB11'), grid = t.getRange(2, 2, t.getMaxRows() - 1, 24);
  leg.setValues(LEGEND.map(function (l, i) { return [i, l]; }));
  leg.setBackgrounds(COLORS.map(function (c) { var s = _tint(c); return [s, s]; })).setFontColor('#000000');
  t.setConditionalFormatRules(COLORS.map(function (c, i) {
    return SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(String(i)).setBackground(_tint(c)).setFontColor('#000000').setRanges([grid]).build();
  }));
  _timetables().forEach(function (name) {
    var sh = _sheet(name), g = _timetableCells(sh);
    if (g.end < 2 || g.width < 2) return;
    sh.getRange(2, 2, g.end - 1, g.width - 1).setBackgrounds(g.cells.slice(1, g.end).map(function (row) {
      return row.slice(1, g.width).map(function (v) { var c = planCode(v); return c == null ? null : _tint(COLORS[c]); });
    })).setFontColor('#000000');
  });
}

// Re-applies colours to TIME TRACKER and any timetable tabs without clearing data.
function applyColours() {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { _applyColours(); SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
}

function _ensureGoals() {
  var ss = _ss(), sh = ss.getSheetByName(GOALS_SHEET);
  if (sh) return false;
  sh = ss.insertSheet(GOALS_SHEET);
  sh.getRange(1, 1, 1, 7).setNumberFormat('@').setFontWeight('bold').setValues([['QUEST', 'TYPE', 'CODES', 'DAILY', 'ANNUAL', 'UNIT', 'DONE']]);
  sh.getRange(2, 1, DEFAULT_GOALS.length, 7).setValues(DEFAULT_GOALS);
  sh.setFrozenRows(1);
  return true;
}

// Replaces the GOALS tab with the latest DEFAULT_GOALS.
function resetGoals() {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = _ss(), sh = ss.getSheetByName(GOALS_SHEET);
    if (sh) ss.deleteSheet(sh);
    _clearQHist();
    var created = _ensureGoals();
    SpreadsheetApp.flush();
    return created;
  } finally { lock.releaseLock(); }
}

// Creates the GOALS tab with default daily quests without touching existing data.
function setupGoals() {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { _ensureGoals(); SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
}

function setupYear(year) {
  year = year || new Date().getFullYear();
  try { importDbsEmails(); } catch (e) { console.error('import before reset failed: ' + e); } // late December alerts
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var hours = [];
    for (var h = 0; h < 24; h++) hours.push((h % 12 || 12) + (h < 12 ? 'am' : 'pm'));
    _ensureTab(TIME_SHEET, ['DATE'].concat(hours, ['NOTES', 'LEGEND', '']));
    if (_ensureTab(EXP_SHEET, ['DATE'].concat(CATEGORIES, ['TOTAL', 'NOTES'])))
      _sheet(EXP_SHEET).getRange(2, 8, 366, 1).setFormulaR1C1('=IF(COUNT(RC[-6]:RC[-1]),SUM(RC[-6]:RC[-1]),"")');
    _ensureGoals();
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
    _applyColours();
    _clearQHist();
    _props().setProperty('PENALTY', '');
  } finally { lock.releaseLock(); }
}

if (typeof module !== 'undefined') module.exports = { applyEvent: applyEvent, hourCodes: hourCodes, parseMoney: parseMoney, parseDbsAlert: parseDbsAlert, parseGrabReceipt: parseGrabReceipt,
  categorize: _categorize, merchantKey: _merchantKey, contextCategory: _contextCategory, eventTime: eventTime, planCode: planCode, planDay: planDay, missedTap: missedTap, daySummary: daySummary,
  parseGoalRows: parseGoalRows, questProgress: questProgress, recoveryMinutes: recoveryMinutes, evalPenalty: evalPenalty, LEGEND: LEGEND, COLORS: COLORS, tint: _tint };
