import { Router, type Request } from 'express';
import { userOf } from '../auth/requireUser.ts';
import { HttpError } from '../http/errors.ts';
import type { JobView, Queue } from '../jobs/queue.ts';
import { answerWithJob } from '../jobs/routes.ts';
import { APlusContent, A_PLUS_CREDITS } from './aPlusContent.ts';
import { BACKGROUND_CREDITS, withoutWebp, type BackgroundRequest } from './backgrounds.ts';
import { COLORING_PAGES, ColoringPages, type ColoringPagesResult } from './coloringPages.ts';
import { COVER_FRONT, COVER_FRONT_CREDITS, CoverFrontForm, type CoverFrontRequest } from './coverFronts.ts';
import { COVER_CREDITS, CoverForm, coverPixels, type CoverRequest } from './covers.ts';
import { EditForm, editCredits, type EditRequest } from './edits.ts';
import type { ImageModel } from './imageModel.ts';
import { A_PLUS_CONTENT, BACKGROUND_REMOVAL, BOOK_COVER, IMAGE_EDIT } from './recipes.ts';
import type { PictureResult } from './singlePicture.ts';
import { preparePicture, readPictures } from './uploads.ts';

function batchAnswer({ id, result }: JobView) {
  const { folder, failed, files } = result as ColoringPagesResult;
  return {
    requestId: id,
    folder,
    generated: files.length,
    failed,
    total: files.length + failed,
    images: files.map(({ fileId, url }) => ({ imagekit: { upscaled: { fileId, url } } })),
  };
}

function editAnswer(userId: string, { imageUrls: _, ...options }: EditRequest, { id, result }: JobView) {
  const { fileName, file } = result as PictureResult;
  return {
    requestId: id,
    userId,
    options: { ...options, imageCount: 1 },
    images: [{ url: file.url, contentType: `image/${options.outputFormat}`, fileName, width: null, height: null, fileSize: null }],
    imageKit: [{ ...file, fileName }],
    description: null,
    timestamp: new Date().toISOString(),
  };
}

function coverAnswer({ coverDimension, title, author, niche, imageUrls }: CoverRequest, { id, result }: JobView) {
  return {
    success: true,
    requestId: id,
    title,
    author,
    niche,
    coverDimension,
    creditsSpent: COVER_CREDITS,
    referenceImagesUsed: imageUrls.length,
    imageKitUrls: [(result as PictureResult).file.url],
    dimensions: { ...coverPixels(coverDimension), dpi: 300 },
  };
}

export function imageRoutes(queue: Queue, model: ImageModel): Router {
  const router = Router();

  /** Lends the pictures of a form to the model, once the user can pay for the work. */
  async function lendPictures(req: Request, credits: number): Promise<string[]> {
    await queue.checkCredits(userOf(req).id, credits);
    const links: string[] = [];
    // One after the other, because an unpacked picture needs a lot of memory.
    for (const file of req.files as Express.Multer.File[]) {
      const { data, type } = await preparePicture(file);
      links.push(await model.lend(data, type));
    }
    return links;
  }

  router.post(['/api/images/generate-batch', '/api/generate-batch-images'], async (req, res) => {
    const request = ColoringPages.parse(req.body);
    await answerWithJob(queue, req, res, { kind: COLORING_PAGES, request, credits: request.count }, batchAnswer);
  });

  router.post('/api/edit-image-pro', readPictures('images'), async (req, res) => {
    const form = EditForm.parse(req.body);
    const credits = editCredits(form);
    const request: EditRequest = { ...form, imageUrls: await lendPictures(req, credits) };
    if (request.imageUrls.length === 0) throw new HttpError(400, 'no_picture', 'Add at least one picture.');
    await answerWithJob(queue, req, res, { kind: IMAGE_EDIT, request, credits }, (job) => editAnswer(userOf(req).id, request, job));
  });

  router.post('/api/remove-background', readPictures('picture', { files: 1, mb: 15 }), async (req, res) => {
    const [file] = req.files as Express.Multer.File[];
    if (!file) throw new HttpError(400, 'no_picture', 'Add a picture.');
    await queue.checkCredits(userOf(req).id, BACKGROUND_CREDITS);
    const { data, type } = await withoutWebp(await preparePicture(file));
    const request: BackgroundRequest = { imageUrl: await model.lend(data, type) };
    await answerWithJob(queue, req, res, { kind: BACKGROUND_REMOVAL, request, credits: BACKGROUND_CREDITS }, ({ id, result }) => {
      const { url, fileId } = (result as PictureResult).file;
      return { requestId: id, picture: { url, fileId } };
    });
  });

  router.post('/api/generate-fal-book-cover', readPictures('referenceImages'), async (req, res) => {
    const form = CoverForm.parse(req.body);
    const request: CoverRequest = { ...form, imageUrls: await lendPictures(req, COVER_CREDITS) };
    await answerWithJob(queue, req, res, { kind: BOOK_COVER, request, credits: COVER_CREDITS }, (job) => coverAnswer(request, job));
  });

  router.post('/api/cover-fronts', readPictures('referenceImages'), async (req, res) => {
    const form = CoverFrontForm.parse(req.body);
    const request: CoverFrontRequest = { ...form, imageUrls: await lendPictures(req, COVER_FRONT_CREDITS) };
    await answerWithJob(queue, req, res, { kind: COVER_FRONT, request, credits: COVER_FRONT_CREDITS }, ({ id, result }) => {
      const { url, fileId } = (result as PictureResult).file;
      return { requestId: id, picture: { url, fileId } };
    });
  });

  router.post('/api/generate-a-plus-content', async (req, res) => {
    const request = APlusContent.parse(req.body);
    await answerWithJob(queue, req, res, { kind: A_PLUS_CONTENT, request, credits: A_PLUS_CREDITS }, ({ id, result }) => {
      const { url, fileId } = (result as PictureResult).file;
      return { success: true, requestId: id, niche: request.niche, imageKit: { url, fileId } };
    });
  });

  return router;
}
