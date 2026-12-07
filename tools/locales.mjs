// The locale compiler: the translations in content/locales/<code>/ checked
// against the English text the site shows.
//
//   const locales = await loadLocales(err);                 read the files
//   const sources = { map: mapStrings(…), known, wars };    what there is to translate
//   const { locales: compiled, problems } = compileTranslations(locales, sources);
//   const files = localeFiles(compiled, { borderChunks, … }); [[path, text], …]
//
// compileTranslations writes and prints nothing. Each compiled locale lists
// its stale translations (whose English text is gone) and the strings still
// missing a translation, so the build, locale-todo and locale-prune all get
// them from the same place.
import { mkdir, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { CONTENT, exists, listFiles, readYAML } from './lib.mjs';
import { defaultLocale, locales, matchLocale } from '../site/locales/index.js';
import { isDate } from '../site/dates.js';
import { localizeCatalogue, localizeCommander, localizeMap, localizeWar, translateText } from '../site/localized-content.js';

/** The placeholders in a text ("{count}"), each once, sorted: a translation must have the same. */
export const placeholders = (text) => [...new Set(String(text).match(/\{\w+\}/g))].sort().join(' ');
/** Whether a source string needs translating at all: years, numbers and content dates ("c. -2300", shown in each language) do not. */
const needsTranslation = (text) => !isDate(text) && /\p{L}/u.test(text);
const isDirectory = (path) => stat(path).then(info => info.isDirectory()).catch(error => {
  if (error.code !== 'ENOENT') throw error;
  return false;
});
const isMapping = (value) => value && typeof value === 'object' && !Array.isArray(value);

function validateMessages(err) {
  const base = locales[defaultLocale].messages;
  for (const [code, { messages, dir }] of Object.entries(locales)) {
    if (matchLocale(code) !== code || !['ltr', 'rtl'].includes(dir)) err(`Invalid locale metadata for ${code}`);
    const categories = new Intl.PluralRules(code).resolvedOptions().pluralCategories;
    for (const key of Object.keys(messages)) if (!Object.hasOwn(base, key)) err(`Locale ${code}: unknown message ${key}`);
    for (const [key, reference] of Object.entries(base)) {
      const value = messages[key];
      const validText = (text, original) => typeof text === 'string' &&
        (key === 'contentFallback' || text.trim()) && placeholders(original) === placeholders(text);
      if (typeof reference === 'string') {
        if (!validText(value, reference)) err(`Locale ${code}: invalid message ${key}`);
      } else if (!isMapping(value) || categories.some(form => !validText(value[form], reference[form] ?? reference.other)) ||
                 Object.entries(value).some(([form, text]) => !categories.includes(form) || !validText(text, reference[form] ?? reference.other))) {
        err(`Locale ${code}: invalid plural forms for ${key}`);
      }
    }
  }
}

/**
 * A translation file's mapping, checked: the entries whose key is a source
 * text and whose translation is not empty. `stale(key)` is told of keys that
 * are no source text.
 */
function dictionary(value, isSource, where, err, stale) {
  if (!isMapping(value)) {
    err(`${where}: expected a mapping from source text to translation`);
    return {};
  }
  const entries = [];
  for (const [key, text] of Object.entries(value)) {
    if (!isSource(key)) { err(`${where}: unknown source text ${JSON.stringify(key)}`); stale(key); }
    else if (typeof text !== 'string' || !text.trim()) err(`${where}: missing translation for ${JSON.stringify(key)}`);
    else entries.push([key, text]);
  }
  return Object.fromEntries(entries);
}

export async function loadLocales(err) {
  validateMessages(err);
  const root = join(CONTENT, 'locales');
  if (await isDirectory(root)) {
    for (const entry of await readdir(root, { withFileTypes: true })) {
      if (entry.isDirectory() && (!Object.hasOwn(locales, entry.name) || entry.name === defaultLocale)) {
        err(`Unknown translation directory ${entry.name}`);
      }
    }
  }
  return Promise.all(Object.keys(locales).filter(code => code !== defaultLocale).map(async code => {
    const folder = join(root, code);
    const mapFile = join(folder, 'map.yaml');
    const map = await exists(mapFile) ? await readYAML(mapFile) : {};
    const warsFolder = join(folder, 'wars');
    const wars = new Map();
    if (await isDirectory(warsFolder)) for (const name of await listFiles(warsFolder, '.yaml')) {
      wars.set(name.slice(0, -5), await readYAML(join(warsFolder, name)));
    }
    return { code, map, wars };
  }));
}

/**
 * What there is to translate in a war: every string the reader sees, and
 * those of them in the catalogue (name, summary, sides, sources, step titles
 * and dates), for `locale-todo --catalogue`.
 */
export function warStrings(war) {
  const strings = new Set(), catalogue = new Set();
  localizeWar(structuredClone(war), (value) => { if (value !== '') strings.add(String(value)); return value; });
  const add = (value) => { if (value != null && value !== '') catalogue.add(String(value)); };
  add(war.name); add(war.summary);
  for (const side of war.sides) add(side.name);
  for (const source of war.sources || []) add(source.title);
  for (const step of war.steps) { add(step.title); add(step.date); }
  return { strings, catalogue };
}

/** The map's strings by category (site/localized-content.js): { category: Set }. */
export function mapStrings(borders, labels) {
  const strings = {};
  localizeMap(structuredClone(borders), structuredClone(labels), (category, value) => {
    (strings[category] ??= new Set()).add(value);
    return value;
  });
  return strings;
}

/**
 * Check every locale's translations against the sources:
 *   map:   { category: Set }  the map's strings (mapStrings)
 *   known: { category: Set }  more keys that are not stale: the names of
 *                             polities that are never on the map
 *   wars:  Map(id -> { strings, catalogue (warStrings), entry: { name, detail } })
 * Returns { locales, problems }: problems are the build's error messages, and
 * each locale is
 *   { code, map: { category: dictionary }, wars: Map(id -> dictionary),
 *     names, details, notes, stories,       what the language's files are made of
 *     stale: [{ file, category?, key? }],   translations whose source is gone
 *                                           (no key: the whole war or category)
 *     missing: { map, wars, catalogue } }   source strings with no translation yet
 */
export function compileTranslations(locales, { map: mapSources, known = {}, wars: warSources }) {
  const problems = [];
  const err = (message) => problems.push(message);
  const out = locales.map(({ code }) => ({
    code, map: {}, wars: new Map(), names: {}, details: new Map(), notes: new Map(), stories: [],
    stale: [], missing: { map: {}, wars: {}, catalogue: {} },
  }));
  // Wars first, war by war, as the build meets them.
  for (const [id, { strings, entry }] of warSources) {
    locales.forEach((locale, i) => {
      if (!locale.wars.has(id)) return;
      const c = out[i];
      const text = dictionary(locale.wars.get(id), (key) => strings.has(key), `Locale ${c.code}, war ${id}`, err,
        (key) => c.stale.push({ file: `wars/${id}.yaml`, key }));
      c.wars.set(id, text);
      if (Object.hasOwn(text, entry.name)) c.names[id] = text[entry.name];
      const { name, ...details } = localizeCatalogue({ name: entry.name, ...structuredClone(entry.detail) }, (value) => translateText(text, value));
      c.details.set(id, details);
      c.stories.push(id);
    });
  }
  locales.forEach((locale, i) => {
    const c = out[i];
    for (const id of locale.wars.keys()) if (!warSources.has(id)) { err(`Locale ${c.code}: unknown war ${id}`); c.stale.push({ file: `wars/${id}.yaml` }); }
    if (!isMapping(locale.map)) err(`Locale ${c.code}: expected a mapping in map.yaml`);
    else {
      for (const [category, value] of Object.entries(locale.map)) {
        if (!Object.hasOwn(mapSources, category)) { err(`Locale ${c.code}: unknown map category ${category}`); c.stale.push({ file: 'map.yaml', category }); continue; }
        const isSource = (key) => mapSources[category].has(key) || !!known[category]?.has(key);
        c.map[category] = dictionary(value, isSource, `Locale ${c.code}, map ${category}`, err, (key) => c.stale.push({ file: 'map.yaml', category, key }));
      }
    }
    c.notes = new Map(Object.entries(c.map.borderSources || {}));
    // Missing: what the reader would see in English.
    for (const [category, strings] of Object.entries(mapSources)) {
      const list = [...strings].filter((s) => needsTranslation(String(s)) && !Object.hasOwn(c.map[category] || {}, s));
      if (list.length) c.missing.map[category] = list;
    }
    for (const [id, { strings, catalogue }] of warSources) {
      const text = c.wars.get(id) || {};
      const todo = (set) => [...set].filter((s) => needsTranslation(s) && !Object.hasOwn(text, s));
      const all = todo(strings), cat = todo(catalogue);
      if (all.length) c.missing.wars[id] = all;
      if (cat.length) c.missing.catalogue[id] = cat;
    }
  });
  return { locales: out, problems };
}

/**
 * The files of each language: its war translations, its index (map strings,
 * war names, translated stories), its copies of data/peoples.json and of the
 * commanders' files, and its copies of the bucket files, with translated
 * border notes and catalogue details. The index keeps only the names of polities on the map
 * (`shippedNames`). Returns [[path under dist/, text], …].
 */
export function localeFiles(compiled, { borderChunks, catalogueFiles, peoples = [], lines = [], commanders = [], shippedNames }) {
  const files = [];
  const sorted = (object) => Object.fromEntries(Object.entries(object).sort(([a], [b]) => a.localeCompare(b)));
  for (const { code, map, wars, names, details, notes, stories } of compiled) {
    for (const [id, text] of wars) files.push([`data/locales/${code}/wars/${id}.json`, JSON.stringify(text)]);
    const { borderSources, peopleNotes = {}, treatyLines = {}, treatyNotes = {}, commanders: commanderText = {}, ...index } = map;
    // People names and notes, and colonial treaty lines, go to the language's copy of data/peoples.json.
    const peopleText = { polities: { ...map.polities }, peopleNotes, treatyLines, treatyNotes };
    if (index.polities) index.polities = Object.fromEntries(Object.entries(index.polities).filter(([k]) => shippedNames.has(k)));
    const translated = { polities: [], peoples: structuredClone(peoples), lines: structuredClone(lines) };
    localizeMap(translated, { labels: [] }, (category, value) => translateText(peopleText[category], value));
    files.push([`data/locales/${code}/peoples.json`, JSON.stringify({ peoples: translated.peoples, lines: translated.lines })]);
    // Commanders: the index has their names, and each one's file its summary, trails, trips and sources.
    const commanderNames = Object.fromEntries(commanders.filter((c) => Object.hasOwn(commanderText, c.name)).map((c) => [c.name, commanderText[c.name]]));
    if (Object.keys(commanderNames).length) index.commanders = commanderNames;
    for (const commander of commanders) {
      files.push([`data/locales/${code}/commanders/${commander.id}.json`, JSON.stringify(localizeCommander(structuredClone(commander), (value) => translateText(commanderText, value)))]);
    }
    files.push([`data/locales/${code}/index.json`, JSON.stringify({ map: index, names: sorted(names), stories: [...stories].sort() })]);
    for (const [bucket, chunk] of borderChunks) {
      const entries = chunk.entries.map((entry) => (notes.has(entry.s) ? { ...entry, s: notes.get(entry.s) } : entry));
      files.push([`data/locales/${code}/borders/${bucket}.json`, JSON.stringify({ ...chunk, entries })]);
    }
    for (const [bucket, entries] of catalogueFiles) {
      files.push([`data/locales/${code}/catalogue/${bucket}.json`, JSON.stringify(Object.fromEntries(entries.map(([id, detail]) => [id, details.get(id) || detail])))]);
    }
  }
  return files;
}

export async function prepareLocaleOutput(locales, out) {
  await Promise.all(locales.flatMap(({ code }) => ['wars', 'catalogue', 'borders', 'commanders'].map(dir => mkdir(join(out, 'data', 'locales', code, dir), { recursive: true }))));
}
