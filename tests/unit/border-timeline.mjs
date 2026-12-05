// No build needed: node --test tests/unit/border-timeline.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { BorderTimeline } from '../../site/border-timeline.js';
import { dateKey, inPeriod } from '../../site/dates.js';

// Three atoms, two polities, changes in three centuries.
const polities = [{ id: 'alpha' }, { id: 'beta' }];
const atoms = ['A', 'B', 'C'];
const entries = [
  { k: '1500-00-00', d: '1500', s: 'first', c: [0, 0, 1, 0] },
  { k: '1550-06-01', d: '1550-06-01', s: 'second', c: [2, 1] },
  { k: '1600-00-00', d: '1600', s: 'third', c: [0, 1] },
  { k: '1700-00-00', d: '1700', s: 'fourth', c: [1, -1, 2, 0] },
];
const memory = () => BorderTimeline.fromEntries({ polities, atoms, entries });
/** The same timeline as the site has it: bucket files fetched one at a time. */
function fetched(starts = ['1500', '1600', '1700']) {
  const files = memory().buckets(starts);
  const asked = [];
  const timeline = BorderTimeline.fromBuckets({
    polities, atoms: atoms.length, keys: entries.map((e) => e.k), buckets: starts,
    load: async (bucket) => { asked.push(bucket); return structuredClone(files.get(bucket)); },
  });
  return { timeline, asked };
}

test('dateKey makes sortable keys and rejects what is not a date', () => {
  assert.equal(dateKey('1658'), '1658-00-00');
  assert.equal(dateKey('1658-02'), '1658-02-00');
  assert.equal(dateKey(800), '0800-00-00');
  for (const bad of ['1648-5', 'soon', '', null, undefined]) assert.equal(dateKey(bad), null, String(bad));
});

test('a period includes its start and excludes its end', () => {
  assert.ok(inPeriod('1100-00-00', '1100-00-00', '1300-00-00'));
  assert.ok(!inPeriod('1300-00-00', '1100-00-00', '1300-00-00'));
  assert.ok(inPeriod('2000-00-00', '1100-00-00', null));
});

test('owners on a date: before the first change, on a change, between changes', () => {
  const t = memory();
  assert.deepEqual([...t.ownersAt('1499-12-31')], [-1, -1, -1]);
  assert.deepEqual([...t.ownersAt('1500-00-00')], [0, 0, -1]);
  assert.deepEqual([...t.ownersAt('1650-00-00')], [1, 0, 1]);
  assert.deepEqual([...t.ownersAt('1999-00-00')], [1, -1, 0]);
  assert.equal(t.polity(1).id, 'beta');
  assert.equal(t.polity(-1), null);
});

test('fetched in buckets, the owners are the same on every date, across bucket boundaries', async () => {
  const t = memory();
  for (const key of ['1499-00-00', '1500-00-00', '1599-12-31', '1600-00-00', '1650-00-00', '1700-00-00', '1999-00-00']) {
    const { timeline } = fetched();
    await timeline.ready(key);
    assert.deepEqual([...timeline.ownersAt(key)], [...t.ownersAt(key)], key);
  }
});

test('ready(key) fetches only the bucket the date is in, once', async () => {
  const { timeline, asked } = fetched();
  assert.ok(!timeline.isReady('1650-00-00'));
  await Promise.all([timeline.ready('1650-00-00'), timeline.ready('1600-00-00')]);
  assert.deepEqual(asked, ['1600']);
  assert.ok(timeline.isReady('1650-00-00') && !timeline.isReady('1550-06-01'));
  assert.equal(timeline.entry(timeline.index('1650-00-00')).s, 'third');
  assert.throws(() => timeline.entries(), /not loaded/);
  await timeline.ready();
  assert.deepEqual(asked.sort(), ['1500', '1600', '1700']);
  assert.deepEqual(timeline.entries().map((e) => e.s), entries.map((e) => e.s));
});

test('a bucket file has the owners before its first change', () => {
  const files = memory().buckets(['1500', '1600', '1700']);
  assert.deepEqual([...files.keys()], ['1500', '1600', '1700']);
  assert.deepEqual(files.get('1500'), { start: 0, base: [-1, -1, -1], entries: entries.slice(0, 2).map(({ d, s, c }) => ({ d, s, c })) });
  assert.deepEqual(files.get('1600').base, [0, 0, 1]);
  assert.deepEqual(files.get('1700').base, [1, 0, 1]);
});

test('each atom\'s owners through time, and the polities that ever hold land', () => {
  const t = memory();
  assert.deepEqual(t.periods()[0].map(({ from, to, owner }) => [from, to, owner]), [['1500-00-00', '1600-00-00', 0], ['1600-00-00', '9999-99-99', 1]]);
  assert.deepEqual(t.periods()[1].map(({ owner }) => owner), [0, -1]);
  assert.deepEqual([...t.holders()].sort(), [0, 1]);
});

test('renumbered into another list of polities, no owner stays no owner', () => {
  const t = memory().renumbered(new Map([[0, 1], [1, 0]]), [{ id: 'beta' }, { id: 'alpha' }]);
  assert.deepEqual([...t.ownersAt('1999-00-00')], [0, -1, 1]);
  assert.equal(t.polity(0).id, 'beta');
});
