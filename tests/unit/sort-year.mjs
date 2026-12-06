// No build needed: node --test tests/unit/sort-year.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { sortYear } from '../../tools/build.mjs';

test('a step without when: sorts by the first year of its shown date', () => {
  assert.equal(sortYear('1676–1677'), '1676');
  assert.equal(sortYear('4 December 1676'), '1676');
  assert.equal(sortYear('490–479 BCE'), '-490');
  assert.equal(sortYear('44 BCE–14'), '-44');
  assert.equal(sortYear('14 March 44 BCE'), '-44');
  assert.equal(sortYear('c. 2334 BCE'), '-2334');
  assert.equal(sortYear('summer'), undefined);
  assert.equal(sortYear(undefined), undefined);
});
