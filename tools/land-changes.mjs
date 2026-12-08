// The land that changed hands between a war's sides, as its outcome shows it
// (GLOSSARY.md, "Outcome"; the build draws it on the war's last step).
//   node tools/land-changes.mjs scanian-war                  from just before the war to its end
//   node tools/land-changes.mjs scanian-war 1679-09-26       … to another date
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { dateKey, endOfKey, isDate, keysWithin, writtenDate } from '../site/dates.js';

/**
 * The land that changed hands between a war's sides: atoms whose owners just
 * before `startKey` (before any entry dated that day, or only by its month or
 * year) and on `afterKey` differ, where a side holds the new
 * owner and not the old one. Land passing within one side (a union, a
 * successor state) is not the war's. `takenFrom` names a side the map draws
 * no land for (a people without a realm on it): the land near the fighting
 * (`near(atom)`) that passed from no owner to another side is then counted as
 * taken from it, with `from` -1 and `lost` that side. With `onlyNear`, land
 * away from the fighting is left out too (it changed hands in another war
 * between the same polities). `sides`: [{ id, owners: owner numbers in
 * `timeline` }]. Returns
 * [{ side, from, to, atoms, lost? }], `side` being the winner's (the first
 * side listed that has `to` and not `from`), grouped by who lost and who won,
 * largest first.
 */
export function landChanges(timeline, sides, startKey, afterKey, takenFrom, near = () => true, onlyNear = false) {
  const winner = (from, to) => sides.find((s) => s.owners.includes(to) && !s.owners.includes(from))?.id;
  // The entries on the day the war starts, and those dated only by its year
  // or month, are part of the war: start from the owners before its year and
  // replay the year's other entries up to the start.
  const onTheStart = new Set(keysWithin(startKey)), yearKey = keysWithin(startKey)[0];
  let i = timeline.index(yearKey);
  while (i >= 0 && timeline.keys[i] === yearKey) i--;
  const before = timeline.owners(i).slice(), after = timeline.ownersAt(afterKey);
  for (let j = i + 1; j < timeline.keys.length && timeline.keys[j] <= startKey; j++) {
    if (onTheStart.has(timeline.keys[j])) continue;
    const c = timeline.entry(j).c;
    for (let n = 0; n < c.length; n += 2) before[c[n]] = c[n + 1];
  }
  const theirs = new Set(sides.flatMap((s) => s.owners));
  const groups = new Map();
  for (let a = 0; a < after.length; a++) {
    const from = before[a], to = after[a];
    if (from === to || !theirs.has(to) || !(theirs.has(from) || (from < 0 && takenFrom)) || ((from < 0 || onlyNear) && !near(a))) continue;
    const k = `${from}>${to}`;
    if (!groups.has(k)) {
      const side = winner(from, to), lost = from < 0 ? takenFrom : undefined;
      groups.set(k, side && side !== lost ? { side, from, to, atoms: [], ...(lost ? { lost } : {}) } : null);
    }
    groups.get(k)?.atoms.push(a);
  }
  return [...groups.values()].filter(Boolean).sort((a, b) => b.atoms.length - a.atoms.length);
}

/** How far from the fighting the land an outcome shades may lie with `taken_from` or `land: near`, in km. */
export const NEAR_KM = 300;

/** Every [lon, lat] of a war's steps: their markers, arrows and areas drawn as lines (an area given as atoms adds none). */
export function warPoints(w) {
  const out = [];
  const walk = (v) => { if (!Array.isArray(v)) { if (v && typeof v === 'object') Object.values(v).forEach(walk); return; }
    if (v.length === 2 && v.every((n) => typeof n === 'number')) out.push(v); else v.forEach(walk); };
  for (const st of w.steps || []) walk([st.markers, st.arrows, st.areas]);
  return out;
}

/** Whether a [lon, lat] lies within `km` of any of `points`. */
export function within(ll, points, km = NEAR_KM) {
  if (!ll) return false;
  const rad = Math.PI / 180, [x, y] = ll;
  return points.some(([lon, lat]) => {
    const h = Math.sin(((lat - y) * rad) / 2) ** 2 + Math.cos(y * rad) * Math.cos(lat * rad) * Math.sin(((lon - x) * rad) / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h)) <= km;
  });
}

/** A war's sides as landChanges takes them, with `number` turning a polity id into an owner number. */
export const sidesOf = (w, number) => (w.sides || []).map((s) => ({ id: s.id, owners: (s.polities || []).map(number).filter((n) => n !== undefined) }));

/** The date key a war's outcome is drawn on: its `borders`, or the war's end, to the end of that period (null for a bad date). */
export function outcomeKey(w) {
  const key = dateKey(w.outcome?.borders ?? w.end) || dateKey(w.end);
  return key && endOfKey(key);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { CONTENT, listFiles, readYAML } = await import('./lib.mjs');
  const { contentTimeline } = await import('./border-resolution.mjs');
  const [id, date] = process.argv.slice(2);
  const file = (await listFiles(join(CONTENT, 'wars'), '.yaml')).find((f) => f === `${id}.yaml` || f.replace(/^(bce)?\d{4}-/, '') === `${id}.yaml`);
  if (!file) { console.error(`no war ${id}`); process.exit(1); }
  const w = await readYAML(join(CONTENT, 'wars', file));
  if (w.end === undefined || w.end === 'ongoing') { console.error(`${id} has not ended`); process.exit(1); }
  if (date !== undefined && !isDate(date)) { console.error(`not a date: ${date} (write 1679, 1679-09 or 1679-09-26)`); process.exit(1); }
  const afterKey = date ? endOfKey(dateKey(date)) : outcomeKey(w);
  if (!afterKey || !dateKey(w.start)) { console.error(`${id}: bad start, end or outcome borders`); process.exit(1); }
  const { openContent } = await import('./content-store.mjs');
  const store = await openContent();
  const { timeline } = await contentTimeline({ store });
  const ll = new Map(store.atoms.map((a) => [a.id, a.ll])), points = warPoints(w);
  const number = new Map(timeline.polities.map((p, n) => [p.id, n]));
  console.log(`${w.name}: from just before ${w.start} to the end of ${writtenDate(afterKey)}`);
  const near = (a) => within(ll.get(timeline.atoms[a]), points);
  const changes = landChanges(timeline, sidesOf(w, (p) => number.get(p)), dateKey(w.start), afterKey, w.outcome?.taken_from, near, w.outcome?.land === 'near');
  if (w.outcome?.land === false) console.log('the outcome has land: false, so the site shades none of this');
  if (w.outcome?.land === 'near') {
    const all = landChanges(timeline, sidesOf(w, (p) => number.get(p)), dateKey(w.start), afterKey, w.outcome?.taken_from, near);
    const dropped = all.flatMap((c) => c.atoms).filter((a) => !near(a));
    console.log(`the outcome has land: near, so the site leaves out ${dropped.length ? `these, far from the fighting: ${dropped.map((a) => timeline.atoms[a]).join(' ')}` : 'nothing here'}`);
  }
  for (const c of changes) {
    const far = c.atoms.filter((a) => !near(a));
    console.log(`${c.lost ? `no owner (side ${c.lost})` : timeline.polity(c.from).id} → ${timeline.polity(c.to).id}, side ${c.side} (${c.atoms.length}): ${c.atoms.map((a) => timeline.atoms[a]).join(' ')}`);
    if (far.length) console.log(`  more than ${NEAR_KM} km from the fighting (${far.length}): ${far.map((a) => timeline.atoms[a]).join(' ')}`);
  }
  if (!changes.length) console.log('no land changed hands between the sides');
}
