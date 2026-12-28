import { z } from 'zod';
import { onOrOff } from './formFields.ts';
import type { ImageOrder } from './imageModel.ts';

export const EditForm = z.object({
  prompt: z.string().trim().min(3).max(4000),
  resolution: z.enum(['1K', '2K', '4K']).default('1K'),
  outputFormat: z.enum(['jpeg', 'png', 'webp']).default('jpeg'),
  enableWebSearch: onOrOff('false'),
});

export type EditRequest = z.output<typeof EditForm> & { imageUrls: string[] };

export const editCredits = ({ resolution }: Pick<EditRequest, 'resolution'>) => (resolution === '4K' ? 5 : 3);

/** Nano Banana 3 changed the least outside the part that should change. */
export const editOrder = ({ prompt, resolution, outputFormat, enableWebSearch, imageUrls }: EditRequest): ImageOrder => ({
  endpoint: 'google/nano-banana-3/edit',
  input: { prompt, image_urls: imageUrls, resolution, output_format: outputFormat, enable_web_search: enableWebSearch },
});
