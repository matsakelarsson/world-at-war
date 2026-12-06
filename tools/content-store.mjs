// The content store: one place that reads, and where needed writes, the map's
// land and ownership content (CONTENT_GUIDE.md, "Borders" and "Polities").
//
//   const store = await openContent();          // content/ (or $WAW_CONTENT)
//   store.atoms, store.atom(id), store.ref('DK-84!')
//   await store.polities(), store.keyframes(), store.events(),
//   await store.curatedRanges(), store.reviewed(), store.draftNames(), store.writeKeyframe(kf)
//
// Atom references mean the same thing wherever they appear: in keyframes,
// border events, curated ranges, war steps and colonial treaty lines.
//   X     the atom X and every split cut out of it (and their splits)
//   X!    the atom X alone, without its splits
//   XX-   every atom whose id starts with "XX-" (a country's atoms)
import { writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { CONTENT, readJSON, readYAML, listFiles, exists } from './lib.mjs';
import { dateKey } from '../site/dates.js';

/** The file name of a year's keyframe: 800 -> "0800.json", -480 (480 BCE) -> "bce0480.json". */
/** Drafts before this year read content/borders/draft-names.yaml; later ones do not. */
export const DRAFT_NAMES_UNTIL = 800;

/**
 * How a draft reads a historical-basemaps name in a year, by
 * content/borders/draft-names.yaml (`names` from store.draftNames()):
 * { none: true } for a name with no owner (the state test), { as } for a name
 * drafted as another polity (an id or a name), else { name } unchanged.
 */
export function draftName(names, name, year) {
  if (year >= DRAFT_NAMES_UNTIL) return { name };
  if (names.none.has(name)) return { none: true };
  if (names.as.has(name)) return { as: String(names.as.get(name)) };
  return { name };
}

export const keyframeFile = (year) => (year < 0 ? `bce${String(-year).padStart(4, '0')}.json` : `${String(year).padStart(4, '0')}.json`);

/** A keyframe as written to disk: one polity per line keeps diffs readable. */
export function formatKeyframe(kf) {
  const lines = Object.entries(kf.owners).map(([p, a]) => `    ${JSON.stringify(p)}: ${JSON.stringify(a)}`);
  return `{\n  "date": ${JSON.stringify(kf.date)},\n  "source": ${JSON.stringify(kf.source)},\n  "owners": {\n${lines.join(',\n')}\n  }\n}\n`;
}

export async function openContent(dir = CONTENT) {
  const atoms = await readJSON(join(dir, 'borders/atoms.json'));
  const byId = new Map(atoms.map((a) => [a.id, a]));
  const splits = new Map();
  for (const a of atoms) if (a.parent) (splits.get(a.parent) || splits.set(a.parent, []).get(a.parent)).push(a.id);

  /**
   * The atoms an atom reference covers, in a stable order (an atom before its
   * splits), and the atom it names itself, if any: an atom named itself beats
   * one reached through its parent or a country prefix. Null if the
   * reference matches no atom.
   */
  function ref(reference) {
    const r = String(reference);
    if (r.endsWith('!')) {
      const id = r.slice(0, -1);
      return byId.has(id) ? { ids: [id], named: id } : null;
    }
    if (r.endsWith('-')) {
      const ids = atoms.filter((a) => a.id.startsWith(r)).map((a) => a.id);
      return ids.length ? { ids, named: null } : null;
    }
    if (!byId.has(r)) return null;
    const ids = [];
    const walk = (id) => { ids.push(id); for (const s of splits.get(id) || []) walk(s); };
    walk(r);
    return { ids, named: r };
  }

  /**
   * Which owner an owners map ({ owner: [atom references] }) gives each atom.
   * The most specific reference wins, whatever order the owners are listed
   * in: an atom named itself, then its nearest named parent, then a country
   * prefix. (If two owners name the same atom itself, the later one wins.)
   * `unknown` lists the references that match no atom, in order.
   */
  function assignments(owners) {
    const byAtom = new Map(), rank = new Map(), unknown = [];
    for (const [owner, refs] of Object.entries(owners || {})) {
      for (const reference of refs) {
        const r = ref(reference);
        if (!r) { unknown.push({ owner, ref: String(reference) }); continue; }
        const near = r.named ? r.named.split('~').length : 0;
        for (const id of r.ids) {
          const k = id === r.named ? Infinity : near;
          if (k === Infinity || !byAtom.has(id) || k > rank.get(id)) { byAtom.set(id, owner); rank.set(id, k); }
        }
      }
    }
    return { byAtom, unknown };
  }

  const cache = new Map();
  const once = (key, load) => (cache.has(key) ? cache.get(key) : cache.set(key, load()).get(key));
  const yaml = async (file) => ((await exists(join(dir, file))) ? (await readYAML(join(dir, file))) || [] : []);

  /**
   * Curated polities (polities.yaml and content/polities/*.yaml) and automatic
   * ones (polities.auto.yaml), merged. Curated wins on id and alias clashes; an
   * automatic polity whose names all belong to curated polities redirects to
   * the curated one. `fileOf(id)` is the file a polity is defined in.
   * `list` numbers the polities in id order, and `index` maps an id (or a
   * redirected automatic id) to its number.
   */
  function polities() {
    return once('polities', async () => {
      const curated = (await yaml('polities.yaml')).map((p) => ({ ...p }));
      const fileOf = new Map(curated.map((p) => [p.id, 'polities.yaml']));
      for (const f of await listFiles(join(dir, 'polities'), '.yaml')) {
        for (const p of await yaml(`polities/${f}`)) {
          curated.push({ ...p, file: f });
          if (!fileOf.has(p.id)) fileOf.set(p.id, `polities/${f}`);
        }
      }
      const auto = await yaml('polities.auto.yaml');
      const all = new Map();
      const alias = new Map();
      for (const p of curated) {
        if (all.has(p.id)) throw new Error(`${p.file || 'polities.yaml'}: duplicate polity id ${p.id}`);
        all.set(p.id, { ...p, curated: true });
        for (const a of p.aliases || []) {
          if (alias.has(a) && alias.get(a) !== p.id) throw new Error(`polities.yaml: alias "${a}" used by ${alias.get(a)} and ${p.id}`);
          alias.set(a, p.id);
        }
      }
      const redirect = new Map();
      for (const p of auto) {
        if (all.has(p.id)) continue;
        const aliases = (p.aliases || []).filter((a) => !alias.has(a));
        if (!aliases.length && p.aliases?.length) { redirect.set(p.id, alias.get(p.aliases[0])); continue; }
        all.set(p.id, { ...p, auto: true });
        fileOf.set(p.id, 'polities.auto.yaml');
        for (const a of aliases) alias.set(a, p.id);
      }
      const list = [...all.values()].sort((a, b) => a.id.localeCompare(b.id));
      const index = new Map(list.map((p, i) => [p.id, i]));
      for (const [from, to] of redirect) if (index.has(to)) index.set(from, index.get(to));
      return { byId: all, alias, curated, auto, redirect, list, index, fileOf: (id) => fileOf.get(id) ?? null };
    });
  }

  /** Every keyframe, in date order: { file, date, source, owners: { polity or "none": [atom references] } }. */
  function keyframes() {
    return once('keyframes', async () => {
      const out = [];
      for (const file of await listFiles(join(dir, 'borders/keyframes'), '.json')) out.push({ file, ...(await readJSON(join(dir, 'borders/keyframes', file))) });
      return out.sort((a, b) => (dateKey(a.date) < dateKey(b.date) ? -1 : dateKey(a.date) > dateKey(b.date) ? 1 : 0));
    });
  }

  /** The keyframe for a year, or null. */
  async function keyframe(year) {
    return (await keyframes()).find((k) => k.file === keyframeFile(year)) || null;
  }

  /** Write a keyframe ({ file, date, source, owners }) in the standard layout. */
  async function writeKeyframe(kf) {
    await mkdir(join(dir, 'borders/keyframes'), { recursive: true });
    await writeFile(join(dir, 'borders/keyframes', kf.file), formatKeyframe(kf));
    cache.delete('keyframes');
  }

  /** Every border event file, in name order: { file, events: [...] }. */
  function events() {
    return once('events', async () => {
      const out = [];
      for (const file of await listFiles(join(dir, 'borders/events'), '.yaml')) out.push({ file, events: await yaml(`borders/events/${file}`) });
      return out;
    });
  }

  const curatedRanges = () => once('curated', () => yaml('borders/curated.yaml'));
  const reviewed = () => once('reviewed', () => yaml('borders/reviewed.yaml'));
  /** How drafts read historical-basemaps names: { none: Set of names, as: Map name -> polity id or name }. */
  const draftNames = () => once('draftNames', async () => {
    const file = (await exists(join(dir, 'borders/draft-names.yaml'))) ? (await readYAML(join(dir, 'borders/draft-names.yaml'))) || {} : {};
    return { none: new Set((file.none || []).map(String)), as: new Map(Object.entries(file.as || {})) };
  });

  return { dir, atoms, atom: (id) => byId.get(id), ref, assignments, polities, keyframes, keyframe, writeKeyframe, events, curatedRanges, reviewed, draftNames };
}
