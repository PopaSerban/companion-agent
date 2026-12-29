import type { Rectangle } from '../kdp/rules.ts';
import type { CoverMotif } from './content.ts';

type Point = { x: number; y: number };
const at = (x: number, y: number) => `${round(x)} ${round(y)}`;
const round = (value: number) => Math.round(value * 100) / 100;

const polygon = (points: readonly Point[]) => `M ${points.map(({ x, y }) => at(x, y)).join(' L ')} Z`;

export function circlePath(x: number, y: number, radius: number): string {
  const arc = `A ${at(radius, radius)} 0 1 1`;
  return `M ${at(x - radius, y)} ${arc} ${at(x + radius, y)} ${arc} ${at(x - radius, y)} Z`;
}

export function roundedPath({ x, y, width, height }: Rectangle, radius: number): string {
  const [right, bottom] = [x + width, y + height];
  const arc = `A ${at(radius, radius)} 0 0 1`;
  return `M ${at(x + radius, y)} L ${at(right - radius, y)} ${arc} ${at(right, y + radius)} L ${at(right, bottom - radius)} ${arc} ` +
    `${at(right - radius, bottom)} L ${at(x + radius, bottom)} ${arc} ${at(x, bottom - radius)} L ${at(x, y + radius)} ${arc} ${at(x + radius, y)} Z`;
}

/** A line with round ends. */
export function capsulePath(from: Point, to: Point, radius: number): string {
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const side = { x: Math.sin(angle) * radius, y: -Math.cos(angle) * radius };
  const arc = `A ${at(radius, radius)} 0 0 1`;
  return `M ${at(from.x + side.x, from.y + side.y)} L ${at(to.x + side.x, to.y + side.y)} ${arc} ${at(to.x - side.x, to.y - side.y)} ` +
    `L ${at(from.x - side.x, from.y - side.y)} ${arc} ${at(from.x + side.x, from.y + side.y)} Z`;
}

/** The outline of a shape whose points go from 0 to 1. */
export function outlinePath(outline: readonly Point[], { x, y, width, height }: Rectangle): string {
  return polygon(outline.map((point) => ({ x: x + point.x * width, y: y + point.y * height })));
}

export function rotatedBoxPath({ x, y, width, height }: Rectangle, degrees: number): string {
  const middle = { x: x + width / 2, y: y + height / 2 };
  const angle = (degrees * Math.PI) / 180;
  return polygon([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sideX, sideY]) => {
    const [dx, dy] = [(sideX! * width) / 2, (sideY! * height) / 2];
    return { x: middle.x + dx * Math.cos(angle) - dy * Math.sin(angle), y: middle.y + dx * Math.sin(angle) + dy * Math.cos(angle) };
  }));
}

function starPath(x: number, y: number, radius: number): string {
  return polygon(Array.from({ length: 10 }, (_, index) => {
    const length = index % 2 === 0 ? radius : radius * 0.45;
    const angle = (index * Math.PI) / 5;
    return { x: x + length * Math.sin(angle), y: y - length * Math.cos(angle) };
  }));
}

function heartPath(x: number, y: number, radius: number): string {
  const point = (dx: number, dy: number) => at(x + dx * radius, y + dy * radius);
  return `M ${point(0, 0.9)} C ${point(-1.5, -0.1)} ${point(-0.8, -1.2)} ${point(0, -0.45)} C ${point(0.8, -1.2)} ${point(1.5, -0.1)} ${point(0, 0.9)} Z`;
}

function flowerPath(x: number, y: number, radius: number): string {
  return Array.from({ length: 5 }, (_, index) => {
    const angle = (index * 2 * Math.PI) / 5;
    return circlePath(x + Math.sin(angle) * radius * 0.55, y - Math.cos(angle) * radius * 0.55, radius * 0.42);
  }).join(' ');
}

const diamondPath = (x: number, y: number, radius: number) =>
  polygon([{ x, y: y - radius }, { x: x + radius * 0.7, y }, { x, y: y + radius }, { x: x - radius * 0.7, y }]);

const MOTIFS: Record<Exclude<CoverMotif, 'stripes'>, (x: number, y: number, radius: number) => string> = {
  hearts: heartPath, stars: starPath, flowers: flowerPath, dots: (x, y, radius) => circlePath(x, y, radius * 0.7), diamonds: diamondPath,
};
const CELL = 40;
const RADIUS = 11;

/** Fills the area with one motif in shifted rows, as a single path. */
export function patternPath(motif: CoverMotif, { x, y, width, height }: Rectangle): string {
  if (motif === 'stripes') {
    const stripes = Math.floor(width / CELL);
    return Array.from({ length: stripes }, (_, index) =>
      outlinePath([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], { x: x + index * CELL, y, width: CELL / 2, height })).join(' ');
  }
  const [columns, rows] = [Math.ceil(width / CELL), Math.ceil((height / CELL) * 1.25)];
  return Array.from({ length: rows }, (_, row) => Array.from({ length: columns }, (__, column) =>
    MOTIFS[motif](x + (column + (row % 2 ? 0.75 : 0.25)) * CELL, y + (row + 0.5) * CELL * 0.8, row % 2 ? RADIUS : RADIUS * 0.75))).flat().join(' ');
}
