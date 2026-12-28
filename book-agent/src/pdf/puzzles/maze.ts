import { LineCapStyle, type Color, type PDFPage } from '@cantoo/pdf-lib';
import type { MazeSettings } from '../../book.ts';
import { MIN_LINE_POINTS } from '../../kdp/rules.ts';
import { DIFFICULTY_TEXT } from '../../puzzles/difficulty.ts';
import { MAZE_SIZES, type Maze } from '../../puzzles/maze.ts';
import { BLACK, drawCentered, GRAY, type Box } from '../canvas.ts';
import { puzzleArea } from '../layout.ts';
import { topSquare, type PuzzlePages } from './pages.ts';

const LABEL_SIZE = 14;
const LABEL_SPACE = 24;
/** An eighth of an inch, so that a pencil line fits between the walls. */
export const MIN_MAZE_CELL = 9;

export function mazePages({ difficulty }: MazeSettings, puzzles: readonly Maze[]): PuzzlePages {
  return {
    headings: puzzles.map((_, index) => `Maze ${index + 1}`),
    howToPlay: [
      'Draw a line from Start to End without crossing a wall.',
      DIFFICULTY_TEXT.maze[difficulty],
      'Every maze has exactly one way through.',
    ],
    drawPuzzle(page, area, { bold }, index) {
      const maze = puzzles[index]!;
      const box = topSquare({ ...area, y: area.y + LABEL_SPACE, height: area.height - LABEL_SPACE * 2 });
      const cell = box.width / maze.size;
      // At least this far from the corner, so the label stays inside the margin.
      const labelOffset = Math.max(cell / 2, 20);
      drawCentered(page, 'Start', box.x + labelOffset, box.y + box.height + 8, { font: bold, size: LABEL_SIZE });
      drawWalls(page, maze, box, 1.5, BLACK);
      drawCentered(page, 'End', box.x + box.width - labelOffset, box.y - 18, { font: bold, size: LABEL_SIZE });
    },
    /** The walls are gray, so the way through stands out. */
    drawSolution(page, square, _fonts, index) {
      const maze = puzzles[index]!;
      drawWalls(page, maze, square, MIN_LINE_POINTS, GRAY);
      drawPath(page, maze, square);
    },
  };
}

/** In points. */
export function mazeCellSize(settings: MazeSettings): number {
  const { width, height } = puzzleArea(settings);
  return Math.min(width, height - LABEL_SPACE * 2) / MAZE_SIZES[settings.difficulty];
}

/** All walls are one shape, which keeps the file small. */
function drawWalls(page: PDFPage, { size, rightWalls, bottomWalls }: Maze, box: Box, thickness: number, color: Color): void {
  const cell = box.width / size;
  const lines = [
    // The border has a gap above the first cell. The gap at the end comes from skipping its bottom wall.
    `M ${cell} 0 H ${box.width}`,
    `M 0 0 V ${box.height}`,
  ];
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const isEnd = row === size - 1 && column === size - 1;
      const right = (column + 1) * cell;
      const bottom = (row + 1) * cell;
      if (rightWalls[row]![column]) lines.push(`M ${right} ${row * cell} V ${bottom}`);
      if (bottomWalls[row]![column] && !isEnd) lines.push(`M ${column * cell} ${bottom} H ${right}`);
    }
  }
  page.drawSvgPath(lines.join(' '), {
    x: box.x, y: box.y + box.height, borderColor: color, borderWidth: thickness, borderLineCap: LineCapStyle.Projecting,
  });
}

function drawPath(page: PDFPage, { size, path }: Maze, box: Box): void {
  const cell = box.width / size;
  const points = path.map(({ row, column }) => `${(column + 0.5) * cell} ${(row + 0.5) * cell}`);
  const middle = cell / 2;
  // Starts and ends outside the maze, through the two gaps.
  const line = `M ${middle} 0 L ${points.join(' L ')} L ${box.width - middle} ${box.height}`;
  page.drawSvgPath(line, {
    x: box.x, y: box.y + box.height, borderColor: BLACK, borderWidth: Math.max(cell * 0.3, 1.5),
  });
}
