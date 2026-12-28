import type { PDFFont, PDFPage } from '@cantoo/pdf-lib';
import type { MissingVowelsSettings, WordScrambleSettings } from '../../book.ts';
import { MIN_FONT_POINTS } from '../../kdp/rules.ts';
import { DIFFICULTY_TEXT } from '../../puzzles/difficulty.ts';
import { GAP, type WordTask } from '../../puzzles/word-task.ts';
import { BLACK, drawCentered, type Box, type Fonts } from '../canvas.ts';
import { LETTER_SIZE_IN_LIST, LIST_CELLS, LIST_NUMBER_CELLS, listLayout, ONE_COLUMN_WORDS } from '../sizes.ts';
import type { PuzzlePages } from './pages.ts';

export type TitledList = { title: string; puzzle: readonly WordTask[] };

const MAX_SOLUTION_SIZE = 12;
const WRITING_HEIGHT = 22;

const HOW_TO_PLAY = {
  'word-scramble': 'The letters of every word are mixed up. Put them in the right order and write the word on the line.',
  'missing-vowels': 'The vowels A, E, I, O and U are missing from every word. Put them back. The letter Y is never missing.',
};

/** Every line has the printed letters, with gaps to fill in or a line below them to write on. */
export function wordListPages(settings: WordScrambleSettings | MissingVowelsSettings, puzzles: readonly TitledList[]): PuzzlePages {
  return {
    headings: puzzles.map(({ title }, index) => `${index + 1}. ${title}`),
    howToPlay: [
      HOW_TO_PLAY[settings.kind],
      DIFFICULTY_TEXT[settings.kind][settings.difficulty],
      'The title of each puzzle tells you what its words have in common.',
    ],
    drawPuzzle(page, area, fonts, index) {
      const { columns, rows, cell } = listLayout(settings, area);
      const width = area.width / columns;
      const height = area.height / rows;
      const blockWidth = LIST_CELLS * cell;
      puzzles[index]!.puzzle.forEach((task, position) => {
        const x = area.x + width * Math.floor(position / rows) + (width - blockWidth) / 2;
        const y = area.y + area.height - height * ((position % rows) + 1);
        drawTask(page, task, position + 1, { x, y, width: blockWidth, height }, cell, fonts);
      });
    },
    drawSolution: (page, square, fonts, index) => drawAnswers(page, square, fonts, puzzles[index]!.puzzle),
  };
}

export function drawAnswers(page: PDFPage, square: Box, { regular }: Fonts, tasks: readonly WordTask[]): void {
  const answers = tasks.map(({ answer }, position) => `${position + 1}. ${answer}`);
  const columns = answers.length > ONE_COLUMN_WORDS ? 2 : 1;
  const rows = Math.ceil(answers.length / columns);
  const width = square.width / columns;
  const indent = columns === 1 ? square.width * 0.2 : 0;
  const fits = (size: number) => answers.every((answer) => regular.widthOfTextAtSize(answer, size) <= width - indent - 4);
  let size = Math.min(MAX_SOLUTION_SIZE, square.height / rows / 1.3);
  while (size > MIN_FONT_POINTS && !fits(size)) size -= 0.5;
  if (size < MIN_FONT_POINTS || !fits(size)) throw new Error('An answer is too long for the solutions page.');
  answers.forEach((answer, position) => {
    page.drawText(answer, {
      x: square.x + width * Math.floor(position / rows) + indent,
      y: square.y + square.height - size * 1.3 * ((position % rows) + 1), font: regular, size, color: BLACK,
    });
  });
}

/** Draws each letter in its own cell, and a short line for every gap. */
export function drawLetters(page: PDFPage, printed: string, { x, y }: { x: number; y: number }, cell: number, font: PDFFont): void {
  const size = cell * LETTER_SIZE_IN_LIST;
  if (size < MIN_FONT_POINTS) throw new Error(`"${printed}" is too long for its line.`);
  [...printed].forEach((letter, index) => {
    if (letter !== GAP) return drawCentered(page, letter, x + cell * (index + 0.5), y, { font, size });
    const left = x + cell * index;
    page.drawLine({ start: { x: left + cell * 0.1, y }, end: { x: left + cell * 0.9, y }, thickness: 1, color: BLACK });
  });
}

function drawTask(
  page: PDFPage, { answer, printed, given, hint }: WordTask, number: number, { x, y, width, height }: Box, cell: number, { regular, bold }: Fonts,
): void {
  const start = x + cell * LIST_NUMBER_CELLS;
  const length = [...answer].length;
  // Only a very long phrase of a typed list needs smaller letters.
  const letterCell = Math.min(cell, (x + width - start) / length);
  const size = letterCell * LETTER_SIZE_IN_LIST;
  const line = y + cell * 0.3;
  // Small letters still need room for handwriting.
  const baseline = line + Math.max(cell * 1.05, Math.min(WRITING_HEIGHT, height - cell * 1.2));
  page.drawText(`${number}.`, { x, y: baseline, font: regular, size, color: BLACK });
  drawLetters(page, printed, { x: start, y: baseline }, letterCell, bold);
  if (hint) page.drawText(hint, { x: start + letterCell * ([...printed].length + 0.5), y: baseline, font: regular, size, color: BLACK });
  if (printed.includes(GAP)) return;
  drawLetters(page, given, { x: start, y: line + size * 0.15 }, letterCell, regular);
  page.drawLine({ start: { x: start, y: line }, end: { x: start + letterCell * length, y: line }, thickness: 1, color: BLACK });
}
