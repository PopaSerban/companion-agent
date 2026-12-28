import sharp from 'sharp';
import { z } from 'zod';
import { HttpError } from '../http/errors.ts';
import { onOrOff } from './formFields.ts';
import type { ImageOrder } from './imageModel.ts';

export const EditForm = z.object({
  prompt: z.string().trim().min(3).max(4000),
  resolution: z.enum(['1K', '2K', '4K']).default('1K'),
  outputFormat: z.enum(['jpeg', 'png', 'webp']).default('jpeg'),
  enableWebSearch: onOrOff('false'),
  background: z.enum(['auto', 'transparent']).default('auto'),
}).refine(({ background, outputFormat }) => background === 'auto' || outputFormat === 'png', {
  message: 'A transparent background needs outputFormat png.', path: ['outputFormat'],
});

export type EditRequest = z.output<typeof EditForm> & { imageUrls: string[] };

export const editCredits = ({ resolution }: Pick<EditRequest, 'resolution'>) => (resolution === '4K' ? 5 : 3);

/**
 * Not the user's own words: a background that stays gives the credits back, so a prompt that asks
 * for one would let a user order pictures that only we pay for.
 */
const CUT_OUT =
  'Remove the background, including any white border. Keep the main subject exactly as it is: ' +
  'the same position, size, colours and details. Everything else must be transparent.';

/** Nano Banana 3 changed the least outside the part that should change. */
export const editOrder = ({ prompt, resolution, outputFormat, enableWebSearch, background, imageUrls }: EditRequest): ImageOrder => ({
  endpoint: 'google/nano-banana-3/edit',
  input: { prompt: background === 'transparent' ? CUT_OUT : prompt, image_urls: imageUrls, resolution, output_format: outputFormat, enable_web_search: enableWebSearch, background },
});

/** Without this, the user would pay for a background that is still there. A failed job gives the credits back. */
export async function checkBackground(picture: Buffer, { background }: Pick<EditRequest, 'background'>): Promise<Buffer> {
  if (background === 'transparent' && (await sharp(picture).stats()).isOpaque) {
    throw new HttpError(502, 'background_kept', 'The AI did not remove the background. Please try again. Your credits are back.');
  }
  return picture;
}
