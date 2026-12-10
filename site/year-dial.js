// The year dial: a dial (site/dial.js) seen face on with only the top of it showing, for
// moving through the years one at a time (ROADMAP.md, Phase 4). Years run round
// the rim; turning the wheel brings years up over one edge, past the marker at
// the top and under the other edge. The long slider below it is for big jumps.
//
//   const dial = new YearDial(canvas, { start, end, format, onTurn });
//   dial.setBars([{ a, b }]); dial.setYear(1648, { animate: true }); dial.resize();
//
// Drag sideways, flick (it keeps turning and slows down), swipe sideways on a
// trackpad, or use the arrow keys. The dial works on the number line of
// site/dates.js (no year 0) and reports whole years as historians count them.
// Later years are on its right in every writing direction, as on a clock face,
// and its arrow keys follow what it shows: ArrowRight is a year later.
import { yearAt, yearNumber } from './dates.js';
import { Dial, dialShape } from './dial.js';

/** Years in view along the arc. */
export const DIAL_YEARS = 100;
const LABEL_STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];

/** The dial's shape for a canvas `width` pixels wide: radii, centre, height and pixels per year along the rim. */
export function dialGeometry(width, years = DIAL_YEARS, angle) {
  const g = dialShape(width, years, angle);
  return { ...g, years, perYear: g.perUnit };
}

/**
 * Which years get a small tick, a larger one and a label, for `perYear`
 * pixels per year: steps in years as historians count them, so 480 BCE and
 * 1480 both count as multiples of 10.
 */
export function dialSteps(perYear) {
  const minor = [1, 5, 10, 50, 100].find((n) => n * perYear >= 4) || 100;
  const label = LABEL_STEPS.find((n) => n * perYear >= 64) || 1000;
  const major = [label / 2, label].find((n) => n >= minor && Number.isInteger(n / minor));
  return { minor, major, label };
}

/** Snaps to whole years, on the number line of site/dates.js. */
export class YearDial extends Dial {
  constructor(canvas, { start, end, format, onTurn }) {
    super(canvas, { start, end, visible: DIAL_YEARS, snap: 1, barEnd: 1, keys: { small: 1, big: 10 }, steps: dialSteps, format, onTurn });
  }

  toNumber(year) { return yearNumber(year); }
  toValue(n) { return yearAt(n); }
  shape(width) { return dialGeometry(width); }

  /** The whole year it shows. */
  get year() { return this.value; }
  set year(y) { this.value = y; }

  /** Show a year: turn to it in a short animation if it is near, else at once. */
  setYear(year, opts) { this.setValue(year, opts); }
}
