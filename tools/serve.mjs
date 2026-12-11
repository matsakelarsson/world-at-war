// Minimal static server for dist/ (local preview only).
//   node tools/serve.mjs [--dev]     dist/ (or site/ with dist/data/) on $PORT, default 8080
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './lib.mjs';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };

/**
 * A server for the folder `dist` (and, when `site` is given, the pages and
 * scripts from `site` with the data from `dist`). Listens on `port` (0: any
 * free port); resolves to the server once it listens.
 */
export function serve(dist, { port = 0, site = null } = {}) {
  const server = createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const root = site && !p.startsWith('/data/') ? site : dist;
    const file = normalize(join(root, p));
    if (!file.startsWith(root + '/')) { res.writeHead(403).end(); return; }
    try {
      const body = await readFile(file);
      // shared/ is loaded by the battle sites from another origin, as GitHub Pages allows.
      const cors = p.startsWith('/shared/') ? { 'Access-Control-Allow-Origin': '*' } : {};
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store', ...cors }).end(body);
    } catch { res.writeHead(404).end('Not found'); }
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = await serve(join(ROOT, 'dist'), { port: +(process.env.PORT || 8080), site: process.argv.includes('--dev') ? join(ROOT, 'site') : null });
  console.log(`Serving dist/ at http://127.0.0.1:${server.address().port}/`);
}
