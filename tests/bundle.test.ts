import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { BundleError, bundlePrompt, extractPartialNames } from '../src/bundle.ts';

async function workspace(t: { after: (fn: () => void | Promise<void>) => void }): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), 'pbundle-'));
  t.after(async () => {
    await rm(root, { recursive: true, force: true });
  });
  return root;
}

test('replaces a partial', async (t) => {
  const root = await workspace(t);
  const partials = path.join(root, 'partials');
  await mkdir(partials);
  await writeFile(path.join(root, 'main.md'), 'Hello [[partial: intro.md]]');
  await writeFile(path.join(partials, 'intro.md'), 'world');
  const result = await bundlePrompt(path.join(root, 'main.md'), { partialsDir: partials });
  assert.equal(result, 'Hello world');
});

test('resolves nested partials', async (t) => {
  const root = await workspace(t);
  const partials = path.join(root, 'partials');
  await mkdir(partials);
  await writeFile(path.join(root, 'main.md'), 'A [[partial: one.md]] Z');
  await writeFile(path.join(partials, 'one.md'), '1 [[partial: two.md]]');
  await writeFile(path.join(partials, 'two.md'), '2');
  const result = await bundlePrompt(path.join(root, 'main.md'), { partialsDir: partials });
  assert.equal(result, 'A 1 2 Z');
});

test('reports a missing partial', async (t) => {
  const root = await workspace(t);
  const partials = path.join(root, 'partials');
  await mkdir(partials);
  await writeFile(path.join(root, 'main.md'), '[[partial: absent.md]]');
  await assert.rejects(
    () => bundlePrompt(path.join(root, 'main.md'), { partialsDir: partials }),
    (error: unknown) => {
      assert.ok(error instanceof BundleError);
      assert.equal(error.code, 'MISSING_PARTIAL');
      return true;
    },
  );
});

test('stops a partial cycle', async (t) => {
  const root = await workspace(t);
  const partials = path.join(root, 'partials');
  await mkdir(partials);
  await writeFile(path.join(root, 'main.md'), '[[partial: a.md]]');
  await writeFile(path.join(partials, 'a.md'), '[[partial: b.md]]');
  await writeFile(path.join(partials, 'b.md'), '[[partial: a.md]]');
  await assert.rejects(
    () => bundlePrompt(path.join(root, 'main.md'), { partialsDir: partials }),
    (error: unknown) => {
      assert.ok(error instanceof BundleError);
      assert.equal(error.code, 'PARTIAL_CYCLE');
      return true;
    },
  );
});

test('blocks a partial outside the directory', async (t) => {
  const root = await workspace(t);
  const partials = path.join(root, 'partials');
  await mkdir(partials);
  await writeFile(path.join(root, 'main.md'), '[[partial: ../secret.md]]');
  await assert.rejects(
    () => bundlePrompt(path.join(root, 'main.md'), { partialsDir: partials }),
    (error: unknown) => {
      assert.ok(error instanceof BundleError);
      assert.equal(error.code, 'UNSAFE_PARTIAL');
      return true;
    },
  );
});

test('extracts unique partial names', () => {
  const names = extractPartialNames('[[partial: a.md]] [[partial:a.md]] [[partial: b/c.md]]');
  assert.deepEqual(names, ['a.md', 'b/c.md']);
});
