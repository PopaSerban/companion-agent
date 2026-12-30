import type { PDFPage } from '@cantoo/pdf-lib';
import type { Box, Fonts } from '../canvas.ts';

/** How one kind of puzzle looks in a book. The interior adds page numbers, front pages and the rest. */
export type PuzzlePages = {
  /** Printed above each puzzle and its solution. */
  headings: string[];
  /** For puzzles whose heading must not give the answer away. */
  solutionHeadings?: string[];
  howToPlay: string[];
  /** The license of the drawings, which must be in the book. */
  notice?: string;
  drawPuzzle(page: PDFPage, area: Box, fonts: Fonts, index: number): void;
  drawSolution(page: PDFPage, square: Box, fonts: Fonts, index: number): void;
  /** For a solution that shows more than its square when it has a page of its own. */
  drawLargeSolution?(page: PDFPage, area: Box, fonts: Fonts, index: number): void;
};

/** The largest square at the top of the area, centered from left to right. */
export function topSquare(area: Box): Box {
  const side = Math.min(area.width, area.height);
  return { x: area.x + (area.width - side) / 2, y: area.y + area.height - side, width: side, height: side };
}
