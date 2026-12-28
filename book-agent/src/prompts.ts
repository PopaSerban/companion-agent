import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);

export const loadPlanPrompt = () => readFile(new URL('prompts/plan-book.md', root), 'utf8');
export const loadColoringPlanPrompt = () => readFile(new URL('prompts/plan-coloring-book.md', root), 'utf8');
export const loadCoverPrompt = () => readFile(new URL('prompts/write-cover.md', root), 'utf8');
export const loadListingPrompt = () => readFile(new URL('prompts/write-listing.md', root), 'utf8');
export const loadReviewPrompt = () => readFile(new URL('prompts/review-words.md', root), 'utf8');

export const loadClueReviewPrompt = () => readFile(new URL('prompts/review-clues.md', root), 'utf8');

export const loadTextsPrompt = () => readFile(new URL('prompts/write-texts.md', root), 'utf8');
export const loadTextReviewPrompt = () => readFile(new URL('prompts/review-texts.md', root), 'utf8');

export const loadWordsPrompt = () => loadSkill('puzzle-words');
export const loadCluesPrompt = () => loadSkill('puzzle-clues');

/** The writing skills double as prompts, so both always follow the same rules. */
async function loadSkill(name: string): Promise<string> {
  const skill = await readFile(new URL(`skills/${name}/SKILL.md`, root), 'utf8');
  return skill.replace(/^---\n[\s\S]*?\n---\n/, '').trim();
}
