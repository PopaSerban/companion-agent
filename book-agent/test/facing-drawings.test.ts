import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import sharp from 'sharp';
import { bookSettingsSchema, type BookSettings, type FacingDrawings } from '../src/book.ts';
import { buildBook } from '../src/build.ts';
import type { AskClaude } from '../src/claude.ts';
import type { ImageModel } from '../src/coloring/image-model.ts';
import { cleanDrawing } from '../src/coloring/line-art.ts';
import { readImages } from '../src/preflight/read-images.ts';
import { readPdf } from '../src/preflight/read-pdf.ts';
import { BookFolder } from '../src/run/book-folder.ts';

const settingsOf = (slug: string, facingDrawings: FacingDrawings): BookSettings => bookSettingsSchema.parse({
  kind: 'maze', slug, theme: 'castle life', audience: 'kids', author: 'Ann Lee', puzzles: 10, difficulty: 'easy',
  trim: '6x9', paper: 'white', seed: 1, facingDrawings, cover: { template: 'banner' },
});
const cover = { title: 'Castle Mazes', subtitle: 'Ten mazes for quiet days', backCoverText: 'Ten mazes, each with a drawing to color beside it. All solutions are included.' };
const ask: AskClaude = async ({ input, schema }) => {
  const pages = input.match(/<page /g)?.length;
  return schema.parse(pages ? { drawings: Array.from({ length: pages }, () => ({ title: 'A tower', scene: 'One round tower stands on a hill.' })) } : cover);
};
const picture = (shapes: string) =>
  sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600">
    <rect width="400" height="600" fill="white"/><g fill="none" stroke="#000" stroke-width="5">${shapes}</g></svg>`)).png().toBuffer();
const SCENE = '<circle cx="200" cy="300" r="120"/><path d="M 0 420 L 400 460 M 90 0 V 200"/>';

const root = await mkdtemp(join(tmpdir(), 'facing-'));
after(() => rm(root, { recursive: true }));

test('a drawing fills the right-hand page beside every puzzle, and all drawings follow the first', async () => {
  const folder = new BookFolder(root, 'castle');
  await folder.create(settingsOf('castle', { detail: 'medium', look: 'storybook' }));
  const orders: { endpoint: string; input: Record<string, unknown> }[] = [];
  const png = await picture(SCENE);
  const model: ImageModel = {
    submit: async (order) => `request-${orders.push(order)}`, collect: async () => png, lend: async () => 'https://example.com/first.png',
  };
  await assert.rejects(buildBook(folder, ask, () => {}), /up to \$1\.00/);
  const { pageCount, failedChecks } = await buildBook(folder, ask, () => {}, { maxCostUsd: 1, model });
  assert.deepEqual(failedChecks, []);
  assert.deepEqual(orders.map(({ input }) => 'image_urls' in input), [false, ...Array<boolean>(9).fill(true)]);

  const { interior } = await folder.readFinished();
  const { pages } = await readPdf(new Uint8Array(interior));
  assert.equal(pages.length, pageCount);
  const images = await readImages(new Uint8Array(interior));
  assert.deepEqual(images.map(({ pageNumber }) => pageNumber), Array.from({ length: 10 }, (_, index) => 5 + index * 2));
  assert.ok(pages[3]!.texts.some(({ text }) => text.includes('Maze 1')));
  assert.ok(images.every(({ left, right, bottom, top }) => left < 0.001 && bottom < 0.001 && right > 6.124 && top > 9.249));
});

test('without bleed the drawings stay inside the margins', async () => {
  const folder = new BookFolder(root, 'margins');
  await folder.create(settingsOf('margins', { detail: 'medium', bleed: false }));
  const png = await picture('<circle cx="200" cy="300" r="120"/>');
  const model: ImageModel = { submit: async () => 'request', collect: async () => png, lend: async () => '' };
  assert.deepEqual((await buildBook(folder, ask, () => {}, { maxCostUsd: 1, model })).failedChecks, []);
});

test('a full page loses the margin and thin frame that a model drew around it', async () => {
  const framed = await picture(`<rect x="20" y="20" width="360" height="560"/>${SCENE}`);
  const { art } = await cleanDrawing(framed, { width: 4, height: 6 }, { fill: true });
  assert.deepEqual([art.width, art.height], [2400, 3600]);
  const firstColumn = Array.from({ length: art.height }, (_, row) => art.bits[row * 300]! & 0x80);
  assert.ok(firstColumn.filter((bit) => bit === 0).length < art.height * 0.1);
});
