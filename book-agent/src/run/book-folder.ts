import { appendFile, mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import {
  bookPlanSchema, bookSettingsSchema, puzzleCluesSchema, puzzleTextSchema, puzzleWordsSchema, type BookPlan, type BookSettings, type PuzzleClues, type PuzzleText,
  type PuzzleWords,
} from '../book.ts';
import type { CallRecord } from '../claude.ts';
import { listingSchema, type Listing } from '../listing/listing.ts';
import { checkSchema } from '../preflight/check.ts';
import { editSchema, type Edit } from '../words/edit-words.ts';

/** Books made before there were other kinds do not name theirs. */
const savedSettingsSchema = z.preprocess(
  (saved) => (saved instanceof Object ? { kind: 'word-search', ...saved } : saved),
  bookSettingsSchema,
);
const checksSchema = z.strictObject({ interior: z.array(checkSchema), cover: z.array(checkSchema) });
export type BookChecks = z.infer<typeof checksSchema>;

/** One picture ordered from fal.ai. `unconfirmed` means the order was sent, but no answer came back. */
const imageOrderSchema = z.strictObject({
  number: z.int(),
  endpoint: z.string(),
  maxCostUsd: z.number(),
  at: z.string(),
  requestId: z.string().optional(),
  state: z.enum(['unconfirmed', 'ordered', 'saved', 'refused']),
});
export type ImageOrder = z.infer<typeof imageOrderSchema>;

const DRAWING_FILE = /^(\d+)\.png$/;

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
    await this.saveSettings(settings);
  }

  async readSettings(): Promise<BookSettings> {
    const settings = await this.#readJson('book.json', savedSettingsSchema);
    if (!settings) throw new Error(`There is no book in ${this.path}. Create it with "new" first.`);
    return settings;
  }

  saveSettings(settings: BookSettings): Promise<void> {
    return this.#writeJson('book.json', settings);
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

  /** Exists once the final editor has read the lists. */
  readEdits(): Promise<Edit[] | undefined> {
    return this.#readJson('edits.json', z.array(editSchema));
  }

  saveEdits(edits: Edit[]): Promise<void> {
    return this.#writeJson('edits.json', edits);
  }

  async readClues(): Promise<PuzzleClues[]> {
    return (await this.#readJson('clues.json', puzzleCluesSchema)) ?? [];
  }

  saveClues(clues: PuzzleClues[]): Promise<void> {
    return this.#writeJson('clues.json', clues);
  }

  async readTexts(): Promise<PuzzleText[]> {
    return (await this.#readJson('texts.json', z.array(puzzleTextSchema))) ?? [];
  }

  saveTexts(texts: PuzzleText[]): Promise<void> {
    return this.#writeJson('texts.json', texts);
  }

  readListing(): Promise<Listing | undefined> {
    return this.#readJson('listing.json', listingSchema);
  }

  saveListing(listing: Listing): Promise<void> {
    return this.#writeJson('listing.json', listing);
  }

  recordCall(call: CallRecord): Promise<void> {
    return appendFile(join(this.path, 'calls.jsonl'), `${JSON.stringify(call)}\n`);
  }

  async readCalls(): Promise<CallRecord[]> {
    const lines = (await this.#readText('calls.jsonl')) ?? '';
    return lines.split('\n').filter(Boolean).map((line) => JSON.parse(line) as CallRecord);
  }

  async readImageOrders(): Promise<ImageOrder[]> {
    return (await this.#readJson('image-orders.json', z.array(imageOrderSchema))) ?? [];
  }

  saveImageOrders(orders: ImageOrder[]): Promise<void> {
    return this.#writeJson('image-orders.json', orders);
  }

  /** The numbers of the drawings that are there, from 1. A person may add their own. */
  async listDrawings(): Promise<Map<number, string>> {
    const directory = join(this.path, 'drawings');
    await mkdir(directory, { recursive: true });
    const files = await readdir(directory);
    return new Map(files.flatMap((file) => {
      const number = DRAWING_FILE.exec(file)?.[1];
      return number ? [[Number(number), join('drawings', file)] as const] : [];
    }));
  }

  saveDrawing(number: number, png: Uint8Array): Promise<void> {
    return this.write(join('drawings', `${String(number).padStart(2, '0')}.png`), png);
  }

  async readDrawings(count: number): Promise<Uint8Array[]> {
    const files = await this.listDrawings();
    return Promise.all(Array.from({ length: count }, (_, index) => readFile(join(this.path, files.get(index + 1)!))));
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
