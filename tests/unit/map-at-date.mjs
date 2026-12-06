// No build needed: node --test tests/unit/map-at-date.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { BorderTimeline } from '../../site/border-timeline.js';
import { mapAt, mapChanges, polityName } from '../../site/map-at-date.js';

// Two atoms; Alpha is renamed in 1600, Beta takes atom 1 in 1700.
const polities = [{ id: 'alpha', name: 'Alpha', names: [['1600-00-00', 'Old Alpha']] }, { id: 'beta', name: 'Beta' }];
const borders = BorderTimeline.fromEntries({
  polities, atoms: ['A', 'B'],
  entries: [{ k: '1500-00-00', d: '1500', s: '', c: [0, 0, 1, 0] }, { k: '1700-00-00', d: '1700', s: '', c: [1, 1] }],
});
// Seats 0 and 1 share a spot; seat 1 comes in after seat 0, which leaves and comes back.
const capitalTimeline = [
  { key: '1500-00-00', added: [0, 1], removed: [] },
  { key: '1650-00-00', added: [], removed: [0] },
  { key: '1660-00-00', added: [0, 2], removed: [] },
];
const big = { k: '1500-00-00', e: '1650-00-00', cap: [0, 0, 1, 0.5] };
const small = { k: '1550-00-00', e: null, cap: [0, 0, 1, 0.1] };
const data = {
  borders, polities, capitalTimeline,
  labels: [{ from: null, until: '1600-00-00' }, { from: '1600-00-00', until: null }],
  // The big people moves from 1610 to 1620.
  peoples: [{ id: 'small', ranges: [small] }, { id: 'big', ranges: [big], moves: [{ k: '1610-00-00', e: '1620-00-00' }] }],
  lines: [{ id: 'line', periods: [['1600-00-00', '1680-00-00']] }],
  // A reservoir from 1515, and the river it drowned.
  water: [{ periods: [['1515-00-00', null]] }, { periods: [[null, '1515-00-00']] }],
  // A marsh drained in 1505.
  marshes: [{ kind: 'marsh', from: null, until: '1505-00-00' }],
};

test('owners on the border date, and the focus', () => {
  const map = mapAt(data, { key: '1750-00-00' });
  assert.deepEqual([...map.owners], [0, 1]);
  assert.deepEqual([...mapAt(data, { key: '1400-00-00' }).owners], [-1, -1]);
  const focused = mapAt(data, { key: '1750-00-00', focus: new Set([1, 0]) });
  assert.equal(focused.focusKey, '0,1');
  assert.equal(focused.owners, map.owners, 'the same owners array for the same border state');
});

test('names and capitals follow the name date, borders the border date', () => {
  const map = mapAt(data, { key: '1750-00-00', nameKey: '1550-00-00' });
  assert.equal(polityName(polities[0], map.nameKey), 'Old Alpha');
  assert.equal(polityName(polities[0], map.key), 'Alpha');
  assert.deepEqual(map.seats, [0, 1]);
  assert.deepEqual([...map.owners], [0, 1]);
});

test('the seats come in timeline order, whatever date was shown before', () => {
  // Seat 0 left and came back after seat 1, so it is now listed after it.
  assert.deepEqual(mapAt(data, { key: '1670-00-00' }).seats, [1, 0, 2]);
  assert.deepEqual(mapAt(data, { key: '1655-00-00' }).seats, [1]);
  assert.deepEqual(mapAt(data, { key: '1400-00-00' }).seats, []);
});

test('labels, peoples, migrations, treaty lines, dated water and marshes are shown in their periods, large peoples first', () => {
  const at = (key) => mapAt(data, { key });
  assert.deepEqual(at('1599-12-31').labels, [true, false]);
  assert.deepEqual(at('1600-00-00').labels, [false, true]);
  assert.deepEqual(at('1560-00-00').peoples.map(({ p }) => p.id), ['big', 'small']);
  assert.deepEqual(at('1650-00-00').peoples.map(({ p }) => p.id), ['small']);
  assert.deepEqual(at('1680-00-00').lines, []);
  assert.deepEqual(at('1679-12-31').lines.map((l) => l.id), ['line']);
  assert.deepEqual(at('1514-12-31').water, [false, true]);
  assert.deepEqual(at('1515-00-00').water, [true, false]);
  assert.deepEqual(at('1504-12-31').marshes, data.marshes);
  assert.deepEqual(at('1505-00-00').marshes, []);
  assert.deepEqual(at('1609-12-31').moves, []);
  assert.deepEqual(at('1610-00-00').moves.map(({ p }) => p.id), ['big']);
  assert.deepEqual(at('1620-00-00').moves, [], 'the move has ended');
});

test('mapChanges lists only what differs', () => {
  const none = { borders: false, fills: false, seats: false, labels: false, names: false, peoples: false, moves: false, lines: false, water: false, marshes: false };
  const a = mapAt(data, { key: '1520-00-00' });
  assert.deepEqual(mapChanges(a, mapAt(data, { key: '1530-00-00' }), polities), none);
  assert.deepEqual(mapChanges(a, mapAt(data, { key: '1520-00-00', focus: new Set([0]) }), polities), { ...none, fills: true });
  assert.deepEqual(mapChanges(a, mapAt(data, { key: '1560-00-00' }), polities), { ...none, peoples: true });
  assert.deepEqual(mapChanges(mapAt(data, { key: '1510-00-00' }), mapAt(data, { key: '1520-00-00' }), polities), { ...none, water: true });
  assert.deepEqual(mapChanges(mapAt(data, { key: '1500-00-00' }), mapAt(data, { key: '1510-00-00' }), polities), { ...none, marshes: true });
  assert.deepEqual(mapChanges(mapAt(data, { key: '1605-00-00' }), mapAt(data, { key: '1615-00-00' }), polities), { ...none, moves: true });
  assert.deepEqual(mapChanges(a, mapAt(data, { key: '1520-00-00', nameKey: '1620-00-00' }), polities), { ...none, names: true });
  assert.deepEqual(mapChanges(mapAt(data, { key: '1690-00-00' }), mapAt(data, { key: '1700-00-00' }), polities), { ...none, borders: true, fills: true });
  assert.deepEqual(mapChanges(mapAt(data, { key: '1599-00-00' }), mapAt(data, { key: '1600-00-00' }), polities), { ...none, labels: true, lines: true, names: true });
});

test('with nothing shown yet, everything there is to draw is a change', () => {
  // In 1400 the second label (from 1600) and the reservoir are hidden, and the marsh is shown, which are changes from the start.
  assert.deepEqual(mapChanges(null, mapAt(data, { key: '1400-00-00' }), polities),
    { borders: true, fills: true, names: true, seats: false, labels: true, peoples: false, moves: false, lines: false, water: true, marshes: true });
  assert.equal(mapChanges(null, mapAt(data, { key: '1600-00-00' }), polities).marshes, false, 'no marsh to draw');
});
