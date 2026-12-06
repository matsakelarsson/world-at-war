// Did a change change what the site ships or shows? Compares the build of the
// working tree with the build of a git ref (default HEAD):
//   node tools/compare.mjs [ref] [route …] [--no-build] [--keep]
// 1. Builds `ref` in a temporary worktree, and the working tree into dist/
//    (--no-build: use dist/ as it is).
// 2. Lists the files of dist/ that are new, gone or different.
// 3. Serves both builds and opens each route ("war/torstenson-war/1",
//    "year/1772") in headless Brave or Chrome ($BROWSER). Once the page has
//    settled (nothing loading, nothing changing), compares its DOM with the
//    values of its form controls (labels, markers, areas, text, the year and
//    step pickers) and the pixels of its canvases (the map's fills and
//    borders). Both are exact, where screenshots taken at a fixed time are
//    noisy. Pages are in English and the light theme. Reports errors, and
//    routes the site has no page for (it goes elsewhere, or shows another
//    year).
// Exits 1 if anything differs, 2 if the comparison itself failed; Ctrl-C,
// SIGTERM and SIGHUP stop it cleanly. --keep leaves the worktree and DOM dumps in
// the printed folder. Needs Node 22 or newer (a built-in WebSocket).
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { ROOT } from './lib.mjs';
import { serve } from './serve.mjs';

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const [ref = 'HEAD', ...given] = args.filter((a) => !a.startsWith('--'));
// One war step with every kind of area and many marker kinds, two more, and two years.
const routes = given.length ? given : ['war/torstenson-war/1', 'war/american-civil-war/2', 'war/franco-siamese-war/3', 'year/1772', 'year/1914'];
const BROWSERS = [process.env.BROWSER, '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean);
const CALL_TIMEOUT = 60e3;
if (typeof WebSocket !== 'function') { console.error('compare.mjs needs Node 22 or newer (a built-in WebSocket)'); process.exit(2); }
/** Child processes still running (the builds, the browser), stopped by cleanUp. */
const children = new Set();
let cleaning = null;
/** Once cleaning up has begun (a signal came in), nothing new may start: the run ends in its catch. */
const notCleaning = () => { if (cleaning) throw new Error('interrupted'); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();
const run = (cwd, cmd, a, env = process.env) => new Promise((resolve, reject) => {
  notCleaning();
  const child = spawn(cmd, a, { cwd, env, stdio: ['ignore', 'ignore', 'pipe'] });
  children.add(child);
  child.once('exit', () => children.delete(child));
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

/**
 * A headless browser with its profile in `profile`, driven over its debugging
 * protocol. `visit(url)` waits until the page has settled and returns its
 * DOM, form values, canvases (the globe draws the map's fills and borders on
 * canvas, which the DOM does not show) as PNG data URLs, the route it ended
 * on, and its errors. Every call gives up after a minute, and all of them
 * fail at once if the browser goes away, so a dead browser cannot hang a run.
 */
async function openBrowser(path, profile) {
  // Its temporary files go in the profile too, so removing it leaves nothing behind, even if the browser is killed.
  notCleaning(); // mkdir would bring back a temp folder cleanUp has removed
  await mkdir(join(profile, 'tmp'), { recursive: true });
  notCleaning();
  const child = spawn(path, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--window-size=1300,850',
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--disable-component-update', 'about:blank'],
  { stdio: 'ignore', env: { ...process.env, TMPDIR: join(profile, 'tmp') } });
  children.add(child);
  const exited = new Promise((r) => child.once('exit', r));
  exited.then(() => children.delete(child));
  const sockets = [];
  try {
    // With port 0 the browser picks a free port and writes it to its profile.
    let port;
    for (let i = 0; i < 100 && !port; i++) {
      await sleep(200);
      if (child.exitCode !== null) throw new Error(`${path} exited (${child.exitCode})`);
      try { port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); } catch { /* Not yet. */ }
    }
    if (!port) throw new Error(`${path} did not start`);
    const list = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json());
    const connect = async (url) => {
      const ws = new WebSocket(url);
      sockets.push(ws);
      await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(new Error(`could not connect to ${url}`)); });
      let id = 0, closed = false;
      const pending = new Map(), handlers = [];
      ws.onmessage = ({ data }) => {
        const m = JSON.parse(data);
        if (m.id && pending.has(m.id)) {
          const { resolve, reject, timer } = pending.get(m.id);
          pending.delete(m.id); clearTimeout(timer);
          m.error ? reject(new Error(m.error.message)) : resolve(m.result);
        } else for (const h of handlers) h(m);
      };
      ws.onclose = () => {
        closed = true;
        for (const { reject, timer } of pending.values()) { clearTimeout(timer); reject(new Error('the browser went away')); }
        pending.clear();
      };
      const send = (method, params = {}) => new Promise((resolve, reject) => {
        if (closed) { reject(new Error('the browser went away')); return; }
        const n = ++id;
        const timer = setTimeout(() => { pending.delete(n); reject(new Error(`${method} took over ${CALL_TIMEOUT / 1000} s`)); }, CALL_TIMEOUT);
        pending.set(n, { resolve, reject, timer });
        ws.send(JSON.stringify({ id: n, method, params }));
      });
      return { send, on: (h) => handlers.push(h) };
    };
    const page = await connect(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
    const browser = await connect((await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json())).webSocketDebuggerUrl);
    let errors = [];
    const loading = new Set();
    page.on(({ method, params }) => {
      if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description?.split('\n')[0] || params.exceptionDetails.text);
      else if (method === 'Runtime.consoleAPICalled' && params.type === 'error') errors.push(params.args.map((x) => x.value ?? x.description).join(' '));
      else if (method === 'Log.entryAdded' && params.entry.level === 'error') errors.push(`${params.entry.text} ${params.entry.url || ''}`.trim());
      else if (method === 'Network.requestWillBeSent') loading.add(params.requestId);
      else if (method === 'Network.loadingFinished' || method === 'Network.loadingFailed') loading.delete(params.requestId);
    });
    const evaluate = async (expression) => {
      const r = await page.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    await Promise.all(['Runtime', 'Log', 'Page', 'Network'].map((d) => page.send(`${d}.enable`)));
    // outerHTML leaves out the values scripts give form controls, so they are read too.
    // \`story\`: whether the page shows a story (a war or country) rather than the year view.
    // \`year\`: the year the year view shows (the dial's value; before the dial, the slider's).
    const STATE = `(() => ({ ready: document.readyState, hash: location.hash, story: document.getElementById('storyView')?.hidden === false,
      year: document.getElementById('yearDial')?.getAttribute('aria-valuenow') ?? document.getElementById('year')?.value,
      dom: document.documentElement.outerHTML,
      values: [...document.querySelectorAll('input, select, textarea')].map((e) => [e.id || e.name, e.value, e.checked]),
      canvases: [...document.querySelectorAll('canvas')].map((c) => [c.id || c.className, c.width + 'x' + c.height, c.toDataURL()]) }))()`;
    return {
      async visit(url) {
        await page.send('Page.navigate', { url: 'about:blank' });
        await sleep(100);
        errors = []; loading.clear();
        await page.send('Page.navigate', { url });
        // Settled: nothing loading, and the same state three times in a row, 400 ms apart.
        let last = '', same = 0, state;
        for (let i = 0; i < 75 && same < 3; i++) {
          await sleep(400);
          state = await evaluate(STATE);
          const key = loading.size ? null : JSON.stringify(state);
          same = key && key === last ? same + 1 : 0;
          last = key;
        }
        return { ...state, settled: same >= 3, errors: [...errors] };
      },
      /** Each canvas on the page against the PNGs `before`: a size change, or how many pixels differ, and where. */
      async canvasDiff(before) {
        return evaluate(`(async (before) => {
          const out = {};
          for (const [name, size, png] of before) {
            const c = [...document.querySelectorAll('canvas')].find((x) => (x.id || x.className) === name);
            if (!c) { out[name] = 'gone'; continue; }
            if (size !== c.width + 'x' + c.height) { out[name] = 'size ' + size + ' now ' + c.width + 'x' + c.height; continue; }
            const img = new Image(); img.src = png; await img.decode();
            const o = new OffscreenCanvas(c.width, c.height), ctx = o.getContext('2d');
            ctx.drawImage(img, 0, 0); const a = ctx.getImageData(0, 0, c.width, c.height).data;
            ctx.clearRect(0, 0, c.width, c.height); ctx.drawImage(c, 0, 0); const b = ctx.getImageData(0, 0, c.width, c.height).data;
            let n = 0, faint = 0, x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
            for (let i = 0; i < a.length; i += 4) {
              const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) + Math.abs(a[i + 3] - b[i + 3]);
              if (!d) continue;
              if (d <= 8) { faint++; continue; }
              n++; const p = i / 4, x = p % c.width, y = (p / c.width) | 0;
              x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
            }
            out[name] = n ? n + ' px in x ' + x0 + '-' + x1 + ', y ' + y0 + '-' + y1 + (faint ? ' (and ' + faint + ' faintly)' : '')
              : faint ? faint + ' px faintly' : 'same';
          }
          return out;
        })(${JSON.stringify(before)})`);
      },
      /** Closes the browser and waits for it, so it leaves nothing behind. */
      async close() {
        await browser.send('Browser.close').catch(() => {});
        const timer = setTimeout(() => child.kill('SIGKILL'), 5000);
        await exited;
        clearTimeout(timer);
        for (const ws of sockets) ws.close();
      },
    };
  } catch (e) {
    for (const ws of sockets) ws.close();
    child.kill('SIGKILL');
    await exited;
    throw e;
  }
}

const tmp = await mkdtemp(join(tmpdir(), 'waw-compare-'));
const wt = join(tmp, 'ref');
const open = []; // servers and the browser, closed by cleanUp
let differs = false, interrupted = false;
/** Closes the servers and the browser and removes the worktree, once, however the run ends. */
const cleanUp = () => (cleaning ??= (async () => {
  // A server's close() returns the server, the browser's a promise; either may fail.
  for (const thing of open.reverse()) await Promise.resolve().then(() => thing.close()).catch(() => {});
  // Whatever is still running (a build, a browser still starting) is stopped, and waited for.
  await Promise.all([...children].map((child) => new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) { resolve(); return; }
    child.once('exit', resolve);
    child.kill('SIGKILL');
  })));
  if (flags.has('--keep')) { console.log(`Kept ${tmp}; remove the worktree with: git worktree remove --force ${wt}`); return; }
  try { git('worktree', 'remove', '--force', wt); } catch { /* Not created. */ }
  await rm(tmp, { recursive: true, force: true });
})());
for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) {
  process.once(signal, () => { interrupted = true; console.log(`${signal}: cleaning up.`); cleanUp().finally(() => process.exit(code)); });
}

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

  const browserPath = BROWSERS.find((b) => existsSync(b));
  if (!browserPath) console.log('No headless browser found (set $BROWSER): pages not compared.');
  else {
    // Each thing is registered for cleanUp as soon as it exists, unless cleaning up has begun.
    const keep = (thing) => { if (cleaning) { thing.close(); notCleaning(); } open.push(thing); return thing; };
    const old = keep(await serve(join(wt, 'dist')));
    const now = keep(await serve(join(ROOT, 'dist')));
    const page = keep(await openBrowser(browserPath, join(tmp, 'profile')));
    const url = (server, route) => `http://127.0.0.1:${server.address().port}/?theme=light&lang=en#/${route}`;
    for (const route of routes) {
      const name = route.replace(/\W+/g, '-');
      const a = await page.visit(url(old, route)), b = await page.visit(url(now, route));
      await writeFile(join(tmp, `old-${name}.html`), a.dom);
      await writeFile(join(tmp, `new-${name}.html`), b.dom);
      const notes = [];
      let bad = false;
      if (!a.settled || !b.settled) { notes.push('did not settle within 30 s'); bad = true; }
      // The site decides what a route shows: it adds a step's number, moves
      // a step past the last to another, and shows the year view for a war
      // or country it does not have. The page says which view it shows.
      const asked = `#/${route}`, wantsStory = /^(war|country)\//.test(route);
      if (b.story !== wantsStory) { notes.push(`no such page: the site shows ${b.story ? 'a story' : 'the year view'}`); bad = true; }
      else if (b.hash !== asked && !b.hash.startsWith(`${asked}/`)) { notes.push(`no such page: the site went to ${b.hash || 'its start'}`); bad = true; }
      else if (/^year\/-?\d+$/.test(route) && b.year !== String(Number(route.split('/')[1]))) {
        notes.push(`no such page: the site shows the year ${b.year}`); bad = true;
      }
      else if (b.hash !== asked) notes.push(`shown as ${b.hash}`);
      if (a.hash !== b.hash) { notes.push(`${ref} went to ${a.hash}, now ${b.hash}`); bad = true; }
      if (a.dom === b.dom) notes.push('DOM same');
      else {
        const x = a.dom.split('>'), y = b.dom.split('>');
        let i = 0;
        while (i < x.length && x[i] === y[i]) i++;
        notes.push(`DOM differs from tag ${i}: ${ref} …${x.slice(i, i + 2).join('>').slice(0, 160)}… now …${y.slice(i, i + 2).join('>').slice(0, 160)}…`);
        bad = true;
      }
      const changedValues = b.values.filter((v, i) => JSON.stringify(v) !== JSON.stringify(a.values[i]));
      if (changedValues.length || a.values.length !== b.values.length) {
        notes.push(`form values differ: ${changedValues.slice(0, 3).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(', ') || 'a control came or went'}`);
        bad = true;
      }
      if (JSON.stringify(a.canvases) === JSON.stringify(b.canvases)) notes.push(`map canvases same (${b.canvases.length})`);
      else {
        const diff = await page.canvasDiff(a.canvases);
        const names = new Set([...a.canvases, ...b.canvases].map(([n]) => n));
        notes.push(`map canvases differ: ${[...names].map((n) => `${n} ${diff[n] ?? 'new'}`).join('; ')}`);
        bad = true;
      }
      if (b.errors.length) { notes.push(`errors now: ${b.errors.length}\n    ${b.errors.slice(0, 3).join('\n    ')}`); bad = true; }
      differs ||= bad;
      console.log(`${route}: ${notes.join(', ')}`);
    }
  }
} catch (e) {
  // An interrupt closes the browser under the run; the handler exits once clean.
  if (interrupted) await new Promise(() => {});
  await cleanUp();
  console.error(`compare.mjs failed: ${e.message}`);
  process.exit(2);
}
await cleanUp();
console.log(differs ? 'Something differs.' : 'Nothing differs.');
process.exit(differs ? 1 : 0);
