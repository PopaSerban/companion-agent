import { Router } from 'express';
import { answerWithJob } from '../jobs/routes.ts';
import { HttpError } from '../http/errors.ts';
import type { Queue } from '../jobs/queue.ts';
import { THEMED_LISTS, ThemedListsOrder, themedListCredits, type ThemedListsResult } from './themedLists.ts';
import { WORD_LIST, WORD_LIST_CREDITS, WordListOrder, type WordListResult } from './wordList.ts';

const MOST_OPEN = 2;
const levelsAreOff = () => new HttpError(503, 'word_levels_off', 'Themed word lists are not turned on for this server.');
const tooManyOpen = () => new HttpError(429, 'too_many_jobs', 'Two of your word lists are still being written. Please wait for one of them.');

/** Themed lists need a Claude API key. */
export function wordRoutes(queue: Queue, hasClaude: boolean): Router {
  const router = Router();

  router.post('/api/generate-word-search-puzzles', async (req, res) => {
    const request = WordListOrder.parse(req.body);
    await answerWithJob(queue, req, res, { kind: WORD_LIST, request, credits: WORD_LIST_CREDITS }, ({ id, result }) => (
      { requestId: id, ...(result as WordListResult) }
    ));
  });

  router.post('/api/word-lists', async (req, res) => {
    if (!hasClaude) throw levelsAreOff();
    const request = ThemedListsOrder.parse(req.body);
    const credits = themedListCredits(request.level, request.puzzles);
    const limit = { kinds: [THEMED_LISTS], mostOpen: MOST_OPEN, refusal: tooManyOpen };
    await answerWithJob(queue, req, res, { kind: THEMED_LISTS, request, credits, limit }, ({ id, result }) => (
      { requestId: id, ...(result as ThemedListsResult) }
    ));
  });

  return router;
}
