import { Router } from 'express';
import { answerWithJob } from '../jobs/routes.ts';
import type { Queue } from '../jobs/queue.ts';
import { WORD_LIST, WORD_LIST_CREDITS, WordListOrder, type WordListResult } from './wordList.ts';

export function wordRoutes(queue: Queue): Router {
  const router = Router();

  router.post('/api/generate-word-search-puzzles', async (req, res) => {
    const request = WordListOrder.parse(req.body);
    await answerWithJob(queue, req, res, { kind: WORD_LIST, request, credits: WORD_LIST_CREDITS }, ({ id, result }) => (
      { requestId: id, ...(result as WordListResult) }
    ));
  });

  return router;
}
