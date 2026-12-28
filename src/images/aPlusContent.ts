import { z } from 'zod';
import { toFolderName } from '../gallery/paths.ts';
import { optionalText } from './formFields.ts';
import type { ImageOrder } from './imageModel.ts';

export const A_PLUS_CREDITS = 1;

export const APlusContent = z.object({
  productDescription: z.string().trim().min(1).max(4000),
  niche: z.string().trim().min(1).max(200),
  folderName: optionalText(60).transform((name) => name && toFolderName(name)),
});

export type APlusRequest = z.output<typeof APlusContent>;

/** The scene around the book sells it. The real cover is added later, so the model must not invent one. */
export function aPlusOrder({ productDescription, niche }: APlusRequest): ImageOrder {
  const prompt = `A photograph for the product page of a book, made for ${niche}.
The book: ${productDescription}
It shows the place and the moment in which these readers enjoy the book, with a few objects that fit its subject.
If the book itself is in the picture, it is closed and its cover is plain white and blank.
Soft daylight, natural colors, a clear focal point and a calm background. Every surface is free of letters.`;
  return { endpoint: 'google/nano-banana-3', input: { prompt, aspect_ratio: '1:1', resolution: '1K' } };
}
