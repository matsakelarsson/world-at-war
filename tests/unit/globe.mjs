// No build needed: node --test tests/unit/globe.mjs
// The globe in Node: the canvases record what is drawn, the theme is fixed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { topology } from 'topojson-server';
import { merge, mergeArcs } from 'topojson-client';
import { Globe, capOf, projector, vecRings } from '../../site/globe.js';
import { darkFill, mutedFill } from '../../site/colors.js';

// Three atoms in a row, west to east: A, B and C, each a degree square.
const square = (id, x) => ({ type: 'Feature', properties: { id }, geometry: { type: 'Polygon', coordinates: [[[x, 0], [x, 1], [x + 1, 1], [x + 1, 0], [x, 0]]] } });
const collection = (features) => ({ type: 'FeatureCollection', features });
const makeTopo = () => topology({
  atoms: collection([square('A', 0), square('B', 1), square('C', 2)]),
  // World land outside the atoms, as in the real data (an island to the east).
  world: collection([square('', 5)]),
  lakes: collection([]), rivers: collection([]),
}, 1e5);
const colors = ['#e0d0c0', '#c0d0e0', '#d0e0c0'];
const rgb = (hex) => `rgb(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)})`;
const LAND = '#eeeeee'; // the world land is filled with this text, atoms with no owner with its rgb()

/** A canvas whose 2D context records the colour of every fill. */
function canvas() {
  const fills = [], state = {};
  const ctx = new Proxy(state, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (key === 'fill') return () => { if (typeof target.fillStyle === 'string') fills.push(target.fillStyle); };
      return () => {};
    },
    set(target, key, value) { target[key] = value; return true; },
  });
  return { fills, style: {}, getContext: () => ctx };
}
function makeGlobe({ dark = false, merged = false } = {}) {
  const base = canvas(), lines = canvas();
  const globe = new Globe(makeTopo(), {
    base, lines, colors, merge, mergeArcs: merged ? mergeArcs : null, requestFrame: () => 1, createCanvas: canvas,
    theme: () => ({ dark, colors: { space: '#000000', sea: '#0000ff', seaCenter: '#0000ff', seaEdge: '#0000ff', seaInk: '#000000', land: LAND, river: '#0000ff', riverMajor: '#0000ff', bline: '#333333', coast: '#444444', line: '#555555' } }),
  });
  globe.setProjector(projector({ lon: 1.5, lat: 0.5, k: 4000 }, 400, 300));
  /** The fill colours of one drawing, without the sea and the land. */
  const drawn = (settled = true) => { base.fills.length = 0; globe.draw(settled); return new Set(base.fills.filter((c) => c !== LAND && c !== '#0000ff')); };
  return { globe, drawn };
}

test('each owner is filled in its colour, and owners out of focus are muted', () => {
  const { globe, drawn } = makeGlobe();
  globe.setOwners(Int16Array.from([0, 0, 1]), null, false);
  assert.deepEqual(drawn(), new Set([rgb(colors[0]), rgb(colors[1])]));
  globe.setOwners(Int16Array.from([0, 0, 1]), new Set([1]), false);
  assert.deepEqual(drawn(), new Set([rgb(mutedFill(colors[0], false)), rgb(colors[1])]));
});

test('land with no owner is plain land', () => {
  const { globe, drawn } = makeGlobe();
  globe.setOwners(Int16Array.from([-1, -1, 2]), null, false);
  assert.deepEqual(drawn(), new Set([rgb(LAND), rgb(colors[2])]));
});

test('in the dark theme the fills are the dark twins, after readTheme', () => {
  const { globe, drawn } = makeGlobe({ dark: true });
  globe.setOwners(Int16Array.from([0, 1, 1]), new Set([0]), false);
  assert.deepEqual(drawn(), new Set([rgb(darkFill(colors[0])), rgb(mutedFill(colors[1], true))]));
});

test('borders are drawn between atoms with different owners only', () => {
  const { globe } = makeGlobe();
  globe.setOwners(Int16Array.from([0, 0, 1]), null, false);
  const bc = [...globe.borders];
  assert.equal(bc.length, 1);
  globe.setOwners(Int16Array.from([0, 1, 1]), null, false);
  assert.equal(globe.borders.length, 1);
  assert.notDeepEqual([...globe.borders], bc);
  globe.setOwners(Int16Array.from([0, 1, 2]), null, false);
  assert.equal(globe.borders.length, 2);
  globe.setOwners(Int16Array.from([-1, -1, -1]), null, false);
  assert.equal(globe.borders.length, 0);
});

test('the same owners with another focus keep their borders; new geometry works them out again', () => {
  const { globe } = makeGlobe();
  const owners = Int16Array.from([0, 0, 1]);
  globe.setOwners(owners, null, false);
  const arcs = globe.borders;
  globe.setOwners(owners, new Set([0]), false);
  assert.equal(globe.borders, arcs);
  globe.setTopo(makeTopo());
  assert.notEqual(globe.borders, arcs);
  assert.deepEqual([...globe.borders], [...arcs]);
});

test('each owner\'s shape is its atoms merged', () => {
  const { globe } = makeGlobe();
  assert.deepEqual(globe.ownerShapes(), []);
  globe.setOwners(Int16Array.from([0, 0, 1]), null, false);
  const shapes = globe.ownerShapes();
  assert.deepEqual(shapes.map((s) => [s.o, s.polys.length]), [[0, 1], [1, 1]]);
  // A and B make one ring: no vertex is left in the middle of the shared edge's line x = 1 except its ends.
  const lons = new Set();
  for (const ring of shapes[0].polys[0].rings) for (let i = 0; i < ring.length; i += 3) lons.add(Math.round(Math.atan2(ring[i + 1], ring[i]) * 180 / Math.PI * 1000) / 1000);
  assert.deepEqual([...lons].sort(), [0, 1, 2]);
  assert.equal(globe.ownerShapes(), shapes, 'kept for the same owners');
});

test('while the globe moves, each colour is filled as its atoms merged, until the fills change', () => {
  const { globe, drawn } = makeGlobe({ merged: true });
  globe.setOwners(Int16Array.from([0, 0, 1]), null, false);
  const settled = drawn();
  globe.mergeFills();
  const { groups } = globe.merged;
  // A and B (owner 0) are one shape whose ring leaves out their shared edge; C (owner 1) is another.
  assert.deepEqual([...groups.values()].map((list) => list.length), [1, 1]);
  const ring = [...groups.values()][0][0].polys[0][0];
  const ab = [...globe.topo.objects.atoms.geometries[0].arcs[0], ...globe.topo.objects.atoms.geometries[1].arcs[0]].map((a) => (a < 0 ? ~a : a));
  const shared = ab.find((a, i) => ab.indexOf(a) !== i);
  assert.ok(!ring.some((a) => (a < 0 ? ~a : a) === shared), 'the edge between A and B is not traced');
  assert.deepEqual(drawn(false), settled, 'the same colours as atom by atom');
  globe.setOwners(Int16Array.from([0, 1, 1]), null, false);
  assert.notEqual(globe.merged.code, globe.code, 'out of date once the fills change, so atoms are drawn one by one');
  assert.deepEqual(drawn(false), new Set([rgb(colors[0]), rgb(colors[1])]));
  // A moving drawing waits to draw the settled one; requestFrame here never runs, so stop that.
  clearTimeout(globe.settleT); clearTimeout(globe.mergeT);
});

test('new geometry drops the merged fills and any merge under way', () => {
  const { globe } = makeGlobe({ merged: true });
  globe.setOwners(Int16Array.from([0, 0, 1]), null, false);
  globe.mergeFills();
  globe.mergeJob = { code: globe.code, steps: globe.mergeSteps() };
  // The site joins the rest of the world into the same topology object.
  globe.setTopo(globe.topo);
  assert.equal(globe.merged, null);
  assert.equal(globe.mergeJob, null);
});

test('finer water shows only when zoomed in, and dated water only in its period', () => {
  // A large river, a small one that a reservoir drowned (dated water entry 0)
  // and the reservoir (entry 1).
  const line = (props, coordinates) => ({ type: 'Feature', properties: props, geometry: { type: 'LineString', coordinates } });
  const topo = topology({
    atoms: collection([square('A', 0), square('B', 1), square('C', 2)]), world: collection([square('', 5)]),
    lakes: collection([{ ...square('', 1.2), properties: { r: 9, w: 1 } }]),
    rivers: collection([line({ name: 'Big', r: 3 }, [[0.1, 0.5], [2.9, 0.5]]), line({ name: 'Small', r: 8, w: 0 }, [[1.5, 0.1], [1.5, 0.9]])]),
  }, 1e5);
  const base = canvas();
  const globe = new Globe(topo, { base, lines: canvas(), colors, merge, requestFrame: () => 1, createCanvas: canvas,
    theme: () => ({ dark: false, colors: { space: '#000000', sea: '#0000ff', seaCenter: '#0000ff', seaEdge: '#0000ff', seaInk: '#000000', land: LAND, river: '#0000ff', riverMajor: '#0000ff', bline: '#333333', coast: '#444444', line: '#555555' } }) });
  globe.setProjector(projector({ lon: 1.5, lat: 0.5, k: 4000 }, 400, 300));
  globe.setOwners(Int16Array.from([0, 0, 1]), null, false);
  const riverArcs = (name) => topo.objects.rivers.geometries.find((g) => g.properties.name === name).arcs.map((a) => (a < 0 ? ~a : a));
  const shown = () => {
    const arcs = new Set(), lakes = [];
    const { strokeArcs, trace } = globe;
    globe.strokeArcs = function (ctx, list, vis) { if (ctx === base.getContext()) for (const a of list) arcs.add(a); return strokeArcs.call(this, ctx, list, vis); };
    globe.trace = function (ctx, s) { if (this.lakes.includes(s)) lakes.push(s); return trace.call(this, ctx, s); };
    globe.draw(true);
    Object.assign(globe, { strokeArcs, trace });
    const has = (name) => riverArcs(name).every((a) => arcs.has(a));
    return { big: has('Big'), small: has('Small'), lake: lakes.length > 0 };
  };
  globe.waterZoom = 1;
  assert.deepEqual(shown(), { big: true, small: false, lake: false }, 'rank 8 and 9 wait for zoom 1.6');
  globe.waterZoom = 2;
  assert.deepEqual(shown(), { big: true, small: true, lake: true }, 'all water shows until dated');
  globe.setWater([true, false]);
  assert.deepEqual(shown(), { big: true, small: true, lake: false }, 'before the dam: the river');
  globe.setWater([false, true]);
  assert.deepEqual(shown(), { big: true, small: false, lake: true }, 'after it: the reservoir');
});

test('marshes show from zoom 0.5, when on screen', () => {
  const { globe } = makeGlobe();
  const ring = (lon, lat) => vecRings([[[lon, lat], [lon + 0.5, lat], [lon + 0.5, lat + 0.5], [lon, lat + 0.5], [lon, lat]]]);
  const near = ring(1.2, 0.2), far = ring(90, 0);
  globe.setMarshes([{ kind: 'marsh', rings: near, cap: capOf(near) }, { kind: 'delta', rings: far, cap: capOf(far) }]);
  const drawn = () => {
    const kinds = [], { marshTile } = globe;
    globe.marshTile = function (ctx, kind) { kinds.push(kind); return marshTile.call(this, ctx, kind); };
    globe.draw(true);
    globe.marshTile = marshTile;
    return kinds;
  };
  globe.waterZoom = 0.4;
  assert.deepEqual(drawn(), []);
  globe.waterZoom = 1;
  assert.deepEqual(drawn(), ['marsh'], 'the delta on the far side is not drawn');
  globe.setMarshes([]);
  assert.deepEqual(drawn(), []);
});
