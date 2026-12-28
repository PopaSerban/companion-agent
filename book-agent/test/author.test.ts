import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { makeCover, makeInterior } from '../src/make-files.ts';
import { readDefaultAuthor, saveDefaultAuthor } from '../src/run/default-author.ts';

test('a placeholder author is not ready for KDP, inside or on the cover', async () => {
  const settings = {
    kind: 'maze', author: 'sample  Author', puzzles: 20, difficulty: 'easy', trim: '6x9', paper: 'white', seed: 1,
  } as const;
  const text = { title: 'My Mazes' };
  const { checks, pageCount } = await makeInterior(settings, text);
  const cover = await makeCover(settings, text, pageCount);
  const failed = [...checks, ...cover.checks].filter(({ passed }) => !passed).map(({ name }) => name);
  assert.deepEqual(failed, ['Author', 'Author']);
});

test('remembers the author for new books', async () => {
  const root = await mkdtemp(join(tmpdir(), 'author-'));
  assert.equal(await readDefaultAuthor(root), undefined);
  await saveDefaultAuthor(root, 'Maria Popescu');
  assert.equal(await readDefaultAuthor(root), 'Maria Popescu');
  await rm(root, { recursive: true });
});
