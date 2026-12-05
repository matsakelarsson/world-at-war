// No build needed: node --test tests/unit/dev-build.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildModules } from '../../tools/dev-build.mjs';

test('the preview fingerprints every local module the build imports', async () => {
  const modules = await buildModules();
  // These three were missing from the old hand-written list, so editing them left the preview stale.
  for (const file of ['tools/build.mjs', 'site/buckets.js', 'site/topology.js', 'site/colors.js', 'site/localized-content.js', 'site/locales/index.js']) {
    assert.ok(modules.includes(file), `${file} is not fingerprinted`);
  }
  assert.ok(!modules.some((file) => file.includes('node_modules') || file.startsWith('..')), 'only files inside the repo are followed');
});
