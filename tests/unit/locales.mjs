// No build needed: node --test tests/unit/locales.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { compileTranslations, localeFiles, mapStrings, placeholders, warStrings } from '../../tools/locales.mjs';

const war = (id, name, step) => ({
  id, name, summary: `About ${name}`, notes: {}, sources: [{ title: 'A book' }],
  sides: [{ name: 'Us', moves: 'Our moves', success: '' }],
  steps: [{ title: step, date: '1700', body: ['A paragraph.'], facts: [], markers: [], arrows: [], areas: [], sideNames: {}, moveNames: {} }],
});
const entry = (w) => ({ name: w.name, detail: { summary: w.summary, steps: w.steps.map((s) => ({ t: s.title, d: s.date })) } });
const w1 = war('w1', 'War one', 'Step one'), w2 = war('w2', 'War two', 'Step two');
const sources = {
  map: mapStrings({ polities: [{ name: 'Alpha', names: [['1600-00-00', 'Old Alpha']] }], timeline: [{ s: 'A note' }] }, { labels: [{ t: 'Sea' }, { t: '1648' }], capitals: [] }),
  known: { polities: new Set(['War actor']) },
  wars: new Map([w1, w2].map((w) => [w.id, { ...warStrings(w), entry: entry(w) }])),
};
const sv = {
  code: 'sv',
  map: { polities: { Alpha: 'Alfa', 'War actor': 'Krigare', Gone: 'Borta' }, labels: { Sea: '' }, nope: {}, borderSources: { 'A note': 'En anteckning' } },
  wars: new Map([['w1', { 'War one': 'Krig ett', 'Step one': 'Steg ett', 'Rewritten': 'Omskrivet' }], ['w9', {}]]),
};

test('one rule for placeholders: the same names, each counted once, in any order', () => {
  assert.equal(placeholders('{count} wars in {year}'), placeholders('{year}: {count} krig'));
  assert.equal(placeholders('{a} and {a}'), placeholders('{a}'));
  assert.notEqual(placeholders('{count} wars'), placeholders('krig'));
});

test('what there is to translate in a war and on the map', () => {
  const { strings, catalogue } = warStrings(w1);
  assert.ok(strings.has('A paragraph.') && strings.has('Our moves') && !strings.has(''));
  assert.deepEqual([...catalogue], ['War one', 'About War one', 'Us', 'A book', 'Step one', '1700']);
  assert.deepEqual(Object.fromEntries(Object.entries(sources.map).map(([k, v]) => [k, [...v]])),
    { polities: ['Alpha', 'Old Alpha'], borderSources: ['A note'], labels: ['Sea', '1648'] });
});

test('problems are worded as the build prints them, wars first', () => {
  const { problems } = compileTranslations([sv], sources);
  assert.deepEqual(problems, [
    'Locale sv, war w1: unknown source text "Rewritten"',
    'Locale sv: unknown war w9',
    'Locale sv, map polities: unknown source text "Gone"',
    'Locale sv, map labels: missing translation for "Sea"',
    'Locale sv: unknown map category nope',
  ]);
});

test('stale translations: keys whose source is gone, and whole wars or categories', () => {
  const [{ stale }] = compileTranslations([sv], sources).locales;
  assert.deepEqual(stale, [
    { file: 'wars/w1.yaml', key: 'Rewritten' },
    { file: 'wars/w9.yaml' },
    { file: 'map.yaml', category: 'polities', key: 'Gone' },
    { file: 'map.yaml', category: 'nope' },
  ]);
});

test('missing translations: source strings with letters and no translation', () => {
  const [{ missing }] = compileTranslations([sv], sources).locales;
  assert.deepEqual(missing.map, { polities: ['Old Alpha'], labels: ['Sea'] });
  assert.deepEqual(Object.keys(missing.wars), ['w1', 'w2']);
  assert.ok(!missing.wars.w1.includes('Step one') && missing.wars.w1.includes('A paragraph.'));
  assert.deepEqual(missing.catalogue.w1, ['About War one', 'Us', 'A book']);
});

test('the language\'s files: war translations, index, peoples and bucket copies', () => {
  const [compiled] = compileTranslations([sv], sources).locales;
  assert.deepEqual(compiled.map.polities, { Alpha: 'Alfa', 'War actor': 'Krigare' });
  const files = new Map(localeFiles([compiled], {
    borderChunks: new Map([['1500', { start: 0, base: [-1], entries: [{ d: '1500', s: 'A note', c: [0, 0] }] }]]),
    catalogueFiles: new Map([['1700', [['w1', entry(w1).detail], ['w2', entry(w2).detail]]]]),
    peoples: [{ name: 'War actor', ranges: [] }], lines: [],
    shippedNames: new Set(['Alpha']),
  }));
  assert.deepEqual([...files.keys()], ['data/locales/sv/wars/w1.json', 'data/locales/sv/peoples.json', 'data/locales/sv/index.json', 'data/locales/sv/borders/1500.json', 'data/locales/sv/catalogue/1700.json']);
  // No file for w9, which is no war. The index has only the names of polities
  // on the map; peoples use them all.
  assert.deepEqual(JSON.parse(files.get('data/locales/sv/index.json')), { map: { polities: { Alpha: 'Alfa' }, labels: {} }, names: { w1: 'Krig ett' }, stories: ['w1'] });
  assert.equal(JSON.parse(files.get('data/locales/sv/peoples.json')).peoples[0].name, 'Krigare');
  assert.equal(JSON.parse(files.get('data/locales/sv/borders/1500.json')).entries[0].s, 'En anteckning');
  const catalogue = JSON.parse(files.get('data/locales/sv/catalogue/1700.json'));
  assert.equal(catalogue.w1.steps[0].t, 'Steg ett');
  assert.equal(catalogue.w2.steps[0].t, 'Step two');
});
