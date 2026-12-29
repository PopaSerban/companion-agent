import sharp from 'sharp';
import { z } from 'zod';
import { toFolderName } from '../gallery/paths.ts';
import { BOOK_SIZES, DPI, pixelsWithBleed } from './bookSizes.ts';
import { onOrOff, optionalText } from './formFields.ts';
import type { ImageOrder } from './imageModel.ts';
import type { PictureRecipe } from './singlePicture.ts';

const STYLES = {
  cartoon: 'A cheerful cartoon with bold outlines, simple rounded shapes and bright flat colors.',
  watercolor: 'A soft hand-painted watercolor with visible paper texture and gentle colors.',
  painted: 'A rich, detailed digital painting with dramatic light and depth.',
  vintage: 'A vintage poster with a few muted ink colors and slightly worn print texture.',
  minimal: 'A modern, minimal design: one strong shape or object, plenty of empty space, two or three colors.',
  photo: 'A realistic, well-lit photograph with a clear subject and a soft background.',
} as const;

export const COVER_FRONT = 'cover_front';
export const COVER_FRONT_CREDITS = 2;

export const CoverFrontForm = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().min(3).max(2000),
  size: z.enum(BOOK_SIZES),
  style: z.enum(Object.keys(STYLES) as [keyof typeof STYLES]),
  /** Off when the web app sets the title as real text. */
  drawTitle: onOrOff('true'),
  folderName: optionalText(60).transform((name) => name && toFolderName(name)),
});

export type CoverFrontRequest = z.output<typeof CoverFrontForm> & { imageUrls: string[] };

const MOST_PIXELS = 8_294_400;
const STEP = 16;

/** The nearest size that the model can draw. Only the 8.5 x 11 front ends up a little below print size. */
function modelPixels(size: CoverFrontRequest['size']) {
  const { width, height } = pixelsWithBleed(size);
  const fits = Math.min(1, Math.sqrt(MOST_PIXELS / (width * height)));
  const round = fits < 1 ? Math.floor : Math.ceil;
  return { width: round((width * fits) / STEP) * STEP, height: round((height * fits) / STEP) * STEP };
}

/** Says what should be there. Models tend to draw the things that a prompt forbids. */
function frontPrompt({ title, description, style, drawTitle, imageUrls }: CoverFrontRequest): string {
  const lines = [
    'The front cover artwork of a printed book, seen flat and straight on. The artwork fills the whole picture up to all four edges.',
    `It shows: ${description}`,
    `Style: ${STYLES[style]}`,
    drawTitle
      ? `The title "${title}" stands in the upper part as large, bold lettering, designed as one with the artwork and easy to read as a small thumbnail. Its first line begins about a sixth of the way down, with only small ornaments above it. The same sky, wall or background behind the title goes on up to the top edge, as one scene. These are the only words in the picture, spelled exactly like this: "${title}".`
      : `The book is called "${title}". The picture is pure artwork without words, and its upper third is calm, so that a title can be set there.`,
    'The main subject is large and shown whole, and the scene goes on with rich detail down to the bottom edge. Only a narrow strip at the very bottom is simple enough for one line of small text.',
    'The outer edge of the picture is cut off in print, so lettering, ornaments, faces and hands stay well inside it.',
    imageUrls.length > 0 && 'The attached pictures show the look to follow.',
  ];
  return lines.filter(Boolean).join('\n');
}

/**
 * The only place that knows which model draws covers. Chosen in a test of the same four fronts: GPT Image 2.6 had
 * the stronger titles ($0.08 for 6 x 9, $0.14 for 8.5 x 11), Nano Banana 3 cost about the same. Both spelled all titles right.
 */
export function coverFrontOrder(request: CoverFrontRequest): ImageOrder {
  const input = { prompt: frontPrompt(request), image_size: modelPixels(request.size), quality: 'high' };
  if (request.imageUrls.length === 0) return { endpoint: 'openai/gpt-image-2.6/sunburst/text-to-image', input };
  return { endpoint: 'openai/gpt-image-2.6/sunburst/edit', input: { ...input, image_urls: request.imageUrls } };
}

export const coverFrontRecipe: PictureRecipe<CoverFrontRequest> = {
  order: coverFrontOrder,
  // JPEG, because a PNG this large would not fit in ImageKit.
  finish: (picture, { size }) =>
    sharp(picture)
      .resize({ ...pixelsWithBleed(size), fit: 'cover' })
      .flatten({ background: 'white' })
      .withMetadata({ density: DPI })
      .jpeg({ quality: 95, chromaSubsampling: '4:4:4' })
      .toBuffer(),
  fileName: ({ style }) => `front_${style}.jpg`,
  folder: ({ folderName }) => ['covers', ...(folderName ? [folderName] : [])],
  tags: ['cover'],
};
