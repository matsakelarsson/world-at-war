// No build needed: node --test tests/unit/trail-marks.mjs
// Trail legs on screen: chevrons that point the way, legs back along a way
// on its other side, and legs the same way again in a lane further out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { trailMarks } from '../../site/trail-marks.js';

/** The chevrons of a path: [{ tip: [x, y], arms: [[x, y], [x, y]] }]. */
const chevrons = (d) => [...d.matchAll(/M([-\d.]+),([-\d.]+)L([-\d.]+),([-\d.]+)L([-\d.]+),([-\d.]+)/g)]
  .map((m) => m.slice(1).map(Number)).map(([ax, ay, tx, ty, bx, by]) => ({ tip: [tx, ty], arms: [[ax, ay], [bx, by]] }));
const east = { pieces: [[[0, 100], [300, 100]]], gap: 12 };
const west = { pieces: [[[300, 100], [0, 100]]], gap: 12 };
const away = { pieces: [[[300, 100], [300, 0]]], gap: 12 };

test('each chevron points the way the leg runs', () => {
  const [d] = trailMarks([east]);
  const marks = chevrons(d);
  assert.ok(marks.length > 20);
  for (const { tip, arms } of marks) for (const [x] of arms) assert.ok(tip[0] > x, 'the tip is ahead of the arms');
});

test('a leg back along the way runs on its other side', () => {
  const [there, back] = trailMarks([east, west]).map((d) => chevrons(d).map((c) => c.tip[1]));
  assert.ok(there.every((y) => y > 100), 'east: right of the way is down the screen');
  assert.ok(back.every((y) => y < 100), 'west: right of the way is up the screen');
});

test('a leg the same way again moves out a lane, only where the two run together', () => {
  const [first, , again] = trailMarks([east, away, east]).map((d) => chevrons(d).map((c) => c.tip[1]));
  const mid = (ys) => ys[Math.floor(ys.length / 2)];
  assert.ok(mid(again) - mid(first) > 3, 'a lane further out');
  const [alone] = trailMarks([east]).map((d) => chevrons(d).map((c) => c.tip[1]));
  assert.deepEqual(first, alone, 'the first leg keeps its place');
  const [, partly] = trailMarks([{ pieces: [[[0, 100], [150, 100]]], gap: 12 }, away, { pieces: [[[0, 100], [300, 100]]], gap: 12 }])
    .filter((_, i) => i !== 1).map((d) => chevrons(d));
  const ys = partly.map((c) => c.tip[1]);
  assert.ok(ys[1] - ys.at(-1) > 3, 'back in the first lane where the earlier leg ended');
});

test('only what is on screen is worked out, and a leg too short for a chevron gets none', () => {
  const long = { pieces: [[[-5000, 50], [5000, 50]]], gap: 12 };
  const [d] = trailMarks([long], { w: 100, h: 100 });
  const xs = chevrons(d).map((c) => c.tip[0]);
  assert.ok(xs.length > 5 && xs.length < 15, `${xs.length} chevrons`);
  assert.ok(xs.every((x) => x > -30 && x < 130), 'all within the view and its margin');
  const [even] = trailMarks([long]);
  const all = chevrons(even).map((c) => c.tip[0]);
  assert.ok(xs.every((x) => all.some((y) => Math.abs(x - y) < 0.05)), 'at the same places as without a view');
  // Panned by 1–11 px, the chevrons move with the leg.
  for (let dx = 1; dx < 12; dx++) {
    const [moved] = trailMarks([{ pieces: [[[-5000 + dx, 50], [5000 + dx, 50]]], gap: 12 }], { w: 100, h: 100 });
    const mx = chevrons(moved).map((c) => c.tip[0] - dx);
    assert.ok(mx.every((x) => all.some((y) => Math.abs(x - y) < 0.05)), `panned ${dx} px`);
  }
  assert.deepEqual(trailMarks([{ pieces: [[[10, 10], [14, 10]]], gap: 12 }]), [''], 'no chevron on a 4 px leg');
});

test('separate ways (migrations) take lanes from the one just before too', () => {
  const [, second] = trailMarks([east, east], null, 2.5, false).map((d) => chevrons(d).map((c) => c.tip[1]));
  const [, chainedSecond] = trailMarks([east, east]).map((d) => chevrons(d).map((c) => c.tip[1]));
  const mid = (ys) => ys[Math.floor(ys.length / 2)];
  assert.ok(mid(second) - mid(chainedSecond) > 3);
});
