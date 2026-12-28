import { Router } from 'express';
import type { z } from 'zod';
import { userOf } from '../auth/requireUser.ts';
import { HttpError } from '../http/errors.ts';
import type { Queue } from '../jobs/queue.ts';
import { answerWithJob } from '../jobs/routes.ts';
import { AMAZON_WORK, IdeasOrder, NICHE_IDEAS, NICHE_REPORT, NICHE_SUGGESTION, ReportOrder, RESEARCH_CREDITS } from './research.ts';

/** Amazon pages come one at a time for everybody, so nobody may fill the line. */
const MOST_WAITING = 3;

export function researchRoutes(queue: Queue): Router {
  const router = Router();
  const add = (path: string, kind: string, order: z.AnyZodObject) => {
    router.post(path, async (req, res) => {
      const request = order.parse(req.body ?? {});
      if (AMAZON_WORK.includes(kind) && (await queue.countOpen(userOf(req).id, AMAZON_WORK)) >= MOST_WAITING) {
        throw new HttpError(429, 'too_many_reports', `You already have ${MOST_WAITING} reports in progress. Wait until one is ready.`);
      }
      await answerWithJob(queue, req, res, { kind, request, credits: RESEARCH_CREDITS }, ({ id, result }) => (
        { requestId: id, ...(result as object) }
      ));
    });
  };

  add('/api/research/ideas', NICHE_IDEAS, IdeasOrder);
  add('/api/research/niche', NICHE_REPORT, ReportOrder);
  add('/api/research/suggestion', NICHE_SUGGESTION, IdeasOrder);

  return router;
}
