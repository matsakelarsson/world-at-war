// No build needed: node --test tests/unit/content-store.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { openContent, formatKeyframe, keyframeFile } from '../../tools/content-store.mjs';

const FIXTURE = fileURLToPath(new URL('../fixtures/content', import.meta.url));
const TOOLS = fileURLToPath(new URL('../../tools/', import.meta.url));
/** A fresh copy of the fixture content, for tests that write. */
// Copies of the fixture to change, removed when the tests are done.
const copies = [];
after(() => { for (const dir of copies) rmSync(dir, { recursive: true, force: true }); });
const copy = () => { const dir = mkdtempSync(join(tmpdir(), 'waw-content-')); copies.push(dir); cpSync(FIXTURE, dir, { recursive: true }); return dir; };
const tool = (dir, name, ...args) => spawnSync(process.execPath, [join(TOOLS, name), ...args], { env: { ...process.env, WAW_CONTENT: dir }, encoding: 'utf8' });
const keyframeOn = (dir, file) => JSON.parse(readFileSync(join(dir, 'borders/keyframes', file), 'utf8'));

test('an atom reference covers the atom and its splits, an atom before its splits', async () => {
  const store = await openContent(FIXTURE);
  assert.deepEqual(store.ref('AA-1'), { ids: ['AA-1', 'AA-1~north', 'AA-1~north~cape'], named: 'AA-1' });
  assert.deepEqual(store.ref('AA-1~north'), { ids: ['AA-1~north', 'AA-1~north~cape'], named: 'AA-1~north' });
});

test('"X!" is the atom alone and "XX-" every atom of a country', async () => {
  const store = await openContent(FIXTURE);
  assert.deepEqual(store.ref('AA-1!'), { ids: ['AA-1'], named: 'AA-1' });
  assert.deepEqual(store.ref('AA-'), { ids: ['AA-1', 'AA-1~north', 'AA-1~north~cape', 'AA-2'], named: null });
});

test('a reference that matches no atom is null', async () => {
  const store = await openContent(FIXTURE);
  for (const r of ['ZZ-9', 'ZZ-9!', 'ZZ-', 'AA-1~south']) assert.equal(store.ref(r), null, r);
});

test('curated polities win over automatic ones, which may redirect to them', async () => {
  const { byId, alias, redirect, fileOf } = await (await openContent(FIXTURE)).polities();
  assert.equal(byId.get('beta').name, 'Beta Republic');
  assert.ok(byId.get('beta').curated);
  assert.ok(byId.get('gamma').auto);
  assert.equal(redirect.get('alpha-1500'), 'alpha');
  assert.ok(!byId.has('alpha-1500'));
  assert.equal(alias.get('Alpha'), 'alpha');
  assert.equal(fileOf('alpha'), 'polities.yaml');
  assert.equal(fileOf('beta'), 'polities/topic.yaml');
  assert.equal(fileOf('gamma'), 'polities.auto.yaml');
  assert.equal(fileOf('alpha-1500'), null);
});

test('keyframes, events, curated ranges and the reviewed list are read as written', async () => {
  const store = await openContent(FIXTURE);
  assert.deepEqual((await store.keyframes()).map((k) => k.file), ['0800.json', '1500.json']);
  assert.equal((await store.keyframe(800)).date, '800');
  assert.equal(await store.keyframe(1066), null);
  const [file] = await store.events();
  assert.equal(file.file, 'fixture.yaml');
  assert.deepEqual(file.events[0].owners, { beta: ['AA-1~north!'] });
  assert.equal((await store.curatedRanges())[0].name, 'The north');
  assert.deepEqual((await store.reviewed())[0].atoms, ['BB-1']);
});

test('a keyframe is written in the standard layout and reads back the same', async () => {
  const dir = copy();
  const store = await openContent(dir);
  const kf = { file: keyframeFile(1066), date: '1066', source: 'a test', owners: { alpha: ['AA-1'], none: ['BB-1'] } };
  await store.writeKeyframe(kf);
  const text = readFileSync(join(dir, 'borders/keyframes/1066.json'), 'utf8');
  assert.equal(text, '{\n  "date": "1066",\n  "source": "a test",\n  "owners": {\n    "alpha": ["AA-1"],\n    "none": ["BB-1"]\n  }\n}\n');
  assert.deepEqual(await store.keyframe(1066), kf);
  // The fixture keyframes are already in the standard layout.
  assert.equal(formatKeyframe(keyframeOn(FIXTURE, '1500.json')), readFileSync(join(FIXTURE, 'borders/keyframes/1500.json'), 'utf8'));
});

test('set-owner moves atoms between polities in the keyframes given', () => {
  const dir = copy();
  const r = tool(dir, 'set-owner.mjs', '800,1500', 'beta', 'AA-2');
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(keyframeOn(dir, '0800.json').owners, { alpha: ['AA-1'], none: ['BB-1'], beta: ['AA-2'] });
  const kf = keyframeOn(dir, '1500.json');
  assert.deepEqual(kf.owners, { alpha: ['AA-1'], beta: ['AA-1~north', 'AA-2', 'BB-1'] });
  assert.match(kf.source, /partly hand-corrected/);
});

test('set-owner writes a country prefix out atom by atom and keeps "X!" as given', () => {
  const dir = copy();
  assert.equal(tool(dir, 'set-owner.mjs', '1500', 'gamma', 'AA-').status, 0);
  assert.deepEqual(keyframeOn(dir, '1500.json').owners, { beta: ['BB-1'], gamma: ['AA-1', 'AA-1~north', 'AA-1~north~cape', 'AA-2'] });
  assert.equal(tool(dir, 'set-owner.mjs', '1500', 'alpha', 'AA-1!').status, 0);
  assert.deepEqual(keyframeOn(dir, '1500.json').owners.alpha, ['AA-1!']);
});

test('set-owner refuses unknown atoms, polities and keyframes', () => {
  const dir = copy();
  assert.match(tool(dir, 'set-owner.mjs', '1500', 'alpha', 'ZZ-9').stderr, /unknown atom ZZ-9/);
  assert.match(tool(dir, 'set-owner.mjs', '1500', 'nobody', 'AA-1').stderr, /unknown polity nobody/);
  assert.match(tool(dir, 'set-owner.mjs', '1066', 'alpha', 'AA-1').stderr, /no keyframe for 1066/);
  assert.match(tool(dir, 'set-owner.mjs', '1500', '-', 'AA-1').stderr, /write "none" for no owner/);
  assert.equal(readFileSync(join(dir, 'borders/keyframes/1500.json'), 'utf8'), readFileSync(join(FIXTURE, 'borders/keyframes/1500.json'), 'utf8'));
});

test('set-owner gives atoms no owner with "none"', () => {
  const dir = copy();
  assert.equal(tool(dir, 'set-owner.mjs', '1500', 'none', 'BB-1').status, 0);
  assert.deepEqual(keyframeOn(dir, '1500.json').owners, { alpha: ['AA-1', 'AA-2'], beta: ['AA-1~north'], none: ['BB-1'] });
});

test('rename-polity merges a polity into another in keyframes and border events', () => {
  const dir = copy();
  execFileSync(process.execPath, [join(TOOLS, 'rename-polity.mjs'), 'beta', 'alpha'], { env: { ...process.env, WAW_CONTENT: dir } });
  assert.deepEqual(keyframeOn(dir, '1500.json').owners, { alpha: ['AA-1', 'AA-2', 'AA-1~north', 'BB-1'] });
  const events = readFileSync(join(dir, 'borders/events/fixture.yaml'), 'utf8');
  assert.match(events, /^# A border event file for the unit tests\./);
  assert.match(events, /alpha: \[ AA-1~north! \]|alpha: \[AA-1~north!\]/);
});

test('the most specific reference wins, whatever order the owners are listed in', async () => {
  const store = await openContent(FIXTURE);
  const owners = { alpha: ['AA-1'], beta: ['AA-1~north'] };
  const flipped = { beta: ['AA-1~north'], alpha: ['AA-1'] };
  for (const o of [owners, flipped]) {
    const { byAtom } = store.assignments(o);
    assert.equal(byAtom.get('AA-1'), 'alpha');
    // The cape is a split of the north, so the north (its nearest named parent) wins over AA-1.
    assert.equal(byAtom.get('AA-1~north~cape'), 'beta');
  }
  const { byAtom } = store.assignments({ gamma: ['AA-'], alpha: ['AA-2'], beta: ['AA-1!'] });
  assert.deepEqual(Object.fromEntries(byAtom), { 'AA-1': 'beta', 'AA-1~north': 'gamma', 'AA-1~north~cape': 'gamma', 'AA-2': 'alpha' });
});

test('assignments list the references that match no atom', async () => {
  const store = await openContent(FIXTURE);
  assert.deepEqual(store.assignments({ alpha: ['AA-1', 'ZZ-9'], beta: ['QQ-'] }).unknown, [{ owner: 'alpha', ref: 'ZZ-9' }, { owner: 'beta', ref: 'QQ-' }]);
});
