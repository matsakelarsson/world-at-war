// No build needed: node --test tests/unit/journey.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { smoothLine, wrongGround } from '../../tools/journey.mjs';

test('a journey leg is a smooth curve through its points', () => {
  const points = [[0, 0], [10, 5], [20, 0]];
  const line = smoothLine(points, 0.01);
  for (const p of points) assert.ok(line.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-9), `passes through ${p}`);
  // No overshoot: the curve stays between the lowest and highest latitudes given.
  assert.ok(line.every(([, lat]) => lat > -0.5 && lat < 5.5));
  // Points about every 0.01 radians (0.57°), none far apart.
  const gaps = line.slice(1).map((q, i) => Math.hypot(q[0] - line[i][0], q[1] - line[i][1]));
  assert.ok(Math.max(...gaps) < 1);
  // Repeated points are dropped rather than bent into a loop.
  assert.equal(smoothLine([[5, 5], [5, 5]]).length, 1);
});

test('a voyage over land and a march over the sea are found, not their ends', () => {
  // Land is the band from 10° to 12° east.
  const onLand = ([lon]) => lon > 10 && lon < 12;
  assert.equal(wrongGround([[8, 0], [14, 0]], 'sea', onLand).length, 1);
  assert.equal(wrongGround([[8, 0], [14, 0]], 'river', onLand).length, 0);
  // A port a little inland at either end is no fault, but one far inland is.
  assert.equal(wrongGround([[10.05, 0], [8, 1], [10.05, 2]], 'sea', onLand).length, 0);
  assert.equal(wrongGround([[8, 0], [11.9, 0]], 'sea', onLand).length, 1);
  assert.equal(wrongGround([[10.1, 1], [8, 0]], 'sea', onLand).length, 1);
  // A march across a strait 1° wide (111 km), and one across land only.
  assert.equal(wrongGround([[8, 0], [13, 0]], 'land', ([lon]) => lon < 10 || lon > 11).length, 1);
  assert.equal(wrongGround([[10.2, 0], [11.8, 0]], 'land', onLand).length, 0);
});
