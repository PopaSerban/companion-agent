import type { PDFPage } from '@cantoo/pdf-lib';
import type { CryptogramSettings } from '../../book.ts';
import { MIN_LINE_POINTS } from '../../kdp/rules.ts';
import { isLetter, type Cryptogram } from '../../puzzles/cryptogram.ts';
import { DIFFICULTY_TEXT } from '../../puzzles/difficulty.ts';
import { BLACK, drawCentered, drawParagraph, fitTextSize, type Box, type Fonts } from '../canvas.ts';
import { codedLayout, CODED_LINE_HEIGHT, KEY_TABLE_HEIGHT, LETTER_SIZE_IN_CODE, wrapCoded } from '../sizes.ts';
import type { PuzzlePages } from './pages.ts';

export type TitledCryptogram = { title: string; puzzle: Cryptogram };

const ALPHABET = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
const KEY_COLUMNS = 13;
const KEY_LETTER_SIZE = 16;
const KEY_BOX_HEIGHT = 22;
const KEY_ROW_HEIGHT = 46;

export function cryptogramPages(settings: CryptogramSettings, puzzles: readonly TitledCryptogram[]): PuzzlePages {
  return {
    headings: puzzles.map(({ title }, index) => `${index + 1}. ${title}`),
    howToPlay: [
      'Every letter stands for another letter, and always for the same one within a puzzle. No letter stands for itself. Each puzzle has its own code.',
      'Write the real letters on the lines. Start with short words: a single letter is usually A or I, and a common word of three letters is often THE.',
      DIFFICULTY_TEXT.cryptogram[settings.difficulty],
    ],
    drawPuzzle(page, area, fonts, index) {
      const { puzzle } = puzzles[index]!;
      const { cell, columns, rows, hasKeyTable } = codedLayout(settings)!;
      const lines = wrapCoded(puzzle.coded, columns);
      if (lines.length > rows) throw new Error('This text is too long for the page. Shorten it or choose a larger page size.');
      const given = givenCodes(puzzle);
      const left = area.x + (area.width - columns * cell) / 2;
      lines.forEach((line, row) => {
        const lineY = area.y + area.height - cell * (row * CODED_LINE_HEIGHT + 1.15);
        [...line].forEach((sign, column) => drawSign(page, sign, left + cell * column, lineY, cell, fonts, given));
      });
      if (hasKeyTable) drawKeyTable(page, { ...area, height: KEY_TABLE_HEIGHT }, fonts, given);
    },
    drawSolution(page, square, { regular }, index) {
      const { text } = puzzles[index]!.puzzle;
      drawParagraph(page, text, square, { font: regular, size: fitTextSize(text, regular, square, 16, 8) });
    },
  };
}

/** The printed sign of every letter that is given, with what it means. */
function givenCodes({ text, coded, given }: Cryptogram): Map<string, string> {
  return new Map(given.map((letter) => [coded[text.indexOf(letter)]!, letter]));
}

/** A line to write on, with the coded letter below it. */
function drawSign(
  page: PDFPage, sign: string, x: number, lineY: number, cell: number, { bold, regular }: Fonts, given: ReadonlyMap<string, string>,
): void {
  const [center, size] = [x + cell / 2, cell * LETTER_SIZE_IN_CODE];
  if (sign !== ' ') drawCentered(page, sign, center, lineY - cell * 0.8, { font: bold, size });
  if (!isLetter(sign)) return;
  page.drawLine({
    start: { x: x + cell * 0.12, y: lineY }, end: { x: x + cell * 0.88, y: lineY }, thickness: MIN_LINE_POINTS, color: BLACK,
  });
  const letter = given.get(sign);
  if (letter) drawCentered(page, letter, center, lineY + cell * 0.12, { font: regular, size });
}

/** Every code letter with a box for its meaning. */
function drawKeyTable(page: PDFPage, area: Box, { bold, regular }: Fonts, given: ReadonlyMap<string, string>): void {
  const width = area.width / KEY_COLUMNS;
  ALPHABET.forEach((sign, index) => {
    const x = area.x + width * (index % KEY_COLUMNS);
    const bottom = area.y + KEY_ROW_HEIGHT * (1 - Math.floor(index / KEY_COLUMNS)) + 4;
    page.drawRectangle({ x, y: bottom, width, height: KEY_BOX_HEIGHT, borderColor: BLACK, borderWidth: MIN_LINE_POINTS });
    drawCentered(page, sign, x + width / 2, bottom + KEY_BOX_HEIGHT + 4, { font: bold, size: KEY_LETTER_SIZE });
    const letter = given.get(sign);
    if (letter) drawCentered(page, letter, x + width / 2, bottom + 5, { font: regular, size: KEY_LETTER_SIZE });
  });
}
