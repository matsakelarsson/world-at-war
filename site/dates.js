// Dates in the content and on the map, shared by the build, the tools and the
// site. A date key ("1658-02-00") sorts as text in date order, and a period
// includes its start and excludes its end (GLOSSARY.md, "Period").
//
// Content writes a year before year 1 with a minus sign, counted as historians
// count it, with no year 0: "-480" is 480 BCE, and the year after -1 is 1. In a
// key such a year is written as "-" and 10000 minus the year ("-480" ->
// "-9520-00-00"): "-" sorts before every digit, and a later year has a larger
// number, so keys still sort in date order as plain text. Only this module
// knows how a key is written; everything else goes through these functions.
//
// A date known only roughly starts with "c. " ("c. -2334"): it sorts and draws
// like the plain date, and the site shows it as "c. 2334 BCE".

const DATE = /^(?:c\. )?(-?)(\d{1,4})(?:-(\d{2}))?(?:-(\d{2}))?$/;

/** Whether a content date is approximate: "c. -2334". */
export const isApproximate = (d) => d != null && /^c\. /.test(String(d).trim());

// A year as the text it has in a key: 800 -> "0800", -480 -> "-9520".
const yearText = (year) => (year < 0 ? '-' + String(10000 + year).padStart(4, '0') : String(year).padStart(4, '0'));

/** Sortable date key: "1658" -> "1658-00-00", "1658-02" -> "1658-02-00", "-480" and "c. -480" -> "-9520-00-00"; null if it is not a date (there is no year 0). */
export function dateKey(d) {
  if (d === undefined || d === null) return null;
  const m = String(d).trim().match(DATE);
  if (!m || +m[2] === 0) return null;
  return `${yearText(m[1] ? -m[2] : +m[2])}-${m[3] || '00'}-${m[4] || '00'}`;
}

/**
 * Whether a value is a real date, written exactly as the content writes one:
 * "1658", "1658-02" or "1658-02-26" (a minus sign before a year before 1, "c. "
 * before a date known only roughly), with no year 0, a month from 01 to 12
 * and a day that month has.
 */
export function isDate(d) {
  const m = d == null ? null : String(d).match(DATE);
  if (!m || +m[2] === 0) return false;
  if (m[3] === undefined) return true;
  const month = +m[3], day = m[4] === undefined ? 1 : +m[4];
  if (month < 1 || month > 12 || day < 1) return false;
  const date = new Date(Date.UTC(2000, 0, 1));
  date.setUTCFullYear(yearNumber(m[1] ? -m[2] : +m[2]), month - 1, day);
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** A key before every date, for something that holds from the beginning. */
export const BEFORE_ALL = '-0000-00-00';
/** A key after every date, for something that holds to the end. */
export const AFTER_ALL = '9999-99-99';

/** The key of a year, with month and day ("12-31") or none: 1648 -> "1648-00-00". */
export const keyOfYear = (year, monthDay = '00-00') => `${yearText(year)}-${monthDay}`;

/** The year part of a key ("-9520-00-00" -> "-9520"), for grouping keys by year as text. */
export const keyYearPart = (key) => key.slice(0, -6);

/** The year of a key as historians count it: "1648-10-24" -> 1648, "-9520-00-00" -> -480; null for no key. */
export function yearOfKey(key) {
  if (!key) return null;
  const part = keyYearPart(key);
  return part[0] === '-' ? +part.slice(1) - 10000 : +part;
}

/** The keys of the vaguer dates a key falls in, and itself: "1679-09-26" -> ["1679-00-00", "1679-09-00", "1679-09-26"]. */
export function keysWithin(key) {
  const [, month] = key.slice(-6).split('-');
  return [...new Set([`${keyYearPart(key)}-00-00`, `${keyYearPart(key)}-${month}-00`, key])];
}

/** A key as content writes a date, its open parts left out: "-9459-99-99" -> "-541", "1679-09-00" -> "1679-09", "1679-09-26" -> "1679-09-26". */
export function writtenDate(key) {
  const [, month, day] = key.slice(-6).split('-'), open = (p) => p === '00' || p === '99';
  return `${yearOfKey(key)}${open(month) ? '' : `-${month}${open(day) ? '' : `-${day}`}`}`;
}

/** A year as a plain number line with a year 0 (1 BCE is 0, 2 BCE is -1), for arithmetic. */
export const yearNumber = (year) => (year < 0 ? year + 1 : year);
/** The year at a point of that number line: 0 -> -1 (1 BCE). */
export const yearAt = (n) => (n <= 0 ? n - 1 : n);
/** The year `n` years after another (before it for negative `n`), across the missing year 0: addYears(-1, 1) is 1. */
export const addYears = (year, n) => yearAt(yearNumber(year) + n);
/** Years from one year to another, counting across the missing year 0: yearsBetween(-1, 1) is 1. */
export const yearsBetween = (from, to) => yearNumber(to) - yearNumber(from);

/** Whether a date key lies in the period from `from` until `until`; a missing end leaves that side open. */
export const inPeriod = (key, from, until) => (from == null || key >= from) && (until == null || key < until);

/** The last key of the period a key names: a year ("1805-00-00") runs to "1805-99-99", a month ("1805-10-00") to "1805-10-99"; a day is itself. */
export const endOfKey = (key) => key.replace(/-00-00$/, '-99-99').replace(/-00$/, '-99');
