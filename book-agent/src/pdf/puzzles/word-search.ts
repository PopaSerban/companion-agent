import type { PDFPage } from '@cantoo/pdf-lib';
import type { NumberSearchSettings, WordSearchSettings } from '../../book.ts';
import { styleOf } from '../../style.ts';
import { DIFFICULTY_TEXT } from '../../puzzles/difficulty.ts';
import { shapeOutline, type Shape } from '../../puzzles/shapes.ts';
import { OUTSIDE, type WordSearch } from '../../puzzles/word-search.ts';
import { BLACK, drawCapsule, drawCentered, GRAY, type Box, type Fonts } from '../canvas.ts';
import { LARGE_PRINT_SIZE } from '../layout.ts';
import { GAP_BELOW_GRID, gridSide, hasLargeLetters, letterSizeInCell, WORD_COLUMNS, WORD_LINE_HEIGHT } from '../sizes.ts';
import type { PuzzlePages } from './pages.ts';

export type TitledPuzzle = { title: string; puzzle: WordSearch };

const MIN_WORD_SIZE = 9;

export function wordSearchPages(settings: WordSearchSettings | NumberSearchSettings, puzzles: readonly TitledPuzzle[]): PuzzlePages {
  const { outline, wordSize: maxWordSize } = styleOf(settings);
  const sizeInCell = letterSizeInCell(settings);
  const minWordSize = hasLargeLetters(settings) ? LARGE_PRINT_SIZE : MIN_WORD_SIZE;
  return {
    headings: puzzles.map(({ title }, index) => `${index + 1}. ${title}`),
    howToPlay: settings.kind === 'number-search'
      ? [
        'Find every number from the list in the grid of digits and circle it.',
        DIFFICULTY_TEXT['number-search'][settings.difficulty],
        'Numbers can cross and share digits. Spaces and separators are left out of the grid.',
      ]
      : [
        'Find every word from the list in the grid of letters and circle it.',
        DIFFICULTY_TEXT['word-search'][settings.difficulty],
        'Words can cross and share letters. Spaces, hyphens and accents are left out of the grid.',
      ],
    drawPuzzle(page, area, fonts, index) {
      const { puzzle } = puzzles[index]!;
      const words = puzzle.placements.map(({ word }) => word);
      const columnWidth = area.width / WORD_COLUMNS;
      const wordSize = fitWordSize(words, columnWidth - 8, fonts, maxWordSize, minWordSize);
      const side = gridSide(area, words.length, wordSize);
      const grid = { x: area.x + (area.width - side) / 2, y: area.y + area.height - side, width: side, height: side };
      drawGrid(page, puzzle, grid, fonts, sizeInCell);
      if (outline) drawBorder(page, grid, 1.5, settings.shape);

      words.forEach((word, position) => {
        const x = area.x + columnWidth * ((position % WORD_COLUMNS) + 0.5);
        const line = Math.floor(position / WORD_COLUMNS) + 0.7;
        const y = grid.y - GAP_BELOW_GRID * 0.7 - wordSize * WORD_LINE_HEIGHT * line;
        drawCentered(page, word, x, y, { font: fonts.regular, size: wordSize });
      });
    },
    drawSolution(page, square, fonts, index) {
      const { puzzle } = puzzles[index]!;
      drawGrid(page, puzzle, square, fonts, sizeInCell, answerCells(puzzle));
      drawAnswerOutlines(page, puzzle, square);
      if (outline) drawBorder(page, square, 1, settings.shape);
    },
  };
}

function drawBorder(page: PDFPage, box: Box, thickness: number, shape?: Shape): void {
  if (!shape) {
    page.drawRectangle({ ...box, borderColor: BLACK, borderWidth: thickness });
    return;
  }
  const points = shapeOutline(shape).map(({ x, y }) => `${x * box.width} ${y * box.height}`);
  page.drawSvgPath(`M ${points.join(' L ')} Z`, {
    x: box.x, y: box.y + box.height, borderColor: BLACK, borderWidth: thickness,
  });
}

/** Letters outside `highlighted` are printed in gray, so the answers stand out. */
function drawGrid(
  page: PDFPage, { rows }: WordSearch, box: Box, { letters: font }: Fonts, sizeInCell: number, highlighted?: ReadonlySet<string>,
): void {
  const cell = box.width / rows.length;
  const size = cell * sizeInCell;
  rows.forEach((letters, row) => {
    [...letters].forEach((letter, column) => {
      if (letter === OUTSIDE) return;
      const { x, y } = cellCenter(box, cell, row, column);
      const color = !highlighted || highlighted.has(`${row},${column}`) ? BLACK : GRAY;
      drawCentered(page, letter, x, y - size * 0.35, { font, size, color });
    });
  });
}

function drawAnswerOutlines(page: PDFPage, { rows, placements }: WordSearch, box: Box): void {
  const cell = box.width / rows.length;
  for (const { start, end } of placements) {
    drawCapsule(page, cellCenter(box, cell, start.row, start.column), cellCenter(box, cell, end.row, end.column), cell * 0.42);
  }
}

function answerCells({ placements }: WordSearch): Set<string> {
  return new Set(placements.flatMap(({ start, end }) => {
    const steps = Math.max(Math.abs(end.row - start.row), Math.abs(end.column - start.column));
    return Array.from({ length: steps + 1 }, (_, step) => {
      const row = start.row + Math.sign(end.row - start.row) * step;
      const column = start.column + Math.sign(end.column - start.column) * step;
      return `${row},${column}`;
    });
  }));
}

function cellCenter(box: Box, cell: number, row: number, column: number): { x: number; y: number } {
  return { x: box.x + cell * (column + 0.5), y: box.y + box.height - cell * (row + 0.5) };
}

function fitWordSize(words: readonly string[], width: number, { regular }: Fonts, maxSize: number, minSize: number): number {
  for (let size = maxSize; size >= minSize; size--) {
    if (words.every((word) => regular.widthOfTextAtSize(word, size) <= width)) return size;
  }
  throw new Error(`A word in this list is too wide for its column at ${minSize} pt: ${words.join(', ')}`);
}
