// No build needed: node --test tests/unit/year-control.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { yearScale, sliderTicks, CURVE } from '../../site/year-scale.js';
import { dialGeometry, dialSteps, DIAL_YEARS } from '../../site/year-dial.js';

test('the long slider runs from the first date to the last, and back', () => {
  const s = yearScale(-3000, 2026);
  assert.equal(s.position(-3000), 0);
  assert.equal(s.position(2026), 1);
  for (const y of [-3000, -2334, -480, -1, 1, 800, 1648, 2026]) assert.equal(s.yearAt(s.position(y)), y, String(y));
  assert.equal(s.yearAt(-1), -3000);
  assert.equal(s.yearAt(2), 2026);
});

test('recent centuries get more room than old ones', () => {
  const s = yearScale(-3000, 2026);
  const room = (a, b) => s.position(b) - s.position(a);
  assert.ok(room(1900, 2000) > room(1000, 1100));
  assert.ok(room(1000, 1100) > room(-1000, -900));
  // A curve of 1 gives every century the same room.
  const straight = yearScale(-3000, 2026, 1);
  assert.ok(Math.abs((straight.position(1100) - straight.position(1000)) - (straight.position(-900) - straight.position(-1000))) < 1e-9);
  assert.ok(CURVE < 1);
});

test('no gap at year 0: 1 BCE and 1 sit one year apart', () => {
  const s = yearScale(-3000, 2026, 1);
  const perYear = s.position(2) - s.position(1);
  assert.ok(Math.abs((s.position(1) - s.position(-1)) - perYear) < 1e-9);
});

test('tick labels fit the slider without touching, the first date always labelled', () => {
  const s = yearScale(-3000, 2026);
  const measure = (y) => String(Math.abs(y)).length * 7 + (y < 0 ? 28 : 0);
  const ticks = sliderTicks(s, 380, measure);
  assert.equal(ticks[0].year, -3000);
  assert.equal(ticks[0].align, 'start');
  const extents = ticks.map(({ year, at, align }) => { const x = at * 380, w = measure(year); return align === 'start' ? [x, x + w] : align === 'end' ? [x - w, x] : [x - w / 2, x + w / 2]; });
  for (let i = 1; i < extents.length; i++) assert.ok(extents[i][0] > extents[i - 1][1] + 10, `ticks ${i - 1} and ${i} touch`);
  assert.ok(extents.every(([l, r]) => l >= 0 && r <= 380));
  assert.ok(ticks.length >= 4);
  // From 800 on, as the site is until there is content before it.
  assert.equal(sliderTicks(yearScale(800, 2026), 380, measure)[0].year, 800);
});

test('the dial fits its box, with about a hundred years in view', () => {
  for (const width of [343, 400]) {
    const g = dialGeometry(width);
    assert.equal(g.years, DIAL_YEARS);
    assert.ok(g.height > 80 && g.height < 160, `height ${g.height}`);
    // The labels at the arc's ends stay inside the canvas.
    assert.ok(g.cx - (g.r + 19) * Math.sin(g.half) >= 0);
    assert.ok(g.perYear > 2.5 && g.perYear < 6, `per year ${g.perYear}`);
  }
});

test('dial ticks: labels far enough apart to read, smaller ticks between', () => {
  for (const perYear of [0.5, 1.5, 3.3, 3.9, 8, 20]) {
    const { minor, major, label } = dialSteps(perYear);
    assert.ok(label * perYear >= 64, `label step ${label} at ${perYear}`);
    assert.ok(minor * perYear >= 4);
    assert.ok(label % major === 0 && major % minor === 0, `${minor} ${major} ${label}`);
  }
  assert.deepEqual(dialSteps(3.9), { minor: 5, major: 10, label: 20 });
});
