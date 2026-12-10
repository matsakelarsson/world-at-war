// World at War — browser runtime. Plain ES module, no framework, no build step.
// Data comes from dist/data/*, produced by tools/build.mjs.
//
// The map is a globe (site/globe.js), told who owns each atom on the date
// shown (site/map-at-date.js): two canvases for the base map, with the
// step areas in an SVG between them (#mapareas), and an SVG on top (#map) for
// labels, capitals, arrows and markers. Everything on the SVGs is placed in
// screen pixels from longitude and latitude, again on every view change.
import { applyLocale, count, esc, formatDate, formatYear, formatYears, locale, rich, t } from './i18n.js';
import { defaultLocale } from './locales/index.js';
import { localizeMap, localizeWar, translateText } from './localized-content.js';
import { bucketOf } from './buckets.js';
import { addYears, keyOfYear, yearOfKey, yearsBetween } from './dates.js';
import { commanderSteps, countrySteps } from './lenses.js';
import { moveMarks } from './move-marks.js';
import { yearScale, sliderTicks } from './year-scale.js';
import { YearDial } from './year-dial.js';
import { BorderTimeline } from './border-timeline.js';
import { mapAt, mapChanges, polityName } from './map-at-date.js';
import { AREA_STYLES, FIRST_DATA, JOURNEY_BY, labelPlacement, labelSymbol, markerShape } from './lists.js';
import { joinTopology } from './topology.js';
import { peopleCSS, peopleColors, polityCSS } from './colors.js';
import { Globe, R, arcLine, capOf, capVisible, fitBox, laeaInvert, linesPath, lonLat, projector, ringsPath, screenLines, screenRings, unit, vecRings } from './globe.js';

applyLocale();
const topojson = window.topojson;
const NS = 'http://www.w3.org/2000/svg';
const RAD = Math.PI / 180;
const $ = (id) => document.getElementById(id);
const svg = $('map'), wrap = $('mapwrap'), pop = $('pop'), areasSvg = $('mapareas');
const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const themeRoot = document.documentElement, themeToggle = $('theme-toggle');
function describeThemeToggle() {
  const label = t(themeRoot.dataset.theme === 'dark' ? 'switchToLightTheme' : 'switchToDarkTheme');
  themeToggle.setAttribute('aria-label', label);
  themeToggle.title = label;
}
themeToggle.addEventListener('click', () => {
  const theme = themeRoot.dataset.theme === 'dark' ? 'light' : 'dark';
  themeRoot.dataset.theme = theme;
  describeThemeToggle();
  const url = new URL(location.href);
  let updateUrl = url.searchParams.has('theme');
  try { localStorage.setItem('europe-at-war.theme', theme); } catch { updateUrl = true; }
  if (updateUrl) {
    url.searchParams.set('theme', theme);
    history.replaceState(history.state, '', url);
  }
});
describeThemeToggle();

const HATCH_ROT = [45, -45, 0, 90];

function el(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}
const yearOf = yearOfKey;
function fmtYears(w) {
  const approximate = { start: w.ca?.includes('s'), end: w.ca?.includes('e') };
  return formatYears(yearOf(w.sk), w.end === 'ongoing' ? null : yearOf(w.ek), approximate);
}


// ---------- Geometry helpers (screen pixels) ----------
function ringArea(r) { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return Math.abs(a / 2); }

/** Signed distance from (x, y) to the polygon's edges: positive inside. */
function signedDist(poly, x, y) {
  let inside = false, min = Infinity;
  for (const r of poly) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i], b = r[j];
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
    let px = a[0], py = a[1], dx = b[0] - px, dy = b[1] - py;
    if (dx || dy) { const t = ((x - px) * dx + (y - py) * dy) / (dx * dx + dy * dy); if (t > 1) { px = b[0]; py = b[1]; } else if (t > 0) { px += dx * t; py += dy * t; } }
    dx = x - px; dy = y - py; const d = dx * dx + dy * dy; if (d < min) min = d;
  }
  return (inside ? 1 : -1) * Math.sqrt(min);
}
// Pole of inaccessibility (after Mapbox's polylabel, ISC licence).
function polylabel(poly, precision) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of poly[0]) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  const w = x1 - x0, h = y1 - y0, size = Math.min(w, h);
  if (!size) return [x0, y0, 0];
  const dist = (x, y) => signedDist(poly, x, y);
  const cell = (x, y, hh) => { const d = dist(x, y); return { x, y, h: hh, d, max: d + hh * Math.SQRT2 }; };
  const heap = [];
  const push = (c) => { heap.push(c); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p].max >= heap[i].max) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const popTop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l].max > heap[m].max) m = l; if (r < heap.length && heap[r].max > heap[m].max) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  let half = size / 2;
  for (let x = x0; x < x1; x += size) for (let y = y0; y < y1; y += size) push(cell(x + half, y + half, half));
  let best = cell(x0 + w / 2, y0 + h / 2, 0);
  let n = 0;
  while (heap.length && n++ < 4000) {
    const c = popTop();
    if (c.d > best.d) best = c;
    if (c.max - best.d <= precision) continue;
    half = c.h / 2;
    push(cell(c.x - half, c.y - half, half)); push(cell(c.x + half, c.y - half, half));
    push(cell(c.x - half, c.y + half, half)); push(cell(c.x + half, c.y + half, half));
  }
  return [best.x, best.y, best.d];
}

// ---------- Load data ----------
const fetchJSON = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(`${r.status} ${u}`); return r.json(); });
const localeData = `data/locales/${locale}`;
const optionalTranslation = (file) => fetchJSON(`${localeData}/${file}`).catch(() => null);
/** A bucket file in the reader's language (a translated copy), or in English. */
const bucketFile = (file) => (translations
  ? fetchJSON(`${localeData}/${file}`).catch(() => fetchJSON(`data/${file}`))
  : fetchJSON(`data/${file}`));
let topo, B, WARS, LBL, translations;
try {
  // What a first visit fetches at once (site/lists.js; index.html preloads it).
  const { topo: topoFile, borders: bordersFile, wars: warsFile, labels: labelsFile } = FIRST_DATA;
  [topo, B, WARS, LBL, translations] = await Promise.all([
    ...[topoFile, bordersFile, warsFile, labelsFile].map(fetchJSON),
    locale === defaultLocale ? null : optionalTranslation('index.json'),
  ]);
} catch (e) {
  $('loading').textContent = t('mapError');
  throw e;
}
// The catalogue (wars.json) holds what the timeline and lists need at once.
// A war's summary, step titles and sources come with the bucket file of its
// start date (data/catalogue/, B.buckets.catalogue; translated copies in
// data/locales/), loaded when a list, a search or a story needs them;
// `w.steps` is set once they are there, and `w.n` is the number of steps.
const searchIndex = new Map();
const searchText = (value) => value.toLocaleLowerCase(locale).normalize('NFC');
if (translations) localizeMap(B, LBL, (category, value) => translateText(translations.map[category], value));
for (const war of WARS) {
  // English and translated text are both searchable.
  const search = [searchText(war.name)];
  const name = translations?.names[war.id];
  if (name) { war.name = name; search.push(searchText(name)); }
  searchIndex.set(war.id, search);
}
const storyTranslations = new Set(translations?.stories);

const warById = new Map(WARS.map((w) => [w.id, w]));
const catalogueCache = new Map();
function loadCatalogue(bucket) {
  if (!catalogueCache.has(bucket)) {
    catalogueCache.set(bucket, bucketFile(`catalogue/${bucket}.json`).then((chunk) => {
      for (const [id, detail] of Object.entries(chunk)) {
        const war = warById.get(id);
        if (!war || war.steps) continue;
        Object.assign(war, detail);
        searchIndex.get(id).push(...[war.summary, ...war.steps.map((step) => step.t)].map(searchText));
      }
    }).catch((error) => {
      catalogueCache.delete(bucket);
      throw error;
    }));
  }
  return catalogueCache.get(bucket);
}
/** Load the details of these wars (resolves at once when they are there). */
function withDetails(wars) {
  const buckets = new Set();
  for (const w of wars) if (!w.steps) buckets.add(bucketOf(B.buckets.catalogue, w.sk));
  return Promise.all([...buckets].map(loadCatalogue));
}
const warCache = new Map();
function loadWar(id) {
  if (!warCache.has(id)) {
    const base = fetchJSON(`data/wars/${id}.json`);
    const translated = storyTranslations.has(id) ? optionalTranslation(`wars/${id}.json`) : null;
    warCache.set(id, Promise.all([base, translated]).then(([war, dictionary]) =>
      dictionary ? localizeWar(war, (value) => translateText(dictionary, value)) : war
    ).catch(error => {
      warCache.delete(id);
      throw error;
    }));
  }
  return warCache.get(id);
}
// A commander's summary, sources and trips (data/commanders/, translated
// copies in data/locales/), loaded when the reader picks them.
const commanderCache = new Map();
function loadCommander(id) {
  if (!commanderCache.has(id)) {
    commanderCache.set(id, bucketFile(`commanders/${id}.json`).catch((error) => {
      commanderCache.delete(id);
      throw error;
    }));
  }
  return commanderCache.get(id);
}
const POL = B.polities;
// Polity fills as CSS variables (--p<i>, --q<i>) for the legends; the globe makes its own from the same colours.
const polityStyle = document.createElement('style');
polityStyle.textContent = polityCSS(POL.map((p) => p.color));
document.head.appendChild(polityStyle);
const datedPolities = POL.filter(p => p.names?.length);
let curKey = keyOfYear(1648, '12-31');
/** A polity's name at a date (site/map-at-date.js), by default the map's name date. */
const polName = (p, key = curKey) => polityName(p, key);
const geoms = topo.objects.atoms.geometries;
geoms.forEach((g, i) => { g.i = i; });
const NA = geoms.length;
// Boxes are [lon, lat, width km, height km]: a centre and a size.
const HOME = B.home;
const REF_W = LBL.refWidth || 2000;

// ---------- Border timeline ----------
// borders.json has the date of every border change (B.keys). The changes
// (atom, owner pairs) and their notes come in bucket files by date (B.buckets,
// data/borders/; translated copies in data/locales/), each with the owners
// before its first change (site/border-timeline.js). borders.ready(key) loads
// what a date needs.
const borders = BorderTimeline.fromBuckets({
  polities: POL, atoms: NA, keys: B.keys, buckets: B.buckets.borders,
  load: (bucket) => bucketFile(`borders/${bucket}.json`),
});
// What the map shows comes from mapAt (site/map-at-date.js); `shown` is the
// map on screen, and showMap draws what differs from it. Peoples and treaty
// lines join mapData when they are loaded.
// Marshes and deltas as unit vectors, with the cap the globe culls them by.
const marshes = LBL.marshes.map((m) => { const rings = vecRings(m.rings); return { ...m, vec: rings, cap: capOf(rings) }; });
const mapData = { borders, polities: POL, capitalTimeline: LBL.capitalTimeline, labels: LBL.labels, peoples: [], lines: [], water: LBL.water, marshes };
let shown = null;

// ---------- Build the map ----------
// The theme the globe draws in: light or dark, and the map colours from style.css.
function readTheme() {
  const cs = getComputedStyle(themeRoot), v = (name) => cs.getPropertyValue(name).trim();
  return {
    dark: themeRoot.dataset.theme === 'dark',
    colors: {
      space: v('--space'), sea: v('--sea'), seaCenter: v('--sea-center'), seaEdge: v('--sea-edge'), seaInk: v('--sea-ink'),
      land: v('--land'), river: v('--river'), riverMajor: v('--river-major'), marsh: v('--marsh'), bline: v('--bline'), coast: v('--coast'), line: v('--line'),
    },
  };
}
const globe = new Globe(topo, {
  base: $('mapbase'), lines: $('maplines'), colors: POL.map((p) => p.color), theme: readTheme,
  createCanvas: () => document.createElement('canvas'), merge: topojson.merge, mergeArcs: topojson.mergeArcs,
});
new MutationObserver(() => { globe.readTheme(); globe.draw(true); }).observe(themeRoot, { attributes: true, attributeFilter: ['data-theme'] });
// The first file has the atoms of the curated core; the rest of the world
// comes right after the first render (site/topology.js). Until then those
// atoms have no shape. A story waits for them, so its areas, legend and list
// of states are complete; the year view fills them in when they arrive.
let farGeometry = null;
function loadFarGeometry() {
  farGeometry ||= fetchJSON('data/atoms-far.json').then((far) => {
    joinTopology(topo, far);
    globe.setTopo(topo);
    globe.invalidate();
    if (mode === 'explore') {
      exploreListKey = null;
      $('exOtherList').innerHTML = otherListHTML(fit(HOME), null);
      $('exOthers').hidden = !$('exOtherList').innerHTML;
    }
    scheduleLabels();
  }).catch((error) => { farGeometry = null; throw error; });
  return farGeometry;
}

// ---------- Peoples (heat marks) ----------
// Peoples without a state, drawn as soft heat marks under the borders
// (data/peoples.json, loaded after the first render; a translated copy for
// other languages). Each range's shape holds from k until e.
let peoplesLoad = null;
// Colonial treaty lines come in the same file: lines a treaty named over land
// neither side held, drawn dashed in the inks of the two sides.
const peopleStyle = document.createElement('style');
document.head.appendChild(peopleStyle);
function loadPeoples() {
  peoplesLoad ||= bucketFile('peoples.json').then(({ peoples, lines = [] }) => {
    const colors = peoples.map((p) => peopleColors(p.color));
    peopleStyle.textContent = peopleCSS(colors);
    mapData.peoples = peoples.map((p, i) => ({
      ...p, i, ...colors[i], light: rgbOf(colors[i].light), dark: rgbOf(colors[i].dark),
      ranges: p.ranges.map((r) => { const rings = vecRings(r.rings); return { ...r, rings, ll: r.rings, cap: capOf(rings) }; }),
    }));
    mapData.lines = lines.map((l) => {
      const vec = vecRings(l.lines), inks = l.colors.map((c) => peopleColors(c));
      return { ...l, vec, cap: capOf(vec), light: inks.map((c) => c.inkLight), dark: inks.map((c) => c.inkDark) };
    });
    if (shown && showMap(mapAt(mapData, shown), true).peoples) scheduleLabels();
  }).catch((error) => { peoplesLoad = null; throw error; });
  return peoplesLoad;
}
const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** Colonial treaty lines within a few pixels of screen point (x, y). */
function treatyLinesAt(x, y) {
  if (!pj) return [];
  const near = (a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)) : 0;
    return Math.hypot(a[0] + t * dx - x, a[1] + t * dy - y) <= 6;
  };
  return (shown?.lines || []).filter((l) => capVisible(pj, l.cap, 6) && screenLines(pj, l.vec).some((piece) => piece.some((p, i) => i && near(piece[i - 1], p))));
}
function peopleAt(lon, lat) {
  const hit = [];
  for (const x of shown?.peoples || []) if (inRings(x.r.ll, lon, lat)) hit.push(x);
  return hit;
}

const defs = el('defs', null, areasSvg);
function hatch(key, rot, cls, width, gap) {
  const id = 'h-' + key;
  if (!defs.querySelector('#' + id)) {
    const p = el('pattern', { id, width: gap, height: gap, patternUnits: 'userSpaceOnUse', patternTransform: `rotate(${rot})` }, defs);
    p.innerHTML = cls === 'hatch-lost'
      ? `<rect width="${width}" height="${gap}" class="hatch-lost"/><rect width="${gap}" height="${width}" class="hatch-lost"/>`
      // Patterns inherit CSS variables from <defs>, not from the shape that uses
      // them, so a side hatch names its ink directly (--mc would be unset here).
      : `<rect width="${width}" height="${gap}" class="${cls}"${cls === 'hatch' ? ` style="fill:var(--ink-${key.split('-')[0]})"` : ''}/>`;
  }
  return `url(#${id})`;
}
const gOv = el('g', { 'aria-hidden': 'true' }, areasSvg);
const gLbl = el('g', { class: 'lbl', 'aria-hidden': 'true' }, svg);
const gPLbl = el('g', null, gLbl);
const gCaps = el('g', { role: 'group', 'aria-label': t('capitals') }, svg);
const gMoves = el('g', { 'aria-hidden': 'true' }, svg);
const gArrows = el('g', { 'aria-hidden': 'true', 'pointer-events': 'none' }, svg);
const gMarkers = el('g', null, svg);

// Placed items: {g, v (unit vector)}; each view change sets sx, sy and vis.
// Names and capitals close to the horizon would crowd together there, so they
// are hidden a little before it (z is the cosine of the distance from the centre).
const NEAR_HORIZON = 0.12;
let stepScalables = [], polScalables = [];
const staticLabels = [];
for (const l of LBL.labels) {
  const g = el('g', null, gLbl);
  // A pass or a ford: its symbol on the spot, the name beside it.
  if (l.sym) g.insertAdjacentHTML('beforeend', labelSymbol(l.sym));
  const t = el('text', { class: l.cls, 'text-anchor': l.sym ? 'start' : l.anchor, y: 4, ...(l.sym ? { x: 10 } : {}) }, g);
  t.textContent = l.t;
  staticLabels.push({ g, v: unit(l.ll[0], l.ll[1]), minZoom: l.minZoom, dateOk: true });
}
function show(g, on) {
  if (g.on === on) return;
  g.on = on;
  g.style.display = on ? '' : 'none';
}
// Only active seats on the visible part of the globe get SVG nodes.
const capitalNodes = new Map(), capitalWidths = new Map();
const measureCapital = document.createElement('canvas').getContext('2d');
let capitalFocus = null;
function describeSeat(c) {
  return t('capitalDescription', { place: c.name, role: c.role || t('capital'), state: polName(POL[c.owner]) });
}
function syncCapitals() {
  if (!pj) return;
  const pad = 64;
  const sites = new Map();
  for (const id of shown?.seats || []) {
    const c = LBL.capitals[id];
    c.v ||= unit(c.ll[0], c.ll[1]);
    const [x, y, z] = pj.vec(c.v[0], c.v[1], c.v[2]);
    if (z < NEAR_HORIZON || x < -pad || y < -pad || x > cw + pad || y > ch + pad) continue;
    const k = c.ll.join(',');
    if (!sites.has(k)) sites.set(k, { x, y, seats: [] });
    sites.get(k).seats.push(c);
  }
  for (const [k,it] of capitalNodes) if (!sites.has(k)) {
    if (selected === it.g) closePop();
    it.g.remove(); capitalNodes.delete(k);
  }
  for (const [k,site] of sites) {
    let it = capitalNodes.get(k);
    if (!it) {
      const g = el('g', {class:'capital', tabindex:0, role:'button'}, gCaps);
      const title = el('title', null, g);
      el('circle', {class:'hit', r:12}, g);
      el('circle', {class:'capital-ring', r:2.8}, g);
      it = {g, title, anchor:'r'};
      capitalNodes.set(k,it);
      g.addEventListener('click', e => {
        e.stopPropagation();
        if (!dragMoved) openCapital(it, e.detail ? clientPoint(e.clientX, e.clientY) : null);
      });
      g.addEventListener('focus', () => { if (g.matches(':focus-visible')) openCapital(it); });
      g.addEventListener('keydown', e => {
        if (['Enter',' '].includes(e.key)) { e.preventDefault(); openCapital(it); }
      });
    }
    it.x = site.x; it.y = site.y;
    it.g.setAttribute('transform', `translate(${site.x.toFixed(1)},${site.y.toFixed(1)})`);
    it.seats = site.seats;
    const description = site.seats.map(describeSeat).join(' / ');
    if (it.description !== description) {
      it.description = description;
      it.title.textContent = description;
      it.g.setAttribute('aria-label', description);
    }
  }
}

// ---------- View handling ----------
// A view is {lon, lat, k}: the centre and the globe's radius in pixels.
let cw = 1, ch = 1, view = { lon: HOME[0], lat: HOME[1], k: 1 }, pj = null, S = 1, anim = null, targetBox = HOME.slice();
const kMin = () => 0.42 * Math.min(cw, ch);
const kMax = () => cw / (40 / R);
function clampView(v) {
  return { lon: ((v.lon + 540) % 360) - 180, lat: Math.max(-89, Math.min(89, v.lat)), k: Math.min(kMax(), Math.max(kMin(), v.k)) };
}
/** Fit a box into the map, or in full-window mode into the part the drawer leaves free. */
function fit(box) {
  const dw = drawerCover();
  const v = clampView(fitBox(box, cw - dw, ch));
  if (!dw) return v;
  const shift = document.documentElement.dir === 'rtl' ? -dw / 2 : dw / 2;
  const c = projector(v, cw, ch).invert(cw / 2 + shift, ch / 2);
  return c ? clampView({ lon: c[0], lat: c[1], k: v.k }) : v;
}
const sameView = (a, b) => a.lon === b.lon && a.lat === b.lat && a.k === b.k;
function apply(v) {
  view = v;
  pj = projector(v, cw, ch);
  S = R / v.k;
  globe.setProjector(pj);
  globe.showGraticule = cw * S >= 4600;
  // Fade the atlas-resolution relief where its pixels would stand out.
  globe.reliefAlpha = Math.min(1, Math.max(0, (S - 0.58) * 0.76));
  const zoom = REF_W * v.k / (R * 700);
  globe.waterZoom = zoom;
  globe.drawIfChanged();
  syncCapitals();
  const place = (it, horizon) => {
    const [x, y, z] = pj.vec(it.v[0], it.v[1], it.v[2]);
    it.sx = x; it.sy = y; it.vis = z > horizon;
    if (it.vis) it.g.setAttribute('transform', `translate(${x.toFixed(1)},${y.toFixed(1)})`);
  };
  for (const l of staticLabels) { place(l, NEAR_HORIZON); show(l.g, l.vis && zoom >= l.minZoom && l.dateOk && !l.coll); }
  for (const l of polScalables) { place(l, NEAR_HORIZON); show(l.g, l.vis && !l.coll && l.wr * v.k > l.tw && l.hr * v.k > l.th); }
  for (const it of stepScalables) { place(it, 0.02); show(it.g, it.vis); }
  drawStepGeometry();
}
function cullLabels() {
  const cells = new Map();
  // Probe the cells a rectangle intersects, or reserve them for later labels.
  function visit(r, test) {
    for (let x = Math.floor(r.left/64); x <= Math.floor(r.right/64); x++)
      for (let y = Math.floor(r.top/64); y <= Math.floor(r.bottom/64); y++) {
        const k = x + ',' + y;
        if (test) {
          if (cells.get(k)?.some(t => r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top)) return true;
        } else {
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push(r);
        }
      }
    return false;
  }
  const frame = svg.getBoundingClientRect();
  const zoom = REF_W / S / 700;
  for (const g of [...gMarkers.children, ...gArrows.querySelectorAll('.alabel')]) if (g.style.display !== 'none') visit(g.getBoundingClientRect(), false);
  const obstacles = [wrap.querySelector('.mapctl'), $('yearbadge'), wrap.querySelector('.capital-key')];
  for (const control of obstacles) visit(control.getBoundingClientRect(), false);
  const px = it => frame.left + it.x;
  const py = it => frame.top + it.y;
  for (const it of capitalNodes.values()) visit({left:px(it)-4, right:px(it)+4, top:py(it)-4, bottom:py(it)+4}, false);
  // Batch geometry reads before hiding rejected text.
  const candidates = [...polScalables, ...staticLabels].filter(l => l.g.style.display !== 'none')
    .map(l => [l, l.g.getBoundingClientRect()]);
  for (const [l,r] of candidates) {
    l.coll = r.left < frame.left || r.top < frame.top || r.right > frame.right || r.bottom > frame.bottom || visit(r,true);
    if (l.coll) show(l.g, false); else visit(r,false);
  }
  const focused = it => it.seats.some(c => capitalFocus?.has(c.owner));
  const rank = it => Math.min(...it.seats.map(c => polityLabelOrder.get(c.owner) ?? Infinity));
  const seats = [...capitalNodes.values()].sort((a,b) => focused(b)-focused(a) || rank(a)-rank(b) || a.x-b.x);
  const nameBudget = Math.max(2, Math.ceil(frame.width * frame.height * zoom * zoom / 19000));
  let named = 0;
  // Give overview names room to breathe even when their glyphs barely fit.
  const gap = Math.max(3, 20 / Math.max(0.4,zoom));
  measureCapital.font = '500 11px ' + getComputedStyle(svg).getPropertyValue('--body');

  for (const it of seats) {
    const name = it.seats[0].name;
    if (!capitalWidths.has(name)) capitalWidths.set(name, measureCapital.measureText(name).width);
    const width = capitalWidths.get(name);
    let placement;
    for (const dir of new Set([it.anchor,'r','l','t','b'])) {
      if (named >= nameBudget) break;
      const a = labelPlacement(dir), x = px(it) + a.x, y = py(it) + a.y;
      const left = x - (a.a === 'middle' ? width/2 : a.a === 'end' ? width : 0);
      const r = {left:left-2, right:left+width+2, top:y-11, bottom:y+3};
      if (r.left < frame.left || r.top < frame.top || r.right > frame.right || r.bottom > frame.bottom || visit(r,true)) continue;
      visit({left:r.left-gap,right:r.right+gap,top:r.top-gap/2,bottom:r.bottom+gap/2},false);
      placement = a; it.anchor = dir; named++; break;
    }
    if (placement) {
      if (!it.label) it.label = el('text', {class:'caplabel'}, it.g);
      if (it.label.textContent !== name) it.label.textContent = name;
      if (it.placed !== it.anchor) {
        it.label.setAttribute('x', placement.x);
        it.label.setAttribute('y', placement.y);
        it.label.setAttribute('text-anchor', placement.a);
        it.placed = it.anchor;
      }
    } else if (it.label) {
      it.label.remove(); it.label = null; it.placed = null;
    }
  }
}
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
/** Fly to a view: along the great circle, zooming out on the way when far. */
function animateTo(target, dur) {
  if (anim) cancelAnimationFrame(anim);
  anim = null;
  const from = view;
  const a = unit(from.lon, from.lat), b = unit(target.lon, target.lat);
  const ang = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
  const distance = Math.max(ang * Math.min(from.k, target.k) / cw, Math.abs(Math.log(target.k / from.k)));
  if (reduceMotion || !dur || distance < 1e-4) { view = target; placeLabels(); return; }
  // How much to zoom out mid-flight so that the way there stays in view.
  const dip = Math.max(0, Math.log(Math.min(from.k, target.k) * ang / (cw * 1.5)));
  dur = dip > 0.3 ? Math.max(Math.min(dur, 400), 700) : Math.min(dur, 400 * Math.sqrt(distance), 400);
  const lk0 = Math.log(from.k), lk1 = Math.log(target.k), s = Math.sin(ang);
  let t0 = null;
  const frame = (time) => {
    if (t0 === null) t0 = time;
    const u = Math.min(1, (time - t0) / dur), e = ease(u);
    let c = b;
    if (s > 1e-9) { const wa = Math.sin((1 - e) * ang) / s, wb = Math.sin(e * ang) / s; c = [a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb, a[2] * wa + b[2] * wb]; }
    const [lon, lat] = lonLat(c[0], c[1], c[2]);
    if (u < 1) {
      apply({ lon, lat, k: Math.exp(lk0 + (lk1 - lk0) * e - dip * Math.sin(Math.PI * e)) });
      anim = requestAnimationFrame(frame);
    } else { anim = null; view = target; placeLabels(); }
  };
  anim = requestAnimationFrame(frame);
}
function clientPoint(x, y) {
  const r = svg.getBoundingClientRect();
  return [x - r.left, y - r.top];
}
/**
 * The view, at zoom v.k, that puts [lon, lat] at screen point [sx, sy] with
 * north up, chosen nearest to v. Where no view can (a point dragged past
 * what the globe can turn to), the closest reachable one.
 */
function solveView([lon, lat], [sx, sy], v) {
  const X = (sx - cw / 2) / v.k, Y = -(sy - ch / 2) / v.k;
  const phi = lat * RAD, cphi = Math.cos(phi), sphi = Math.sin(phi);
  if (cphi < 1e-9) return v;
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const s = Math.max(-1, Math.min(1, X / cphi));
  const d0 = wrap((lon - v.lon) * RAD);
  const d1 = Math.asin(s), d2 = wrap(Math.PI - d1);
  const delta = Math.abs(wrap(d1 - d0)) <= Math.abs(wrap(d2 - d0)) ? d1 : d2;
  // Y = A cos(lat0) - B sin(lat0) = M cos(lat0 + beta)
  const A = sphi, B = cphi * Math.cos(delta), M = Math.hypot(A, B), beta = Math.atan2(B, A);
  const c = Math.acos(Math.max(-1, Math.min(1, Y / M)));
  let best = null;
  for (const p0 of [wrap(-beta + c), wrap(-beta - c)]) {
    if (Math.abs(p0) > Math.PI / 2 || Math.sin(p0) * A + Math.cos(p0) * B < 0) continue;
    if (best === null || Math.abs(p0 - v.lat * RAD) < Math.abs(best - v.lat * RAD)) best = p0;
  }
  return { lon: lon - delta / RAD, lat: best === null ? v.lat : best / RAD, k: v.k };
}
function zoomAt(p, f) {
  cancelAnimationFrame(anim); anim = null;
  const k = Math.min(kMax(), Math.max(kMin(), view.k / f));
  const ll = pj.invert(p[0], p[1]);
  apply(clampView(ll ? solveView(ll, p, { ...view, k }) : { ...view, k }));
  scheduleLabels();
}

// Turn and zoom: wheel, drag, pinch, buttons. A drag keeps the place under
// the pointer under the pointer.
let dragMoved = false;
const pointers = new Map();
let pinch = null;
function anchor(p) { const q = clientPoint(p.x, p.y); p.ll = pj.invert(q[0], q[1]); }
svg.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (anim) { cancelAnimationFrame(anim); anim = null; }
  const dy = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
  zoomAt(clientPoint(e.clientX, e.clientY), Math.exp(Math.max(-1, Math.min(1, dy * 0.002))));
}, { passive: false });
svg.addEventListener('pointerdown', (e) => {
  const p = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY };
  anchor(p);
  pointers.set(e.pointerId, p);
  dragMoved = false;
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const m = clientPoint((a.x + b.x) / 2, (a.y + b.y) / 2);
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, k: view.k, ll: pj.invert(m[0], m[1]) };
  }
});
svg.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  if (!dragMoved && Math.hypot(p.x - p.x0, p.y - p.y0) < 4) return;
  if (!dragMoved) { dragMoved = true; svg.setPointerCapture(e.pointerId); svg.classList.add('panning'); if (anim) { cancelAnimationFrame(anim); anim = null; } closePop(); }
  if (pointers.size === 1) {
    const v = p.ll ? solveView(p.ll, clientPoint(p.x, p.y), view)
      // Grabbed off the globe: turn it by the distance dragged.
      : { lon: view.lon - dx / (view.k * Math.max(0.3, Math.cos(view.lat * RAD))) / RAD, lat: view.lat + dy / view.k / RAD, k: view.k };
    apply(clampView(v));
  } else if (pointers.size === 2 && pinch) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    const k = Math.min(kMax(), Math.max(kMin(), pinch.k * d / pinch.d));
    const m = clientPoint((a.x + b.x) / 2, (a.y + b.y) / 2);
    apply(clampView(pinch.ll ? solveView(pinch.ll, m, { ...view, k }) : { ...view, k }));
  }
});
const endPointer = (e) => {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  // The finger left after a pinch takes hold of the place now under it.
  for (const p of pointers.values()) anchor(p);
  if (!pointers.size) { svg.classList.remove('panning'); if (dragMoved) scheduleLabels(); }
};
svg.addEventListener('pointerup', endPointer);
svg.addEventListener('pointercancel', endPointer);
svg.addEventListener('dblclick', (e) => { e.preventDefault(); zoomAt(clientPoint(e.clientX, e.clientY), e.shiftKey ? 2 : 0.5); });
$('zin').addEventListener('click', () => zoomAt([cw / 2, ch / 2], 0.6));
$('zout').addEventListener('click', () => zoomAt([cw / 2, ch / 2], 1 / 0.6));
$('zfit').addEventListener('click', () => animateTo(fit(targetBox), 600));

// ---------- Borders, polity labels ----------
// Sutherland–Hodgman clip of a ring to a rectangle.
function clipRing(ring, [bx0, by0, bx1, by1]) {
  let pts = ring;
  const edges = [[(p) => p[0] >= bx0, (a, b) => [bx0, a[1] + ((b[1] - a[1]) * (bx0 - a[0])) / (b[0] - a[0])]],
    [(p) => p[0] <= bx1, (a, b) => [bx1, a[1] + ((b[1] - a[1]) * (bx1 - a[0])) / (b[0] - a[0])]],
    [(p) => p[1] >= by0, (a, b) => [a[0] + ((b[0] - a[0]) * (by0 - a[1])) / (b[1] - a[1]), by0]],
    [(p) => p[1] <= by1, (a, b) => [a[0] + ((b[0] - a[0]) * (by1 - a[1])) / (b[1] - a[1]), by1]]];
  for (const [inside, cut] of edges) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const ia = inside(a), ib = inside(b);
      if (ia) out.push(a);
      if (ia !== ib) out.push(cut(a, b));
    }
    pts = out;
    if (pts.length < 3) return [];
  }
  return pts;
}
function inRings(rings, x, y) {
  let inside = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i], b = r[j];
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
/** Polities with visible area in view v, largest first: [{o, a (px²), rings, poly}], in screen pixels. */
function visiblePolities(v) {
  if (!shown) return [];
  const p = projector(v, cw, ch), box = [0, 0, cw, ch];
  const out = [];
  for (const P of globe.ownerShapes()) {
    let best = null, sum = 0;
    for (const pg of P.polys) {
      const vis = capVisible(p, pg.cap);
      if (!vis) continue;
      const full = screenRings(p, pg.rings, 1);
      if (!full.length) continue;
      const rings = vis === 2 ? full : full.map((r) => clipRing(r, box)).filter((r) => r.length >= 3);
      if (!rings.length) continue;
      const a = ringArea(rings[0]);
      sum += a;
      if (!best || a > best.a) best = { a, rings, poly: full };
    }
    if (best) out.push({ o: P.o, a: best.a, sum, rings: best.rings, poly: best.poly });
  }
  out.sort((p, q) => q.sum - p.sum);
  return out;
}
const polityLabelOrder = new Map();
let labelT = 0, statesT = 0;
function scheduleLabels() { clearTimeout(labelT); labelT = setTimeout(placeLabels, 140); }
function placeLabels() {
  svg.classList.remove('scrubbing');
  apply(view);
  gPLbl.textContent = '';
  polScalables = [];
  polityLabelOrder.clear();
  for (const V of visiblePolities(view)) {
    polityLabelOrder.set(V.o, polityLabelOrder.size);
    const screenA = V.a;
    if (screenA < 1400) continue;
    const p = POL[V.o];
    let x, y, r;
    const hint = (p.hints || []).map(([lon, lat]) => pj.point(lon, lat))
      .find(([hx, hy, hz]) => hz > 0 && hx > cw * 0.08 && hx < cw * 0.92 && hy > ch * 0.08 && hy < ch * 0.92 && inRings(V.poly, hx, hy));
    if (hint) { [x, y] = hint; r = Math.max(0, signedDist(V.rings, x, y)); }
    else [x, y, r] = polylabel(V.rings, Math.max(1.5, Math.sqrt(V.a) / 60));
    const ll = pj.invert(x, y);
    if (!ll) continue;
    const tier = screenA > 70000 ? 1 : screenA > 16000 ? 2 : 3;
    const fs = tier === 1 ? 14 : tier === 2 ? 11 : 9.5, ls = tier === 1 ? 3.6 : tier === 2 ? 2.2 : 1.1;
    const name = polName(p);
    let lines = [name];
    if (name.length > 15 && name.includes(' ')) {
      const words = name.split(' '); let best = null;
      for (let k = 1; k < words.length; k++) { const a = words.slice(0, k).join(' '), b = words.slice(k).join(' '); const m = Math.max(a.length, b.length); if (!best || m < best.m) best = { m, l: [a, b] }; }
      lines = best.l;
    }
    const g = el('g', null, gPLbl);
    const t = el('text', { class: `plbl l${tier}`, 'text-anchor': 'middle' }, g);
    lines.forEach((ln, k) => { const ts = el('tspan', { x: 0, y: (k - (lines.length - 1) / 2) * fs * 1.25 + fs * 0.35 }, t); ts.textContent = ln; });
    const chars = Math.max(...lines.map((s) => s.length));
    let bw = 0; { let x0 = Infinity, x1 = -Infinity; for (const [px] of V.rings[0]) { if (px < x0) x0 = px; if (px > x1) x1 = px; } bw = x1 - x0; }
    // Shown when the text roughly fits: its width within the shape's extent
    // and its height within the inscribed circle. Sizes are kept per unit of
    // globe radius, so the test still holds while zooming.
    polScalables.push({ g, v: unit(ll[0], ll[1]), wr: Math.min(bw, 4.4 * r) / view.k, hr: 2.6 * r / view.k, tw: chars * (fs * 0.62 + ls), th: lines.length * fs * 1.15 });
  }
  // People names come after the states', so they give way where both fit.
  for (const { p, r } of shown?.peoples || []) {
    if (!capVisible(pj, r.cap)) continue;
    const full = screenRings(pj, r.rings, 1);
    const box = [0, 0, cw, ch];
    let best = null;
    for (const ring of full) { const c = clipRing(ring, box); if (c.length >= 3) { const a = ringArea(c); if (!best || a > best.a) best = { a, rings: [c], poly: [ring] }; } }
    if (!best || best.a < 1800) continue;
    const [x, y, rad] = polylabel(best.rings, Math.max(1.5, Math.sqrt(best.a) / 60));
    const ll = pj.invert(x, y);
    if (!ll) continue;
    const tier = best.a > 90000 ? 1 : best.a > 20000 ? 2 : 3;
    const fs = tier === 1 ? 13 : tier === 2 ? 11 : 9.5;
    const g = el('g', null, gPLbl);
    const tx = el('text', { class: `pplbl l${tier}`, 'text-anchor': 'middle', y: fs * 0.35, style: `fill:var(--pp${p.i})` }, g);
    tx.textContent = p.name;
    let bw = 0; { let x0 = Infinity, x1 = -Infinity; for (const [px] of best.rings[0]) { if (px < x0) x0 = px; if (px > x1) x1 = px; } bw = x1 - x0; }
    polScalables.push({ g, v: unit(ll[0], ll[1]), wr: Math.min(bw, 4.4 * rad) / view.k, hr: 2.6 * rad / view.k, tw: p.name.length * fs * 0.56, th: fs * 1.15 });
  }
  for (const l of staticLabels) l.coll = false;
  apply(view);
  cullLabels();
}
/** Show the map at border date `key`; polity names and capitals follow `nameKey` (a step's own date). */
function setBorders(key, focus, nameKey = key, deferLabels = false) {
  showMap(mapAt(mapData, { key, nameKey, focus }), deferLabels);
}
/** Draw what differs between the map on screen and `next`; returns the changes (mapChanges). */
function showMap(next, deferLabels = false) {
  const c = mapChanges(shown, next, POL);
  const first = !shown;
  shown = next;
  curKey = next.nameKey;
  capitalFocus = next.focus;
  staticLabels.forEach((l, i) => { l.dateOk = next.labels[i]; });
  if (c.names || c.seats || c.labels) syncCapitals();
  if (c.peoples) globe.setPeoples(next.peoples.map(({ p, r }) => ({ rings: r.rings, cap: r.cap, light: p.light, dark: p.dark })));
  if (c.lines) {
    globe.setTreatyLines(next.lines.map((l) => ({ lines: l.vec, cap: l.cap, light: l.light, dark: l.dark })));
    wrap.querySelector('.treaty-key').hidden = !next.lines.length;
  }
  if (c.moves) showMoves(next.moves);
  if (c.water) globe.setWater(next.water);
  if (c.marshes) globe.setMarshes(next.marshes.map((m) => ({ kind: m.kind, rings: m.vec, cap: m.cap })));
  if (c.fills) globe.setOwners(next.owners, next.focus, !first && !reduceMotion);
  if (!deferLabels && (c.fills || c.names || c.seats || c.labels || c.peoples)) placeLabels();
  return c;
}
function swatch(fill, stroke) {
  return `<svg width="18" height="12" aria-hidden="true"><rect x="0.5" y="0.5" width="17" height="11" rx="2" style="fill:${fill};stroke:${stroke || 'var(--line)'}"/></svg>`;
}
function lineSw(ink) {
  return `<svg width="22" height="12" aria-hidden="true" class="side-${ink}"><path d="M1,6H15" style="stroke:var(--mc);stroke-width:3;stroke-linecap:round;fill:none"/><path d="M21,6L14,2.5L15.6,6L14,9.5Z" style="fill:var(--mc)"/></svg>`;
}
function markSw(kind, ink) {
  return `<svg width="18" height="18" viewBox="-9 -9 18 18" aria-hidden="true" class="side-${ink}">${markerShape(kind)}</svg>`;
}
function otherListHTML(v, exclude) {
  const minA = (cw * ch) / 2500;
  return visiblePolities(v).filter((V) => V.sum > minA && (!exclude || !exclude.has(V.o))).slice(0, 48)
    .map((V) => `<span>${swatch(`var(--${exclude ? 'q' : 'p'}${V.o})`)}${esc(polName(POL[V.o]))}</span>`).join('');
}

// ---------- Popover ----------
let selected = null, popItems = [];
function closePop() { pop.hidden = true; if (selected) { selected.classList.remove('sel'); selected = null; } }
function openPop(mi, turned = false) {
  const it = popItems[mi];
  if (!it) return;
  const { m, g, s } = it;
  if (!s.vis && !turned) {
    // On the far side of the globe: turn it round first.
    animateTo(clampView({ lon: m.ll[0], lat: m.ll[1], k: view.k }), 400);
    setTimeout(() => openPop(mi, true), reduceMotion ? 0 : 450);
    return;
  }
  const nearby = nearbyCapitals(s.sx, s.sy, Math.min(7, 8 / S));
  showPopover(g, `<p class="pk">${esc(t(`kind.${m.kind}`))}</p><h3>${esc(m.name)}</h3><p class="pd">${esc(formatDate(m.date))}</p><p>${esc(m.text)}</p>` + seatDetails(nearby));
}
function nearbyCapitals(x,y,radius) {
  return [...capitalNodes.values()].filter(it => Math.hypot(it.x-x,it.y-y) <= radius);
}
function seatDetails(sites) {
  return sites.flatMap(it => it.seats.map(c => '<p>' + esc(describeSeat(c)) + '</p>')).join('');
}
function openCapital(it, point = null) {
  const nearby = point ? nearbyCapitals(...point, 12).filter(other => other !== it) : [];
  showPopover(it.g, `<p class="pk">${esc(t('capital'))}</p>` + seatDetails([it, ...nearby]));
}
function showPopover(g, html) {
  if (selected) selected.classList.remove('sel');
  selected = g; g.classList.add('sel');
  pop.innerHTML = `<button type="button" class="x" aria-label="${esc(t('close'))}">×</button>` + html;
  pop.hidden = false;
  pop.querySelector('.x').addEventListener('click', (e) => { e.stopPropagation(); closePop(); });
  const r = g.querySelector('.hit').getBoundingClientRect(), wr = wrap.getBoundingClientRect();
  const cx = r.left + r.width / 2 - wr.left, cy = r.top + r.height / 2 - wr.top;
  const pw = pop.offsetWidth, ph = pop.offsetHeight;
  const left = Math.min(Math.max(8, cx - pw / 2), wr.width - pw - 8);
  let top = cy - ph - 18;
  if (top < 8) top = Math.min(cy + 18, svg.clientHeight - ph - 8);
  pop.style.left = left + 'px'; pop.style.top = Math.max(8, top) + 'px';
}
pop.addEventListener('click', (e) => e.stopPropagation());
svg.addEventListener('click', (e) => {
  if (dragMoved) return;
  const [x, y] = clientPoint(e.clientX, e.clientY);
  const ll = pj ? pj.invert(x, y) : null;
  const hit = ll ? peopleAt(ll[0], ll[1]) : [];
  const lines = treatyLinesAt(x, y);
  if (!hit.length && !lines.length) { closePop(); return; }
  openPeople(hit, x, y, lines);
});
/** A popover for the peoples at a clicked point, anchored to a point of its own. */
let peopleAnchor = null;
function openPeople(hit, x, y, lines = []) {
  peopleAnchor ||= el('g', { class: 'people-anchor' }, svg);
  peopleAnchor.innerHTML = '<circle class="hit" r="1" fill="none"/>';
  peopleAnchor.setAttribute('transform', `translate(${x.toFixed(1)},${y.toFixed(1)})`);
  const sources = (list) => (list?.length ? `<p class="psrc">${esc(t('peopleSources'))}: ${list.map((s) => s.url ? `<a href="${esc(s.url)}">${esc(s.title)}</a>` : esc(s.title)).join(' · ')}</p>` : '');
  const years = (l) => l.periods.map(([k, e]) => formatYear(yearOf(k)) + '–' + (e ? formatYear(yearOf(e)) : '')).join(', ');
  const html = lines.map((l) => `<p class="pk">${esc(t('treatyLine'))} · ${esc(years(l))}</p><h3>${esc(l.name)}</h3>` +
    (l.note ? `<p>${esc(l.note)}</p>` : '') + sources(l.sources)).join('') +
    hit.map(({ p }) => `<h3>${esc(p.name)}</h3>` +
    (p.note ? `<p>${esc(p.note)}</p>` : '') + sources(p.sources)).join('');
  showPopover(peopleAnchor, html);
}

// ---------- Migrations under way ----------
// Each as chevrons in its people's ink, along the way it went (CONTENT_GUIDE.md, "Peoples").
let moveItems = [];
function showMoves(list) {
  gMoves.textContent = '';
  moveItems = list.map(({ p, m }) => ({ el: el('path', { class: 'move', style: `stroke:var(--pp${p.i})` }, gMoves), line: arcLine(m.path), gap: 15 }));
  if (pj) drawStepGeometry();
}

// ---------- Step layers (arrows, markers, areas) ----------
let arrowItems = [], stepAreas = [], stepFronts = [], journeyLegs = [];
function clearStepLayers() {
  gArrows.textContent = ''; gMarkers.textContent = ''; gOv.textContent = '';
  stepScalables = []; arrowItems = []; stepAreas = []; stepFronts = []; journeyLegs = []; popItems = [];
}
// ---------- A trip's journey ----------
// Each leg a smooth line, not an arrow, for it was no move in a war: by land
// solid, by sea or river dashed (GLOSSARY.md, "Journey"). Both flow the way
// the commander went: the dashes by water, and light dots over the line by
// land. Both run a little to the right of that way, so that a way back lies
// beside the way out; a dot marks the start, the end and each change between
// land and water.
const JOURNEY_SIDE = 2.2;
const journeyClass = (by) => JOURNEY_BY[by];
function buildJourney(journey) {
  const casings = journey.map(() => el('path', { class: 'journey-casing' }, gArrows));
  journeyLegs = journey.map((leg, k) => {
    const line = el('path', { class: journeyClass(leg.by) }, gArrows);
    const flow = journeyClass(leg.by) === 'journey-land' ? el('path', { class: 'journey-flow' }, gArrows) : null;
    return { casing: casings[k], el: line, flow, line: arcLine(leg.line) };
  });
  const stops = [journey[0].line[0], ...journey.slice(1).filter((leg, k) => journeyClass(leg.by) !== journeyClass(journey[k].by)).map((leg) => leg.line[0]), journey.at(-1).line.at(-1)];
  for (const [lon, lat] of stops) {
    const g = el('g', { class: 'journey-stop' }, gArrows);
    el('circle', { r: 2.8 }, g);
    stepScalables.push({ g, v: unit(lon, lat) });
  }
}
/**
 * An SVG path through screen points, curved between them (Catmull-Rom as
 * cubic Béziers), so that a leg shows no corners however far in the map is
 * zoomed.
 */
function curvePath(p) {
  const f = (q) => q[0].toFixed(1) + ',' + q[1].toFixed(1);
  let d = 'M' + f(p[0]);
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c;
    d += 'C' + f([b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6]) + ' ' + f([c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6]) + ' ' + f(c);
  }
  return d;
}
/** A screen line moved `d` pixels to the right of the way it runs. */
function rightOf(piece, d) {
  let nx = 0, ny = 0;
  return piece.map((p, i) => {
    const a = piece[Math.max(0, i - 1)], b = piece[Math.min(piece.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    // Where the line doubles back on itself, it keeps the last way it ran.
    if (len > 1e-6) { nx = -dy / len; ny = dx / len; }
    return [p[0] + nx * d, p[1] + ny * d];
  });
}

/** Re-project the step's areas, fronts and arrows for the current view. */
function drawStepGeometry() {
  if (!pj) return;
  if (moveItems.length) {
    const marks = moveMarks(moveItems.map((t) => ({ pieces: screenLines(pj, [t.line]), gap: t.gap })), pj);
    moveItems.forEach((t, i) => t.el.setAttribute('d', marks[i]));
  }
  for (const leg of journeyLegs) {
    const d = screenLines(pj, [leg.line]).map((piece) => curvePath(rightOf(piece, JOURNEY_SIDE))).join('');
    leg.casing.setAttribute('d', d); leg.el.setAttribute('d', d);
    if (leg.flow) leg.flow.setAttribute('d', d);
  }
  for (const a of stepAreas) a.el.setAttribute('d', ringsPath(pj, a.rings));
  for (const f of stepFronts) f.el.setAttribute('d', linesPath(pj, f.lines));
  for (const a of arrowItems) {
    const pieces = screenLines(pj, [a.line]);
    a.path.setAttribute('d', pieces.map((p) => 'M' + p.map((q) => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join('L')).join(''));
    const n = a.line.length;
    const end = pj.vec(a.line[n - 3], a.line[n - 2], a.line[n - 1]);
    const last = pieces.at(-1);
    if (end[2] > 0 && last?.length > 1) {
      // The head points along the last few pixels of the line.
      const [x, y] = last.at(-1);
      let k = last.length - 2;
      while (k > 0 && Math.hypot(last[k][0] - x, last[k][1] - y) < 4) k--;
      const ang = Math.atan2(y - last[k][1], x - last[k][0]);
      a.head.setAttribute('transform', `translate(${(x + Math.cos(ang) * 6).toFixed(1)},${(y + Math.sin(ang) * 6).toFixed(1)}) rotate(${(ang / RAD).toFixed(1)})`);
      show(a.head, true);
    } else show(a.head, false);
  }
}
function buildStepLayers(war, step) {
  clearStepLayers();
  const inkOf = (sid) => (war.sides.find((s) => s.id === sid) || { ink: 'none' }).ink;
  const sideIdx = (sid) => Math.max(0, war.sides.findIndex((s) => s.id === sid));
  if (step.journey) buildJourney(step.journey);
  for (const ar of step.areas) {
    if (ar.lines) stepFronts.push({ el: el('path', { class: `front side-${inkOf(ar.side)}` }, gOv), lines: vecRings(ar.lines) });
    if (ar.style === 'front' || (!ar.atoms.length && !ar.rings)) continue;
    const rings = ar.atoms.length ? topojson.merge(topo, ar.atoms.map((i) => geoms[i])).coordinates.flat() : [];
    if (ar.rings) rings.push(...ar.rings);
    // A style with a look of its own (.ov-<style>), or a hatch in the side's ink (site/lists.js).
    let cls = 'ov', fill = null;
    if (AREA_STYLES[ar.style] === 'own') {
      cls += ` ov-${ar.style}`;
      if (ar.style === 'pledged') fill = hatch('gold', 45, 'hatch-gold', 2.6, 7);
      else if (ar.style === 'lost') fill = hatch('lost', 45, 'hatch-lost', 1.6, 8);
    } else { const ink = inkOf(ar.side); const rot = HATCH_ROT[sideIdx(ar.side) % 4]; cls += ` ov-hatch side-${ink}`; fill = hatch(`${ink}-${rot}`, rot, 'hatch', 1.8, 7); }
    const p = el('path', { class: cls }, gOv);
    if (fill) p.style.fill = fill;
    if (AREA_STYLES[ar.style] !== 'own') p.classList.add(`side-${inkOf(ar.side)}`);
    stepAreas.push({ el: p, rings: vecRings(rings) });
  }
  // The outcome's land that changed hands, hatched in the winner's ink; the
  // angle turns from one change to the next, so that neighbouring changes
  // to one side can be told apart.
  step.changes?.forEach((c, k) => {
    const ink = inkOf(c.side), rot = HATCH_ROT[k % 4];
    const p = el('path', { class: `ov ov-hatch ov-change side-${ink}` }, gOv);
    p.style.fill = hatch(`${ink}-${rot}`, rot, 'hatch', 1.8, 7);
    stepAreas.push({ el: p, rings: vecRings(topojson.merge(topo, c.atoms.map((i) => geoms[i])).coordinates.flat()) });
  });
  for (const a of step.arrows) {
    const ink = inkOf(a.side);
    const g = el('g', { class: `side-${ink}` }, gArrows);
    // pathLength 1: the draw-in animation works in fractions of the line,
    // whatever its length on screen while the globe turns.
    const p = el('path', { class: 'arrow', pathLength: 1 }, g);
    const hg = el('g', null, g);
    el('path', { d: 'M0,0L-11,-5.5L-8.4,0L-11,5.5Z', class: 'ah' }, hg);
    if (a.label && a.lab) {
      const lg = el('g', null, g);
      const lt = el('text', { class: 'alabel', 'text-anchor': 'middle', y: 4 }, lg);
      lt.textContent = a.label;
      stepScalables.push({ g: lg, v: unit(a.lab[0], a.lab[1]) });
    }
    arrowItems.push({ group: g, path: p, head: hg, phase: a.phase, line: vecRings([a.line])[0] });
  }
  step.markers.forEach((m, mi) => {
    const ink = inkOf(m.side);
    const g = el('g', { class: `marker side-${ink}`, tabindex: '0', role: 'button', 'aria-label': t('markerDescription', { name: m.name, date: formatDate(m.date) }) }, gMarkers);
    const la = labelPlacement(m.lp);
    g.innerHTML = '<circle r="16" class="hit"/><circle r="11.5" class="ring"/>' + markerShape(m.kind) +
      `<text class="mlabel" x="${la.x}" y="${la.y}" text-anchor="${la.a}">${esc(m.name)}</text>`;
    const s = { g, v: unit(m.ll[0], m.ll[1]) };
    stepScalables.push(s);
    g.addEventListener('click', (e) => { e.stopPropagation(); if (!dragMoved) openPop(mi); });
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPop(mi); } });
    popItems.push({ m, g, s });
  });
}
function drawArrows(instant) {
  if (instant || reduceMotion || !arrowItems.length) return;
  const phaseDuration = 700;
  for (const { group, path, head, phase } of arrowItems) {
    path.style.strokeDasharray = '1 1';
    path.style.strokeDashoffset = 1;
    head.style.opacity = 0;
    if (phase !== undefined) group.style.opacity = 0;
  }
  // Commit the hidden state before starting the transitions together.
  gArrows.getBoundingClientRect();
  arrowItems.forEach((a, k) => {
    const phased = a.phase !== undefined;
    const delay = phased ? (a.phase - 1) * phaseDuration : k * 180;
    const drawDuration = phased ? 600 : 1000;
    const headDuration = phased ? 150 : 250;
    const headDelay = phased ? phaseDuration - headDuration : 850;
    if (phased) {
      a.group.style.transition = `opacity 0s linear ${delay}ms`;
      a.group.style.opacity = 1;
    }
    a.path.style.transition = `stroke-dashoffset ${drawDuration}ms cubic-bezier(.4,0,.2,1) ${delay}ms`;
    a.path.style.strokeDashoffset = 0;
    a.head.style.transition = `opacity ${headDuration}ms ease ${delay + headDelay}ms`;
    a.head.style.opacity = 1;
  });
}
// ---------- Explore mode ----------
const exploreEl = $('explore'), storyViewEl = $('storyView');
const yearEl = $('year'), yearOut = $('yearOut'), badge = $('yearbadge');
const timelineEl = yearEl.parentElement;
// The timeline runs from the first border date to the end year in index.html.
// The long slider's scale gives recent centuries more room (site/year-scale.js);
// the dial above it turns through the years one at a time (site/year-dial.js).
const timelineStart = yearOf(borders.keys[0]), timelineEnd = +timelineEl.dataset.end;
const scale = yearScale(timelineStart, timelineEnd);
const yearPrev = $('yprev'), yearNext = $('ynext');
// The timeline can extend beyond the first and last recorded border states.
const borderYears = [...new Set(borders.keys.map(yearOf))];
const timelinePosition = (year) => scale.position(year) * 100 + '%';
const tickMeasure = document.createElement('canvas').getContext('2d');
function renderTicks() {
  const ticks = $('tlTicks'), width = ticks.clientWidth;
  if (!width) return;
  const style = getComputedStyle(ticks);
  tickMeasure.font = `${style.fontSize} ${style.fontFamily}`;
  ticks.innerHTML = sliderTicks(scale, width, (y) => tickMeasure.measureText(formatYear(y)).width)
    .map(({ year: y, at, align }) => `<span class="${align}" style="inset-inline-start:${at * 100}%">${esc(formatYear(y))}</span>`).join('');
}
const dial = new YearDial($('yearDial'), {
  start: timelineStart, end: timelineEnd, format: formatYear,
  // A coast or settle can outlast the year view (a war opened mid-flick): only the year view takes its years.
  onTurn: (y, { scrub }) => {
    if (mode !== 'explore') return;
    cancelAnimationFrame(yearRaf); yearRaf = requestAnimationFrame(() => setYear(y, { scrub, fromDial: true }));
  },
});
dial.setRange(timelineStart, timelineEnd);
new ResizeObserver(() => { dial.resize(); renderTicks(); }).observe(timelineEl);
new MutationObserver(() => dial.draw()).observe(themeRoot, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(forced-colors: active)').addEventListener('change', () => dial.draw());
const countryEl = $('country'), qEl = $('q');
const regionNames = (() => { try { return new Intl.DisplayNames([locale], { type: 'region' }); } catch { return null; } })();
const countryName = (cc) => { if (cc === 'xk') return t('kosovo'); try { return regionNames?.of(cc.toUpperCase()) || cc.toUpperCase(); } catch { return cc.toUpperCase(); } };
const collator = new Intl.Collator(locale);
// Country code -> [region, lon, lat, w, h]; see buildCountries in tools/build.mjs.
const COUNTRIES = B.countries || {};
const regionKey = (r) => 'region' + r[0].toUpperCase() + r.slice(1);
(function fillCountries() {
  const all = new Set();
  for (const w of WARS) for (const c of w.countries) all.add(c);
  // Grouped by world region, regions and countries in alphabetical order.
  const groups = new Map();
  for (const c of all) {
    const r = COUNTRIES[c]?.[0] || 'other';
    (groups.get(r) || groups.set(r, []).get(r)).push([c, countryName(c)]);
  }
  const regions = [...groups.keys()].map((r) => [r, t(regionKey(r))])
    .sort((a, b) => (a[0] === 'other') - (b[0] === 'other') || collator.compare(a[1], b[1]));
  for (const [r, label] of regions) {
    let parent = countryEl;
    if (regions.length > 1) { parent = document.createElement('optgroup'); parent.label = label; countryEl.appendChild(parent); }
    groups.get(r).sort((a, b) => collator.compare(a[1], b[1]))
      .forEach(([c, n]) => { const o = document.createElement('option'); o.value = c; o.textContent = n; parent.appendChild(o); });
  }
})();
// Commanders, in order of birth: the list shows each one's years.
const commanderEl = $('commander');
const COMMANDERS = B.commanders || [];
const commanderById = new Map(COMMANDERS.map((c) => [c.id, c]));
const commanderName = (id) => commanderById.get(id)?.name || id;
for (const c of COMMANDERS) {
  const o = document.createElement('option');
  o.value = c.id;
  o.textContent = t('commanderOption', { commander: c.name, years: formatYears(yearOf(c.b), yearOf(c.d)) });
  commanderEl.appendChild(o);
}
commanderEl.closest('label').hidden = !COMMANDERS.length;
/** The list's filter: a country, a commander, or neither. Picking one clears the other. */
const filter = () => ({ cc: countryEl.value, cm: commanderEl.value });
/** Whether a war is in the filter's list. */
function inFilter(w, { cc, cm } = filter()) {
  return cc ? w.countries.includes(cc) : cm ? !!w.cm?.includes(cm) : true;
}
/** Is [lon, lat] on screen (on the near side of the globe, inside the map)? */
function onScreen(lon, lat) {
  const [x, y, z] = projector(view, cw, ch).point(lon, lat);
  return z > 0 && x >= 0 && x <= cw && y >= 0 && y <= ch;
}
/** Picking a country whose land is out of sight turns the globe to it. */
function showCountry(cc) {
  const c = COUNTRIES[cc];
  if (mode !== 'explore' || !c || c.length < 5 || onScreen(c[1], c[2])) return;
  targetBox = c.slice(1);
  animateTo(fit(targetBox), 900);
}
let mode = null, year = 1648;
$('language').addEventListener('change', () => {
  if (mode === 'explore' && hashT) history.replaceState(null, '', `#/year/${year}`);
}, { capture: true });
// A country's or a commander's lens: their steps from every war, and a
// commander's trips, in reading order (site/lenses.js). The wars' step lists
// must be loaded, and for the commander's trips their file.
const lensItems = (kind, id, commander) => (kind === 'country' ? countrySteps(WARS, id) : commanderSteps(WARS, id, commander.trips.map((s) => ({ w: s.when }))));
function renderTimelineBars() {
  const list = WARS.filter((w) => inFilter(w));
  const lanes = [], bars = [];
  const html = list.map((w) => {
    const a = Math.max(timelineStart, yearOf(w.sk));
    const b = w.end === 'ongoing' ? timelineEnd : Math.min(timelineEnd, yearOf(w.ek));
    bars.push({ a, b });
    let lane = lanes.findIndex((end) => yearsBetween(end, a) > 3); if (lane < 0) { lane = lanes.length; lanes.push(b); } else lanes[lane] = b;
    if (lane > 3) return '';
    return `<span data-a="${a}" data-b="${b}" style="inset-inline-start:${timelinePosition(a)};width:${(scale.position(addYears(b, 1)) - scale.position(a)) * 100}%;top:${lane * 4.5}px" title="${esc(w.name)}"></span>`;
  }).join('');
  $('tlBars').innerHTML = html;
  dial.setBars(bars);
}
function markTimeline() {
  for (const s of $('tlBars').children) s.classList.toggle('a', +s.dataset.a <= year && +s.dataset.b >= year);
}
let listToken = 0;
function renderWarList() {
  const { cc, cm } = filter(), q = searchText(qEl.value.trim());
  const filtered = cc || cm ? WARS.filter((w) => inFilter(w, { cc, cm })) : [];
  let list, head;
  if (q) {
    list = WARS.filter((w) => inFilter(w, { cc, cm }) && searchIndex.get(w.id).some(text => text.includes(q)));
    head = t('searchResults', { count: list.length });
  } else {
    const k0 = keyOfYear(year), k1 = keyOfYear(year, '99-99');
    list = WARS.filter((w) => inFilter(w, { cc, cm }) && w.sk <= k1 && w.ek >= k0);
    head = cc ? t('warsInCountryYear', { year: formatYear(year), country: countryName(cc) })
      : cm ? t('warsInCommanderYear', { year: formatYear(year), commander: commanderName(cm) })
      : t('warsInYear', { year: formatYear(year) });
  }
  // The list shows summaries, search reads every summary, and a country's or
  // commander's view needs every step of their wars. Until those are loaded,
  // show what is known, then draw the list again.
  const token = ++listToken;
  const needed = (q ? WARS : cc || cm ? filtered : list).filter((w) => !w.steps);
  if (needed.length) withDetails(needed).then(() => { if (token === listToken) renderWarList(); }, () => {});
  $('listHead').textContent = head;
  $('warList').innerHTML = list.length ? list.map((w) => {
    const n = w.n;
    const inner = `<span class="wn">${esc(w.name)}</span>${w.tier === 'C' ? `<span class="tier">${esc(t('brief'))}</span>` : ''}<span class="wd">${esc(fmtYears(w))}${n ? ` · ${esc(t('stepCount', { count: n }))}` : ''}</span>${w.summary ? `<span class="ws">${esc(w.summary)}</span>` : ''}`;
    // A catalogue entry without steps has nothing to open: show it as a card.
    return n ? `<li><a href="#/war/${encodeURIComponent(w.id)}">${inner}</a></li>` : `<li><div class="wcard">${inner}${w.sources?.length ? `<span class="wsrc">${w.sources.map((s) => `<a href="${esc(s.url)}">${esc(s.title)}</a>`).join(' · ')}</span>` : ''}</div></li>`;
  }).join('') : `<li class="empty">${esc(t(q ? 'noSearchResults' : 'noWars'))}</li>`;
  const lens = $('lensLink');
  if ((cc || cm) && filtered.every((w) => w.steps)) {
    // A commander's trips count before their file loads.
    const n = cc ? lensItems('country', cc).length : commanderSteps(WARS, cm).length + (commanderById.get(cm)?.n || 0);
    lens.hidden = !n;
    lens.href = `#/${cc ? 'country' : 'commander'}/${encodeURIComponent(cc || cm)}`;
    lens.innerHTML = cc
      ? rich('followCountry', { country: `<b>${esc(countryName(cc))}</b>`, steps: esc(t('stepCount', { count: n })) })
      : rich('followCommander', { commander: `<b>${esc(commanderName(cm))}</b>`, steps: esc(t('stepCount', { count: n })) });
  } else lens.hidden = true;
}
let exploreListKey;
let yearRaf = 0, hashT = 0;
function setYear(y, opts = {}) {
  const token = ++goToken;
  $('storyError').hidden = true;
  year = Math.max(timelineStart, Math.min(timelineEnd, Math.round(y) || 1));
  yearEl.value = scale.position(year);
  if (!opts.fromDial) dial.setYear(year); yearOut.textContent = formatYear(year); badge.textContent = formatYear(year);
  yearEl.setAttribute('aria-valuetext', formatYear(year));
  yearPrev.disabled = year === timelineStart;
  yearNext.disabled = year === timelineEnd;
  timelineEl.style.setProperty('--year-position', timelinePosition(year));
  const key = keyOfYear(year, '12-31');
  closePop();
  renderWarList(); markTimeline();
  // The borders follow when their bucket is loaded (at once if it is).
  const showBorders = () => {
    $('loading')?.remove();
    setBorders(key, null, key, opts.scrub);
    if (opts.scrub) {
      svg.classList.add('scrubbing');
      scheduleLabels();
    }
    const si = borders.index(key);
    $('bsrc').textContent = si >= 0 ? t('borderSource', { source: borders.entry(si).s }) : '';
    const listKey = JSON.stringify([si, cw, ch, datedPolities.map(p => polName(p))]);
    if (listKey !== exploreListKey) {
      const listStates = () => {
        exploreListKey = listKey;
        $('exOtherList').innerHTML = otherListHTML(fit(HOME), null);
        $('exOthers').hidden = !$('exOtherList').innerHTML;
      };
      // Listing the owners on the map works out each one's whole shape, so
      // while the slider moves the list waits until it stops, like the labels.
      clearTimeout(statesT);
      const listed = year;
      if (opts.scrub) statesT = setTimeout(() => { if (mode === 'explore' && year === listed) listStates(); }, 140);
      else listStates();
    }
  };
  if (borders.isReady(key)) showBorders();
  else borders.ready(key).then(() => { if (token === goToken) showBorders(); }, () => {
    if (token !== goToken) return;
    $('loading')?.remove();
    showLoadError('mapError', () => setYear(year, opts));
  });
  if (!opts.noHash) {
    clearTimeout(hashT);
    hashT = setTimeout(() => {
      hashT = 0;
      history.replaceState(null, '', `#/year/${year}`);
    }, 250);
  }
}
yearEl.addEventListener('input', () => { cancelAnimationFrame(yearRaf); yearRaf = requestAnimationFrame(() => setYear(scale.yearAt(+yearEl.value), {scrub:true})); });
// The keys move the long slider a year at a time (ten with Page Up and Down), whatever its scale.
yearEl.addEventListener('keydown', (e) => {
  const back = getComputedStyle(yearEl).direction === 'rtl' ? 1 : -1;
  const step = { ArrowRight: -back, ArrowUp: 1, ArrowLeft: back, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key];
  const to = step ? addYears(year, step) : e.key === 'Home' ? timelineStart : e.key === 'End' ? timelineEnd : null;
  if (to === null) return;
  e.preventDefault();
  setYear(to);
});
yearPrev.addEventListener('click', () => setYear(borderYears.findLast((v) => v < year) ?? timelineStart));
yearNext.addEventListener('click', () => setYear(borderYears.find((v) => v > year) ?? timelineEnd));
countryEl.addEventListener('change', () => {
  if (countryEl.value) commanderEl.value = '';
  renderTimelineBars(); renderWarList(); markTimeline(); showCountry(countryEl.value);
});
commanderEl.addEventListener('change', () => {
  const id = commanderEl.value;
  if (id) countryEl.value = '';
  // A year outside the commander's life moves to the start of their first war.
  const c = commanderById.get(id);
  if (c && (year < yearOf(c.b) || year > yearOf(c.d))) {
    const first = WARS.find((w) => w.cm?.includes(id));
    if (first) setYear(yearOf(first.sk));
  }
  renderTimelineBars(); renderWarList(); markTimeline();
});
qEl.addEventListener('input', renderWarList);

function explore(y) {
  const storyWasVisible = mode === 'story';
  const entering = mode !== 'explore';
  ++goToken;
  cancelAnimationFrame(yearRaf); dial.stop();
  clearTimeout(hashT);
  $('storyError').hidden = true;
  mode = 'explore'; story = null;
  exploreEl.hidden = false; storyViewEl.hidden = true; badge.hidden = false;
  clearStepLayers(); closePop();
  $('footStory').innerHTML = '';
  document.title = t('siteTitle');
  if (entering) {
    cancelAnimationFrame(anim);
    anim = null;
    renderTimelineBars();
  }
  setYear(y ?? year, { noHash: true });
  if (entering) {
    // Back from a war far from the home view, the map stays in that part of
    // the world, zoomed out; otherwise it returns to the home view.
    const was = storyWasVisible ? targetBox : null;
    const far = was && Math.acos(Math.min(1, unit(was[0], was[1]).reduce((sum, v, i) => sum + v * unit(HOME[0], HOME[1])[i], 0))) * R > Math.max(HOME[2], HOME[3]) / 2;
    targetBox = START_BOX || (far ? [was[0], was[1], Math.max(was[2] * 2.5, 2500), Math.max(was[3] * 2.5, 2500)] : HOME.slice());
    const target = fit(targetBox);
    if (!sameView(target, view)) animateTo(target, 400);
    else if (storyWasVisible) placeLabels();
    START_BOX = null;
  }
}
// `?box=x,y,w,h` (km in the authoring projection, see tools/box.mjs) opens
// explore mode on that box; used for review screenshots.
let START_BOX = (() => {
  const b = new URLSearchParams(location.search).get('box');
  const v = b ? b.split(',').map(Number) : [];
  if (v.length !== 4 || !v.every(Number.isFinite)) return null;
  return [...laeaInvert(v[0] + v[2] / 2, v[1] + v[3] / 2), v[2], v[3]];
})();

// ---------- Story mode (one war, or one country's or commander's wars) ----------
const storyEl = $('story'), legendEl = $('legend'), jumpEl = $('jump'), progEl = $('progress');
const prevBtn = $('prev'), nextBtn = $('next');
let story = null, cur = -1, requested = -1, goToken = 0;
/**
 * A story item's step as the step list shows it ({ t: title, d: date }): a
 * war's step from the catalogue, or a commander's trip from their file
 * (story.commander).
 */
function navStep(it, destination = story) {
  if (it.trip === undefined) return warById.get(it.w).steps[it.s];
  const trip = destination.commander.trips[it.trip];
  return { t: trip.title, d: trip.date };
}
/** What a commander's trips are told in: their name, and no sides. */
const tripsOf = (commander) => ({ name: commander.name, sides: [], notes: [], sources: [], steps: commander.trips });
function stepBox(step) {
  const b = step.view;
  if (!b) return HOME.slice();
  return [b[0], b[1], b[2] * 1.08, b[3] * 1.08];
}
function buildNav() {
  jumpEl.innerHTML = ''; progEl.innerHTML = '';
  let group = null, lastW = null;
  story.items.forEach((it, k) => {
    const s = navStep(it);
    if (it.w !== lastW) { group = document.createElement('optgroup'); group.label = it.trip === undefined ? warById.get(it.w).name : story.commander.name; jumpEl.appendChild(group); }
    const o = document.createElement('option');
    o.value = k; o.textContent = t('stepOption', { number: count(k + 1), date: formatDate(s.d), title: s.t });
    group.appendChild(o);
    const b = document.createElement('button');
    b.type = 'button'; b.tabIndex = -1; b.title = t('stepTooltip', { number: count(k + 1), title: s.t });
    if (lastW !== null && it.w !== lastW) b.className = 'newch';
    b.addEventListener('click', () => go(k));
    progEl.appendChild(b);
    lastW = it.w;
  });
}
jumpEl.addEventListener('change', () => go(+jumpEl.value));
prevBtn.addEventListener('click', () => go(requested - 1));
nextBtn.addEventListener('click', () => go(requested + 1));
function renderNav(i) {
  jumpEl.value = String(i);
  Array.prototype.forEach.call(progEl.children, (b, k) => {
    if (k === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    b.classList.toggle('done', k < i);
  });
  prevBtn.disabled = i === 0;
  nextBtn.disabled = i === story.items.length - 1;
}
/** The most changes of hands an outcome's legend names, the largest first; the map shows them all. */
const LEGEND_CHANGES = 8;
/** `commander`: whose trip the step is, or null for a war's step. */
function renderLegend(war, step, commander) {
  const h = [];
  const minA = (cw * ch) / 2500;
  const present = new Set(visiblePolities(fit(stepBox(step))).filter((V) => V.sum > minA).map((V) => V.o));
  const shown = new Set();
  for (const s of war.sides) for (const p of s.polities) if (present.has(p) && !shown.has(p)) { shown.add(p); h.push(`<span>${swatch(`var(--p${p})`)}${esc(polName(POL[p]))}</span>`); }
  const sideOf = (sid) => war.sides.find((s) => s.id === sid);
  for (const ar of step.areas) {
    const s = sideOf(ar.side); const ink = s?.ink || 'none';
    const lab = ar.label || t(`area.${ar.style}`, { side: s?.name });
    let sw;
    if (ar.style === 'gained') sw = swatch('var(--gold-fill)');
    else if (ar.style === 'pledged') sw = swatch(hatch('gold', 45, 'hatch-gold', 2.6, 7), 'var(--gold)');
    else if (ar.style === 'lost') sw = swatch(hatch('lost', 45, 'hatch-lost', 1.6, 8), 'var(--ink)');
    else if (ar.style === 'front') sw = `<svg class="side-${ink}" width="18" height="12" aria-hidden="true"><path d="M1,8 C6,2 11,10 17,4" style="fill:none;stroke:var(--mc);stroke-width:2.6;stroke-linecap:round"/></svg>`;
    else if (ar.style === 'outline') sw = '<svg width="18" height="12" aria-hidden="true"><rect x="1" y="1" width="16" height="10" rx="2" style="fill:none;stroke:var(--ink);stroke-width:1.6;stroke-dasharray:4 2"/></svg>';
    else { const rot = HATCH_ROT[Math.max(0, war.sides.indexOf(s)) % 4]; sw = `<span class="side-${ink}" style="display:inline-flex">${swatch(hatch(`${ink}-${rot}`, rot, 'hatch', 1.8, 7), 'var(--mc)')}</span>`; }
    const html = `<span>${sw}${esc(lab)}</span>`;
    if (!h.includes(html)) h.push(html);
  }
  for (const [k, c] of (step.changes || []).slice(0, LEGEND_CHANGES).entries()) {
    const s = sideOf(c.side), rot = HATCH_ROT[k % 4], ink = s?.ink || 'none', to = polName(POL[c.to]);
    // The old owner by its name before the war, unless the new owner now bears it;
    // then the side that lost it, picked as landChanges picks the winner
    // (Spain's Kingdom of Sardinia → Savoy's).
    const loser = war.sides.find((side) => side.polities.includes(c.from) && !side.polities.includes(c.to));
    const from = c.lost ? sideOf(c.lost)?.name : [polName(POL[c.from], step.before), polName(POL[c.from]), loser?.name].find((n) => n && n !== to) ?? to;
    h.push(`<span><span class="side-${ink}" style="display:inline-flex">${swatch(hatch(`${ink}-${rot}`, rot, 'hatch', 1.8, 7), 'var(--mc)')}</span>${esc(t('landChange', { from, to }))}</span>`);
  }
  const arrowSides = [...new Set(step.arrows.map((a) => a.side))];
  for (const sid of arrowSides) { const s = sideOf(sid); h.push(`<span>${lineSw(s?.ink || 'none')}${esc(step.moveNames?.[sid] || s?.moves || (s ? t('sideMoves', { side: s.name }) : t('moves')))}</span>`); }
  // A trip has no sides, so its markers say nothing of whose success it was.
  const mSides = war.sides.length ? [...new Set(step.markers.filter((m) => m.kind !== 'toll' && m.kind !== 'treaty').map((m) => m.side))] : [];
  for (const sid of mSides) { const s = sideOf(sid); h.push(`<span>${markSw('taken', s?.ink || 'none')}${esc(step.sideNames?.[sid] || s?.success || (s ? t('sideSuccess', { side: s.name }) : t('neutral')))}</span>`); }
  if (commander && step.journey) {
    // A swatch for each kind of line the journey has: by land, by water.
    const swatches = ['journey-land', 'journey-water'].filter((cls) => step.journey.some((leg) => journeyClass(leg.by) === cls))
      .map((cls) => `<svg width="22" height="12" aria-hidden="true"><path d="M2,6H20" class="journey-casing"/><path d="M2,6H20" class="${cls}"/>${cls === 'journey-land' ? '<path d="M2,6H20" class="journey-flow"/>' : ''}</svg>`);
    h.push(`<span>${swatches.join('')}${esc(t('commanderJourney', { commander: commander.name }))}</span>`);
  }
  legendEl.innerHTML = h.join('');
}
function renderStory(i, war, step) {
  const displayed = story;
  const N = story.items.length;
  let h = `<p class="eyebrow"><b>${esc(war.name)}</b> · ${esc(t('stepPosition', { number: count(i + 1), total: count(N) }))} · ${esc(formatDate(step.date))}${step.outcome ? ` · ${esc(t('outcome'))}` : ''}</p>`;
  h += `<h2 class="st">${esc(step.title)}</h2><div class="story">`;
  for (const p of step.body) h += `<p>${esc(p)}</p>`;
  if (step.link) h += `<p class="more"><a href="${esc(step.link.href)}">${esc(step.link.text)}</a></p>`;
  h += '</div>';
  if (step.facts?.length) { h += '<dl class="facts">'; for (const f of step.facts) h += `<dt>${esc(f[0])}</dt><dd>${esc(f[1])}</dd>`; h += '</dl>'; }
  if (step.markers.length) {
    h += `<div class="onmap"><h3>${esc(t('onTheMap'))}</h3><div class="chips">`;
    step.markers.forEach((m, mi) => {
      const ink = (war.sides.find((s) => s.id === m.side) || { ink: 'none' }).ink;
      h += `<button type="button" class="chip side-${ink}" data-mi="${mi}">${markSw(m.kind, ink)}${esc(m.name)}</button>`;
    });
    h += '</div></div>';
  }
  if (step.battle) h += `<p class="watch"><button type="button" class="watchbattle" id="watchBattle">${esc(t('watchBattle'))}: ${esc(step.battle.name)}</button></p>`;
  if (i === 0) h += `<p class="hint">${esc(t('keyboardTip'))}</p>`;
  storyEl.innerHTML = h;
  $('watchBattle')?.addEventListener('click', () => openBattle(step.battle, i));
  if (battleOnOpen && step.battle) { battleOnOpen = false; openBattle(step.battle, i, false); }
  for (const b of storyEl.querySelectorAll('.chip')) {
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      const mi = +b.dataset.mi;
      const r = wrap.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) {
        wrap.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
        setTimeout(() => { if (displayed === story && cur === i) openPop(mi); }, reduceMotion ? 0 : 450);
      } else openPop(mi);
    });
  }
}
// A battle told on its own site (content/battles.yaml), in a full-screen
// overlay over the story. Its own address is the step's, plus /battle.
let battleOnOpen = false;
const battleEl = $('battle'), battleFrame = $('battleFrame');
function openBattle(battle, i, push = true) {
  $('battleTitle').textContent = battle.name;
  battleFrame.title = battle.name;
  battleFrame.src = `${battle.url}?embed=1&theme=${themeRoot.dataset.theme === 'dark' ? 'dark' : 'light'}`;
  battleEl.showModal();
  if (push && story) history.pushState(null, '', `#/${story.kind}/${encodeURIComponent(story.id)}/${i + 1}/battle`);
}
battleEl.addEventListener('close', () => {
  battleFrame.src = 'about:blank';
  if (location.hash.endsWith('/battle')) history.replaceState(null, '', location.hash.replace(/\/battle$/, ''));
  $('watchBattle')?.focus();
});
$('battleClose').addEventListener('click', () => battleEl.close());
// Escape pressed inside the battle's own page: it asks to be closed.
window.addEventListener('message', (e) => {
  if (battleEl.open && e.source === battleFrame.contentWindow && e.data?.type === 'waw-battle-close') battleEl.close();
});
const sourceList = (sources) => `<ul>${sources.map((s) => `<li>${s.url ? `<a href="${esc(s.url)}">${esc(s.title)}</a>` : esc(s.title)}</li>`).join('')}</ul>`;
function renderFooter(war, commander) {
  let h = '';
  if (commander) h += `<h3>${esc(commander.name)}</h3><p>${esc(commander.summary)}</p>${commander.notes.map((n) => `<p>${esc(n)}</p>`).join('')}<h3>${esc(t('sourcesFor', { war: commander.name }))}</h3>${sourceList(commander.sources)}`;
  if (war.notes?.length) h += war.notes.map((n) => `<p>${esc(n)}</p>`).join('');
  if (war.sources?.length) h += `<h3>${esc(t('sourcesFor', { war: war.name }))}</h3>${sourceList(war.sources)}`;
  $('footStory').innerHTML = h;
}
let retryStory;
$('retryStory').addEventListener('click', () => retryStory?.());
/** Say that something could not be loaded (message key), with a retry button. */
function showLoadError(message, retry) {
  $('storyError').firstElementChild.textContent = t(message);
  retryStory = retry;
  $('storyError').hidden = false;
}
async function go(i, instant = false, destination = story, push = false) {
  if (!destination || i < 0 || i >= destination.items.length) return;
  const token = ++goToken;
  clearTimeout(hashT);
  cancelAnimationFrame(yearRaf); dial.stop();
  $('storyError').hidden = true;
  const same = destination === story;
  if (same) {
    requested = i;
    prevBtn.disabled = i === 0;
    nextBtn.disabled = i === story.items.length - 1;
  }
  const it = destination.items[i];
  const commander = destination.commander || null;
  let war;
  try {
    war = it.trip === undefined ? await loadWar(it.w) : tripsOf(commander);
    await Promise.all([borders.ready(war.steps[it.trip ?? it.s].borders), loadFarGeometry()]);
  } catch {
    if (token !== goToken) return;
    if (!mode) explore(year);
    requested = cur;
    if (story) renderNav(cur);
    history.replaceState(null, '', story ? `#/${story.kind}/${encodeURIComponent(story.id)}/${cur + 1}` : `#/year/${year}`);
    showLoadError('storyError', () => go(i, instant, destination, push));
    return;
  }
  if (token !== goToken) return;
  clearTimeout(hashT);
  if (!same) {
    story = destination;
    $('loading')?.remove();
    mode = 'story';
    exploreEl.hidden = true; storyViewEl.hidden = false; badge.hidden = false;
    buildNav();
    const back = $('back');
    const first = story.items[0];
    back.href = `#/year/${yearOf(first.trip === undefined ? warById.get(first.w).sk : first.k)}`;
    back.textContent = story.kind === 'country' ? t('backFromCountry', { country: countryName(story.id) })
      : story.kind === 'commander' ? t('backFromCommander', { commander: commanderName(story.id) }) : t('allWars');
    if (window.matchMedia('(min-width: 900px)').matches) $('others').open = true;
  }
  requested = i;
  const step = war.steps[it.trip ?? it.s];
  closePop();
  cur = i;
  // A trip fades no polity.
  const focus = it.trip === undefined ? new Set(war.sides.flatMap((s) => s.polities)) : null;
  setBorders(step.borders, focus, step.when || step.borders, true);
  buildStepLayers(war, step);
  renderStory(i, war, step);
  if (themeRoot.classList.contains('fullmap')) $('panel').scrollTop = 0;
  renderLegend(war, step, it.trip === undefined ? null : commander);
  renderNav(i);
  renderFooter(war, commander);
  targetBox = stepBox(step);
  $('otherList').innerHTML = otherListHTML(fit(targetBox), focus);
  $('others').hidden = !$('otherList').innerHTML;
  badge.textContent = formatDate(step.date);
  document.title = t('storyTitle', { step: step.title, war: war.name, site: t('siteTitle') });
  history[push ? 'pushState' : 'replaceState'](null, '', `#/${story.kind}/${encodeURIComponent(story.id)}/${i + 1}`);
  drawArrows(instant);
  if (!instant && !reduceMotion) apply(view);
  animateTo(fit(targetBox), instant ? 0 : 400);
}
async function openStory(kind, id, i, push = false) {
  let items;
  const w = kind === 'war' ? warById.get(id) : null;
  if (kind === 'war') {
    if (!w) return explore();
    // A catalogue entry with no steps: show its years and list it there.
    if (!w.n) { location.replace(`#/year/${yearOf(w.sk)}`); return; }
  }
  if (kind === 'commander' && !commanderById.has(id)) return explore();
  // The step list needs the step titles (and a country's or commander's
  // view, every step of their wars). Anything else the reader does meanwhile wins.
  const token = ++goToken;
  const wars = w ? [w] : WARS.filter((war) => inFilter(war, kind === 'country' ? { cc: id } : { cm: id }));
  let commander = null;
  try { [commander] = await Promise.all([kind === 'commander' ? loadCommander(id) : null, withDetails(wars)]); }
  catch {
    if (token !== goToken) return;
    if (!mode) explore(year);
    showLoadError('storyError', () => openStory(kind, id, i, push));
    return;
  }
  if (token !== goToken) return;
  if (w) items = w.steps.map((_, k) => ({ w: id, s: k }));
  else items = lensItems(kind, id, commander);
  if (!items.length) return explore();
  const same = story && story.kind === kind && story.id === id;
  go(Math.max(0, Math.min(items.length - 1, i || 0)), !mode,
    same ? story : { kind, id, items, ...(commander ? { commander } : {}) }, push);
}

// ---------- Keyboard, resize, routing ----------
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!pop.hidden || !themeRoot.classList.contains('fullmap') || /INPUT|SELECT/.test(e.target?.tagName || '')) closePop();
    else setFullMap(false);
    return;
  }
  const tag = (e.target && e.target.tagName) || '';
  if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  const rtl = document.documentElement.dir === 'rtl';
  const delta = (e.key === 'ArrowRight') !== rtl ? 1 : -1;
  if (mode === 'story') { e.preventDefault(); go(requested + delta); }
  if (mode === 'explore') { e.preventDefault(); setYear(addYears(year, delta)); }
});
/** Size the canvases and the area layer to the map. */
function resize() {
  cw = svg.clientWidth || 1; ch = svg.clientHeight || 1;
  globe.resize(cw, ch, Math.min(2, window.devicePixelRatio || 1));
  areasSvg.style.width = cw + 'px'; areasSvg.style.height = ch + 'px';
  apply(clampView(view));
}
new ResizeObserver(() => { if (svg.clientWidth !== cw || svg.clientHeight !== ch) resize(); }).observe(svg);

// ---------- Full-window map ----------
const topbar = $('topbar'), infoToggle = $('infoToggle'), fullBtn = $('zfull');
/** Pixels of the map's width the open drawer covers (0 outside full-window mode or as a bottom sheet). */
function drawerCover() {
  if (!themeRoot.classList.contains('fullmap') || themeRoot.classList.contains('info-closed')) return 0;
  const p = $('panel').getBoundingClientRect();
  return p.width && p.width < cw * 0.7 ? p.width + 20 : 0;
}
function describeFullMap() {
  const on = themeRoot.classList.contains('fullmap');
  const label = t(on ? 'exitFullMap' : 'fullMap');
  fullBtn.setAttribute('aria-label', label);
  fullBtn.title = label;
  fullBtn.setAttribute('aria-pressed', String(on));
  $('fullExit').title = t('exitFullMap');
  infoToggle.setAttribute('aria-expanded', String(!themeRoot.classList.contains('info-closed')));
}
/** Move the year and step bars into the top bar, or back into the panel. */
function placeBars(on) {
  const yearBar = $('yearBar'), stepBar = $('stepBar');
  if (on) topbar.prepend(yearBar, stepBar);
  else { $('explore').prepend(yearBar); $('back').after(stepBar); }
}
function refitAfterLayout() {
  requestAnimationFrame(() => { resize(); closePop(); animateTo(fit(targetBox), anim || reduceMotion ? 0 : 300); });
}
function setFullMap(on) {
  if (on === themeRoot.classList.contains('fullmap')) return;
  themeRoot.classList.toggle('fullmap', on);
  // Start with the drawer open where there is room for it beside the map.
  themeRoot.classList.toggle('info-closed', on && !window.matchMedia('(min-width: 700px)').matches);
  placeBars(on);
  describeFullMap();
  try { localStorage.setItem('europe-at-war.fullmap', on ? '1' : '0'); } catch { /* Storage is optional. */ }
  refitAfterLayout();
  if (!on) wrap.scrollIntoView({ block: 'nearest' });
}
fullBtn.addEventListener('click', () => setFullMap(!themeRoot.classList.contains('fullmap')));
$('fullExit').addEventListener('click', () => setFullMap(false));
infoToggle.addEventListener('click', () => {
  themeRoot.classList.toggle('info-closed');
  describeFullMap();
  refitAfterLayout();
});
if (themeRoot.classList.contains('fullmap')) {
  themeRoot.classList.toggle('info-closed', !window.matchMedia('(min-width: 700px)').matches);
  placeBars(true);
}
describeFullMap();

let resizeT = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeT);
  resizeT = setTimeout(() => {
    animateTo(fit(targetBox), anim ? 400 : 0);
    closePop();
  }, 80);
});
function route() {
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/');
  if (h[3] === 'battle') battleOnOpen = true;
  else if (battleEl.open) battleEl.close();
  if ((h[0] === 'war' || h[0] === 'country' || h[0] === 'commander') && h[1]) openStory(h[0], h[1], (parseInt(h[2], 10) || 1) - 1);
  else explore(h[0] === 'year' && h[1] ? parseInt(h[1], 10) : undefined);
}
// Commit an in-page story link to history when its content is ready.
document.addEventListener('click', e => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const link = e.target.closest('a[href^="#/"]');
  const match = link?.hash.match(/^#\/(war|country|commander)\/([^/]+)(?:\/(\d+))?$/);
  if (!match || link.target || link.hasAttribute('download')) return;
  e.preventDefault();
  if (mode === 'explore' && hashT) {
    clearTimeout(hashT);
    hashT = 0;
    history.replaceState(null, '', `#/year/${year}`);
  }
  openStory(match[1], decodeURIComponent(match[2]), Number(match[3] || 1) - 1, location.hash !== link.hash);
});
window.addEventListener('hashchange', route);
cw = svg.clientWidth || 1; ch = svg.clientHeight || 1;
view = fit(HOME);
resize();
route();
loadFarGeometry().catch(() => setTimeout(() => loadFarGeometry().catch(() => {}), 5000));
loadPeoples().catch(() => setTimeout(() => loadPeoples().catch(() => {}), 5000));
// The shaded relief only shades the map, so it waits for the rest of the
// world and the heat marks, and leaves the first visit's bandwidth to them.
if (B.relief) {
  Promise.allSettled([farGeometry, peoplesLoad]).then(() => {
    const img = new Image();
    img.addEventListener('load', () => globe.setRelief(img, B.relief.bounds));
    img.src = 'relief.webp';
  });
}

document.fonts?.ready.then(() => { capitalWidths.clear(); scheduleLabels(); });
