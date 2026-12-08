// The land that changed hands between a war's sides, as its outcome shows it
// (GLOSSARY.md, "Outcome"; the build draws it on the war's last step).
//   node tools/land-changes.mjs scanian-war                  from just before the war to its end
//   node tools/land-changes.mjs scanian-war 1679-09-26       … to another date
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { dateKey, endOfKey, isDate } from '../site/dates.js';

/**
 * The land that changed hands between a war's sides: atoms whose owners just
 * before `startKey` and on `afterKey` differ, where a side holds the new
 * owner and not the old one. Land passing within one side (a union, a
 * successor state) is not the war's. `sides`: [{ id, owners: owner numbers
 * in `timeline` }]. Returns [{ side, from, to, atoms }], `side` being the
 * winner's (the first side listed that has `to` and not `from`), grouped by
 * who lost and who won, largest first.
 */
export function landChanges(timeline, sides, startKey, afterKey) {
  const winner = (from, to) => sides.find((s) => s.owners.includes(to) && !s.owners.includes(from))?.id;
  let i = timeline.index(startKey);
  if (i >= 0 && timeline.keys[i] === startKey) i--;
  const before = timeline.owners(i), after = timeline.ownersAt(afterKey);
  const theirs = new Set(sides.flatMap((s) => s.owners));
  const groups = new Map();
  for (let a = 0; a < after.length; a++) {
    const from = before[a], to = after[a];
    if (from === to || !theirs.has(from) || !theirs.has(to)) continue;
    const k = `${from}>${to}`;
    if (!groups.has(k)) {
      const side = winner(from, to);
      groups.set(k, side ? { side, from, to, atoms: [] } : null);
    }
    groups.get(k)?.atoms.push(a);
  }
  return [...groups.values()].filter(Boolean).sort((a, b) => b.atoms.length - a.atoms.length);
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
  const file = (await listFiles(join(CONTENT, 'wars'), '.yaml')).find((f) => f === `${id}.yaml` || f.endsWith(`-${id}.yaml`));
  if (!file) { console.error(`no war ${id}`); process.exit(1); }
  const w = await readYAML(join(CONTENT, 'wars', file));
  if (w.end === undefined || w.end === 'ongoing') { console.error(`${id} has not ended`); process.exit(1); }
  if (date !== undefined && !isDate(date)) { console.error(`not a date: ${date} (write 1679, 1679-09 or 1679-09-26)`); process.exit(1); }
  const afterKey = date ? endOfKey(dateKey(date)) : outcomeKey(w);
  if (!afterKey || !dateKey(w.start)) { console.error(`${id}: bad start, end or outcome borders`); process.exit(1); }
  const { timeline } = await contentTimeline();
  const number = new Map(timeline.polities.map((p, n) => [p.id, n]));
  console.log(`${w.name}: from just before ${w.start} to ${afterKey}`);
  const changes = landChanges(timeline, sidesOf(w, (p) => number.get(p)), dateKey(w.start), afterKey);
  for (const c of changes) console.log(`${timeline.polity(c.from).id} → ${timeline.polity(c.to).id}, side ${c.side} (${c.atoms.length}): ${c.atoms.map((a) => timeline.atoms[a]).join(' ')}`);
  if (!changes.length) console.log('no land changed hands between the sides');
}
