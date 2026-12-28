export const SHAPES = ['circle', 'heart', 'star', 'tree', 'diamond'] as const;
export type Shape = (typeof SHAPES)[number];

/** From 0 to 1, counted from the top left corner. */
type Point = { x: number; y: number };

/** The part of a cell that must lie inside the outline, so that no letter touches it. */
const LETTER_ROOM = 0.8;
const CURVE_POINTS = 120;
/** Measured: with these two limits, every list in our trials found a place in every shape. */
const CELLS_PER_WORD = 11;
const LINES_FOR_LONGEST_WORD = 8;

/** One outline decides both where letters may go and what is printed around them. */
const OUTLINES: Record<Shape, Point[]> = {
  circle: curve((angle) => ({ x: Math.cos(angle), y: Math.sin(angle) })),
  heart: curve((angle) => ({
    x: 16 * Math.sin(angle) ** 3,
    y: -(13 * Math.cos(angle) - 5 * Math.cos(2 * angle) - 2 * Math.cos(3 * angle) - Math.cos(4 * angle)),
  })),
  star: fillSquare(Array.from({ length: 10 }, (_, index) => {
    const radius = index % 2 === 0 ? 1 : 0.58;
    const angle = (index * Math.PI) / 5;
    return { x: radius * Math.sin(angle), y: -radius * Math.cos(angle) };
  })),
  tree: mirror([[0.5, 0], [0.76, 0.3], [0.66, 0.3], [0.9, 0.6], [0.78, 0.6], [1, 0.88], [0.62, 0.88], [0.62, 1]]),
  diamond: mirror([[0.5, 0], [1, 0.5], [0.5, 1]]),
};

export function shapeOutline(shape: Shape): readonly Point[] {
  return OUTLINES[shape];
}

/** For each row, which cells have room for a letter. */
export function shapeCells(shape: Shape, size: number): boolean[][] {
  const outline = OUTLINES[shape];
  const steps = [-0.5, 0, 0.5].map((step) => 0.5 + step * LETTER_ROOM);
  const hasRoom = (row: number, column: number) =>
    steps.every((y) => steps.every((x) => isInside(outline, { x: (column + x) / size, y: (row + y) / size })));
  return Array.from({ length: size }, (_, row) =>
    // Every shape is symmetric. Looking only at the left half keeps rounding from making the halves differ.
    Array.from({ length: size }, (_, column) => hasRoom(row, Math.min(column, size - 1 - column))));
}

/** How many words a shape has room for. */
export function wordsThatFit(shape: Shape, size: number): number {
  return Math.floor(shapeCells(shape, size).flat().filter(Boolean).length / CELLS_PER_WORD);
}

/** Only a few rows are as long as the shape is wide, so the longest word must fit in several rows and columns. */
export function longestWordThatFits(shape: Shape, size: number): number {
  const rows = shapeCells(shape, size);
  const columns = rows.map((_, column) => rows.map((cells) => cells[column]!));
  const lengths = [...rows, ...columns].map(longestRun).sort((a, b) => b - a);
  return lengths[LINES_FOR_LONGEST_WORD - 1]!;
}

function longestRun(cells: readonly boolean[]): number {
  return Math.max(...cells.map((_, start) => {
    const end = cells.indexOf(false, start);
    return (end === -1 ? cells.length : end) - start;
  }));
}

/** Counts how often a line to the right crosses the outline. An odd number means inside. */
function isInside(outline: readonly Point[], { x, y }: Point): boolean {
  let inside = false;
  outline.forEach((from, index) => {
    const to = outline[(index + 1) % outline.length]!;
    if (from.y > y === to.y > y) return;
    if (x < from.x + ((y - from.y) / (to.y - from.y)) * (to.x - from.x)) inside = !inside;
  });
  return inside;
}

function curve(pointAt: (angle: number) => Point): Point[] {
  return fillSquare(Array.from({ length: CURVE_POINTS }, (_, index) => pointAt((index / CURVE_POINTS) * 2 * Math.PI)));
}

/** Stretches the points until they touch all four sides. */
function fillSquare(points: readonly Point[]): Point[] {
  const stretch = (values: number[]) => {
    const min = Math.min(...values);
    const length = Math.max(...values) - min;
    return values.map((value) => (value - min) / length);
  };
  const xs = stretch(points.map(({ x }) => x));
  const ys = stretch(points.map(({ y }) => y));
  return xs.map((x, index) => ({ x, y: ys[index]! }));
}

/** Adds the left half to the right half of an outline. */
function mirror(rightHalf: readonly [number, number][]): Point[] {
  const right = rightHalf.map(([x, y]) => ({ x, y }));
  const left = right.filter(({ x }) => x !== 0.5).reverse().map(({ x, y }) => ({ x: 1 - x, y }));
  return [...right, ...left];
}
