import { readFile } from 'node:fs/promises';
import type { WordPrompts } from './words/write.ts';

const root = new URL('../', import.meta.url);

export const loadPlanPrompt = () => readFile(new URL('prompts/plan-book.md', root), 'utf8');
export const loadColoringPlanPrompt = () => readFile(new URL('prompts/plan-coloring-book.md', root), 'utf8');
export const loadFacingDrawingsPrompt = () => readFile(new URL('prompts/plan-facing-drawings.md', root), 'utf8');
export const loadCoverPrompt = () => readFile(new URL('prompts/write-cover.md', root), 'utf8');
export const loadListingPrompt = () => readFile(new URL('prompts/write-listing.md', root), 'utf8');

export const loadClueReviewPrompt = () => readFile(new URL('prompts/review-clues.md', root), 'utf8');

export const loadTextsPrompt = () => readFile(new URL('prompts/write-texts.md', root), 'utf8');
export const loadTextReviewPrompt = () => readFile(new URL('prompts/review-texts.md', root), 'utf8');

/** Everything the word list agent is told. */
export async function loadWordPrompts(): Promise<WordPrompts> {
  const load = (name: string) => readFile(new URL(`prompts/${name}.md`, root), 'utf8');
  return {
    write: await loadSkill('puzzle-words'),
    widen: await load('widen-themes'),
    edit: await load('edit-words'),
    review: { theme: await load('review-word-themes'), safety: await load('review-word-safety') },
  };
}
export const loadCluesPrompt = () => loadSkill('puzzle-clues');

/** The writing skills double as prompts, so both always follow the same rules. */
async function loadSkill(name: string): Promise<string> {
  const skill = await readFile(new URL(`skills/${name}/SKILL.md`, root), 'utf8');
  return skill.replace(/^---\n[\s\S]*?\n---\n/, '').trim();
}
