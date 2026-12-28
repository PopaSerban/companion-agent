import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { authorSchema } from '../book.ts';

const savedSchema = z.strictObject({ author: authorSchema });
const FILE = 'author.json';

/** The name for new books. Like git's user.name, it is set once and any book can use another. */
export async function readDefaultAuthor(booksRoot: string): Promise<string | undefined> {
  const path = join(booksRoot, FILE);
  const text = await readFile(path, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  if (text === undefined) return undefined;
  try {
    return savedSchema.parse(JSON.parse(text)).author;
  } catch (error) {
    throw new Error(`${path} is not valid. Set the name again with "author".`, { cause: error });
  }
}

export async function saveDefaultAuthor(booksRoot: string, author: string): Promise<void> {
  await mkdir(booksRoot, { recursive: true });
  await writeFile(join(booksRoot, FILE), `${JSON.stringify({ author }, null, 2)}\n`);
}
