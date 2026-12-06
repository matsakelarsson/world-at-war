// Rows of chevrons on screen, for a commander's trail (GLOSSARY.md, "Trail")
// and for migrations under way ("Migration"): each leg a row of chevrons
// pointing the way it went, set off to the right of the way, so that a leg
// back along an earlier one runs beside it. Where a leg runs the same way
// along an earlier one, it moves out a lane further, only for as long as the
// two run together. tests/unit/trail-marks.mjs checks it.

const STEP = 3;   // px between samples along a leg
const NEAR = 5;   // px: samples this close run together
const SIDE = 3;   // px off the way, to its right: at least an arm, so that rows do not touch
const LANE = 6;   // px between lanes: at least two arms
const SMOOTH = 5; // samples each way over which a change of lane eases in
const ENDS = 8;   // px at each end of a leg where it keeps its lane: legs meet at their stops
const MARGIN = 20; // px around the view still worked out

/**
 * Chevrons for legs on screen. `legs` are in the order they were travelled:
 * [{ pieces: [[[x, y], …], …], gap }], each piece a run of the leg on the near
 * side of the globe (screenLines) and `gap` the px between its chevrons (a
 * multiple of 3). Only what lies within `view` ({ w, h }, if given) is worked
 * out; `arm` is the length of a chevron's arm, at most SIDE. A piece shorter
 * than a gap gets no chevron. `chained`: the legs are one traveller's, each
 * starting where the one before ended (a trail), rather than separate ways
 * (migrations). Returns one SVG path data string per leg.
 */
export function trailMarks(legs, view = null, arm = 2.5, chained = true) {
  const grid = new Map(), cell = NEAR;
  const at = (gx, gy) => gx * 100003 + gy;
  return legs.map((leg, i) => {
    let d = '';
    for (const piece of leg.pieces) {
      const { samples: s, length } = resample(piece, view);
      if (!s.length || length < leg.gap) continue;
      // The lane at each sample: the first that no earlier leg (on a trail
      // not the one just before, which meets this one at its start) takes
      // there, going the same way. A leg going the other way is on the other
      // side already.
      const lane = s.map(({ x, y, dx, dy, t }) => {
        if (t < ENDS || length - t < ENDS) return 0;
        const taken = new Set();
        const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
        for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) {
          for (const e of grid.get(at(gx, gy)) || []) {
            if (e.i < (chained ? i - 1 : i) && Math.hypot(e.x - x, e.y - y) < NEAR && e.dx * dx + e.dy * dy > 0.5) taken.add(e.lane);
          }
        }
        let n = 0;
        while (taken.has(n)) n++;
        return n;
      });
      const off = ease(lane.map((n) => SIDE + n * LANE));
      s.forEach((p, k) => {
        const key = at(Math.floor(p.x / cell), Math.floor(p.y / cell));
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push({ x: p.x, y: p.y, dx: p.dx, dy: p.dy, i, lane: lane[k] });
      });
      // A chevron every `gap` px along the piece, the first half a gap in,
      // each pointing on: placed by distance along the piece, so that they
      // move with the map as it pans.
      const every = Math.max(1, Math.round(leg.gap / STEP)), half = Math.floor(every / 2);
      for (let k = 0; k < s.length; k++) {
        if (Math.round(s[k].t / STEP) % every !== half) continue;
        const { x, y, dx, dy } = s[k], o = off[k];
        const px = x - dy * o, py = y + dx * o;
        const tx = px + dx * arm * 0.6, ty = py + dy * arm * 0.6;
        const bx = px - dx * arm * 0.4, by = py - dy * arm * 0.4;
        d += `M${f(bx - dy * arm)},${f(by + dx * arm)}L${f(tx)},${f(ty)}L${f(bx + dy * arm)},${f(by - dx * arm)}`;
      }
    }
    return d;
  });
}

/**
 * Points every STEP px along a screen line, each with the unit direction it
 * runs and its distance `t` along the line; only the parts within `view` (and
 * a margin) are sampled, at the same spacing. Returns { samples, length }.
 */
function resample(line, view) {
  const out = [];
  let carry = 0, start = 0;
  for (let j = 1; j < line.length; j++) {
    const [ax, ay] = line[j - 1], [bx, by] = line[j];
    const len = Math.hypot(bx - ax, by - ay);
    if (!len) continue;
    const dx = (bx - ax) / len, dy = (by - ay) / len;
    const [t0, t1] = view ? clip(ax, ay, dx, dy, len, view) : [0, len];
    for (let t = carry + Math.max(0, Math.ceil((t0 - carry) / STEP)) * STEP; t < t1; t += STEP) out.push({ x: ax + dx * t, y: ay + dy * t, dx, dy, t: start + t });
    carry = (carry - len) % STEP;
    if (carry < 0) carry += STEP;
    start += len;
  }
  return { samples: out, length: start };
}

/** The part [t0, t1] of a segment from (ax, ay) along (dx, dy), `len` long, within the view and its margin. */
function clip(ax, ay, dx, dy, len, view) {
  let t0 = 0, t1 = len;
  for (const [p, d, lo, hi] of [[ax, dx, -MARGIN, view.w + MARGIN], [ay, dy, -MARGIN, view.h + MARGIN]]) {
    if (!d) { if (p < lo || p > hi) return [0, 0]; continue; }
    let a = (lo - p) / d, b = (hi - p) / d;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
  }
  return t1 > t0 ? [t0, t1] : [0, 0];
}

/** A moving average, so that a leg moves out to its lane and back gently. */
function ease(v) {
  return v.map((_, k) => {
    let sum = 0, n = 0;
    for (let j = Math.max(0, k - SMOOTH); j <= Math.min(v.length - 1, k + SMOOTH); j++) { sum += v[j]; n++; }
    return sum / n;
  });
}

const f = (v) => v.toFixed(1);
