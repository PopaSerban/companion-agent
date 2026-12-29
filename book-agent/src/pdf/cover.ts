import { cmyk, LineCapStyle, type Color, type PDFDocument, type PDFImage, type PDFPage } from '@cantoo/pdf-lib';
import type { ColoringSettings, CoverText, PrintSettings } from '../book.ts';
import {
  BARCODE_AREA, BLEED, COVER_SAFE_MARGIN, coverSize, inches, MIN_FONT_POINTS, MIN_PAGES_FOR_SPINE_TEXT,
  SPINE_TEXT_CLEARANCE, spineWidth, TRIM_SIZES,
} from '../kdp/rules.ts';
import { facingDrawingCount } from './layout.ts';
import { animalOutlines } from '../puzzles/connect-dots.ts';
import { DOT_UNITS } from '../puzzles/dot-levels.ts';
import { createMaze, type Maze } from '../puzzles/maze.ts';
import { createRandom, pick } from '../random.ts';
import {
  addPage, createDocument, drawCentered, drawDownwards, drawInMiddle, drawParagraph, fitTextSize, WHITE, type Box, type Fonts,
} from './canvas.ts';
import { isLargePrint } from './sizes.ts';
import { drawLineArt, type LineArt } from './line-art.ts';
import { choosePalette, type PaletteName } from './palettes.ts';
import { fillWithPhoto } from './photo.ts';

type CoverSettings = PrintSettings | ColoringSettings;
type Palette = { background: Color; pattern: Color; accent: Color };
/** How the cover looks. */
export type CoverDesign = {
  /** Without a name, the seed of the book picks one. */
  palette?: PaletteName | undefined;
  /** A JPEG file that fills the front. JPEG has no see-through parts, which KDP does not accept. */
  picture?: Uint8Array | undefined;
  /** A drawing from the inside, shown on white paper. */
  drawing?: LineArt | undefined;
};

const SAFE_MARGIN = inches(COVER_SAFE_MARGIN + 0.15);
const PATTERN_CELL = 36;
const ANIMAL_CELL = 96;

/** Back cover, spine and front cover on one page, sized from the real interior page count. */
export async function drawCover(
  settings: CoverSettings, plan: CoverText, pageCount: number, design: CoverDesign = {},
): Promise<Uint8Array> {
  const { document, fonts } = await createDocument();
  const page = addPage(document, coverSize(settings.trim, pageCount, settings.paper));
  const inks = choosePalette(design.palette, settings.seed);
  const palette = { background: cmyk(...inks.background), pattern: cmyk(...inks.pattern), accent: cmyk(...inks.accent) };
  const trim = TRIM_SIZES[settings.trim];
  const spine = inches(spineWidth(pageCount, settings.paper));
  const panel = { y: inches(BLEED), width: inches(trim.width), height: inches(trim.height) };
  const back = { ...panel, x: inches(BLEED) };
  const front = { ...panel, x: back.x + back.width + spine };

  page.drawRectangle({ x: 0, y: 0, width: page.getWidth(), height: page.getHeight(), color: palette.background });
  if (design.picture) {
    const picture = await embedJpeg(document, design.picture);
    fillWithPhoto(page, picture, { x: front.x, y: 0, width: page.getWidth() - front.x, height: page.getHeight() });
  } else if (settings.kind !== 'coloring') drawPattern(page, inset(front, inches(COVER_SAFE_MARGIN)), fonts, palette, settings);
  drawFront(page, inset(front, SAFE_MARGIN), fonts, palette, settings, plan, design);
  drawBack(page, inset(back, SAFE_MARGIN), fonts, plan);
  if (pageCount >= MIN_PAGES_FOR_SPINE_TEXT) {
    drawSpine(page, { ...panel, x: back.x + back.width, width: spine }, fonts, settings, plan);
  }
  return document.save();
}

async function embedJpeg(document: PDFDocument, file: Uint8Array): Promise<PDFImage> {
  if (file[0] !== 0xff || file[1] !== 0xd8) throw new Error('The cover picture must be a JPEG file.');
  return document.embedJpg(file);
}

function drawFront(
  page: PDFPage, area: Box, { bold, regular }: Fonts, palette: Palette, settings: CoverSettings, plan: CoverText,
  { picture, drawing }: CoverDesign,
): void {
  // A picture or drawing gets most of the cover, so the title moves to the top.
  const hasArt = picture !== undefined || drawing !== undefined;
  const panel = hasArt
    ? { ...area, y: area.y + area.height * 0.68, height: area.height * 0.32 }
    : { ...area, y: area.y + area.height * 0.36, height: area.height * 0.5 };
  if (drawing && !picture) {
    const paper = { ...area, y: area.y + area.height * 0.17, height: area.height * 0.48 };
    page.drawRectangle({ ...paper, color: WHITE });
    drawLineArt(page, drawing, inset(paper, 14));
  }
  page.drawRectangle({ ...panel, color: palette.background, borderColor: palette.accent, borderWidth: 4 });

  const text = inset(panel, 24);
  const titleBox = plan.subtitle ? { ...text, y: text.y + text.height * 0.4, height: text.height * 0.6 } : text;
  const titleSize = fitTextSize(plan.title, bold, titleBox, 64, 14);
  drawInMiddle(page, plan.title, titleBox, { font: bold, size: titleSize, color: WHITE });
  if (plan.subtitle) {
    const subtitleBox = { ...text, height: text.height * 0.34 };
    const subtitleSize = fitTextSize(plan.subtitle, regular, subtitleBox, 24, 9);
    drawParagraph(page, plan.subtitle, subtitleBox, { font: regular, size: subtitleSize, color: palette.accent });
  }

  const badge = {
    x: area.x + area.width * 0.2, y: area.y + area.height * (hasArt ? 0.07 : 0.17), width: area.width * 0.6, height: 54,
  };
  page.drawRectangle({ ...badge, color: palette.accent });
  const badgeText = describeContents(settings);
  const badgeSize = fitTextSize(badgeText, bold, { ...inset(badge, 8), height: 38 }, 24, 10);
  drawCentered(page, badgeText, badge.x + badge.width / 2, badge.y + badge.height / 2 - badgeSize * 0.35, {
    font: bold, size: badgeSize, color: palette.background,
  });

  const authorStrip = { x: area.x + area.width * 0.2, y: area.y, width: area.width * 0.6, height: 40 };
  page.drawRectangle({ ...authorStrip, color: palette.background });
  const authorSize = fitTextSize(settings.author, regular, inset(authorStrip, 4), 18, 7);
  drawInMiddle(page, settings.author, inset(authorStrip, 4), { font: regular, size: authorSize, color: WHITE });
}

function describeContents(settings: CoverSettings): string {
  const drawings = settings.kind === 'coloring' ? 0 : facingDrawingCount(settings);
  return drawings > 0 ? `${describePuzzles(settings)} and ${count(drawings, 'drawing')} to color` : describePuzzles(settings);
}

function describePuzzles(settings: CoverSettings): string {
  switch (settings.kind) {
    case 'coloring': return `${count(settings.drawings, 'drawing')} to color`;
    case 'maze': return count(settings.puzzles, 'maze');
    case 'connect-dots': return count(settings.puzzles, isLargePrint(settings) ? 'large-print picture' : 'picture');
    case 'cryptogram': return count(settings.puzzles, isLargePrint(settings) ? 'large-print cryptogram' : 'cryptogram');
    case 'crossword': return count(settings.puzzles, 'crossword');
    case 'hangman': return `${count(settings.puzzles * settings.wordsPerPuzzle, 'word')} to guess`;
    case 'word-scramble': return count(settings.puzzles, isLargePrint(settings) ? 'large-print scramble' : 'word scramble');
    default: return count(settings.puzzles, isLargePrint(settings) ? 'large-print puzzle' : 'puzzle');
  }
}

function count(amount: number, thing: string): string {
  return `${amount} ${thing}${amount === 1 ? '' : 's'}`;
}

function drawBack(page: PDFPage, area: Box, { bold, regular }: Fonts, plan: CoverText): void {
  const barcodeTop = area.y + inches(BARCODE_AREA.height) + 24;
  const text = { ...area, y: barcodeTop, height: area.y + area.height - barcodeTop - 40 };
  const headingSize = fitTextSize(plan.title, bold, { ...text, height: text.height * 0.3 }, 28, 14);
  const headingBottom = drawParagraph(page, plan.title, text, { font: bold, size: headingSize, color: WHITE });
  if (!plan.backCoverText) return;
  const body = { ...text, height: headingBottom - 20 - text.y };
  const bodySize = fitTextSize(plan.backCoverText, regular, body, 20, 10);
  drawParagraph(page, plan.backCoverText, body, { font: regular, size: bodySize, color: WHITE });
}

function drawSpine(page: PDFPage, spine: Box, { bold }: Fonts, settings: CoverSettings, plan: CoverText): void {
  const text = `${plan.title}   ·   ${settings.author}`;
  const availableLength = spine.height - SAFE_MARGIN * 2;
  // Letters are about one em tall, so the size itself must fit between the clearances.
  const maxSize = Math.floor(Math.min(spine.width - inches(SPINE_TEXT_CLEARANCE) * 2, 24));
  if (maxSize < MIN_FONT_POINTS) return;
  let size = maxSize;
  while (size > MIN_FONT_POINTS && bold.widthOfTextAtSize(text, size) > availableLength) size--;
  const width = bold.widthOfTextAtSize(text, size);
  if (width > availableLength) return;
  const top = spine.y + spine.height / 2 + width / 2;
  // A letter reaches further above the baseline than below it, by about half the size.
  drawDownwards(page, text, spine.x + spine.width / 2 - size * 0.25, top, { font: bold, size, color: WHITE });
}

/** Shows the kind of puzzle. Stays inside the safe area, because KDP rejects covers with letters cut at the edge. */
function drawPattern(page: PDFPage, area: Box, { bold }: Fonts, { pattern }: Palette, { kind, seed }: PrintSettings): void {
  if (kind === 'maze') {
    const size = Math.ceil(Math.max(area.width, area.height) / PATTERN_CELL);
    drawMazePattern(page, area, createMaze({ size, seed }), pattern);
    return;
  }
  if (kind === 'connect-dots') {
    drawAnimalPattern(page, area, seed, pattern);
    return;
  }
  const random = createRandom(seed);
  const characters = [...(kind === 'sudoku' || kind === 'number-search' ? '123456789' : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ')];
  const columns = Math.floor(area.width / PATTERN_CELL);
  const rows = Math.floor(area.height / PATTERN_CELL);
  const [width, height] = [area.width / columns, area.height / rows];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      if (kind === 'crossword') {
        // Two crossing sets of empty lines leave a woven grid of boxes.
        if (row % 2 === 1 && column % 2 === 1) continue;
        page.drawRectangle({
          x: area.x + column * width, y: area.y + row * height, width, height, borderColor: pattern, borderWidth: 1.5,
        });
      }
      const x = area.x + (area.width / columns) * (column + 0.5);
      const y = area.y + (area.height / rows) * (row + 0.5);
      drawCentered(page, pick(characters, random), x, y - 8, { font: bold, size: 22, color: pattern });
    }
  }
}

/** Fills the area with the top left part of a larger maze. */
function drawMazePattern(page: PDFPage, area: Box, { rightWalls, bottomWalls }: Maze, color: Color): void {
  const columns = Math.floor(area.width / PATTERN_CELL);
  const rows = Math.floor(area.height / PATTERN_CELL);
  const [width, height] = [area.width / columns, area.height / rows];
  const walls = [`M 0 0 H ${area.width} V ${area.height} H 0 Z`];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const [right, bottom] = [(column + 1) * width, (row + 1) * height];
      if (rightWalls[row]![column]) walls.push(`M ${right} ${row * height} V ${bottom}`);
      if (bottomWalls[row]![column]) walls.push(`M ${column * width} ${bottom} H ${right}`);
    }
  }
  page.drawSvgPath(walls.join(' '), {
    x: area.x, y: area.y + area.height, borderColor: color, borderWidth: 4, borderLineCap: LineCapStyle.Projecting,
  });
}

function drawAnimalPattern(page: PDFPage, area: Box, seed: number, color: Color): void {
  const columns = Math.round(area.width / ANIMAL_CELL);
  const rows = Math.round(area.height / ANIMAL_CELL);
  const [width, height] = [area.width / columns, area.height / rows];
  const scale = (Math.min(width, height) * 0.82) / DOT_UNITS;
  animalOutlines(columns * rows, seed).forEach((outline, index) => {
    const at = { x: (index % columns) * width, y: Math.floor(index / columns) * height };
    page.drawSvgPath(`M ${outline.map(({ x, y }) => `${x * scale} ${y * scale}`).join(' L ')} Z`, {
      x: area.x + at.x + (width - DOT_UNITS * scale) / 2,
      y: area.y + area.height - at.y - (height - DOT_UNITS * scale) / 2,
      borderColor: color, borderWidth: 4,
    });
  });
}

function inset(box: Box, amount: number): Box {
  return { x: box.x + amount, y: box.y + amount, width: box.width - amount * 2, height: box.height - amount * 2 };
}
