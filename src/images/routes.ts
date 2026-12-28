import { Router, type Response } from 'express';
import { z } from 'zod';
import { userOf } from '../auth/requireUser.ts';
import { HttpError } from '../http/errors.ts';
import type { Queue } from '../jobs/queue.ts';
import { COLORING_PAGES, ColoringPages, type ColoringPagesResult } from './coloringPages.ts';

const Key = z.string().trim().min(1).max(200).optional();
const JobId = z.string().uuid();

/** Fires when the browser goes away before it has its answer. */
function whenClosed(res: Response): AbortSignal {
  const gone = new AbortController();
  res.on('close', () => gone.abort());
  return gone.signal;
}

/**
 * Work that takes minutes. A client can send "Prefer: respond-async" to get the job at once and
 * ask for it later. Without that, the answer comes when the work is done.
 */
export function imageRoutes(queue: Queue): Router {
  const router = Router();

  router.get('/api/jobs/:id', async (req, res) => {
    res.json(await queue.find(userOf(req).id, JobId.parse(req.params.id)));
  });

  router.post(['/api/images/generate-batch', '/api/generate-batch-images'], async (req, res) => {
    const { id: userId } = userOf(req);
    const request = ColoringPages.parse(req.body);
    const started = await queue.start(userId, COLORING_PAGES, request, request.count, Key.parse(req.get('idempotency-key')));
    if (req.get('prefer') === 'respond-async') return void res.status(202).json(started);

    const signal = whenClosed(res);
    const job = await queue.waitFor(userId, started, signal).catch((error: unknown) => {
      if (signal.aborted) return null;
      throw error;
    });
    if (!job) return;
    if (job.status === 'failed') throw new HttpError(422, 'generation_failed', job.error ?? 'This did not work.');

    const { folder, failed, files } = job.result as ColoringPagesResult;
    res.json({
      requestId: job.id,
      folder,
      generated: files.length,
      failed,
      total: files.length + failed,
      images: files.map((file) => ({ imagekit: { upscaled: file } })),
    });
  });

  return router;
}
