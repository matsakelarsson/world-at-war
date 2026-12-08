// No build needed: node --test tests/unit/land-changes.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { BorderTimeline } from '../../site/border-timeline.js';
import { landChanges, outcomeKey, sidesOf, within } from '../../tools/land-changes.mjs';

// Five atoms; alpha (with its successor delta) fights beta, gamma looks on.
const timeline = BorderTimeline.fromEntries({
  polities: [{ id: 'alpha' }, { id: 'beta' }, { id: 'gamma' }, { id: 'delta' }],
  atoms: ['A', 'B', 'C', 'D', 'E'],
  entries: [
    { k: '1600-00-00', c: [0, 0, 1, 0, 2, 1, 3, 2, 4, 0] },
    { k: '1650-03-01', c: [1, 1] },            // on the day the war starts: part of the war
    { k: '1652-00-00', c: [2, 0, 3, 0, 4, 3] }, // C from beta; D from gamma, no side; E to alpha's successor
    { k: '1655-06-01', c: [0, 1] },            // after the peace
  ],
});
const sides = [{ id: 'a', owners: [0, 3] }, { id: 'b', owners: [1] }];

test('an outcome shows the land that changed hands between the sides, from just before the war', () => {
  assert.deepEqual(landChanges(timeline, sides, '1650-03-01', '1654-99-99'),
    [{ side: 'b', from: 0, to: 1, atoms: [1] }, { side: 'a', from: 1, to: 0, atoms: [2] }]);
  // A change after the peace is not the war's.
  assert.equal(landChanges(timeline, sides, '1650-03-01', '1655-06-01').find((c) => c.side === 'b').atoms.length, 2);
  // Nothing before the first entry, so nothing changed hands.
  assert.deepEqual(landChanges(timeline, sides, '1500-00-00', '1500-99-99'), []);
});

test('every entry on the day the war starts is part of the war', () => {
  const twoOnTheDay = BorderTimeline.fromEntries({
    polities: [{ id: 'alpha' }, { id: 'beta' }],
    atoms: ['A', 'B'],
    entries: [
      { k: '1600-00-00', c: [0, 0, 1, 1] },
      { k: '1650-00-00', c: [0, 1] },
      { k: '1650-00-00', c: [1, 0] },
    ],
  });
  assert.deepEqual(landChanges(twoOnTheDay, sides, '1650-00-00', '1650-99-99').map((c) => [c.side, c.atoms]), [['b', [0]], ['a', [1]]]);
});

test('entries dated only by the year or month the war starts in are part of the war', () => {
  const vague = BorderTimeline.fromEntries({
    polities: [{ id: 'alpha' }, { id: 'beta' }],
    atoms: ['A', 'B', 'C'],
    entries: [
      { k: '1600-00-00', c: [0, 0, 1, 0, 2, 1] },
      { k: '1650-00-00', c: [0, 1] },   // "1650": the war's
      { k: '1650-02-10', c: [2, 0] },   // before the war, and between the two
      { k: '1650-04-00', c: [1, 1] },   // "1650-04": the war's
    ],
  });
  assert.deepEqual(landChanges(vague, sides, '1650-04-20', '1650-99-99').map((c) => [c.side, c.atoms]), [['b', [0, 1]]]);
});

test('land from no owner counts only when taken from a side without land, near the fighting', () => {
  const landless = BorderTimeline.fromEntries({
    polities: [{ id: 'alpha' }, { id: 'beta' }],
    atoms: ['A', 'B', 'C'],
    entries: [{ k: '1600-00-00', c: [0, 0] }, { k: '1652-00-00', c: [1, 0, 2, 0] }],
  });
  const peoples = [{ id: 'a', owners: [0] }, { id: 'p', owners: [] }];
  assert.deepEqual(landChanges(landless, peoples, '1650-00-00', '1654-99-99'), []);
  assert.deepEqual(landChanges(landless, peoples, '1650-00-00', '1654-99-99', 'p', (a) => a === 1),
    [{ side: 'a', from: -1, to: 0, atoms: [1], lost: 'p' }]);
  // Only near the fighting: land between the sides away from it is left out too.
  const near = BorderTimeline.fromEntries({
    polities: [{ id: 'alpha' }, { id: 'beta' }],
    atoms: ['A', 'B'],
    entries: [{ k: '1600-00-00', c: [0, 1, 1, 1] }, { k: '1652-00-00', c: [0, 0, 1, 0] }],
  });
  const two = [{ id: 'a', owners: [0] }, { id: 'b', owners: [1] }];
  assert.equal(landChanges(near, two, '1650-00-00', '1654-99-99')[0].atoms.length, 2);
  assert.deepEqual(landChanges(near, two, '1650-00-00', '1654-99-99', undefined, (a) => a === 0, true)[0].atoms, [0]);
  // The winner itself takes nothing from itself.
  assert.deepEqual(landChanges(landless, peoples, '1650-00-00', '1654-99-99', 'a'), []);
  assert.equal(within([2.35, 48.85], [[4.83, 45.76]]), false);   // Paris is ~390 km from Lyon
  assert.equal(within([2.35, 48.85], [[4.83, 45.76]], 400), true);
});

test('the winner is the side that has the new owner and not the old', () => {
  // Alpha on both sides: B, alpha to beta, stays within side x, so it is left
  // out; C, beta to alpha, goes to y, which has alpha and not beta.
  const civil = [{ id: 'x', owners: [1, 0] }, { id: 'y', owners: [0] }];
  assert.deepEqual(landChanges(timeline, civil, '1650-03-01', '1654-99-99').map((c) => [c.side, c.atoms]), [['y', [2]]]);
  // A polity unknown to the timeline counts for nothing.
  assert.equal(sidesOf({ sides: [{ id: 'a', polities: ['alpha', 'nobody'] }] }, (p) => ({ alpha: 0 })[p])[0].owners.length, 1);
  // Beta on two sides that both lacked alpha: the first listed wins.
  const twice = [{ id: 'p', owners: [1] }, { id: 'q', owners: [1] }, { id: 'r', owners: [0] }];
  assert.equal(landChanges(timeline, twice, '1650-03-01', '1654-99-99').find((c) => c.to === 1).side, 'p');
});

test('an outcome is drawn on its borders date, or at the end of the war', () => {
  assert.equal(outcomeKey({ end: '1679', outcome: {} }), '1679-99-99');
  assert.equal(outcomeKey({ end: '1679', outcome: { borders: '1679-09-26' } }), '1679-09-26');
  assert.equal(outcomeKey({ end: '1721-09', outcome: {} }), '1721-09-99');
  assert.equal(outcomeKey({ end: '1679', outcome: { borders: 'late 1679' } }), '1679-99-99');
  assert.equal(outcomeKey({ end: 'late 1679', outcome: {} }), null);
});
