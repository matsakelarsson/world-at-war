// World at War — the globe. An orthographic projection drawn on canvas.
//
// Geometry comes from data/atoms.topo.json in longitude and latitude. Every
// vertex is kept as a unit vector, so projecting a point is three dot
// products. Points on the far side are pushed out to the horizon circle along
// their direction from the centre. That keeps a polygon that crosses the
// horizon closed and filled correctly, provided no polygon is larger than a
// hemisphere: the atoms are regions, and tools/build-geo.mjs cuts the world
// land into 30° tiles.
//
// The site tells the globe who owns each atom (setOwners); the globe works
// out the fills, the borders between owners and each owner's merged shape.
// What depends on the browser is passed in, so tests can run it in Node:
//   new Globe(topo, {
//     base, lines,      the two canvases (see the constructor)
//     colors,           each polity's pastel fill, by owner number
//     theme,            () => { dark, colors: { space, sea, … } }: read again by readTheme()
//     createCanvas,     () => a canvas for off-screen drawing
//     merge,            topojson-client's merge(topology, geometries)
//     mergeArcs,        topojson-client's mergeArcs(topology, geometries), optional:
//                       with it, atoms of one colour are filled as one shape while the globe moves
//     requestFrame,     requestAnimationFrame by default
//   })
import { darkFill, mutedFill } from './colors.js';

export const R = 6371.0088; // km, as in tools/projection.mjs
const LAEA_CENTER = [10, 52]; // the authoring projection (tools/projection.mjs)
const RAD = Math.PI / 180;
// Vertices whose Visvalingam area is under this many square pixels are left
// out: a coarser cut while the globe moves, a finer one once it settles.
const AREA_MOVING = 0.6, AREA_SETTLED = 0.12;
// Heat marks (peoples without a state): the width of their soft edge on the
// ground, and how strongly they tint the land below.
const PEOPLE_EDGE_KM = 60, PEOPLE_ALPHA = { light: 0.5, dark: 0.6 };
// While the view changes between drawings, the relief and the heat marks are
// worked out on canvases of at most about this many pixels, then smoothed up
// to size; once it stops (settled, or drawn twice more at the same view) they
// are drawn at their settled detail (draw: sharp).
const MOVING_PIXELS = 60000;
// Rivers and lakes come in tiers by their Natural Earth rank (0 the largest):
// a tier shows from the map zoom given here (the labels' min_zoom scale), so
// the finer water comes in as the reader zooms in.
export const WATER_TIERS = [[5, 0], [7, 0.9], [9, 1.6], [Infinity, 2.6]]; // [highest rank, zoom]
export const waterTier = (r) => WATER_TIERS.findIndex(([rank]) => r <= rank);
// Marshes and deltas show from this map zoom.
const MARSH_ZOOM = 0.5;

export function unit(lon, lat) {
  const l = lon * RAD, p = lat * RAD, c = Math.cos(p);
  return [c * Math.cos(l), c * Math.sin(l), Math.sin(p)];
}
export function lonLat(x, y, z) {
  return [Math.atan2(y, x) / RAD, Math.asin(Math.max(-1, Math.min(1, z))) / RAD];
}
/** A frame at a point: forward (out of the globe), east and north unit vectors. */
function frame(lon, lat) {
  const l = lon * RAD, p = lat * RAD, cl = Math.cos(l), sl = Math.sin(l), cp = Math.cos(p), sp = Math.sin(p);
  return { f: [cp * cl, cp * sl, sp], e: [-sl, cl, 0], n: [-sp * cl, -sp * sl, cp] };
}
const LAEA = frame(...LAEA_CENTER);

/**
 * A view is {lon, lat, k}: the point at the centre and the globe's radius in
 * CSS pixels. North is always up.
 */
export function projector(view, w, h) {
  const { f, e, n } = frame(view.lon, view.lat);
  const k = view.k, cx = w / 2, cy = h / 2;
  const [fx, fy, fz] = f, [ex, ey] = e, [nx, ny, nz] = n;
  return {
    view, w, h, k, cx, cy, f, e, n,
    /** Unit vector -> [x, y, z]: screen pixels, and z > 0 on the near side. */
    vec(x, y, z) { return [cx + k * (x * ex + y * ey), cy - k * (x * nx + y * ny + z * nz), x * fx + y * fy + z * fz]; },
    point(lon, lat) { const v = unit(lon, lat); return this.vec(v[0], v[1], v[2]); },
    /** Screen pixels -> [lon, lat], or null off the globe. */
    invert(sx, sy) {
      const X = (sx - cx) / k, Y = -(sy - cy) / k, r2 = X * X + Y * Y;
      if (r2 > 1) return null;
      const Z = Math.sqrt(1 - r2);
      return lonLat(X * ex + Y * nx + Z * fx, X * ey + Y * ny + Z * fy, Y * nz + Z * fz);
    },
  };
}

/** The view that fits a box [lon, lat, wKm, hKm] into w × h pixels. */
export function fitBox([lon, lat, bw, bh], w, h) {
  return { lon, lat, k: Math.min(w / (bw / R), h / (bh / R)) };
}

/** The authoring projection's km (x east, y south) -> [lon, lat]. */
export function laeaInvert(x, y) {
  const rho = Math.hypot(x, y) / R;
  if (!rho) return LAEA_CENTER.slice();
  const c = 2 * Math.asin(Math.min(1, rho / 2)), s = Math.sin(c) / (rho * R), cc = Math.cos(c);
  const { f, e, n } = LAEA;
  const v = [0, 1, 2].map((i) => cc * f[i] + s * (x * e[i] - y * n[i]));
  return lonLat(v[0], v[1], v[2]);
}

/** Rings of [lon, lat] -> rings of unit vectors (flat Float64Arrays). */
export function vecRings(rings) {
  return rings.map((r) => {
    const out = new Float64Array(r.length * 3);
    r.forEach(([lon, lat], i) => { const v = unit(lon, lat); out[3 * i] = v[0]; out[3 * i + 1] = v[1]; out[3 * i + 2] = v[2]; });
    return out;
  });
}
/**
 * A line through [lon, lat] points along great circles, as flat unit vectors
 * (like vecRings), with a point at least every `step` radians.
 */
export function arcLine(points, step = 0.01) {
  const out = [];
  let p = null;
  for (const [lon, lat] of points) {
    const q = unit(lon, lat);
    if (p) {
      const angle = Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])));
      const n = Math.ceil(angle / step), s = Math.sin(angle);
      for (let i = 1; i < n; i++) {
        const a = Math.sin((1 - i / n) * angle) / s, b = Math.sin((i / n) * angle) / s;
        out.push(a * p[0] + b * q[0], a * p[1] + b * q[1], a * p[2] + b * q[2]);
      }
    }
    out.push(q[0], q[1], q[2]);
    p = q;
  }
  return Float64Array.from(out);
}
/** A box ([lon, lat, width km, height km]) around [lon, lat] points, `margin` times their extent and at least `min` km. */
export function boxAround(points, margin = 1.2, min = 600) {
  let sx = 0, sy = 0, sz = 0;
  for (const [lon, lat] of points) { const v = unit(lon, lat); sx += v[0]; sy += v[1]; sz += v[2]; }
  const l = Math.hypot(sx, sy, sz) || 1;
  const [lon, lat] = lonLat(sx / l, sy / l, sz / l);
  const pj = projector({ lon, lat, k: R }, 0, 0);
  let w = 0, h = 0;
  for (const p of points) { const [x, y] = pj.point(p[0], p[1]); w = Math.max(w, Math.abs(x)); h = Math.max(h, Math.abs(y)); }
  return [lon, lat, Math.max(min, 2 * w * margin), Math.max(min, 2 * h * margin)];
}
/** Bounding cap of flat unit-vector rings: [x, y, z, radius in radians]. */
export function capOf(rings) {
  let sx = 0, sy = 0, sz = 0;
  for (const r of rings) for (let i = 0; i < r.length; i += 3) { sx += r[i]; sy += r[i + 1]; sz += r[i + 2]; }
  const l = Math.hypot(sx, sy, sz) || 1;
  sx /= l; sy /= l; sz /= l;
  let min = 1;
  for (const r of rings) for (let i = 0; i < r.length; i += 3) { const d = r[i] * sx + r[i + 1] * sy + r[i + 2] * sz; if (d < min) min = d; }
  return [sx, sy, sz, Math.acos(Math.max(-1, min))];
}
/** 0: hidden or off screen, 1: possibly visible, 2: wholly on the near side and on screen. */
export function capVisible(pj, cap, pad = 0) {
  const [x, y, z, r] = cap;
  const d = x * pj.f[0] + y * pj.f[1] + z * pj.f[2];
  const a = Math.acos(Math.max(-1, Math.min(1, d)));
  if (a - r > Math.PI / 2 + 0.002) return 0;
  if (d <= 0) return 1;
  const [sx, sy] = pj.vec(x, y, z), rr = pj.k * r + pad;
  if (sx + rr < 0 || sx - rr > pj.w || sy + rr < 0 || sy - rr > pj.h) return 0;
  return a + r < Math.PI / 2 && sx - rr >= 0 && sx + rr <= pj.w && sy - rr >= 0 && sy + rr <= pj.h ? 2 : 1;
}
/** Project flat unit-vector rings to screen rings [[x, y], …], far side on the horizon. */
export function screenRings(pj, rings, tol = 0.5) {
  const out = [];
  const { k, cx, cy } = pj, [fx, fy, fz] = pj.f, [ex, ey] = pj.e, [nx, ny, nz] = pj.n;
  for (const r of rings) {
    const ring = [];
    let lx = Infinity, ly = Infinity;
    for (let i = 0; i < r.length; i += 3) {
      const x = r[i], y = r[i + 1], z = r[i + 2];
      let sx = cx + k * (x * ex + y * ey), sy = cy - k * (x * nx + y * ny + z * nz);
      if (x * fx + y * fy + z * fz < 0) { const dx = sx - cx, dy = sy - cy, d = Math.hypot(dx, dy) || 1; sx = cx + dx / d * k; sy = cy + dy / d * k; }
      if (Math.abs(sx - lx) > tol || Math.abs(sy - ly) > tol || i === r.length - 3) { ring.push([sx, sy]); lx = sx; ly = sy; }
    }
    if (ring.length >= 3) out.push(ring);
  }
  return out;
}
/** SVG path data for filled rings (flat unit vectors). */
export function ringsPath(pj, rings) {
  let d = '';
  for (const r of screenRings(pj, rings)) d += 'M' + r.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L') + 'Z';
  return d;
}
/**
 * Open lines (flat unit vectors) cut at the horizon -> pieces of [[x, y], …].
 * A piece that leaves or enters the near side ends on the horizon circle.
 */
export function screenLines(pj, lines) {
  const out = [];
  const { k, cx, cy } = pj, [fx, fy, fz] = pj.f, [ex, ey] = pj.e, [nx, ny, nz] = pj.n;
  for (const l of lines) {
    let piece = null, px = 0, py = 0, pz = 0;
    for (let i = 0; i < l.length; i += 3) {
      const x = l[i], y = l[i + 1], z = l[i + 2];
      const sx = cx + k * (x * ex + y * ey), sy = cy - k * (x * nx + y * ny + z * nz), sz = x * fx + y * fy + z * fz;
      if (i && (sz >= 0) !== (pz >= 0)) {
        // Where the segment crosses the horizon, pushed out onto the circle.
        const t = pz / (pz - sz), hx = px + (sx - px) * t - cx, hy = py + (sy - py) * t - cy, d = Math.hypot(hx, hy) || 1;
        const h = [cx + hx / d * k, cy + hy / d * k];
        if (piece) { piece.push(h); out.push(piece); piece = null; } else piece = [h];
      }
      if (sz >= 0) (piece ||= []).push([sx, sy]);
      px = sx; py = sy; pz = sz;
    }
    if (piece && piece.length > 1) out.push(piece);
  }
  return out;
}
export function linesPath(pj, lines) {
  let d = '';
  for (const p of screenLines(pj, lines)) if (p.length > 1) d += 'M' + p.map((q) => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join('L');
  return d;
}

/**
 * Visvalingam's effective area of every vertex, in square radians on the unit
 * sphere, with arc ends kept always. Both sides of a shared border use the
 * same arc, so leaving out the same vertices opens no gaps between them.
 */
function visvalingam(P, start, A) {
  const W = new Float32Array(start[A]).fill(Infinity);
  let max = 0;
  for (let a = 0; a < A; a++) max = Math.max(max, start[a + 1] - start[a]);
  const prev = new Int32Array(max), next = new Int32Array(max), area = new Float64Array(max);
  const heap = new Int32Array(max), pos = new Int32Array(max);
  for (let a = 0; a < A; a++) {
    const s = start[a], n = start[a + 1] - s;
    if (n < 3) continue;
    const tri = (i) => {
      const p = 3 * (s + prev[i]), q = 3 * (s + i), r = 3 * (s + next[i]);
      const ux = P[p] - P[q], uy = P[p + 1] - P[q + 1], uz = P[p + 2] - P[q + 2];
      const vx = P[r] - P[q], vy = P[r + 1] - P[q + 1], vz = P[r + 2] - P[q + 2];
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      return Math.sqrt(cx * cx + cy * cy + cz * cz) / 2;
    };
    let size = 0;
    const swap = (i, j) => { const t = heap[i]; heap[i] = heap[j]; heap[j] = t; pos[heap[i]] = i; pos[heap[j]] = j; };
    const up = (i) => { while (i > 0) { const p = (i - 1) >> 1; if (area[heap[i]] >= area[heap[p]]) break; swap(i, p); i = p; } };
    const down = (i) => {
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < size && area[heap[l]] < area[heap[m]]) m = l;
        if (r < size && area[heap[r]] < area[heap[m]]) m = r;
        if (m === i) return;
        swap(i, m); i = m;
      }
    };
    for (let i = 1; i < n - 1; i++) { prev[i] = i - 1; next[i] = i + 1; }
    for (let i = 1; i < n - 1; i++) { area[i] = tri(i); heap[size] = i; pos[i] = size; up(size++); }
    let last = 0;
    while (size) {
      const i = heap[0];
      swap(0, --size); down(0);
      // Never less than a vertex removed before it, so a threshold keeps a prefix.
      last = Math.max(area[i], last);
      W[s + i] = last;
      const p = prev[i], q = next[i];
      next[p] = q; prev[q] = p;
      if (p > 0) { area[p] = tri(p); up(pos[p]); down(pos[p]); }
      if (q < n - 1) { area[q] = tri(q); up(pos[q]); down(pos[q]); }
    }
  }
  return W;
}

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const hexRgb = (s) => {
  s = s.trim();
  if (s[0] === '#') {
    const h = s.length === 4 ? s.slice(1).split('').map((c) => c + c).join('') : s.slice(1, 7);
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const m = s.match(/\d+(\.\d+)?/g);
  return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
};
const rgbText = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;

/**
 * Blur RGBA pixels in place: premultiply, box passes each way (three are
 * close to a Gaussian), unpremultiply.
 */
function boxBlur(px, w, h, r, passes = 3) {
  const n = w * h, f = new Float32Array(n * 4), t = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const a = px[4 * i + 3] / 255;
    f[4 * i] = px[4 * i] * a; f[4 * i + 1] = px[4 * i + 1] * a; f[4 * i + 2] = px[4 * i + 2] * a; f[4 * i + 3] = px[4 * i + 3];
  }
  const pass = (src, dst, len, lines, step, lineStep) => {
    const d = 2 * r + 1;
    for (let l = 0; l < lines; l++) {
      const o = l * lineStep;
      for (let c = 0; c < 4; c++) {
        let sum = 0;
        for (let i = -r; i <= r; i++) sum += src[o + Math.min(len - 1, Math.max(0, i)) * step + c];
        for (let i = 0; i < len; i++) {
          dst[o + i * step + c] = sum / d;
          sum += src[o + Math.min(len - 1, i + r + 1) * step + c] - src[o + Math.max(0, i - r) * step + c];
        }
      }
    }
  };
  for (let k = 0; k < passes; k++) { pass(f, t, w, h, 4, 4 * w); pass(t, f, h, w, 4 * w, 4); }
  for (let i = 0; i < n; i++) {
    const a = f[4 * i + 3], m = a > 0 ? 255 / a : 0;
    px[4 * i] = f[4 * i] * m; px[4 * i + 1] = f[4 * i + 1] * m; px[4 * i + 2] = f[4 * i + 2] * m; px[4 * i + 3] = a;
  }
}

export class Globe {
  /**
   * base: canvas under the step areas (sea, land, relief, rivers, lakes);
   * lines: canvas above them (borders and coasts).
   */
  constructor(topo, { base, lines, colors, theme, createCanvas, merge, mergeArcs = null, requestFrame = globalThis.requestAnimationFrame?.bind(globalThis) }) {
    this.base = base; this.lines = lines;
    this.bctx = base.getContext('2d'); this.lctx = lines.getContext('2d');
    this.polityColors = colors;
    this.theme = theme; this.createCanvas = createCanvas; this.merge = merge; this.mergeArcs = mergeArcs; this.requestFrame = requestFrame;
    this.owners = null; this.focus = null;
    this.setTopo(topo);
    // A ten-degree graticule, as lines of unit vectors.
    const grat = [];
    for (let lon = -180; lon < 180; lon += 10) { const l = []; for (let lat = -80; lat <= 80; lat += 1) l.push(...unit(lon, lat)); grat.push(Float64Array.from(l)); }
    for (let lat = -80; lat <= 80; lat += 10) { const l = []; for (let lon = -180; lon <= 180; lon += 1) l.push(...unit(lon, lat)); grat.push(Float64Array.from(l)); }
    this.graticule = grat;

    // Fill state: a colour code per atom (-1 land, 2o polity o, 2o+1 polity o muted).
    this.code = new Int32Array(this.NA).fill(-1);
    this.fromRGB = new Float32Array(this.NA * 3);
    this.fading = null; // {t0, atoms: Int32Array}
    this.borderArcs = new Int32Array(0);
    this.peoples = [];
    this.viewKey = ''; this.repeats = 0; this.sharp = false; // draw
    this.treatyLines = [];
    this.peopleCanvas = null;
    this.relief = null;
    this.reliefAlpha = 0;
    this.showGraticule = false;
    // The map zoom on the labels' min_zoom scale, set by the site: which water tiers show.
    this.waterZoom = Infinity;
    this.waterOn = null;
    this.marshes = [];
    this.marshTiles = new Map();
    this.pj = null; this.dpr = 1;
    this.drawnView = null; this.raf = 0; this.lastDraw = 0;
    this.readTheme();
  }

  /**
   * Prepare the geometry: arcs as unit vectors, shapes, coasts and shared
   * borders. Called again when the rest of the world arrives (site/topology.js);
   * atom indices stay the same, so the fill state is kept.
   */
  setTopo(topo) {
    this.topo = topo;
    const { scale: [kx, ky], translate: [tx, ty] } = topo.transform;
    let n = 0;
    for (const a of topo.arcs) n += a.length;
    const A = topo.arcs.length;
    const P = new Float64Array(n * 3), start = new Int32Array(A + 1), seam = new Uint8Array(A);
    let j = 0;
    topo.arcs.forEach((arc, i) => {
      start[i] = j;
      let x = 0, y = 0, onSeam = arc.length > 1;
      let lon0 = null, lat0 = null, sameLon = true, sameLat = true;
      for (const [dx, dy] of arc) {
        x += dx; y += dy;
        const lon = x * kx + tx, lat = y * ky + ty, v = unit(lon, lat);
        P[3 * j] = v[0]; P[3 * j + 1] = v[1]; P[3 * j + 2] = v[2]; j++;
        // Arcs along the antimeridian, the south pole or a tile edge are cuts in
        // the data, not coasts.
        if (lon0 === null) { lon0 = lon; lat0 = lat; }
        if (Math.abs(lon - lon0) > 1e-4) sameLon = false;
        if (Math.abs(lat - lat0) > 1e-4) sameLat = false;
        if (!(Math.abs(Math.abs(lon) - 180) < 1e-3 || lat < -89.99)) onSeam = false;
      }
      const onTile = (sameLon && Math.abs(lon0 / 30 - Math.round(lon0 / 30)) < 1e-4) || (sameLat && Math.abs(lat0 / 30 - Math.round(lat0 / 30)) < 1e-4);
      seam[i] = onSeam || (onTile && arc.length > 1) ? 1 : 0;
    });
    start[A] = j;
    this.P = P; this.start = start; this.N = n; this.A = A;
    this.W = visvalingam(P, start, A);
    this.thr = 0;
    this.SX = new Float32Array(n); this.SY = new Float32Array(n); this.SZ = new Float32Array(n);
    this.projected = new Int32Array(A); this.frame = 0; // the drawing each arc was last projected for

    // Arc caps, for culling lines, and for each the cosine of the angle from
    // the view's centre beyond which it is wholly hidden (as capVisible).
    const arcCap = new Float64Array(A * 4), arcHide = new Float64Array(A);
    for (let i = 0; i < A; i++) {
      const c = capOf([P.subarray(3 * start[i], 3 * start[i + 1])]);
      arcCap.set(c, 4 * i);
      const hide = c[3] + Math.PI / 2 + 0.002;
      arcHide[i] = hide < Math.PI ? Math.cos(hide) : -Infinity;
    }
    this.arcCap = arcCap; this.arcHide = arcHide;

    const polys = (g) => (g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : []);
    const geomCap = (ps) => {
      const pts = [];
      for (const p of ps) for (const r of p) for (const a of r) { const i = a < 0 ? ~a : a; pts.push(P.subarray(3 * start[i], 3 * start[i + 1])); }
      return capOf(pts);
    };
    const shapes = (obj) => obj.geometries.map((g) => { const ps = polys(g).map((p) => p.map((r) => Int32Array.from(r))); return { polys: ps, cap: ps.length ? geomCap(ps) : [0, 0, 1, -1] }; });
    this.atoms = shapes(topo.objects.atoms);
    this.world = shapes(topo.objects.world);
    // Lakes, with their tier and `w`: the dated water entry that shows them, if any.
    this.lakes = shapes(topo.objects.lakes).map((l, i) => {
      const { r = 0, w } = topo.objects.lakes.geometries[i].properties || {};
      return { ...l, tier: waterTier(r), w };
    });
    this.NA = this.atoms.length;
    this.geomCap = geomCap;
    // The merged fills and any merge under way are for the old geometry
    // (the site joins the rest of the world into the same topology object).
    this.merged = null; this.mergeJob = null;

    // Who uses each arc: atom index, or -2 for the world land.
    const use0 = new Int32Array(A).fill(-1), use1 = new Int32Array(A).fill(-1), uses = new Uint8Array(A);
    const note = (who) => (a) => { const i = a < 0 ? ~a : a; if (uses[i] === 0) use0[i] = who; else if (uses[i] === 1) use1[i] = who; uses[i]++; };
    this.atoms.forEach((s, i) => { const f = note(i); for (const p of s.polys) for (const r of p) r.forEach(f); });
    const fw = note(-2);
    for (const s of this.world) for (const p of s.polys) for (const r of p) r.forEach(fw);
    this.use0 = use0; this.use1 = use1;
    this.coastArcs = Int32Array.from([...Array(A).keys()].filter((i) => uses[i] === 1 && !seam[i]));
    this.sharedArcs = Int32Array.from([...Array(A).keys()].filter((i) => uses[i] === 2 && use0[i] !== use1[i]));

    // Rivers: lines of arcs, drawn wider for a river at least 500 km long, in
    // groups by width, tier and dated water entry. A river is the pieces of
    // one name that meet end to end, so that the Severn of Wales is not
    // lengthened by the Severn of Canada.
    const lineArcs = (g) => (g.type === 'LineString' ? [g.arcs] : g.type === 'MultiLineString' ? g.arcs : []);
    const rivers = topo.objects.rivers.geometries.map((g) => {
      const arcs = lineArcs(g).flat().map((a) => (a < 0 ? ~a : a));
      let len = 0;
      for (const i of arcs) {
        for (let q = start[i] + 1; q < start[i + 1]; q++) {
          const d = P[3 * q] * P[3 * q - 3] + P[3 * q + 1] * P[3 * q - 2] + P[3 * q + 2] * P[3 * q - 1];
          len += Math.acos(Math.min(1, d)) * R;
        }
      }
      const { name = '', r = 0, w } = g.properties || {};
      return { name, tier: waterTier(r), w, arcs, len };
    });
    const root = rivers.map((_, i) => i);
    const find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
    const ends = new Map();
    rivers.forEach((rv, i) => {
      if (!rv.name) return;
      for (const a of rv.arcs) for (const q of [start[a], start[a + 1] - 1]) {
        const key = `${rv.name}|${P[3 * q]},${P[3 * q + 1]},${P[3 * q + 2]}`;
        if (ends.has(key)) root[find(i)] = find(ends.get(key)); else ends.set(key, i);
      }
    });
    const lengths = new Map();
    rivers.forEach((rv, i) => { const k = find(i); lengths.set(k, (lengths.get(k) || 0) + rv.len); });
    const groups = new Map();
    rivers.forEach((rv, i) => {
      const major = rv.name !== '' && lengths.get(find(i)) >= 500, key = `${major}|${rv.tier}|${rv.w}`;
      if (!groups.has(key)) groups.set(key, { major, tier: rv.tier, w: rv.w, arcs: [] });
      groups.get(key).arcs.push(...rv.arcs);
    });
    this.riverGroups = [...groups.values()].map((g) => ({ ...g, arcs: Int32Array.from(g.arcs) }));

    // Borders and shapes per set of owners, worked out again for new geometry.
    this.arcCache = new WeakMap();
    this.shapeCache = new WeakMap();
    if (this.owners) { this.borderArcs = this.bordersFor(this.owners); this.arcCache.set(this.owners, this.borderArcs); }
    this.drawnView = null;
  }

  /** Read the theme again (light or dark, and the map colours), after it changes. */
  readTheme() {
    const { dark, colors } = this.theme();
    this.dark = dark;
    this.colors = colors;
    // Each polity's fill and muted fill (out of focus), as site/colors.js makes them.
    const pal = new Array(this.polityColors.length * 2);
    this.polityColors.forEach((c, o) => {
      pal[2 * o] = hexRgb(dark ? darkFill(c) : c);
      pal[2 * o + 1] = hexRgb(mutedFill(c, dark));
    });
    this.palette = pal;
    this.landRGB = hexRgb(this.colors.land);
    this.drawnView = null;
  }
  rgb(code) { return code < 0 ? this.landRGB : this.palette[code] || this.landRGB; }

  resize(w, h, dpr) {
    this.dpr = dpr;
    for (const c of [this.base, this.lines]) {
      c.width = Math.max(1, Math.round(w * dpr)); c.height = Math.max(1, Math.round(h * dpr));
      c.style.width = w + 'px'; c.style.height = h + 'px';
    }
    this.drawnView = null;
  }

  /**
   * Who owns each atom (owner number, -1 for no owner) and the owners in
   * focus (a Set, or null: all). Atoms whose fill changes fade over 600 ms
   * when `animate`. Pass the same owners array again for the same owners.
   */
  setOwners(owners, focus, animate) {
    const codes = new Int32Array(this.NA);
    for (let i = 0; i < this.NA; i++) { const o = owners[i]; codes[i] = o < 0 ? -1 : focus && !focus.has(o) ? 2 * o + 1 : 2 * o; }
    this.setFills(codes, animate);
    this.focus = focus;
    if (owners === this.owners) return;
    this.owners = owners;
    if (!this.arcCache.has(owners)) this.arcCache.set(owners, this.bordersFor(owners));
    this.setBorderArcs(this.arcCache.get(owners));
  }

  /**
   * Each owner's land, merged across its atoms: [{o, polys: [{rings (flat
   * unit vectors), cap}]}], in the order owners first appear by atom.
   */
  ownerShapes() {
    const owners = this.owners;
    if (!owners) return [];
    if (this.shapeCache.has(owners)) return this.shapeCache.get(owners);
    const geoms = this.topo.objects.atoms.geometries;
    const groups = new Map();
    for (let i = 0; i < this.NA; i++) { const o = owners[i]; if (o < 0) continue; (groups.get(o) || groups.set(o, []).get(o)).push(geoms[i]); }
    const out = [];
    for (const [o, gs] of groups) {
      const polys = this.merge(this.topo, gs).coordinates.map((rings) => { const v = vecRings(rings); return { rings: v, cap: capOf(v) }; });
      out.push({ o, polys });
    }
    this.shapeCache.set(owners, out);
    return out;
  }

  /** New colour codes per atom; changed atoms fade over 600 ms when `animate`. */
  setFills(codes, animate) {
    const now = performance.now();
    const changed = [];
    for (let i = 0; i < this.NA; i++) if (codes[i] !== this.code[i]) changed.push(i);
    if (!changed.length) return;
    if (animate) {
      // Start from what is on screen now, even halfway through a fade.
      const cur = this.displayRGB(now);
      const fading = new Set(this.fading ? this.fading.atoms : []);
      for (const i of changed) { const c = cur(i); this.fromRGB[3 * i] = c[0]; this.fromRGB[3 * i + 1] = c[1]; this.fromRGB[3 * i + 2] = c[2]; fading.add(i); }
      for (const i of this.fading ? this.fading.atoms : []) if (!changed.includes(i)) { const c = cur(i); this.fromRGB.set(c, 3 * i); }
      this.fading = { t0: now, atoms: Int32Array.from(fading) };
    }
    this.code = Int32Array.from(codes);
    if (!animate && this.fading) this.fading = null;
    this.drawnView = null;
    this.invalidate();
  }
  displayRGB(now) {
    const f = this.fading;
    const t = f ? ease(Math.min(1, (now - f.t0) / 600)) : 1;
    const fading = f && t < 1 ? new Set(f.atoms) : null;
    return (i) => {
      const to = this.rgb(this.code[i]);
      if (!fading || !fading.has(i)) return to;
      return [0, 1, 2].map((c) => this.fromRGB[3 * i + c] + (to[c] - this.fromRGB[3 * i + c]) * t);
    };
  }
  /** The arcs drawn as borders: between atoms with different owners. */
  get borders() { return this.borderArcs; }
  /** Border arcs for owners `own` (atom -> polity index, -1 none). */
  bordersFor(own) {
    const out = [];
    const { use0, use1 } = this;
    for (const i of this.sharedArcs) {
      const a = use0[i] >= 0 ? own[use0[i]] : -1, b = use1[i] >= 0 ? own[use1[i]] : -1;
      if (a !== b) out.push(i);
    }
    return Int32Array.from(out);
  }
  setBorderArcs(arcs) { this.borderArcs = arcs; this.drawnView = null; this.invalidate(); }
  /** Heat marks to draw: [{rings (flat unit vectors), cap, light: [r, g, b], dark: [r, g, b]}]. */
  setPeoples(list) { this.peoples = list; this.drawnView = null; this.invalidate(); }
  /** Colonial treaty lines: [{lines (flat unit vectors), cap, light: [ink, ink], dark: [ink, ink]}]. */
  setTreatyLines(list) { this.treatyLines = list; this.drawnView = null; this.invalidate(); }
  /** Dated water (site/map-at-date.js): on[w] says whether water entry w shows. Until set, all of it does. */
  setWater(on) { this.waterOn = on; this.drawnView = null; this.invalidate(); }
  /** Marshes and deltas: [{kind, rings (unit vectors), cap}], each drawn with its kind's texture (site/lists.js, MARSH_KINDS). */
  setMarshes(list) { this.marshes = list; this.drawnView = null; this.invalidate(); }
  /**
   * The shaded relief: a longitude/latitude raster, bounds [west, north, east,
   * south] in degrees. Each pixel is kept as one signed byte, shadow below
   * zero and light above, plus halved copies, so that a zoomed-out globe
   * samples a raster about as coarse as its pixels.
   */
  setRelief(img, bounds) {
    let w = img.naturalWidth, h = img.naturalHeight;
    const c = this.createCanvas();
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const rgba = g.getImageData(0, 0, w, h).data;
    c.width = c.height = 0;
    let data = new Int8Array(w * h);
    for (let i = 0, o = 3; i < data.length; i++, o += 4) if (rgba[o]) data[i] = rgba[o - 3] < 128 ? -rgba[o] : rgba[o];
    const levels = [{ data, w, h }];
    while (levels.length < 6 && w >= 64) {
      const pw = w, src = data;
      w >>= 1; h >>= 1;
      data = new Int8Array(w * h);
      for (let j = 0; j < h; j++) {
        const a = 2 * j * pw, b = a + pw;
        for (let i = 0; i < w; i++) data[j * w + i] = Math.round((src[a + 2 * i] + src[a + 2 * i + 1] + src[b + 2 * i] + src[b + 2 * i + 1]) / 4);
      }
      levels.push({ data, w, h });
    }
    this.relief = { levels, bounds, canvas: this.createCanvas() };
    this.drawnView = null;
    this.invalidate();
  }

  setProjector(pj) { this.pj = pj; }
  /** Draw now, unless this view is already on screen. */
  drawIfChanged() {
    const v = this.pj?.view;
    if (!v || (this.drawnView && this.drawnView.lon === v.lon && this.drawnView.lat === v.lat && this.drawnView.k === v.k && this.drawnView.w === this.pj.w && this.drawnView.h === this.pj.h)) return;
    this.draw();
  }
  invalidate() {
    if (this.raf) return;
    this.raf = this.requestFrame(() => {
      this.raf = 0;
      if (performance.now() - this.lastDraw > 8 || !this.drawnView) this.draw();
      if (this.fading) this.invalidate();
    });
  }
  /** Draw the settled, finer version once nothing has moved for a moment. */
  settleLater() {
    clearTimeout(this.settleT);
    this.settleT = setTimeout(() => {
      if (this.raf || this.fading) return this.settleLater();
      this.draw(true);
    }, 150);
  }

  /** Start a drawing: arcs are projected when first used (projectArc). */
  project() {
    this.frame = (this.frame + 1) | 0;
  }
  projectArc(a) {
    this.projected[a] = this.frame;
    const { P, SX, SY, SZ } = this, pj = this.pj;
    const { k, cx, cy } = pj, [fx, fy, fz] = pj.f, [ex, ey] = pj.e, [nx, ny, nz] = pj.n;
    for (let i = this.start[a], q = 3 * i, end = this.start[a + 1]; i < end; i++, q += 3) {
      const x = P[q], y = P[q + 1], z = P[q + 2];
      let sx = cx + k * (x * ex + y * ey), sy = cy - k * (x * nx + y * ny + z * nz);
      const sz = x * fx + y * fy + z * fz;
      if (sz < 0) { const dx = sx - cx, dy = sy - cy, d = Math.hypot(dx, dy) || 1; sx = cx + dx / d * k; sy = cy + dy / d * k; }
      SX[i] = sx; SY[i] = sy; SZ[i] = sz;
    }
  }

  /** Add the rings of shape s to the current path. */
  trace(ctx, s) {
    const { start, SX, SY, W, thr } = this;
    for (const p of s.polys) for (const r of p) {
      let first = true;
      for (let ai = 0; ai < r.length; ai++) {
        const a = r[ai], i = a < 0 ? ~a : a, s0 = start[i], s1 = start[i + 1] - 1;
        if (this.projected[i] !== this.frame) this.projectArc(i);
        const step = a < 0 ? -1 : 1;
        let q = a < 0 ? s1 : s0;
        const end = a < 0 ? s0 : s1;
        if (!first) q += step; // shared with the previous arc
        for (;; q += step) {
          if (first) { ctx.moveTo(SX[q], SY[q]); first = false; }
          else if (W[q] >= thr) ctx.lineTo(SX[q], SY[q]);
          if (q === end) break;
        }
      }
      ctx.closePath();
    }
  }
  /** Stroke arcs, cut at the horizon. */
  strokeArcs(ctx, arcs, vis) {
    const { start, SX, SY, SZ, W, thr } = this;
    for (const i of arcs) {
      if (!vis[i]) continue;
      if (this.projected[i] !== this.frame) this.projectArc(i);
      let pen = false, prev = -1;
      const s0 = start[i], s1 = start[i + 1];
      for (let q = s0; q < s1; q++) {
        if (W[q] < thr) continue;
        if (SZ[q] >= 0) {
          if (!pen) { if (prev >= 0) ctx.moveTo(SX[prev], SY[prev]), ctx.lineTo(SX[q], SY[q]); else ctx.moveTo(SX[q], SY[q]); pen = true; }
          else ctx.lineTo(SX[q], SY[q]);
        } else if (pen) { ctx.lineTo(SX[q], SY[q]); pen = false; }
        prev = q;
      }
    }
  }
  /** 1 for each arc that may be on screen: capVisible(pj, its cap, 2), unrolled for speed. */
  arcVisibility() {
    const vis = new Uint8Array(this.A), c = this.arcCap, hide = this.arcHide, pj = this.pj;
    const { k, cx, cy, w, h } = pj, [fx, fy, fz] = pj.f, [ex, ey] = pj.e, [nx, ny, nz] = pj.n;
    for (let i = 0, o = 0; i < this.A; i++, o += 4) {
      const x = c[o], y = c[o + 1], z = c[o + 2], d = x * fx + y * fy + z * fz;
      if (d < hide[i]) continue;
      if (d > 0) {
        const sx = cx + k * (x * ex + y * ey), sy = cy - k * (x * nx + y * ny + z * nz), rr = k * c[o + 3] + 2;
        if (sx + rr < 0 || sx - rr > w || sy + rr < 0 || sy - rr > h) continue;
      }
      vis[i] = 1;
    }
    return vis;
  }

  draw(settled = false) {
    const pj = this.pj;
    if (!pj) return;
    const now = performance.now();
    this.lastDraw = now;
    this.settled = settled;
    // The relief and the heat marks depend only on the view (and the heat
    // marks on their list and the theme), not on the fills, so their canvases
    // are kept while the view stays put. Redrawn at the same view, such as
    // the borders fading to a new year, they are drawn sharp. It takes two
    // repeats: a view that flies while the borders fade is drawn twice in one
    // animation frame, once at the last frame's view.
    const key = [pj.k, pj.cx, pj.cy, pj.w, pj.h, ...pj.f, ...pj.e, ...pj.n].join();
    this.repeats = key === this.viewKey ? this.repeats + 1 : 0;
    this.viewKey = key;
    this.sharp = settled || this.repeats >= 2;
    this.thr = (settled ? AREA_SETTLED : AREA_MOVING) / (pj.k * pj.k);
    if (!settled) this.settleLater();
    this.drawnView = { ...pj.view, w: pj.w, h: pj.h };
    this.project();
    const C = this.colors, { k, cx, cy, w, h } = pj, dpr = this.dpr;
    const ctx = this.bctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = C.space;
    ctx.fillRect(0, 0, w, h);
    // The sea: lighter towards the middle of the globe.
    const sea = ctx.createRadialGradient(cx, cy, 0, cx, cy, k);
    sea.addColorStop(0, C.seaCenter); sea.addColorStop(0.75, C.sea); sea.addColorStop(1, C.seaEdge);
    ctx.beginPath(); ctx.arc(cx, cy, k, 0, 2 * Math.PI);
    ctx.fillStyle = sea; ctx.fill();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';

    if (this.showGraticule) {
      ctx.beginPath();
      for (const piece of screenLines(pj, this.graticule)) { ctx.moveTo(piece[0][0], piece[0][1]); for (let i = 1; i < piece.length; i++) ctx.lineTo(piece[i][0], piece[i][1]); }
      ctx.strokeStyle = C.seaInk; ctx.globalAlpha = 0.23; ctx.lineWidth = 0.7; ctx.stroke(); ctx.globalAlpha = 1;
    }

    const shown = (s) => s.cap[3] >= 0 && capVisible(pj, s.cap, 1);
    // World land, then the atoms grouped by colour. Each fill is also stroked
    // in its own colour so that no seam shows between neighbours.
    const fillGroup = (list, color) => {
      ctx.beginPath();
      for (const s of list) this.trace(ctx, s);
      ctx.fillStyle = color; ctx.fill();
      ctx.strokeStyle = color; ctx.lineWidth = 0.6; ctx.stroke();
    };
    fillGroup(this.world.filter(shown), C.land);
    const color = this.displayRGB(now);
    const f = this.fading;
    if (f && now - f.t0 >= 600) this.fading = null;
    const fadingSet = this.fading ? new Set(this.fading.atoms) : null;
    if (!settled && !fadingSet && this.merged?.code === this.code) {
      // While the globe moves: each colour's atoms merged (mergeFills).
      for (const [code, list] of this.merged.groups) {
        const vis = list.filter(shown);
        if (vis.length) fillGroup(vis, rgbText(this.rgb(code)));
      }
    } else {
      const groups = new Map();
      for (let i = 0; i < this.NA; i++) {
        const s = this.atoms[i];
        if (!shown(s)) continue;
        const key = fadingSet?.has(i) ? rgbText(color(i)) : this.code[i];
        let g = groups.get(key);
        if (!g) groups.set(key, (g = []));
        g.push(s);
      }
      for (const [key, list] of groups) fillGroup(list, typeof key === 'string' ? key : rgbText(this.rgb(key)));
    }

    if (this.peoples.length) this.drawPeoples(ctx);
    if (this.relief && this.reliefAlpha > 0) this.drawRelief(ctx);
    if (this.marshes.length && this.waterZoom >= MARSH_ZOOM) this.drawMarshes(ctx);

    const vis = this.arcVisibility();
    const wet = (x) => WATER_TIERS[x.tier][1] <= this.waterZoom && (x.w == null || this.waterOn?.[x.w] !== false);
    // Rivers widen as the reader zooms in, up to 1.7 times.
    const widen = Math.min(1.7, Math.max(1, Math.sqrt(this.waterZoom / 1.5)));
    for (const major of [false, true]) {
      ctx.beginPath();
      for (const g of this.riverGroups) if (g.major === major && wet(g)) this.strokeArcs(ctx, g.arcs, vis);
      ctx.strokeStyle = major ? C.riverMajor : C.river; ctx.lineWidth = (major ? 1.1 : 0.8) * widen; ctx.stroke();
    }
    ctx.beginPath();
    for (const s of this.lakes) if (wet(s) && shown(s)) this.trace(ctx, s);
    ctx.fillStyle = C.sea; ctx.fill();
    ctx.strokeStyle = C.coast; ctx.lineWidth = 0.78; ctx.stroke();

    // The horizon.
    ctx.beginPath(); ctx.arc(cx, cy, k, 0, 2 * Math.PI);
    ctx.strokeStyle = C.coast; ctx.lineWidth = 0.9; ctx.stroke();

    const lc = this.lctx;
    lc.setTransform(dpr, 0, 0, dpr, 0, 0);
    lc.clearRect(0, 0, w, h);
    lc.lineJoin = 'round'; lc.lineCap = 'round';
    lc.beginPath(); this.strokeArcs(lc, this.borderArcs, vis);
    lc.strokeStyle = C.bline; lc.lineWidth = 0.95; lc.stroke();
    lc.beginPath(); this.strokeArcs(lc, this.coastArcs, vis);
    lc.strokeStyle = C.coast; lc.lineWidth = 0.95; lc.stroke();
    if (this.treatyLines.length) this.drawTreatyLines(lc);
    if (settled) this.mergeLater();
  }

  /**
   * The atoms merged by fill colour, for drawing while the globe moves: the
   * arcs between atoms of one colour are then not traced at all. A colour is
   * merged within 30° tiles, so that no shape comes near a hemisphere (see
   * the top of this file). Sets this.merged to {code, groups: Map(colour code
   * -> [shape])}, colours in the order they first appear by atom.
   */
  mergeFills() {
    const steps = this.mergeSteps();
    let r;
    do r = steps.next(); while (!r.done);
    this.merged = r.value;
  }
  /** mergeFills as a generator that yields after each tile of a colour, so it can run in slices. */
  *mergeSteps() {
    const code = this.code, topo = this.topo, geoms = topo.objects.atoms.geometries;
    const tiles = new Map();
    for (let i = 0; i < this.NA; i++) {
      const s = this.atoms[i];
      if (s.cap[3] < 0) continue;
      const [lon, lat] = lonLat(s.cap[0], s.cap[1], s.cap[2]);
      const key = `${code[i]} ${Math.floor((lon + 180) / 30)} ${Math.floor((lat + 90) / 30)}`;
      let t = tiles.get(key);
      if (!t) tiles.set(key, (t = { code: code[i], geoms: [] }));
      t.geoms.push(geoms[i]);
    }
    const groups = new Map();
    for (const t of tiles.values()) {
      yield;
      let list = groups.get(t.code);
      if (!list) groups.set(t.code, (list = []));
      for (const p of this.mergeArcs(topo, t.geoms).arcs) list.push({ polys: [p], cap: this.geomCap([p]) });
    }
    return { code, groups };
  }
  /**
   * Merge the fills in slices while the browser is idle, after a settled
   * drawing. It pauses while the globe moves and starts again when the fills
   * change (or the geometry: setTopo), so the year slider moving costs nothing.
   */
  mergeLater() {
    if (!this.mergeArcs || this.mergeT || this.merged?.code === this.code) return;
    const idle = globalThis.requestIdleCallback ?? ((f) => setTimeout(() => f({ timeRemaining: () => 8 }), 100));
    const slice = (deadline) => {
      this.mergeT = 0;
      if (!this.settled || this.merged?.code === this.code) return;
      let job = this.mergeJob;
      if (!job || job.code !== this.code) job = this.mergeJob = { code: this.code, steps: this.mergeSteps() };
      // At most about 8 ms at a time, so that a touch is not kept waiting.
      const until = performance.now() + 8;
      let r;
      do r = job.steps.next(); while (!r.done && deadline.timeRemaining() > 2 && performance.now() < until);
      if (r.done) { this.merged = r.value; this.mergeJob = null; } else this.mergeT = idle(slice);
    };
    this.mergeT = idle(slice);
  }

  /**
   * Colonial treaty lines: dashes that alternate between the inks of the two
   * sides, so they read as something other than a border.
   */
  drawTreatyLines(lc) {
    const pj = this.pj, dark = this.dark, D = 6, G = 3;
    lc.save();
    lc.lineWidth = 1.7; lc.lineCap = 'butt';
    for (const l of this.treatyLines) {
      if (!capVisible(pj, l.cap, 4)) continue;
      const inks = dark ? l.dark : l.light;
      lc.beginPath();
      for (const piece of screenLines(pj, l.lines)) { lc.moveTo(piece[0][0], piece[0][1]); for (let i = 1; i < piece.length; i++) lc.lineTo(piece[i][0], piece[i][1]); }
      // A dash of each side's ink with a short gap after each: a, gap, b, gap.
      lc.setLineDash([D, D + 2 * G]);
      lc.lineDashOffset = 0; lc.strokeStyle = inks[0]; lc.stroke();
      lc.lineDashOffset = -(D + G); lc.strokeStyle = inks[1]; lc.stroke();
    }
    lc.restore();
  }

  /**
   * Marshes and deltas: each filled with its kind's texture, in device pixels
   * so it stays crisp, and tied to a spot on the ground so it moves with the
   * globe. No outline: the extents are approximate.
   */
  drawMarshes(ctx) {
    const pj = this.pj, dpr = this.dpr;
    for (const m of this.marshes) {
      if (!capVisible(pj, m.cap, 0)) continue;
      const tile = this.marshTile(ctx, m.kind);
      if (!tile.pattern) continue;
      ctx.save();
      ctx.beginPath();
      for (const r of screenRings(pj, m.rings, 0.5)) { ctx.moveTo(r[0][0], r[0][1]); for (let i = 1; i < r.length; i++) ctx.lineTo(r[i][0], r[i][1]); ctx.closePath(); }
      ctx.clip('evenodd');
      const [ax, ay] = pj.vec(m.rings[0][0], m.rings[0][1], m.rings[0][2]);
      const mod = (v, n) => ((Math.round(v) % n) + n) % n;
      ctx.setTransform(1, 0, 0, 1, mod(ax * dpr, tile.w), mod(ay * dpr, tile.h));
      ctx.fillStyle = tile.pattern;
      ctx.fillRect(-tile.w, -tile.h, pj.w * dpr + 2 * tile.w, pj.h * dpr + 2 * tile.h);
      ctx.restore();
    }
  }
  /** A marsh kind's texture tile, in device pixels: tufts of reeds for a marsh, fine dots for a delta. */
  marshTile(ctx, kind) {
    const dpr = this.dpr, color = this.colors.marsh, key = `${kind}|${color}|${dpr}`;
    let tile = this.marshTiles.get(key);
    if (tile) return tile;
    // Faint on purpose: a hint of wet ground under the borders, the name says what it is.
    const [w, h] = kind === 'marsh' ? [22, 16] : [8, 8];
    const c = this.createCanvas();
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.strokeStyle = g.fillStyle = color;
    g.lineWidth = 1; g.lineCap = 'round';
    if (kind === 'marsh') {
      g.globalAlpha = 0.28;
      g.beginPath();
      for (const [x, y] of [[5.5, 5], [16.5, 13]]) {
        g.moveTo(x - 4, y); g.lineTo(x + 4, y);
        g.moveTo(x - 2.4, y - 0.5); g.lineTo(x - 3, y - 3);
        g.moveTo(x, y - 0.5); g.lineTo(x, y - 4);
        g.moveTo(x + 2.4, y - 0.5); g.lineTo(x + 3, y - 3);
      }
      g.stroke();
    } else {
      g.globalAlpha = 0.22;
      g.beginPath();
      for (const [x, y] of [[2, 2], [6, 6]]) { g.moveTo(x + 0.8, y); g.arc(x, y, 0.8, 0, 2 * Math.PI); }
      g.fill();
    }
    tile = { pattern: ctx.createPattern(c, 'repeat'), w: c.width, h: c.height };
    this.marshTiles.set(key, tile);
    return tile;
  }
  /**
   * Heat marks: each people's shape filled in its colour on a small canvas,
   * blurred so that it has no edge, and laid over the land half transparent.
   * The blur is a box blur on premultiplied pixels (three passes each way,
   * close to a Gaussian, when sharp); the canvas is a fraction of the
   * screen's size, smaller still while the view changes, and is smoothed
   * when drawn back. It is kept while its view, list and theme stay (draw).
   */
  drawPeoples(ctx) {
    const { k } = this.pj;
    const blur = Math.max(2, PEOPLE_EDGE_KM * k / R); // edge width in CSS pixels
    const pad = Math.ceil(blur);
    const dark = this.dark, key = this.viewKey + dark, sharp = this.sharp;
    let pc = this.peopleCanvas;
    if (!pc) pc = this.peopleCanvas = { canvas: this.createCanvas() };
    if (pc.key !== key || pc.list !== this.peoples || (sharp && !pc.sharp)) {
      this.samplePeoples(pc, blur, pad, sharp);
      Object.assign(pc, { key, list: this.peoples, sharp });
    }
    if (!pc.shown) return;
    const { canvas, scale: s } = pc;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = PEOPLE_ALPHA[dark ? 'dark' : 'light'];
    ctx.drawImage(canvas, -pad, -pad, canvas.width * s, canvas.height * s);
    ctx.restore();
  }
  samplePeoples(pc, blur, pad, sharp) {
    const pj = this.pj, { w, h } = pj;
    // The settled canvas scale and blur radius; moving frames match their spread.
    const s3 = Math.max(2, Math.min(10, blur / 3)), r3 = Math.max(1, Math.round(blur / s3 / 2));
    const s = sharp ? s3 : Math.max(2, Math.min(10, blur / 2), Math.sqrt((w + 2 * pad) * (h + 2 * pad) / MOVING_PIXELS));
    const visible = this.peoples.filter((p) => capVisible(pj, p.cap, pad));
    pc.shown = visible.length > 0;
    pc.scale = s;
    if (!pc.shown) return;
    const ow = Math.ceil((w + 2 * pad) / s), oh = Math.ceil((h + 2 * pad) / s);
    if (pc.canvas.width !== ow || pc.canvas.height !== oh) { pc.canvas.width = ow; pc.canvas.height = oh; pc.ctx = pc.canvas.getContext('2d', { willReadFrequently: true }); }
    const g = pc.ctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, ow, oh);
    g.setTransform(1 / s, 0, 0, 1 / s, pad / s, pad / s);
    const dark = this.dark;
    for (const p of visible) {
      g.beginPath();
      for (const r of screenRings(pj, p.rings, s / 2)) { g.moveTo(r[0][0], r[0][1]); for (let i = 1; i < r.length; i++) g.lineTo(r[i][0], r[i][1]); g.closePath(); }
      g.fillStyle = rgbText(dark ? p.dark : p.light);
      g.fill('evenodd');
    }
    const img = g.getImageData(0, 0, ow, oh);
    if (sharp) boxBlur(img.data, ow, oh, r3, 3);
    else {
      // One pass each way does half the work. Its radius r gives a spread
      // (variance) of s²·r(r+1)/3 square pixels; three passes of radius r3 on
      // the settled canvas give s3²·r3(r3+1). Match them, so that the edge is
      // about as wide while the globe moves as once it settles.
      const rr = 3 * (s3 / s) ** 2 * r3 * (r3 + 1);
      boxBlur(img.data, ow, oh, Math.max(1, Math.round((Math.sqrt(1 + 4 * rr) - 1) / 2)), 1);
    }
    g.putImageData(img, 0, 0);
  }

  /** The shaded relief, kept while its view stays (draw). */
  drawRelief(ctx) {
    const { w, h } = this.pj, rel = this.relief, key = this.viewKey, sharp = this.sharp;
    if (rel.key !== key || (sharp && !rel.sharp)) this.sampleRelief(key, sharp);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = this.reliefAlpha;
    ctx.drawImage(rel.canvas, 0, 0, w, h);
    ctx.restore();
  }
  /**
   * Sample the shaded relief for each pixel of a small canvas, about as fine
   * as the raster itself at this zoom, and let drawImage smooth it up to size.
   */
  sampleRelief(key, sharp) {
    const pj = this.pj, rel = this.relief, { k, cx, cy, w, h } = pj;
    rel.key = key;
    rel.sharp = sharp;
    const [west, north, east, south] = rel.bounds;
    const kmPerSource = (north - south) * RAD * R / rel.levels[0].h, kmPerPx = R / k;
    const q = Math.min(sharp ? 1 : Math.min(0.5, Math.sqrt(MOVING_PIXELS / (w * h))), kmPerPx / kmPerSource);
    const level = rel.levels[Math.max(0, Math.min(rel.levels.length - 1, Math.floor(Math.log2(kmPerPx / kmPerSource))))];
    const src = level.data, lw = level.w, lh = level.h;
    const ow = Math.max(2, Math.ceil(w * q)), oh = Math.max(2, Math.ceil(h * q));
    const oc = rel.canvas;
    if (oc.width !== ow || oc.height !== oh) { oc.width = ow; oc.height = oh; rel.ctx = oc.getContext('2d'); rel.img = rel.ctx.createImageData(ow, oh); }
    const out = rel.img.data;
    out.fill(0);
    const [fx, fy, fz] = pj.f, [ex, ey] = pj.e, [nx, ny, nz] = pj.n;
    const sxk = w / ow / k, su = lw / ((east - west) * RAD), sv = lh / ((north - south) * RAD);
    const w0 = west * RAD, n0 = north * RAD;
    for (let j = 0; j < oh; j++) {
      const Y = -((j + 0.5) * h / oh - cy) / k;
      for (let i = 0; i < ow; i++) {
        const X = (i + 0.5) * sxk - cx / k, r2 = X * X + Y * Y;
        if (r2 >= 1) continue;
        const Z = Math.sqrt(1 - r2);
        const z = Y * nz + Z * fz;
        const v = (n0 - Math.asin(z > 1 ? 1 : z)) * sv;
        if (v < 0 || v >= lh) continue;
        let u = (Math.atan2(X * ey + Y * ny + Z * fy, X * ex + Y * nx + Z * fx) - w0) * su;
        if (u >= lw) u -= lw; else if (u < 0) u += lw;
        const s = src[(v | 0) * lw + (u | 0)];
        if (!s) continue;
        const o = 4 * (j * ow + i);
        if (s < 0) { out[o] = 24; out[o + 1] = 34; out[o + 2] = 47; out[o + 3] = -s; }
        else { out[o] = 252; out[o + 1] = 248; out[o + 2] = 232; out[o + 3] = s; }
      }
    }
    rel.ctx.putImageData(rel.img, 0, 0);
  }
}
