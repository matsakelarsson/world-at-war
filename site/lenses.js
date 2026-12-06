// Lenses, which gather steps from many wars into one reading order: a
// country's (every step of every war that involves it) and a commander's
// (every step they took part in), and how much of a commander's trail each
// step shows (GLOSSARY.md, "Lens", "Commander" and "Trail"). The site uses
// these rules; tests/unit/lenses.mjs checks them.
import { dateKey, endOfKey } from './dates.js';

/**
 * The steps of a lens in reading order: by step "when" date, then war start,
 * then step order. `wars` are catalogue entries with their steps loaded (in
 * catalogue order); `takes(war, step)` says whether a step belongs. Returns
 * [{ w: war id, s: step index, k: sort key }].
 */
export function lensSteps(wars, takes) {
  const items = [];
  wars.forEach((w, wi) => w.steps.forEach((s, i) => { if (takes(w, s)) items.push({ w: w.id, s: i, k: s.w || w.sk, wi }); }));
  items.sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : a.wi - b.wi || a.s - b.s));
  return items.map(({ w, s, k }) => ({ w, s, k }));
}

/** A country's lens: the steps of its wars that are tagged with it, or with no country. */
export const countrySteps = (wars, cc) => lensSteps(wars.filter((w) => w.countries.includes(cc)), (w, s) => !s.c || s.c.includes(cc));

/** A commander's lens: the steps tagged with them. */
export const commanderSteps = (wars, id) => lensSteps(wars.filter((w) => w.cm?.includes(id)), (w, s) => !!s.m?.includes(id));

/**
 * How much of a commander's trail (stops `{ d: content date }`, in date
 * order) step `i` of their lens shows, where `until` are the keys the lens's
 * steps run the trail to (a step's border date, or its `trail_until`): the
 * stops dated up to the end of that date, and on the lens's last step the
 * whole trail. Returns { shown, from }: the number of stops shown, and the
 * first stop of the step's own leg, the stops it adds to what the step
 * before showed.
 */
export function trailAt(trail, until, i) {
  const upTo = (key) => { const end = endOfKey(key); let n = 0; while (n < trail.length && dateKey(trail[n].d) <= end) n++; return n; };
  const shown = i === until.length - 1 ? trail.length : upTo(until[i]);
  return { shown, from: Math.min(shown, i > 0 ? upTo(until[i - 1]) : 0) };
}

/**
 * The points a trail runs through from stop `a` to stop `b` (inclusive): each
 * stop, after the `via` points on its way there. [[lon, lat], …]
 */
export function trailPoints(trail, a, b) {
  const out = [];
  for (let j = a; j <= b && j < trail.length; j++) {
    if (j > a) for (const p of trail[j].via || []) out.push(p);
    out.push(trail[j].ll);
  }
  return out;
}
