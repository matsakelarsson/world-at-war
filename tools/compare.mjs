// Did a change change what the site ships or shows? Compares the build of the
// working tree with the build of a git ref (default HEAD):
//   node tools/compare.mjs [ref] [route …] [--no-build] [--keep]
// 1. Builds `ref` in a temporary worktree, and the working tree into dist/
//    (--no-build: use dist/ as it is).
// 2. Lists the files of dist/ that are new, gone or different.
// 3. Serves both builds and, for each route ("war/torstenson-war/1",
//    "year/1772"), compares the page's DOM after it has drawn, in headless
//    Brave or Chrome ($BROWSER), and reports console errors. The DOM is exact
//    where screenshots are noisy.
// Exits 1 if anything differs. --keep leaves the worktree and DOM dumps in
// the printed folder.
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { ROOT } from './lib.mjs';
import { serve } from './serve.mjs';

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const [ref = 'HEAD', ...given] = args.filter((a) => !a.startsWith('--'));
// One war step with every kind of area and many marker kinds, and two years.
const routes = given.length ? given : ['war/torstenson-war/1', 'war/american-civil-war/2', 'war/franco-siamese-war/3', 'year/1772', 'year/1914'];
const BROWSERS = [process.env.BROWSER, '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean);

const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();
const run = (cwd, cmd, a, env = process.env) => new Promise((resolve, reject) => {
  const child = spawn(cmd, a, { cwd, env, stdio: ['ignore', 'ignore', 'pipe'] });
  let err = '';
  child.stderr.on('data', (d) => { err += d; });
  child.on('close', (code) => (code ? reject(new Error(`${cmd} ${a.join(' ')} failed in ${cwd}:\n${err.slice(-2000)}`)) : resolve(err)));
});

async function hashes(dir) {
  const out = new Map();
  async function walk(d) {
    for (const e of await readdir(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) await walk(p);
      else out.set(relative(dir, p), createHash('sha256').update(await readFile(p)).digest('hex'));
    }
  }
  await walk(dir);
  return out;
}

/** The DOM of a page after it has drawn, and the console errors on the way. */
async function dom(browser, url) {
  const a = ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--window-size=1300,850', '--virtual-time-budget=9000',
    '--enable-logging=stderr', '--v=0', '--dump-dom', url];
  return new Promise((resolve, reject) => {
    const child = spawn(browser, a, { stdio: ['ignore', 'pipe', 'pipe'] });
    let html = '', log = '';
    child.stdout.on('data', (d) => { html += d; });
    child.stderr.on('data', (d) => { log += d; });
    // 'exit', not 'close': the browser's helper processes can hold its pipes open.
    const timer = setTimeout(() => child.kill(), 60e3);
    child.on('error', reject);
    child.on('exit', () => { clearTimeout(timer); resolve({ html, errors: log.split('\n').filter((l) => /CONSOLE/.test(l) && /error/i.test(l)) }); });
  });
}

const tmp = await mkdtemp(join(tmpdir(), 'waw-compare-'));
const wt = join(tmp, 'ref');
let differs = false;
try {
  const sha = git('rev-parse', '--short', ref);
  console.log(`Comparing the working tree with ${ref} (${sha}) in ${tmp}`);
  git('worktree', 'add', '--detach', wt, sha);
  // Only node_modules: the build reads nothing from .cache, and two builds would both write its preview record.
  await symlink(join(ROOT, 'node_modules'), join(wt, 'node_modules'));
  // The ref's build reads the ref's own content: WAW_CONTENT must not point elsewhere.
  const env = { ...process.env };
  delete env.WAW_CONTENT;
  await Promise.all([
    run(wt, process.execPath, ['tools/build.mjs'], env),
    flags.has('--no-build') ? null : run(ROOT, process.execPath, ['tools/build.mjs']),
  ]);
  const [before, after] = await Promise.all([hashes(join(wt, 'dist')), hashes(join(ROOT, 'dist'))]);
  const changed = [...after.keys()].filter((f) => before.has(f) && before.get(f) !== after.get(f));
  const added = [...after.keys()].filter((f) => !before.has(f));
  const gone = [...before.keys()].filter((f) => !after.has(f));
  const summary = (list) => { const by = {}; for (const f of list) { const d = f.includes('/') ? f.split('/').slice(0, 2).join('/') + '/' : f; by[d] = (by[d] || 0) + 1; } return Object.entries(by).map(([d, n]) => (n > 1 ? `${d} (${n})` : d)).join(', '); };
  console.log(`dist/: ${after.size} files; ${changed.length} different, ${added.length} new, ${gone.length} gone`);
  if (changed.length) console.log(`  different: ${summary(changed)}`);
  if (added.length) console.log(`  new: ${summary(added)}`);
  if (gone.length) console.log(`  gone: ${summary(gone)}`);
  const dataChanged = [...changed, ...added, ...gone].some((f) => f.startsWith('data/'));
  console.log(dataChanged ? '  dist/data/ differs' : '  dist/data/ is byte-identical');
  differs ||= changed.length + added.length + gone.length > 0;

  const browser = BROWSERS.find((b) => existsSync(b));
  if (!browser) console.log('No headless browser found (set $BROWSER): pages not compared.');
  else {
    const [old, now] = await Promise.all([serve(join(wt, 'dist')), serve(join(ROOT, 'dist'))]);
    const url = (server, route) => `http://127.0.0.1:${server.address().port}/?theme=light#/${route}`;
    try {
      for (const route of routes) {
        const name = route.replace(/\W+/g, '-');
        // One at a time: a headless browser with a profile of its own does not start.
        const a = await dom(browser, url(old, route)), b = await dom(browser, url(now, route));
        await writeFile(join(tmp, `old-${name}.html`), a.html);
        await writeFile(join(tmp, `new-${name}.html`), b.html);
        let line = `${route}: `;
        if (!b.html) line += 'the page did not load';
        else if (a.html === b.html) line += 'DOM same';
        else {
          const x = a.html.split('>'), y = b.html.split('>');
          let i = 0;
          while (i < x.length && x[i] === y[i]) i++;
          line += `DOM differs (from tag ${i}): ${ref} …${x.slice(i, i + 2).join('>').slice(0, 160)}… now …${y.slice(i, i + 2).join('>').slice(0, 160)}…`;
        }
        differs ||= a.html !== b.html || !b.html;
        if (b.errors.length) { line += `\n  console errors now: ${b.errors.length}\n    ${b.errors.slice(0, 3).join('\n    ')}`; differs = true; }
        console.log(line);
      }
    } finally { old.close(); now.close(); }
  }
} finally {
  if (flags.has('--keep')) console.log(`Kept ${tmp}; remove the worktree with: git worktree remove --force ${wt}`);
  else {
    try { git('worktree', 'remove', '--force', wt); } catch { /* Not created. */ }
    await rm(tmp, { recursive: true, force: true });
  }
}
console.log(differs ? 'Something differs.' : 'Nothing differs.');
process.exit(differs ? 1 : 0);
