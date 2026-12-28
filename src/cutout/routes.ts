import { Router } from 'express';
import pLimit from 'p-limit';
import { userOf } from '../auth/requireUser.ts';
import { HttpError } from '../http/errors.ts';
import { inspectPicture, readPictures } from '../images/uploads.ts';
import type { SubjectFinder } from './subjectFinder.ts';

const MOST_MB = 20;
/** One runs and the others wait in memory, so the line is short. */
const MOST_OPEN = 6;

/**
 * Answers with the mask itself. Nothing is saved, so this does not use the job queue, which would
 * put the picture and the result in outside storage. The line here keeps the server free for other work.
 */
export function cutoutRoutes(finder: SubjectFinder): Router {
  const router = Router();
  const oneAtATime = pLimit(1);
  /** Who waits for an answer now. One picture for each user, so that nobody fills the line alone. */
  const waiting = new Set<string>();

  router.post('/api/images/subject-mask', readPictures('picture', { files: 1, mb: MOST_MB }), async (req, res) => {
    const [picture] = req.files as Express.Multer.File[];
    if (!picture) throw new HttpError(400, 'no_picture', 'Add a picture.');
    await inspectPicture(picture.buffer);
    const { id } = userOf(req);
    if (waiting.has(id)) throw new HttpError(429, 'already_running', 'Your last picture is still being processed. Please wait until it is done.');
    if (waiting.size >= MOST_OPEN) {
      throw new HttpError(503, 'busy', 'Many people are removing backgrounds right now. Please try again in a minute.');
    }
    const left = new AbortController();
    // Also comes after a finished answer. Whoever leaves gives up the place at once.
    res.once('close', () => {
      waiting.delete(id);
      left.abort();
    });
    if (res.destroyed) return;
    waiting.add(id);
    try {
      const mask = await oneAtATime(() => (left.signal.aborted ? null : finder.findMask(picture.buffer, left.signal)));
      if (mask) res.type('png').send(mask);
    } catch (error) {
      if (!left.signal.aborted) throw error;
    }
  });

  return router;
}
