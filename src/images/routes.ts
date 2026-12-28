import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { userOf } from '../auth/requireUser.ts';
import { HttpError } from '../http/errors.ts';
import type { JobView, Queue } from '../jobs/queue.ts';
import { COLORING_PAGES, ColoringPages, type ColoringPagesResult } from './coloringPages.ts';
import { EditForm, IMAGE_EDIT, editCredits, type EditRequest, type EditResult } from './edits.ts';
import type { ImageModel } from './imageModel.ts';
import { checkPicture, readPictures } from './uploads.ts';

const Key = z.string().trim().min(1).max(200).optional();
const JobId = z.string().uuid();

/** Fires when the browser goes away before it has its answer. */
function whenClosed(res: Response): AbortSignal {
  const gone = new AbortController();
  res.on('close', () => gone.abort());
  return gone.signal;
}

type Work = { kind: string; request: object; credits: number };

/**
 * Hands in work that takes minutes. A client can send "Prefer: respond-async" to get the job at
 * once and ask for it later. Without that, the answer comes when the work is done.
 */
async function answerWithJob(queue: Queue, req: Request, res: Response, work: Work, toAnswer: (job: JobView) => object) {
  const { id: userId } = userOf(req);
  const started = await queue.start(userId, work.kind, work.request, work.credits, Key.parse(req.get('idempotency-key')));
  if (req.get('prefer') === 'respond-async') return void res.status(202).json(started);

  const signal = whenClosed(res);
  const job = await queue.waitFor(userId, started, signal).catch((error: unknown) => {
    if (signal.aborted) return null;
    throw error;
  });
  if (!job) return;
  if (job.status === 'failed') throw new HttpError(422, 'generation_failed', job.error ?? 'This did not work.');
  res.json(toAnswer(job));
}

function batchAnswer({ id, result }: JobView) {
  const { folder, failed, files } = result as ColoringPagesResult;
  return {
    requestId: id,
    folder,
    generated: files.length,
    failed,
    total: files.length + failed,
    images: files.map((file) => ({ imagekit: { upscaled: file } })),
  };
}

function editAnswer(userId: string, { imageUrls: _, ...options }: EditRequest, { id, result }: JobView) {
  const { fileName, file } = result as EditResult;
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

export function imageRoutes(queue: Queue, model: ImageModel): Router {
  const router = Router();

  router.get('/api/jobs/:id', async (req, res) => {
    res.json(await queue.find(userOf(req).id, JobId.parse(req.params.id)));
  });

  router.post(['/api/images/generate-batch', '/api/generate-batch-images'], async (req, res) => {
    const request = ColoringPages.parse(req.body);
    await answerWithJob(queue, req, res, { kind: COLORING_PAGES, request, credits: request.count }, batchAnswer);
  });

  router.post('/api/edit-image-pro', readPictures, async (req, res) => {
    const form = EditForm.parse(req.body);
    const pictures = req.files as Express.Multer.File[];
    if (pictures.length === 0) throw new HttpError(400, 'no_picture', 'Add at least one picture.');

    const { id: userId } = userOf(req);
    const credits = editCredits(form);
    await queue.checkCredits(userId, credits);
    await Promise.all(pictures.map(({ buffer }) => checkPicture(buffer)));
    const imageUrls = await Promise.all(pictures.map(({ buffer, mimetype }) => model.lend(buffer, mimetype)));
    const request: EditRequest = { ...form, imageUrls };
    await answerWithJob(queue, req, res, { kind: IMAGE_EDIT, request, credits }, (job) => editAnswer(userId, request, job));
  });

  return router;
}
