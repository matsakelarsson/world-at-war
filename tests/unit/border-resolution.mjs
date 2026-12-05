// No build needed: node --test tests/unit/border-resolution.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openContent } from '../../tools/content-store.mjs';
import { resolveBorders } from '../../tools/border-resolution.mjs';
import { BorderTimeline } from '../../site/border-timeline.js';
import { dateKey } from '../../site/dates.js';

const FIXTURE = fileURLToPath(new URL('../fixtures/content', import.meta.url));
// Copies of the fixture to change, removed when the tests are done.
const copies = [];
after(() => { for (const dir of copies) rmSync(dir, { recursive: true, force: true }); });
const copy = () => { const dir = mkdtempSync(join(tmpdir(), 'waw-content-')); copies.push(dir); cpSync(FIXTURE, dir, { recursive: true }); return dir; };
/** Resolve a content folder, atoms in atoms.json order: AA-1, AA-1~north, AA-1~north~cape, AA-2, BB-1. */
async function resolve(dir = FIXTURE) {
  const store = await openContent(dir);
  const polities = await store.polities();
  const order = store.atoms.map((a) => a.id);
  const { timeline, problems } = await resolveBorders(store, { polities, order });
  const owners = (date) => {
    const t = BorderTimeline.fromEntries({ polities: polities.list, atoms: order, entries: timeline });
    return [...t.ownersAt(dateKey(date))].map((n) => t.polity(n)?.id ?? null);
  };
  return { timeline, problems, owners };
}

test('keyframes and border events make one timeline of changes, in date order', async () => {
  const { timeline, problems } = await resolve();
  assert.deepEqual(problems, []);
  assert.deepEqual(timeline.map((e) => [e.k, e.d, e.s]), [
    ['0800-00-00', '800', 'historical-basemaps world_800 (automatic draft, needs checking)'],
    ['1200-05-01', '1200-05-01', 'Treaty of Somewhere'],
    ['1500-00-00', '1500', 'historical-basemaps world_1500 (automatic draft, needs checking)'],
  ]);
  // Only what changes is listed: AA-2 and BB-1 start with no owner.
  assert.deepEqual(timeline[0].c, [0, 0, 1, 0, 2, 0]);
});

test('the owners on a date follow the most specific reference', async () => {
  const { owners } = await resolve();
  assert.deepEqual(owners('1000'), ['alpha', 'alpha', 'alpha', null, null]);
  // The event names the north alone (AA-1~north!): the cape stays with Alpha.
  assert.deepEqual(owners('1300'), ['alpha', 'beta', 'alpha', null, null]);
  // In 1500 the cape follows its nearest named parent, the north.
  assert.deepEqual(owners('1500'), ['alpha', 'beta', 'beta', 'alpha', 'beta']);
});

test('a curated range keeps keyframes off its atoms, and "-" in an event falls back to them', async () => {
  const dir = copy();
  writeFileSync(join(dir, 'borders/keyframes/1150.json'), JSON.stringify({ date: '1150', owners: { gamma: ['AA-1'] } }));
  appendFileSync(join(dir, 'borders/events/fixture.yaml'), '- date: 1250\n  owners:\n    "-": [AA-1~north]\n');
  const { owners, problems } = await resolve(dir);
  assert.deepEqual(problems, []);
  // 1150 is inside "The north" (1100 until 1300): only AA-1 itself goes to Gamma.
  assert.deepEqual(owners('1150').slice(0, 3), ['gamma', 'alpha', 'alpha']);
  // "-" gives the north and the cape the 1150 keyframe's owner after all.
  assert.deepEqual(owners('1250').slice(0, 3), ['gamma', 'gamma', 'gamma']);
});

test('problems come back as data, the build decides what to do with them', async () => {
  const dir = copy();
  writeFileSync(join(dir, 'borders/keyframes/1150.json'), JSON.stringify({ date: '1150', owners: { alpha: ['AA-9'], '-': ['BB-1'] } }));
  appendFileSync(join(dir, 'borders/events/fixture.yaml'), [
    '- date: soon', '  owners:', '    alpha: [AA-2]',
    '- date: 1400', '  owners:', '    nobody: [AA-2]', '    alpha: [ZZ-1!]', '',
  ].join('\n'));
  const { problems } = await resolve(dir);
  assert.deepEqual(problems, [
    { level: 'error', message: 'keyframe 1150.json: "-" is for border events; write "none" for no owner' },
    { level: 'warning', message: 'keyframe 1150.json: atom AA-9 no longer exists' },
    { level: 'error', message: 'events fixture.yaml #2: bad date soon' },
    { level: 'error', message: 'events fixture.yaml #3: unknown polity nobody' },
    { level: 'error', message: 'events fixture.yaml #3: unknown atom ZZ-1' },
  ]);
});

test('a flip-flop between an event and a keyframe is a warning, unless reviewed', async () => {
  const dir = copy();
  writeFileSync(join(dir, 'borders/keyframes/1550.json'), JSON.stringify({ date: '1550', owners: { alpha: ['AA-2'] } }));
  appendFileSync(join(dir, 'borders/events/fixture.yaml'), '- date: 1520\n  owners:\n    gamma: [AA-2]\n');
  const { problems } = await resolve(dir);
  assert.equal(problems.length, 1);
  assert.equal(problems[0].level, 'warning');
  assert.match(problems[0].message, /AA-2: alpha → gamma \(1520, event\) → alpha \(1550, keyframe\)/);
  appendFileSync(join(dir, 'borders/reviewed.yaml'), '- at: "1520"\n  atoms: [AA-2]\n');
  assert.deepEqual((await resolve(dir)).problems, []);
});
