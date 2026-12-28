import type { PDFPage } from '@cantoo/pdf-lib';
import type { CrosswordSettings } from '../../book.ts';
import { MIN_FONT_POINTS } from '../../kdp/rules.ts';
import type { Crossword, PlacedEntry } from '../../puzzles/crossword.ts';
import { DIFFICULTY_TEXT, type Difficulty } from '../../puzzles/difficulty.ts';
import { BLACK, drawCentered, wrapText, type Box, type Fonts } from '../canvas.ts';
import type { PuzzlePages } from './pages.ts';

export type TitledCrossword = { title: string; puzzle: Crossword };

/** One answer in this many has its first letter printed. */
const GIVEN_LETTERS: Record<Difficulty, number> = { easy: 1, medium: 4, hard: Infinity };
const MAX_CELL = 34;
/** About a quarter of an inch, enough to write in by hand. */
const MIN_CELL = 18;
/** Clues may grow only while the cells stay at least this large. */
const GOOD_CELL = 24;
const MAX_CLUE_SIZE = 14;
const MIN_CLUE_SIZE = 9;
const CLUE_LINE_HEIGHT = 1.25;
const COLUMN_GAP = 18;
const GAP_BELOW_GRID = 16;

type Line = { text: string; isHeading?: boolean; number?: number };

/** Room for the number before a clue, in font sizes. */
const NUMBER_SPACE = 1.8;

export function crosswordPages({ difficulty }: CrosswordSettings, puzzles: readonly TitledCrossword[]): PuzzlePages {
  return {
    headings: puzzles.map(({ title }, index) => `${index + 1}. ${title}`),
    howToPlay: [
      'Read a clue, find its number in the grid and write the answer from there, one letter in each box.',
      DIFFICULTY_TEXT.crossword[difficulty],
      'Answers cross and share letters. Spaces, hyphens and accents are left out of the grid.',
    ],
    drawPuzzle(page, area, fonts, index) {
      const { puzzle } = puzzles[index]!;
      const { cell, size, columns } = fitPage(puzzle, area, fonts);
      const grid = centerGrid(puzzle, area, cell);
      drawBoxes(page, puzzle, grid, cell, fonts);
      const every = GIVEN_LETTERS[difficulty];
      const given = [...puzzle.across, ...puzzle.down].filter((_, position) => position % every === 0);
      drawLetters(page, puzzle, grid, cell, fonts, new Set(given.map(({ start }) => `${start.row},${start.column}`)));

      columns.forEach((lines, column) => {
        const x = area.x + column * (area.width + COLUMN_GAP) / 2;
        lines.forEach(({ text, isHeading, number }, line) => {
          const style = { y: grid.y - GAP_BELOW_GRID - size - line * size * CLUE_LINE_HEIGHT, size, color: BLACK };
          if (number !== undefined) page.drawText(`${number}.`, { ...style, x, font: fonts.regular });
          page.drawText(text, { ...style, x: isHeading ? x : x + size * NUMBER_SPACE, font: isHeading ? fonts.bold : fonts.regular });
        });
      });
    },
    drawSolution(page, square, fonts, index) {
      const { puzzle } = puzzles[index]!;
      const cell = Math.min(square.width / longestSide(puzzle), MAX_CELL);
      const grid = centerGrid(puzzle, square, cell);
      drawBoxes(page, puzzle, grid, cell);
      drawLetters(page, puzzle, grid, cell, fonts);
    },
  };
}

/** The largest clues that leave room for a good grid. Small pages may need smaller cells. */
function fitPage(puzzle: Crossword, area: Box, fonts: Fonts): { cell: number; size: number; columns: Line[][] } {
  const columnWidth = (area.width - COLUMN_GAP) / 2;
  const layouts = [];
  for (let size = MAX_CLUE_SIZE; size >= MIN_CLUE_SIZE; size--) {
    const columns = [clueLines('Across', puzzle.across, columnWidth, size, fonts), clueLines('Down', puzzle.down, columnWidth, size, fonts)];
    const cluesHeight = GAP_BELOW_GRID + Math.max(...columns.map(({ length }) => length)) * size * CLUE_LINE_HEIGHT;
    const { rows } = puzzle;
    const cell = Math.min(area.width / rows[0]!.length, (area.height - cluesHeight) / rows.length, MAX_CELL);
    layouts.push({ cell, size, columns });
  }
  const layout = layouts.find(({ cell }) => cell >= GOOD_CELL) ?? layouts.findLast(({ cell }) => cell >= MIN_CELL);
  if (!layout) throw new Error('The grid and its clues do not fit on one page. Use a larger page, a smaller grid or fewer words.');
  return layout;
}

function clueLines(heading: string, entries: readonly PlacedEntry[], width: number, size: number, { regular }: Fonts): Line[] {
  return [
    { text: heading, isHeading: true },
    ...entries.flatMap(({ number, answer, clue }) => {
      const words = answer.trim().split(/\s+/).length;
      const lines = wrapText(words > 1 ? `${clue} (${words} words)` : clue, regular, size, width - size * NUMBER_SPACE);
      return lines.map((text, line) => (line === 0 ? { text, number } : { text }));
    }),
  ];
}

const longestSide = ({ rows }: Crossword) => Math.max(rows.length, rows[0]!.length);

/** At the top of the area, in the middle from left to right. */
function centerGrid({ rows }: Crossword, area: Box, cell: number): Box {
  const [width, height] = [rows[0]!.length * cell, rows.length * cell];
  return { x: area.x + (area.width - width) / 2, y: area.y + area.height - height, width, height };
}

/** Empty cells stay white, which saves ink. With fonts, the first cells get their numbers. */
function drawBoxes(page: PDFPage, { rows, across, down }: Crossword, grid: Box, cell: number, fonts?: Fonts): void {
  const boxes = rows.flatMap((letters, row) =>
    letters.flatMap((letter, column) => (letter === null ? [] : [`M ${column * cell} ${row * cell} h ${cell} v ${cell} h ${-cell} Z`])));
  page.drawSvgPath(boxes.join(' '), { x: grid.x, y: grid.y + grid.height, borderColor: BLACK, borderWidth: 0.9 });
  if (!fonts) return;

  for (const [number, { row, column }] of new Map([...across, ...down].map(({ number, start }) => [number, start]))) {
    page.drawText(String(number), {
      x: grid.x + column * cell + 1.8, y: grid.y + grid.height - row * cell - MIN_FONT_POINTS - 0.2,
      size: MIN_FONT_POINTS, font: fonts.regular, color: BLACK,
    });
  }
}

function drawLetters(
  page: PDFPage, { rows }: Crossword, grid: Box, cell: number, { bold }: Fonts, shown?: ReadonlySet<string>,
): void {
  const size = Math.max(cell * (shown ? 0.52 : 0.66), MIN_FONT_POINTS);
  // Printed letters move down, away from the number in the corner.
  const baseline = shown ? 0.82 : 0.5;
  rows.forEach((letters, row) => {
    letters.forEach((letter, column) => {
      if (letter === null || (shown && !shown.has(`${row},${column}`))) return;
      const y = grid.y + grid.height - (row + baseline) * cell - (shown ? 0 : size * 0.35);
      drawCentered(page, letter, grid.x + (column + 0.5) * cell, y, { font: bold, size });
    });
  });
}
