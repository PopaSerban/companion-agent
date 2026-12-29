import sharp from 'sharp';
import { z } from 'zod';
import { toFolderName } from '../gallery/paths.ts';
import { onOrOff, optionalText } from './formFields.ts';
import type { ImageOrder } from './imageModel.ts';
import type { PictureRecipe } from './singlePicture.ts';

const DPI = 300;
const BLEED = 0.125;

/** Trim sizes in inches. */
const SIZES = {
  '5x8': [5, 8],
  '6x9': [6, 9],
  '7x10': [7, 10],
  '8x10': [8, 10],
  '8.5x8.5': [8.5, 8.5],
  '8.5x11': [8.5, 11],
} as const;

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
  size: z.enum(Object.keys(SIZES) as [keyof typeof SIZES]),
  style: z.enum(Object.keys(STYLES) as [keyof typeof STYLES]),
  /** Off when the web app sets the title as real text. */
  drawTitle: onOrOff('true'),
  folderName: optionalText(60).transform((name) => name && toFolderName(name)),
});

export type CoverFrontRequest = z.output<typeof CoverFrontForm> & { imageUrls: string[] };

/** The front with bleed on the three sides that are cut. */
export function frontPixels(size: CoverFrontRequest['size']) {
  const [width, height] = SIZES[size];
  return { width: Math.round((width + BLEED) * DPI), height: Math.round((height + 2 * BLEED) * DPI) };
}

const MOST_PIXELS = 8_294_400;
const STEP = 16;

/** The nearest size that the model can draw. Only the 8.5 x 11 front ends up a little below print size. */
function modelPixels(size: CoverFrontRequest['size']) {
  const { width, height } = frontPixels(size);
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
      ? `The title "${title}" stands in the upper part as large lettering, designed as one with the artwork and easy to read as a small thumbnail. These are the only words in the picture, spelled exactly like this: "${title}".`
      : `The book is called "${title}". The picture is pure artwork without words, and its upper third is calm, so that a title can be set there.`,
    'The lowest fifth is a calm part of the artwork. Lettering, faces and other important things keep a clear distance from all edges.',
    imageUrls.length > 0 && 'The attached pictures show the look to follow.',
  ];
  return lines.filter(Boolean).join('\n');
}

/** The only place that knows which model draws covers. */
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
      .resize({ ...frontPixels(size), fit: 'cover' })
      .flatten({ background: 'white' })
      .withMetadata({ density: DPI })
      .jpeg({ quality: 95, chromaSubsampling: '4:4:4' })
      .toBuffer(),
  fileName: ({ style }) => `front_${style}.jpg`,
  folder: ({ folderName }) => ['covers', ...(folderName ? [folderName] : [])],
  tags: ['cover'],
};
