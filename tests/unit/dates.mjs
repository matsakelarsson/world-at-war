// No build needed: node --test tests/unit/dates.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { dateKey, isDate, isApproximate, keyOfYear, keyYearPart, yearOfKey, yearsBetween, yearNumber, yearAt, BEFORE_ALL, AFTER_ALL, inPeriod, writtenDate, endOfKey, keysWithin } from '../../site/dates.js';
import { bucketOf, bucketStarts } from '../../site/buckets.js';
import { BorderTimeline } from '../../site/border-timeline.js';

test('years before 1 are written with a minus sign, and there is no year 0', () => {
  assert.equal(dateKey('-480'), '-9520-00-00');
  assert.equal(dateKey('-1'), '-9999-00-00');
  assert.equal(dateKey('-3000'), '-7000-00-00');
  assert.equal(dateKey('-44-03-15'), '-9956-03-15');
  for (const bad of ['0', '-0', '0000', '-0000']) assert.equal(dateKey(bad), null, bad);
});

test('keys sort in date order as plain text, across the missing year 0', () => {
  const dates = ['-3000', '-2334', '-480', '-44-03-15', '-44-12', '-1', '1', '9', '476', '800', '1658-02-26', '2026'];
  const keys = dates.map(dateKey);
  assert.deepEqual([...keys].sort(), keys);
  assert.ok(BEFORE_ALL < dateKey('-9999'));
  assert.ok(AFTER_ALL > dateKey('9999-12-31'));
  assert.ok(inPeriod(dateKey('-480'), dateKey('-500'), dateKey('1')));
});

test('a key gives back its year, and a year its key', () => {
  for (const y of [-3000, -480, -1, 1, 800, 1648, 2026]) {
    assert.equal(yearOfKey(keyOfYear(y)), y);
    assert.equal(keyOfYear(y), dateKey(String(y)));
  }
  assert.equal(yearOfKey('1648-10-24'), 1648);
  assert.equal(yearOfKey(null), null);
  assert.equal(keyOfYear(1648, '12-31'), '1648-12-31');
  assert.equal(keyYearPart('-9520-03-00'), '-9520');
});

test('years between two dates skip year 0', () => {
  assert.equal(yearsBetween(-1, 1), 1);
  assert.equal(yearsBetween(-44, 14), 57);
  assert.equal(yearsBetween(800, 1648), 848);
  for (const y of [-3000, -1, 1, 2026]) assert.equal(yearAt(yearNumber(y)), y);
});

test('files are split by century on both sides of year 1', () => {
  const items = ['-2500', '-2499', '-480', '-401', '-400', '-1', '1', '99', '100', '1914'].map((y) => ({ year: keyYearPart(dateKey(y)), size: 1 }));
  const starts = bucketStarts(items, 1000);
  // BCE centuries count down from their first year: 2500 and 2499 BCE share
  // the file for 2500–2401 BCE ("-7500"), 480 and 401 BCE the one for 500–401 BCE.
  assert.deepEqual(starts, ['-7500', '-9500', '-9600', '-9900', '0000', '0100', '1900']);
  assert.equal(bucketOf(starts, dateKey('-450')), '-9500');
  assert.equal(bucketOf(starts, dateKey('-1')), '-9900');
  assert.equal(bucketOf(starts, dateKey('50')), '0000');
  assert.equal(bucketOf(starts, dateKey('1950')), '1900');
});

test('a border timeline with dates on both sides of year 1 resolves in date order', async () => {
  const entries = [
    { k: dateKey('-480'), d: '-480', s: 'persia', c: [0, 0] },
    { k: dateKey('-1'), d: '-1', s: 'rome', c: [0, 1] },
    { k: dateKey('800'), d: '800', s: 'franks', c: [0, -1] },
  ];
  const polities = [{ id: 'persia' }, { id: 'rome' }];
  const memory = BorderTimeline.fromEntries({ polities, atoms: ['A'], entries });
  assert.deepEqual([...memory.ownersAt(dateKey('-300'))], [0]);
  assert.deepEqual([...memory.ownersAt(dateKey('50'))], [1]);
  const starts = ['-9500', '-9900', '0800'];
  const files = memory.buckets(starts);
  const fetched = BorderTimeline.fromBuckets({ polities, atoms: 1, keys: entries.map((e) => e.k), buckets: starts, load: async (b) => structuredClone(files.get(b)) });
  await fetched.ready(dateKey('50'));
  assert.deepEqual([...fetched.ownersAt(dateKey('50'))], [1]);
});

test('a real date is written exactly as the content writes it', () => {
  for (const good of ['1658', '1658-02', '1658-02-26', '50', '-480', '-44-03-15', '-5-02-29', '2000-02-29']) assert.ok(isDate(good), good);
  for (const bad of ['0', '1658-00', '1658-02-00', '1658-00-00', '1658-13', '1658-02-30', '1900-02-29', '-4-02-29', ' 1658', 'soon', null]) assert.ok(!isDate(bad), String(bad));
});

test('an approximate date sorts like the plain date', () => {
  assert.equal(dateKey('c. -2334'), dateKey('-2334'));
  assert.equal(dateKey('c. 1100'), '1100-00-00');
  assert.ok(isDate('c. -2334') && isDate('c. 1100-05'));
  assert.ok(isApproximate('c. -2334') && !isApproximate('-2334') && !isApproximate(null));
  for (const bad of ['c.-2334', 'c -2334', 'ca. 1100', 'c. 0']) assert.equal(dateKey(bad), null, bad);
});

test('a key turns back into the date content writes', () => {
  for (const d of ['-541', '1679', '1679-09', '1679-09-26', '-2334-05']) assert.equal(writtenDate(dateKey(d)), d);
  assert.equal(writtenDate(endOfKey(dateKey('-541'))), '-541');
  assert.equal(writtenDate(endOfKey(dateKey('1679-09'))), '1679-09');
});

test('a key lies within its month and its year', () => {
  assert.deepEqual(keysWithin(dateKey('1679-09-26')), ['1679-00-00', '1679-09-00', '1679-09-26']);
  assert.deepEqual(keysWithin(dateKey('-363')), [dateKey('-363')]);
  assert.deepEqual(keysWithin(dateKey('568-04')), ['0568-00-00', '0568-04-00']);
});
