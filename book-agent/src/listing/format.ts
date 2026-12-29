import type { BookPlan, BookSettings } from '../book.ts';
import { hasBleed } from '../pdf/layout.ts';
import type { Check } from '../preflight/check.ts';
import { formatAiAnswers, formatChecks } from '../run/report.ts';
import { categoryIdeas, descriptionHtml, type Listing } from './listing.ts';

const READING_AGE = {
  kids: 'Set the ages the book is for. KDP needs this for its children\'s categories: 0-2, 3-5, 6-8 or 9-12.',
  teens: '13-17',
  adults: 'Leave empty.',
  seniors: 'Leave empty.',
} as const;

/** Everything to type into KDP, in the order of its form. */
export function formatListing(settings: BookSettings, plan: BookPlan, listing: Listing, checks: readonly Check[]): string {
  return `# KDP listing: ${plan.title}

## Paperback details

- Language: English
- Title: ${plan.title}
- Subtitle: ${plan.subtitle}
- Author: ${settings.author}
- Reading age: ${READING_AGE[settings.audience]}
- Low-content book: no. KDP does not count puzzle and coloring books as low-content.

### Description

In KDP, open "Source" in the description box and paste this:

\`\`\`html
${descriptionHtml(listing)}
\`\`\`

### Keywords

One in each box:

${listing.keywords.map((keyword, index) => `${index + 1}. ${keyword}`).join('\n')}

### Categories

Choose up to three. KDP does not publish its full list, so look for names like these: ${categoryIdeas(settings).join(', ')}.

## Paperback content

- Print options: black and white interior, ${settings.paper} paper, ${settings.trim.replace('x', ' x ')} in, ${settings.kind !== 'coloring' && hasBleed(settings) ? 'bleed (PDF only)' : 'no bleed'}
- Manuscript: interior.pdf
- Cover: cover.pdf, as a print-ready PDF
- AI-generated content: yes

${formatAiAnswers(settings)}

## Checks

${formatChecks(checks)}

These are KDP's published rules. They cannot tell whether a phrase is someone's trademark or whether people search for it, so read the text once and search for the title before you publish.
`;
}
