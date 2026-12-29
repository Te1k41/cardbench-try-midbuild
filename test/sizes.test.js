// Piece sizes are shown in whole millimetres (64 × 89 mm), in the app and in the README. They still print at their exact size.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');

test('no size with decimals in the README or in the text of the app', () => {
  const root = path.join(__dirname, '..');
  const files = ['README.md', ...fs.readdirSync(path.join(root, 'src')).map((f) => `src/${f}`)];
  const decimal = /\d+\.\d+\s*(mm\b|[×x]\s*\d+(\.\d+)?\s*mm\b)|[×x]\s*\d+\.\d+\s*mm\b/;
  const found = files.flatMap((f) => fs.readFileSync(path.join(root, f), 'utf8').split('\n').flatMap((line, i) => (decimal.test(line) ? [`${f}:${i + 1}: ${line.match(decimal)[0]}`] : [])));
  assert.deepEqual(found, [], 'write piece sizes in whole millimetres');
});
