import { inches, type Rectangle } from '../kdp/rules.ts';
import { shapeOutline, type Shape as PuzzleShape } from '../puzzles/shapes.ts';
import { coverBoxes } from './boxes.ts';
import { COVER_COLORS, DARK, readableOn, WHITE } from './colors.ts';
import type {
  CoverBadge, CoverColors, CoverContent, CoverLayout, CoverPart, CoverPicture, CoverPuzzle, CoverTemplate,
} from './content.ts';
import { cleanText, fitText, placeText, type FittedText } from './fit-text.ts';
import type { Mark, MeasureText, Shape } from './marks.ts';
import { capsulePath, circlePath, outlinePath, patternPath, rotatedBoxPath, roundedPath } from './paths.ts';

const GAP = 12;
const CORNER = 14;
const LETTER_SIZE = 0.66;
const SMALLEST_LETTER = 9;
const MAX_BADGES = 3;
/** These leave the lower corners empty, so two badges go there and the puzzle gets their room. */
const SHAPES_WITH_CORNERS: readonly PuzzleShape[] = ['heart', 'diamond'];
const MAX_INSIDE_PAGES = 3;
const TILT = 5;
/** Inches. A picture 1200 dots wide is sharp enough at this size. */
const MAX_PAGE_HEIGHT = 4;

/** What every part of the cover needs. */
type Context<Font extends string> = {
  content: CoverContent<Font>; colors: CoverColors; measure: MeasureText<Font>; marks: Shape<Font>[]; leftOut: Set<CoverPart>;
};
type TextPart = Exclude<CoverPart, 'badges' | 'puzzle' | 'insidePages'>;

/** Draws nothing itself: it says where everything goes, for the screen and the PDF file alike. */
export function layOutCover<Font extends string>(
  template: CoverTemplate, content: CoverContent<Font>, measure: MeasureText<Font>,
): CoverLayout<Font> {
  const boxes = coverBoxes(content.trim, content.pages, content.paper);
  const { background, pattern, accent } = COVER_COLORS[0];
  const colors: CoverColors = { background, pattern, accent, words: COVER_COLORS[0].words, ...content.colors };
  const leftOut = new Set<CoverPart>();
  const marks: Mark<Font>[] = [];
  const layOut = (on: Mark['on'], draw: (context: Context<Font>) => void) => {
    const context: Context<Font> = { content, colors, measure, marks: [], leftOut };
    draw(context);
    marks.push(...context.marks.map((shape) => ({ ...shape, on })));
  };

  layOut('sheet', (context) => context.marks.push(
    { kind: 'box', ...boxes.sheet, fill: colors.background },
    { kind: 'path', path: patternPath(content.motif ?? 'hearts', boxes.sheet), fill: colors.pattern },
  ));
  layOut('front', (context) => layOutFront(context, template, boxes.frontArt, shrink(boxes.safeFront, inches(0.1))));
  layOut('back', (context) => layOutBack(context, boxes.safeBack, boxes.barcode));
  layOut('spine', (context) => {
    context.marks.push({ kind: 'box', ...boxes.spine, y: 0, height: boxes.sheet.height, fill: colors.accent });
    if (boxes.safeSpine) layOutSpine(context, boxes.safeSpine);
  });
  return { sheet: { width: boxes.sheet.width, height: boxes.sheet.height }, marks, leftOut: [...leftOut] };
}

function layOutFront<Font extends string>(context: Context<Font>, template: CoverTemplate, art: Rectangle, safe: Rectangle): void {
  const { content, colors, marks } = context;
  const { picture, puzzle, frontPage } = content;
  // On a card, a picture alone goes where the puzzle would be. Otherwise it is behind everything.
  const isBehind = picture !== undefined && (template === 'banner' || puzzle !== undefined || frontPage !== undefined);
  if (isBehind) marks.push({ kind: 'picture', name: picture.name, ...art });

  const surface = template === 'card' ? WHITE : template === 'frame' ? colors.background : colors.accent;
  if (template !== 'banner') {
    marks.push({ kind: 'path', path: roundedPath(safe, CORNER), fill: surface, stroke: colors.accent, lineWidth: 4 });
    if (template === 'frame') marks.push({ kind: 'path', path: roundedPath(shrink(safe, 8), CORNER - 5), stroke: colors.accent, lineWidth: 1 });
  }
  const area = template === 'banner' ? safe : shrink(safe, 18);
  const ink = readableOn(surface, template === 'banner' ? undefined : colors.accent);

  const badges = content.badges ?? [];
  const inCorners = puzzle?.shape !== undefined && SHAPES_WITH_CORNERS.includes(puzzle.shape);
  const hasDrawnTitle = isBehind && content.titleInPicture === true;
  const title = hasDrawnTitle ? undefined : fit(context, 'title', content.fonts.title, { width: area.width, height: area.height * (inCorners ? 0.19 : 0.25) }, [18, 90]);
  const subtitle = fit(context, 'subtitle', content.fonts.text, { width: area.width * 0.94, height: area.height * 0.09 }, [9, 20]);
  // Below a drawn title there is no safe place, so the subtitle moves down to the author.
  const headings = [title, hasDrawnTitle ? undefined : subtitle].filter((text) => text !== undefined);
  let top = area.y;
  if (headings.length > 0) {
    if (template === 'banner') {
      const height = heightOf(headings) + GAP * 2;
      top += inches(0.15);
      // From the spine to the edge of the sheet, so that no cut can show its ends.
      marks.push({ kind: 'box', x: art.x, y: top, width: art.width, height, fill: colors.accent });
      for (const y of [top + 5, top + height - 7]) marks.push({ kind: 'box', x: art.x, y, width: art.width, height: 2, fill: colors.pattern });
      top += GAP;
    }
    top = placeAll(context, headings, area, top, ink) + (template === 'banner' ? GAP : 0) + GAP / 2;
  }

  const author = fit(context, 'author', content.fonts.text, { width: area.width * 0.8, height: 26 }, [9, 18]);
  let bottom = area.y + area.height;
  const footer = [hasDrawnTitle ? subtitle : undefined, author].filter((text) => text !== undefined);
  if (footer.length > 0) {
    const widths = footer.flatMap(({ lines, font, size }) => lines.map((line) => context.measure(line, font, size)));
    const width = Math.min(Math.max(...widths) + 36, area.width);
    const height = heightOf(footer) + 10;
    const plate = { x: area.x + (area.width - width) / 2, y: bottom - height, width, height };
    if (template === 'banner') marks.push({ kind: 'path', path: roundedPath(plate, CORNER), fill: colors.accent });
    placeAll(context, footer, area, plate.y + 5, ink);
    bottom = plate.y - GAP;
  }
  const radius = Math.min(inches(0.5), area.width * 0.115);
  if (badges.length > 0 && !inCorners) {
    placeBadges(context, badges, area, bottom - radius, radius);
    bottom -= radius * 2 + GAP;
  }

  const hero = { ...area, y: top, height: bottom - top };
  if (puzzle) placePuzzle(context, puzzle, hero);
  else if (frontPage) placePicture(context, frontPage, hero);
  else if (picture && !isBehind) placePicture(context, picture, hero);
  // The back cover shows all of them.
  if (inCorners) badges.slice(0, 2).forEach((badge, index) => {
    const x = index === 0 ? area.x : area.x + area.width - radius * 2;
    placeBadges(context, [badge], { ...area, x, width: radius * 2 }, bottom - radius, radius);
  });
}

function layOutBack<Font extends string>(context: Context<Font>, safe: Rectangle, barcode: Rectangle): void {
  const { content, colors, marks } = context;
  const badges = content.badges ?? [];
  const pages = (content.insidePages ?? []).slice(0, MAX_INSIDE_PAGES);
  if (!cleanText(content.backText) && badges.length === 0 && pages.length === 0) return;

  const card = { ...safe, height: barcode.y - GAP - safe.y };
  marks.push({ kind: 'path', path: roundedPath(card, CORNER), fill: WHITE, stroke: colors.accent, lineWidth: 4 });
  const area = shrink(card, 18);
  const radius = Math.min(inches(0.45), area.width * 0.11);
  const badgeRoom = badges.length > 0 ? radius * 2 + GAP : 0;
  const text = fit(context, 'backText', content.fonts.text, {
    width: area.width, height: (area.height - badgeRoom) * (pages.length > 0 ? 0.5 : 1),
  }, [10, 17]);
  let top = area.y;
  if (text) {
    marks.push(...placeText(text, area, top, DARK, context.measure));
    top += text.height + GAP;
  }
  if (badges.length > 0) {
    placeBadges(context, badges, area, top + radius, radius);
    top += badgeRoom;
  }
  if (pages.length > 0) placeInsidePages(context, pages, { ...area, y: top, height: area.y + area.height - top });
}

function layOutSpine<Font extends string>({ content, colors, measure, marks }: Context<Font>, spine: Rectangle): void {
  const text = [content.title, content.author].map(cleanText).filter(Boolean).join('   ·   ');
  const font = content.fonts.text;
  for (let size = Math.min(24, Math.floor(spine.width)); text && size >= 7; size--) {
    const length = measure(text, font, size);
    if (length > spine.height) continue;
    // Letters reach further above their baseline than below it, by about half the size.
    const x = spine.x + spine.width / 2 - size * 0.25;
    marks.push({ kind: 'text', text, x, y: spine.y + (spine.height - length) / 2, size, font, fill: readableOn(colors.accent), angle: 90 });
    return;
  }
}

function fit<Font extends string>(
  { content, measure, leftOut }: Context<Font>, part: TextPart, font: Font, box: { width: number; height: number }, sizes: readonly [number, number],
): FittedText<Font> | undefined {
  const text = content[part]?.trim();
  if (!text) return undefined;
  const fitted = fitText(text, font, box, sizes, measure);
  if (!fitted) leftOut.add(part);
  return fitted;
}

const heightOf = (texts: readonly { height: number }[]) => texts.reduce((sum, { height }) => sum + height, 0) + (GAP / 2) * (texts.length - 1);

/** One below the other. Returns where they end. */
function placeAll<Font extends string>(
  { measure, marks }: Context<Font>, texts: readonly FittedText<Font>[], area: Rectangle, top: number, fill: string,
): number {
  for (const text of texts) {
    marks.push(...placeText(text, area, top, fill, measure));
    top += text.height + GAP / 2;
  }
  return top - GAP / 2;
}

function placeBadges<Font extends string>(
  { content, colors, measure, marks, leftOut }: Context<Font>, badges: readonly CoverBadge[], area: Rectangle, middle: number, radius: number,
): void {
  const shown = badges.slice(0, MAX_BADGES);
  const step = radius * 2 + GAP * 1.5;
  const ink = readableOn(colors.accent);
  shown.forEach(({ count, label }, index) => {
    const x = area.x + area.width / 2 + (index - (shown.length - 1) / 2) * step;
    const number = fitText(count, content.fonts.title, { width: radius * 1.5, height: radius * 0.85 }, [10, 40], measure);
    const name = fitText(label, content.fonts.text, { width: radius * 1.6, height: radius * 0.75 }, [7, 13], measure);
    if (!number || !name) {
      leftOut.add('badges');
      return;
    }
    marks.push({ kind: 'path', path: circlePath(x, middle, radius), fill: colors.accent, stroke: WHITE, lineWidth: 2 });
    const top = middle - (number.height + name.height) / 2;
    const box = { x: x - radius, width: radius * 2 };
    marks.push(...placeText(number, box, top, ink, measure), ...placeText(name, box, top + number.height, ink, measure));
  });
}

/** A solved word search as large as the space allows. The paper has the form of the puzzle. */
function placePuzzle<Font extends string>(
  { content, colors, measure, marks, leftOut }: Context<Font>, { rows, shape, found }: CoverPuzzle, area: Rectangle,
): void {
  const side = Math.min(area.width, area.height);
  const border = shape ? (side / rows.length) * 0.4 : 12;
  const cell = (side - border * 2) / rows.length;
  const size = cell * LETTER_SIZE;
  if (size < SMALLEST_LETTER) {
    leftOut.add('puzzle');
    return;
  }
  const paper = { x: area.x + (area.width - side) / 2, y: area.y + (area.height - side) / 2, width: side, height: side };
  const grid = shrink(paper, border);
  const middle = ({ row, column }: { row: number; column: number }) => ({ x: grid.x + (column + 0.5) * cell, y: grid.y + (row + 0.5) * cell });
  marks.push({ kind: 'path', path: shape ? outlinePath(shapeOutline(shape), paper) : roundedPath(paper, CORNER), fill: WHITE, stroke: colors.accent, lineWidth: 3 });
  found.forEach(({ start, end }, index) =>
    marks.push({ kind: 'path', path: capsulePath(middle(start), middle(end), cell * 0.42), fill: colors.words[index % colors.words.length]! }));
  rows.forEach((letters, row) => [...letters].forEach((text, column) => {
    if (text === ' ') return;
    const { x, y } = middle({ row, column });
    const font = content.fonts.text;
    marks.push({ kind: 'text', text, x: x - measure(text, font, size) / 2, y: y + size * 0.35, size, font, fill: DARK });
  }));
}

function placePicture<Font extends string>({ colors, marks }: Context<Font>, { name, width, height }: CoverPicture, area: Rectangle): void {
  const scale = Math.min(area.width / width, area.height / height);
  const box = {
    x: area.x + (area.width - width * scale) / 2, y: area.y + (area.height - height * scale) / 2, width: width * scale, height: height * scale,
  };
  marks.push({ kind: 'picture', name, ...box }, { kind: 'box', ...box, stroke: colors.accent, lineWidth: 2 });
}

/** Like prints that lie side by side on a table. */
function placeInsidePages<Font extends string>({ colors, marks, leftOut }: Context<Font>, pages: readonly CoverPicture[], area: Rectangle): void {
  const angle = (TILT * Math.PI) / 180;
  // A tilted page needs more room than a straight one.
  const slot = area.width / pages.length;
  const heights = pages.map(({ width, height }) => {
    const ratio = width / height;
    return Math.min(area.height / (Math.cos(angle) + ratio * Math.sin(angle)), (slot - GAP / 2) / (ratio * Math.cos(angle) + Math.sin(angle)));
  });
  const height = Math.min(...heights, inches(MAX_PAGE_HEIGHT));
  if (height < inches(1)) {
    leftOut.add('insidePages');
    return;
  }
  const widths = pages.map((page) => (page.width / page.height) * height);
  const step = Math.min(slot, Math.max(...widths) + inches(0.4));
  pages.forEach(({ name }, index) => {
    const width = widths[index]!;
    const x = area.x + area.width / 2 + (index - (pages.length - 1) / 2) * step - width / 2;
    const box = { x, y: area.y + (area.height - height) / 2, width, height };
    const tilt = pages.length === 1 ? 0 : index % 2 === 0 ? -TILT : TILT;
    marks.push({ kind: 'picture', name, ...box, angle: tilt }, { kind: 'path', path: rotatedBoxPath(box, tilt), stroke: colors.accent, lineWidth: 1.5 });
  });
}

function shrink({ x, y, width, height }: Rectangle, by: number): Rectangle {
  return { x: x + by, y: y + by, width: width - by * 2, height: height - by * 2 };
}
