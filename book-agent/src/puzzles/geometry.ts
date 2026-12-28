export type Point = { x: number; y: number };
export type Rectangle = { left: number; top: number; right: number; bottom: number };

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function distanceToLine(point: Point, from: Point, to: Point): number {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const along = ((point.x - from.x) * dx + (point.y - from.y) * dy) / (dx * dx + dy * dy || 1);
  const position = Math.min(1, Math.max(0, along));
  return distance(point, { x: from.x + dx * position, y: from.y + dy * position });
}

export function distanceToRectangle(point: Point, { left, top, right, bottom }: Rectangle): number {
  return Math.hypot(Math.max(left - point.x, 0, point.x - right), Math.max(top - point.y, 0, point.y - bottom));
}

export function rectanglesOverlap(a: Rectangle, b: Rectangle): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

export function linesCross(a: Point, b: Point, c: Point, d: Point): boolean {
  const side = (from: Point, to: Point, point: Point) =>
    Math.sign((to.x - from.x) * (point.y - from.y) - (to.y - from.y) * (point.x - from.x));
  return side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);
}

export function lineTouchesRectangle(from: Point, to: Point, rectangle: Rectangle): boolean {
  if (distanceToRectangle(from, rectangle) === 0 || distanceToRectangle(to, rectangle) === 0) return true;
  const { left, top, right, bottom } = rectangle;
  return linesCross(from, to, { x: left, y: top }, { x: right, y: bottom })
    || linesCross(from, to, { x: left, y: bottom }, { x: right, y: top });
}

export function isInside(point: Point, polygon: readonly Point[]): boolean {
  let inside = false;
  for (const [a, b] of sidesOf(polygon)) {
    if (a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** The lines of a closed shape, including the one from the last point to the first. */
export function sidesOf(polygon: readonly Point[]): [Point, Point][] {
  return polygon.map((point, index) => [point, polygon[(index + 1) % polygon.length]!]);
}
