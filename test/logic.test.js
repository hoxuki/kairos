const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const m = { exports: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../apps-script/Code.gs'), 'utf8'), { module: m });
const { applyEvent, hourCodes } = m.exports;
const H = 3600000, MIN = 60000, D = Date.UTC(2027, 0, 1);
const st = (base, o = {}) => ({ base, override: null, overrideSource: null, phoneApp: null, ...o });
const eff = s => (s.override ?? s.base);

// carry-over from previous day
let r = hourCodes([{ t: D - 5 * H, code: 0 }, { t: D + 7 * H, code: 7 }], D, D + 24 * H);
assert.strictEqual(r.slice(0, 8).join(),"0,0,0,0,0,0,0,7");
// majority within an hour
r = hourCodes([{ t: D - H, code: 7 }, { t: D, code: 2 }, { t: D + 40 * MIN, code: 9 }], D, D + 24 * H);
assert.strictEqual(r[0], 2);
// null before first event
r = hourCodes([{ t: D + 3 * H, code: 7 }], D, D + 24 * H);
assert.strictEqual(r[2], null); assert.strictEqual(r[3], 7);
// future null; partial current hour counts only up to now
r = hourCodes([{ t: D, code: 2 }, { t: D + 90 * MIN, code: 9 }], D, D + 100 * MIN);
assert.strictEqual(r[1], 2); // 30 min of 2 vs 10 min of 9 so far
assert.strictEqual(r[2], null); assert.strictEqual(r[23], null);
// one forgotten tap must not fill the following days: it stops after 12h, also across midnight
r = hourCodes([{ t: D + 6 * H, code: 3 }], D, D + 24 * H);
assert.strictEqual(r[17], 3); assert.strictEqual(r[18], null);
r = hourCodes([{ t: D - 5 * H, code: 3 }], D, D + 24 * H);
assert.strictEqual(r[6], 3); assert.strictEqual(r[7], null);
assert.ok(hourCodes([{ t: D - 30 * H, code: 3 }], D, D + 24 * H).every(c => c === null));
// app events
let s = applyEvent(st(2), { type: 'app', app: 'TikTok', state: 'open' });
assert.strictEqual(eff(s), 9);
s = applyEvent(s, { type: 'app', app: 'TikTok', state: 'close' });
assert.strictEqual(eff(s), 2);
assert.strictEqual(eff(applyEvent(st(2), { type: 'app', app: 'whatsapp', state: 'open' })), 6);
assert.strictEqual(eff(applyEvent(st(8), { type: 'app', app: 'TikTok', state: 'open' })), 8);
// camera
s = applyEvent(st(2, { phoneApp: 'WhatsApp' }), { type: 'camera', phone: true });
assert.strictEqual(eff(s), 6);
assert.strictEqual(eff(applyEvent(s, { type: 'camera', phone: false })), 2);
s = applyEvent(st(2), { type: 'app', app: 'tiktok', state: 'open' });
assert.strictEqual(eff(applyEvent(s, { type: 'camera', phone: false })), 9); // app override kept
assert.strictEqual(eff(applyEvent(st(2), { type: 'camera', phone: true })), 9);
assert.strictEqual(eff(applyEvent(st(0), { type: 'wake' })), 7);
assert.strictEqual(eff(applyEvent(st(2), { type: 'wake' })), 2); // unlock while studying: ignored
const same = (a, b) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b); // vm objects have foreign prototypes
const { parseMoney, parseDbsAlert, categorize, isQuiet, eventTime, findDuplicate, planCode, planDay, daySummary } = m.exports;
// game labels are matched exactly
['Mobile Legends: Bang Bang', 'Genshin Impact', 'Clash Royale', 'Clash of Clans'].forEach(app =>
  assert.strictEqual(eff(applyEvent(st(2), { type: 'app', app, state: 'open' })), 9, app));
assert.strictEqual(eff(applyEvent(st(2), { type: 'app', app: 'YouTube Music', state: 'open' })), 2);
// a late WhatsApp close must not end the TikTok override
s = applyEvent(applyEvent(st(2), { type: 'app', app: 'WhatsApp', state: 'open' }), { type: 'app', app: 'TikTok', state: 'open' });
s = applyEvent(s, { type: 'app', app: 'WhatsApp', state: 'close' });
assert.strictEqual(eff(s), 9); assert.strictEqual(s.phoneApp, 'TikTok');
assert.strictEqual(eff(applyEvent(s, { type: 'app', app: ' tiktok ', state: 'close' })), 2);
// switching to an unlisted app ends an app override, not a camera one
assert.strictEqual(eff(applyEvent(s, { type: 'app', app: 'Chrome', state: 'open' })), 2);
assert.strictEqual(eff(applyEvent(st(2, { override: 9, overrideSource: 'camera' }), { type: 'app', app: 'Chrome', state: 'open' })), 9);
// baseT: set/wake record it, everything else keeps it
assert.strictEqual(applyEvent(st(0), { type: 'wake', t: 5 }).baseT, 5);
assert.strictEqual(applyEvent(st(2, { baseT: 7 }), { type: 'camera', phone: true }).baseT, 7);
assert.strictEqual(applyEvent(st(2, { baseT: 7 }), { type: 'wake', t: 9 }).baseT, 7);
// money
const sgd = a => ({ amount: a, currency: 'SGD' });
same(parseMoney(12.5), sgd(12.5));
same(parseMoney('S$12.50'), sgd(12.5));
same(parseMoney('You paid SGD 1,234.50 to GRAB on 02 Dec'), sgd(1234.5));
same(parseMoney('Paid $4 at kopi'), sgd(4));
same(parseMoney('US$20'), { amount: 20, currency: 'USD' });
same(parseMoney('USD20.00'), { amount: 20, currency: 'USD' });
same(parseMoney('HK$ 100'), { amount: 100, currency: 'HKD' });
same(parseMoney('\u20AC9.90'), { amount: 9.9, currency: 'EUR' });
same(parseMoney('USD 20.00 (SGD 27.10)'), sgd(27.1));
assert.strictEqual(parseMoney('OTP 123456 for login'), null);
assert.strictEqual(parseMoney('-5'), null);
assert.strictEqual(parseMoney(undefined), null);
// DBS alerts
let d = parseDbsAlert('Transaction Ref: 123\nDear Sir / Madam,\nWe refer to your card transaction request dated 02 Dec 21:15 (SGT).\nDate & Time: 02 DEC 21:15 (SGT)\nAmount: SGD12.50\nFrom: DBS/POSB card ending 1234\nTo: GRAB*A-7XYZ\n');
assert.strictEqual(d.amount, 12.5); assert.strictEqual(d.merchant, 'GRAB*A-7XYZ');
d = parseDbsAlert('Amount: SGD1,050.00\nFrom: My Account A/C ending 5678\nTo: JOHN TAN\n');
assert.strictEqual(d.amount, 1050); assert.strictEqual(d.merchant, 'JOHN TAN');
assert.strictEqual(parseDbsAlert('You have received SGD50.00 from JANE via PayNow'), null);
assert.strictEqual(parseDbsAlert('You have received USD 50.00 from JANE'), null);
d = parseDbsAlert('Amount: SGD12.50\nTo: GRAB*A-7XYZ\nIf you have received this email in error, please delete it.');
assert.strictEqual(d.amount, 12.5);
d = parseDbsAlert('Your limit is SGD500.00.\nAmount: USD20.00\nTo: STEAM\n'); // the Amount line beats other figures
assert.strictEqual(d.amount, 20); assert.strictEqual(d.currency, 'USD');
assert.strictEqual(parseDbsAlert('Your OTP is 123456'), null);
// categories match at the start of a word
[['GrabFood', 'FOOD'], ['GRAB*A-7XYZ', 'TRANSPORT'], ['BUS/MRT 12345', 'TRANSPORT'], ['Ah Hock Seafood', 'FOOD'],
 ['FAIRPRICE FINEST', 'FOOD'], ['Venus Beauty', 'MISCALLENEOUS'], ['Facebook Ads', 'MISCALLENEOUS'], ['Booking.com', 'MISCALLENEOUS'],
 ['AH HOCK CARROT CAKE', 'FOOD'], ['12 BEVERAGES', 'FOOD'], ['Price Shop', 'MISCALLENEOUS'], ['NUS Coop', 'EDUCATION'], ['Popular Bookstore', 'EDUCATION']].forEach(([name, cat]) => assert.strictEqual(categorize(name), cat, name));
// quiet hours
assert.deepStrictEqual([23, 0, 3, 4, 5].map(isQuiet), [false, true, true, true, false]);
// client timestamps
const NOW = D;
assert.strictEqual(eventTime(NOW - H, NOW), NOW - H);
assert.strictEqual(eventTime(NOW - 48 * H, NOW), NOW - 48 * H);
assert.strictEqual(eventTime(NOW - 72 * H, NOW, 31 * 24 * H), NOW - 72 * H); // expenses
[NOW - 49 * H, NOW + 1, '5', undefined, NaN].forEach(t => assert.strictEqual(eventTime(t, NOW), NOW));
// duplicates: two equal payments, each notification absorbs only one email
const row = (id, source, t, o = {}) => ({ id, source, t, amount: 5, status: 'ok', dupOf: '', ...o });
const rows = [row('n1', 'notification', D), row('n2', 'notification', D + MIN)];
const first = findDuplicate(rows, row('e1', 'dbs', D + 2 * MIN));
assert.strictEqual(first.id, 'n1');
rows.push(row('e1', 'dbs', D + 2 * MIN, { status: 'duplicate', dupOf: 'n1' }));
assert.strictEqual(findDuplicate(rows, row('e2', 'dbs', D + 3 * MIN)).id, 'n2');
rows.push(row('e2', 'dbs', D + 3 * MIN, { status: 'duplicate', dupOf: 'n2' }));
assert.strictEqual(findDuplicate(rows, row('e3', 'dbs', D + 4 * MIN)), null);
const one = [row('n', 'notification', D)];
assert.strictEqual(findDuplicate(one, row('e', 'dbs', D + 11 * MIN)), null);
assert.strictEqual(findDuplicate(one, row('e', 'web', D)), null);
assert.strictEqual(findDuplicate(one, row('e', 'notification', D)), null);
assert.strictEqual(findDuplicate(one, row('e', 'dbs', D, { amount: 5.01 })), null);
assert.strictEqual(findDuplicate([row('n', 'notification', D, { status: 'undone' })], row('e', 'dbs', D)), null);
// timetable labels
[['Lights Out', 0], ['Stretch + Journal + Plan', 4], ['Breakfast', 7], ['Church Life Group', 5], ['Travel Time', 7], ['Tea Break', 7],
 ['Break', 8], ['CS2030 Lec', 1], ['Project work', 1], ['Projects', 3], ['Study: pre-reading', 2], ['Relationship', 6], ['Running errands', 7],
 ['', null], ['???', null]].forEach(([label, code]) => assert.strictEqual(planCode(label), code, label));
let p = planDay(['06:00', '06:30', '07:00'], ['Wash', '', 'Gym']);
assert.strictEqual(p.length, 48);
same(p.slice(11, 16), [0, 7, null, 4, 0]);
assert.strictEqual(planDay(['11:30 PM', '12:00 AM'], ['Study', 'Study'])[0], 2); // past midnight
// day summary
const hours = [0, 2, 2, 9, 7].concat(Array(19).fill(null));
const plan = Array(48).fill(null); plan[0] = 0; plan[3] = 2; plan[4] = 1; plan[6] = 2;
same(daySummary(hours, plan), { efficiency: 0.5, match: 0.5 });
same(daySummary(Array(24).fill(null), plan), { efficiency: null, match: null });
assert.strictEqual(daySummary(hours, null).match, null);
console.log('all tests passed');
