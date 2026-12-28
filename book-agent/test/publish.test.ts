import assert from 'node:assert/strict';
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import type { BookSettings } from '../src/book.ts';
import { publishBook } from '../src/library/publish.ts';
import { drawCover } from '../src/pdf/cover.ts';
import { makeInterior } from '../src/make-files.ts';
import { BookFolder } from '../src/run/book-folder.ts';
import { createDatabase } from '../testing/database.ts';
import { startSupabase } from '../testing/supabase-server.ts';

const OWNER = '00000000-0000-4000-8000-00000000000a';
const settings: BookSettings = {
  kind: 'word-search', slug: 'birds', theme: 'garden birds', audience: 'adults', author: 'Sample Author', puzzles: 1,
  wordsPerPuzzle: 6, gridSize: 12, difficulty: 'easy', trim: '8.5x11', paper: 'white', seed: 1,
};
const plan = {
  title: 'Garden Birds', subtitle: 'One small puzzle', drawings: [], puzzleThemes: [{ title: 'Birds', scope: 'Garden birds' }],
  backCoverText: 'One word search about the birds that visit gardens, with its solution.',
};
const call = {
  at: '2026-12-28T09:00:00.000Z', role: 'plan', model: 'test-model', promptVersion: 'abc',
  inputTokens: 10, outputTokens: 5, costUsd: 0.01,
};

const root = await mkdtemp(join(tmpdir(), 'publish-'));
const files = new Map<string, Buffer>();
const db = await createDatabase();
await db.query('insert into auth.users values ($1)', [OWNER]);
const { url, server } = await startSupabase(db, files);
const client = createClient(url, 'secret', { auth: { persistSession: false } });
after(async () => {
  server.close();
  await db.close();
  await rm(root, { recursive: true });
});

const folder = new BookFolder(root, settings.slug);
await folder.create(settings);
await folder.savePlan(plan);
await folder.recordCall(call);
const words = ['Robin', 'Finch', 'Heron', 'Swift', 'Eagle', 'Raven'];
await folder.write('interior.pdf', (await makeInterior(settings, plan, [{ title: 'Birds', words }])).pdf);
await folder.write('cover.pdf', await drawCover(settings, plan, 24));
const passed = { name: 'Page size', passed: true, detail: 'fine' };
await folder.saveChecks({ interior: [passed], cover: [passed] });

const publish = () => publishBook(folder, client, OWNER, async () => true, () => {});
const count = async (table: string) => (await db.query<{ n: number }>(`select count(*)::int as n from ${table}`)).rows[0]!.n;

test('refuses a book whose build did not finish', async () => {
  await assert.rejects(publish(), /Run "build" first/);
  assert.equal(await count('public.books'), 0);
  await folder.write('report.md', '# Report');
});

test('uploads the files, the checks and a preview of every page', async () => {
  const { bookId } = await publish();
  const { rows: [book] } = await db.query<{ status: string; page_count: number }>('select * from public.books');
  assert.equal(book?.status, 'ready');

  const { rows: assets } = await db.query<Record<string, unknown>>('select * from public.book_assets order by page_number');
  const previews = assets.filter(({ kind }) => kind === 'page_preview');
  assert.deepEqual(previews.map(({ page_number }) => page_number), Array.from({ length: book.page_count }, (_, i) => i + 1));
  assert.deepEqual([previews[0]?.width_px, previews[0]?.height_px], [600, 776]);
  assert.deepEqual(assets.find(({ kind }) => kind === 'interior_pdf')?.check_result, [passed]);
  for (const { storage_path, byte_size } of assets) {
    assert.ok(String(storage_path).startsWith(`${OWNER}/${bookId}/`));
    assert.equal(files.get(String(storage_path))?.length, byte_size);
  }
});

test('a second upload replaces the files of the same book and counts no call twice', async () => {
  const before = files.size;
  await publish();
  assert.equal(files.size, before);
  assert.equal(await count('public.book_assets'), before);
  assert.equal(await count('public.books'), 1);
  assert.equal(await count('public.book_runs'), 2);
  assert.equal(await count('public.model_calls'), 1);
});

test('a failed upload is recorded and can be repeated', async () => {
  const broken = new BookFolder(root, 'broken');
  await cp(folder.path, broken.path, { recursive: true });
  await writeFile(join(broken.path, 'cover.pdf'), 'not a pdf');
  const before = files.size;
  await assert.rejects(publishBook(broken, client, OWNER, async () => true, () => {}));
  assert.ok(files.size > before, 'the files of the good upload stay');
  const { rows } = await db.query<{ status: string }>('select status from public.books');
  assert.deepEqual(rows, [{ status: 'failed' }]);
  await publish();
  assert.equal(files.size, before);
});

test('a fifth book removes the oldest one, but only if its original is on this computer', async () => {
  const publishCopy = async (slug: string, hasOriginal: boolean) => {
    const copy = new BookFolder(root, slug);
    await cp(folder.path, copy.path, { recursive: true });
    await copy.write('book.json', JSON.stringify({ ...settings, slug }));
    await publishBook(copy, client, OWNER, async () => hasOriginal, () => {});
  };
  const slugs = async () => (await db.query<{ slug: string }>('select slug from public.books order by created_at')).rows.map(({ slug }) => slug);
  await db.query('delete from public.books');
  files.clear();
  for (const slug of ['one', 'two', 'three', 'four']) await publishCopy(slug, false);
  const perBook = files.size / 4;

  await assert.rejects(publishCopy('five', false), /is not on this computer/);
  assert.deepEqual(await slugs(), ['one', 'two', 'three', 'four']);
  await publishCopy('two', false);
  await publishCopy('five', true);
  assert.deepEqual(await slugs(), ['two', 'three', 'four', 'five']);
  assert.equal(files.size, perBook * 4);
});
