// One-off change (2026-12-05): keyframes wrote "-" for land with no owner,
// while border events use "-" for "fall back to the drafted keyframes" and
// "none" for no owner. Keyframes now write "none" too, so for borders "none"
// always means no owner. The owners stay in sorted order, as drafted.
import { openContent } from '../content-store.mjs';

const store = await openContent();
for (const kf of await store.keyframes()) {
  if (!('-' in kf.owners)) continue;
  if ('none' in kf.owners) throw new Error(`${kf.file}: has both "-" and "none"`);
  const owners = {};
  for (const p of Object.keys(kf.owners).map((p) => (p === '-' ? 'none' : p)).sort()) owners[p] = kf.owners[p === 'none' ? '-' : p];
  await store.writeKeyframe({ ...kf, owners });
  console.log(`${kf.file}: "-" → "none"`);
}
