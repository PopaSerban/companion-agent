import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  concatTransformationMatrix, drawObject, PDFDocument, popGraphicsState, pushGraphicsState, StandardFonts, type PDFPage,
} from '@cantoo/pdf-lib';
import sharp from 'sharp';
import { checkInteriorPdf } from '../src/index.ts';

const bleed = { trim: '6x9', paper: 'white', bleed: true } as const;
const noBleed = { ...bleed, bleed: false };
const jpeg = await sharp({ create: { width: 700, height: 700, channels: 3, background: 'gray' } }).jpeg().toBuffer();

/** A book of 24 pages, in points. `draw` gets every page. */
async function failures(format: typeof noBleed | typeof bleed, draw: (page: PDFPage, document: PDFDocument, number: number) => Promise<void> | void) {
  const document = await PDFDocument.create({ updateMetadata: false });
  for (let number = 1; number <= 24; number++) {
    await draw(document.addPage(format.bleed ? [441, 666] : [432, 648]), document, number);
  }
  const checks = await checkInteriorPdf(await document.save(), format);
  return checks.filter(({ passed }) => !passed).map(({ name, pages }) => [name, pages]);
}

test('accepts empty pages, with and without bleed', async () => {
  assert.deepEqual(await failures(noBleed, () => {}), []);
  assert.deepEqual(await failures(bleed, () => {}), []);
});

test('pictures may reach the page edge only with bleed, and must not stop just before it', async () => {
  const picture = (x: number) => async (page: PDFPage, document: PDFDocument, number: number) => {
    if (number === 3) page.drawImage(await document.embedJpg(jpeg), { x, y: 100, width: 144, height: 144 });
  };
  assert.deepEqual(await failures(noBleed, picture(432 - 144)), [['Picture margins', [3]]]);
  assert.deepEqual(await failures(bleed, picture(441 - 144)), []);
  assert.deepEqual(await failures(bleed, picture(441 - 144 - 4)), [['Picture edges', [3]]]);
});

test('finds each copy of a repeated picture, and names pages with blurred ones', async () => {
  const repeat = (size: number, gap: number) => async (page: PDFPage, document: PDFDocument, number: number) => {
    if (number !== 5) return;
    const name = page.node.newXObject('Corner', (await document.embedJpg(jpeg)).ref);
    for (let copy = 0; copy < 4; copy++) {
      page.pushOperators(
        pushGraphicsState(), concatTransformationMatrix(size, 0, 0, size, 40 + copy * gap, 100), drawObject(name), popGraphicsState(),
      );
    }
  };
  assert.deepEqual(await failures(noBleed, repeat(60, 70)), []);
  assert.deepEqual(await failures(noBleed, repeat(60, 120)), [['Picture margins', [5]]]);
  assert.deepEqual(await failures(noBleed, repeat(180, 5)), [['Picture resolution', [5]]]);
});

test('reports text outside the wider bleed margin and fonts that are not embedded', async () => {
  const text = async (page: PDFPage, document: PDFDocument, number: number) => {
    if (number === 1) page.drawText('Hello', { x: 100, y: 22, size: 12, font: await document.embedFont(StandardFonts.Helvetica) });
  };
  assert.deepEqual(await failures(noBleed, text), [['Embedded fonts', undefined]]);
  assert.deepEqual(await failures(bleed, text), [['Margins', [1]], ['Embedded fonts', undefined]]);
});
