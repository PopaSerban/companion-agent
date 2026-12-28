import type { BookPlan, BookSettings } from '../book.ts';
import type { CallRecord } from '../claude.ts';
import type { Check } from '../preflight/check.ts';

export type Report = {
  settings: BookSettings;
  plan: BookPlan;
  pageCount: number;
  largePrint: boolean;
  interior: Check[];
  cover: Check[];
  calls: CallRecord[];
};

export function formatReport({ settings, plan, pageCount, largePrint, interior, cover, calls }: Report): string {
  const totalTokens = calls.reduce((sum, { inputTokens, outputTokens }) => sum + inputTokens + outputTokens, 0);
  const totalCost = calls.reduce((sum, { costUsd }) => sum + costUsd, 0);
  return `# ${plan.title}

${plan.subtitle}

- Author: ${settings.author}
- Format: paperback, ${settings.trim} in, black ink on ${settings.paper} paper, no bleed inside
- Pages: ${pageCount}
- Large print (16 pt or more): ${largePrint ? 'yes' : 'no'}

## Interior checks

${formatChecks(interior)}

## Cover checks

${formatChecks(cover)}

## Answers for KDP's AI question

- Text: AI-generated. This covers the title, subtitle${settings.kind === 'word-search' ? ', back cover text, puzzle titles and word lists' : ' and back cover text'}.
- Images: none.
- Translations: none.

The puzzles and solutions are made by ordinary code.

## Before you publish

- Read every page once. The checks above measure the files, not the reading experience.
- Search the title for existing trademarks.
- Enter the title, subtitle and author in KDP exactly as printed.
- Compare the cover size with KDP's cover calculator.

## Claude usage

${calls.length} calls, ${totalTokens.toLocaleString('en-US')} tokens. At API prices this would be $${totalCost.toFixed(2)}. A Claude subscription counts it against its usage limits instead.
`;
}

function formatChecks(checks: readonly Check[]): string {
  return checks
    .map(({ name, passed, detail, fix }) => `- ${passed ? 'Pass' : 'FAIL'}: ${name}, ${detail}${fix ? `. ${fix}` : ''}`)
    .join('\n');
}
