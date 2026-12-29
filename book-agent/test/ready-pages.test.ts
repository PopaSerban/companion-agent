import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bookPageCount, connectDotsSettingsSchema, makeInterior, type PrintSettings, type ReadyPages } from '../src/index.ts';
import { readPdf } from '../src/preflight/read-pdf.ts';

const book = (readyPages?: ReadyPages): PrintSettings => ({
  kind: 'maze', author: 'Ann Lee', puzzles: 24, difficulty: 'easy', trim: '6x9', paper: 'white', seed: 1, readyPages,
});

test('prints the chosen pages in their places, and counts them', async () => {
  for (const readyPages of [undefined, { howToPlay: false }, { name: true, thankYou: true, thankYouText: 'See you soon' }]) {
    const { pdf, pageCount, checks } = await makeInterior(book(readyPages), { title: 'Mazes' });
    assert.equal(pageCount, bookPageCount(book(readyPages)));
    assert.deepEqual(checks.filter(({ passed }) => !passed), []);
    const pages = (await readPdf(pdf)).pages.map(({ texts }) => texts.map(({ text }) => text).join(' '));
    assert.equal(pages.findIndex((text) => text.includes('belongs to')), readyPages?.name ? 1 : -1);
    assert.equal(pages.findIndex((text) => text.includes('How to play')), readyPages?.howToPlay === false ? -1 : readyPages?.name ? 2 : 1);
    assert.equal(pages.some((text) => text.includes('Thank you! See you soon')), readyPages?.thankYou === true);
  }
});

test('a connect-the-dots book keeps the page with its license', () => {
  const dots = { ...book({ howToPlay: false }), kind: 'connect-dots' };
  assert.equal(connectDotsSettingsSchema.safeParse(dots).success, false);
});
