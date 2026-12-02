// Run after npm run build: node --test tests/topology.mjs
// The base map comes in two files (site/topology.js): put back together,
// they must give every atom, land tile, lake and river the same shape as the
// full topology in site-data/.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { feature } from 'topojson-client';
import { joinTopology } from '../site/topology.js';
const load = (url) => JSON.parse(readFileSync(new URL(url, import.meta.url)));
const full = load('../site-data/atoms.topo.json');
const first = load('../dist/data/atoms.topo.json');
const far = load('../dist/data/atoms-far.json');

test('the first file keeps every atom, in order', () => {
  assert.deepEqual(first.objects.atoms.geometries.map((g) => g.properties.id), full.objects.atoms.geometries.map((g) => g.properties.id));
  assert.ok(far.atoms.length > 0 && far.atoms.length < full.objects.atoms.geometries.length);
});

test('first + far = the full topology', () => {
  const joined = joinTopology(first, far);
  assert.equal(joined.arcs.length, full.arcs.length);
  const shape = (topo, g) => JSON.stringify(feature(topo, g).geometry);
  full.objects.atoms.geometries.forEach((g, i) => assert.equal(shape(joined, joined.objects.atoms.geometries[i]), shape(full, g), g.properties.id));
  for (const k of ['world', 'lakes', 'rivers']) {
    const a = joined.objects[k].geometries.map((g) => shape(joined, g)).sort();
    const b = full.objects[k].geometries.map((g) => shape(full, g)).sort();
    assert.deepEqual(a, b, k);
  }
});
