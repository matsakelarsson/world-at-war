// Resolve the geometry of colonial treaty lines (CONTENT_GUIDE.md, "Colonial
// treaty lines") into site-data/treaty-lines.json, so that the build does not
// need the Natural Earth cache. Run by build-geo.mjs, or on its own:
//
//   node tools/treaty-lines.mjs
//
// Each entry of content/treaty-lines/*.yaml has `lines`, a list of:
//   - path: [[lon, lat], …]                          # drawn as it is
//   - {river: Guaporé, lat: [-16, -11.9]}           # a Natural Earth river centreline,
//   - {river: Paraguay, lon: [-58.2, -57.5]}        #   the part between these
//                                                    #   latitudes or longitudes
// The output keeps a hash of each entry's `lines`, so the build can tell when
// the file is out of date.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import YAML from 'yaml';
import { CONTENT, ROOT, listFiles, linesHash } from './lib.mjs';

const r3 = (v) => Math.round(v * 1000) / 1000;
const parts = (g) => (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []);

/** Join pieces whose ends meet (Natural Earth splits rivers into many features). */
function joinPieces(pieces) {
  const key = (c) => `${r3(c[0])},${r3(c[1])}`;
  const out = pieces.map((p) => p.slice());
  for (let merged = true; merged;) {
    merged = false;
    for (let i = 0; i < out.length && !merged; i++) {
      for (let j = 0; j < out.length && !merged; j++) {
        if (i === j) continue;
        const a = out[i], b = out[j];
        if (key(a[a.length - 1]) === key(b[0])) { out[i] = a.concat(b.slice(1)); out.splice(j, 1); merged = true; }
        else if (key(a[a.length - 1]) === key(b[b.length - 1])) { out[i] = a.concat(b.slice(0, -1).reverse()); out.splice(j, 1); merged = true; }
      }
    }
  }
  return out;
}

async function main() {
  const rivers = JSON.parse(await readFile(join(ROOT, '.cache/ne/rivers.geojson'), 'utf8')).features;
  const out = {};
  for (const f of await listFiles(join(CONTENT, 'treaty-lines'), '.yaml')) {
    for (const e of YAML.parse(await readFile(join(CONTENT, 'treaty-lines', f), 'utf8')) || []) {
      const where = `treaty-lines/${f}: ${e.id}`;
      const lines = [];
      for (const l of e.lines || []) {
        if (l.path) { lines.push(l.path.map(([lon, lat]) => [r3(lon), r3(lat)])); continue; }
        if (!l.river) throw new Error(`${where}: a line needs a path or a river`);
        const all = rivers.filter((r) => r.properties.name === l.river).flatMap((r) => parts(r.geometry));
        if (!all.length) throw new Error(`${where}: no river named ${l.river}`);
        const inside = ([lon, lat]) => (!l.lat || (lat >= l.lat[0] && lat <= l.lat[1])) && (!l.lon || (lon >= l.lon[0] && lon <= l.lon[1]));
        const runs = [];
        for (const p of all) {
          let run = [];
          for (const c of p) { if (inside(c)) run.push(c); else { if (run.length > 1) runs.push(run); run = []; } }
          if (run.length > 1) runs.push(run);
        }
        if (!runs.length) throw new Error(`${where}: river ${l.river} has no points in the range given`);
        for (const run of joinPieces(runs)) lines.push(run.map(([lon, lat]) => [r3(lon), r3(lat)]));
      }
      out[e.id] = { hash: linesHash(e.lines || []), lines };
    }
  }
  const sorted = Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
  await writeFile(join(ROOT, 'site-data/treaty-lines.json'), JSON.stringify(sorted) + '\n');
  console.log(`treaty lines: ${Object.keys(sorted).length}`);
}

await main();
