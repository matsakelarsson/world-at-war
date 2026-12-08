// The land that changed hands between a war's sides, as its outcome shows it
// (GLOSSARY.md, "Outcome"; the build draws it on the war's last step).
//   node tools/land-changes.mjs scanian-war                  from just before the war to its end
//   node tools/land-changes.mjs scanian-war 1679-09-26       … to another date
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { dateKey, endOfKey, isDate, writtenDate } from '../site/dates.js';

/**
 * The land that changed hands between a war's sides: atoms whose owners just
 * before `startKey` and on `afterKey` differ, where a side holds the new
 * owner and not the old one. Land passing within one side (a union, a
 * successor state) is not the war's. `takenFrom` names a side the map draws
 * no land for (a people without a realm on it): the land near the fighting
 * (`near(atom)`) that passed from no owner to another side is then counted as
 * taken from it, with `from` -1 and `lost` that side. `sides`: [{ id,
 * owners: owner numbers in `timeline` }]. Returns
 * [{ side, from, to, atoms, lost? }], `side` being the winner's (the first
 * side listed that has `to` and not `from`), grouped by who lost and who won,
 * largest first.
 */
export function landChanges(timeline, sides, startKey, afterKey, takenFrom, near = () => true) {
  const winner = (from, to) => sides.find((s) => s.owners.includes(to) && !s.owners.includes(from))?.id;
  let i = timeline.index(startKey);
  while (i >= 0 && timeline.keys[i] === startKey) i--; // several entries may share a key
  const before = timeline.owners(i), after = timeline.ownersAt(afterKey);
  const theirs = new Set(sides.flatMap((s) => s.owners));
  const groups = new Map();
  for (let a = 0; a < after.length; a++) {
    const from = before[a], to = after[a];
    if (from === to || !theirs.has(to) || !(theirs.has(from) || (from < 0 && takenFrom && near(a)))) continue;
    const k = `${from}>${to}`;
    if (!groups.has(k)) {
      const side = winner(from, to), lost = from < 0 ? takenFrom : undefined;
      groups.set(k, side && side !== lost ? { side, from, to, atoms: [], ...(lost ? { lost } : {}) } : null);
    }
    groups.get(k)?.atoms.push(a);
  }
  return [...groups.values()].filter(Boolean).sort((a, b) => b.atoms.length - a.atoms.length);
}

/** How far from the fighting land taken from a side without land may lie, in km. */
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
  const changes = landChanges(timeline, sidesOf(w, (p) => number.get(p)), dateKey(w.start), afterKey, w.outcome?.taken_from, (a) => within(ll.get(timeline.atoms[a]), points));
  if (w.outcome?.land === false) console.log('the outcome has land: false, so the site shades none of this');
  for (const c of changes) console.log(`${c.lost ? `no owner (side ${c.lost})` : timeline.polity(c.from).id} → ${timeline.polity(c.to).id}, side ${c.side} (${c.atoms.length}): ${c.atoms.map((a) => timeline.atoms[a]).join(' ')}`);
  if (!changes.length) console.log('no land changed hands between the sides');
}
