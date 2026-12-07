// No build needed: node --test tests/unit/lists.mjs
// The shared lists (site/lists.js) against what draws and names them: the
// style sheet, the messages of every language and index.html.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AREA_STYLES, FIRST_DATA, INKS, JOURNEY_BY, LABEL_SYMBOLS, MARKER_KINDS, labelPlacement, labelReach, labelSymbol, labelWidth, markerShape } from '../../site/lists.js';
import { locales } from '../../site/locales/index.js';
import { checkPreloads } from '../../tools/build.mjs';
import { MAP_PX, ZOOM_BUTTONS_PX, stepView } from '../../tools/step-view.mjs';

const css = readFileSync(new URL('../../site/style.css', import.meta.url), 'utf8');
const html = readFileSync(new URL('../../site/index.html', import.meta.url), 'utf8');
/** The bodies of every rule whose selector list has `selector` (a class or :root). */
const rules = (selector) => [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)]
  .filter(([, sel]) => sel.split(',').some((s) => s.trim().split(/\s+/).includes(selector)))
  .map(([, , body]) => body);

test('every ink has a colour in both themes and a side class', () => {
  const themes = [...css.matchAll(/([^{}]+)\{([^}]*--ink-blue:[^}]*)\}/g)].map(([, , body]) => body);
  assert.equal(themes.length, 2, 'the light and the dark theme');
  for (const ink of INKS) {
    for (const body of themes) assert.match(body, new RegExp(`--ink-${ink}:`), `--ink-${ink}`);
    assert.ok(rules(`.side-${ink}`).some((b) => b.includes(`var(--ink-${ink})`)), `.side-${ink}`);
  }
});

test('every way a journey leg went has a class that draws it', () => {
  for (const [by, cls] of Object.entries(JOURNEY_BY)) assert.ok(rules(`.${cls}`).some((b) => b.includes('stroke:')), `${by}: .${cls}`);
});

test('every area style is drawn: a class of its own, a hatch or a front line', () => {
  for (const [style, how] of Object.entries(AREA_STYLES)) {
    const cls = { own: `.ov-${style}`, hatch: '.ov-hatch', line: '.front' }[how];
    assert.ok(cls, `${style}: unknown way of drawing ${how}`);
    assert.ok(rules(cls).length, `${style}: no rule for ${cls}`);
  }
});

test('every marker kind has a glyph whose classes are styled', () => {
  for (const kind of MARKER_KINDS) {
    const shape = markerShape(kind);
    for (const [, cls] of shape.matchAll(/class="([^"]+)"/g)) assert.ok(rules(`.${cls}`).length, `${kind}: .${cls}`);
  }
});

test('every label symbol has a glyph whose classes are styled', () => {
  for (const symbol of LABEL_SYMBOLS) {
    for (const [, list] of labelSymbol(symbol).matchAll(/class="([^"]+)"/g)) {
      for (const cls of list.split(' ')) assert.ok(rules(`.${cls}`).length, `${symbol}: .${cls}`);
    }
  }
});

test('every language names every marker kind and area style', () => {
  for (const [code, { messages }] of Object.entries(locales)) {
    for (const kind of MARKER_KINDS) assert.ok(messages[`kind.${kind}`], `${code}: kind.${kind}`);
    for (const style of Object.keys(AREA_STYLES)) assert.ok(messages[`area.${style}`], `${code}: area.${style}`);
  }
});

test('index.html preloads exactly what a first visit fetches at once', () => {
  assert.deepEqual(checkPreloads(html), []);
  const wars = '<link rel="preload" as="fetch" crossorigin href="data/wars.json">\n';
  assert.deepEqual(checkPreloads(html.replace(wars, '')), ['index.html: a first visit fetches data/wars.json, so preload it']);
  assert.deepEqual(checkPreloads(html.replace(wars, wars + wars.replace('wars.json', 'peoples.json'))),
    ['index.html: preloads data/peoples.json, which a first visit does not fetch at once (site/lists.js)']);
  assert.ok(Object.values(FIRST_DATA).every((f) => f.startsWith('data/')));
});

test('a marker name reaches out on the side it is placed', () => {
  const w = labelWidth(10);
  for (const lp of ['r', 'l', 't', 'b']) {
    const { x, y } = labelPlacement(lp), [l, r, t, b] = labelReach(lp, w);
    assert.ok(l <= x && x <= r && t <= y && y <= b, `${lp}: the text starts inside the reach`);
  }
  assert.ok(labelReach('l', w)[0] < -w && labelReach('r', w)[1] > w);
  assert.ok(labelReach('t', w)[2] < labelReach('b', w)[2] && labelReach('b', w)[3] > labelReach('t', w)[3]);
});

// The step's projection, for the tests: km are degrees times 100.
const project = ([lon, lat]) => [lon * 100, -lat * 100];

test('a step view as written: a centre and size, or two corners', () => {
  assert.deepEqual(stepView({ center: [10, 50], size: [400, 300] }, [], [], project), [800, -5150, 400, 300]);
  assert.deepEqual(stepView([[12, 48], [10, 50]], [], [], project), [1000, -5000, 200, 200]);
  assert.equal(stepView(undefined, [], [], project), null);
});

test('a fitted view takes in every point with a margin, at least 260 km a side', () => {
  const [x, y, w, h] = stepView(undefined, [[0, 0], [1000, 500]], [], project);
  assert.deepEqual([x, y, w, h], [500 - 620, 250 - 310, 1240, 620]);
  const small = stepView(undefined, [[0, 0]], [], project);
  assert.deepEqual(small, [-0.62 * 260, -0.62 * 260, 1.24 * 260, 1.24 * 260]);
});

test('a fitted view grows so marker names fit, and clears the zoom buttons', () => {
  const points = [[0, 0], [1000, 1000]];
  const plain = stepView(undefined, points, [], project);
  // A long name to the right of a marker at the right edge, low on the map.
  const low = { ll: [10, -10], lp: 'r', name: 'A very long place name' };
  const box = stepView(undefined, points, [low], project);
  assert.ok(box[0] + box[2] > plain[0] + plain[2], 'wider to the right');
  assert.equal(box[0], plain[0], 'not to the left');
  const kmPx = Math.max(plain[2] / MAP_PX[0], plain[3] / MAP_PX[1]);
  assert.ok(box[0] + box[2] >= 1000 + labelReach('r', labelWidth(low.name.length))[1] * kmPx, 'the whole name');
  // The same marker high on the map also makes room for the zoom buttons.
  const high = stepView(undefined, points, [{ ...low, ll: [10, 0] }], project);
  assert.ok(high[0] + high[2] - (box[0] + box[2]) >= ZOOM_BUTTONS_PX * kmPx * 0.99);
});
