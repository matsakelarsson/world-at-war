// Hand-correct a drafted keyframe: give atoms to a polity in one or more
// keyframes. Use "none" as the polity to leave the atoms unowned.
//
//   node tools/set-owner.mjs <year>[,<year>...] <polity> <atom> [<atom> ...]
//   node tools/set-owner.mjs 1530,1600 russia RU-PSK
//
// Atoms are atom references, as everywhere in the content: "X" is X with its
// splits (a split listed in the keyframe itself keeps its own owner), "X!"
// is X alone, and "XX-" lists every atom of that country one by one.
// Marks the keyframe's source as hand-checked for those atoms.
import { openContent } from './content-store.mjs';

const [years, polity, ...refs] = process.argv.slice(2);
if (!years || !polity || !refs.length) { console.error('usage: node tools/set-owner.mjs <year>[,<year>...] <polity> <atom> [<atom> ...]'); process.exit(1); }
const store = await openContent();
const { byId } = await store.polities();
if (polity === '-') { console.error('write "none" for no owner ("-" is for border events)'); process.exit(1); }
if (polity !== 'none' && !byId.has(polity)) { console.error(`unknown polity ${polity}`); process.exit(1); }
for (const r of refs) if (!store.ref(r)) { console.error(`unknown atom ${r}`); process.exit(1); }
// A country prefix is written out atom by atom; "X" and "X!" are written as given.
const listed = [...new Set(refs.flatMap((r) => (r.endsWith('-') ? store.ref(r).ids : [r])))];
// Giving X replaces any listing of X or X!; giving X! replaces only X!.
const replaced = new Set(listed.flatMap((r) => (r.endsWith('!') ? [r] : [r, `${r}!`])));

for (const y of years.split(',')) {
  const kf = await store.keyframe(y);
  if (!kf) { console.error(`no keyframe for ${y}`); process.exit(1); }
  const owners = {};
  for (const [q, list] of Object.entries(kf.owners)) {
    const keep = list.filter((a) => !replaced.has(a));
    if (keep.length) owners[q] = keep;
  }
  owners[polity] = [...(owners[polity] || []), ...listed].sort();
  let source = kf.source;
  if (!/hand-corrected/.test(source)) source = source.replace(/\(automatic draft, needs checking\)/, '(automatic draft, partly hand-corrected)');
  await store.writeKeyframe({ file: kf.file, date: kf.date, source, owners });
  console.log(`${y}: ${refs.join(' ')} → ${polity}`);
}
