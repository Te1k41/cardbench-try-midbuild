// Everything to run after a change: npm run check. Builds Cardbench.html (--write), then the three checks.
// Without --write nothing changes: the build is only compared with the Cardbench.html that is there.
// One line per step; a failing step also shows what it said, and the later steps still run.
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');

const STEPS = [
  ['tests', 'node --test'],
  ['linter', 'npm run --silent lint'],
  ['structure', 'node scripts/check-structure.mjs'],
];

function run(steps) {
  const lines = [];
  let ok = true;
  for (const [name, command] of steps) {
    const r = spawnSync(command, { cwd: ROOT, shell: true, encoding: 'utf8', maxBuffer: 1 << 26 });
    lines.push(`${r.status === 0 ? 'OK  ' : 'FAIL'} ${name}`);
    if (r.status !== 0) {
      ok = false;
      lines.push(`${r.stdout || ''}${r.stderr || ''}`.trim());
    }
  }
  return { ok, lines };
}
const same = (a, b) => a.replace(/\r/g, '') === b.replace(/\r/g, '');

// Is Cardbench.html what src/ would build now?
function current() {
  const r = spawnSync(process.execPath, ['build.js', '--print'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
  return r.status === 0 && same(r.stdout, fs.readFileSync(path.join(ROOT, 'Cardbench.html'), 'utf8'));
}
module.exports = { run, same };

if (require.main === module) {
  const built = process.argv.includes('--write') ? run([['build', 'node build.js']])
    : current() ? { ok: true, lines: ['OK   Cardbench.html is up to date'] } : { ok: false, lines: ['FAIL Cardbench.html is out of date. Fix: npm run check'] };
  const { ok, lines } = run(STEPS);
  console.log([...built.lines, ...lines].join('\n'));
  process.exitCode = ok && built.ok ? 0 : 1;
}
