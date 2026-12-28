import { appendFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { z } from 'zod';
import {
  bookPlanSchema, bookSettingsSchema, puzzleWordsSchema, type BookPlan, type BookSettings, type PuzzleWords,
} from '../book.ts';
import type { CallRecord } from '../claude.ts';

/** One book on disk. Finished steps are files, so a second build skips them. */
export class BookFolder {
  readonly path: string;

  constructor(root: string, slug: string) {
    this.path = join(root, slug);
  }

  async create(settings: BookSettings): Promise<void> {
    await mkdir(this.path, { recursive: true });
    if (await this.#readJson('book.json', bookSettingsSchema)) {
      throw new Error(`${this.path} already holds a book. Choose another name or build that one.`);
    }
    await this.#writeJson('book.json', settings);
  }

  async readSettings(): Promise<BookSettings> {
    const settings = await this.#readJson('book.json', bookSettingsSchema);
    if (!settings) throw new Error(`There is no book in ${this.path}. Create it with "new" first.`);
    return settings;
  }

  readPlan(): Promise<BookPlan | undefined> {
    return this.#readJson('plan.json', bookPlanSchema);
  }

  savePlan(plan: BookPlan): Promise<void> {
    return this.#writeJson('plan.json', plan);
  }

  async readWords(): Promise<PuzzleWords[]> {
    return (await this.#readJson('words.json', puzzleWordsSchema)) ?? [];
  }

  saveWords(words: PuzzleWords[]): Promise<void> {
    return this.#writeJson('words.json', words);
  }

  recordCall(call: CallRecord): Promise<void> {
    return appendFile(join(this.path, 'calls.jsonl'), `${JSON.stringify(call)}\n`);
  }

  async readCalls(): Promise<CallRecord[]> {
    const lines = (await this.#readText('calls.jsonl')) ?? '';
    return lines.split('\n').filter(Boolean).map((line) => JSON.parse(line) as CallRecord);
  }

  /** Writes next to the target first, so an interrupted run never leaves half a file. */
  async write(name: string, content: string | Uint8Array): Promise<void> {
    const target = join(this.path, name);
    await writeFile(`${target}.partial`, content);
    await rename(`${target}.partial`, target);
  }

  async #readJson<T>(name: string, schema: z.ZodType<T>): Promise<T | undefined> {
    const text = await this.#readText(name);
    if (text === undefined) return undefined;
    try {
      return schema.parse(JSON.parse(text));
    } catch (error) {
      throw new Error(`${join(this.path, name)} is not valid.`, { cause: error });
    }
  }

  async #readText(name: string): Promise<string | undefined> {
    try {
      return await readFile(join(this.path, name), 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
      throw error;
    }
  }

  #writeJson(name: string, value: unknown): Promise<void> {
    return this.write(name, `${JSON.stringify(value, null, 2)}\n`);
  }
}
