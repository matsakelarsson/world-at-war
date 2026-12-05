// List atom owners on a date, straight from the content (no build needed).
//   node tools/owners-at.mjs 1772-01-01                 all polities
//   node tools/owners-at.mjs 1772-01-01 poland prussia  only these
//   node tools/owners-at.mjs 1772-01-01 --atoms 'PL-|LT-'   atoms matching a regex
import { contentTimeline } from './border-resolution.mjs';
import { dateKey } from '../site/dates.js';
const args = process.argv.slice(2);
const date = args.shift();
const k = dateKey(date);
if (!k) { console.error(`not a date: ${date} (write 1772, 1772-01 or 1772-01-01)`); process.exit(1); }
const ai = args.indexOf('--atoms'); const re = ai >= 0 ? new RegExp(args.splice(ai, 2)[1]) : null;
const { timeline } = await contentTimeline();
const own = timeline.ownersAt(k);
const by = new Map();
timeline.atoms.forEach((id, i) => { if (re && !re.test(id)) return; const p = own[i] < 0 ? '-' : timeline.polity(own[i]).id; (by.get(p) || by.set(p, []).get(p)).push(id); });
for (const [p, l] of [...by].sort()) if (!args.length || args.includes(p)) console.log(`${p} (${l.length}): ${l.join(' ')}`);
