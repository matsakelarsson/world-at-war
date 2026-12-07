// No build needed: node --test tests/unit/lenses.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { commanderSteps, countrySteps, trailDate, trailOn, trailPoints } from '../../site/lenses.js';
import { dateKey, endOfKey } from '../../site/dates.js';
import { arcLine, boxAround, lonLat } from '../../site/globe.js';

// Catalogue entries with their steps loaded, in catalogue order (by start).
const wars = [
  { id: 'a', sk: dateKey('1805'), countries: ['fr', 'at'], cm: ['nap'], steps: [
    { t: 'Ulm', w: dateKey('1805-10'), c: ['fr', 'at'], m: ['nap'] },
    { t: 'Trafalgar', w: dateKey('1805-10-21'), c: ['fr', 'gb'], m: ['nel'] },
    { t: 'Pomerania', w: dateKey('1805'), c: ['se'] },
  ] },
  { id: 'b', sk: dateKey('1805-09'), countries: ['fr'], cm: ['nap'], steps: [
    { t: 'Boulogne', w: dateKey('1805-08'), m: ['nap'] },
    { t: 'Untagged', w: dateKey('1805-08') },
  ] },
];

test('a lens reads its steps by date, then by war, then in step order', () => {
  assert.deepEqual(commanderSteps(wars, 'nap').map((x) => [x.w, x.s]), [['b', 0], ['a', 0]]);
  // A war lists a commander only if it names them (cm); an untagged step is not theirs.
  assert.deepEqual(commanderSteps(wars, 'nel'), []);
  assert.deepEqual(commanderSteps([{ ...wars[0], cm: ['nap', 'nel'] }], 'nel').map((x) => x.s), [1]);
  // A country view takes the steps tagged with the country, and steps with no countries.
  assert.deepEqual(countrySteps(wars, 'fr').map((x) => [x.w, x.s]), [['b', 0], ['b', 1], ['a', 0], ['a', 1]]);
});

test('a period ends at the end of the year or month a key names', () => {
  assert.equal(endOfKey(dateKey('1805')), '1805-99-99');
  assert.equal(endOfKey(dateKey('1805-10')), '1805-10-99');
  assert.equal(endOfKey(dateKey('1805-10-21')), dateKey('1805-10-21'));
  assert.equal(endOfKey(dateKey('-58')), '-9942-99-99');
});

test('a commander’s trips are read with their steps by date, after war steps of the same date', () => {
  const trips = [{ w: dateKey('1805-09') }, { w: dateKey('1805-08') }, { w: dateKey('1806') }];
  // Boulogne (1805-08) and trip 1 share a date: the war step comes first.
  assert.deepEqual(commanderSteps(wars, 'nap', trips).map((x) => x.trip ?? `${x.w}${x.s}`), ['b0', 1, 0, 'a0', 2]);
  assert.deepEqual(commanderSteps(wars, 'nap', trips)[1], { trip: 1, k: dateKey('1805-08') });
});

test('a step shows the trail the commander is on at its date', () => {
  const trail = (...dates) => ({ stops: dates.map((d) => ({ d })) });
  const trails = [trail('-58-03', '-58-04', '-57-05'), trail('-56-04', '-56-06'), trail('-52-01', '-52-09')];
  assert.equal(trailOn(trails, dateKey('-59')), null, 'before the first trail');
  assert.deepEqual(trailOn(trails, dateKey('-58')), { t: 0, shown: 2 });
  // During a stay after a trail, the trail just ended, all of it.
  assert.deepEqual(trailOn(trails, dateKey('-57-12')), { t: 0, shown: 3 });
  // A new trail from its first stop.
  assert.deepEqual(trailOn(trails, dateKey('-56-04-20')), { t: 1, shown: 1 });
  assert.deepEqual(trailOn(trails, dateKey('-56')), { t: 1, shown: 2 });
  // The last step of a lens shows its trail to the end.
  assert.deepEqual(trailOn(trails, dateKey('-52-03'), true), { t: 2, shown: 2 });
  assert.deepEqual(trailOn(trails, dateKey('-52-03')), { t: 2, shown: 1 });
});

test('a step runs every commander’s trail to one date, or each to their own', () => {
  assert.equal(trailDate('1814-04-19', 'nap'), '1814-04-19');
  assert.equal(trailDate({ nap: '1814-04-19', wel: '1814-05-10' }, 'wel'), '1814-05-10');
});

test('the way to a stop runs through its via points', () => {
  const stops = [{ ll: [0, 0] }, { ll: [10, 0], via: [[5, 1]] }, { ll: [20, 0], via: [[15, -1]] }];
  assert.deepEqual(trailPoints(stops, 0, 2), [[0, 0], [5, 1], [10, 0], [15, -1], [20, 0]]);
  // The via points of the first stop are the way to it, so they are left out.
  assert.deepEqual(trailPoints(stops, 1, 2), [[10, 0], [15, -1], [20, 0]]);
});

test('trail lines follow great circles and boxes centre on their points', () => {
  const line = arcLine([[0, 0], [90, 0]], 0.1);
  assert.equal(line.length % 3, 0);
  assert.ok(line.length / 3 >= 16, 'a point at least every 0.1 radians');
  const mid = lonLat(line[3 * 8], line[3 * 8 + 1], line[3 * 8 + 2]);
  assert.ok(Math.abs(mid[1]) < 1e-9, 'stays on the equator');
  assert.deepEqual(arcLine([[5, 5], [5, 5]]).length, 6);
  const [lon, lat, w, h] = boxAround([[10, 50], [20, 50]], 1, 0);
  assert.ok(Math.abs(lon - 15) < 1e-9 && lat > 50 && w > 700 && w < 720 && h < 60);
});
