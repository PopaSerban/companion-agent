import { Router } from 'express';
import pLimit from 'p-limit';
import { HttpError } from '../http/errors.ts';
import { inspectPicture, readPictures } from '../images/uploads.ts';
import type { SubjectFinder } from './subjectFinder.ts';

const MOST_MB = 20;
/** Pictures wait in memory, so the line is short. */
const MOST_WAITING = 5;

/**
 * Answers with the mask itself. Nothing is saved, so this does not use the job queue, which would
 * put the picture and the result in outside storage. The line here keeps the server free for other work.
 */
export function cutoutRoutes(finder: SubjectFinder): Router {
  const router = Router();
  const oneAtATime = pLimit(1);

  router.post('/api/images/subject-mask', readPictures('picture', { files: 1, mb: MOST_MB }), async (req, res) => {
    const [picture] = req.files as Express.Multer.File[];
    if (!picture) throw new HttpError(400, 'no_picture', 'Add a picture.');
    await inspectPicture(picture.buffer);
    if (oneAtATime.pendingCount >= MOST_WAITING) {
      throw new HttpError(503, 'busy', 'Many people are removing backgrounds right now. Please try again in a minute.');
    }
    // Whoever leaves does not hold up the others.
    const left = new AbortController();
    res.once('close', () => left.abort());
    try {
      const mask = await oneAtATime(() => (left.signal.aborted ? null : finder.findMask(picture.buffer, left.signal)));
      if (mask) res.type('png').send(mask);
    } catch (error) {
      if (!left.signal.aborted) throw error;
    }
  });

  return router;
}
