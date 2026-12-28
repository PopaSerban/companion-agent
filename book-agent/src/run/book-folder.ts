import { appendFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import {
  bookPlanSchema, bookSettingsSchema, puzzleWordsSchema, type BookPlan, type BookSettings, type PuzzleWords,
} from '../book.ts';
import type { CallRecord } from '../claude.ts';
import { checkSchema } from '../preflight/check.ts';

/** Books made before there were other kinds do not name theirs. */
const savedSettingsSchema = z.preprocess(
  (saved) => (saved instanceof Object ? { kind: 'word-search', ...saved } : saved),
  bookSettingsSchema,
);
const checksSchema = z.strictObject({ interior: z.array(checkSchema), cover: z.array(checkSchema) });
export type BookChecks = z.infer<typeof checksSchema>;

/** Everything a build leaves behind. */
export type FinishedBook = {
  settings: BookSettings;
  plan: BookPlan;
  checks: BookChecks;
  calls: CallRecord[];
  interior: Uint8Array;
  cover: Uint8Array;
  report: Uint8Array;
};

/** One book on disk. Finished steps are files, so a second build skips them. */
export class BookFolder {
  readonly path: string;

  constructor(root: string, slug: string) {
    this.path = join(root, slug);
  }

  async create(settings: BookSettings): Promise<void> {
    await mkdir(this.path, { recursive: true });
    if (await this.#readJson('book.json', savedSettingsSchema)) {
      throw new Error(`${this.path} already holds a book. Choose another name or build that one.`);
    }
    await this.#writeJson('book.json', settings);
  }

  async readSettings(): Promise<BookSettings> {
    const settings = await this.#readJson('book.json', savedSettingsSchema);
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

  saveChecks(checks: BookChecks): Promise<void> {
    return this.#writeJson('checks.json', checks);
  }

  async readFinished(): Promise<FinishedBook> {
    const settings = await this.readSettings();
    const [plan, checks] = [await this.readPlan(), await this.#readJson('checks.json', checksSchema)];
    // A build writes the report last, so without it the other files may be old or missing.
    const report = await this.#readBytes('report.md');
    const [interior, cover] = [await this.#readBytes('interior.pdf'), await this.#readBytes('cover.pdf')];
    if (!plan || !checks || !report || !interior || !cover) {
      throw new Error(`The book in ${this.path} is not finished. Run "build" first.`);
    }
    return { settings, plan, checks, calls: await this.readCalls(), interior, cover, report };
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
    return (await this.#readBytes(name))?.toString('utf8');
  }

  async #readBytes(name: string): Promise<Buffer | undefined> {
    try {
      return await readFile(join(this.path, name));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
      throw error;
    }
  }

  #writeJson(name: string, value: unknown): Promise<void> {
    return this.write(name, `${JSON.stringify(value, null, 2)}\n`);
  }
}
