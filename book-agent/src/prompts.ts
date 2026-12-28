import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);

export const loadPlanPrompt = () => readFile(new URL('prompts/plan-book.md', root), 'utf8');
export const loadColoringPlanPrompt = () => readFile(new URL('prompts/plan-coloring-book.md', root), 'utf8');
export const loadCoverPrompt = () => readFile(new URL('prompts/write-cover.md', root), 'utf8');
export const loadReviewPrompt = () => readFile(new URL('prompts/review-words.md', root), 'utf8');

/** The word-writing skill doubles as the prompt, so both always follow the same rules. */
export async function loadWordsPrompt(): Promise<string> {
  const skill = await readFile(new URL('skills/puzzle-words/SKILL.md', root), 'utf8');
  return skill.replace(/^---\n[\s\S]*?\n---\n/, '').trim();
}
