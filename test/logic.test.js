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
// amounts
const { parseAmount } = m.exports;
assert.strictEqual(parseAmount(12.5), 12.5);
assert.strictEqual(parseAmount('S$12.50'), 12.5);
assert.strictEqual(parseAmount('You paid SGD 1,234.50 to GRAB on 02 Dec'), 1234.5);
assert.ok(isNaN(parseAmount('OTP 123456 for login')));
// DBS alerts
const { parseDbsAlert } = m.exports;
let d = parseDbsAlert('Transaction Ref: 123\nDear Sir / Madam,\nWe refer to your card transaction request dated 02 Dec 21:15 (SGT).\nDate & Time: 02 DEC 21:15 (SGT)\nAmount: SGD12.50\nFrom: DBS/POSB card ending 1234\nTo: GRAB*A-7XYZ\n');
assert.strictEqual(d.amount, 12.5); assert.strictEqual(d.merchant, 'GRAB*A-7XYZ');
d = parseDbsAlert('Amount: SGD1,050.00\nFrom: My Account A/C ending 5678\nTo: JOHN TAN\n');
assert.strictEqual(d.amount, 1050); assert.strictEqual(d.merchant, 'JOHN TAN');
assert.strictEqual(parseDbsAlert('You have received SGD50.00 from JANE via PayNow'), null);
d = parseDbsAlert('Amount: SGD12.50\nTo: GRAB*A-7XYZ\nIf you have received this email in error, please delete it.');
assert.strictEqual(d.amount, 12.5);
assert.strictEqual(parseDbsAlert('Your OTP is 123456'), null);
console.log('all tests passed');
