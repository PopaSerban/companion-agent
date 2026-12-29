import { hasDrawings, type BookPlan, type BookSettings } from '../book.ts';
import { hasBleed } from '../pdf/layout.ts';
import type { CallRecord } from '../claude.ts';
import type { Check } from '../preflight/check.ts';
import type { Misspelling } from '../words/spelling.ts';
import type { ImageOrder } from './book-folder.ts';

export type Report = {
  settings: BookSettings;
  plan: BookPlan;
  pageCount: number;
  largePrint: boolean;
  interior: Check[];
  cover: Check[];
  /** Only a hint, like the names. */
  misspellings: Misspelling[];
  /** Names of characters and brands among the words. Only a hint. */
  knownNames: string[];
  calls: CallRecord[];
  imageOrders: ImageOrder[];
};

const WRITTEN_BY_CLAUDE = {
  'word-search': 'the title, subtitle, back cover text, puzzle titles and word lists',
  crossword: 'the title, subtitle, back cover text, puzzle titles, answers and clues',
  cryptogram: 'the title, subtitle, back cover text, puzzle titles and hidden texts',
  'word-scramble': 'the title, subtitle, back cover text, puzzle titles and word lists',
  'missing-vowels': 'the title, subtitle, back cover text, puzzle titles and word lists',
  hangman: 'the title, subtitle, back cover text, page titles and words',
  'number-search': 'the title, subtitle and back cover text',
  sudoku: 'the title, subtitle and back cover text',
  maze: 'the title, subtitle and back cover text',
  'connect-dots': 'the title, subtitle and back cover text',
  coloring: 'the title, subtitle and back cover text',
} as const;

export function formatReport({ settings, plan, pageCount, largePrint, interior, cover, misspellings, knownNames, calls, imageOrders }: Report): string {
  const totalTokens = calls.reduce((sum, { inputTokens, outputTokens }) => sum + inputTokens + outputTokens, 0);
  const totalCost = calls.reduce((sum, { costUsd }) => sum + costUsd, 0);
  return `# ${plan.title}

${plan.subtitle}

- Author: ${settings.author}
- Format: paperback, ${settings.trim} in, black ink on ${settings.paper} paper, ${settings.kind !== 'coloring' && hasBleed(settings) ? 'with bleed' : 'no bleed'} inside
- Pages: ${pageCount}
- Large print (16 pt or more): ${largePrint ? 'yes' : 'no'}

## Interior checks

${formatChecks(interior)}

## Cover checks

${formatChecks(cover)}

## Answers for KDP's AI question

${formatAiAnswers(settings)}

${settings.kind === 'coloring' ? '' : 'The puzzles and solutions are made by ordinary code.\n\n'}## Before you publish

- Look at every page once. The checks above measure the files, not the reading experience.${settings.kind === 'crossword' ? '\n- Read every clue. A model wrote and checked them, and it can be wrong about facts. Correct them in clues.json and build again.' : ''}${settings.kind === 'cryptogram' ? '\n- Read every text in texts.json. A model wrote them as new texts and another call looked for known quotes, but it can miss one. Search the web for any sentence that sounds familiar. Correct it in texts.json and build again.' : ''}${settings.kind === 'connect-dots' ? '\n- The animals come from Fluent Emoji by Microsoft, which anyone may use. Its license is printed on the how-to page, so leave it there. Other books can hold the same animals, and two of your own books with the same difficulty share most of them.' : ''}${hasDrawings(settings) ? '\n- Count fingers, legs and wheels, and look for lines that stop in the middle.\n- The drawings are enlarged to 600 dots per inch. Order a proof copy to see whether fine lines are sharp enough.' : ''}
${misspellings.length === 0 ? '' : `- Check the spelling on the cover: ${formatMisspellings(misspellings)}. Correct it in plan.json and build again. If a word is right, add it to "knownWords" in book.json.\n`}- Search the title for existing trademarks.${knownNames.length === 0 ? '' : `\n- Good to know: the words include names that belong to a company (${knownNames.join(', ')}). Using them is your choice.`}
- Enter the title, subtitle and author in KDP exactly as printed.
- Compare the cover size with KDP's cover calculator.

## Claude usage

${calls.length} calls, ${totalTokens.toLocaleString('en-US')} tokens. At API prices this would be $${totalCost.toFixed(2)}. A Claude subscription counts it against its usage limits instead.
${formatImageCosts(imageOrders)}`;
}

export function formatAiAnswers(settings: BookSettings): string {
  const { kind } = settings;
  const places = kind === 'coloring' ? 'inside and on the cover' : 'inside';
  return `- Text: AI-generated. This covers ${WRITTEN_BY_CLAUDE[kind]}.
- Images: ${hasDrawings(settings) ? `AI-generated, ${places}. Answer differently only if you drew every picture yourself` : 'none'}.
- Translations: none.`;
}

function formatImageCosts(orders: readonly ImageOrder[]): string {
  if (orders.length === 0) return '';
  const cost = orders.reduce((sum, { maxCostUsd }) => sum + maxCostUsd, 0);
  return `\n## Image costs\n\n${orders.length} drawings ordered from fal.ai, for up to $${cost.toFixed(2)}.\n`;
}

export function formatChecks(checks: readonly Check[]): string {
  return checks
    .map(({ name, passed, detail, fix }) => `- ${passed ? 'Pass' : 'FAIL'}: ${name}, ${detail}${fix ? `. ${fix}` : ''}`)
    .join('\n');
}

export function formatMisspellings(misspellings: readonly Misspelling[]): string {
  return misspellings.map(({ word, suggestion }) => `"${word}"${suggestion ? `, perhaps "${suggestion}"` : ''}`).join('; ');
}
