// List the source strings a locale has not translated yet, straight from the
// content: it runs the build's checks (tools/build.mjs, nothing is written).
//   node tools/locale-todo.mjs sv                  everything missing
//   node tools/locale-todo.mjs sv --catalogue      war names, summaries, sides, sources, step titles and dates
//   node tools/locale-todo.mjs sv --map            map strings only
//   node tools/locale-todo.mjs sv --wars           war strings only
// Prints JSON: { map: { <category>: [source…] }, wars: { <war id>: [source…] } }.
// Strings without letters (years, numbers) are left out: they need no translation.
import { build } from './build.mjs';

const args = process.argv.slice(2);
const code = args.find((a) => !a.startsWith('--'));
if (!code) { console.error('usage: node tools/locale-todo.mjs <locale> [--catalogue|--map|--wars]'); process.exit(1); }
const only = (flag) => args.includes(flag);
const wantMap = !only('--wars') && !only('--catalogue') || only('--map') || only('--catalogue');
const wantWars = !only('--map');

const { translations } = await build({ check: true, quiet: true });
const locale = translations.find((l) => l.code === code);
if (!locale) { console.error(`unknown locale ${code} (known: ${translations.map((l) => l.code).join(', ')})`); process.exit(1); }
const sortedById = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
const out = {
  map: wantMap ? locale.missing.map : {},
  wars: wantWars ? sortedById(only('--catalogue') ? locale.missing.catalogue : locale.missing.wars) : {},
};
console.log(JSON.stringify(out, null, 1));
