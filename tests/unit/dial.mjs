// No build needed: node --test tests/unit/dial.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Dial, dialShape } from '../../site/dial.js';
import { YearDial, dialGeometry } from '../../site/year-dial.js';

// Just enough of a canvas for the dial to listen and describe itself.
const canvas = () => ({ getContext: () => ({}), addEventListener() {}, setAttribute() {}, classList: { add() {}, remove() {} } });
globalThis.cancelAnimationFrame ??= () => {};

test('a dial that snaps reports whole units; one that does not reports where it stands', () => {
  const seen = [];
  const snapping = new Dial(canvas(), { start: 0, end: 600, visible: 180, snap: 1, steps: () => ({}), format: String, onTurn: (v) => seen.push(v) });
  snapping.draw = () => {};
  snapping.turnTo(10.4, true); snapping.turnTo(10.6, true);
  assert.deepEqual(seen, [10, 11]);
  const smooth = [];
  const free = new Dial(canvas(), { start: 0, end: 600, visible: 180, snap: 0, barEnd: 0, steps: () => ({}), format: String, onTurn: (v) => smooth.push(v) });
  free.draw = () => {};
  free.turnTo(10.4, true); free.turnTo(10.6, true); free.turnTo(900, true);
  assert.deepEqual(smooth, [10.4, 10.6, 600]);
});

test('the year dial keeps its shape and counts years with no year 0', () => {
  assert.deepEqual(dialGeometry(400).perYear, dialShape(400, 100).perUnit);
  const d = new YearDial(canvas(), { start: -100, end: 100, format: String, onTurn() {} });
  d.draw = () => {};
  assert.equal(d.toValue(d.toNumber(-1) + 1), 1);
  d.setYear(5, { animate: false });
  assert.equal(d.year, 5);
});
