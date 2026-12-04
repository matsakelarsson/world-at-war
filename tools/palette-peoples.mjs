// Colour the peoples (content/peoples/*.yaml) so that peoples that are near
// each other at the same time get hues far apart. Writes `color` into the
// files in place (keeping comments and layout).
//
//   node tools/palette-peoples.mjs [--all] [--dry]
//
// Without --all only peoples with no `color` of their own are coloured (a
// people that shares a war side's id otherwise takes the polity's pastel,
// which is often a brown). Colours are pastels (OKLCH lightness 0.88, chroma
// 0.065); the site makes a stronger tint of them for the heat mark
// (site/colors.js, peopleColors).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';
import { CONTENT, listFiles } from './lib.mjs';
import { hexToOklch, oklchToHex } from '../site/colors.js';

const all = process.argv.includes('--all'), dry = process.argv.includes('--dry');
const HUES = Array.from({ length: 24 }, (_, i) => i * 15);
const NEAR_DEG = 3; // bounding boxes closer than this (degrees) count as neighbours

// Dates as sortable strings: "800" must come before "1595".
const yearKey = (d) => String(d).replace(/^\d+/, (y) => y.padStart(4, '0'));

const files = [];
for (const f of await listFiles(join(CONTENT, 'peoples'), '.yaml')) {
  const path = join(CONTENT, 'peoples', f);
  files.push({ path, doc: YAML.parseDocument(readFileSync(path, 'utf8')) });
}
const people = [];
for (const file of files) {
  for (const node of file.doc.contents?.items || []) {
    const p = node.toJSON();
    const boxes = [];
    (p.ranges || []).forEach((r, i) => {
      if (r.shape === '-') return;
      const rings = Array.isArray(r.shape[0][0]) ? r.shape : [r.shape];
      const pts = rings.flat();
      const next = p.ranges[i + 1]?.from ?? p.until ?? '9999';
      boxes.push({ from: yearKey(r.from), to: yearKey(next), box: [Math.min(...pts.map((c) => c[0])), Math.min(...pts.map((c) => c[1])), Math.max(...pts.map((c) => c[0])), Math.max(...pts.map((c) => c[1]))] });
    });
    people.push({ node, id: p.id, color: p.color, boxes });
  }
}
const near = (a, b) => a.boxes.some((x) => b.boxes.some((y) => x.from < y.to && y.from < x.to &&
  x.box[0] - NEAR_DEG < y.box[2] && y.box[0] - NEAR_DEG < x.box[2] && x.box[1] - NEAR_DEG < y.box[3] && y.box[1] - NEAR_DEG < x.box[3]));
const hueOf = (hex) => hexToOklch(hex)[2];
const hueDist = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };

// Most-connected peoples first, each taking the hue farthest from its coloured neighbours.
for (const p of people) p.nb = people.filter((q) => q !== p && near(p, q));
const todo = people.filter((p) => all || !p.color).sort((a, b) => b.nb.length - a.nb.length);
const fixed = new Map(people.filter((p) => !todo.includes(p) && p.color).map((p) => [p, hueOf(p.color)]));
for (const p of todo) {
  const taken = p.nb.filter((q) => fixed.has(q)).map((q) => fixed.get(q));
  let best = HUES[0], score = -1;
  for (const h of HUES) {
    const s = taken.length ? Math.min(...taken.map((t) => hueDist(h, t))) : 180 - hueDist(h, 40);
    if (s > score) { score = s; best = h; }
  }
  fixed.set(p, best);
  const hex = oklchToHex(0.88, 0.065, best);
  console.log(`${p.id}: ${hex} (hue ${best}, ${taken.length} coloured neighbours, nearest ${Math.round(score)}°)`);
  if (!dry) p.node.set('color', hex);
}
if (!dry) for (const { path, doc } of files) writeFileSync(path, doc.toString({ lineWidth: 0, flowCollectionPadding: false }));
