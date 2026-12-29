import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import sharp from 'sharp';
import type { ColoringBook } from '../src/book.ts';
import { buildBook } from '../src/build.ts';
import type { AskClaude } from '../src/claude.ts';
import { RefusedDrawing, type ImageModel } from '../src/coloring/image-model.ts';
import { cleanDrawing } from '../src/coloring/line-art.ts';
import { BookFolder } from '../src/run/book-folder.ts';

const settings: ColoringBook = {
  kind: 'coloring', slug: 'farm', theme: 'farm animals', audience: 'kids', author: 'Ann Lee',
  drawings: 10, detail: 'simple', trim: '6x9', paper: 'white', seed: 1,
};
const plan = {
  title: 'Farm Coloring Book', subtitle: 'Ten friendly animals', backCoverText: 'Ten drawings of friendly farm animals, each on its own sheet.',
  drawings: Array.from({ length: 10 }, (_, index) => ({ title: `Animal ${index + 1}`, scene: 'One round pig stands in a field.' })),
};
const ask: AskClaude = async ({ schema }) => schema.parse(plan);
const drawing = (shapes: string) =>
  sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400">
    <rect width="300" height="400" fill="#f4f4f0"/><g fill="none" stroke="#222" stroke-width="5">${shapes}</g></svg>`)).png().toBuffer();
const CIRCLE = '<circle cx="150" cy="200" r="100"/>';

const root = await mkdtemp(join(tmpdir(), 'coloring-'));
after(() => rm(root, { recursive: true }));

test('cleans the background and dirt, and enlarges the drawing to the page', async () => {
  const { art, problems } = await cleanDrawing(
    await drawing(`${CIRCLE}<rect x="10" y="10" width="2" height="2" fill="#222" stroke="none"/>`), { width: 4, height: 6 },
  );
  // Without the dirt in the corner, the circle alone fills the width.
  assert.deepEqual([art.width, art.height, problems], [2400, 2400, []]);
  assert.ok((art.bits[0]! & 0x80) !== 0, 'the corner is white');
});

test('frames a scene that ends in a straight cut, but not a single shape', async () => {
  const hasFrame = async (shapes: string) => (await cleanDrawing(await drawing(shapes), { width: 4, height: 6 })).art.bits[0] === 0;
  const lines = Array.from({ length: 12 }, (_, index) => `<path d="M 20 ${40 + index * 25} H 280"/>`).join('');
  assert.equal(await hasFrame(lines), true);
  assert.equal(await hasFrame(CIRCLE), false);
});

test('finds drawings that cleaning cannot repair', async () => {
  const problemsOf = async (shapes: string) => (await cleanDrawing(await drawing(shapes), { width: 4, height: 6 })).problems;
  assert.deepEqual(await problemsOf('<circle cx="280" cy="200" r="100"/>'), ['the picture runs off its edge']);
  assert.deepEqual(await problemsOf(`${CIRCLE}<rect x="60" y="100" width="180" height="200" fill="#888"/>`), ['it has gray shading']);
  assert.deepEqual(await problemsOf(`${CIRCLE}<rect x="60" y="100" width="180" height="200" fill="#000"/>`), ['it has large black areas']);
});

test('orders drawings only within the limit, and never pays twice for one', async () => {
  const folder = new BookFolder(root, settings.slug);
  await folder.create(settings);
  let ordered = 0;
  let collect: ImageModel['collect'] = async () => { throw new Error('connection lost'); };
  const model: ImageModel = { submit: async () => `request-${++ordered}`, collect: (...order) => collect(...order), lend: async () => 'https://example.com/first.png' };
  const build = (maxCostUsd?: number) => buildBook(folder, ask, () => {}, maxCostUsd ? { maxCostUsd, model } : undefined);

  await assert.rejects(build(), /up to \$2\.00/);
  await assert.rejects(build(1.9), /--image-cost 2\.00/);
  assert.equal(ordered, 0);

  await assert.rejects(build(2), /connection lost/);
  assert.equal(ordered, 10);

  // The paid drawings are collected now. One turns out to be refused, and a new one would go over the limit.
  const picture = await drawing(CIRCLE);
  collect = async (_, id) => { if (id === 'request-3') throw new RefusedDrawing('not allowed'); return picture; };
  await assert.rejects(build(2), /not allowed/);
  await assert.rejects(build(2), /--image-cost 2\.20/);
  assert.equal(ordered, 10);

  assert.deepEqual(await build(2.2), { pageCount: 24, failedChecks: [] });
  assert.equal(ordered, 11);
  assert.deepEqual((await build()).failedChecks, []);
});
