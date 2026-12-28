import type { PDFPage } from '@cantoo/pdf-lib';
import type { WordScrambleSettings } from '../../book.ts';
import { MIN_FONT_POINTS } from '../../kdp/rules.ts';
import { DIFFICULTY_TEXT } from '../../puzzles/difficulty.ts';
import type { WordTask } from '../../puzzles/word-scramble.ts';
import { BLACK, drawCentered, type Box, type Fonts } from '../canvas.ts';
import { LETTER_SIZE_IN_LIST, LIST_CELLS, LIST_NUMBER_CELLS, listLayout } from '../sizes.ts';
import type { PuzzlePages } from './pages.ts';

export type TitledList = { title: string; puzzle: readonly WordTask[] };

const MAX_SOLUTION_SIZE = 12;
const WRITING_HEIGHT = 22;

const HOW_TO_PLAY = {
  'word-scramble': 'The letters of every word are mixed up. Put them in the right order and write the word on the line.',
};

/** Every line has the printed letters with a line below them to write on. */
export function wordListPages(settings: WordScrambleSettings, puzzles: readonly TitledList[]): PuzzlePages {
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
    drawSolution(page, square, { regular }, index) {
      const answers = puzzles[index]!.puzzle.map(({ answer }, position) => `${position + 1}. ${answer}`);
      const columns = answers.length > 12 ? 2 : 1;
      const rows = Math.ceil(answers.length / columns);
      const width = square.width / columns;
      const fits = (size: number) => answers.every((answer) => regular.widthOfTextAtSize(answer, size) <= width - 4);
      let size = Math.min(MAX_SOLUTION_SIZE, square.height / rows / 1.3);
      while (size > MIN_FONT_POINTS && !fits(size)) size -= 0.5;
      if (size < MIN_FONT_POINTS || !fits(size)) throw new Error('An answer is too long for the solutions page.');
      answers.forEach((answer, position) => {
        page.drawText(answer, {
          x: square.x + width * Math.floor(position / rows) + (columns === 1 ? square.width * 0.2 : 0),
          y: square.y + square.height - size * 1.3 * ((position % rows) + 1), font: regular, size, color: BLACK,
        });
      });
    },
  };
}

function drawTask(
  page: PDFPage, { printed, given }: WordTask, number: number, { x, y, width, height }: Box, cell: number, { regular, bold }: Fonts,
): void {
  const letters = [...printed];
  const start = x + cell * LIST_NUMBER_CELLS;
  // Only a very long phrase of a typed list needs smaller letters.
  const letterCell = Math.min(cell, (x + width - start) / letters.length);
  const size = letterCell * LETTER_SIZE_IN_LIST;
  if (size < MIN_FONT_POINTS) throw new Error(`"${printed}" is too long for its line.`);
  const line = y + cell * 0.3;
  // Small letters still need room for handwriting.
  const baseline = line + Math.max(cell * 1.05, Math.min(WRITING_HEIGHT, height - cell * 1.2));
  const at = (index: number) => start + letterCell * (index + 0.5);
  page.drawText(`${number}.`, { x, y: baseline, font: regular, size: Math.min(size, 12), color: BLACK });
  letters.forEach((letter, index) => drawCentered(page, letter, at(index), baseline, { font: bold, size }));
  [...given].forEach((letter, index) => drawCentered(page, letter, at(index), line + size * 0.15, { font: regular, size }));
  page.drawLine({ start: { x: start, y: line }, end: { x: start + letterCell * letters.length, y: line }, thickness: 1, color: BLACK });
}
