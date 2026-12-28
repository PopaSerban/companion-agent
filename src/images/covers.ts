import sharp from 'sharp';
import { z } from 'zod';
import { toFolderName } from '../gallery/paths.ts';
import { onOrOff, optionalText, wordList } from './formFields.ts';
import type { ImageOrder } from './imageModel.ts';

/** Trim sizes in inches, with the picture shape of the model that comes closest to the open cover. */
const SIZES = {
  '5x8': { width: 5, height: 8, shape: '5:4' },
  '6x9': { width: 6, height: 9, shape: '4:3' },
  '7x10': { width: 7, height: 10, shape: '4:3' },
  '8x10': { width: 8, height: 10, shape: '3:2' },
  '8.5x11': { width: 8.5, height: 11, shape: '3:2' },
} as const;

const DPI = 300;
const BLEED = 0.125;
const SPINE = 0.054; // For 24 pages of white paper.

export const COVER_CREDITS = 5;

export const CoverForm = z.object({
  title: z.string().trim().min(1).max(200),
  subtitle: optionalText(200),
  author: z.string().trim().min(1).max(100),
  niche: z.string().trim().min(1).max(200),
  coverDescription: optionalText(4000),
  coverDimension: z.enum(['5x8', '6x9', '7x10', '8x10', '8.5x11']).default('6x9'),
  frontObjects: wordList,
  backObjects: wordList,
  folderName: optionalText(60).transform((name) => name && toFolderName(name)),
  enableWebSearch: onOrOff('true'),
});

export type CoverRequest = z.output<typeof CoverForm> & { imageUrls: string[] };

export function coverPixels(size: CoverRequest['coverDimension']) {
  const { width, height } = SIZES[size];
  return { width: Math.round((2 * (width + BLEED) + SPINE) * DPI), height: Math.round((height + 2 * BLEED) * DPI) };
}

/** Says what should be there. Models tend to draw the things that a prompt forbids. */
function coverPrompt({ title, subtitle, author, niche, coverDescription, frontObjects, backObjects, imageUrls }: CoverRequest): string {
  const lines = [
    `The flat, finished wraparound cover of a printed book about ${niche}. One artwork fills the whole picture up to all four edges.`,
    `The right half is the front cover. It has the title "${title}" in large, clear letters` +
      `${subtitle ? `, the subtitle "${subtitle}" below it` : ''} and the author name "${author}" near the bottom.`,
    frontObjects.length > 0 && `The front cover shows ${frontObjects.join(', ')}.`,
    `The left half is the back cover, a calmer part of the same artwork${backObjects.length > 0 ? ` with ${backObjects.join(', ')}` : ''}.`,
    'The lower right corner of the back cover is plain background, kept free for the barcode.',
    'All letters and faces are far from the edges and from the middle, where the book folds.',
    `These are the only words in the picture: "${title}"${subtitle ? `, "${subtitle}"` : ''}, "${author}".`,
    coverDescription && `Design: ${coverDescription}`,
    imageUrls.length > 0 && 'The attached pictures show the style to follow.',
  ];
  return lines.filter(Boolean).join('\n');
}

export function coverOrder(request: CoverRequest): ImageOrder {
  const { coverDimension, enableWebSearch, imageUrls } = request;
  const input = {
    prompt: coverPrompt(request),
    aspect_ratio: SIZES[coverDimension].shape,
    resolution: '4K',
    enable_web_search: enableWebSearch,
  };
  if (imageUrls.length === 0) return { endpoint: 'google/nano-banana-3', input };
  return { endpoint: 'google/nano-banana-3/edit', input: { ...input, image_urls: imageUrls } };
}

/** Cuts the picture to the exact print size, bleed included. A PNG this large would not fit in ImageKit. */
export function toPrintCover(picture: Buffer, size: CoverRequest['coverDimension']): Promise<Buffer> {
  return sharp(picture)
    .resize({ ...coverPixels(size), fit: 'cover' })
    .flatten({ background: 'white' })
    .withMetadata({ density: DPI })
    .jpeg({ quality: 95, chromaSubsampling: '4:4:4' })
    .toBuffer();
}
