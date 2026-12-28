import type { Logger } from 'pino';
import { z } from 'zod';
import type { FileStorage, UploadedFile } from '../gallery/fileStorage.ts';
import { rootFolder } from '../gallery/paths.ts';
import type { Handler } from '../jobs/worker.ts';
import type { ImageModel, ImageOrder } from './imageModel.ts';

export const IMAGE_EDIT = 'image_edit';

/** The fields of the form. Everything in a form is text, and Boolean("false") would be true. */
export const EditForm = z.object({
  prompt: z.string().trim().min(3).max(4000),
  resolution: z.enum(['1K', '2K', '4K']).default('1K'),
  outputFormat: z.enum(['jpeg', 'png', 'webp']).default('jpeg'),
  enableWebSearch: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
});

export type EditRequest = z.output<typeof EditForm> & { imageUrls: string[] };
export type EditResult = { fileName: string; file: UploadedFile };

export const editCredits = ({ resolution }: Pick<EditRequest, 'resolution'>) => (resolution === '4K' ? 5 : 3);

/** Nano Banana 3 changed the least outside the part that should change. */
const editOrder = ({ prompt, resolution, outputFormat, enableWebSearch, imageUrls }: EditRequest): ImageOrder => ({
  endpoint: 'google/nano-banana-3/edit',
  input: { prompt, image_urls: imageUrls, resolution, output_format: outputFormat, enable_web_search: enableWebSearch },
});

export function imageEditHandler(
  model: ImageModel,
  files: FileStorage,
  countPictures: (userId: string, count: number) => Promise<void>,
  logger: Logger,
): Handler {
  return async (job, signal) => {
    const request = job.request as EditRequest;
    const picture = await model.draw(editOrder(request), signal);
    signal.throwIfAborted();

    const fileName = `edited.${request.outputFormat === 'jpeg' ? 'jpg' : request.outputFormat}`;
    const file = await files.upload(`/${rootFolder(job.owner_id)}`, fileName, picture, ['edited']);
    await countPictures(job.owner_id, 1).catch((error: unknown) => logger.warn({ err: error, job: job.id }, 'could not count the picture'));

    const result: EditResult = { fileName, file };
    return { result, creditsUsed: job.credits_reserved };
  };
}
