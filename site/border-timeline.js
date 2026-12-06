// The border timeline (GLOSSARY.md): the owner of every atom on any date
// (GLOSSARY.md, "Owner"), as a list of entries in date order, one per change:
//   { k: date key, d: the date as written, s: its note,
//     c: [atom, owner, atom, owner, …] }        (owner -1: no owner)
// Atoms are numbered in topology order and owners by the timeline's own list
// of polities, so callers ask timeline.polity(n) instead of keeping numbers.
//
// The build, the tools and the site share it, with two ways to fill it:
//   BorderTimeline.fromEntries({ polities, atoms, entries })   all in memory
//   BorderTimeline.fromBuckets({ polities, atoms, keys, buckets, load })
//     entries in bucket files by date (site/buckets.js), as the build writes
//     them with buckets(): each file has the owners before its first change,
//     and load(bucket) fetches one. ready(key) loads what a date needs.
import { bucketOf } from './buckets.js';
import { AFTER_ALL } from './dates.js';

const SNAPSHOTS = 40;

export class BorderTimeline {
  /** @private Use fromEntries or fromBuckets. */
  constructor({ polities, atoms, keys, entries, buckets = null, load = null }) {
    this.polities = polities;
    /** Atom ids in topology order, when given; atomCount is always known. */
    this.atoms = Array.isArray(atoms) ? atoms : null;
    this.atomCount = Array.isArray(atoms) ? atoms.length : atoms;
    this.keys = keys;
    this._entries = entries;
    this._buckets = buckets;
    this._load = load;
    this._loading = new Map();
    this._bases = new Map(); // entry index -> owners before it
    this._snapshots = new Map(); // entry index -> owners after it
  }

  static fromEntries({ polities, atoms, entries }) {
    return new BorderTimeline({ polities, atoms, keys: entries.map((e) => e.k), entries });
  }

  static fromBuckets({ polities, atoms, keys, buckets, load }) {
    return new BorderTimeline({ polities, atoms, keys, entries: keys.map((k) => ({ k })), buckets, load });
  }

  get length() { return this.keys.length; }

  /** The polity behind an owner number, or null for -1 (no owner). */
  polity(n) { return n >= 0 ? this.polities[n] : null; }

  /** The last entry on or before a date key, or -1 if the key is before them all. */
  index(key) {
    let lo = 0, hi = this.keys.length - 1, found = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (this.keys[m] <= key) { found = m; lo = m + 1; } else hi = m - 1; }
    return found;
  }

  /** Entry i: { k, d, s, c } (only k until its bucket is loaded). */
  entry(i) { return this._entries[i]; }

  /** Whether the owners on a date can be read now. */
  isReady(key) { const i = this.index(key); return i < 0 || !!this._entries[i].c; }

  /** Load what a date needs, or with no key every bucket. */
  ready(key) {
    if (!this._load) return Promise.resolve();
    if (key === undefined) return Promise.all(this._buckets.map((b) => this._fetch(b))).then(() => {});
    return this.isReady(key) ? Promise.resolve() : this._fetch(bucketOf(this._buckets, this.keys[this.index(key)]));
  }

  _fetch(bucket) {
    if (!this._loading.has(bucket)) {
      this._loading.set(bucket, this._load(bucket).then((chunk) => {
        chunk.entries.forEach((e, j) => Object.assign(this._entries[chunk.start + j], { d: e.d, s: e.s, c: e.c }));
        this._bases.set(chunk.start, Int16Array.from(chunk.base));
      }).catch((error) => {
        this._loading.delete(bucket);
        throw error;
      }));
    }
    return this._loading.get(bucket);
  }

  /** The owner of every atom after entry i (all -1 for i = -1). Its bucket must be loaded. */
  owners(i) {
    if (this._snapshots.has(i)) return this._snapshots.get(i);
    // Start from the latest known state that is not after i: a bucket's
    // owners before its first entry, or a state worked out since.
    let k = -1, base = null;
    for (const [start, owners] of this._bases) if (start <= i && start - 1 > k) { k = start - 1; base = owners; }
    for (const [index, owners] of this._snapshots) if (index <= i && index > k) { k = index; base = owners; }
    const owners = base ? base.slice() : new Int16Array(this.atomCount).fill(-1);
    for (let j = k + 1; j <= i; j++) {
      const c = this._entries[j].c;
      if (!c) throw new Error(`border entry ${j} (${this.keys[j]}) is not loaded`);
      for (let n = 0; n < c.length; n += 2) owners[c[n]] = c[n + 1];
    }
    if (this._snapshots.size >= SNAPSHOTS) this._snapshots.delete(this._snapshots.keys().next().value);
    this._snapshots.set(i, owners);
    return owners;
  }

  /** The owner of every atom on a date key. */
  ownersAt(key) { return this.owners(this.index(key)); }

  /** Every entry, in date order (all buckets must be loaded). */
  entries() {
    const missing = this._entries.findIndex((e) => !e.c);
    if (missing >= 0) throw new Error(`border entry ${missing} (${this.keys[missing]}) is not loaded`);
    return this._entries;
  }

  /** Each atom's owners through time, as periods: [{ from, to, owner, d, s }] ("9999-99-99" for still held). */
  periods() {
    const out = Array.from({ length: this.atomCount }, () => []);
    const own = new Int32Array(this.atomCount).fill(-1);
    const since = new Array(this.atomCount).fill(null);
    for (const e of this.entries()) {
      for (let n = 0; n < e.c.length; n += 2) {
        const a = e.c[n], owner = e.c[n + 1];
        if (own[a] === owner && since[a]) continue;
        if (since[a]) out[a].push({ ...since[a], to: e.k });
        own[a] = owner;
        since[a] = { from: e.k, owner, s: e.s, d: e.d };
      }
    }
    since.forEach((s, a) => s && out[a].push({ ...s, to: AFTER_ALL }));
    return out;
  }

  /** The owner numbers that hold land at some time. */
  holders() {
    const out = new Set();
    for (const e of this.entries()) for (let n = 1; n < e.c.length; n += 2) if (e.c[n] >= 0) out.add(e.c[n]);
    return out;
  }

  /** The same timeline with owners renumbered (old number -> new) into a new list of polities. */
  renumbered(map, polities) {
    const entries = this.entries().map((e) => ({ d: e.d, k: e.k, s: e.s, c: e.c.map((v, n) => (n % 2 && v >= 0 ? map.get(v) : v)) }));
    return BorderTimeline.fromEntries({ polities, atoms: this.atoms ?? this.atomCount, entries });
  }

  /** The bucket files for these start years: bucket -> { start, base: owners before it, entries: [{ d, s, c }] }. */
  buckets(starts) {
    const out = new Map();
    const owners = new Array(this.atomCount).fill(-1);
    this.entries().forEach((e, i) => {
      const bucket = bucketOf(starts, e.k);
      if (!out.has(bucket)) out.set(bucket, { start: i, base: owners.slice(), entries: [] });
      out.get(bucket).entries.push({ d: e.d, s: e.s, c: e.c });
      for (let n = 0; n < e.c.length; n += 2) owners[e.c[n]] = e.c[n + 1];
    });
    return out;
  }
}
