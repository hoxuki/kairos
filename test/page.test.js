const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
// the pure block of the page: from its marker to the next one
const html = fs.readFileSync(path.join(__dirname, '../web/index.html'), 'utf8');
const src = html.split('// ---------- pure (test/page.test.js) ----------')[1].split('// ----------')[0];
const LEGEND = ['Sleep', 'School/Work', 'Study/Learning', 'Projects', 'Exercise', 'Faith', 'Social', 'Essentials', 'Rest', 'Wasted'];
const { dur, block, inView, COLORS, back, focusBase, paceText } = vm.runInNewContext(src + '; ({ dur, block, inView, COLORS, back, focusBase, paceText })', { LEGEND });
const gs = require('../apps-script/Code.gs');
assert.deepStrictEqual(LEGEND, gs.LEGEND);
assert.deepStrictEqual([...COLORS], gs.COLORS);
const MIN = 60000;

assert.strictEqual(dur(0), 'just started');
assert.strictEqual(dur(MIN - 1), 'just started');
assert.strictEqual(dur(-5 * MIN), 'just started'); // the server's clock a little ahead
assert.strictEqual(dur(24 * MIN), '24 min');
assert.strictEqual(dur(84 * MIN), '1 h 24 min');
assert.strictEqual(dur(120 * MIN), '2 h');

const same = (t, i, name, code, end) => assert.deepStrictEqual({ ...block(t, i) }, { name, code, end });
const plan = new Array(48).fill(0), labels = new Array(48).fill('');
plan.fill(7, 14, 18); labels.fill('Breakfast', 14, 16); labels.fill('Travel', 16, 18); // two labels, one code
plan.fill(3, 40); labels.fill('Garden sensor', 40);
plan[20] = null; labels[20] = 'Mystery';
same({ plan, labels }, 0, 'Sleep', 0, 14); // nothing listed: the legend's name
same({ plan, labels }, 14, 'Breakfast', 7, 16);
same({ plan, labels }, 17, 'Travel', 7, 18);
same({ plan, labels }, 20, 'Mystery', null, 21);
same({ plan, labels }, 41, 'Garden sensor', 3, 48); // to midnight
same({ plan }, 14, 'Essentials', 7, 18); // an older deployment sends no labels
same({ plan }, 40, 'Projects', 3, 48);
same({ plan }, 20, 'Free', null, 21); // unknown code and no label

// the page keeps the last six checks (1: a phone was seen)
const run = checks => { let hits = []; return [...checks].map(c => { hits = [...hits, c === '1'].slice(-6); return inView(hits) ? '1' : '0'; }).join(''); };
assert.strictEqual(run('0001000000'), '0000000000'); // one wrong look
assert.strictEqual(run('0011000000'), '0001111100'); // seen twice; put away, it counts for five more checks
assert.strictEqual(run('0101010101'), '0001111111'); // every other look misses it

assert.strictEqual(back(100 * MIN, 30, 120 * MIN), 30);
assert.strictEqual(back(100 * MIN, 5000, 120 * MIN), 2879 - 20);
assert.strictEqual(back(0, 15, 3000 * MIN), 0);
assert.deepStrictEqual([0, 1, 2, 3, 4, 9].map(base => focusBase({ base, stale: false })), [false, true, true, true, false, false]);
assert.strictEqual(focusBase({ base: 2, stale: true }), false);
assert.strictEqual(focusBase(null), false);

assert.strictEqual(paceText({ type: 'hours', delta: 0, unit: 'h' }), 'On pace');
assert.strictEqual(paceText({ type: 'hours', delta: 12, unit: 'h' }), '+12 h ahead');
assert.strictEqual(paceText({ type: 'hours', delta: -5, unit: 'h' }), '-5 h behind');
assert.strictEqual(paceText({ type: 'spend', delta: -45, unit: 'S$' }), 'S$45 under pace');
assert.strictEqual(paceText({ type: 'spend', delta: 30, unit: 'S$' }), 'S$30 over pace');
assert.strictEqual(paceText({ type: 'check', delta: null, unit: '' }), '');

console.log('page tests passed');
