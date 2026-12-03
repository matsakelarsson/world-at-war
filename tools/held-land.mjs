// Draw "held land" polygons (CONTENT_GUIDE.md, "What counts as a border")
// from a spec: corridors along rivers, circles around towns, missions and
// forts, and hand-drawn rings, merged into one shape per entry.
//
//   node tools/held-land.mjs [--wobble km] <spec.yaml> <out.geojson>
//   node tools/split-from-hb.mjs 99f-north-america <out.geojson> <NAME> <suffix> "<name>" <atom…>
//
// Spec (content/borders/held-land/*.yaml), a list of:
//   - name: riogrande            # becomes NAME in the output
//     km: 30                     # default corridor half-width / circle radius
//     rivers:                    # Natural Earth river centrelines
//       - {name: Rio Grande, lat: [34.0, 36.5]}      # the part between these latitudes
//       - {name: Gila, lon: [-112.5, -110], km: 15}  # or longitudes
//     points:                    # [lon, lat, km?]
//       - [-107.6, 34.9, 20]
//     lines:                     # roads: [[lon, lat], …] with an optional km
//       - {km: 25, path: [[-98.5, 29.4], [-94.7, 31.6]]}
//     rings:                     # rings drawn as they are
//       - [[lon, lat], …]
//     wobble: 8                  # optional, km: bend the outline gently, so that
//                                # long straight edges of rings and roads do not
//                                # read as surveyed lines (default: --wobble, or 0)
// Buffers are worked out in an azimuthal equidistant projection centred on
// each entry, so kilometres are right wherever it is.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import YAML from 'yaml';
import polygonClipping from 'polygon-clipping';
import { geoAzimuthalEquidistant } from 'd3-geo';
import { ROOT } from './lib.mjs';

const args = process.argv.slice(2);
const wi = args.indexOf('--wobble');
const WOBBLE = wi >= 0 ? Number(args.splice(wi, 2)[1]) : 0;
const [specFile, outFile] = args;
if (!specFile || !outFile || !Number.isFinite(WOBBLE)) { console.error('usage: node tools/held-land.mjs [--wobble km] <spec.yaml> <out.geojson>'); process.exit(1); }
const spec = YAML.parse(await readFile(specFile, 'utf8'));
const rivers = JSON.parse(await readFile(join(ROOT, '.cache/ne/rivers.geojson'), 'utf8')).features;

const lines = (g) => (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []);
const SEG = 12; // vertices per half circle

function shapeFor(e) {
  const km = e.km ?? 25;
  // Gather the geometry first, to centre the projection on it.
  const paths = [], dots = [];
  for (const r of e.rivers || []) {
    const parts = rivers.filter((f) => f.properties.name === r.name).flatMap((f) => lines(f.geometry));
    if (!parts.length) throw new Error(`${e.name}: no river named ${r.name}`);
    const inside = ([lon, lat]) => (!r.lat || (lat >= r.lat[0] && lat <= r.lat[1])) && (!r.lon || (lon >= r.lon[0] && lon <= r.lon[1]));
    let n = 0;
    for (const part of parts) {
      let run = [];
      for (const c of part) { if (inside(c)) run.push(c); else { if (run.length) paths.push({ km: r.km ?? km, path: run }); run = []; } }
      if (run.length) paths.push({ km: r.km ?? km, path: run });
      n += part.filter(inside).length;
    }
    if (!n) throw new Error(`${e.name}: river ${r.name} has no points in the range given`);
  }
  for (const l of e.lines || []) paths.push({ km: l.km ?? km, path: l.path });
  for (const [lon, lat, r] of e.points || []) dots.push({ km: r ?? km, c: [lon, lat] });
  const all = [...paths.flatMap((p) => p.path), ...dots.map((d) => d.c), ...(e.rings || []).flat()];
  const lon0 = all.reduce((s, c) => s + c[0], 0) / all.length, lat0 = all.reduce((s, c) => s + c[1], 0) / all.length;
  const pj = geoAzimuthalEquidistant().rotate([-lon0, -lat0]).scale(6371).translate([0, 0]);
  const P = (c) => pj(c), I = (p) => pj.invert(p);
  const circle = ([x, y], r) => [Array.from({ length: 2 * SEG + 1 }, (_, i) => { const a = (i % (2 * SEG)) * Math.PI / SEG; return [x + r * Math.cos(a), y + r * Math.sin(a)]; })];
  const pieces = [];
  for (const { km: r, path } of paths) {
    // Thin the path to points a third of the corridor's width apart: long
    // rivers have thousands of vertices, and the corridor looks the same.
    const pts = [];
    for (const p of path.map(P)) if (!pts.length || Math.hypot(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1]) >= r / 3) pts.push(p);
    const last = P(path[path.length - 1]);
    if (pts.length && (pts[pts.length - 1][0] !== last[0] || pts[pts.length - 1][1] !== last[1])) pts.push(last);
    pts.forEach((p) => pieces.push(circle(p, r)));
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], len = Math.hypot(bx - ax, by - ay);
      if (!len) continue;
      const nx = -(by - ay) / len * r, ny = (bx - ax) / len * r;
      pieces.push([[[ax + nx, ay + ny], [bx + nx, by + ny], [bx - nx, by - ny], [ax - nx, ay - ny], [ax + nx, ay + ny]]]);
    }
  }
  for (const d of dots) pieces.push(circle(P(d.c), d.km));
  for (const ring of e.rings || []) pieces.push([[...ring, ring[0]].map(P)]);
  let merged = polygonClipping.union(...pieces);
  const amp = e.wobble ?? WOBBLE;
  if (amp > 0) merged = polygonClipping.union(...merged.map((poly) => poly.map((ring) => wobble(ring, amp, e.name))));
  return merged.map((poly) => poly.map((ring) => ring.map((p) => I(p).map((v) => Math.round(v * 1e5) / 1e5))));
}

/**
 * Bend a closed ring (in projected km) along its outline: densify it to ~8 km
 * steps and move each point along the local normal by a smooth sum of waves.
 * The wave counts are whole numbers around the ring, so it closes cleanly, and
 * the phases come from the entry's name, so every run gives the same shape.
 */
function wobble(ring, amp, name) {
  let h = 2166136261;
  for (const ch of name) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0) / 4294967296);
  const pts = [];
  for (let i = 1; i < ring.length; i++) {
    const [ax, ay] = ring[i - 1], [bx, by] = ring[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 8));
    for (let k = 0; k < n; k++) pts.push([ax + (bx - ax) * k / n, ay + (by - ay) * k / n]);
  }
  if (pts.length < 8) return ring;
  const s = [0];
  for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = s[s.length - 1] + Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]);
  const waves = [[80, 0.5], [190, 0.3], [450, 0.2]].map(([len, w]) => ({ c: Math.max(1, Math.round(L / len)), w, ph: rnd() * 2 * Math.PI }));
  const out = pts.map((p, i) => {
    const a = pts[(i - 1 + pts.length) % pts.length], b = pts[(i + 1) % pts.length];
    const tx = b[0] - a[0], ty = b[1] - a[1], tl = Math.hypot(tx, ty) || 1;
    const d = amp * waves.reduce((v, wv) => v + wv.w * Math.sin(2 * Math.PI * wv.c * s[i] / L + wv.ph), 0);
    return [p[0] - ty / tl * d, p[1] + tx / tl * d];
  });
  out.push(out[0]);
  return out;
}

const features = spec.map((e) => ({ type: 'Feature', properties: { NAME: e.name }, geometry: { type: 'MultiPolygon', coordinates: shapeFor(e) } }));
await writeFile(outFile, JSON.stringify({ type: 'FeatureCollection', features }));
console.log(`${features.length} shapes written to ${outFile}: ${spec.map((e) => e.name).join(', ')}`);
