// Lenses, which gather steps from many wars into one reading order: a
// country's (every step of every war that involves it) and a commander's
// (every step they took part in, and their trips), and which of a
// commander's trails each step shows (GLOSSARY.md, "Lens", "Commander",
// "Trip" and "Trail"). The site uses
// these rules; tests/unit/lenses.mjs checks them.
import { dateKey, endOfKey } from './dates.js';

/**
 * The steps of a lens in reading order: by step "when" date, then war start,
 * then step order. `wars` are catalogue entries with their steps loaded (in
 * catalogue order); `takes(war, step)` says whether a step belongs; `trips`
 * are a commander's own steps ({ w: sort key }), read after war steps of the
 * same date. Returns [{ w: war id, s: step index, k: sort key }], and for a
 * trip [{ trip: trip index, k }].
 */
export function lensSteps(wars, takes, trips = []) {
  const items = [];
  wars.forEach((w, wi) => w.steps.forEach((s, i) => { if (takes(w, s)) items.push({ w: w.id, s: i, k: s.w || w.sk, wi }); }));
  trips.forEach((s, i) => items.push({ trip: i, s: i, k: s.w, wi: wars.length }));
  items.sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : a.wi - b.wi || a.s - b.s));
  return items.map(({ w, s, k, trip }) => (trip === undefined ? { w, s, k } : { trip, k }));
}

/** A country's lens: the steps of its wars that are tagged with it, or with no country. */
export const countrySteps = (wars, cc) => lensSteps(wars.filter((w) => w.countries.includes(cc)), (w, s) => !s.c || s.c.includes(cc));

/** A commander's lens: the steps tagged with them, and their trips. */
export const commanderSteps = (wars, id, trips = []) => lensSteps(wars.filter((w) => w.cm?.includes(id)), (w, s) => !!s.m?.includes(id), trips);

/**
 * The trail a commander is on at the end of the date `until` names (their
 * trails: [{ stops: [{ d: content date }] }], in date order): the last one
 * begun by then, and how many of its stops are dated by then, or all of them
 * if `whole` (on the last step of their lens). Returns { t: trail index,
 * shown } or null before their first trail.
 */
export function trailOn(trails, until, whole = false) {
  const end = endOfKey(until);
  let t = -1;
  while (t + 1 < trails.length && dateKey(trails[t + 1].stops[0].d) <= end) t++;
  if (t < 0) return null;
  const stops = trails[t].stops;
  let shown = 0;
  while (shown < stops.length && dateKey(stops[shown].d) <= end) shown++;
  return { t, shown: whole ? stops.length : shown };
}

/** The date a step runs commander `id`'s trail to: its `u`, one date for all, or { id: date }. */
export const trailDate = (u, id) => (u && typeof u === 'object' ? u[id] : u);

/**
 * The points a trail runs through from stop `a` to stop `b` of its `stops`
 * (inclusive): each stop, after the `via` points on its way there. [[lon, lat], …]
 */
export function trailPoints(stops, a, b) {
  const out = [];
  for (let j = a; j <= b && j < stops.length; j++) {
    if (j > a) for (const p of stops[j].via || []) out.push(p);
    out.push(stops[j].ll);
  }
  return out;
}
