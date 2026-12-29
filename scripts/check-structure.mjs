// The structure test: are the guides that agents read (AGENTS.md, CLAUDE.md, every CONTEXT.md) short, there where they are needed, and true?
//   node scripts/check-structure.mjs     exit 0: fine; exit 1: each line says what is wrong and how to fix it
// Written into this project by kai-job (/kai-job:setup). It needs only Node and git. It is yours: change the numbers below to fit.
import { spawnSync } from 'node:child_process';
import console from 'node:console';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const POINTER = 60; // lines AGENTS.md may have: it only says where to read on
const GUIDE = 200; // lines a CONTEXT.md may have
const BIG = 20; // a folder at the top with this many code files has a CONTEXT.md of its own
const SKIP = []; // folders at the top that need no word in a guide, for example ['vendor']

const CODE =
  /\.(m?[jt]sx?|c[jt]s|vue|svelte|astro|py|go|rs|java|kt|cs|rb|php|swift|dart|c|h|cc|cpp|hpp|ex|exs|scala|lua|r|jl|sh|ps1|sql|css|scss|html)$/i;
const root = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const git = (args, input) => spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', input, windowsHide: true, maxBuffer: 1 << 28 });
const listed = git(['ls-files', '-z', '--cached', '--others', '--exclude-standard']);
if (listed.status !== 0) {
  console.log('FAIL structure: git cannot list the files here. Fix: run it inside the git project (' + (listed.stderr || 'git is not installed').trim() + ')');
  process.exit(1);
}
// git's list, not the disk: what git ignores is missing on every other computer, and capital letters count there
const files = [...new Set(listed.stdout.split('\0').filter((f) => f && existsSync(path.join(root, f))))],
  known = new Set(files);
for (const f of files) for (let d = path.posix.dirname(f); d !== '.'; d = path.posix.dirname(d)) known.add(d);
const read = (f) => readFileSync(path.join(root, f), 'utf8').split(/\r?\n/);
const bad = [];
const say = (where, what, fix) => bad.push(where + ': ' + what + '. Fix: ' + fix);
const size = (lines) => lines.length - (lines.at(-1) === '' ? 1 : 0);
const plain = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// 1. the way in: AGENTS.md, short, leads to CONTEXT.md; Claude Code reads CLAUDE.md first when there is one
if (!known.has('AGENTS.md')) say('AGENTS.md', 'missing', 'add a few lines that say: read CONTEXT.md');
else {
  const t = read('AGENTS.md');
  if (size(t) > POINTER) say('AGENTS.md', size(t) + ' lines, at most ' + POINTER, 'move the detail into CONTEXT.md, which is read when it is needed');
  if (!t.join('\n').includes('CONTEXT.md')) say('AGENTS.md', 'does not lead to CONTEXT.md', 'add the line: Read [CONTEXT.md](CONTEXT.md) first');
}
const claude = ['CLAUDE.md', '.claude/CLAUDE.md'].filter((f) => known.has(f));
if (claude.length && !claude.some((f) => /AGENTS\.md|CONTEXT\.md/.test(read(f).join('\n'))))
  say(claude[0], 'does not lead to the guide', 'add the line @AGENTS.md');

// 2. the guide: every folder at the top has a word in it, a big one has its own
const main = known.has('CONTEXT.md') ? read('CONTEXT.md').join('\n') : '';
if (!main) say('CONTEXT.md', 'missing', 'write what the project is for, where things are and how to test it');
const tops = [...new Set(files.filter((f) => f.includes('/')).map((f) => f.split('/')[0]))].filter((d) => !d.startsWith('.') && !SKIP.includes(d));
for (const d of tops) {
  if (main && !new RegExp('(^|[^\\w./-])(\\./)?' + plain(d) + '(/|`)', 'm').test(main))
    say('CONTEXT.md', 'has no word about the folder ' + d + '/', 'add one line: - `' + d + '/`: what is in it');
  const n = files.filter((f) => f.startsWith(d + '/') && CODE.test(f)).length;
  if (n >= BIG && !known.has(d + '/CONTEXT.md'))
    say(d + '/', n + ' code files and no guide', 'add ' + d + '/CONTEXT.md: what it is for, where things are in it, what never goes there');
}

// 3. every guide is true: what it links to or names is there
const missing = []; // { at, to, tried: the paths it could mean }
const guides = files.filter((f) => /^(\.claude\/)?(AGENTS|CLAUDE)\.md$|^([^.][^/]*\/)*CONTEXT\.md$/.test(f));
for (const g of guides) {
  const lines = read(g),
    here = path.posix.dirname(g);
  if (path.posix.basename(g) === 'CONTEXT.md' && size(lines) > GUIDE) say(g, size(lines) + ' lines, at most ' + GUIDE, 'move a part into a file of its own and link to it');
  const look = (n, to, near) => {
    const clean = to.replace(/\/$/, ''),
      tried = [...new Set((clean.startsWith('/') ? ['.' + clean] : [here + '/' + clean].concat(near ? [clean] : [])).map((p) => path.posix.normalize(p)))];
    // a path out of the project cannot be judged from here
    if (!tried.some((p) => p === '.' || p.startsWith('..') || known.has(p))) missing.push({ at: g + ':' + (n + 1), to, tried });
  };
  let fence = false,
    out = false; // "## Keep out" names what is often on one computer only
  lines.forEach((line, n) => {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    if (/^##? /.test(line)) out = /^## keep out\s*$/i.test(line);
    if (fence || out) return;
    for (const [, to] of line.replace(/`[^`]*`/g, '').matchAll(/\]\(<?([^)<>\s#?]+)[^)]*\)/g)) {
      if (/^([a-z][\w+.-]*:|\/\/)/i.test(to)) continue;
      let name = to;
      try {
        name = decodeURIComponent(to);
      } catch {
        // a % that is part of the name
      }
      look(n, name, false);
    }
    // `folder/file.ext` when that folder is here, and the "- `folder/`:" lines
    for (const [, to] of line.matchAll(/`((?:\.{0,2}\/)?[\w.-]+(?:\/[\w.-]+)+\.\w{1,5})`/g)) {
      const top = to.replace(/^(\.{0,2}\/)+/, '').split('/')[0];
      if (!top.startsWith('.') && (known.has(top) || known.has(path.posix.join(here, top)))) look(n, to, true);
    }
    const folder = line.match(/^\s*[-*] `((?:\.\/)?[\w.-]+(?:\/[\w.-]+)*\/)`/);
    if (folder && !/^(\.\/)?\./.test(folder[1])) look(n, folder[1], true);
  });
}
// a guide may name what git ignores on purpose, such as a local database it says to keep out of
const asked = [...new Set(missing.flatMap((m) => m.tried.flatMap((p) => [p, p + '/'])))],
  ignored = asked.length ? git(['check-ignore', '-z', '--stdin'], asked.join('\0') + '\0').stdout.split('\0') : [];
for (const m of missing)
  if (!m.tried.some((p) => ignored.includes(p) || ignored.includes(p + '/')))
    say(m.at, 'names ' + m.to + ', which is not in the project', 'correct the name, or take the line out if it is gone for good');

console.log(
  bad.length
    ? 'FAIL structure: ' + bad.length + ' to fix\n' + bad.map((b) => '  ' + b).join('\n')
    : 'OK   structure: ' + guides.length + ' guide' + (guides.length === 1 ? '' : 's') + ' checked, what they name is there',
);
process.exitCode = bad.length ? 1 : 0;
