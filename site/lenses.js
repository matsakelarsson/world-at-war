// Lenses, which gather steps from many wars into one reading order: a
// country's (every step of every war that involves it) and a commander's
// (every step they took part in, and their trips) (GLOSSARY.md, "Lens",
// "Commander" and "Trip"). The site uses these rules; tests/unit/lenses.mjs
// checks them.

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
