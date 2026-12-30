import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HEADING_FONTS, makeInterior, type BookStyle, type PrintSettings } from '../src/index.ts';
import { readPdf } from '../src/preflight/read-pdf.ts';

const words = ['CASTLE', 'CROWN', 'DRAGON', 'KNIGHT', 'QUEEN', 'TOWER', 'SWORD', 'THRONE', 'ROYAL'];
const book = (style?: BookStyle): PrintSettings => ({
  kind: 'word-search', author: 'Ann Lee', puzzles: 24, difficulty: 'easy', trim: '6x9', paper: 'white', seed: 1,
  wordsPerPuzzle: 9, gridSize: 13, shape: 'heart', style,
});
const make = (settings: PrintSettings) =>
  makeInterior(settings, { title: 'Royal Word Search' }, Array.from({ length: settings.puzzles }, () => ({ title: 'Café in Iași', words })));

test('every heading font makes a book that passes the KDP checks', async () => {
  for (const { name } of HEADING_FONTS) {
    const { checks } = await make(book({ headingFont: name, headingSize: 37 }));
    assert.deepEqual(checks.filter(({ passed }) => !passed), [], name);
  }
});

test('reaches the sizes of the example book, one solution per page', async () => {
  const { pdf, pageCount } = await make(book({ letterSize: 'large', wordSize: 18, outline: false, solutionsPerPage: 1 }));
  assert.equal(pageCount, 50);
  const { pages } = await readPdf(pdf);
  const { texts } = pages[2]!;
  assert.equal(texts.find(({ text }) => text === 'CASTLE')?.fontSize, 18);
  assert.ok(texts.find(({ text }) => /^[A-Z]$/.test(text))!.fontSize >= 21);
  const solution = pages[2 + 24]!.texts;
  assert.equal(solution.find(({ text }) => text === 'Solution')?.fontSize, 24);
  assert.equal(solution.find(({ text }) => text === 'CASTLE')?.fontSize, 18, 'the word list is there again');
});

test('a style left out gives the same file as every default written down', async () => {
  const defaults = { headingFont: 'atkinson', headingSize: 24, letterWeight: 'bold', letterSize: 'normal', wordSize: 16, outline: true, solutionsPerPage: 4 } as const;
  assert.deepEqual((await make(book())).pdf, (await make(book(defaults))).pdf);
});
