import { defaultLocale, locales, matchLocale } from './locales/index.js';
import { isApproximate, isDate, yearNumber } from './dates.js';

const url = new URL(location.href);
const preferenceKey = 'europe-at-war.language';
let preferred;
try { preferred = localStorage.getItem(preferenceKey); } catch { /* Storage is optional. */ }
export const locale = matchLocale(url.searchParams.get('lang')) || matchLocale(preferred) ||
  (navigator.languages || [navigator.language]).map(matchLocale).find(Boolean) || defaultLocale;
const { dir, messages } = locales[locale];
const fallback = locales[defaultLocale].messages;
const plural = new Intl.PluralRules(locale);
const integer = new Intl.NumberFormat(locale, { useGrouping: false });
const countFormat = new Intl.NumberFormat(locale);
const dates = {
  full: new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC', calendar: 'gregory' }),
  month: new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', timeZone: 'UTC', calendar: 'gregory' }),
  dayMonth: new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric', timeZone: 'UTC', calendar: 'gregory' }),
  monthOnly: new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC', calendar: 'gregory' }),
};

export const number = (value) => integer.format(value);
export const count = (value) => countFormat.format(value);

/** A year as the reader sees it: 1648 -> "1648", -480 (a year before 1) -> "480 BCE", never a minus sign. */
export const formatYear = (year) => (year < 0 ? t('yearBce', { year: number(-year) }) : number(year));

/**
 * A war's years: "1618–1648", "490–479 BCE", "44 BCE–14", "c. 2334–2279 BCE",
 * "1948–today" (no end); one year once. `approximate` says which ends are
 * approximate: { start, end }.
 */
export function formatYears(start, end, approximate = {}) {
  const c = (rough, text) => (rough ? t('circa', { date: text }) : text);
  if (end == null) return t('yearRange', { start: c(approximate.start, formatYear(start)), end: t('today') });
  if (start === end) return c(approximate.start || approximate.end, formatYear(start));
  return t('yearRange', { start: c(approximate.start, start < 0 && end < 0 ? number(-start) : formatYear(start)), end: c(approximate.end, formatYear(end)) });
}

/** A content date as the reader sees it ("1658-02-26" -> "26 February 1658"); other text as written. */
export function formatDate(value) {
  if (isApproximate(value) && isDate(String(value).trim().slice(3))) return t('circa', { date: formatDate(String(value).trim().slice(3)) });
  const iso = /^(-?)(\d{1,4})(?:-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?)?$/.exec(value);
  if (!iso || +iso[2] === 0) return value;
  const [, minus, digits, month, day] = iso;
  const year = minus ? -digits : +digits;
  if (!month) return formatYear(year);
  const date = new Date(Date.UTC(2000, +month - 1, +(day || 1)));
  date.setUTCFullYear(yearNumber(year));
  if (day && date.getUTCDate() !== +day) return value;
  // Before year 1 the year is written by formatYear, after the day and month.
  if (year < 0) return `${(day ? dates.dayMonth : dates.monthOnly).format(date)} ${formatYear(year)}`;
  return dates[day ? 'full' : 'month'].format(date);
}

export function esc(value) {
  return String(value ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function template(key, params) {
  const value = messages[key] ?? fallback[key];
  if (typeof value === 'string') return value;
  const form = plural.select(params.count);
  return value[form] ?? value.other;
}

export function t(key, params = {}) {
  return template(key, params).replace(/\{(\w+)\}/g, (_, name) =>
    name === 'count' ? count(params[name]) : (params[name] ?? ''));
}

// Rich values are assembled by the caller from escaped text and fixed markup.
export function rich(key, values) {
  return esc(template(key, {})).replace(/\{(\w+)\}/g, (_, name) => values[name]);
}

export function applyLocale() {
  document.documentElement.lang = locale;
  document.documentElement.dir = dir;
  document.title = t('siteTitle');
  document.querySelector('meta[name="description"]').content = t('description');
  for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = t(node.dataset.i18n);
  for (const [attribute, marker] of [['aria-label', 'data-i18n-label'], ['placeholder', 'data-i18n-placeholder']]) {
    for (const node of document.querySelectorAll(`[${marker}]`)) node.setAttribute(attribute, t(node.getAttribute(marker)));
  }

  const language = document.getElementById('language');
  for (const [code, { name }] of Object.entries(locales)) {
    const option = new Option(name, code);
    option.lang = code;
    language.add(option);
  }
  language.value = locale;
  language.addEventListener('change', () => {
    const next = new URL(location.href);
    next.searchParams.set('lang', language.value);
    try { localStorage.setItem(preferenceKey, language.value); } catch { /* The URL still carries the choice. */ }
    location.assign(next);
  });

  const link = (href, label) => `<a href="${href}">${esc(label)}</a>`;
  document.getElementById('footerBorders').innerHTML = rich('footerBorders', {
    basemaps: link('https://github.com/aourednik/historical-basemaps', 'historical-basemaps'),
    naturalEarth: link('https://www.naturalearthdata.com/', 'Natural Earth'),
  });
  document.getElementById('footerProject').innerHTML = rich('footerProject', {
    sweden: link('https://matsakelarsson.github.io/sweden-at-war/', t('footerSweden')),
    source: link('https://github.com/matsakelarsson/world-at-war', t('footerSource')),
  });
  document.getElementById('contentFallback').hidden = !t('contentFallback');
}
