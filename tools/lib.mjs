// Shared helpers for the build tools.
import { createHash } from 'node:crypto';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { oklchToHex } from '../site/colors.js';
export { hexToOklch, oklchToHex, darkFill } from '../site/colors.js';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// $WAW_CONTENT points the tools at another content folder (the unit tests use small fixtures).
export const CONTENT = process.env.WAW_CONTENT || join(ROOT, 'content');

export const readJSON = async (p) => JSON.parse(await readFile(p, 'utf8'));
export const readYAML = async (p) => YAML.parse(await readFile(p, 'utf8'));
export async function exists(p) { try { await readFile(p); return true; } catch { return false; } }
export async function listFiles(dir, ext) {
  try { return (await readdir(dir)).filter((f) => f.endsWith(ext)).sort(); } catch { return []; }
}

export function slug(s) {
  return String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x';
}

/** A soft pastel derived from a string, for auto polities. */
export function hashColor(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const hue = (h >>> 0) % 360;
  return oklchToHex(0.89, 0.045, hue);
}

export async function writeText(p, s) { await writeFile(p, s); }
/** A short hash of a colonial treaty line's `lines` spec (tools/treaty-lines.mjs). */
export const linesHash = (lines) => createHash('sha1').update(JSON.stringify(lines)).digest('hex').slice(0, 12);

/** The historical-basemaps file for a year (.cache/hb/): "world_bc323.geojson" for 323 BCE, "world_1648.geojson". */
export const hbFile = (year) => `world_${year < 0 ? 'bc' + -year : year}.geojson`;
