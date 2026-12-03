// Remove translations whose English source text no longer exists (after a
// note or name was rewritten), as reported by the build.
//   node tools/build.mjs --check 2>&1 | node tools/locale-prune.mjs
// Reads lines like: Locale fr, map borderSources: unknown source text "…"
// and deletes those keys from content/locales/<code>/map.yaml. Run
// locale-todo.mjs afterwards to list what needs a new translation.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';
import { CONTENT } from './lib.mjs';

const input = readFileSync(0, 'utf8');
const stale = new Map();
for (const m of input.matchAll(/Locale (\w+), map (\w+): unknown source text (".*")$/gm)) {
  const [, code, category, text] = m;
  const key = JSON.parse(text);
  if (!stale.has(code)) stale.set(code, []);
  stale.get(code).push([category, key]);
}
for (const [code, list] of stale) {
  const file = join(CONTENT, 'locales', code, 'map.yaml');
  const map = YAML.parse(readFileSync(file, 'utf8'));
  let n = 0;
  for (const [category, key] of list) if (map[category] && Object.hasOwn(map[category], key)) { delete map[category][key]; n++; }
  writeFileSync(file, YAML.stringify(map, { lineWidth: 0 }));
  console.log(`${code}: removed ${n} stale translation(s)`);
}
if (!stale.size) console.log('nothing to remove');
