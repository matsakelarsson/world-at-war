// A trip's journey (GLOSSARY.md, "Journey"): legs by land, by sea or by river,
// each a smooth curve on the sphere through its points, and a test of where
// a curve runs over land, so that a voyage keeps off the islands and a march
// keeps off the sea. The build uses these; tests/unit/journey.mjs checks them.
import { geoBounds, geoContains } from 'd3-geo';
import { feature } from 'topojson-client';

const RAD = Math.PI / 180;
const toV = ([lon, lat]) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];
const toLL = ([x, y, z]) => [Math.atan2(y, x) / RAD, Math.asin(Math.max(-1, Math.min(1, z / Math.hypot(x, y, z)))) / RAD];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const lerp = (a, b, t0, t1, t) => (t1 === t0 ? a : a.map((v, i) => (v * (t1 - t) + b[i] * (t - t0)) / (t1 - t0)));
const angle = (a, b) => 2 * Math.asin(Math.min(1, Math.hypot(...sub(a, b)) / 2));

/**
 * The points of a curve through `points` ([lon, lat]): a centripetal
 * Catmull-Rom spline through their unit vectors, which neither overshoots
 * nor loops, turned back onto the sphere, with a point at least every `step`
 * radians. Its ends run straight on to their neighbours.
 */
export function smoothLine(points, step = 0.004) {
  const V = points.map(toV).filter((v, i, all) => !i || angle(v, all[i - 1]) > 1e-9);
  if (V.length < 2) return V.map(toLL);
  const out = [toLL(V[0])];
  for (let i = 0; i < V.length - 1; i++) {
    const p1 = V[i], p2 = V[i + 1];
    const p0 = V[i - 1] || p1.map((v, k) => 2 * v - p2[k]);
    const p3 = V[i + 2] || p2.map((v, k) => 2 * v - p1[k]);
    // Knots spaced by the square root of the chord: the centripetal kind.
    const t1 = Math.sqrt(Math.hypot(...sub(p1, p0))) || 1e-6;
    const t2 = t1 + (Math.sqrt(Math.hypot(...sub(p2, p1))) || 1e-6);
    const t3 = t2 + (Math.sqrt(Math.hypot(...sub(p3, p2))) || 1e-6);
    const n = Math.max(1, Math.ceil(angle(p1, p2) / step));
    for (let k = 1; k <= n; k++) {
      const t = t1 + ((t2 - t1) * k) / n;
      const a1 = lerp(p0, p1, 0, t1, t), a2 = lerp(p1, p2, t1, t2, t), a3 = lerp(p2, p3, t2, t3, t);
      const b1 = lerp(a1, a2, 0, t2, t), b2 = lerp(a2, a3, t1, t3, t);
      out.push(toLL(lerp(b1, b2, t1, t2, t)));
    }
  }
  return out;
}

/**
 * Whether a [lon, lat] point is on land as the map draws it: in an atom or
 * in the land outside them (the `atoms` and `world` objects of `topo`).
 */
export function landTest(topo) {
  const polygons = [];
  for (const name of ['atoms', 'world']) {
    for (const f of feature(topo, topo.objects[name]).features) {
      const g = f.geometry;
      if (!g) continue;
      for (const coordinates of g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []) {
        const p = { type: 'Polygon', coordinates };
        polygons.push({ p, b: geoBounds(p) });
      }
    }
  }
  // Polygons by the one-degree cells their boxes touch; a box whose west edge
  // is east of its east edge crosses the antimeridian.
  const cells = new Map();
  for (const poly of polygons) {
    const [[w, s], [e, n]] = poly.b;
    const lons = w <= e ? [[w, e]] : [[w, 180], [-180, e]];
    for (const [a, b] of lons) {
      for (let x = Math.floor(a); x <= Math.floor(b); x++) {
        for (let y = Math.floor(s); y <= Math.floor(n); y++) {
          const k = x * 1000 + y;
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push(poly);
        }
      }
    }
  }
  return ([lon, lat]) => (cells.get(Math.floor(lon) * 1000 + Math.floor(lat)) || []).some(({ p }) => geoContains(p, [lon, lat]));
}

/**
 * Where a leg's curve runs where it should not: over land for more than
 * `seaKm` on a voyage by sea, over sea for more than `landKm` on a march by
 * land (a river is not tested). A run at either end, where a port or a town
 * lies a little inland or on the shore, counts only beyond `endKm`. Returns
 * the middle of each such run, [lon, lat].
 */
export function wrongGround(points, by, onLand, { seaKm = 2, landKm = 25, endKm = 10 } = {}) {
  if (by === 'river') return [];
  const curve = smoothLine(points, 0.0002);
  const want = by === 'land';
  const runs = [];
  let start = -1, length = 0;
  curve.forEach((ll, i) => {
    const wrong = onLand(ll) !== want;
    if (wrong && start < 0) { start = i; length = 0; }
    else if (wrong) length += angle(toV(curve[i - 1]), toV(ll)) * 6371;
    if ((!wrong || i === curve.length - 1) && start >= 0) {
      const end = wrong ? i : i - 1;
      const atEnd = start === 0 || end === curve.length - 1;
      if (length > (atEnd ? endKm : by === 'sea' ? seaKm : landKm)) runs.push(curve[(start + end) >> 1]);
      start = -1;
    }
  });
  return runs;
}
