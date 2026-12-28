import { Router } from 'express';
import type { z } from 'zod';
import { HttpError } from '../http/errors.ts';
import type { Queue } from '../jobs/queue.ts';
import { answerWithJob } from '../jobs/routes.ts';
import { AMAZON_WORK, IdeasOrder, NICHE_IDEAS, NICHE_REPORT, NICHE_SUGGESTION, ReportOrder, RESEARCH_CREDITS } from './research.ts';

/** Amazon pages come one at a time for everybody, so nobody may fill the line. */
const AMAZON_LIMIT = {
  kinds: AMAZON_WORK,
  mostOpen: 3,
  refusal: () => new HttpError(429, 'too_many_reports', 'You already have 3 reports in progress. Wait until one is ready.'),
};

export function researchRoutes(queue: Queue): Router {
  const router = Router();
  const add = (path: string, kind: string, order: z.AnyZodObject) => {
    router.post(path, async (req, res) => {
      const request = order.parse(req.body ?? {});
      const limit = AMAZON_WORK.includes(kind) ? AMAZON_LIMIT : undefined;
      await answerWithJob(queue, req, res, { kind, request, credits: RESEARCH_CREDITS, limit }, ({ id, result }) => (
        { requestId: id, ...(result as object) }
      ));
    });
  };

  add('/api/research/ideas', NICHE_IDEAS, IdeasOrder);
  add('/api/research/niche', NICHE_REPORT, ReportOrder);
  add('/api/research/suggestion', NICHE_SUGGESTION, IdeasOrder);

  return router;
}
