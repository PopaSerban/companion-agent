import type { AskClaude } from '../claude.ts';
import type { Check } from '../preflight/check.ts';
import { loadListingPrompt } from '../prompts.ts';
import type { BookFolder } from '../run/book-folder.ts';
import { checkListing } from './check.ts';
import { formatListing } from './format.ts';
import { describeBook, writeListing } from './write.ts';

/** Writes listing.md. A saved listing is kept and checked again, so a person may correct it by hand. */
export async function makeListing(folder: BookFolder, ask: AskClaude, log: (line: string) => void): Promise<Check[]> {
  const { settings, plan } = await folder.readFinished();
  let listing = await folder.readListing();
  if (!listing) {
    log('Writing the description and keywords');
    listing = await writeListing(settings, plan, await loadListingPrompt(), ask);
    await folder.saveListing(listing);
  }
  const checks = checkListing(listing, describeBook(settings, plan));
  await folder.write('listing.md', formatListing(settings, plan, listing, checks));
  return checks.filter(({ passed }) => !passed);
}
