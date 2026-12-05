// Remove translations whose English source text no longer exists (after a
// note, name or war text was rewritten), straight from the content: it runs
// the build's checks (tools/build.mjs) and deletes the stale keys from
// content/locales/<code>/map.yaml and wars/<id>.yaml.
//   node tools/locale-prune.mjs
// A whole stale war file or map category is listed, not deleted. Run
// locale-todo.mjs afterwards to list what needs a new translation.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';
import { CONTENT } from './lib.mjs';
import { build } from './build.mjs';

const { translations } = await build({ check: true, quiet: true });
let any = false;
for (const { code, stale } of translations) {
  const byFile = new Map();
  for (const s of stale) {
    if (s.key === undefined) { console.log(`${code}: ${s.file}${s.category ? ` (${s.category})` : ''} has no source any more; remove it by hand`); any = true; continue; }
    if (!byFile.has(s.file)) byFile.set(s.file, []);
    byFile.get(s.file).push(s);
  }
  for (const [file, list] of byFile) {
    // Edit the YAML document, so that comments and the other entries stay as written.
    const path = join(CONTENT, 'locales', code, file);
    const doc = YAML.parseDocument(readFileSync(path, 'utf8'));
    let n = 0;
    for (const { category, key } of list) {
      const at = category ? [category, key] : [key];
      if (doc.hasIn(at)) { doc.deleteIn(at); n++; }
    }
    writeFileSync(path, doc.toString({ lineWidth: 0 }));
    console.log(`${code}: removed ${n} stale translation(s) from ${file}`);
    any = true;
  }
}
if (!any) console.log('nothing to remove');
