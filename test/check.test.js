const test = require('node:test'), assert = require('node:assert/strict'), { run, same } = require('../scripts/check.js');

const good = ['good', `node -e "console.log('noise')"`];
const bad = ['bad', `node -e "console.log('the reason'); process.exit(1)"`];

test('check: all well is one short line per step', () => {
  assert.deepEqual(run([good, good]), { ok: true, lines: ['OK   good', 'OK   good'] });
});
test('check: a failing step shows its output, and the later steps still run', () => {
  const r = run([bad, good]);
  assert.equal(r.ok, false);
  assert.deepEqual(r.lines, ['FAIL bad', 'the reason', 'OK   good']);
});
test('check: the trial run tells an old Cardbench.html from a current one, whatever the line endings', () => {
  assert.equal(same('a\nb\n', 'a\r\nb\r\n'), true);
  assert.equal(same('a\nb\n', 'a\nc\n'), false);
});
