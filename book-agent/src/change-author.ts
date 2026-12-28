import { buildBook, type BuildResult } from './build.ts';
import type { AskClaude } from './claude.ts';
import { makeListing } from './listing/make.ts';
import type { BookFolder } from './run/book-folder.ts';

/**
 * Puts another name on a book. The words and drawings are kept, so a finished book only has its
 * files made again. Returns nothing for a book that was never finished.
 */
export async function changeAuthor(
  folder: BookFolder, author: string, ask: AskClaude, log: (line: string) => void,
): Promise<BuildResult | undefined> {
  const isFinished = await folder.readFinished().then(() => true, () => false);
  await folder.saveSettings({ ...(await folder.readSettings()), author });
  if (!isFinished) return undefined;

  const result = await buildBook(folder, ask, log);
  if (!(await folder.readListing())) return result;
  return { ...result, failedChecks: [...result.failedChecks, ...(await makeListing(folder, ask, log))] };
}
