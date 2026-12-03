// Find borders that may be anachronistic (CONTENT_GUIDE.md, "What counts as a
// border"), from the last build (dist/data/) and the full geometry
// (site-data/atoms.topo.json). Read-only; prints Markdown.
//
//   node tools/audit-anachronisms.mjs [--atoms <regex>] [--before <year>] [--min-km <km>]
//                                     [--min-area <km²>] [--top <n>] [--only straight|large|stateless]
//
//   --atoms     atoms to look at (default '^(US|CA|MX)-': North America)
//   --before    only borders drawn before this year (default 1850)
//   --min-km    shortest straight run that counts (default 150)
//   --min-area  smallest atom for the "large atoms" list (default 150000 km²)
//
// A. Straight lines: shared atom edges with a long straight run (a parallel, a
//    meridian or a great circle) that are drawn as a border, because the
//    owners on either side differ. Most straight lines are modern surveys, so
//    one drawn early is a likely case of a whole atom given to a state that
//    held only part of it.
// B. Large atoms: atoms over --min-area owned by a state before --before, to
//    check against the land the state held.
// C. Stateless polities: polities on the map whose names look like peoples or
//    groupings rather than states; candidates for heat marks.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as topojson from 'topojson-client';
import { geoArea } from 'd3-geo';
import { loadBuiltBorders } from './built-borders.mjs';
import { ROOT } from './lib.mjs';

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : def; };
const ATOMS = new RegExp(opt('atoms', '^(US|CA|MX)-'));
const BEFORE = String(opt('before', '1850')).padStart(4, '0');
const MIN_KM = +opt('min-km', 150);
const MIN_AREA = +opt('min-area', 150000);
const TOP = +opt('top', 60);
const ONLY = opt('only', null);
const R = 6371;
const RAD = Math.PI / 180;

const B = loadBuiltBorders();
const topo = JSON.parse(readFileSync(join(ROOT, 'site-data/atoms.topo.json'), 'utf8'));
const geoms = topo.objects.atoms.geometries;
const index = new Map(B.atoms.map((id, i) => [id, i]));
const pid = (o) => (o < 0 ? '—' : B.polities[o].id);
const year = (k) => k.slice(0, 4).replace(/^0/, '');

// Owners through time, as intervals per atom: [{from, to, o, s}].
const intervals = B.atoms.map(() => []);
{
  const own = new Int32Array(B.atoms.length).fill(-1);
  const since = new Array(B.atoms.length).fill(null);
  for (const t of B.timeline) {
    for (let j = 0; j < t.c.length; j += 2) {
      const a = t.c[j], o = t.c[j + 1];
      if (own[a] === o && since[a]) continue;
      if (since[a]) intervals[a].push({ ...since[a], to: t.k });
      own[a] = o; since[a] = { from: t.k, o, s: t.s, d: t.d };
    }
  }
  since.forEach((s, a) => s && intervals[a].push({ ...s, to: '9999-99-99' }));
}

// ------------------------------------------------------------ A. straight lines
const { scale: [kx, ky], translate: [tx, ty] } = topo.transform;
const arcLL = topo.arcs.map((arc) => { let x = 0, y = 0; return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * kx + tx, y * ky + ty]; }); });
const unit = ([lon, lat]) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];
const dist = (a, b) => { const u = unit(a), v = unit(b); return R * Math.acos(Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2])); };
/** Distance (km) of p from the great circle through a and b. */
function offGreatCircle(p, a, b) {
  const u = unit(a), v = unit(b), w = unit(p);
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const len = Math.hypot(...n) || 1;
  return R * Math.abs(Math.asin((n[0] * w[0] + n[1] * w[1] + n[2] * w[2]) / len));
}
/** Longest straight runs of an arc: [{km, kind, from, to}] (lon/lat of the ends). */
function straightRuns(pts) {
  const out = [];
  let i = 0;
  while (i < pts.length - 1) {
    let best = i + 1;
    for (let j = i + 2; j < pts.length; j++) {
      let ok = true;
      for (let k = i + 1; k < j && ok; k++) ok = offGreatCircle(pts[k], pts[i], pts[j]) < 2;
      if (!ok) break;
      best = j;
    }
    const km = dist(pts[i], pts[best]);
    if (km >= MIN_KM) {
      const [a, b] = [pts[i], pts[best]];
      const kind = Math.abs(a[1] - b[1]) < 0.05 ? `parallel ${a[1].toFixed(2)}°` : Math.abs(a[0] - b[0]) < 0.05 ? `meridian ${a[0].toFixed(2)}°` : 'straight';
      out.push({ km: Math.round(km), kind, vertices: best - i + 1, from: a, to: b });
    }
    i = best;
  }
  return out;
}
// Arc -> the two atoms on either side.
const sides = new Map();
geoms.forEach((g) => {
  const id = g.properties.id, ai = index.get(id);
  if (ai === undefined) return;
  const rings = g.type === 'Polygon' ? g.arcs : g.type === 'MultiPolygon' ? g.arcs.flat() : [];
  for (const r of rings) for (const a of r) { const k = a < 0 ? ~a : a; (sides.get(k) || sides.set(k, []).get(k)).push(ai); }
});
function sectionStraight() {
  const rows = [];
  // Merge the runs of all arcs between the same two atoms.
  const pairs = new Map();
  for (const [arc, s] of sides) {
    if (s.length !== 2 || s[0] === s[1]) continue;
    const [a, b] = s[0] < s[1] ? s : [s[1], s[0]];
    if (!ATOMS.test(B.atoms[a]) && !ATOMS.test(B.atoms[b])) continue;
    const runs = straightRuns(arcLL[arc]);
    if (!runs.length) continue;
    const key = `${a},${b}`;
    const p = pairs.get(key) || pairs.set(key, { a, b, runs: [] }).get(key);
    p.runs.push(...runs);
  }
  for (const { a, b, runs } of pairs.values()) {
    const km = runs.reduce((t, r) => t + r.km, 0);
    // Intervals in which the two atoms have different owners (and not both none).
    const cuts = [...new Set([...intervals[a], ...intervals[b]].flatMap((v) => [v.from, v.to]))].sort();
    const at = (list, k) => list.find((v) => v.from <= k && k < v.to);
    const drawn = [];
    for (let i = 0; i < cuts.length - 1; i++) {
      const k = cuts[i];
      if (k >= BEFORE) break;
      const va = at(intervals[a], k), vb = at(intervals[b], k);
      const oa = va ? va.o : -1, ob = vb ? vb.o : -1;
      if (oa === ob) continue;
      const last = drawn[drawn.length - 1];
      if (last && last.oa === oa && last.ob === ob && last.to === k) { last.to = cuts[i + 1]; continue; }
      const cause = va && va.from === k ? va : vb && vb.from === k ? vb : (va && vb ? (va.from > vb.from ? va : vb) : va || vb);
      drawn.push({ from: k, to: cuts[i + 1], oa, ob, s: cause?.s || '' });
    }
    if (!drawn.length) continue;
    const years = drawn.reduce((t, d) => t + (Math.min(+d.to.slice(0, 4), +BEFORE) - +d.from.slice(0, 4)), 0);
    rows.push({ a, b, km, runs, drawn, score: km * years });
  }
  rows.sort((p, q) => q.score - p.score);
  console.log(`## A. Straight lines drawn as borders before ${+BEFORE}\n`);
  console.log(`${rows.length} atom pairs with straight runs of ${MIN_KM} km or more drawn as a border. Sorted by km × years.\n`);
  for (const r of rows.slice(0, TOP)) {
    const kinds = [...new Set(r.runs.map((x) => x.kind))].join(', ');
    const ll = ([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`;
    console.log(`- **${B.atoms[r.a]} | ${B.atoms[r.b]}**: ${r.km} km (${kinds}; ${r.runs.map((x) => `${ll(x.from)}→${ll(x.to)}`).join(' ')})`);
    for (const d of r.drawn) console.log(`  - ${year(d.from)}–${d.to.startsWith('9999') ? '' : year(d.to)}: ${pid(d.oa)} | ${pid(d.ob)}  _${String(d.s).slice(0, 90)}_`);
  }
  if (rows.length > TOP) console.log(`\n…and ${rows.length - TOP} more (--top).`);
  console.log();
  return rows;
}

// ------------------------------------------------------------ B. large atoms
function sectionLarge() {
  const rows = [];
  B.atoms.forEach((id, a) => {
    if (!ATOMS.test(id)) return;
    const g = geoms.find((x) => x.properties.id === id);
    if (!g || !g.type) return;
    const km2 = geoArea(topojson.feature(topo, g)) * R * R;
    if (km2 < MIN_AREA) return;
    for (const v of intervals[a]) {
      if (v.o < 0 || v.from >= BEFORE) continue;
      rows.push({ id, km2, ...v, years: Math.min(+v.to.slice(0, 4), +BEFORE) - +v.from.slice(0, 4) });
    }
  });
  rows.sort((p, q) => q.km2 * q.years - p.km2 * p.years);
  console.log(`## B. Atoms over ${MIN_AREA.toLocaleString('en')} km² owned by a state before ${+BEFORE}\n`);
  console.log('Check each against the land the state held, or the treaty that fixed its limits.\n');
  for (const r of rows.slice(0, TOP)) console.log(`- **${r.id}** (${Math.round(r.km2 / 1000)}k km²) ${pid(r.o)} ${year(r.from)}–${r.to.startsWith('9999') ? '' : year(r.to)}  _${String(r.s).slice(0, 100)}_`);
  if (rows.length > TOP) console.log(`\n…and ${rows.length - TOP} more (--top).`);
  console.log();
}

// ------------------------------------------------------------ C. stateless polities
function sectionStateless() {
  const onMap = new Set();
  for (const t of B.timeline) for (let j = 1; j < t.c.length; j += 2) if (t.c[j] >= 0) onMap.add(t.c[j]);
  const re = /tribe|tribal|chiefdom|peoples|hunter|gatherer|nomad|clans|bands|confedera|hill-states|forest/i;
  const hits = [...onMap].map((o) => B.polities[o]).filter((p) => re.test(p.id) || re.test(p.name));
  console.log('## C. Polities on the map that look like peoples, not states\n');
  console.log('Candidates for heat marks in later rounds (the state test). Check each one; some are real states.\n');
  for (const p of hits.sort((x, y) => x.id.localeCompare(y.id))) console.log(`- \`${p.id}\` ${p.name}${p.auto ? ' (auto)' : ''}`);
  console.log();
}

console.log(`# Anachronism audit: atoms ${ATOMS}, before ${+BEFORE}\n`);
if (!ONLY || ONLY === 'straight') sectionStraight();
if (!ONLY || ONLY === 'large') sectionLarge();
if (!ONLY || ONLY === 'stateless') sectionStateless();
