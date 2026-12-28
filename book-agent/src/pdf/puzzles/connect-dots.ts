import type { PDFPage } from '@cantoo/pdf-lib';
import type { ConnectDotsSettings } from '../../book.ts';
import { MIN_LINE_POINTS } from '../../kdp/rules.ts';
import { DOT_RADIUS, type ConnectDots, type Detail } from '../../puzzles/connect-dots.ts';
import { DIFFICULTY_TEXT } from '../../puzzles/difficulty.ts';
import { DOT_UNITS } from '../../puzzles/dot-levels.ts';
import type { Point } from '../../puzzles/geometry.ts';
import { PICTURES_LICENSE } from '../../puzzles/pictures-license.ts';
import { BLACK, drawCentered, type Box } from '../canvas.ts';
import { topSquare, type PuzzlePages } from './pages.ts';

export function connectDotsPages({ difficulty }: ConnectDotsSettings, puzzles: readonly ConnectDots[]): PuzzlePages {
  return {
    headings: puzzles.map((_, index) => `Picture ${index + 1}`),
    solutionHeadings: puzzles.map(({ name }, index) => `${index + 1}. ${name}`),
    howToPlay: [
      'Start at dot 1 and draw a line to dot 2, then to dot 3, and so on. Join the last dot to dot 1 to finish the animal.',
      DIFFICULTY_TEXT['connect-dots'][difficulty],
      'Color the picture when you are done.',
    ],
    notice: PICTURES_LICENSE,
    drawPuzzle(page, area, { regular, bold }, index) {
      const { dots, details, numberSize } = puzzles[index]!;
      const square = topSquare(area);
      const scale = square.width / DOT_UNITS;
      const at = ({ x, y }: Point) => ({ x: square.x + x * scale, y: square.y + square.height - y * scale });
      drawDetails(page, details, square);
      dots.forEach((dot, position) => {
        page.drawCircle({ ...at(dot), size: DOT_RADIUS * scale, color: BLACK });
        const label = at(dot.label);
        const size = numberSize * scale;
        // The first number is bold, so it is easy to find.
        drawCentered(page, String(position + 1), label.x, label.y - size * 0.34, { font: position === 0 ? bold : regular, size });
      });
    },
    drawSolution(page, square, _fonts, index) {
      const { dots, details } = puzzles[index]!;
      drawDetails(page, details, square);
      page.drawSvgPath(outlinePath(dots, square.width / DOT_UNITS), {
        x: square.x, y: square.y + square.height, borderColor: BLACK, borderWidth: 1.5,
      });
    },
  };
}

function drawDetails(page: PDFPage, details: readonly Detail[], square: Box): void {
  for (const { points, filled } of details) {
    page.drawSvgPath(outlinePath(points, square.width / DOT_UNITS), {
      x: square.x, y: square.y + square.height, borderColor: BLACK, borderWidth: MIN_LINE_POINTS, ...(filled && { color: BLACK }),
    });
  }
}

function outlinePath(points: readonly Point[], scale: number): string {
  return `M ${points.map(({ x, y }) => `${(x * scale).toFixed(2)} ${(y * scale).toFixed(2)}`).join(' L ')} Z`;
}
