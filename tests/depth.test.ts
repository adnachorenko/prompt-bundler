import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { BundleError, bundlePrompt } from '../src/bundle.ts';

test('stops when nesting exceeds max depth', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'pbundle-depth-'));
  t.after(async () => {
    await rm(root, { recursive: true, force: true });
  });
  const partials = path.join(root, 'partials');
  await mkdir(partials);
  await writeFile(path.join(root, 'main.md'), '[[partial: a.md]]');
  await writeFile(path.join(partials, 'a.md'), '[[partial: b.md]]');
  await writeFile(path.join(partials, 'b.md'), 'deep');
  await assert.rejects(
    () => bundlePrompt(path.join(root, 'main.md'), { partialsDir: partials, maxDepth: 2 }),
    (error: unknown) => {
      assert.ok(error instanceof BundleError);
      assert.equal(error.code, 'MAX_DEPTH');
      return true;
    },
  );
});
