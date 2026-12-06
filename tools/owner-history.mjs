// Owner history of atoms, straight from the content (no build needed).
//   node tools/owner-history.mjs 'IS-|FRO' [from-year] [to-year]
// Prints each change: date, atom, new owner, and the entry's source.
import { contentTimeline } from './border-resolution.mjs';
import { yearOfKey } from '../site/dates.js';
const [pat, from, to] = process.argv.slice(2);
const re = new RegExp(pat);
const { timeline } = await contentTimeline();
for (const t of timeline.entries()) {
  const y = yearOfKey(t.k);
  if ((from !== undefined && y < +from) || (to !== undefined && y > +to)) continue;
  const by = new Map();
  for (let j = 0; j < t.c.length; j += 2) {
    const id = timeline.atoms[t.c[j]];
    if (!re.test(id)) continue;
    const p = t.c[j + 1] < 0 ? '-' : timeline.polity(t.c[j + 1]).id;
    (by.get(p) || by.set(p, []).get(p)).push(id);
  }
  if (by.size) console.log(`${t.d}  ${[...by].map(([p, l]) => `${p}: ${l.length > 8 ? l.length + ' atoms' : l.join(' ')}`).join('; ')}  [${String(t.s).slice(0, 50)}]`);
}
