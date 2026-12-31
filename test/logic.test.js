const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const m = { exports: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../apps-script/Code.gs'), 'utf8'), { module: m });
const { applyEvent, hourCodes } = m.exports;
const H = 3600000, MIN = 60000, D = Date.UTC(2027, 0, 1);
const st = (base, o = {}) => ({ base, override: null, ...o });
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
// camera: a phone in frame during focus work counts as Wasted until it is gone; otherwise it is ignored
let s = applyEvent(st(2), { type: 'camera', phone: true });
assert.strictEqual(eff(s), 9);
assert.strictEqual(eff(applyEvent(s, { type: 'camera', phone: true })), 9);
assert.strictEqual(eff(applyEvent(s, { type: 'camera', phone: false })), 2);
assert.strictEqual(eff(applyEvent(st(8), { type: 'camera', phone: true })), 8);
// a tap ends the override and records its time, which a camera check keeps
s = applyEvent(s, { type: 'set', code: 3, t: 5 });
assert.strictEqual(eff(s), 3); assert.strictEqual(s.baseT, 5);
assert.strictEqual(applyEvent(s, { type: 'camera', phone: true }).baseT, 5);
// `since` is when the activity began: the same one tapped again keeps it, another one or a stale one starts anew
assert.strictEqual(s.since, 5);
const again = (code, t) => applyEvent(s, { type: 'set', code, t }).since;
assert.deepStrictEqual([again(3, H), again(4, H), again(3, 13 * H)], [5, H, 13 * H]);
const same = (a, b) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b); // vm objects have foreign prototypes
const { parseMoney, parseDbsAlert, categorize, eventTime, planCode, planDay, daySummary } = m.exports;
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
d = parseDbsAlert('Amount:\nSGD 8.50\nTo:\nFAIRPRICE FINEST\n'); // multiline table-extracted alert
assert.strictEqual(d.amount, 8.5); assert.strictEqual(d.currency, 'SGD'); assert.strictEqual(d.merchant, 'FAIRPRICE FINEST');
d = parseDbsAlert('Transaction Amount: S$9.90\nMerchant: MCDONALDS\n');
assert.strictEqual(d.amount, 9.9); assert.strictEqual(d.currency, 'SGD'); assert.strictEqual(d.merchant, 'MCDONALDS');
assert.strictEqual(parseDbsAlert('Your OTP is 123456'), null);
// Grab receipts
const grab = (html, subject = 'Your Grab E-Receipt') => { const g = m.exports.parseGrabReceipt(subject, html); return g && [g.amount, g.currency, g.merchant, categorize(g.merchant)]; };
const page = (...l) => '<style>p { color: red }</style>' + l.map(x => '<p>' + x + '</p>').join('');
same(grab(page('Hope you enjoyed your ride!', 'Fare', 'S$14.00', 'Subtotal', 'S$14.00', 'Total Paid', 'S$ 12.50', 'GrabFood: order now')), [12.5, 'SGD', 'Grab ride', 'TRANSPORT']);
same(grab('<table><tr><td>TOTAL</td><td><span>SGD</span><span>&nbsp;1,234.50</span></td></tr></table>'), [1234.5, 'SGD', 'Grab ride', 'TRANSPORT']);
same(grab(page('Hope you enjoyed your food!', 'Total', 'S$9.90', 'Try a ride')), [9.9, 'SGD', 'GrabFood', 'FOOD']);
same(grab(page('GrabMart', 'Total', 'RM 11.33')), [11.33, 'MYR', 'GrabMart', 'FOOD']);
same(grab(page('Order amount', 'S$10.00', 'Total', 'S$8.00', 'Payment to', 'Tom &amp; Co'), "You've made a payment to Tom & Co"), [8, 'SGD', 'Tom & Co', 'MISCALLENEOUS']);
same(grab(page('Payable amount', 'S$24.50', 'Current payment', 'S$0.00', 'Ordered from', 'Shop'), 'Your postpaid payment to Shop is successful'), [24.5, 'SGD', 'Shop', 'MISCALLENEOUS']);
[[page('Total Paid', 'S$0.00')], [page('Fare', 'S$5.00')], [page('GrabPay top up', 'Total', 'S$50.00')], [page('Total', 'S$5.00'), 'Ride more, save more'], [undefined]].forEach(a => assert.strictEqual(grab(...a), null));
// categories match at the start of a word
[['GrabFood', 'FOOD'], ['GRAB*A-7XYZ', 'TRANSPORT'], ['BUS/MRT 12345', 'TRANSPORT'], ['Ah Hock Seafood', 'FOOD'],
 ['FAIRPRICE FINEST', 'FOOD'], ['Venus Beauty', 'MISCALLENEOUS'], ['Facebook Ads', 'MISCALLENEOUS'], ['Booking.com', 'MISCALLENEOUS'],
 ['AH HOCK CARROT CAKE', 'FOOD'], ['12 BEVERAGES', 'FOOD'], ['Price Shop', 'MISCALLENEOUS'], ['NUS Coop', 'EDUCATION'], ['Popular Bookstore', 'EDUCATION'],
 ['dinner', 'FOOD'], ['lunch', 'FOOD'], ['breakfast', 'FOOD'], ['supper', 'FOOD'], ['Ya Kun', 'FOOD'], ['Saizeriya', 'FOOD'],
 ['BFT KR', 'HEALTH'], ['Decathlon', 'SHOPPING'], ['Kinokuniya', 'EDUCATION'], ['TADA', 'TRANSPORT']].forEach(([name, cat]) => assert.strictEqual(categorize(name), cat, name));
// merchant memory: newest ok non-MISCALLENEOUS row wins; ignores undone, MISCALLENEOUS, and generic 'DBS' / ''
const memRows = [
  { status: 'ok', category: 'FOOD', merchant: 'TAN AH KOW' },
  { status: 'ok', category: 'MISCALLENEOUS', merchant: 'TAN AH KOW' },
  { status: 'undone', category: 'SHOPPING', merchant: 'TAN AH KOW' },
  { status: 'ok', category: 'FOOD', merchant: 'DBS' },
];
assert.strictEqual(categorize('tan ah kow', memRows), 'FOOD');
assert.strictEqual(categorize('TAN AH KOW', [...memRows, { status: 'ok', category: 'HEALTH', merchant: 'TAN AH KOW' }]), 'HEALTH');
assert.strictEqual(categorize('DBS', memRows), 'MISCALLENEOUS');
assert.strictEqual(categorize('', memRows), 'MISCALLENEOUS');
// timetable context fallback
const ctxLabels = new Array(48).fill('');
ctxLabels[36] = 'Dinner'; ctxLabels[16] = 'Travel Time';
assert.strictEqual(m.exports.contextCategory(ctxLabels, 35, 12), 'FOOD');
assert.strictEqual(m.exports.contextCategory(ctxLabels, 36, 60), 'FOOD');
assert.strictEqual(m.exports.contextCategory(ctxLabels, 37, 15), 'FOOD');
assert.strictEqual(m.exports.contextCategory(ctxLabels, 36, 61), null);
assert.strictEqual(m.exports.contextCategory(ctxLabels, 16, 40), 'TRANSPORT');
assert.strictEqual(m.exports.contextCategory(ctxLabels, 16, 45), null);
assert.strictEqual(m.exports.contextCategory(ctxLabels, 17, 10), null);
// client timestamps
const NOW = D;
assert.strictEqual(eventTime(NOW - H, NOW), NOW - H);
assert.strictEqual(eventTime(NOW - 48 * H, NOW), NOW - 48 * H);
assert.strictEqual(eventTime(NOW - 72 * H, NOW, 31 * 24 * H), NOW - 72 * H); // expenses
[NOW - 49 * H, NOW + 1, '5', undefined, NaN].forEach(t => assert.strictEqual(eventTime(t, NOW), NOW));
// colours
same(m.exports.COLORS.map(m.exports.tint), ['#c1c7e3', '#c5dcff', '#e1d1ff', '#abede8', '#cbf1bd', '#ffefb8', '#ffd2ec', '#e9daca', '#d7dbe3', '#ffb8b8']);
// timetable labels
[['Lights Out', 0], ['Stretch + Journal + Plan', 4], ['Breakfast', 7], ['Church Life Group', 5], ['Travel Time', 7], ['Tea Break', 7],
 ['Break', 8], ['CS2030 Lec', 1], ['Project work', 1], ['Projects', 3], ['Study: pre-reading', 2], ['Relationship', 6], ['Running errands', 7],
 ['MA1301 MATH CLINIC SUPP @ S17-05-11', 1], ['PC2411 OBS @ FOOTBALL FIELD (S17)', 1], ['Calibur', 3], ['CALIBUR @ WS', 3], ['Astronomy', 6],
 ['', null], ['???', null]].forEach(([label, code]) => assert.strictEqual(planCode(label), code, label));
let p = planDay(['06:00', '06:30', '07:00'], ['Wash', '', 'Gym']);
assert.strictEqual(p.length, 48);
same(p.slice(11, 16), [0, 7, null, 4, 0]);
assert.strictEqual(planDay(['11:30 PM', '12:00 AM'], ['Study', 'Study'])[0], 2); // past midnight
// forgotten taps: [the last code and when, the time now] -> [the code put in and since when]. Hours from today's midnight
const work = Array.from({ length: 48 }, (_, i) => i >= 18 && i < 24 || i >= 26 && i < 36 ? 1 : i >= 24 && i < 26 ? 7 : 0); // 9-12 and 13-18
const missed = (code, t, now, codes = work) => { const e = m.exports.missedTap([{ code, t: D + t * H }], codes, D, D + now * H); return e && [e.code, (e.t - D) / H]; };
same(missed(4, 8.5, 9.3), [1, 9]);
same(missed(4, 8.5, 19), [1, 9]);
same(missed(7, 12.1, 13.3), [1, 13]); // back from lunch
same(missed(3, -1.5, 5.3), [0, 0]);
same(missed(9, -1.5, 5.3, null), [0, 0]); // no timetable, and a phone was last seen
[[4, 8.5, 8.9], [7, 9.1, 12.9], [1, 8.8, 14], [4, 8.5, 9.3, null], // not yet, tapped since, already on it, no timetable
  [3, -1.5, 4.9], [3, .5, 5.3], [0, -1.5, 5.3], [3, -12.5, 9.3], [1, -1, 5.3, work.map(() => 1)]] // still up?, tapped since, asleep, ran out before, night shift
  .forEach(a => assert.strictEqual(missed(...a), null, a.slice(0, 3).join()));
assert.strictEqual(m.exports.missedTap([], work, D, D + 10 * H), null);
same(m.exports.missedTap([{ code: 3, t: D - H }, { code: 7, t: D + 5.1 * H }], work, D, D + 5.3 * H), { type: 'set', code: 0, t: D }); // up before the timer ran
// day summary
const hours = [0, 2, 2, 9, 7].concat(Array(19).fill(null));
const plan = Array(48).fill(null); plan[0] = 0; plan[3] = 2; plan[4] = 1; plan[6] = 2;
same(daySummary(hours, plan), { efficiency: 0.5, match: 0.5 });
same(daySummary(Array(24).fill(null), plan), { efficiency: null, match: null });
assert.strictEqual(daySummary(hours, null).match, null);

// 2027 quests, pace, consistency, and Hardcore Penalty
const { parseGoalRows, questProgress, recoveryMinutes, evalPenalty } = m.exports;
const goals = parseGoalRows([
  ['QUEST', 'TYPE', 'CODES', 'DAILY', 'ANNUAL', 'UNIT', 'DONE'],
  ['Deep Work', 'hours', '1,2,3', 5, 365 * 5, 'h', ''],
  ['Budget', 'spend', '', 25, 365 * 25, 'S$', ''],
  ['Zero Waste', 'max_hours', '9', 0, 100, 'h', ''],
  ['Ship Apps', 'check', '', '', 4, 'apps', 1],
  ['Water Consumption', 'count', '', 8, 2920, 'cups', ''],
  ['Daily Reading (1/mo)', 'count', '', 1, 365, 'd', ''],
]);
assert.strictEqual(goals.length, 6);
assert.strictEqual(goals[4].type, 'count');
const dayObj = (iso, counts, spent, logged = true, habits = {}) => ({ iso, month: Number(iso.slice(5, 7)) - 1, logged, counts, spent, habits });
const c = (m2 = {}) => Array.from({ length: 10 }, (_, i) => m2[i] || 0);
const qDays = [
  dayObj('2027-01-01', c({ 1: 6 }), 20, true, { 'Water Consumption': 8, 'Daily Reading (1/mo)': 1 }), // cleared
  dayObj('2027-01-02', c({ 1: 5 }), 25, true, { 'Water Consumption': 9, 'Daily Reading (1/mo)': 1 }), // cleared
  dayObj('2027-01-03', c({ 1: 3, 9: 2 }), 30, true, { 'Water Consumption': 4, 'Daily Reading (1/mo)': 0 }), // failed
  dayObj('2027-01-04', c({ 1: 6 }), 10, true, { 'Water Consumption': 8, 'Daily Reading (1/mo)': 1 }), // today cleared
];
const qp = questProgress(goals, qDays, '2027-01-04', 365);
assert.strictEqual(qp.year, 2027);
assert.strictEqual(qp.dayOfYear, 4);
assert.strictEqual(qp.items[0].ytd, 20); // 6+5+3+6
assert.strictEqual(qp.items[0].onPace, true); // expected 20
assert.deepStrictEqual([qp.items[0].consistency.hits, qp.items[0].consistency.total], [3, 4]);
assert.strictEqual(qp.items[0].months[0], 0.75);
assert.strictEqual(qp.items[0].recent.length, 4);
assert.strictEqual(qp.items[1].ytd, 85); // 20+25+30+10
assert.strictEqual(qp.items[1].onPace, true); // expected 100
assert.strictEqual(qp.items[2].ytd, 2); // 2h wasted
assert.strictEqual(qp.items[3].ytd, 1); // check goal done
assert.strictEqual(qp.items[4].cur, 8);
assert.strictEqual(qp.items[4].ytd, 29); // 8+9+4+8
assert.strictEqual(qp.items[4].hit, true);
assert.deepStrictEqual([qp.items[4].consistency.hits, qp.items[4].consistency.total], [3, 4]);
assert.strictEqual(qp.items[5].ytd, 3); // 1+1+0+1
assert.strictEqual(qp.items[5].hit, true);
assert.deepStrictEqual([qp.daily.done, qp.daily.total, qp.daily.cleared, qp.daily.streak, qp.daily.yesterdayFailed], [5, 5, true, 1, true]);

// recoveryMinutes counts focus codes (1-3) only and respects STALE_H
assert.strictEqual(recoveryMinutes([
  { t: D, code: 7 },
  { t: D + 10 * MIN, code: 2 },
  { t: D + 50 * MIN, code: 8 },
  { t: D + 70 * MIN, code: 3 },
], D, D + 95 * MIN), 65); // 40 min of 2 + 25 min of 3

// evalPenalty: waste > 1h triggers, clears after 60m focus, does not re-trigger at same 2h
const p0 = evalPenalty(null, { daily: { todayWasted: 2, yesterdayFailed: false, yesterdayIso: '2027-01-03' } }, [], D, 10, '2027-01-04');
assert.strictEqual(p0.changed, 'start');
assert.strictEqual(p0.state.active, true);
assert.strictEqual(p0.state.count, 1);
const p1 = evalPenalty(p0.state, null, [{ t: D, code: 2 }], D + 30 * MIN, 10, '2027-01-04');
assert.strictEqual(p1.changed, null);
assert.strictEqual(p1.doneMin, 30);
const p2 = evalPenalty(p0.state, null, [{ t: D, code: 2 }], D + 60 * MIN, 11, '2027-01-04');
assert.strictEqual(p2.changed, 'clear');
assert.strictEqual(p2.state.active, false);
const p3 = evalPenalty(p2.state, { daily: { todayWasted: 2, yesterdayFailed: false, yesterdayIso: '2027-01-03' } }, [], D + 61 * MIN, 11, '2027-01-04');
assert.strictEqual(p3.changed, null); // already handled 2h today
// missed yesterday triggers once local hour >= 6
const p4 = evalPenalty(null, { daily: { todayWasted: 0, yesterdayFailed: true, yesterdayIso: '2027-01-03' } }, [], D, 5, '2027-01-04');
assert.strictEqual(p4.changed, null);
const p5 = evalPenalty(null, { daily: { todayWasted: 0, yesterdayFailed: true, yesterdayIso: '2027-01-03' } }, [], D, 6, '2027-01-04');
assert.strictEqual(p5.changed, 'start');
assert.ok(/Missed Daily Quest/.test(p5.state.reason));

console.log('all tests passed');
