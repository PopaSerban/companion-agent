import type { Logger } from 'pino';
import type { FileStorage, UploadedFile } from '../gallery/fileStorage.ts';
import { rootFolder } from '../gallery/paths.ts';
import type { Handler } from '../jobs/worker.ts';
import type { ImageModel, ImageOrder } from './imageModel.ts';

export type PictureResult = { fileName: string; file: UploadedFile };

/** How one kind of picture is ordered and where it goes. */
export type PictureRecipe<Request> = {
  order(request: Request): ImageOrder;
  /** Changes the picture before it is saved. */
  finish?(picture: Buffer, request: Request): Promise<Buffer>;
  fileName(request: Request): string;
  /** Below the user's own folder. */
  folder(request: Request): string[];
  tags: string[];
};

/** Makes one picture and puts it in the user's gallery. */
export function singlePictureHandler<Request>(
  recipe: PictureRecipe<Request>,
  model: ImageModel,
  files: FileStorage,
  countPictures: (userId: string, count: number) => Promise<void>,
  logger: Logger,
): Handler {
  return async (job, signal) => {
    const request = job.request as Request;
    const drawn = await model.draw(recipe.order(request), signal);
    const picture = recipe.finish ? await recipe.finish(drawn, request) : drawn;
    signal.throwIfAborted();

    const fileName = recipe.fileName(request);
    const folder = `/${[rootFolder(job.owner_id), ...recipe.folder(request)].join('/')}`;
    const file = await files.upload(folder, fileName, picture, recipe.tags);
    await countPictures(job.owner_id, 1).catch((error: unknown) => logger.warn({ err: error, job: job.id }, 'could not count the picture'));

    const result: PictureResult = { fileName, file };
    return { result, creditsUsed: job.credits_reserved };
  };
}
