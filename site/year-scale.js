// The long year slider's scale: where each year sits along it, from the first
// date the content has to the end of the timeline. Recent centuries get more
// room than old ones (ROADMAP.md, Phase 4): a year's distance from the end goes
// with (ANCHOR − year) ^ CURVE, where a curve of 1 would give every century
// the same room. Years are counted on the number line of site/dates.js, so
// there is no gap at year 0.
import { yearAt, yearNumber } from './dates.js';

export const CURVE = 0.75;
const ANCHOR = 2100;

/** The scale from `start` to `end` (years as historians count them). */
export function yearScale(start, end, curve = CURVE) {
  const f = (n) => Math.pow(ANCHOR - n, curve);
  const a = f(yearNumber(start)), b = f(yearNumber(end));
  return {
    start, end,
    /** Where a year sits: 0 at the start, 1 at the end. */
    position: (year) => (a - f(yearNumber(year))) / (a - b),
    /** The whole year nearest a position. */
    yearAt: (t) => {
      const n = Math.round(ANCHOR - Math.pow(a - Math.min(1, Math.max(0, t)) * (a - b), 1 / curve));
      return yearAt(Math.min(yearNumber(end), Math.max(yearNumber(start), n)));
    },
  };
}

// Years worth a tick under the slider, most wanted first.
const TICK_YEARS = [2000, 1000, -1000, 1500, -2000, 500, 1800, 1900, -500, 1200, -1500, -2500, 1600, 1400, 1700, 1300, 1100, 900, 700, 600, 300, 200, 100];

/**
 * The years to label under a slider `width` pixels wide: the start, then as
 * many of the wanted years as fit, `gap` pixels apart. `measure(year)` is a
 * label's width in pixels. A label is centred on its tick unless that would
 * take it past an end of the slider; then it sits against that end.
 * Returns [{ year, at, align }], align 'start', 'middle' or 'end'.
 */
export function sliderTicks(scale, width, measure, gap = 10) {
  const place = (year) => {
    const at = scale.position(year), x = at * width, w = measure(year);
    if (x - w / 2 < 0) return { year, at, align: 'start', l: x, r: x + w };
    if (x + w / 2 > width) return { year, at, align: 'end', l: x - w, r: x };
    return { year, at, align: 'middle', l: x - w / 2, r: x + w / 2 };
  };
  const placed = [];
  for (const year of [scale.start, ...TICK_YEARS]) {
    if (year < scale.start || year > scale.end || placed.some((p) => p.year === year)) continue;
    const t = place(year);
    if (t.l >= 0 && t.r <= width && placed.every((p) => t.r + gap < p.l || p.r + gap < t.l)) placed.push(t);
  }
  return placed.sort((p, q) => p.year - q.year).map(({ year, at, align }) => ({ year, at, align }));
}
