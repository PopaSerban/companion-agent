import type { PDFImage } from '@cantoo/pdf-lib';
import type { ColoringSettings, CoverStyle, CoverText, PrintSettings } from '../book.ts';
import { COVER_COLORS } from '../cover/colors.ts';
import type { CoverBadge, CoverPicture, CoverPuzzle, CoverPart } from '../cover/content.ts';
import { layOutCover } from '../cover/layout.ts';
import type { PuzzleKind } from '../puzzles/difficulty.ts';
import { styleOf } from '../style.ts';
import { createDocument } from './canvas.ts';
import { embedJpeg } from './photo.ts';
import { facingDrawingCount } from './layout.ts';
import { paintCover } from './paint-cover.ts';

type CoverSettings = PrintSettings | ColoringSettings;
/** JPEG files and the puzzle that a template can show. */
export type CoverArt = {
  picture?: Uint8Array | undefined;
  puzzle?: CoverPuzzle | undefined;
  /** A page of the book for the front, when there is no puzzle. */
  frontPage?: Uint8Array | undefined;
  /** Pages from inside the book, for the back. */
  insidePages?: readonly Uint8Array[] | undefined;
};

/** Every letter of a grid keeps its place, so text is set without kerning. */
export async function drawTemplateCover(
  settings: CoverSettings, { template, motif, colors }: CoverStyle, text: CoverText, pageCount: number, art: CoverArt,
): Promise<{ pdf: Uint8Array; leftOut: CoverPart[] }> {
  const { document, fonts } = await createDocument(styleOf(settings), { kerning: false });
  const embedded = { title: fonts.headingFor(text.title), text: fonts.bold };
  const images = new Map<string, PDFImage>();
  const embed = async (file: Uint8Array): Promise<CoverPicture> => {
    const image = await embedJpeg(document, file);
    const name = `picture-${images.size}`;
    images.set(name, image);
    return { name, width: image.width, height: image.height };
  };
  const picture = art.picture && (await embed(art.picture));
  const frontPage = art.frontPage && (await embed(art.frontPage));
  const insidePages: CoverPicture[] = [];
  for (const file of art.insidePages ?? []) insidePages.push(await embed(file));
  const { sheet, marks, leftOut } = layOutCover(template, {
    trim: settings.trim, paper: settings.paper, pages: pageCount,
    fonts: { title: 'title', text: 'text' },
    title: text.title, subtitle: text.subtitle, author: settings.author, backText: text.backCoverText,
    colors: COVER_COLORS.find(({ name }) => name === colors),
    motif, puzzle: art.puzzle, badges: coverBadges(settings), picture, frontPage, insidePages,
  }, (part, font: 'title' | 'text', size) => [...part].reduce((sum, letter) => sum + embedded[font].widthOfTextAtSize(letter, size), 0));
  paintCover(document, sheet, marks, embedded, images);
  return { pdf: await document.save(), leftOut };
}

const LABELS: Record<PuzzleKind, string> = {
  'word-search': 'Puzzles', 'number-search': 'Puzzles', sudoku: 'Sudokus', maze: 'Mazes', cryptogram: 'Cryptograms', crossword: 'Crosswords',
  'connect-dots': 'Pictures', 'word-scramble': 'Puzzles', 'missing-vowels': 'Puzzles', hangman: 'Puzzles',
};

/** What the book holds, in numbers that can be counted. */
function coverBadges(settings: CoverSettings): CoverBadge[] {
  if (settings.kind === 'coloring') return [{ count: String(settings.drawings), label: 'Drawings' }];
  const drawings = facingDrawingCount(settings);
  const words = settings.kind === 'word-search' || settings.kind === 'crossword' ? settings.puzzles * settings.wordsPerPuzzle : 0;
  return [
    { count: String(settings.puzzles), label: LABELS[settings.kind] },
    ...(drawings > 0 ? [{ count: String(drawings), label: 'Drawings to color' }] : []),
    ...(words > 0 ? [{ count: String(words), label: 'Words to find' }] : []),
  ];
}
