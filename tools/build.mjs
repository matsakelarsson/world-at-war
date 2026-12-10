// Validates content/ and emits the static site into dist/.
//
//   dist/index.html, app.js, style.css, vendor/…    (copied from site/)
//   dist/data/atoms.topo.json                      (from site-data/, see build-geo.mjs): the core,
//   dist/data/atoms-far.json                       and the rest of the world (site/topology.js)
//   dist/data/borders.json                         polities + the dates of border changes
//   dist/data/borders/<bucket>.json                those changes and their notes, by date
//   dist/data/wars.json                            catalogue: names, dates, countries
//   dist/data/catalogue/<bucket>.json              summaries and step titles, by start date
//   dist/data/locales/<code>/…                     a language's index, and translated
//                                                  copies of the bucket files
// A bucket is a century, or part of a busy one (site/buckets.js).
//   dist/data/wars/<id>.json                       one per war
//   dist/data/labels.json                          seas, regions, capitals
//   dist/data/peoples.json                         peoples without a state (heat marks) and colonial treaty lines
//   dist/data/commanders/<id>.json                 a commander's summary, sources and trips
//   dist/shared/v1/…                               files the battle sites load (see emitShared)
//
// The site draws a globe, so everything it places is in [lon, lat]. Curves and
// views are worked out here in the authoring projection's km (projection.mjs)
// and then turned back into [lon, lat]: arrows as dense polylines, step views
// as [lon, lat, width km, height km].
//
// Exit code 1 on validation errors; warnings are printed but do not fail.
// Tools run the same checks with build({ check: true, quiet: true }), which
// returns the errors, the warnings and the compiled translations.
import { mkdir, writeFile, cp, rm, readFile, stat, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { ROOT, CONTENT, readJSON, readYAML, listFiles, exists, linesHash } from './lib.mjs';
import { openContent } from './content-store.mjs';
import { resolveBorders } from './border-resolution.mjs';
import { addYears, dateKey, endOfKey, isApproximate, keyOfYear, keyYearPart, yearOfKey, BEFORE_ALL } from '../site/dates.js';
import { BorderTimeline } from '../site/border-timeline.js';
import { loadLocales, prepareLocaleOutput, warStrings, mapStrings, compileTranslations, localeFiles } from './locales.mjs';
import { bucketOf, bucketStarts } from '../site/buckets.js';
import { splitTopology } from '../site/topology.js';
import { waterTier, WATER_TIERS } from '../site/globe.js';
import { INKS, MARKER_KINDS, AREA_STYLES, JOURNEY_BY, FIRST_DATA, LABEL_SYMBOLS, MARSH_KINDS } from '../site/lists.js';
import { stepView } from './step-view.mjs';
import { landTest, smoothLine, wrongGround } from './journey.mjs';
import { landChanges, outcomeKey, sidesOf, warPoints, within } from './land-changes.mjs';
import { buildModules } from './dev-build.mjs';
import { compileCapitals } from './capitals.mjs';
import { feature } from 'topojson-client';
import { geoArea } from 'd3-geo';
import { project, DATA_CLIP, FRAME, CENTER, RADIUS, boxView, localProjection, sphericalCenter } from './projection.mjs';
// A YAML string containing ": " without quotes parses as a mapping and would show as "[object Object]".
/**
 * index.html must preload exactly the data a first visit fetches at once
 * (site/lists.js, FIRST_DATA): a missing preload slows the first visit, and
 * an extra one downloads a file for nothing. Returns the problems.
 */
export function checkPreloads(html) {
  const preloaded = [...html.matchAll(/<link\b[^>]*\brel="preload"[^>]*>/g)].map(([tag]) => tag.match(/\bhref="([^"]+)"/)?.[1]).filter(Boolean);
  const wanted = Object.values(FIRST_DATA);
  return [
    ...wanted.filter((f) => !preloaded.includes(f)).map((f) => `index.html: a first visit fetches ${f}, so preload it`),
    ...preloaded.filter((f) => !wanted.includes(f)).map((f) => `index.html: preloads ${f}, which a first visit does not fetch at once (site/lists.js)`),
  ];
}

const NOT_TEXT = 'is not plain text (it contains ": "; put it in quotes)';
const isObj = (v) => v !== null && typeof v === 'object';

const DIST = join(ROOT, 'dist');
const errors = [], warnings = [];
const err = (m) => errors.push(m), warn = (m) => warnings.push(m);



// ---------------------------------------------------------------- polities
async function buildPolities(store) {
  const { list, index } = await store.polities();
  for (const p of list) {
    if (!/^#[0-9a-f]{6}$/i.test(p.color || '')) err(`polity ${p.id}: bad color ${p.color}`);
    if (p.ink && !INKS.includes(p.ink)) err(`polity ${p.id}: unknown ink ${p.ink}`);
    if (p.id === 'none') err('polity id "none" is reserved (it means no state in border events)');
  }
  return { list, index };
}

// ---------------------------------------------------------------- peoples
// Peoples without a state, drawn as heat marks (CONTENT_GUIDE.md, "Peoples").
// Each range's shape holds from its date until the next range, or `until`;
// each move is drawn from its `from` until its `until`. A people may share
// its id with a polity that never holds land (a war side), and then takes
// its name and colour unless it gives its own.
async function buildPeoples(pol) {
  const list = [];
  const seen = new Set();
  const r2 = (v) => Math.round(v * 100) / 100;
  for (const f of await listFiles(join(CONTENT, 'peoples'), '.yaml')) {
    for (const p of (await readYAML(join(CONTENT, 'peoples', f))) || []) {
      const where = `peoples/${f}: ${p.id}`;
      if (!/^[a-z0-9-]+$/.test(p.id || '')) { err(`${where}: bad id`); continue; }
      if (seen.has(p.id)) err(`${where}: duplicate people id`);
      seen.add(p.id);
      const polity = pol.index.has(p.id) ? pol.list[pol.index.get(p.id)] : null;
      const name = p.name ?? polity?.name, color = p.color ?? polity?.color;
      if (typeof name !== 'string' || !name.trim()) err(`${where}: name is not plain text`);
      if (!/^#[0-9a-f]{6}$/i.test(color || '')) err(`${where}: bad color ${color}`);
      if (p.note != null && typeof p.note !== 'string') err(`${where}: note ${NOT_TEXT}`);
      for (const s of p.sources || []) if (!isObj(s) || typeof s.title !== 'string') err(`${where}: a source needs a title`);
      if (!Array.isArray(p.ranges) || !p.ranges.length) { err(`${where}: no ranges`); continue; }
      const until = p.until != null ? dateKey(p.until) : null;
      if (p.until != null && !until) err(`${where}: bad until ${p.until}`);
      const ranges = [];
      p.ranges.forEach((r, i) => {
        const k = dateKey(r.from);
        if (!k) { err(`${where}: range ${i + 1}: bad from ${r.from}`); return; }
        if (ranges.length && k <= ranges[ranges.length - 1].k) err(`${where}: range ${i + 1}: from ${r.from} is not after the range before`);
        if (until && k >= until) err(`${where}: range ${i + 1}: from ${r.from} is not before until`);
        if (r.shape === '-') { ranges.push({ k, rings: null }); return; }
        const rings = Array.isArray(r.shape?.[0]?.[0]) ? r.shape : [r.shape];
        const out = [];
        for (const ring of rings) {
          if (!Array.isArray(ring) || ring.length < 3) { err(`${where}: range ${i + 1}: a ring needs at least 3 points`); continue; }
          if (!ring.every((c) => validLonLat(c, `${where}: range ${i + 1}`))) return;
          out.push(ring.map(([lon, lat]) => [r2(lon), r2(lat)]));
        }
        ranges.push({ k, rings: out });
      });
      ranges.forEach((r, i) => { r.e = i + 1 < ranges.length ? ranges[i + 1].k : until; });
      // Migrations: the way the people went, shown while it was under way.
      const moves = [];
      (p.moves || []).forEach((m, i) => {
        const at = `${where}: move ${i + 1}`;
        const k = dateKey(m.from), e = dateKey(m.until);
        if (!k || !e || e <= k) { err(`${at}: needs a from and a later until`); return; }
        if (!Array.isArray(m.path) || m.path.length < 2) { err(`${at}: a path needs at least two points`); return; }
        if (!m.path.every((c) => validLonLat(c, at))) return;
        if (moves.length && k < moves[moves.length - 1].k) err(`${at}: from ${m.from} is before the move before`);
        moves.push({ k, e, path: m.path.map(([lon, lat]) => [r2(lon), r2(lat)]) });
      });
      for (const s of p.sources || []) if (s.url) validLink(s.url, where);
      list.push({
        id: p.id, name: String(name).trim(), color: String(color).toLowerCase(), countries: p.countries || polity?.countries || [],
        ...(p.note ? { note: p.note.trim() } : {}),
        ...(p.sources?.length ? { sources: p.sources.map((s) => ({ title: s.title, ...(s.url ? { url: s.url } : {}) })) } : {}),
        ranges: ranges.filter((r) => r.rings).map(({ k, e, rings }) => ({ k, e, rings })),
        ...(moves.length ? { moves } : {}),
      });
    }
  }
  return list.sort((a, b) => a.id.localeCompare(b.id));
}

// ---------------------------------------------------------------- colonial treaty lines
// Lines named by colonial treaties over land neither side held, drawn dashed in
// the colours of the two sides (CONTENT_GUIDE.md, "Colonial treaty lines").
// Their geometry comes from site-data/treaty-lines.json (tools/treaty-lines.mjs).
async function buildTreatyLines(pol) {
  const list = [];
  const dir = join(CONTENT, 'treaty-lines');
  if (!(await exists(join(ROOT, 'site-data/treaty-lines.json')))) return list;
  const geo = await readJSON(join(ROOT, 'site-data/treaty-lines.json'));
  const seen = new Set();
  for (const f of await listFiles(dir, '.yaml')) {
    for (const e of (await readYAML(join(dir, f))) || []) {
      const where = `treaty-lines/${f}: ${e.id}`;
      if (!/^[a-z0-9-]+$/.test(e.id || '')) { err(`${where}: bad id`); continue; }
      if (seen.has(e.id) || pol.index.has(e.id)) err(`${where}: duplicate id`);
      seen.add(e.id);
      if (typeof e.name !== 'string' || !e.name.trim()) err(`${where}: name is not plain text`);
      if (e.note != null && typeof e.note !== 'string') err(`${where}: note ${NOT_TEXT}`);
      for (const s of e.sources || []) { if (!isObj(s) || typeof s.title !== 'string') err(`${where}: a source needs a title`); else if (s.url) validLink(s.url, where); }
      const sides = (e.sides || []).map((id) => (pol.index.has(id) ? pol.list[pol.index.get(id)] : (err(`${where}: unknown side ${id}`), null)));
      if (sides.length !== 2) err(`${where}: needs two sides`);
      const periods = (e.periods || [[e.from, e.until]]).map(([a, b], i) => {
        const k = dateKey(a), x = b != null ? dateKey(b) : null;
        if (!k || (b != null && !x) || (x && x <= k)) err(`${where}: period ${i + 1}: bad dates ${a}–${b}`);
        return [k, x];
      });
      const g = geo[e.id];
      if (!g || g.hash !== linesHash(e.lines || [])) { err(`${where}: geometry out of date; run node tools/treaty-lines.mjs`); continue; }
      if (sides.some((x) => !x)) continue;
      list.push({
        id: e.id, name: e.name.trim(), colors: sides.map((x) => x.color.toLowerCase()), periods,
        ...(e.note ? { note: e.note.trim() } : {}),
        ...(e.sources?.length ? { sources: e.sources.map((s) => ({ title: s.title, ...(s.url ? { url: s.url } : {}) })) } : {}),
        lines: g.lines,
      });
    }
  }
  return list.sort((a, b) => a.id.localeCompare(b.id));
}

// ---------------------------------------------------------------- borders
async function buildBorders(pol, topo, store) {
  const meta = new Map(store.atoms.map((a) => [a.id, a]));
  const order = topo.objects.atoms.geometries.map((g) => g.properties.id);
  const aidx = new Map(order.map((id, i) => [id, i]));
  /** The atoms an atom reference covers, as indexes into the topology (tools/content-store.mjs). */
  const expand = (id, where) => {
    const r = store.ref(id);
    if (!r) { err(`${where}: unknown atom ${String(id).replace(/!$/, '')}`); return []; }
    return r.ids.map((x) => aidx.get(x));
  };
  const { timeline: entries, problems } = await resolveBorders(store, { polities: pol, order, allFlips: !!process.env.ALL_FLIPS });
  for (const p of problems) (p.level === 'error' ? err : warn)(p.message);
  const timeline = BorderTimeline.fromEntries({ polities: pol.list, atoms: order, entries });
  return { order, aidx, expand, timeline, meta };
}

// ---------------------------------------------------------------- labels
async function buildLabels(pol, borders, topo) {
  const L = await readYAML(join(CONTENT, 'labels.yaml'));
  const rivers = topo.objects.rivers.geometries;
  const labels = L.labels.map(l => {
    let ll = l.lonlat.map(r4);
    if (l.symbol === 'ford' && !l.river) err(`label ${l.text}: a ford needs its river`);
    if (l.river) {
      // Put a river's name on the river: its nearest vertex to the given point.
      // A ford goes onto the river where it is nearest, as it marks the spot.
      const lines = rivers.filter(g => g.properties.name === l.river)
        .flatMap(g => { const f = feature(topo, g).geometry; return f.type === 'LineString' ? [f.coordinates] : f.coordinates; });
      const hint = project(l.lonlat);
      let best = Infinity;
      for (const line of lines) for (let i = 0; i < line.length; i++) {
        const [x, y] = project(line[i]);
        const d = Math.hypot(x - hint[0], y - hint[1]);
        if (d < best) { best = d; ll = line[i].map(r4); }
      }
      if (l.symbol === 'ford') {
        // km on a plane true near the ford: the atlas projection stretches far from Europe.
        const ky = RADIUS * Math.PI / 180, kx = ky * Math.cos(l.lonlat[1] * Math.PI / 180), [hx, hy] = l.lonlat;
        best = Infinity;
        for (const line of lines) for (let i = 1; i < line.length; i++) {
          const [px, py] = line[i - 1], dx = (line[i][0] - px) * kx, dy = (line[i][1] - py) * ky;
          const t = Math.max(0, Math.min(1, ((hx - px) * kx * dx + (hy - py) * ky * dy) / (dx * dx + dy * dy || 1)));
          const d = Math.hypot((px - hx) * kx + t * dx, (py - hy) * ky + t * dy);
          if (d < best) { best = d; ll = [px + t * dx / kx, py + t * dy / ky].map(r4); }
        }
      }
      if (best > (l.symbol === 'ford' ? 15 : 100)) err(`label ${l.text}: no river ${l.river} near it (${Math.round(best)} km)`);
      // The river shows from its tier's zoom (site/globe.js); its name may not come in before it.
      const shows = Math.min(...rivers.filter(g => g.properties.name === l.river).map(g => WATER_TIERS[waterTier(g.properties.r)][1]));
      if ((l.min_zoom || 0) < shows) err(`label ${l.text}: min_zoom ${l.min_zoom || 0} is before the river shows (${shows})`);
    }
    if (l.symbol && !LABEL_SYMBOLS.includes(l.symbol)) err(`label ${l.text}: symbol ${l.symbol} is not one of ${LABEL_SYMBOLS.join(', ')}`);
    return { t: l.text, ll, cls: l.class || 'lbl-reg', minZoom: l.min_zoom || 0, from: dateKey(l.from), until: dateKey(l.until), anchor: l.anchor || 'middle',
      ...(l.symbol ? { sym: l.symbol } : {}) };
  });
  const marshes = buildMarshes(await readYAML(join(CONTENT, 'marshes.yaml')), labels);
  const rows = await readYAML(join(CONTENT, 'capitals.yaml'));
  const water = buildWater(await readYAML(join(CONTENT, 'water.yaml')), topo);
  const {audit, ...seats} = compileCapitals(rows, pol, borders.timeline, err);
  await emit('data/capital-coverage.json', JSON.stringify(audit, null, 2));
  return {labels, water, marshes, ...seats};
}

/**
 * Marshes and deltas (content/marshes.yaml): [{ kind, rings, from, until }]
 * for labels.json, each drawn with its kind's texture in its period. Each
 * one's name joins `labels`, in the same period.
 */
function buildMarshes(spec, labels) {
  const out = [];
  for (const m of spec.marshes) {
    const where = `marshes.yaml: ${m.name}`;
    if (!MARSH_KINDS.includes(m.kind)) err(`${where}: kind ${m.kind} is not one of ${MARSH_KINDS.join(', ')}`);
    if (!m.rings?.length || m.rings.some((r) => r.length < 4)) { err(`${where}: needs rings of at least four points`); continue; }
    if (!m.source) err(`${where}: needs a source`);
    const from = dateKey(m.from), until = dateKey(m.until);
    out.push({ kind: m.kind, rings: m.rings.map((r) => r.map(([lon, lat]) => [r4(lon), r4(lat)])), from, until });
    if (m.label) labels.push({ t: m.name, ll: m.label.map(r4), cls: 'lbl-reg lbl-dim lbl-small', minZoom: m.min_zoom || 0, from, until, anchor: 'middle' });
  }
  return out;
}

/**
 * Date the lakes, and the rivers through dated lakes (content/water.yaml).
 * A reservoir shows from its dam's year, a historic lake until its date, and
 * a lake inside a historic lake (build-geo.mjs: `after`) from that date; a
 * river through a reservoir or a historic lake (`in`) shows when the lake
 * does not, and a canal from its opening (`canals`). Each gets `w`: its
 * entry in the list returned, [{ periods: [[from, until], …] }] (null:
 * open), which goes to labels.json
 * for the map at a date. Lakes keep only their rank and `w`; rivers their
 * name, rank and `w` (topology properties, build-geo.mjs).
 */
function buildWater(spec, topo) {
  const water = [], ids = new Map();
  const natural = new Set(spec.natural || []);
  const used = new Set();
  const entry = (key, periods) => {
    if (!ids.has(key)) { ids.set(key, water.length); water.push({ periods }); }
    return ids.get(key);
  };
  const period = (d) => [d.from != null ? dateKey(d.from) : null, d.until != null ? dateKey(d.until) : null];
  // The period of each dated lake, by the key rivers name it with (`in`).
  const dated = new Map();
  for (const g of topo.objects.lakes.geometries) {
    const { name, h, y } = g.properties;
    if (h) {
      const d = spec.historic?.[name];
      if (!d) err(`water.yaml: historic lake ${name} needs a date under historic`);
      else { used.add('historic:' + name); dated.set('historic:' + name, period(d)); }
    } else if (y != null) {
      if (natural.has(name)) { used.add('natural:' + name); continue; }
      if (spec.reservoirs?.[name]) used.add('reservoirs:' + name);
      const d = { ...(y ? { from: String(y) } : {}), ...spec.reservoirs?.[name] };
      if (!d.from) err(`water.yaml: reservoir ${name} has no year: give it one under reservoirs, or list it as natural`);
      else dated.set('reservoir:' + name, period(d));
    }
  }
  for (const g of topo.objects.lakes.geometries) {
    const { name, r, h, y, after } = g.properties;
    const key = h ? 'historic:' + name : y != null ? 'reservoir:' + name : null;
    const old = after != null ? dated.get('historic:' + after) : null;
    const p = key ? dated.get(key) : old?.[1] ? [old[1], null] : null;
    g.properties = { r, ...(p ? { w: entry(key || 'after:' + after, [p]) } : {}) };
  }
  // A river through a dated lake shows when the lake does not: before a dam
  // and after it is gone, or once a historic lake has shrunk.
  // A canal shows from the day it opened.
  for (const g of topo.objects.rivers.geometries) {
    const { name, r, in: lake } = g.properties;
    const p = lake != null ? dated.get(lake) : null;
    const canal = spec.canals?.[name];
    if (canal) used.add('canals:' + name);
    const periods = canal ? [period(canal)] : p && [...(p[0] ? [[null, p[0]]] : []), ...(p[1] ? [[p[1], null]] : [])];
    g.properties = { name, r, ...(periods ? { w: entry(canal ? 'canal:' + name : 'river:' + lake, periods) } : {}) };
  }
  for (const n of natural) if (!used.has('natural:' + n)) err(`water.yaml: no reservoir named ${n} on the map`);
  const what = { reservoirs: 'reservoir', historic: 'historic lake', canals: 'canal' };
  for (const k of Object.keys(what)) for (const n of Object.keys(spec[k] || {})) if (!used.has(`${k}:${n}`)) err(`water.yaml: no ${what[k]} named ${n} on the map`);
  return water;
}

// ---------------------------------------------------------------- countries
/**
 * For each country code in the catalogue: its world region and a view
 * [lon, lat, w, h] of its main territory, for the country filter. Far-off
 * islands and territories stay out of the view: starting from the largest
 * atom, atoms are gathered while they lie near what has been gathered.
 */
async function buildCountries(topo, codes, store) {
  const table = await readJSON(join(CONTENT, 'borders/countries.json'));
  const atomList = store.atoms;
  const isoOf = new Map(atomList.map((a) => [a.id, table[a.country]?.[0] || null]));
  // A code's region is that of its territory with the most atoms (France's
  // is Europe's, not Clipperton's).
  const atomCount = {};
  for (const a of atomList) atomCount[a.country] = (atomCount[a.country] || 0) + 1;
  const region = {}, best = {};
  for (const [a3, [iso, r]] of Object.entries(table)) {
    if (!iso || !r || (best[iso] ?? -1) >= (atomCount[a3] || 0)) continue;
    region[iso] = r; best[iso] = atomCount[a3] || 0;
  }
  const byIso = new Map();
  for (const g of topo.objects.atoms.geometries) {
    const iso = isoOf.get(g.properties.id);
    if (iso && codes.has(iso)) (byIso.get(iso) || byIso.set(iso, []).get(iso)).push(g);
  }
  const out = {};
  for (const iso of [...codes].sort()) {
    if (!region[iso]) { warn(`country ${iso}: not in content/borders/countries.json, so not in a region`); continue; }
    const geoms = byIso.get(iso) || [];
    if (!geoms.length) { out[iso] = [region[iso]]; continue; }
    const atoms = geoms.map((g) => {
      const f = feature(topo, g);
      const pts = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).flat(2);
      let area = geoArea(f);
      if (area > 2 * Math.PI) area = 4 * Math.PI - area; // ring order
      return { pts, area };
    });
    atoms.sort((a, b) => b.area - a.area);
    const bboxIn = (pr, list) => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const ll of list) { const [x, y] = pr.project(ll); if (!Number.isFinite(x) || !Number.isFinite(y)) continue; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      return [x0, y0, x1, y1];
    };
    const pr0 = localProjection(sphericalCenter(atoms[0].pts));
    for (const a of atoms) a.box = bboxIn(pr0, a.pts);
    // Group the atoms into clusters of nearby land, largest atoms first, and
    // keep the cluster with the most land (metropolitan France, not Guiana).
    const taken = new Set();
    let main = null;
    for (const seed of atoms) {
      if (taken.has(seed) || !Number.isFinite(seed.box[0])) continue;
      let box = seed.box.slice(), area = seed.area;
      const members = [seed];
      taken.add(seed);
      for (let grew = true; grew;) {
        grew = false;
        const reach = Math.max(400, 0.35 * Math.hypot(box[2] - box[0], box[3] - box[1]));
        for (const a of atoms) {
          if (taken.has(a) || !Number.isFinite(a.box[0])) continue;
          const gap = Math.hypot(Math.max(0, a.box[0] - box[2], box[0] - a.box[2]), Math.max(0, a.box[1] - box[3], box[1] - a.box[3]));
          if (gap > reach) continue;
          taken.add(a); members.push(a); area += a.area; grew = true;
          box = [Math.min(box[0], a.box[0]), Math.min(box[1], a.box[1]), Math.max(box[2], a.box[2]), Math.max(box[3], a.box[3])];
        }
      }
      if (!main || area > main.area) main = { box, area, members };
    }
    const { box, members: chosen } = main;
    // Measure again around the middle of what was gathered.
    const pr = localProjection(pr0.unproject([(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]));
    const [x0, y0, x1, y1] = bboxIn(pr, chosen.flatMap((a) => a.pts));
    const w = Math.max(x1 - x0, 300) * 1.15, h = Math.max(y1 - y0, 300) * 1.15;
    out[iso] = [region[iso], ...pr.boxView([(x0 + x1) / 2 - w / 2, (y0 + y1) / 2 - h / 2, w, h])];
  }
  return out;
}

// ---------------------------------------------------------------- wars
const r1 = (v) => Math.round(v * 10) / 10;
const r4 = (v) => Math.round(v * 1e4) / 1e4;
const r3 = (v) => Math.round(v * 1e3) / 1e3;
/** Points along a cubic Bézier in km, about one per 10 km (p0 itself excluded). */
function sampleCubic(p0, c1, c2, p1, out) {
  const len = Math.hypot(c1[0] - p0[0], c1[1] - p0[1]) + Math.hypot(c2[0] - c1[0], c2[1] - c1[1]) + Math.hypot(p1[0] - c2[0], p1[1] - c2[1]);
  const n = Math.max(4, Math.min(64, Math.ceil(len / 10)));
  for (let i = 1; i <= n; i++) {
    const t = i / n, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    out.push([a * p0[0] + b * c1[0] + c * c2[0] + d * p1[0], a * p0[1] + b * c1[1] + c * c2[1] + d * p1[1]]);
  }
}
/** Straight segments in km, split about every `step` km. */
function densify(pts, step = 20) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 1; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
}
/** A Catmull–Rom spline through points in km, as a dense polyline. */
function catmullRom(pts) {
  if (pts.length === 2) return densify(pts, 10);
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    sampleCubic(p1, c1, c2, p2, out);
  }
  return out;
}
function pathPoint(pts, t) {
  let L = 0; const seg = [];
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(l); L += l; }
  let goal = L * t;
  for (let i = 1; i < pts.length; i++) {
    if (goal <= seg[i - 1]) { const k = seg[i - 1] ? goal / seg[i - 1] : 0; return { p: [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k], dir: [pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]] }; }
    goal -= seg[i - 1];
  }
  return { p: pts[pts.length - 1], dir: [1, 0] };
}

function validLonLat(ll, where) {
  if (!Array.isArray(ll) || ll.length !== 2 || !ll.every(Number.isFinite) || Math.abs(ll[0]) > 180 || Math.abs(ll[1]) > 90) { err(`${where}: bad lonlat ${JSON.stringify(ll)}`); return false; }
  return true;
}

// Links in content end up in href attributes on the live site. Text is escaped,
// but a `javascript:` or `data:` URL would still run when clicked, so only web
// links (and, for step links, links inside the site) are allowed.
function validLink(u, where, internal = false) {
  const ok = typeof u === 'string' && (/^https?:\/\/[^\s"<>]+$/.test(u) || (internal && /^#\/[^\s"<>]*$/.test(u)));
  if (!ok) err(`${where}: link must be a web link (https://…)${internal ? ' or a link inside the site (#/…)' : ''}, got ${JSON.stringify(u)}`);
}

/** Check a list of sources (title, optional web link). */
function validSources(sources, where) {
  if (!sources?.length) err(`${where}: no sources`);
  (sources || []).forEach((s, i) => {
    if (!s?.title) err(`${where}: source ${i + 1} has no title`);
    if (s?.url !== undefined) validLink(s.url, `${where}: source ${i + 1}`);
  });
}

// ---------------------------------------------------------------- commanders
/**
 * The commanders whose campaigns a reader can follow (content/commanders/),
 * checked, in order of birth: { id, name, born, died, summary, notes, sources,
 * tripSteps: their trips as written (buildTrips makes them ready) }.
 */
async function buildCommanders() {
  const list = [];
  for (const f of await listFiles(join(CONTENT, 'commanders'), '.yaml')) {
    const c = await readYAML(join(CONTENT, 'commanders', f)) || {};
    const where = `commander ${f}`;
    for (const k of ['id', 'name', 'born', 'died', 'summary']) if (c[k] === undefined) err(`${where}: missing ${k}`);
    if (c.id !== undefined && !/^[a-z0-9-]+$/.test(c.id)) err(`${where}: id must be lowercase letters, digits and hyphens`);
    if (c.id && f !== `${c.id}.yaml`) err(`${where}: file name does not match id ${c.id}`);
    for (const k of ['born', 'died']) if (c[k] !== undefined && !dateKey(c[k])) err(`${where}: bad ${k} ${c[k]}`);
    for (const [k, v] of [['name', c.name], ['summary', c.summary], ...(c.notes || []).map((n, i) => [`note ${i + 1}`, n])]) if (isObj(v)) err(`${where}: ${k} ${NOT_TEXT}`);
    validSources(c.sources, where);
    if (c.trails !== undefined || c.trail !== undefined) err(`${where}: trails were removed; a trip has a journey`);
    if (c.trips !== undefined && !Array.isArray(c.trips)) err(`${where}: trips must be a list of steps`);
    list.push({ id: c.id, name: c.name, born: String(c.born), died: String(c.died), summary: c.summary || '', notes: c.notes || [], sources: c.sources || [], tripSteps: Array.isArray(c.trips) ? c.trips : [] });
  }
  const ids = new Set();
  for (const c of list) { if (ids.has(c.id)) err(`commander ${c.id}: duplicate id`); ids.add(c.id); }
  return list.sort((a, b) => (dateKey(a.born) < dateKey(b.born) ? -1 : 1));
}

/**
 * A commander's trips, checked and made ready like war steps (buildStep): a
 * trip has no sides, and its journey, the way the commander went, is a list
 * of legs by land, sea or river, each a smooth curve ({ by, line: [[lon,
 * lat], …] }, tools/journey.mjs) that its view takes in when it has none of
 * its own. A voyage over land or a march over the sea is warned about.
 */
function buildTrips(c, ctx) {
  const where = `commander ${c.id}.yaml`;
  const born = dateKey(c.born), died = dateKey(c.died);
  return c.tripSteps.map((s, i) => {
    const sw = `${where} trip ${s?.title || i + 1}`;
    for (const k of ['countries', 'commanders', 'side_names', 'move_names']) if (s?.[k] !== undefined) err(`${sw}: a trip has no ${k}`);
    if (s?.sources !== undefined) err(`${sw}: a trip has no sources of its own; list them in the commander's sources`);
    const legs = [];
    if (!Array.isArray(s?.journey) || !s.journey.length) err(`${sw}: needs a journey, a list of legs { by, via }`);
    else {
      // Each leg goes on from where the one before it ended.
      let end = null;
      s.journey.forEach((leg, k) => {
        const lw = `${sw} journey leg ${k + 1}`;
        if (!Object.hasOwn(JOURNEY_BY, leg?.by)) err(`${lw}: by must be one of ${Object.keys(JOURNEY_BY).join(', ')}`);
        const via = Array.isArray(leg?.via) ? leg.via : [];
        if (via.length < (end ? 1 : 2)) { err(`${lw}: needs ${end ? 'at least one [lon, lat] point' : 'at least two [lon, lat] points'} in via`); return; }
        if (!via.map((p) => validLonLat(p, lw)).every(Boolean)) return;
        const points = [...(end ? [end] : []), ...via];
        end = via.at(-1);
        for (const ll of wrongGround(points, leg.by, ctx.onLand)) warn(`${lw}: by ${leg.by}, its line runs over ${leg.by === 'land' ? 'the sea' : 'land'} near [${ll.map((v) => v.toFixed(2)).join(', ')}]`);
        // At least about 60 points to a leg, so that a short one is as smooth as a long one.
        const length = points.slice(1).reduce((sum, p, j) => sum + Math.hypot(p[0] - points[j][0], p[1] - points[j][1]), 0) * (Math.PI / 180);
        legs.push({ by: leg.by, line: smoothLine(points, Math.min(0.004, Math.max(length / 60, 0.0003))).map((p) => p.map(r3)), points });
      });
    }
    const step = buildStep(s || {}, sw, { sideIds: new Set(['none']), ctx, frame: legs.flatMap((l) => l.points) });
    if (step.when && ((born && step.when < born) || (died && step.when > endOfKey(died)))) err(`${sw}: dated outside the commander's life`);
    return { ...step, journey: legs.map(({ by, line }) => ({ by, line })) };
  });
}

/**
 * The sort date a step's shown date gives when it has no `when`: the year of
 * a date before 1 written as content writes dates ("c. -2300" -> "-2300",
 * "-44-03-15" -> "-44"); in a date that says BCE, the first year that runs on to "BCE"
 * or to a dash ("490–479 BCE" -> "-490", "14 March 44 BCE" -> "-44"); else
 * its first four-digit year ("1676–1677" -> "1676"); undefined if there is none.
 */
export function sortYear(date) {
  const text = String(date ?? '');
  // A date written as content writes one ("c. -2300", "-44-03-15"): its year.
  if (/^(?:c\. )?-/.test(text) && dateKey(text)) return String(yearOfKey(dateKey(text)));
  const bce = /BCE/.test(text) && text.match(/(\d{1,4})\s*(?:BCE|[–-])/);
  return bce ? '-' + bce[1] : (text.match(/\d{4}/) || [])[0];
}

/**
 * A step, checked and made ready for the site: a war's step, or a commander's
 * trip (CONTENT_GUIDE.md, "Wars" and "Commanders"). `sw` names it in messages;
 * `tier` and `start` are its war's (a trip has neither); `sideIds` the side
 * ids its markers, arrows and areas may name; `ctx` the build context.
 * `commanderTags(list, at)` checks a war step's commander tags; a trip has
 * none. `frame` are more [lon, lat] points the view takes in when the step
 * has none of its own.
 */
function buildStep(s, sw, { tier, start, sideIds, ctx, commanderTags = null, frame = [] }) {
  // Curves and the view are worked out in kilometres around the step's own
  // centre (its view centre, or the middle of everything it shows), where
  // the projection is true, then turned back into [lon, lat].
  const isLL = (ll) => Array.isArray(ll) && ll.length === 2 && ll.every(Number.isFinite);
  const stepPoints = [
    ...(s.markers || []).map((m) => m.lonlat),
    ...(s.arrows || []).flatMap((a) => [...(a.via || []), ...(a.bezier || []), a.label_at]),
    ...(s.areas || []).flatMap((ar) => [...(ar.polygon || []), ...(ar.polygons || []).flat(), ...(ar.line || []), ...(ar.lines || []).flat(),
      ...(ar.atoms || []).flatMap((id) => { const r = ctx.store.ref(id); return !r ? [] : (r.named ? [r.named] : r.ids).map((x) => ctx.store.atom(x).ll); })]),
    ...(Array.isArray(s.view) ? s.view : []),
    ...frame,
  ].filter(isLL);
  const { project, unproject, boxView } = localProjection(isLL(s.view?.center) ? s.view.center : sphericalCenter(stepPoints) || CENTER);
  /** km -> [lon, lat], to about 10 m. */
  const toLL = (xy) => unproject(xy).map(r4);
  if (!s.title) err(`${sw}: missing title`);
  if (!s.body?.length && tier !== 'C') err(`${sw}: missing body`);
  (s.body || []).forEach((b, k) => { if (typeof b !== 'string') err(`${sw}: body paragraph ${k + 1} ${NOT_TEXT}`); });
  // A fact is [label, value]; an unquoted label with a comma ("75,000") splits into more items.
  (s.facts || []).forEach((f, k) => { if (!Array.isArray(f) || f.length !== 2) err(`${sw}: fact ${k + 1} is not [label, value] (quote labels that contain a comma)`); });
  for (const v of [s.title, s.date, ...(s.facts || []).flat(), ...(s.markers || []).flatMap((m) => [m.name, m.text, m.date])]) if (isObj(v)) err(`${sw}: "${Object.keys(v)[0]}…" ${NOT_TEXT}`);
  if (s.link) validLink(s.link.href, `${sw} link`, true);
  const bkey = dateKey(s.borders ?? s.date);
  if (!bkey) err(`${sw}: bad date/borders ${s.borders ?? s.date}`);
  const pts = [];
  const markers = (s.markers || []).map((m, mi) => {
    const mw = `${sw} marker ${m.name || mi + 1}`;
    if (!MARKER_KINDS.includes(m.kind)) err(`${mw}: unknown kind ${m.kind}`);
    if (!sideIds.has(m.side || 'none')) err(`${mw}: unknown side ${m.side}`);
    validLonLat(m.lonlat, mw);
    pts.push(project(m.lonlat || [0, 0]));
    return { kind: m.kind, side: m.side || 'none', name: m.name, date: m.date || '', text: m.text || '', ll: (m.lonlat || [0, 0]).map(r4), lp: m.lp || 'r' };
  });
  const arrowPhases = new Set();
  const hasArrowPhases = s.arrows?.some((a) => a.phase !== undefined);
  const arrows = (s.arrows || []).map((a, ai) => {
    const aw = `${sw} arrow ${ai + 1}`;
    if (!sideIds.has(a.side || 'none')) err(`${aw}: unknown side ${a.side}`);
    if (hasArrowPhases) {
      if (!Number.isSafeInteger(a.phase) || a.phase < 1) err(`${aw}: phase must be a positive integer on every arrow in a phased step`);
      else arrowPhases.add(a.phase);
    }
    // The curve is drawn in km, as before the globe, and kept as a polyline:
    // the head points along its last segment, which is the curve's tangent.
    let line, poly;
    if (a.bezier) {
      const P = a.bezier.map((ll) => (validLonLat(ll, aw), project(ll)));
      if ((P.length - 1) % 3) err(`${aw}: bezier needs 1 + 3n points`);
      line = [P[0]];
      for (let k = 0; k < ((P.length - 1) / 3 | 0); k++) sampleCubic(P[3 * k], P[1 + 3 * k], P[2 + 3 * k], P[3 + 3 * k], line);
      poly = P.filter((_, k) => k % 3 === 0);
    } else {
      const P = (a.via || []).map((ll) => (validLonLat(ll, aw), project(ll)));
      if (P.length < 2) { err(`${aw}: needs at least two points in via`); return null; }
      line = catmullRom(P);
      poly = P;
    }
    pts.push(...poly);
    let lxy = null;
    if (a.label) {
      if (a.label_at) { validLonLat(a.label_at, aw); lxy = project(a.label_at); }
      else { const { p, dir } = pathPoint(poly, 0.5); const n = Math.hypot(dir[0], dir[1]) || 1; lxy = [p[0], p[1]]; lxy.auto = [-dir[1] / n, dir[0] / n]; }
    }
    return { side: a.side || 'none', phase: a.phase, line: line.map(toLL), label: a.label || null, lxy, auto: lxy?.auto || null };
  }).filter(Boolean);
  if ([...arrowPhases].some((phase) => phase > arrowPhases.size)) err(`${sw}: arrow phases must be consecutive starting at 1`);
  const areas = (s.areas || []).map((ar, ai) => {
    const aw = `${sw} area ${ai + 1}`;
    if (!Object.hasOwn(AREA_STYLES, ar.style)) err(`${aw}: unknown style ${ar.style}`);
    if (ar.side && !sideIds.has(ar.side)) err(`${aw}: unknown side ${ar.side}`);
    const atoms = [...new Set((ar.atoms || []).flatMap((id) => ctx.borders.expand(id, aw)))];
    for (const i of atoms) { const m = ctx.borders.meta.get(ctx.borders.order[i]); if (m) pts.push(project(m.ll)); }
    // Free-form shapes, for lines and zones that do not follow atoms (fronts,
    // occupation zones): polygon (one ring), polygons (several), line(s) (open).
    const ring = (r, what) => {
      if (!Array.isArray(r) || r.length < 2) { err(`${aw}: ${what} needs at least two [lon, lat] points`); return []; }
      return r.map((ll) => { validLonLat(ll, aw); const xy = project(ll); pts.push(xy); return xy; });
    };
    // Edges are straight in km, as they were drawn, so long ones are split
    // into short pieces before going back to [lon, lat].
    const rings = [...(ar.polygon ? [ar.polygon] : []), ...(ar.polygons || [])].map((r) => ring(r, 'polygon')).filter((r) => r.length >= 3)
      .map((r) => densify([...r, r[0]]).map(toLL));
    const lines = [...(ar.line ? [ar.line] : []), ...(ar.lines || [])].map((r) => ring(r, 'line')).filter((r) => r.length >= 2)
      .map((r) => densify(r).map(toLL));
    if (!atoms.length && !rings.length && !lines.length) err(`${aw}: needs atoms, polygon(s) or line(s)`);
    if (ar.style === 'front' && !lines.length) err(`${aw}: a front needs line or lines`);
    return { style: ar.style, side: ar.side || null, label: ar.label || null, atoms, ...(rings.length ? { rings } : {}), ...(lines.length ? { lines } : {}) };
  });
  for (const ll of frame) if (isLL(ll)) pts.push(project(ll));
  // View box (tools/step-view.mjs)
  let view = stepView(s.view, pts, markers, project);
  if (view) view = view.map(r1);
  for (const a of arrows) if (a.auto && view) { const off = Math.max(view[2], view[3]) * 0.025; a.lxy = [r1(a.lxy[0] + a.auto[0] * off), r1(a.lxy[1] + a.auto[1] * off)]; }
  for (const a of arrows) { if (a.lxy) a.lab = toLL(a.lxy); delete a.lxy; delete a.auto; }
  if (view) view = boxView(view);
  const when = dateKey(s.when ?? sortYear(s.date) ?? start);
  if (!when) err(`${sw}: cannot work out a sort date (add when:)`);
  const stepCommanders = commanderTags ? commanderTags(s.commanders, sw) : null;
  if (s.trail_until !== undefined) err(`${sw}: trail_until was removed with the trails`);
  if (commanderTags && s.journey !== undefined) err(`${sw}: only a commander's trip has a journey`);
  return {
    title: s.title, date: String(s.date ?? ''), when, borders: bkey, ...(commanderTags ? { countries: s.countries || null } : {}),
    ...(stepCommanders ? { commanders: stepCommanders } : {}),
    body: s.body || [], facts: s.facts || [], link: s.link || null, view, markers, arrows, areas,
    sideNames: s.side_names || null, moveNames: s.move_names || null,
  };
}

/**
 * A war's outcome, told as its last step: how it ended and what each side
 * won and lost, on the map as it was after the peace, framed around the
 * whole war, with the land that changed hands between the sides.
 */
function buildOutcome(w, where, steps, opts) {
  const ow = `${where} outcome`, o = w.outcome;
  if (!isObj(o) || Array.isArray(o)) { err(`${ow}: must be a mapping`); return null; }
  if (w.end === undefined || w.end === 'ongoing') { err(`${ow}: only a war that has ended has an outcome`); return null; }
  const afterKey = outcomeKey(w), startKey = dateKey(w.start);
  if (!afterKey || !dateKey(w.end) || !startKey) return null;   // buildWar has said why
  if (o.when !== undefined) err(`${ow}: has no when (it comes after the war's last step)`);
  for (const k of ['arrows', 'areas']) if (o[k] !== undefined) err(`${ow}: has no ${k} (the land that changed hands is worked out from the borders)`);
  for (const k of ['commanders', 'journey']) if (o[k] !== undefined) err(`${ow}: has no ${k}`);
  const { ctx } = opts;
  if (o.land !== undefined && o.land !== false && o.land !== 'near') err(`${ow}: land is false, near or left out`);
  const takenFrom = o.taken_from, onlyNear = o.land === 'near', points = takenFrom === undefined && !onlyNear ? [] : warPoints(w);
  if (takenFrom !== undefined && (takenFrom === 'none' || !opts.sideIds.has(takenFrom))) err(`${ow}: taken_from ${takenFrom} is no side of the war`);
  else if (takenFrom !== undefined && o.land === false) err(`${ow}: has taken_from or land: false, not both`);
  const changes = o.land === false ? [] : landChanges(ctx.borders.timeline, sidesOf(w, (p) => ctx.pol.index.get(p)), startKey, afterKey, takenFrom,
    (a) => within(ctx.borders.meta.get(ctx.borders.order[a])?.ll, points), onlyNear)
    .map(({ from, to, ...c }) => ({ ...c, from: from < 0 ? -1 : ctx.renumber.get(from), to: ctx.renumber.get(to) }));
  const frame = [
    ...steps.flatMap((st) => [...st.markers.map((m) => m.ll), ...st.arrows.flatMap((a) => a.line)]),
    ...changes.flatMap((c) => c.atoms.map((i) => ctx.borders.meta.get(ctx.borders.order[i])?.ll)),
  ];
  const step = buildStep({ ...o, date: o.date ?? w.end, borders: o.borders ?? w.end }, ow, { ...opts, commanderTags: null, frame });
  // After the war's last step and the peace, for the lenses and the names;
  // before: the end of the year before the war, when the land's old owners are
  // named (as landChanges takes them, so a rename the war began with is left out).
  const when = [endOfKey(dateKey(w.end)), afterKey, ...steps.map((st) => st.when)].filter(Boolean).sort().at(-1);
  return { ...step, when, borders: afterKey, before: keyOfYear(addYears(yearOfKey(startKey), -1), '99-99'), countries: o.countries || null, outcome: true, changes };
}

function buildWar(w, file, ctx) {
  const where = `war ${file}`;
  for (const k of ['id', 'name', 'start', 'tier']) if (w[k] === undefined) err(`${where}: missing ${k}`);
  if (w.id && file !== `${w.id}.yaml` && !file.endsWith(`-${w.id}.yaml`)) warn(`${where}: file name does not match id ${w.id}`);
  if (!dateKey(w.start)) err(`${where}: bad start ${w.start}`);
  if (w.end !== undefined && w.end !== 'ongoing' && !dateKey(w.end)) err(`${where}: bad end ${w.end}`);
  if (!['A', 'B', 'C'].includes(w.tier)) err(`${where}: tier must be A, B or C`);
  if (w.tier !== 'C' && !w.steps?.length) err(`${where}: tier ${w.tier} needs steps (or make it tier C)`);
  if (w.tier === 'C' && !w.summary) err(`${where}: a tier C entry needs a summary`);
  validSources(w.sources, where);
  const sides = (w.sides || []).map((s, i) => {
    for (const p of s.polities || []) if (!ctx.pol.index.has(p)) err(`${where}: side ${s.id}: unknown polity ${p}`);
    const first = ctx.pol.list[ctx.pol.index.get((s.polities || [])[0])];
    const ink = s.ink || first?.ink || ['blue', 'red', 'purple', 'orange'][i % 4];
    if (!INKS.includes(ink)) err(`${where}: side ${s.id}: unknown ink ${ink}`);
    return { id: s.id, name: s.name, ink, polities: (s.polities || []).map((p) => ctx.renumber.get(ctx.pol.index.get(p))).filter((v) => v !== undefined), moves: s.moves || null, success: s.success || null };
  });
  const sideIds = new Set(sides.map((s) => s.id).concat('none'));
  const countries = new Set(w.countries || []);
  for (const s of w.sides || []) for (const p of s.polities || []) for (const c of ctx.pol.list[ctx.pol.index.get(p)]?.countries || []) if (!w.countries) countries.add(c);
  // Commanders: those named on the war, and those its steps are tagged with.
  const commanders = new Set();
  const commanderTags = (list, at) => {
    if (list === undefined) return null;
    if (!Array.isArray(list)) { err(`${at}: commanders must be a list`); return null; }
    for (const id of list) { if (!ctx.commanders.has(id)) err(`${at}: unknown commander ${id}`); commanders.add(id); }
    return list;
  };
  commanderTags(w.commanders, where);

  for (const [k, v] of [['name', w.name], ['summary', w.summary], ...(w.notes || []).map((n, i) => [`note ${i + 1}`, n])]) if (isObj(v)) err(`${where}: ${k} ${NOT_TEXT}`);
  const steps = (w.steps || []).map((s, si) => buildStep(s, `${where} step ${si + 1}`, { tier: w.tier, start: w.start, sideIds, ctx, commanderTags }));
  if (w.outcome !== undefined && !steps.length) err(`${where}: only a war with steps has an outcome`);
  else if (w.outcome !== undefined) { const o = buildOutcome(w, where, steps, { tier: w.tier, start: w.start, sideIds, ctx }); if (o) steps.push(o); }
  // A step tagged with a country puts the war in that country's view.
  for (const st of steps) for (const c of st.countries || []) countries.add(c);
  // Which ends of the war are approximate ("c. -2334"): 's', 'e' or 'se'.
  const approximate = (isApproximate(w.start) ? 's' : '') + (w.end !== 'ongoing' && isApproximate(w.end) ? 'e' : '');
  return {
    war: { id: w.id, name: w.name, start: String(w.start), end: w.end !== undefined ? String(w.end) : null, tier: w.tier, summary: w.summary || '', sides, notes: w.notes || [], sources: w.sources || [], steps },
    // What the site needs at once (the timeline, the lists, routing) …
    core: { id: w.id, name: w.name, sk: dateKey(w.start), ek: dateKey(w.end === 'ongoing' ? '9999' : w.end ?? w.start), tier: w.tier, countries: [...countries].sort(), n: steps.length, ...(commanders.size ? { cm: [...commanders].sort() } : {}), ...(w.end === 'ongoing' ? { end: 'ongoing' } : {}), ...(approximate ? { ca: approximate } : {}) },
    // … and what it loads per century when a list, search or country view needs it.
    detail: { summary: w.summary || '', steps: steps.map((s) => ({ t: s.title, d: s.date, c: s.countries, w: s.when, ...(s.commanders ? { m: s.commanders } : {}) })), ...(steps.length ? {} : { sources: w.sources || [] }) },
  };
}

// Bucket files are cut to stay under these sizes (raw JSON, in the largest
// language), so a visit that needs one date loads little.
const CATALOGUE_FILE_LIMIT = 64e3;
const BORDERS_FILE_LIMIT = 80e3;
const textSize = (value) => JSON.stringify(value).length;

// ---------------------------------------------------------------- main
// `--check`: validate only, write nothing (safe to run alongside a dev build).
// A full build writes to a temporary folder and replaces dist/ only when it
// succeeds, so a failed build leaves the served site as it was.
let CHECK = false;
const FIRST_LOAD_BUDGET = 1.2e6;
const OUT = join(ROOT, '.dist-tmp');
const emit = (f, data) => (CHECK ? null : writeFile(join(OUT, f), data));

/**
 * Validate the content and, unless `check`, build dist/ (only when there are
 * no errors). `dev` reuses the last data when nothing it depends on changed
 * (tools/dev-build.mjs); `quiet` prints nothing. Returns { errors, warnings,
 * translations: the compiled locales (tools/locales.mjs), or null when reused }.
 */

/**
 * content/battles.yaml: battles told on their own sites (CONTENT_GUIDE "Battles"),
 * by war id. Each opens from its step in a full-screen overlay.
 */
async function readBattles() {
  let list;
  try { list = await readYAML(join(CONTENT, 'battles.yaml')); } catch (e) { if (e.code === 'ENOENT') return new Map(); throw e; }
  const byWar = new Map(), ids = new Set();
  for (const b of list || []) {
    const where = `battles.yaml: ${b?.id ?? '?'}`;
    if (!b?.id || !/^[a-z0-9-]+$/.test(b.id)) { err(`${where}: needs an id of lower-case letters, digits and hyphens`); continue; }
    if (ids.has(b.id)) err(`${where}: duplicate id`);
    ids.add(b.id);
    if (!b.name || !b.war || !Number.isInteger(b.step) || b.step < 1) { err(`${where}: needs name, war and a step number`); continue; }
    const url = b.url ?? `https://matsakelarsson.github.io/waw-battle-${b.id}/`;
    if (!/^https:\/\/[^\s"'<>]+\/$/.test(url)) err(`${where}: url must be https and end in /`);
    for (const k of Object.keys(b)) if (!['id', 'name', 'war', 'step', 'url'].includes(k)) err(`${where}: unknown key ${k}`);
    if (!byWar.has(b.war)) byWar.set(b.war, []);
    byWar.get(b.war).push({ id: b.id, name: b.name, war: b.war, step: b.step, url });
  }
  return byWar;
}

// The battle sites (waw-battle-<id>, see content/battles.yaml) load these from
// world-at-war's Pages site, so they share one look and one dial. Each comes
// from its single source in site/; tokens.css is the colour and font tokens at
// the top of style.css. The folder is a public contract: a change that would
// break a battle site goes into a new v2/ beside v1/.
const SHARED = ['dial.js', 'colors.js', 'move-marks.js'];
async function emitShared() {
  const dir = join(OUT, 'shared/v1');
  await mkdir(dir, { recursive: true });
  for (const f of SHARED) await cp(join(ROOT, 'site', f), join(dir, f));
  const css = await readFile(join(ROOT, 'site/style.css'), 'utf8');
  const end = css.indexOf('\n* {');
  if (end < 0) throw new Error('site/style.css: the tokens must come before the "* {" rule');
  await writeFile(join(dir, 'tokens.css'), '/* World at War colour and font tokens, from site/style.css. */\n' + css.slice(0, end + 1));
}

export async function build({ check = false, dev = false, quiet = false } = {}) {
  CHECK = check;
  errors.length = 0; warnings.length = 0;
  const log = quiet ? () => {} : (...a) => console.log(...a);
  const preview = dev && !CHECK
    ? await (await import('./dev-build.mjs')).previewCache() : null;
  if (preview?.reuseData) {
    log('Reusing validated map data for local preview.');
    return { errors: [], warnings: [], translations: null };
  }
  if (!CHECK) {
    await rm(OUT, { recursive: true, force: true });
    await mkdir(join(OUT, 'data/wars'), { recursive: true });
    await mkdir(join(OUT, 'data/catalogue'), { recursive: true });
    await mkdir(join(OUT, 'data/borders'), { recursive: true });
    await mkdir(join(OUT, 'data/commanders'), { recursive: true });
    await cp(join(ROOT, 'site'), OUT, { recursive: true });
    await emitShared();
  }

  const topoText = await readFile(join(ROOT, 'site-data/atoms.topo.json'), 'utf8');
  const topo = JSON.parse(topoText);
  const store = await openContent();
  const pol = await buildPolities(store);
  const peoples = await buildPeoples(pol);
  const treatyLines = await buildTreatyLines(pol);
  const borders = await buildBorders(pol, topo, store);
  const labels = await buildLabels(pol, borders, topo);
  // The site needs only the polities it can draw: owners in the border
  // timeline and the states of capitals. War sides also name armies, rebels
  // and coalitions that never hold land on the base map; the site never shows
  // those (legends list a side's polities only where they are on the map), so
  // they stay out of borders.json and the language indexes, which keeps the
  // first load from growing with every wave's war actors (ROADMAP.md).
  const onMap = borders.timeline.holders();
  for (const c of labels.capitals) if (c.owner >= 0) onMap.add(c.owner);
  for (const p of peoples) if (pol.index.has(p.id) && onMap.has(pol.index.get(p.id))) err(`people ${p.id}: shares its id with a polity that holds land on the map`);
  const shipped = pol.list.map((_, i) => i).filter((i) => onMap.has(i));
  const renumber = new Map(shipped.map((old, i) => [old, i]));
  const shipIndex = (v) => (v < 0 ? v : renumber.get(v));
  for (const c of labels.capitals) c.owner = shipIndex(c.owner);

  const locales = await loadLocales(err);
  const commanders = await buildCommanders();
  const commanderIds = new Set(commanders.map((c) => c.id));
  const battles = await readBattles();
  const battleSteps = new Set();
  if (!CHECK) await prepareLocaleOutput(locales, OUT);
  const wars = [];
  const catalogue = [];
  const warSources = new Map(); // what each war has to translate (tools/locales.mjs)
  const seen = new Set();
  const files = await listFiles(join(CONTENT, 'wars'), '.yaml');
  for (let start = 0; start < files.length; start += 16) {
    const batch = files.slice(start, start + 16);
    const entries = await Promise.all(batch.map(f => readYAML(join(CONTENT, 'wars', f))));
    const outputs = entries.map((w, i) => {
      const f = batch[i];
      if (seen.has(w.id)) err(`war ${f}: duplicate id ${w.id}`);
      seen.add(w.id);
      const { war, core, detail } = buildWar(w, f, { pol, borders, renumber, store, commanders: commanderIds });
      for (const b of battles.get(war.id) || []) {
        const step = war.steps[b.step - 1];
        if (!step) { err(`battles.yaml: ${b.id}: ${war.id} has no step ${b.step}`); continue; }
        if (step.battle) err(`battles.yaml: ${b.id}: step ${b.step} of ${war.id} already has a battle`);
        step.battle = { id: b.id, name: b.name, url: b.url };
        battleSteps.add(b.id);
      }
      wars.push(core);
      catalogue.push({ id: core.id, sk: core.sk || BEFORE_ALL, detail });
      if (!warSources.has(war.id)) warSources.set(war.id, { ...warStrings(war), entry: { name: core.name, detail } });
      return war;
    });
    await Promise.all(outputs.map((war) => emit(`data/wars/${war.id}.json`, JSON.stringify(war))));
  }
  for (const list of battles.values()) for (const b of list) if (!battleSteps.has(b.id)) err(`battles.yaml: ${b.id}: no war ${b.war}`);
  wars.sort((a, b) => (a.sk < b.sk ? -1 : a.sk > b.sk ? 1 : a.name.localeCompare(b.name)));
  const taggedSteps = new Map();
  for (const { detail } of catalogue) for (const s of detail.steps) for (const id of s.m || []) taggedSteps.set(id, (taggedSteps.get(id) || 0) + 1);
  for (const c of commanders) if (!taggedSteps.has(c.id)) err(`commander ${c.id}: no war step is tagged with this commander`);
  const onLand = landTest(topo);
  for (const c of commanders) c.trips = buildTrips(c, { pol, borders, renumber, store, onLand });

  // The border timeline is split by century: borders.json has every change's
  // date, and data/borders/<century>.json the changes themselves (atom index,
  // polity index pairs) and their notes, after a full snapshot of the owners
  // before the century's first change. The site loads the century it shows.
  const shippedTimeline = borders.timeline.renumbered(renumber, shipped.map((i) => pol.list[i]));
  const timeline = shippedTimeline.entries();
  const bordersOut = {
    home: boxView([FRAME.x0, FRAME.y0, FRAME.x1 - FRAME.x0, FRAME.y1 - FRAME.y0]),
    // site/relief.webp: a longitude/latitude raster of the world,
    // [west, north, east, south] in degrees (tools/build-relief.py).
    relief: { bounds: [-180, 84, 180, -56] },
    polities: shipped.map((i) => pol.list[i]).map((p) => {
      const hints = p.label ? (Array.isArray(p.label[0]) ? p.label : [p.label]) : [];
      const names = (p.names || []).map(([until, n]) => [dateKey(until), n]);
      for (const [k] of names) if (!k) err(`polity ${p.id}: bad date in names`);
      // The site builds its colour variables from `color` (site/colors.js).
      return { id: p.id, name: p.name, color: p.color.toLowerCase(), ink: p.ink || null, countries: p.countries || [], auto: !!p.auto, ...(hints.length ? { hints: hints.map((h) => h.map(r4)) } : {}), ...(names.length ? { names } : {}) };
    }),
    keys: shippedTimeline.keys,
    // Country code -> [region, lon, lat, w, h] (only the region when the
    // country has no atoms of its own), for the country filter.
    countries: await buildCountries(topo, new Set(wars.flatMap((w) => w.countries)), store),
    // The commander filter: born and died as keys; the rest comes with data/commanders/<id>.json.
    // n: how many trips they have, for the length of their lens before their file loads.
    commanders: commanders.map((c) => ({ id: c.id, name: c.name, b: dateKey(c.born), d: dateKey(c.died), ...(c.trips.length ? { n: c.trips.length } : {}) })),
  };
  // Translations, checked against what the site shows. Translated border
  // notes and catalogue details are needed to size the buckets. A key for a
  // polity that is never on the map (a war actor) is not stale, but the
  // indexes keep only the names of polities on the map.
  const politiesOut = (list) => list.map((p) => ({ name: p.name, names: (p.names || []).map(([until, n]) => [dateKey(until), n]) }));
  const { polities: known } = mapStrings({ polities: politiesOut(pol.list) }, { labels: [] });
  const translated = compileTranslations(locales, {
    map: mapStrings({ polities: politiesOut(shipped.map((i) => pol.list[i])), timeline, peoples, lines: treatyLines, commanders }, labels),
    known: { polities: known }, wars: warSources,
  });
  for (const p of translated.problems) err(p);
  const translations = translated.locales;
  const shippedNames = new Set(bordersOut.polities.flatMap((p) => [p.name, ...(p.names || []).map(([, n]) => n)]));
  // Buckets are sized by their largest language, so each language's copy of a
  // file stays under the limit.
  const largestNote = (s) => Math.max(textSize(s ?? null), ...translations.map(({ notes }) => textSize(notes.get(s) ?? s ?? null)));
  const borderStarts = bucketStarts(
    timeline.map((t) => ({ year: keyYearPart(t.k), size: textSize({ d: t.d, c: t.c }) + largestNote(t.s) })),
    BORDERS_FILE_LIMIT, textSize(new Array(borders.order.length).fill(pol.list.length)));
  catalogue.sort((a, b) => (a.sk < b.sk ? -1 : a.sk > b.sk ? 1 : a.id.localeCompare(b.id)));
  const catalogueStarts = bucketStarts(catalogue.map(({ id, sk, detail }) => ({
    year: keyYearPart(sk),
    size: id.length + Math.max(textSize(detail), ...translations.map(({ details }) => (details.has(id) ? textSize(details.get(id)) : 0))),
  })), CATALOGUE_FILE_LIMIT);
  bordersOut.buckets = { borders: borderStarts, catalogue: catalogueStarts };

  const borderChunks = shippedTimeline.buckets(borderStarts);
  const commanderFiles = commanders.map(({ id, name, summary, notes, sources, trips }) => ({ id, name, summary, notes, sources, trips }));
  const catalogueFiles = new Map();
  for (const { id, sk, detail } of catalogue) {
    const bucket = bucketOf(catalogueStarts, sk);
    if (!catalogueFiles.has(bucket)) catalogueFiles.set(bucket, []);
    catalogueFiles.get(bucket).push([id, detail]);
  }
  for (const entries of catalogueFiles.values()) entries.sort(([a], [b]) => a.localeCompare(b));
  for (const [file, text] of localeFiles(translations, { borderChunks, catalogueFiles, peoples, lines: treatyLines, commanders: commanderFiles, shippedNames })) await emit(file, text);
  // The first visit loads the core atoms; the rest of the world comes right
  // after the first render (site/topology.js). An atom is in the core when
  // its interior point is inside DATA_CLIP, where build-geo keeps full detail.
  const inCore = ({ xy: [x, y] }) => x >= DATA_CLIP.x0 && x <= DATA_CLIP.x1 && y >= DATA_CLIP.y0 && y <= DATA_CLIP.y1;
  // Water that shows only when zoomed in past the home view comes with them (site/globe.js).
  const { first: topoFirst, far: topoFar } = splitTopology(topo, (id) => !inCore(store.atom(id)), (g) => waterTier(g.properties.r) >= 2);
  await emit('data/atoms.topo.json', JSON.stringify(topoFirst));
  await emit('data/atoms-far.json', JSON.stringify(topoFar));
  await emit('data/borders.json', JSON.stringify(bordersOut));
  for (const [bucket, chunk] of borderChunks) await emit(`data/borders/${bucket}.json`, JSON.stringify(chunk));
  await emit('data/wars.json', JSON.stringify(wars));
  for (const [bucket, entries] of catalogueFiles) await emit(`data/catalogue/${bucket}.json`, JSON.stringify(Object.fromEntries(entries)));
  await emit('data/labels.json', JSON.stringify(labels));
  // Heat marks load after the first render, like the far atoms.
  await emit('data/peoples.json', JSON.stringify({ peoples, lines: treatyLines }));
  // A commander's summary, sources and trips load when the reader picks them.
  for (const c of commanderFiles) await emit(`data/commanders/${c.id}.json`, JSON.stringify(c));

  for (const p of checkPreloads(await readFile(join(ROOT, 'site/index.html'), 'utf8'))) err(p);
  // Size report: what a first visit downloads.
  // The page, app.js and every module it imports, and the data it fetches at once (site/lists.js).
  const scripts = (await buildModules('site/app.js')).map((f) => f.replace(/^site\//, ''));
  const first = ['index.html', ...scripts, 'style.css', 'vendor/topojson-client.min.js', ...Object.values(FIRST_DATA)];
  // A French or Swedish visitor also loads that language's index.
  const size = async (files) => {
    let raw = 0, gz = 0;
    for (const f of files) { try { const b = await readFile(join(OUT, f)); raw += b.length; gz += gzipSync(b).length; } catch {} }
    return { raw, gz };
  };
  log(`peoples ${peoples.length} (${peoples.reduce((n, p) => n + p.ranges.length, 0)} ranges), colonial treaty lines ${treatyLines.length}`);
  log(`polities ${pol.list.length} (${shipped.length} on the map), atoms ${borders.order.length}, timeline entries ${borders.timeline.length}, wars ${wars.length}`);
  if (!CHECK) {
    // Showing a year also takes one bucket of borders and one of the
    // catalogue: count the largest of each. Other languages load translated
    // copies of them instead of the English ones.
    const largest = async (dir) => {
      let best = null, bytes = -1;
      for (const f of await listFiles(join(OUT, dir), '.json')) { const n = (await stat(join(OUT, dir, f))).size; if (n > bytes) { bytes = n; best = `${dir}/${f}`; } }
      return best ? [best] : [];
    };
    const largestBuckets = async (prefix) => [...await largest(`${prefix}borders`), ...await largest(`${prefix}catalogue`)];
    const base = await size([...first, ...await largestBuckets('data/')]);
    const perLocale = await Promise.all(locales.map(async ({ code }) => [code, await size([...first, `data/locales/${code}/index.json`, ...await largestBuckets(`data/locales/${code}/`)])]));
    const mb = (b) => (b / 1e6).toFixed(2);
    log(`first load: ${mb(base.raw)} MB raw, ${mb(base.gz)} MB gzip` + perLocale.map(([code, s]) => `; ${code} ${mb(s.gz)}`).join('') +
      `; then the rest of the world ${mb((await size(['data/atoms-far.json'])).gz)}, peoples ${mb((await size(['data/peoples.json'])).gz)}, relief ${mb((await size(['relief.webp'])).gz)}`);
    // The budget that keeps the site fast and inside GitHub Pages' free bandwidth (ROADMAP.md).
    for (const [code, s] of [['en', base], ...perLocale]) if (s.gz > FIRST_LOAD_BUDGET) err(`first load (${code}) is over budget: ${mb(s.gz)} MB gzip > ${mb(FIRST_LOAD_BUDGET)} MB`);
  }
  if (errors.length) {
    if (!CHECK) await rm(OUT, { recursive: true, force: true });
  } else if (!CHECK) {
    await rm(DIST, { recursive: true, force: true });
    await rename(OUT, DIST);
    if (preview) await preview.save();
  }
  return { errors: [...errors], warnings: [...warnings], translations };
}

async function main() {
  const check = process.argv.includes('--check');
  const { errors: errs, warnings: warns } = await build({ check, dev: process.argv.includes('--dev') });
  for (const w of warns) console.warn('warning:', w);
  for (const e of errs) console.error('ERROR:', e);
  if (errs.length) {
    console.error(`${errs.length} error(s)${check ? '' : '; dist/ left unchanged'}`);
    process.exit(1);
  }
}

// Build only when run, so that tests and tools can import from this file.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(async (e) => {
  console.error(e);
  if (!CHECK) await rm(OUT, { recursive: true, force: true }).catch(() => {});
  process.exit(1);
});
