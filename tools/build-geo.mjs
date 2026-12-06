// Builds the base map geometry, in longitude and latitude, for the globe.
//  .cache/ne/*.geojson + content/borders/splits/*.geojson
//    -> site-data/atoms.topo.json   objects: atoms, world, lakes, rivers
//    -> content/borders/atoms.json  (atom index: id, name, country, interior point)
//
// Atoms are Natural Earth admin-1 regions, optionally cut by hand-made splits.
// A split is a GeoJSON polygon (lon/lat) with properties {id, from, name}. The
// part of atom `from` inside the polygon becomes atom `id` (by convention
// `<from>~<suffix>`); the rest keeps the id `from`.
//
// Every admin-1 region in the world is an atom, except Antarctica. Those with
// land inside DATA_CLIP (the curated core, see projection.mjs) keep the most
// detail; the rest of the world is simplified more, to keep the download small.
// `world` is the land left over (Antarctica, slivers), with no owner; it is cut
// into 30° tiles so that no polygon is larger than a hemisphere, which the
// globe's horizon handling relies on (site/globe.js).
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import mapshaper from 'mapshaper';
import polygonClipping from 'polygon-clipping';
import { projectRaw, unproject, mapCoords, DATA_CLIP } from './projection.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// Natural Earth names that are wrong for the polygon they label.
// Natural Earth's Eritrean regions carry each other's names (ER-DU holds Massawa, ER-SK Keren).
const NAME_FIX = { 'MD-RE': 'Rîbnița', 'AZ-LAN': 'Lachin', 'ER-DU': 'Northern Red Sea', 'ER-AN': 'Maekel', 'ER-MA': 'Debub', 'ER-SK': 'Anseba', 'GY-UD': 'Upper Takutu-Upper Essequibo', 'GY-UT': 'Upper Demerara-Berbice', 'PA-1': 'Bocas del Toro' };
const CACHE = join(ROOT, '.cache');
const PREFILTER = [-75, 0, 130, 90]; // lon/lat box that covers DATA_CLIP
// Simplification in metres: atoms in the curated core and the water near them,
// atoms elsewhere, and the land and water that belong to no atom.
const DETAIL = 1400, MID = +(process.env.GEO_MID || 5000), COARSE = 8000;
// Rivers near the core: nearly the coasts' detail, as battles are seen up
// close (lakes keep DETAIL, their shores are also the atoms' coasts).
const RIVER = +(process.env.GEO_RIVER || 1500);
const NO_ATOMS = new Set(['ATA']); // Antarctica stays plain land
const TILE = 30;

const readJSON = async (p) => JSON.parse(await readFile(p, 'utf8'));

function bboxOf(geom) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  mapCoords(geom, (c) => { if (c[0] < x0) x0 = c[0]; if (c[0] > x1) x1 = c[0]; if (c[1] < y0) y0 = c[1]; if (c[1] > y1) y1 = c[1]; return c; });
  return [x0, y0, x1, y1];
}
const overlaps = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
const toMulti = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
const fromMulti = (mp) => (mp.length === 1 ? { type: 'Polygon', coordinates: mp[0] } : { type: 'MultiPolygon', coordinates: mp });
const collection = (features) => ({ type: 'FeatureCollection', features: features.map(({ properties, geometry }) => ({ type: 'Feature', properties, geometry })) });

async function loadSplits() {
  const dir = join(ROOT, 'content/borders/splits');
  let files = [];
  try { files = (await readdir(dir)).filter((f) => f.endsWith('.geojson')); } catch {}
  const out = [];
  for (const f of files.sort()) {
    const fc = await readJSON(join(dir, f));
    for (const ft of fc.features) {
      const { id, from } = ft.properties || {};
      if (!id || !from) throw new Error(`${f}: split feature needs properties.id and properties.from`);
      out.push({ ...ft.properties, file: f, geometry: ft.geometry });
    }
  }
  return out;
}

/** Cut polygons into TILE° cells (planar in lon/lat, which is what the cells are). */
function tile(features) {
  const out = [];
  for (const f of features) {
    const [x0, y0, x1, y1] = bboxOf(f.geometry);
    const fits = Math.floor(x0 / TILE) === Math.floor((x1 - 1e-9) / TILE) && Math.floor(y0 / TILE) === Math.floor((y1 - 1e-9) / TILE);
    if (fits) { out.push(f); continue; }
    const poly = toMulti(f.geometry);
    for (let x = Math.floor(x0 / TILE) * TILE; x < x1; x += TILE) {
      for (let y = Math.floor(y0 / TILE) * TILE; y < y1; y += TILE) {
        const cell = [[[x, y], [x + TILE, y], [x + TILE, y + TILE], [x, y + TILE], [x, y]]];
        const part = polygonClipping.intersection(poly, cell);
        if (part.length) out.push({ properties: f.properties, geometry: fromMulti(part) });
      }
    }
  }
  return out;
}

async function main() {
  const ne = await readJSON(join(CACHE, 'ne/admin1.geojson'));
  const seen = new Map();
  let atoms = [];
  for (const ft of ne.features) {
    if (!ft.geometry || NO_ATOMS.has(ft.properties.adm0_a3)) continue;
    const p = ft.properties;
    let id = /^[A-Z]{2}-[A-Z0-9]{1,4}$/.test(p.iso_3166_2 || '') ? p.iso_3166_2 : p.adm1_code;
    if (seen.has(id)) id = p.adm1_code;
    if (seen.has(id)) throw new Error('duplicate atom id ' + id);
    seen.set(id, true);
    atoms.push({ id, name: NAME_FIX[id] || p.name_en || p.name || id, country: p.adm0_a3, admin: p.admin, geometry: ft.geometry });
  }

  // Apply splits (in lon/lat).
  const splits = await loadSplits();
  for (const s of splits) {
    const parent = atoms.find((a) => a.id === s.from);
    if (!parent) throw new Error(`split ${s.id}: no atom ${s.from}`);
    const cutter = toMulti(s.geometry);
    const inside = polygonClipping.intersection(toMulti(parent.geometry), cutter);
    const outside = polygonClipping.difference(toMulti(parent.geometry), cutter);
    if (!inside.length) { console.warn(`split ${s.id}: does not overlap ${s.from}`); continue; }
    if (outside.length) parent.geometry = fromMulti(outside);
    else atoms = atoms.filter((a) => a !== parent);
    atoms.push({ id: s.id, name: s.name || s.id, country: parent.country, admin: parent.admin, parent: s.from, geometry: fromMulti(inside) });
  }

  // Which atoms have land inside DATA_CLIP (the core, in full detail), and
  // their interior points: in the authoring projection's km for the core, in
  // longitude and latitude elsewhere (the projection is badly stretched far
  // from Europe).
  const inPrefilter = atoms.filter((a) => overlaps(bboxOf(a.geometry), PREFILTER));
  const projected = collection(inPrefilter.map((a) => ({ properties: { id: a.id }, geometry: mapCoords(a.geometry, (c) => projectRaw(c)) })));
  const bbox = `${DATA_CLIP.x0},${DATA_CLIP.y0},${DATA_CLIP.x1},${DATA_CLIP.y1}`;
  const insideClip = async (extra) => new Set(JSON.parse((await mapshaper.applyCommands([
    '-i atoms.json snap', `-clip bbox=${bbox}`, '-simplify interval=1.4 keep-shapes planar',
    extra, '-clean', '-o format=geojson atoms.json',
  ].join(' '), { 'atoms.json': projected }))['atoms.json']).features.filter((f) => f.geometry).map((f) => f.properties.id));
  const core = await insideClip('-filter-slivers min-area=4');
  // Regions inside the core too small to see (Naftalan, Kökar) are left out, as they always were.
  // A region that only grazes the core's edge (Kidal, Tagant) is kept, as a region outside it.
  const within = new Set(projected.features.filter((f) => { const [x0, y0, x1, y1] = bboxOf(f.geometry);
    return x0 >= DATA_CLIP.x0 && y0 >= DATA_CLIP.y0 && x1 <= DATA_CLIP.x1 && y1 <= DATA_CLIP.y1; }).map((f) => f.properties.id));
  const tiny = new Set([...await insideClip('')].filter((id) => !core.has(id) && within.has(id)));
  atoms = atoms.filter((a) => !tiny.has(a.id));
  const ptsOut = await mapshaper.applyCommands('-i atoms.json -points inner -o format=geojson pts.json', { 'atoms.json': collection(projected.features.filter((f) => core.has(f.properties.id))) });
  const pts = new Map(JSON.parse(ptsOut['pts.json']).features.map((f) => [f.properties.id, unproject(f.geometry.coordinates)]));
  const farOut = await mapshaper.applyCommands('-i atoms.json -points inner -o format=geojson pts.json',
    { 'atoms.json': collection(atoms.filter((a) => !core.has(a.id)).map((a) => ({ properties: { id: a.id }, geometry: a.geometry }))) });
  for (const f of JSON.parse(farOut['pts.json']).features) pts.set(f.properties.id, f.geometry.coordinates);
  const kept = new Set(atoms.map((a) => a.id));

  // Land: the atoms, whole, and the rest of the world (Natural Earth countries,
  // dissolved, minus the atoms), simplified together so that they share edges.
  const admin0 = await readJSON(join(CACHE, 'ne/admin0.geojson'));
  const land = await mapshaper.applyCommands([
    '-i atoms.json world.json combine-files snap',
    '-clean target=atoms',
    '-dissolve target=world',
    '-erase atoms target=world',
    '-explode target=world',
    '-filter-slivers gap-width=1km remove-empty target=world',
    '-filter "this.area > 20e6" target=world',
    '-each "kind=\'w\'" target=world',
    '-merge-layers target=atoms,world force name=land',
    `-simplify variable interval="kind == 'w' ? ${COARSE} : core ? ${DETAIL} : ${MID}" keep-shapes`,
    // Small rings go, except in atoms outside the core: there they may be all
    // there is of an island state (the Maldives, Bermuda).
    `-each "grp = kind == 'a' && !core ? 'far' : 'near'"`,
    '-split grp',
    '-filter-slivers min-area=4km2 keep-shapes target=near',
    '-merge-layers target=near,far force name=land',
    // Overlaps left by simplifying go to the first feature, so an atom always
    // beats the world land around it, however small the atom.
    '-clean overlap-rule=min-id',
    '-split kind',
    '-o format=geojson precision=0.000001 land.json',
  ].join(' '), {
    'atoms.json': collection(atoms.map((a) => ({ properties: { id: a.id, kind: 'a', core: core.has(a.id) ? 1 : 0 }, geometry: a.geometry }))),
    'world.json': collection(admin0.features.filter((f) => f.geometry).map((f) => ({ properties: {}, geometry: f.geometry }))),
  });
  const layers = Object.values(land).map((text) => JSON.parse(text).features);
  const atomFeatures = layers.find((fs) => fs[0]?.properties.kind === 'a').filter((f) => f.geometry);
  const worldFeatures = layers.find((fs) => fs[0]?.properties.kind === 'w').filter((f) => f.geometry);
  if (atomFeatures.length !== kept.size) { const have = new Set(atomFeatures.map((f) => f.properties.id)); throw new Error(`land: atoms lost: ${[...kept].filter((id) => !have.has(id)).join(' ')}`); }

  // Lakes and rivers: those near the atoms in detail, the rest of the world
  // coarser. Each keeps its Natural Earth rank `r` (0 the largest, 12 the
  // smallest), which the globe uses to show the finer ones only when zoomed
  // in. Reservoirs keep the year their dam was finished (`y`), and historic
  // lakes are marked `h`: content/water.yaml dates them (build.mjs).
  const near = (g) => overlaps(bboxOf(g), PREFILTER);
  const read = async (file) => (await readJSON(join(CACHE, `ne/${file}.geojson`))).features.filter((f) => f.geometry);
  // Sources are [file, highest rank kept near the core, elsewhere].
  const pick = async (sources) => {
    const out = [];
    for (const [file, nearRank, farRank] of sources) {
      for (const f of await read(file)) {
        const n = near(f.geometry), r = +f.properties.scalerank;
        // The few historic lakes keep their detail anywhere: Lake Texcoco is the scene of a siege.
        if (r <= (n ? nearRank : farRank)) out.push({ p: f.properties, geometry: f.geometry, r, far: n || file === 'lakes_historic' ? 0 : 1 });
      }
    }
    return out;
  };
  const simplify = async (file, list, props, extra, detail) => {
    const out = await mapshaper.applyCommands(`-i ${file}.json -simplify variable interval="far ? ${COARSE} : ${detail}" keep-shapes ${extra} -o format=geojson precision=0.000001 ${file}.json`,
      { [`${file}.json`]: collection(list.map((x) => ({ properties: { ...props(x), r: x.r, far: x.far }, geometry: x.geometry }))) });
    return JSON.parse(out[`${file}.json`]).features.filter((f) => f.geometry);
  };
  const lakeList = await pick([['lakes', 9, 6], ['lakes_europe', 11, -1], ['lakes_historic', 9, 9]]);
  const lakes = await simplify('lakes', lakeList, ({ p }) => (p.featurecla === 'Reservoir' ? { name: p.name || p.dam_name || p.name_alt || p.note, y: p.year > 0 ? p.year : 0 }
    : /^Historic/i.test(p.featurecla) ? { name: p.name, h: 1 } : { name: p.name }), '-filter "this.area > 10e6"', DETAIL);
  const inRing = ([x, y], ring) => {
    let odd = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) odd = !odd;
    }
    return odd;
  };
  const shapes = lakes.map((f) => ({ f, box: bboxOf(f.geometry), polys: toMulti(f.geometry) }));
  const inShape = (pt, l) => pt[0] >= l.box[0] && pt[0] <= l.box[2] && pt[1] >= l.box[1] && pt[1] <= l.box[3] &&
    l.polys.some((rings) => inRing(pt, rings[0]) && !rings.slice(1).some((h) => inRing(pt, h)));
  // A lake that lies in a historic lake (today's Aral Sea in the old one) is
  // what is left of it, or its dry bed: `after`, the historic lake's name.
  const historic = shapes.filter((l) => l.f.properties.h);
  for (const l of shapes) {
    if (l.f.properties.h || l.f.properties.y != null) continue;
    const pts = l.polys.map((rings) => rings[0]).flat();
    const old = historic.find((hl) => pts.filter((pt) => inShape(pt, hl)).length * 2 > pts.length);
    if (old) l.f.properties.after = old.f.properties.name;
  }
  // Natural Earth runs each river on through its lakes as centre lines. Where
  // a lake is drawn, its centre line is left out, except in a reservoir or a
  // historic lake: there it is the river when the lake is not on the map
  // (`in`: the lake, as content/water.yaml names it). Where no lake is drawn
  // (one too small to keep), it is kept as river. A lake shows at the zoom
  // of the finest river it swallows (its rank is at most theirs), so the
  // river never breaks off at a lake not yet drawn.
  const keyOf = ({ y, h, name }) => (h ? 'historic:' + name : y != null ? 'reservoir:' + name : null);
  const lakeAt = (pt) => shapes.find((l) => inShape(pt, l));
  // A centre line cut into runs, each in one lake or in none; a segment belongs
  // to the lake its first point is in, else to the lake its second point is in.
  const centreRuns = (x) => {
    const out = [];
    for (const line of x.geometry.type === 'LineString' ? [x.geometry.coordinates] : x.geometry.coordinates) {
      const at = line.map(lakeAt);
      let run = null;
      for (let i = 0; i + 1 < line.length; i++) {
        const lake = at[i] || at[i + 1] || null;
        if (!run || run.lake !== lake) { if (run) out.push(run); run = { lake, pts: [line[i]] }; }
        run.pts.push(line[i + 1]);
      }
      if (run) out.push(run);
    }
    for (const { lake } of out) if (lake) lake.f.properties.r = Math.min(lake.f.properties.r, x.r);
    return out.filter((r) => !r.lake || keyOf(r.lake.f.properties))
      .map((r) => ({ ...x, geometry: { type: 'LineString', coordinates: r.pts }, ...(r.lake ? { in: keyOf(r.lake.f.properties) } : {}) }));
  };
  const riverList = (await pick([['rivers', 9, 7], ['rivers_europe', 11, -1], ['rivers_north_america', 10, 10]]))
    .flatMap((x) => (x.p.featurecla === 'Lake Centerline' ? centreRuns(x) : [x]));
  const rivers = await simplify('rivers', riverList, (x) => ({ name: x.p.name || '', ...(x.in != null ? { in: x.in } : {}) }), '', RIVER);

  const strip = (fs, keep) => collection(fs.map((f) => ({ properties: Object.fromEntries(keep.map((k) => [k, f.properties[k]])), geometry: f.geometry })));
  const out = await mapshaper.applyCommands([
    '-i atoms.json world.json lakes.json combine-files snap snap-interval=0.000002',
    // Tile edges must come out as shared arcs, or the globe draws them as coast.
    '-clean target=world',
    '-o format=topojson quantization=200000 atoms.topo.json target=*',
  ].join(' '), {
    'atoms.json': strip(atomFeatures, ['id']),
    'world.json': strip(tile(worldFeatures), []),
    'lakes.json': strip(lakes, ['name', 'r', 'y', 'h', 'after']),
  });
  const topo = JSON.parse(out['atoms.topo.json']);
  // Rivers get arcs of their own, in the same quantized grid: built into the
  // land's topology, every river that a border follows would cut that
  // border's arcs at each shared point, and the file would grow by a third.
  const { scale: [kx, ky], translate: [tx, ty] } = topo.transform;
  const riverArc = (line) => {
    const arc = [];
    let px = 0, py = 0;
    for (const [lon, lat] of line) {
      const x = Math.round((lon - tx) / kx), y = Math.round((lat - ty) / ky);
      if (arc.length && x === px && y === py) continue;
      arc.push([x - px, y - py]); px = x; py = y;
    }
    if (arc.length < 2) return null;
    topo.arcs.push(arc);
    return topo.arcs.length - 1;
  };
  topo.objects.rivers = { type: 'GeometryCollection', geometries: rivers.flatMap((f) => {
    const arcs = (f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates).map(riverArc).filter((a) => a != null);
    if (!arcs.length) return [];
    const { name, r, in: res } = f.properties;
    return [{ type: arcs.length === 1 ? 'LineString' : 'MultiLineString', arcs: arcs.length === 1 ? [arcs[0]] : arcs.map((a) => [a]),
      properties: { name, r, ...(res != null ? { in: res } : {}) } }];
  }) };
  for (const k of ['atoms', 'world', 'lakes', 'rivers']) if (!topo.objects[k]) throw new Error('missing object ' + k);
  for (const g of topo.objects.world.geometries) delete g.properties;

  const index = atoms.map((a) => {
    const ll = pts.get(a.id);
    const xy = projectRaw(ll);
    return { id: a.id, name: a.name, country: a.country, admin: a.admin, ...(a.parent ? { parent: a.parent } : {}),
      xy: xy.map((v) => Math.round(v * 10) / 10), ll: ll.map((v) => Math.round(v * 1e4) / 1e4) };
  }).sort((a, b) => a.id.localeCompare(b.id));

  await mkdir(join(ROOT, 'site-data'), { recursive: true });
  await writeFile(join(ROOT, 'site-data/atoms.topo.json'), JSON.stringify(topo));
  await writeFile(join(ROOT, 'content/borders/atoms.json'), '[\n' + index.map((a) => JSON.stringify(a)).join(',\n') + '\n]\n');
  await writeFile(join(ROOT, 'content/borders/countries.json'), countryTable(admin0));
  const size = Buffer.byteLength(JSON.stringify(topo));
  const count = (k) => topo.objects[k].geometries.length;
  console.log(`atoms: ${index.length} (${splits.length} splits), world: ${count('world')}, lakes: ${count('lakes')}, rivers: ${count('rivers')}`);
  console.log(`atoms.topo.json: ${(size / 1e6).toFixed(2)} MB`);
}

// The country filter groups countries by world region: the UN M49
// subregions as Natural Earth gives them, merged into eleven groups.
const REGION_OF = {
  'Northern Europe': 'europe', 'Western Europe': 'europe', 'Southern Europe': 'europe', 'Eastern Europe': 'europe',
  'Western Asia': 'westernAsia', 'Central Asia': 'centralAsia', 'Southern Asia': 'southernAsia',
  'Eastern Asia': 'easternAsia', 'South-Eastern Asia': 'southeastAsia', 'Northern Africa': 'northernAfrica',
  'Eastern Africa': 'subSaharanAfrica', 'Middle Africa': 'subSaharanAfrica', 'Southern Africa': 'subSaharanAfrica', 'Western Africa': 'subSaharanAfrica',
  'Northern America': 'northernAmerica', 'Central America': 'latinAmerica', 'Caribbean': 'latinAmerica', 'South America': 'latinAmerica',
  'Australia and New Zealand': 'oceania', 'Melanesia': 'oceania', 'Micronesia': 'oceania', 'Polynesia': 'oceania',
};
// Territories without an ISO code of their own count as the state they are
// recognised as part of, as on the base map.
const ISO_OF = { SOL: 'SO', CYN: 'CY' };
/** content/borders/countries.json: Natural Earth country (ADM0_A3) -> [ISO code, region], for every country, with atoms or not. */
function countryTable(admin0) {
  const rows = [];
  for (const { properties: q } of admin0.features) {
    const iso = ISO_OF[q.ADM0_A3] || (q.ISO_A2_EH !== '-99' ? q.ISO_A2_EH : null);
    rows.push([q.ADM0_A3, [iso ? iso.toLowerCase() : null, REGION_OF[q.SUBREGION] || null]]);
  }
  rows.sort(([a], [b]) => a.localeCompare(b));
  return '{\n' + rows.map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n}\n';
}

main().then(() => import('./treaty-lines.mjs')).catch((e) => { console.error(e); process.exit(1); });
