// Border resolution: turn the border content (keyframes, border events,
// curated ranges, the reviewed list; CONTENT_GUIDE.md, "Owners and dates")
// into the border timeline (site/border-timeline.js).
//
//   const { timeline, problems } = await resolveBorders(store, { polities, order, allFlips });
//   const { timeline, problems } = await contentTimeline();   // for the tools
//
// resolveBorders writes nothing and prints nothing: problems come back as a
// list of { level: 'error' | 'warning', message }, and the caller decides
// what to do. contentTimeline prints the errors, so a tool's answer is not
// taken for right while the content has them.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT } from './lib.mjs';
import { openContent } from './content-store.mjs';
import { dateKey, inPeriod, isApproximate, yearOfKey, yearsBetween } from '../site/dates.js';
import { BorderTimeline } from '../site/border-timeline.js';

/**
 * The border timeline's entries, with owners numbered by `polities.index`
 * (polity id -> number; `polities.list` names them in messages) and atoms by
 * `order` (atom ids in topology order).
 */
export async function resolveBorders(store, { polities, order, allFlips = false }) {
  const problems = [];
  const err = (message) => problems.push({ level: 'error', message });
  const warn = (message) => problems.push({ level: 'warning', message });
  const aidx = new Map(order.map((id, i) => [id, i]));
  const expand = (id, where) => {
    const r = store.ref(id);
    if (!r) { err(`${where}: unknown atom ${String(id).replace(/!$/, '')}`); return []; }
    return r.ids.map((x) => aidx.get(x));
  };
  const polIdx = (id, where) => {
    if (!polities.index.has(id)) { err(`${where}: unknown polity ${id}`); return -1; }
    return polities.index.get(id);
  };

  // Curated ranges: keyframe assignments for these atoms inside the period are ignored.
  const curated = [];
  for (const c of await store.curatedRanges()) {
    const set = new Set((c.atoms || []).flatMap((id) => expand(id, `curated ${c.name}`)));
    curated.push({ from: dateKey(c.from), until: dateKey(c.until), set });
  }
  const isCurated = (i, key) => curated.some((c) => inPeriod(key, c.from, c.until) && c.set.has(i));

  const entries = [];
  for (const kf of await store.keyframes()) {
    const f = kf.file;
    // "none" means no owner. "-" (fall back to the drafts) only makes sense in an event.
    if ('-' in kf.owners) err(`keyframe ${f}: "-" is for border events; write "none" for no owner`);
    const pis = new Map(Object.keys(kf.owners).map((p) => [p, p === 'none' || p === '-' ? -1 : polIdx(p, `keyframe ${f}`)]));
    // The most specific reference wins (tools/content-store.mjs): a split
    // inherits its parent's owner unless it is listed itself.
    const { byAtom, unknown } = store.assignments(kf.owners);
    for (const u of unknown) warn(`keyframe ${f}: atom ${u.ref} no longer exists`);
    const set = new Map([...byAtom].map(([id, p]) => [aidx.get(id), pis.get(p)]));
    const key = dateKey(kf.date);
    if (!key) { err(`keyframe ${f}: bad date ${kf.date}`); continue; }
    if (isApproximate(kf.date)) err(`keyframe ${f}: a keyframe's date is exact (no "c. ")`);
    const raw = new Map(set);
    for (const i of [...set.keys()]) if (isCurated(i, key)) set.delete(i);
    entries.push({ key, date: String(kf.date), src: kf.source || f, kind: 'keyframe', set, raw });
  }
  for (const { file: f, events: evs } of await store.events()) {
    for (const [k, ev] of evs.entries()) {
      const where = `events ${f} #${k + 1}`;
      if (!dateKey(ev.date)) { err(`${where}: bad date ${ev.date}`); continue; }
      // "-" in an event means: no curated owner, use the latest keyframe;
      // "none" means: no state (plain land), as for tribal lands.
      const pis = new Map(Object.keys(ev.owners || {}).map((p) => [p, p === '-' ? 'kf' : p === 'none' ? -1 : polIdx(p, where)]));
      const { byAtom, unknown } = store.assignments(ev.owners);
      for (const u of unknown) err(`${where}: unknown atom ${u.ref.replace(/!$/, '')}`);
      const set = new Map([...byAtom].map(([id, p]) => [aidx.get(id), pis.get(p)]));
      entries.push({ key: dateKey(ev.date), date: String(ev.date), src: ev.note || f, kind: 'event', war: ev.war, set });
    }
  }
  entries.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.kind === 'keyframe' ? -1 : 1));

  // Resolve full states to compute the changes and lint.
  const N = order.length;
  let state = new Int16Array(N).fill(-1);
  const lastKf = new Int16Array(N).fill(-1); // owner per the latest keyframe, ignoring curated ranges
  const timeline = [];
  const history = Array.from({ length: N }, () => []);
  // A curated range that starts on a keyframe's date takes over from the
  // drafts there: an owner an earlier keyframe gave its atoms ends then, and
  // only events give them one (drafts before 800 do not run on into the
  // curated ranges that start in 800). Ranges starting between keyframes
  // keep the drafted owner until their first event. The owner ends in the
  // last entry of that date, so an event on the same date is not undone.
  const drafted = new Uint8Array(N); // the atom's owner came from a keyframe
  const keyframeKeys = new Set(entries.filter((e) => e.kind === 'keyframe').map((e) => e.key));
  const starts = curated.filter((c) => keyframeKeys.has(c.from)).sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
  let started = 0;
  for (const [n, e] of entries.entries()) {
    const next = state.slice();
    if (e.kind === 'keyframe') for (const [i, p] of e.raw || e.set) lastKf[i] = p;
    if (entries[n + 1]?.key !== e.key) {
      for (; started < starts.length && starts[started].from <= e.key; started++) {
        for (const i of starts[started].set) if (drafted[i] && !e.set.has(i)) { next[i] = -1; drafted[i] = 0; }
      }
    }
    for (const [i, p] of e.set) { next[i] = p === 'kf' ? lastKf[i] : p; drafted[i] = e.kind === 'keyframe' ? 1 : 0; }
    const changes = [];
    for (let i = 0; i < N; i++) if (next[i] !== state[i]) { changes.push(i, next[i]); history[i].push({ key: e.key, p: next[i], kind: e.kind }); }
    timeline.push({ d: e.date, k: e.key, s: e.src, c: changes });
    state = next;
  }

  // Flip-flop lint: A -> B -> A within 60 years where a draft keyframe is involved.
  const reviewed = new Set();
  for (const r of await store.reviewed()) {
    const k = dateKey(r.at);
    if (!k) err(`borders/reviewed.yaml: bad date ${r.at}`);
    if (isApproximate(r.at)) err(`borders/reviewed.yaml: ${r.at}: give the exact date of the timeline entry (no "c. ")`);
    for (const a of r.atoms || []) reviewed.add(`${a}@${k}`);
  }
  const flips = [];
  const pname = (pi) => (pi < 0 ? '-' : polities.list[pi].id);
  for (let i = 0; i < N; i++) {
    const h = history[i];
    for (let k = 2; k < h.length; k++) {
      if (h[k].p === h[k - 2].p && h[k].p !== h[k - 1].p && (h[k].kind === 'keyframe' || h[k - 1].kind === 'keyframe')) {
        const y0 = yearOfKey(h[k - 1].key), y1 = yearOfKey(h[k].key);
        if (yearsBetween(y0, y1) <= 60 && (h[k].kind === 'event' || h[k - 1].kind === 'event') && !reviewed.has(`${order[i]}@${h[k - 1].key}`)) flips.push(`${order[i]}: ${pname(h[k - 2].p)} → ${pname(h[k - 1].p)} (${y0}, ${h[k - 1].kind}) → ${pname(h[k].p)} (${y1}, ${h[k].kind})`);
      }
    }
  }
  if (flips.length) warn(`borders: ${flips.length} flip-flop(s) between curated events and draft keyframes, check them:\n    ` + flips.slice(0, allFlips ? Infinity : 12).join('\n    ') + (flips.length > 12 ? `\n    … and ${flips.length - 12} more` : ''));
  return { timeline, problems };
}

/**
 * The border timeline straight from the content, for the tools: atoms in
 * topology order (site-data/atoms.topo.json), owners numbered over every polity.
 */
export async function contentTimeline({ store } = {}) {
  store ||= await openContent();
  const topo = JSON.parse(await readFile(join(ROOT, 'site-data/atoms.topo.json'), 'utf8'));
  const order = topo.objects.atoms.geometries.map((g) => g.properties.id);
  const polities = await store.polities();
  const { timeline: entries, problems } = await resolveBorders(store, { polities, order, allFlips: !!process.env.ALL_FLIPS });
  for (const p of problems) if (p.level === 'error') console.error('content error:', p.message);
  return { timeline: BorderTimeline.fromEntries({ polities: polities.list, atoms: order, entries }), problems };
}
