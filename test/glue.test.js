// Runs the Apps Script glue of Code.gs against small in-memory fakes of the Google services.
const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../apps-script/Code.gs'), 'utf8');
const H = 3600000, MIN = 60000;

function world() {
  class Clock extends Date {
    constructor(...a) { if (a.length) super(...a); else super(Clock.t); }
    static now() { return Clock.t; }
  }
  Clock.t = +new Date(2027, 2, 10, 12, 0); // Wed 10 Mar 2027, noon
  const w = { Clock, writes: 0, emails: [], rates: {}, locks: 0, fetches: [], sentMail: [] };
  const A1 = a => { const m = a.match(/^([A-Z]+)(\d+)$/); return [Number(m[2]), [...m[1]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0)]; };

  function sheet(name) {
    const sh = { name, cells: new Map(), notes: new Map(), bgs: new Map(), rules: [], merges: [], cols: 26 };
    const key = (r, c) => r + ',' + c;
    const last = () => Math.max(0, ...[...sh.cells.keys()].map(k => Number(k.split(',')[0])));
    const get = (r, c) => { const v = sh.cells.get(key(r, c)); return typeof v === 'function' ? v() : v === undefined ? '' : v; }; // a function stands for a formula
    const set = (r, c, v) => {
      w.writes++;
      if (typeof v === 'string' && v[0] === "'") v = v.slice(1); // like Sheets: the apostrophe marks text and is not part of it
      else if (typeof v === 'string' && /^=/.test(v)) throw new Error('formula injected: ' + v);
      if (v === '' || v == null) sh.cells.delete(key(r, c)); else sh.cells.set(key(r, c), v);
    };
    const range = (row, col, h = 1, wd = 1) => {
      const grid = f => Array.from({ length: h }, (_, i) => Array.from({ length: wd }, (_, j) => f(row + i, col + j)));
      const each = f => grid(f);
      const rangeObj = {
        getRow: () => row, getColumn: () => col, getLastRow: () => row + h - 1, getLastColumn: () => col + wd - 1, getSheet: () => api,
        getValue: () => get(row, col), getValues: () => grid(get), getDisplayValue: () => String(get(row, col)), getDisplayValues: () => grid((r, c) => String(get(r, c))),
        setValue: v => set(row, col, v), setValues: vs => each((r, c) => set(r, c, vs[r - row][c - col])),
        setBackgrounds: bs => { w.writes++; each((r, c) => { const v = bs[r - row][c - col]; if (v == null || v === '') sh.bgs.delete(key(r, c)); else sh.bgs.set(key(r, c), v); }); return rangeObj; },
        setFontColor() { return rangeObj; },
        setFormula: f => { const m = f.match(/CURRENCY:(\w{3})SGD/); w.writes++; sh.cells.set(key(row, col), w.rates[m[1]] || '#N/A'); },
        setFormulaR1C1: f => { w.writes++; each((r, c) => sh.cells.set(key(r, c), f)); },
        setNumberFormat() { return this; }, setFontWeight() { return this; },
        clearContent: () => each((r, c) => sh.cells.delete(key(r, c))),
        getNotes: () => grid((r, c) => sh.notes.get(key(r, c)) || ''), setNotes: ns => each((r, c) => sh.notes.set(key(r, c), ns[r - row][c - col])),
        clearNote: () => each((r, c) => sh.notes.delete(key(r, c))),
        getMergedRanges: () => sh.merges.map(([r, c, mh, mw]) => range(r, c, mh, mw)),
      };
      return rangeObj;
    };
    const api = {
      sh, get, set, range,
      getName: () => sh.name, setName: n => { sh.name = n; return api; },
      getRange: (a, b, c, d) => {
        if (typeof a === 'string') {
          const [from, to] = a.split(':').map(A1);
          [a, b, c, d] = [from[0], from[1], to ? to[0] - from[0] + 1 : 1, to ? to[1] - from[1] + 1 : 1];
        }
        if (b + (d || 1) - 1 > sh.cols) throw new Error('The coordinates of the range are outside the dimensions of the sheet.');
        return range(a, b, c, d);
      },
      getMaxColumns: () => sh.cols, insertColumnsAfter: (after, howMany) => { sh.cols += howMany; }, setFrozenRows() {},
      getConditionalFormatRules: () => sh.rules, setConditionalFormatRules: rs => { w.writes++; sh.rules = rs; },
      getLastRow: last, getMaxRows: () => 400,
      getDataRange: () => range(1, 1, last(), Math.max(...[...sh.cells.keys()].map(k => Number(k.split(',')[1])))),
      appendRow: vs => { const r = last() + 1; vs.forEach((v, j) => set(r, j + 1, v)); },
      copyTo: () => {
        const copy = sheet('Copy of ' + sh.name);
        copy.sh.cells = new Map(sh.cells); copy.sh.notes = new Map(sh.notes); copy.sh.bgs = new Map(sh.bgs); copy.sh.rules = sh.rules.slice(); copy.sh.cols = sh.cols; w.tabs.push(copy);
        return copy;
      },
    };
    return api;
  }
  w.tabs = [];
  w.tab = name => w.tabs.find(t => t.getName() === name);
  w.add = name => { const t = sheet(name); w.tabs.push(t); return t; };
  const year = (name) => { const t = w.add(name); for (let i = 0; i < 365; i++) t.set(i + 2, 1, new Clock(2027, 0, 1 + i)); return t; };
  w.time = year('TIME TRACKER'); w.exp = year('EXPENDATURE TRACKER');

  const props = new Map([['TOKEN', 'k']]), cache = new Map(), labelled = new Set();
  w.props = props;
  const pad = n => String(n).padStart(2, '0');
  const ss = { getSheetByName: n => w.tab(n) || null, getSheets: () => w.tabs, insertSheet: w.add, deleteSheet: t => { const i = w.tabs.indexOf(t); if (i >= 0) w.tabs.splice(i, 1); }, getSpreadsheetTimeZone: () => 'local' };
  const ctx = {
    Date: Clock, console: { log() {}, error() {} },
    UrlFetchApp: { fetch: (url, opts) => w.fetches.push({ url, payload: JSON.parse(opts.payload) }) },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ss,
      flush() { if (w.flushError) throw new Error(w.flushError); },
      newConditionalFormatRule: () => {
        const rule = {};
        const b = {
          whenTextEqualTo: s => (rule.text = s, b),
          setBackground: c => (rule.bg = c, b),
          setFontColor: c => (rule.fg = c, b),
          setRanges: rs => (rule.ranges = rs, b),
          build: () => rule,
        };
        return b;
      },
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props.has(k) ? props.get(k) : null, setProperty: (k, v) => { w.writes++; props.set(k, v); }, getProperties: () => Object.fromEntries(props) }) },
    CacheService: { getScriptCache: () => ({ get: k => cache.get(k) || null, put: (k, v) => cache.set(k, v), remove: k => cache.delete(k) }) },
    LockService: { getScriptLock: () => ({ waitLock() { if (w.busy) throw new Error('lock timeout'); w.locks++; }, releaseLock() { w.locks--; } }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ setMimeType: () => JSON.parse(s) }) },
    Utilities: {
      getUuid: () => 'uuid-' + Math.random(), sleep() {},
      formatDate: (d, tz, f) => f === 'yyyy' ? String(d.getFullYear()) : d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()),
      parseDate: s => { const [y, m, d] = s.split('-').map(Number); return new Clock(y, m - 1, d); },
    },
    GmailApp: {
      getUserLabelByName: () => ({}), createLabel: () => ({}),
      sendEmail: (to, subject, body) => w.sentMail.push({ to, subject, body }),
      search: query => {
        const grouped = new Map();
        w.emails.forEach(e => {
          const key = e.subject || e.id;
          if (!grouped.has(key)) grouped.set(key, []);
          grouped.get(key).push(e);
        });
        const excludeLabel = /-label:/.test(query || '');
        return [...grouped.entries()].filter(([key]) => !(excludeLabel && labelled.has(key))).map(([key, msgs]) => ({
          addLabel: () => labelled.add(key),
          getMessages: () => msgs.map(e => ({
            getId: () => e.id,
            getDate: () => new Clock(e.t),
            getPlainBody: () => e.plainBody !== undefined ? e.plainBody : e.body,
            getBody: () => e.body,
            getFrom: () => 'X <' + (e.from || 'paylah.alert@dbs.com') + '>',
            getSubject: () => e.subject || e.id,
          })),
        }));
      },
    },
  };
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  w.gs = ctx;
  w.post = body => ctx.doPost({ postData: { contents: JSON.stringify({ token: 'k', ...body }) } });
  w.today = () => ctx.doGet({ parameter: { token: 'k', today: '1' } }).today;
  w.mail = (id, amount, to, t = Clock.t) => w.emails.push({ id, t, body: 'Amount: ' + amount + '\nTo: ' + to + '\n' });
  w.row = (d = new Clock()) => Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(2027, 0, 1)) / 86400000) + 2;
  w.food = () => w.exp.get(w.row(), 2);
  w.ledger = () => w.tab('EXPENSE LOG');
  w.statuses = () => Array.from({ length: w.ledger().getLastRow() - 1 }, (_, i) => w.ledger().get(i + 2, 7));
  w.hour = (h, d) => w.time.get(w.row(d), 2 + h);
  w.logRows = () => w.tab('LOG') ? w.tab('LOG').getLastRow() - 1 : 0;
  return w;
}

// a camera check that changes nothing writes nothing; one that does is logged and undone again
let w = world();
w.post({ type: 'set', code: 2 });
let n = w.writes, rows = w.logRows();
assert.ok(w.post({ type: 'camera', phone: false }).ok);
assert.strictEqual(w.writes, n);
assert.strictEqual(w.post({ type: 'camera', phone: true }).effective, 9);
n = w.writes; w.post({ type: 'camera', phone: true }); assert.strictEqual(w.writes, n);
assert.strictEqual(w.post({ type: 'camera', phone: false }).effective, 2);
assert.strictEqual(w.logRows(), rows + 2);

// a tap left alone goes stale and stops filling the grid; tapping the same activity again renews it
w = world();
assert.strictEqual(w.post({ type: 'set', code: 3 }).stale, false); // Wed noon
w.Clock.t = +new Date(2027, 2, 12, 9, 30); // Fri
w.gs.tick();
assert.strictEqual(w.gs.doGet({ parameter: { token: 'k' } }).stale, true);
const filled = d => w.time.range(w.row(new w.Clock(2027, 2, d)), 2, 1, 24).getValues()[0].filter(v => v !== '').length;
assert.deepStrictEqual([11, 12].map(filled), [0, 0]);
assert.strictEqual(w.post({ type: 'set', code: 3 }).stale, false);
w.Clock.t += 10 * MIN; w.gs.tick();
assert.strictEqual(filled(12), 1);

// expense -> undo -> restore, on top of a hand-typed total
w = world();
w.exp.set(w.row(), 2, 10); w.exp.set(w.row(), 9, 'cash');
let r = w.post({ type: 'expense', amount: 4.5, merchant: 'kopi', id: 'a' });
assert.deepStrictEqual([r.expense.status, r.expense.amount, w.food()], ['ok', 4.5, 14.5]);
w.post({ type: 'expense', amount: 4.5, merchant: 'kopi', id: 'a' }); // the same id again
assert.strictEqual(w.food(), 14.5); assert.deepStrictEqual(w.statuses(), ['ok']);
w.post({ type: 'undo', id: 'a' }); w.post({ type: 'undo', id: 'a' });
assert.strictEqual(w.food(), 10); assert.strictEqual(w.exp.get(w.row(), 9), 'cash');
w.post({ type: 'restore', id: 'a' }); w.post({ type: 'restore', id: 'a' });
assert.strictEqual(w.food(), 14.5); assert.strictEqual(w.exp.get(w.row(), 9), 'cash; kopi');
assert.deepStrictEqual(w.post({ type: 'undo', id: 'nope' }), { ok: false, error: 'not found' });
assert.strictEqual(w.post({ type: 'expense', amount: 'abc' }).retry, undefined);

// outside text never becomes a formula (the fake throws on a bare "=")
assert.ok(w.post({ type: 'expense', amount: 1, merchant: '=HYPERLINK("x")', id: '=1' }).ok);
assert.ok(w.post({ type: 'undo', id: '=1' }).ok);

// foreign currency: converted, original kept, last known rate as fallback, no rate -> retry
w = world();
r = w.post({ type: 'expense', amount: 'US$20', id: 'u', category: 'FOOD' });
assert.strictEqual(r.retry, true);
w.rates.USD = 1.355;
r = w.post({ type: 'expense', amount: 'US$20', id: 'u', category: 'FOOD' });
assert.strictEqual(r.expense.amount, 27.1); assert.strictEqual(w.food(), 27.1);
assert.strictEqual(w.ledger().get(2, 8), 'USD 20');
assert.strictEqual(w.ledger().get(1, 12), '', 'scratch cell cleared');

// a failed import is retried and counted once; later messages of the same run are counted once
w = world();
const t0 = w.Clock.t;
w.mail('m1', 'SGD1.00', 'kopi one', t0 - 30 * MIN);
w.mail('m2', 'USD2.00', 'kopi two', t0 - 20 * MIN); // no USD rate yet
w.mail('m3', 'SGD3.00', 'kopi three', t0 - 10 * MIN);
w.gs.importDbsEmails();
assert.strictEqual(w.food(), 4);
assert.ok(w.props.get('MAIL_SEEN'));
w.gs.importDbsEmails();
assert.strictEqual(w.food(), 4);
w.rates.USD = 1.5;
w.gs.importDbsEmails(); w.gs.importDbsEmails();
assert.strictEqual(w.food(), 7); assert.strictEqual(w.statuses().length, 3);

// a row left `failed` by a crash is finished on retry, on the same row
w = world();
w.exp.set(w.row(), 1, ''); // today's date is missing
w.mail('m', 'SGD5.00', 'kopi');
w.gs.importDbsEmails();
assert.deepStrictEqual(w.statuses(), ['failed']);
w.exp.set(w.row(), 1, new w.Clock());
w.gs.importDbsEmails(); w.gs.importDbsEmails();
assert.deepStrictEqual(w.statuses(), ['ok']); assert.strictEqual(w.food(), 5);

// Grab receipts are imported; a card alert for the same ride counts once, whichever comes first; listed payees are skipped by exact name
w = world();
w.props.set('SKIP_PAYEES', 'zQ, My Wallet');
const ride = (id, amount) => w.emails.push({ id, t: w.Clock.t, from: 'no-reply@grab.com', subject: 'Your Grab E-Receipt', body: '<p>Total Paid</p><p>S$' + amount + '</p>' });
const next = f => { w.Clock.t += 20 * MIN; f(); w.gs.importDbsEmails(); };
next(() => ride('g1', '12.50')); next(() => w.mail('c1', 'SGD12.50', 'GRAB*A-1'));
next(() => w.mail('c2', 'SGD8.00', 'GRAB*A-2')); next(() => ride('g2', '8.00'));
next(() => w.mail('c3', 'SGD12.50', 'kopi')); // same amount, another payee
next(() => { w.mail('s1', 'SGD50.00', 'ZQ'); w.mail('s2', 'SGD5.00', 'my wallet'); w.mail('s3', 'SGD3.00', 'zQ Tan'); });
assert.deepStrictEqual([2, 3, 7].map(c => w.exp.get(w.row(), c)), [12.5, 20.5, 3]);
assert.strictEqual(w.exp.get(w.row(), 9), 'Grab ride; GRAB*A-2; kopi; zQ Tan');
w.Clock.t += 24 * H; w.gs.importDbsEmails(); next(() => ride('g3', '8.00')); // the next day it is a new ride
assert.strictEqual(w.exp.get(w.row(), 3), 8);

// a typed hour survives writeDay; clearing it hands it back
w = world();
w.Clock.t -= 3 * H; w.post({ type: 'set', code: 2 }); w.Clock.t += 3 * H; // studying since 9am
w.gs.tick();
assert.strictEqual(w.hour(10), 2);
const cell = w.time.range(w.row(), 12); // column of hour 10
w.time.sh.notes.set(w.row() + ',12', 'mine');
cell.setValue(4); w.gs.onEdit({ range: cell });
assert.strictEqual(w.time.sh.notes.get(w.row() + ',12'), 'mine\nmanual');
w.gs.tick();
assert.strictEqual(w.hour(10), 4);
cell.clearContent(); w.gs.onEdit({ range: cell });
assert.strictEqual(w.time.sh.notes.get(w.row() + ',12'), 'mine');
w.gs.tick();
assert.strictEqual(w.hour(10), 2);
// a multi-cell paste that only partly overlaps the grid marks just the grid cells
w.gs.onEdit({ range: w.time.range(1, 25, 3, 3) });
assert.ok(!w.time.sh.notes.get('1,25') && !w.time.sh.notes.get('2,26'));

// doPost exceptions come back as JSON asking for a retry
w = world();
w.busy = true;
assert.deepStrictEqual(w.post({ type: 'set', code: 2 }), { ok: false, error: 'lock timeout', retry: true });
assert.strictEqual(w.locks, 0);
w.busy = false; w.flushError = 'quota';
assert.strictEqual(w.post({ type: 'set', code: 2 }).retry, true);
assert.strictEqual(w.locks, 0);
w.flushError = '';
w.tabs.splice(w.tabs.indexOf(w.time), 1);
r = w.post({ type: 'set', code: 3 });
assert.ok(r.retry && /TIME TRACKER/.test(r.error));
assert.deepStrictEqual(w.post({ type: 'set', code: 11 }), { ok: false, error: 'bad code' });

// replayed offline tap lands in the right hour, and applying it twice changes nothing
w = world();
w.Clock.t = +new Date(2027, 2, 10, 8, 0); w.post({ type: 'set', code: 2 });
w.Clock.t = +new Date(2027, 2, 10, 12, 0);
const tap = { type: 'set', code: 4, t: +new Date(2027, 2, 10, 9, 0) };
assert.strictEqual(w.post(tap).effective, 4);
assert.deepStrictEqual([w.hour(8), w.hour(9), w.hour(11)], [2, 4, 4]);
rows = w.logRows(); w.post(tap);
assert.strictEqual(w.logRows(), rows);
// older than the latest choice: history only
assert.strictEqual(w.post({ type: 'set', code: 5, t: +new Date(2027, 2, 10, 8, 15) }).effective, 4);
assert.deepStrictEqual([w.hour(8), w.hour(9)], [5, 4]); // 8:00-8:15 stays 2, the other 45 min become 5
// two days back still rewrites that day
w = world();
w.post({ type: 'set', code: 8, t: w.Clock.t - 47 * H });
assert.strictEqual(w.hour(20, new w.Clock(2027, 2, 8)), 8);

// since: when the current activity began. "Started earlier" moves it back and fills those hours; the activity stays
w = world();
const noon = w.Clock.t, since = () => w.gs.doGet({ parameter: { token: 'k' } }).since;
w.post({ type: 'set', code: 7, t: noon - 3 * H }); w.post({ type: 'set', code: 3 });
assert.strictEqual(since(), noon);
w.Clock.t += 20 * MIN; w.post({ type: 'set', code: 3 }); // the same activity again
assert.strictEqual(since(), noon);
assert.strictEqual(w.hour(11), 7);
r = w.post({ type: 'set', code: 3, t: noon - 60 * MIN });
assert.deepStrictEqual([r.since, since(), r.effective, w.hour(10), w.hour(11)], [noon - 60 * MIN, noon - 60 * MIN, 3, 7, 3]);
w.post({ type: 'set', code: 7, t: noon - 90 * MIN }); // an older tap of something else is history only
assert.deepStrictEqual([since(), JSON.parse(w.props.get('STATE')).base], [noon - 60 * MIN, 3]);
w.props.set('STATE', JSON.stringify({ base: 7, baseT: noon, override: null })); // saved by an older version
assert.strictEqual(since(), noon);

// an expense queued yesterday lands on yesterday
w = world();
w.post({ type: 'expense', amount: 2, category: 'FOOD', id: 'y', t: w.Clock.t - 24 * H });
assert.strictEqual(w.exp.get(w.row() - 1, 2), 2); assert.strictEqual(w.food(), '');

// LOG: only the tail is read, growing until it reaches the day
w = world();
w.post({ type: 'set', code: 2 });
const log = w.tab('LOG');
for (let i = 0; i < 4000; i++) log.appendRow([new w.Clock(w.Clock.t + i * 1000), 2, 2, '', 'x', '']);
assert.strictEqual(w.gs._events(w.Clock.t - 1).length, 4001);
assert.strictEqual(w.gs._events(w.Clock.t + 3000 * 1000).length, 1600); // 200, 400, .. until the day is covered

// a day whose row was moved is still found; an unknown day is not
w = world();
w.time.set(w.row(), 1, 'x'); w.time.set(366, 1, new w.Clock());
w.post({ type: 'set', code: 2 }); w.Clock.t += 10 * MIN; w.gs.tick();
assert.strictEqual(w.time.get(366, 14), 2);
assert.strictEqual(w.gs._day(w.time, new w.Clock(2031, 0, 1), 25), null);
// a tap fills today only; the next tick settles the end of yesterday
w = world();
w.Clock.t = +new Date(2027, 2, 10, 22, 50); w.post({ type: 'set', code: 3 });
w.Clock.t = +new Date(2027, 2, 11, 0, 5); w.post({ type: 'set', code: 0 });
assert.strictEqual(w.hour(0), 3); // 5 min of 3 so far
w.Clock.t = +new Date(2027, 2, 11, 0, 40); w.gs.tick();
assert.strictEqual(w.hour(23, new w.Clock(2027, 2, 10)), 3); assert.strictEqual(w.hour(0), 0);

// forgotten taps: the tick puts in Sleep and School/Work, in the hours, in LOG and as the current activity. The next tap wins
w = world();
const office = w.add('Office');
['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].forEach((d, i) => d && office.set(1, i + 1, d));
for (let i = 18; i < 36; i++) { office.set(i - 16, 1, Math.floor(i / 2) + ':' + (i % 2 ? '30' : '00')); office.set(i - 16, 4, 'Work'); } // Wednesday 9:00-18:00
w.props.set('TIMETABLE', 'Office');
const tickAt = (h, m) => { w.Clock.t = +new Date(2027, 2, 10, h, m); w.gs.tick(); return w.gs.doGet({ parameter: { token: 'k' } }); };
w.Clock.t = +new Date(2027, 2, 9, 22, 33); w.post({ type: 'set', code: 3 }); w.post({ type: 'camera', phone: true });
assert.deepStrictEqual([tickAt(4, 20).effective, w.hour(3)], [9, 9]);
r = tickAt(5, 20);
assert.deepStrictEqual([r.effective, r.since, w.hour(3), w.hour(23, new w.Clock(2027, 2, 9))], [0, +new Date(2027, 2, 10), 0, 9]);
w.Clock.t = +new Date(2027, 2, 10, 8, 34); w.post({ type: 'set', code: 4 });
r = tickAt(9, 20); // School/Work began at 9:00
assert.deepStrictEqual([r.effective, r.since, w.hour(9)], [1, +new Date(2027, 2, 10, 9), 1]);
rows = w.logRows(); tickAt(10, 20);
assert.deepStrictEqual([w.logRows(), w.locks, w.tab('LOG').get(rows + 1, 6)], [rows, 0, 'auto']);
w.Clock.t = +new Date(2027, 2, 10, 19, 10); w.post({ type: 'set', code: 7 });
assert.deepStrictEqual([tickAt(20, 20).effective, w.hour(17), w.hour(19)], [7, 1, 7]);
w.Clock.t = +new Date(2027, 2, 11, 5, 10); w.post({ type: 'set', code: 4 }); // up before the tick of that hour: Sleep is history only
w.Clock.t += 40 * MIN; w.gs.tick();
assert.deepStrictEqual([JSON.parse(w.props.get('STATE')).base, w.hour(0), w.hour(4), w.hour(5)], [4, 0, 0, 4]);

// timetables: merged cells expand, and today reports plan, match and spend
w = world();
const plan = w.add('Term');
['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].forEach((d, i) => d && plan.set(1, i + 1, d));
['09:00', '09:30', '10:00', '10:30'].forEach((t, i) => plan.set(i + 2, 1, t));
plan.set(2, 2, 'Study'); plan.sh.merges.push([2, 2, 4, 7]); // 2h, all week
plan.set(6, 1, 'note: not a time');
assert.strictEqual(w.post({ type: 'timetable', name: 'TIME TRACKER' }).error, 'no such timetable');
assert.ok(w.post({ type: 'timetable', name: 'Term' }).ok);
w.Clock.t -= 3 * H; w.post({ type: 'set', code: 2 }); w.Clock.t += 3 * H; w.gs.tick();
w.post({ type: 'expense', amount: 3, merchant: 'kopi', id: 'k' });
let today = w.today();
assert.deepStrictEqual(today.timetables, ['Term']);
assert.deepStrictEqual(today.plan.slice(17, 23), [0, 2, 2, 2, 2, 0]);
assert.deepStrictEqual(Array.from(today.labels.slice(17, 23)), ['', 'Study', 'Study', 'Study', 'Study', '']);
assert.deepStrictEqual([today.match, today.efficiency, today.spent, today.hours[9], today.hours[13]], [2 / 3, 1, 3, 2, null]); // 11:00 studied, 11:00 is not in the plan
assert.deepStrictEqual([today.expenses[0].id, today.expenses[0].status, today.expenses[0].time], ['k', 'ok', w.Clock.t]);
assert.strictEqual(w.gs.doGet({ parameter: { token: 'k' } }).today, undefined);
assert.strictEqual(w.gs.doGet({ parameter: { token: 'k' } }).legend.length, 10);
// a change can bring the summary back with it, and still counts as saved when the summary fails
assert.deepStrictEqual(w.post({ type: 'undo', id: 'k', today: true }).today, w.today());
assert.deepStrictEqual([w.today().spent, w.today().expenses[0].status], [0, 'undone']);
assert.strictEqual(w.post({ type: 'set', code: 2 }).today, undefined);
const planOf = w.gs._cachedPlan; w.gs._cachedPlan = () => { throw new Error('no plan'); };
let kept = w.post({ type: 'restore', id: 'k', today: true }); w.gs._cachedPlan = planOf;
assert.deepStrictEqual([kept.ok, kept.today, w.today().spent], [true, undefined, 3]);
// the list of timetables follows a new tab, and the newest expense comes first even if it was imported before an older one
w.add('Break').set(1, 2, 'Monday');
assert.deepStrictEqual(w.today().timetables, ['Term', 'Break']);
w.post({ type: 'expense', amount: 1, merchant: 'bus', id: 'older', t: w.Clock.t - 5 * H });
assert.deepStrictEqual(Array.from(w.today().expenses, x => x.id), ['k', 'older']);

// setupYear imports pending mail, archives before clearing, and never overwrites an archive
w = world();
w.time.set(w.row(), 2, 7); w.time.sh.notes.set(w.row() + ',2', 'manual');
const dash = w.add('DASHBOARD'); dash.sh.cells.set('1,1', () => w.time.get(70, 2)); // follows the live tab
w.mail('late', 'SGD8.00', 'kopi');
w.Clock.t += 5 * MIN;
w.gs.setupYear(2028);
const old = w.tab('TIME TRACKER 2027'), oldExp = w.tab('EXPENDATURE TRACKER 2027');
assert.strictEqual(old.get(69 + 1, 2), 7);
assert.strictEqual(oldExp.get(70, 2), 8);
assert.deepStrictEqual([w.tab('DASHBOARD 2027').get(1, 1), dash.get(1, 1)], [7, '']); // the copy keeps last year's figures
assert.strictEqual(w.time.get(70, 2), ''); assert.strictEqual(w.exp.get(70, 2), ''); assert.strictEqual(w.time.sh.notes.size, 0);
assert.strictEqual(w.time.get(2, 1).getFullYear(), 2028);
w.gs.setupYear(2028); // nothing to lose: no new copy
assert.strictEqual(w.tabs.filter(t => / 20\d\d/.test(t.getName())).length, 3);
w.time.set(2, 2, 3); w.gs.setupYear(2028);
w.time.set(2, 2, 4); w.gs.setupYear(2028);
assert.strictEqual(w.tab('TIME TRACKER 2028').get(2, 2), 3);
assert.strictEqual(w.tab('TIME TRACKER 2028 (2)').get(2, 2), 4);
assert.strictEqual(w.tab('TIME TRACKER 2027').get(70, 2), 7);
assert.strictEqual(w.locks, 0);

// setupYear builds the tracker tabs on an empty spreadsheet, and only widens a hand-made one
w = world(); w.tabs.length = 0;
w.gs.setupYear(2027);
w.time = w.tab('TIME TRACKER'); w.exp = w.tab('EXPENDATURE TRACKER');
assert.deepStrictEqual([1, 2, 14, 25, 26, 27].map(c => w.time.get(1, c)), ['DATE', '12am', '12pm', '11pm', 'NOTES', 'LEGEND']);
assert.strictEqual(w.time.get(11, 28), 'Wasted');
assert.strictEqual(w.time.sh.bgs.get('2,27'), '#c1c7e3');
assert.strictEqual(w.time.sh.bgs.get('11,28'), '#ffb8b8');
assert.strictEqual(w.time.getConditionalFormatRules().length, 10);
assert.strictEqual(w.time.getConditionalFormatRules()[0].text, '0');
assert.strictEqual(w.time.getConditionalFormatRules()[0].bg, '#c1c7e3');
assert.strictEqual(w.time.getConditionalFormatRules()[9].text, '9');
assert.strictEqual(w.time.getConditionalFormatRules()[9].bg, '#ffb8b8');
assert.deepStrictEqual(w.exp.getRange(1, 1, 1, 9).getValues()[0], ['DATE', 'FOOD', 'TRANSPORT', 'EDUCATION', 'HEALTH', 'SHOPPING', 'MISCALLENEOUS', 'TOTAL', 'NOTES']);
const total = '=IF(COUNT(RC[-6]:RC[-1]),SUM(RC[-6]:RC[-1]),"")';
assert.deepStrictEqual([w.exp.get(2, 8), w.exp.get(367, 8)], [total, total]);
w.gs.setupYear(2027); // still empty: nothing to archive
assert.ok(!w.tabs.some(t => / 20\d\d/.test(t.getName())));
w.post({ type: 'set', code: 3 }); w.Clock.t += 10 * MIN; w.gs.tick();
assert.strictEqual(w.hour(12), 3);
w.post({ type: 'expense', amount: 4.5, category: 'FOOD', id: 'f' });
assert.strictEqual(w.food(), 4.5);
w = world(); w.time.set(1, 2, 'midnight'); w.gs.setupYear(2027);
assert.deepStrictEqual([w.time.getMaxColumns(), w.time.get(1, 2)], [28, 'midnight']);

// backdated offline row at the bottom of LOG must not truncate _events
w = world();
const dayStart = +new Date(2027, 2, 10, 0, 0);
w.Clock.t = dayStart + 10 * H;
w.post({ type: 'set', code: 2 });
const log2 = w.tab('LOG');
for (let i = 0; i < 250; i++) log2.appendRow([new w.Clock(dayStart + 10 * H + i * 1000), 2, 2, '', 'camera', '']);
log2.appendRow([new w.Clock(dayStart - 5 * H), 0, 0, '', 'set', 'offline']);
assert.strictEqual(w.gs._events(dayStart).length, 252);

// undoing the only expense in a category clears the cell to '' instead of leaving 0
w = world();
w.post({ type: 'expense', amount: 4.5, merchant: 'kopi', id: 'only' });
assert.strictEqual(w.food(), 4.5);
w.post({ type: 'undo', id: 'only' });
assert.strictEqual(w.food(), '');
assert.strictEqual(w.today().spent, 0);

// whitespace-only cell in TIME TRACKER is ignored (not marked manual, not counted as 0 Sleep)
w = world();
const wsCell = w.time.range(w.row(), 4);
wsCell.setValue(' '); w.gs.onEdit({ range: wsCell });
assert.strictEqual(w.time.sh.notes.get(w.row() + ',4') || '', '');
assert.strictEqual(w.today().hours[2], null);

// _twin uses a 2-hour window: same SGD Grab fare 3 hours later counts as a new ride, 20 min later is deduplicated
w = world();
const ride2 = (id, amount) => w.emails.push({ id, t: w.Clock.t, from: 'no-reply@grab.com', subject: 'Your Grab E-Receipt', body: '<p>Total Paid</p><p>S$' + amount + '</p>' });
ride2('ga', '9.00'); w.gs.importDbsEmails();
w.Clock.t += 20 * MIN; w.mail('ca', 'SGD9.00', 'GRAB*A-10'); w.gs.importDbsEmails();
assert.strictEqual(w.exp.get(w.row(), 3), 9);
w.Clock.t += 3 * H; ride2('gb', '9.00'); w.gs.importDbsEmails();
assert.strictEqual(w.exp.get(w.row(), 3), 18);

// standalone applyColours() colours TIME TRACKER and timetable tabs without clearing data
w = world();
w.time.insertColumnsAfter(26, 2);
w.time.set(w.row(), 2, 3);
const tt = w.add('Week');
['', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'].forEach((d, i) => d && tt.set(1, i + 1, d));
tt.set(2, 1, '09:00'); tt.set(2, 2, 'Work'); tt.set(3, 1, '09:30'); tt.set(3, 2, 'Mystery');
tt.set(4, 1, 'Notes'); tt.set(4, 2, 'Work'); // non-time row must stay uncoloured
tt.set(2, 3, 'Study'); tt.sh.merges.push([2, 3, 2, 1]); // merged Study spans row 2..3
w.gs.applyColours();
assert.strictEqual(w.time.get(w.row(), 2), 3);
assert.strictEqual(w.time.sh.bgs.get('2,27'), '#c1c7e3');
assert.strictEqual(w.time.getConditionalFormatRules().length, 10);
assert.strictEqual(tt.sh.bgs.get('2,2'), '#c5dcff');
assert.strictEqual(tt.sh.bgs.get('3,2'), undefined);
assert.strictEqual(tt.sh.bgs.get('2,3'), '#e1d1ff');
assert.strictEqual(tt.sh.bgs.get('3,3'), '#e1d1ff');
assert.strictEqual(tt.sh.bgs.get('4,2'), undefined);

// threaded PayWave alerts, delayed out-of-order alert, 7-day cutoff, and HTML-only multiline DBS alert
w = world();
const ct = w.Clock.t;
w.emails.push({ id: 'pw1', t: ct - 10 * MIN, from: 'ibanking.alert@dbs.com', subject: 'Card Transaction Alert', body: 'Amount: SGD 5.00\nTo: kopi shop\n' });
w.gs.importDbsEmails();
assert.strictEqual(w.food(), 5);
// second alert arrives in the SAME labelled thread
w.emails.push({ id: 'pw2', t: ct, from: 'ibanking.alert@dbs.com', subject: 'Card Transaction Alert', body: 'Amount: SGD 6.00\nTo: kopi stall\n' });
// delayed alert with an earlier timestamp than pw1 is still imported
w.emails.push({ id: 'pw3', t: ct - 2 * H, from: 'ibanking.alert@dbs.com', subject: 'Card Transaction Alert', plainBody: '', body: '<table><tr><td>Amount:</td><td>SGD 14.20</td></tr><tr><td>To:</td><td>TAN AH KOW</td></tr></table>' });
// 8-day-old alert in the same thread must be ignored
w.emails.push({ id: 'pw_old', t: ct - 8 * 24 * H, from: 'ibanking.alert@dbs.com', subject: 'Card Transaction Alert', body: 'Amount: SGD 99.00\nTo: kopi old\n' });
w.gs.importDbsEmails(); w.gs.importDbsEmails();
assert.strictEqual(w.food(), 11);
assert.strictEqual(w.exp.get(w.row(), 7), 14.2);

// recat moves active expense between columns, keeps notes intact, and trains merchant memory
const takRow = [2, 3, 4].find(r => w.ledger().get(r, 5) === 'TAN AH KOW');
const takId = w.ledger().get(takRow, 1);
assert.strictEqual(w.ledger().get(takRow, 4), 'MISCALLENEOUS');
assert.ok(w.post({ type: 'recat', id: takId, category: 'FOOD' }).ok);
assert.strictEqual(w.exp.get(w.row(), 7), '');
assert.strictEqual(w.food(), 25.2);
assert.strictEqual(w.ledger().get(takRow, 4), 'FOOD');
assert.strictEqual(w.exp.get(w.row(), 9), 'kopi shop; TAN AH KOW; kopi stall');
// future TAN AH KOW payment auto-classifies as FOOD via merchant memory
w.post({ type: 'expense', amount: 8, merchant: 'TAN AH KOW', id: 'tak2' });
assert.strictEqual(w.food(), 33.2);
assert.strictEqual(w.ledger().get(5, 4), 'FOOD');
// recat on an undone expense updates ledger only, then restore lands in the new category
w.post({ type: 'undo', id: 'tak2' });
assert.strictEqual(w.food(), 25.2);
w.post({ type: 'recat', id: 'tak2', category: 'HEALTH' });
assert.strictEqual(w.exp.get(w.row(), 5), '');
w.post({ type: 'restore', id: 'tak2' });
assert.strictEqual(w.exp.get(w.row(), 5), 8);

// timetable context classifies unknown meal-time payments <= $60 as FOOD, > $60 stays MISCALLENEOUS
w = world();
const dtt = w.add('MealPlan');
['', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'].forEach((d, i) => d && dtt.set(1, i + 1, d));
dtt.set(2, 1, '18:00'); dtt.set(2, 4, 'Dinner'); // Wed 18:00
w.props.set('TIMETABLE', 'MealPlan');
w.Clock.t = +new Date(2027, 2, 10, 18, 40);
w.post({ type: 'expense', amount: 12, merchant: 'STALL 08', id: 'meal_ok' });
w.post({ type: 'expense', amount: 120, merchant: 'STALL 09', id: 'meal_big' });
assert.strictEqual(w.food(), 12);
assert.strictEqual(w.exp.get(w.row(), 7), 120);

// 2027 Quests, setupGoals(), check milestone updates, and Hardcore Penalty lifecycle with webhooks + email
w = world();
w.props.set('PENALTY_WEBHOOK', 'https://example.com/start');
w.props.set('PENALTY_CLEAR_WEBHOOK', 'https://example.com/clear');
w.props.set('PENALTY_EMAIL', 'me@example.com');
w.time.set(w.row(), 2, 3);
w.gs.setupGoals();
assert.strictEqual(w.time.get(w.row(), 2), 3); // non-destructive
assert.ok(w.tab('GOALS'));
const gSh = w.tab('GOALS');
gSh.appendRow(['Ship Apps', 'check', '', '', 4, 'apps', 0]);
w.gs.setupGoals(); // must not overwrite existing GOALS
assert.strictEqual(gSh.getLastRow(), 10);
assert.ok(w.post({ type: 'goal', name: 'Ship Apps', delta: 1 }).ok);
assert.strictEqual(gSh.get(10, 7), 1);
// Daily count/check-in quests stored in HABITS tab (never listed as a timetable)
assert.ok(w.post({ type: 'goal', name: 'Water Consumption', delta: 0.5 }).ok);
assert.ok(w.post({ type: 'goal', name: 'Water Consumption', delta: 0.5 }).ok);
assert.ok(w.post({ type: 'goal', name: 'Water Consumption', delta: -0.5 }).ok);
assert.ok(w.post({ type: 'goal', name: 'Quiet Time & Reflection', delta: 0.5 }).ok);
assert.ok(w.post({ type: 'goal', name: 'Daily Reading (1/mo)', delta: 0.5 }).ok);
assert.strictEqual(w.tab('HABITS').getLastRow(), 4); // header + 3 quest rows
const qt = w.today();
assert.ok(qt.timetables.indexOf('HABITS') < 0);
assert.ok(qt.quests && qt.quests.items.length === 9);
assert.strictEqual(qt.quests.items[8].ytd, 1);
assert.strictEqual(qt.quests.items.find(x => x.name === 'Water Consumption').cur, 0.5);
const qtr = qt.quests.items.find(x => x.name === 'Quiet Time & Reflection');
const dr = qt.quests.items.find(x => x.name === 'Daily Reading (1/mo)');
assert.deepStrictEqual([qtr.cur, qtr.unit, qtr.hit], [0.5, 'h', true]);
assert.deepStrictEqual([dr.cur, dr.unit, dr.hit], [0.5, 'h', true]);

// 2h Wasted triggers Penalty + webhook + email; 30m focus stays active; 60m focus clears + clear webhook
w.time.set(w.row(), 3, 9);
w.time.set(w.row(), 4, 9);
const penOn = w.post({ type: 'set', code: 2 });
assert.strictEqual(penOn.penalty.active, true);
assert.strictEqual(w.fetches.length, 1);
assert.strictEqual(w.fetches[0].url, 'https://example.com/start');
assert.strictEqual(w.fetches[0].payload.event, 'penalty_start');
assert.strictEqual(w.sentMail.length, 1);
w.Clock.t += 30 * MIN;
assert.strictEqual(w.gs.doGet({ parameter: { token: 'k' } }).penalty.doneMin, 30);
w.Clock.t += 35 * MIN;
const penOff = w.post({ type: 'set', code: 7 });
assert.strictEqual(penOff.penalty.active, false);
assert.strictEqual(w.fetches.length, 2);
assert.strictEqual(w.fetches[1].url, 'https://example.com/clear');
assert.strictEqual(w.fetches[1].payload.event, 'penalty_clear');

// resetGoals replaces GOALS cleanly with the 8 default quests
w.gs.resetGoals();
assert.strictEqual(w.tab('GOALS').getLastRow(), 9);

// setupYear clears any leftover prior-year PENALTY property
w = world();
w.props.set('PENALTY', JSON.stringify({ active: true, reason: 'old year' }));
w.gs.setupYear(2028);
assert.strictEqual(w.props.get('PENALTY'), '');

console.log('all glue tests passed');
