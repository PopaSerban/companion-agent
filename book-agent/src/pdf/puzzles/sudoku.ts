import type { PDFPage } from '@cantoo/pdf-lib';
import type { SudokuSettings } from '../../book.ts';
import { MIN_LINE_POINTS } from '../../kdp/rules.ts';
import { DIFFICULTY_TEXT } from '../../puzzles/difficulty.ts';
import type { Sudoku } from '../../puzzles/sudoku.ts';
import { BLACK, drawCentered, GRAY, type Box, type Fonts } from '../canvas.ts';
import { puzzleArea } from '../layout.ts';
import { topSquare, type PuzzlePages } from './pages.ts';

const CELLS = 9;
const CELLS_PER_BOX = 3;
const DIGIT_SIZE_IN_CELL = 0.6;
export const MIN_DIGIT_SIZE = 10;

export function sudokuPages({ difficulty }: SudokuSettings, puzzles: readonly Sudoku[]): PuzzlePages {
  return {
    headings: puzzles.map((_, index) => `Sudoku ${index + 1}`),
    howToPlay: [
      'Fill the empty cells so that every row, every column and every 3 by 3 box holds the digits 1 to 9 once.',
      DIFFICULTY_TEXT.sudoku[difficulty],
      'Every puzzle has exactly one solution, and you never need to guess.',
    ],
    drawPuzzle(page, area, fonts, index) {
      const box = topSquare(area);
      drawLines(page, box, 3);
      drawDigits(page, box, fonts, puzzles[index]!.clues);
    },
    /** The digits that were given are gray, so the answers stand out. */
    drawSolution(page, square, fonts, index) {
      const { clues, solution } = puzzles[index]!;
      drawLines(page, square, 1.5);
      drawDigits(page, square, fonts, solution, clues);
    },
  };
}

/** In points. */
export function digitSize(settings: SudokuSettings): number {
  const { width, height } = puzzleArea(settings);
  return (Math.min(width, height) / CELLS) * DIGIT_SIZE_IN_CELL;
}

function drawLines(page: PDFPage, box: Box, thickness: number): void {
  const cell = box.width / CELLS;
  for (let line = 1; line < CELLS; line++) {
    const width = line % CELLS_PER_BOX === 0 ? thickness * 0.75 : MIN_LINE_POINTS;
    const x = box.x + cell * line;
    const y = box.y + cell * line;
    page.drawLine({ start: { x, y: box.y }, end: { x, y: box.y + box.height }, thickness: width, color: BLACK });
    page.drawLine({ start: { x: box.x, y }, end: { x: box.x + box.width, y }, thickness: width, color: BLACK });
  }
  page.drawRectangle({ ...box, borderColor: BLACK, borderWidth: thickness });
}

function drawDigits(
  page: PDFPage, box: Box, { bold }: Fonts, rows: readonly (number | null)[][], given?: readonly (number | null)[][],
): void {
  const cell = box.width / CELLS;
  const size = cell * DIGIT_SIZE_IN_CELL;
  rows.forEach((digits, row) => {
    digits.forEach((digit, column) => {
      if (digit === null) return;
      const x = box.x + cell * (column + 0.5);
      const y = box.y + box.height - cell * (row + 0.5) - size * 0.35;
      drawCentered(page, String(digit), x, y, { font: bold, size, color: given?.[row]?.[column] ? GRAY : BLACK });
    });
  });
}
