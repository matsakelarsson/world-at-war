// The map at a date (GLOSSARY.md): everything the map shows for a border
// date, a name date and a focus, worked out from the data alone. It keeps
// nothing between calls, so the same date always gives the same map however
// the reader got there. mapChanges compares two of them, so the site redraws
// only what changed.
//
//   const map = mapAt(data, { key, nameKey, focus });
//   const changes = mapChanges(shownBefore, map);
//
// data: {
//   borders,          the border timeline (site/border-timeline.js), loaded for `key`
//   polities,         [{ name, names: [[until, name], …] }], by owner number
//   capitalTimeline,  [{ key, added: [seat…], removed: [seat…] }] (data/labels.json)
//   labels,           [{ from, until }]: the map labels, each shown in its period
//   peoples,          [{ ranges: [{ k, e, cap }], moves: [{ k, e }] }]: cap as
//                     globe.js capOf gives it; moves are migrations under way
//   lines,            [{ periods: [[from, until], …] }]: colonial treaty lines
//   water,            [{ periods: [[from, until], …] }]: dated lakes, and the
//                     rivers that reservoirs drowned (data/labels.json)
//   marshes,          [{ from, until }]: marshes and deltas (data/labels.json)
// }
import { inPeriod } from './dates.js';

/** A polity's name at a date: `names` holds [until, name] pairs, oldest first. */
export function polityName(p, key) {
  for (const [until, n] of p.names || []) if (key < until) return n;
  return p.name;
}

/** The last change in the capital timeline on or before a date key (-1: none yet). */
function capitalPeriod(timeline, key) {
  let lo = 0, hi = timeline.length;
  while (lo < hi) { const mid = (lo + hi) >>> 1; if (timeline[mid].key <= key) lo = mid + 1; else hi = mid; }
  return lo - 1;
}

/**
 * The map at a date. `key` is the border date, `nameKey` the date for polity
 * names and capitals (a war step's own date), and `focus` the owner numbers of
 * the polities in focus (the others are faded), or null for none.
 */
export function mapAt(data, { key, nameKey = key, focus = null }) {
  const entry = data.borders.index(key);
  const owners = data.borders.owners(entry);
  const period = capitalPeriod(data.capitalTimeline, nameKey);
  // The seats in force, in the order the timeline brings them in.
  const seats = new Set();
  for (let j = 0; j <= period; j++) {
    const t = data.capitalTimeline[j];
    for (const i of t.removed) seats.delete(i);
    for (const i of t.added) seats.add(i);
  }
  const peoples = [];
  for (const p of data.peoples) {
    const r = p.ranges.find((x) => inPeriod(key, x.k, x.e));
    if (r) peoples.push({ p, r });
  }
  // Large areas first, so that a small people inside a larger one stays on top.
  peoples.sort((a, b) => b.r.cap[3] - a.r.cap[3]);
  const moves = [];
  for (const p of data.peoples) for (const m of p.moves || []) if (inPeriod(key, m.k, m.e)) moves.push({ p, m });
  return {
    key, nameKey, focus,
    focusKey: focus ? [...focus].sort((a, b) => a - b).join(',') : '',
    entry, owners,
    capitalPeriod: period, seats: [...seats],
    labels: data.labels.map((l) => inPeriod(key, l.from, l.until)),
    peoples,
    moves,
    lines: data.lines.filter((l) => l.periods.some(([from, until]) => inPeriod(key, from, until))),
    water: data.water.map((w) => w.periods.some(([from, until]) => inPeriod(key, from, until))),
    marshes: data.marshes.filter((m) => inPeriod(key, m.from, m.until)),
  };
}

const sameList = (a, b, same = (x, y) => x === y) => a.length === b.length && a.every((x, i) => same(x, b[i]));

/**
 * What differs between the map shown (`before`, null when nothing is shown
 * yet) and the next one: { borders, fills, seats, labels, names, peoples,
 * moves, lines, water, marshes }. `borders`: the owners changed; `fills`: the
 * owners or the focus.
 */
export function mapChanges(before, after, polities) {
  if (!before) {
    return {
      borders: true, fills: true, names: true,
      seats: after.capitalPeriod !== -1,
      labels: after.labels.some((on) => !on),
      peoples: after.peoples.length > 0,
      moves: after.moves.length > 0,
      lines: after.lines.length > 0,
      water: after.water.some((on) => !on),
      marshes: after.marshes.length > 0,
    };
  }
  const borders = before.entry !== after.entry;
  return {
    borders,
    fills: borders || before.focusKey !== after.focusKey,
    seats: before.capitalPeriod !== after.capitalPeriod,
    labels: !sameList(before.labels, after.labels),
    names: before.nameKey !== after.nameKey && polities.some((p) => p.names?.length && polityName(p, before.nameKey) !== polityName(p, after.nameKey)),
    peoples: !sameList(before.peoples, after.peoples, (x, y) => x.r === y.r),
    moves: !sameList(before.moves, after.moves, (x, y) => x.m === y.m),
    lines: !sameList(before.lines, after.lines),
    water: !sameList(before.water, after.water),
    marshes: !sameList(before.marshes, after.marshes),
  };
}
