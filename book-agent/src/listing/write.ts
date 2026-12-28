import type { BookPlan, BookSettings } from '../book.ts';
import { tag, type AskClaude } from '../claude.ts';
import { isLargePrint } from '../pdf/interior.ts';
import { bookPageCount } from '../pdf/layout.ts';
import { checkListing } from './check.ts';
import { bookFacts, listingSchema, type ListedBook, type Listing } from './listing.ts';

/** The book as the listing may describe it. */
export function describeBook(settings: BookSettings, plan: BookPlan): ListedBook {
  const largePrint = settings.kind !== 'coloring' && isLargePrint(settings);
  return { cover: plan, author: settings.author, facts: bookFacts(settings, bookPageCount(settings), largePrint) };
}

/** Claude sees every rule its answer breaks and gets one chance to correct it. */
export function writeListing(settings: BookSettings, plan: BookPlan, instructions: string, ask: AskClaude): Promise<Listing> {
  const book = describeBook(settings, plan);
  const schema = listingSchema.superRefine((listing, context) => {
    // The title and author are printed on the cover already, so a new answer cannot change them.
    const failed = checkListing(listing, book).filter(({ name, passed }) => !passed && !/^(Title|Author)/.test(name));
    for (const { name, detail, fix } of failed) context.addIssue({ code: 'custom', message: `${name}: ${detail}. ${fix}` });
  });
  const contents = [...plan.puzzleThemes, ...plan.drawings].map(({ title }) => title).join('; ');
  const input = [
    tag('kind_of_book', settings.kind),
    tag('title', plan.title),
    tag('subtitle', plan.subtitle),
    tag('back_cover_text', plan.backCoverText),
    tag('theme', settings.theme),
    tag('audience', settings.audience),
    ...Object.entries(book.facts).map(([name, value]) => tag(name, value)),
    ...(contents ? [tag('puzzles_or_drawings_inside', contents)] : []),
  ].join('\n');
  return ask({ role: 'write', instructions, input, schema });
}
