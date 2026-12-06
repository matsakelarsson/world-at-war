// Draft heat marks (content/peoples/) from the peoples in the
// historical-basemaps snapshots.
//
//   node tools/draft-peoples.mjs <out-name> <lon0,lat0,lon1,lat1> [years…]
//   node tools/draft-peoples.mjs north-america -170,24,-50,84 800 1200 1500 1700
//
// Takes every snapshot feature whose interior point is inside the box and
// whose name is not a polity (curated or auto, by id or alias, except auto
// polities, which are often peoples). Each shape is simplified to about 20 km
// and its largest rings kept. Shapes of the same name in several snapshots
// become dated ranges. Writes content/peoples/drafts/<out-name>.yaml, which
// the build does not read: curate entries and move them into a topic file in
// content/peoples/. The output is a starting point; historical-basemaps names
// are often misspelled, and its shapes are coarse.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import mapshaper from 'mapshaper';
import YAML from 'yaml';
import { ROOT, CONTENT, slug, hashColor, hbFile } from './lib.mjs';
import { openContent, draftName } from './content-store.mjs';
import { contentTimeline } from './border-resolution.mjs';

const [name, boxArg, ...yearArgs] = process.argv.slice(2);
if (!name || !boxArg) { console.error('usage: node tools/draft-peoples.mjs <out-name> <lon0,lat0,lon1,lat1> [years…]'); process.exit(1); }
const [x0, y0, x1, y1] = boxArg.split(',').map(Number);
const years = yearArgs.length ? yearArgs.map(Number) : [800, 1200, 1500, 1700];
const MAX_POINTS = 48;

// A state is a curated polity that holds land on the map at some time; a
// polity that never does (a war side) is taken as the people's id.
const store = await openContent();
const { byId, alias } = await store.polities();
const { timeline } = await contentTimeline({ store });
const onMap = new Set([...timeline.holders()].map((o) => timeline.polity(o).id));
const names = await store.draftNames();
const polityOf = (n) => alias.get(n) || (byId.has(slug(n)) ? slug(n) : null);
// Names that draft-names.yaml says fail the state test are peoples, and names
// it drafts as a polity are states, as in tools/draft-keyframes.mjs.
const isState = (n, year) => {
  const rule = draftName(names, n, year);
  if (rule.none) return false;
  if (rule.as) return true;
  const id = polityOf(n); return id && !byId.get(id).auto && onMap.has(id);
};

const peoples = new Map();
for (const year of years) {
  const hb = JSON.parse(await readFile(join(ROOT, '.cache/hb', hbFile(year)), 'utf8'));
  const features = hb.features.filter((f) => f.geometry && f.properties.NAME && !isState(f.properties.NAME, year));
  const input = { type: 'FeatureCollection', features: features.map((f) => ({ type: 'Feature', properties: { NAME: f.properties.NAME }, geometry: f.geometry })) };
  const out = await mapshaper.applyCommands('-i in.json -explode -filter-slivers min-area=200km2 -simplify interval=20000 keep-shapes -o format=geojson precision=0.01 out.json', { 'in.json': JSON.stringify(input) });
  const shapes = new Map();
  for (const f of JSON.parse(out['out.json']).features) {
    if (!f.geometry) continue;
    const ring = f.geometry.coordinates[0];
    const [cx, cy] = ring.reduce(([a, b], [x, y]) => [a + x / ring.length, b + y / ring.length], [0, 0]);
    if (cx < x0 || cx > x1 || cy < y0 || cy > y1) continue;
    (shapes.get(f.properties.NAME) || shapes.set(f.properties.NAME, []).get(f.properties.NAME)).push(ring);
  }
  for (const [n, rings] of shapes) {
    // Largest rings first, at most three, thinned to MAX_POINTS points in all.
    const area = (r) => Math.abs(r.reduce((s, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return s + x * v - u * y; }, 0) / 2);
    const kept = rings.sort((a, b) => area(b) - area(a)).slice(0, 3).filter((r, i) => i === 0 || area(r) > 0.3);
    const total = kept.reduce((s, r) => s + r.length, 0);
    const step = Math.max(1, Math.ceil(total / MAX_POINTS));
    const thin = kept.map((r) => r.slice(0, -1).filter((_, i) => i % step === 0)).filter((r) => r.length >= 3);
    if (!thin.length) continue;
    const pid = polityOf(n), id = pid && !onMap.has(pid) ? pid : slug(n);
    const p = peoples.get(id) || peoples.set(id, { id, name: pid ? byId.get(pid).name : n, color: pid ? byId.get(pid).color : hashColor(id), countries: [], note: '', sources: [{ title: `historical-basemaps ${hbFile(year).replace('.geojson', '')}`, url: 'https://github.com/aourednik/historical-basemaps' }], ranges: [] }).get(id);
    p.ranges.push({ from: year < 0 ? String(year) : String(year).padStart(4, '0'), shape: thin.length === 1 ? thin[0] : thin });
  }
}
const dir = join(CONTENT, 'peoples/drafts');
await mkdir(dir, { recursive: true });
const list = [...peoples.values()].sort((a, b) => a.id.localeCompare(b.id));
const doc = YAML.stringify(list, { flowCollectionPadding: false, lineWidth: 0 })
  .replace(/shape:\n((?:\s+- .*\n)+)/g, (m) => m); // keep YAML's own layout
await writeFile(join(dir, `${name}.yaml`), `# Drafts from historical-basemaps (${years.join(', ')}), not read by the build.\n# Curate an entry, then move it into a topic file in content/peoples/.\n` + doc);
console.log(`${list.length} peoples drafted to content/peoples/drafts/${name}.yaml`);
for (const p of list) console.log(`${p.id}: ${p.ranges.map((r) => r.from).join(' ')}`);
