import { createRandom, pick, shuffle, type Random } from '../random.ts';
import type { Difficulty } from './difficulty.ts';
import { DOT_LEVELS, DOT_UNITS } from './dot-levels.ts';
import {
  distance, distanceToLine, distanceToRectangle, isInside, linesCross, lineTouchesRectangle, rectanglesOverlap, sidesOf,
  type Point, type Rectangle,
} from './geometry.ts';
import pictureData from './pictures.json' with { type: 'json' };

/** A part inside the outline that is printed from the start, such as an eye. */
export type Detail = { points: Point[]; filled: boolean };
export type NumberedDot = Point & { /** The middle of its number. */ label: Point };
/** All positions are in units: the picture is a square of DOT_UNITS, counted from its top left corner. */
export type ConnectDots = {
  name: string;
  /** In the order of their numbers. The last one is joined to the first. */
  dots: NumberedDot[];
  details: Detail[];
  numberSize: number;
};
type Picture = { name: string; outline: Point[]; details: Detail[] };

export const DOT_RADIUS = 4.5;
/** Parts of the font size: the room for two digits, and the height of a digit. */
export const NUMBER_WIDTH = 1.33;
const NUMBER_HEIGHT = 0.72;
/** Room around the picture for the numbers of its outer dots. */
const PADDING = 60;
/** How far the finished lines may be from the drawn animal, or it is hard to recognize. */
const MAX_DEVIATION = 22;
const MIN_DOTS = 15;
const SAMPLE_STEP = 3;

const pictures: Picture[] = pictureData.map(({ name, outline, details }) => ({
  name, outline: toPoints(outline), details: details.map(({ points, filled }) => ({ points: toPoints(points), filled })),
}));
const solved = new Map<string, ConnectDots | undefined>();

/** Different animals in a random order. Each one may be mirrored and starts at another dot. */
export function createConnectDots({ difficulty, count, seed }: { difficulty: Difficulty; count: number; seed: number }): ConnectDots[] {
  const random = createRandom(seed);
  const chosen: ConnectDots[] = [];
  // Stops at the last animal it needs, so a preview of one page is fast.
  for (const picture of shuffle(pictures, random)) {
    if (chosen.length === count) break;
    const puzzle = solve(picture, difficulty);
    if (puzzle) chosen.push(puzzle);
  }
  if (chosen.length < count) throw new Error(`There are ${chosen.length} animals for this difficulty, not ${count}.`);
  return chosen.map((puzzle) => vary(puzzle, random));
}

/** The outlines of a few animals, for the cover. */
export function animalOutlines(count: number, seed: number): Point[][] {
  return shuffle(pictures, createRandom(seed)).slice(0, count).map(({ outline }) => outline);
}

/** The animals whose dots and numbers have enough room. Always the same ones for a difficulty. */
export function usablePictures(difficulty: Difficulty): ConnectDots[] {
  return pictures.flatMap((picture) => solve(picture, difficulty) ?? []);
}

function solve(picture: Picture, difficulty: Difficulty): ConnectDots | undefined {
  const key = `${difficulty} ${picture.name}`;
  if (!solved.has(key)) {
    const puzzle = placeDots(picture, difficulty, createRandom(picture.outline.length));
    solved.set(key, puzzle && findConnectDotsProblems(puzzle, picture.outline).length === 0 ? puzzle : undefined);
  }
  return solved.get(key);
}

/** Measures a finished puzzle, without using the code that made it. */
export function findConnectDotsProblems({ dots, details, numberSize }: ConnectDots, outline?: readonly Point[]): string[] {
  const problems = new Set<string>();
  if (dots.length < MIN_DOTS) problems.add(`it has only ${dots.length} dots`);
  if (dots.length > 99) problems.add('it has numbers of three digits');
  const boxes = dots.map(({ label }) => numberBox(label, numberSize));
  const lines = sidesOf(dots);
  dots.forEach((dot, index) => {
    const box = boxes[index]!;
    const number = index + 1;
    if (box.left < 0 || box.top < 0 || box.right > DOT_UNITS || box.bottom > DOT_UNITS) problems.add(`number ${number} is outside the picture`);
    dots.forEach((other, otherIndex) => {
      if (otherIndex === index) return;
      if (distance(dot, other) < DOT_RADIUS * 3) problems.add(`dots ${number} and ${otherIndex + 1} touch`);
      if (distanceToRectangle(other, box) <= distanceToRectangle(dot, box)) problems.add(`number ${number} seems to belong to dot ${otherIndex + 1}`);
      if (rectanglesOverlap(box, boxes[otherIndex]!)) problems.add(`numbers ${number} and ${otherIndex + 1} overlap`);
    });
    if (lines.some(([from, to]) => lineTouchesRectangle(from, to, box))) problems.add(`a line runs through number ${number}`);
    if (details.some((detail) => covers(detail, box))) problems.add(`number ${number} is on a part of the drawing`);
  });
  lines.forEach(([a, b], first) => {
    // Neighbors share a dot, so they always touch.
    const others = lines.slice(first + 2, first === 0 ? -1 : undefined);
    if (others.some(([c, d]) => linesCross(a, b, c, d))) problems.add('its lines cross');
  });
  if (outline && deviation(walkAlong(fitIn(outline)), dots) > MAX_DEVIATION) problems.add('it does not look like the animal');
  return [...problems];
}

/** Puts dots where the outline turns, then fills the long gaps. */
function placeDots({ name, outline, details }: Picture, difficulty: Difficulty, random: Random): ConnectDots | undefined {
  const { numberSize, maxDots } = DOT_LEVELS[difficulty];
  const path = walkAlong(fitIn(outline));
  const minGap = numberSize * 1.15;
  const chosen = [0, farthestFrom(path, path[0]!)];
  const finished = new Set<string>();
  const count = Math.min(maxDots, Math.floor((path.length * SAMPLE_STEP) / (minGap * 1.35)));
  while (chosen.length < count) {
    const next = nextDot(path, chosen, minGap, finished);
    if (next === undefined) break;
    chosen.push(next);
    chosen.sort((a, b) => a - b);
  }
  const dots = chosen.map((index) => path[index]!);
  const shown = details.map(({ points, filled }) => ({ points: points.map(toPage), filled }));
  const labels = placeNumbers(dots, shown, numberSize, random);
  return labels && { name, dots: dots.map((dot, index) => ({ ...dot, label: labels[index]! })), details: shown, numberSize };
}

/** The best place for one more dot: in the part that is furthest from the outline or that is the longest. */
function nextDot(path: readonly Point[], chosen: readonly number[], minGap: number, finished: Set<string>): number | undefined {
  const parts = chosen.map((from, index) => ({ from, to: chosen[index + 1] ?? path.length + chosen[0]! }))
    .filter(({ from, to }) => !finished.has(`${from} ${to}`))
    .map((part) => {
      const [start, end] = [path[part.from]!, path[part.to % path.length]!];
      const inner = Array.from({ length: part.to - part.from - 1 }, (_, index) => (part.from + index + 1) % path.length);
      const away = inner.map((index) => distanceToLine(path[index]!, start, end));
      const furthest = Math.max(0, ...away);
      const middle = (inner.length - 1) / 2;
      const value = (position: number) => away[position]! - Math.abs(position - middle) * SAMPLE_STEP * 0.1;
      return { ...part, inner, value, need: furthest + inner.length * SAMPLE_STEP * 0.12 };
    })
    .sort((a, b) => b.need - a.need);
  for (const { from, to, inner, value } of parts) {
    const free = inner.map((index, position) => ({ index, position }))
      .filter(({ index }) => chosen.every((other) => distance(path[index]!, path[other]!) >= minGap));
    if (free.length > 0) return free.reduce((best, option) => (value(option.position) > value(best.position) ? option : best)).index;
    finished.add(`${from} ${to}`);
  }
  return undefined;
}

type Option = { center: Point; box: Rectangle };

/** Gives every number a free place next to its dot, and moves the ones that are in each other's way. */
function placeNumbers(dots: readonly Point[], details: readonly Detail[], size: number, random: Random): Point[] | undefined {
  const lines = sidesOf(dots);
  const options = dots.map((dot) => {
    const around: Option[] = [0.18, 0.4, 0.65].flatMap((gap) => Array.from({ length: 24 }, (_, step) => {
      const angle = (step / 24) * Math.PI * 2;
      const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
      // As close as the box of the number allows in this direction.
      const reach = Math.min((size * NUMBER_WIDTH) / 2 / Math.abs(dx || 1e-9), (size * NUMBER_HEIGHT) / 2 / Math.abs(dy || 1e-9));
      const away = DOT_RADIUS + reach + size * gap;
      const center = { x: dot.x + dx * away, y: dot.y + dy * away };
      return { center, box: numberBox(center, size) };
    }));
    return around.filter(({ box }) =>
      box.left >= 0 && box.top >= 0 && box.right <= DOT_UNITS && box.bottom <= DOT_UNITS
      && dots.every((other) => other === dot || distanceToRectangle(other, box) > Math.max(distanceToRectangle(dot, box) * 1.15, DOT_RADIUS + 2))
      && !lines.some(([from, to]) => lineTouchesRectangle(from, to, box))
      && !details.some((detail) => covers(detail, box)));
  });
  if (options.some((some) => some.length === 0)) return undefined;

  const placed = options.map((some) => some[0]!);
  const clashes = (index: number, { box }: Option) =>
    placed.filter((other, otherIndex) => otherIndex !== index && rectanglesOverlap(box, other.box)).length;
  for (let round = 0; round < 2000; round++) {
    const inTheWay = placed.flatMap((option, index) => (clashes(index, option) > 0 ? [index] : []));
    if (inTheWay.length === 0) return placed.map(({ center }) => center);
    const index = pick(inTheWay, random);
    const counted = options[index]!.map((option) => ({ option, count: clashes(index, option) }));
    const fewest = Math.min(...counted.map(({ count }) => count));
    placed[index] = pick(counted.filter(({ count }) => count === fewest), random).option;
  }
  return undefined;
}

function vary(puzzle: ConnectDots, random: Random): ConnectDots {
  const mirrored = random() < 0.5;
  const flip = ({ x, y }: Point) => ({ x: mirrored ? DOT_UNITS - x : x, y });
  const start = Math.floor(random() * puzzle.dots.length);
  const dots = [...puzzle.dots.slice(start), ...puzzle.dots.slice(0, start)].map((dot) => ({ ...flip(dot), label: flip(dot.label) }));
  return { ...puzzle, dots, details: puzzle.details.map(({ points, filled }) => ({ points: points.map(flip), filled })) };
}

function numberBox({ x, y }: Point, size: number): Rectangle {
  const [width, height] = [size * NUMBER_WIDTH, size * NUMBER_HEIGHT];
  return { left: x - width / 2, top: y - height / 2, right: x + width / 2, bottom: y + height / 2 };
}

function covers({ points, filled }: Detail, box: Rectangle): boolean {
  const middle = { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 };
  return sidesOf(points).some(([from, to]) => lineTouchesRectangle(from, to, box)) || (filled && isInside(middle, points));
}

/** The furthest that the outline gets from the lines between the dots. */
function deviation(path: readonly Point[], dots: readonly Point[]): number {
  const lines = sidesOf(dots);
  return path.reduce((worst, point) => Math.max(worst, Math.min(...lines.map(([from, to]) => distanceToLine(point, from, to)))), 0);
}

/** Points at equal steps along a closed shape. */
function walkAlong(outline: readonly Point[]): Point[] {
  return sidesOf(outline).flatMap(([from, to]) => {
    const steps = Math.max(1, Math.round(distance(from, to) / SAMPLE_STEP));
    return Array.from({ length: steps }, (_, step) => ({
      x: from.x + ((to.x - from.x) * step) / steps, y: from.y + ((to.y - from.y) * step) / steps,
    }));
  });
}

function farthestFrom(path: readonly Point[], start: Point): number {
  return path.reduce((best, point, index) => (distance(point, start) > distance(path[best]!, start) ? index : best), 0);
}

function fitIn(outline: readonly Point[]): Point[] {
  return outline.map(toPage);
}

function toPage({ x, y }: Point): Point {
  const scale = (DOT_UNITS - PADDING * 2) / DOT_UNITS;
  return { x: PADDING + x * scale, y: PADDING + y * scale };
}

/** The file holds x and y in turns, which keeps it small. */
function toPoints(numbers: readonly number[]): Point[] {
  return Array.from({ length: numbers.length / 2 }, (_, index) => ({ x: numbers[index * 2]!, y: numbers[index * 2 + 1]! }));
}
