import { Router } from 'express';
import type { z } from 'zod';
import type { Queue } from '../jobs/queue.ts';
import { answerWithJob } from '../jobs/routes.ts';
import { IdeasOrder, NICHE_IDEAS, NICHE_REPORT, NICHE_SUGGESTION, ReportOrder, RESEARCH_CREDITS } from './research.ts';

export function researchRoutes(queue: Queue): Router {
  const router = Router();
  const add = (path: string, kind: string, order: z.AnyZodObject) => {
    router.post(path, async (req, res) => {
      const request = order.parse(req.body ?? {});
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
