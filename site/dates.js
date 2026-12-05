// Dates in the content and on the map, shared by the build, the tools and the
// site. A date key ("1658-02-00") sorts as text in date order, and a period
// includes its start and excludes its end (GLOSSARY.md, "Period").

/** Sortable date key: "1658" -> "1658-00-00", "1658-02" -> "1658-02-00"; null if it is not a date. */
export function dateKey(d) {
  if (d === undefined || d === null) return null;
  const m = String(d).trim().match(/^(-?\d{1,4})(?:-(\d{2}))?(?:-(\d{2}))?$/);
  return m ? `${m[1].padStart(4, '0')}-${m[2] || '00'}-${m[3] || '00'}` : null;
}

/** Whether a date key lies in the period from `from` until `until`; a missing end leaves that side open. */
export const inPeriod = (key, from, until) => (from == null || key >= from) && (until == null || key < until);
