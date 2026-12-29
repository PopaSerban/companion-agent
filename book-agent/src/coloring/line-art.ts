import sharp, { type Region, type Sharp } from 'sharp';
import type { Size } from '../kdp/rules.ts';
import type { CleanDrawing, LineArt } from '../pdf/line-art.ts';

/** KDP asks for 300. Twice that keeps pure black and white lines smooth. */
export const PRINT_DPI = 600;

const INK_BELOW = 128;
/** Groups of dark dots smaller than this are dirt, not drawing. */
const SPECK_DOTS = 12;
const EDGE_DOTS = 2;
const MAX_GRAY_SHARE = 0.12;
const MAX_SOLID_SHARE = 0.04;
const SOLID_GRID = 64;
/** Two hundredths of an inch, about as wide as the frames that image models draw. */
const FRAME_DOTS = 12;
/** A line is part of a frame when it runs along nearly the whole side. The depth is a share of the width. */
const FRAME_SHARE = 0.9;
const DEEPEST_FRAME = 0.02;
/** A shape such as an animal touches the edge in a few places. A scene that was cut off touches it in many. */
const MIN_LINES_AT_CUT_EDGE = 8;

type Gray = Size & { dots: Uint8Array };

/**
 * Turns a drawing into pure black lines on white that fill the area as far as its shape allows.
 * Image models leave gray backgrounds, dirt and uneven margins. With `fill` the drawing covers the
 * whole area, and what sticks out is cut off.
 */
export async function cleanDrawing(file: Uint8Array, areaInches: Size, { fill = false } = {}): Promise<CleanDrawing> {
  const drawing = await readGray(sharp(file).flatten({ background: 'white' }));
  removeSpecks(drawing);
  const ink = findInk(drawing);
  if (!ink) throw new Error('The drawing is empty.');

  const { data, info } = await sharp(drawing.dots, { raw: { width: drawing.width, height: drawing.height, channels: 1 } })
    .extract(fill ? findScene(drawing, ink) : ink)
    .resize({
      width: Math.floor(areaInches.width * PRINT_DPI),
      height: Math.floor(areaInches.height * PRINT_DPI),
      fit: fill ? 'cover' : 'inside',
      kernel: 'cubic',
    })
    // Enlarged while still gray, then cut to black and white: that gives smooth edges.
    .threshold(INK_BELOW)
    .toColourspace('b-w')
    .raw()
    .toBuffer({ resolveWithObject: true });
  const page = { width: info.width, height: info.height, dots: data };
  if (!fill && stopsAtItsEdges(page)) drawFrame(page);
  return { art: packBits(page), problems: await findProblems(drawing, ink, fill) };
}

/** The part of a full page that is inside the white margin or thin frame that image models like to add. */
function findScene(drawing: Gray, ink: Region): Region {
  const { width, height, dots } = drawing;
  const { left, top, ...size } = hasWhiteMargin(drawing, ink) ? ink : { left: 0, top: 0, width, height };
  const isInk = (column: number, row: number) => dots[(top + row) * width + left + column]! < INK_BELOW;
  const isLine = (length: number, isInkAt: (along: number) => boolean) => {
    let dark = 0;
    for (let along = 0; along < length; along++) if (isInkAt(along)) dark++;
    return dark > length * FRAME_SHARE;
  };
  const thickness = (length: number, isInkAt: (along: number, depth: number) => boolean) => {
    let depth = 0;
    while (depth < size.width * DEEPEST_FRAME && isLine(length, (along) => isInkAt(along, depth))) depth++;
    // The soft edge of the line goes too.
    return depth && depth + 2;
  };
  const frame = {
    left: thickness(size.height, (row, depth) => isInk(depth, row)),
    right: thickness(size.height, (row, depth) => isInk(size.width - 1 - depth, row)),
    top: thickness(size.width, (column, depth) => isInk(column, depth)),
    bottom: thickness(size.width, (column, depth) => isInk(column, size.height - 1 - depth)),
  };
  return {
    left: left + frame.left, top: top + frame.top,
    width: size.width - frame.left - frame.right, height: size.height - frame.top - frame.bottom,
  };
}

/** A white border on all four sides, which a drawing that fills its page should not have. */
function hasWhiteMargin({ width, height }: Gray, ink: Region): boolean {
  return ink.left > EDGE_DOTS && ink.top > EDGE_DOTS &&
    ink.left + ink.width < width - EDGE_DOTS && ink.top + ink.height < height - EDGE_DOTS;
}

/** What makes a drawing hard to color or print. It may reach its edges. */
export async function findDrawingProblems(file: Uint8Array): Promise<string[]> {
  const drawing = await readGray(sharp(file).flatten({ background: 'white' }));
  const ink = findInk(drawing);
  return ink ? findProblems(drawing, ink, true) : ['it is empty'];
}

async function readGray(image: Sharp): Promise<Gray> {
  const { data, info } = await image.greyscale().toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, dots: data };
}

/** Paints small separate groups of dark dots white. */
function removeSpecks({ width, height, dots }: Gray): void {
  const seen = new Uint8Array(dots.length);
  for (let start = 0; start < dots.length; start++) {
    if (seen[start] || dots[start]! >= INK_BELOW) continue;
    const group = [start];
    seen[start] = 1;
    for (let next = 0; next < group.length; next++) {
      const dot = group[next]!;
      const column = dot % width;
      const around = [
        column > 0 ? dot - 1 : -1, column < width - 1 ? dot + 1 : -1, dot - width, dot + width < width * height ? dot + width : -1,
      ];
      for (const other of around) {
        if (other < 0 || seen[other] || dots[other]! >= INK_BELOW) continue;
        seen[other] = 1;
        group.push(other);
      }
    }
    if (group.length < SPECK_DOTS) for (const dot of group) dots[dot] = 255;
  }
}

function findInk({ width, height, dots }: Gray): Region | undefined {
  let [left, right, top, bottom] = [width, -1, height, -1];
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      if (dots[row * width + column]! >= INK_BELOW) continue;
      left = Math.min(left, column);
      right = Math.max(right, column);
      top = Math.min(top, row);
      bottom = row;
    }
  }
  return right < 0 ? undefined : { left, top, width: right - left + 1, height: bottom - top + 1 };
}

/** What cleaning cannot repair. Such a drawing should be made again. */
async function findProblems({ width, height, dots }: Gray, ink: Region, mayTouchEdges: boolean): Promise<string[]> {
  const grayDots = dots.reduce((count, dot) => count + (dot > 60 && dot < 200 ? 1 : 0), 0);
  const cells = await readGray(
    sharp(dots, { raw: { width, height, channels: 1 } }).resize({ width: SOLID_GRID, height: SOLID_GRID, fit: 'fill' }),
  );
  const solidCells = cells.dots.reduce((count, dot) => count + (dot < 20 ? 1 : 0), 0);
  const isCut = !mayTouchEdges && (
    ink.left < EDGE_DOTS || ink.top < EDGE_DOTS ||
    ink.left + ink.width > width - EDGE_DOTS || ink.top + ink.height > height - EDGE_DOTS
  );
  return [
    ...(isCut ? ['the picture runs off its edge'] : []),
    ...(grayDots / dots.length > MAX_GRAY_SHARE ? ['it has gray shading'] : []),
    ...(solidCells / cells.dots.length > MAX_SOLID_SHARE ? ['it has large black areas'] : []),
  ];
}

/** Some scenes end in a straight cut without a frame, which looks like a printing mistake. */
function stopsAtItsEdges({ width, height, dots }: Gray): boolean {
  const isInk = (column: number, row: number) => dots[row * width + column]! < INK_BELOW;
  const edges = [
    countLines(height, (row, depth) => isInk(depth, row)),
    countLines(height, (row, depth) => isInk(width - 1 - depth, row)),
    countLines(width, (column, depth) => isInk(column, depth)),
    countLines(width, (column, depth) => isInk(column, height - 1 - depth)),
  ];
  return edges.filter((lines) => lines >= MIN_LINES_AT_CUT_EDGE).length >= 2;
}

/** How many separate lines reach the strip along one edge. */
function countLines(length: number, isInk: (along: number, depth: number) => boolean): number {
  let lines = 0;
  let wasInk = false;
  for (let along = 0; along < length; along++) {
    let hasInk = false;
    for (let depth = 0; depth < FRAME_DOTS && !hasInk; depth++) hasInk = isInk(along, depth);
    if (hasInk && !wasInk) lines++;
    wasInk = hasInk;
  }
  return lines;
}

function drawFrame({ width, height, dots }: Gray): void {
  for (let row = 0; row < height; row++) {
    if (row < FRAME_DOTS || row >= height - FRAME_DOTS) dots.fill(0, row * width, (row + 1) * width);
    dots.fill(0, row * width, row * width + FRAME_DOTS);
    dots.fill(0, (row + 1) * width - FRAME_DOTS, (row + 1) * width);
  }
}

function packBits({ width, height, dots }: Gray): LineArt {
  const rowBytes = Math.ceil(width / 8);
  const bits = new Uint8Array(rowBytes * height);
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      if (dots[row * width + column]! >= INK_BELOW) bits[row * rowBytes + (column >> 3)]! |= 0x80 >> (column & 7);
    }
  }
  return { width, height, bits };
}
