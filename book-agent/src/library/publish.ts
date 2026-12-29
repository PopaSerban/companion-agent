import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { hasDrawings } from '../book.ts';
import { drawPreviews } from '../pdf/preview.ts';
import type { Check } from '../preflight/check.ts';
import type { BookFolder, FinishedBook } from '../run/book-folder.ts';

const BUCKET = 'books';
/** Keeps storage small. Every book can be uploaded again from its folder. */
const MAX_ONLINE_BOOKS = 4;
const COVER_WIDTH = 800;
const PAGE_WIDTH = 600;
/** A run still open after this long belongs to a program that crashed. */
const ABANDONED_AFTER_MS = 60 * 60 * 1000;

type Asset = {
  kind: 'interior_pdf' | 'cover_pdf' | 'cover_preview' | 'page_preview' | 'preflight_report';
  file: string;
  type: string;
  bytes: Uint8Array;
  page_number?: number;
  width_px?: number;
  height_px?: number;
  check_result?: Check[];
};
type OnlineBook = { id: string; slug: string; title: string | null; created_at: string };
type Ids = { owner_id: string; book_id: string; run_id: string };

/**
 * Uploads a built book, so that its owner sees it in the web app. When there are too many books, the oldest
 * ones go, but only if `hasOriginal` finds them on this computer.
 */
export async function publishBook(
  folder: BookFolder,
  database: SupabaseClient,
  ownerId: string,
  hasOriginal: (slug: string) => Promise<boolean>,
  log: (line: string) => void,
): Promise<{ bookId: string; passed: boolean }> {
  const book = await folder.readFinished();
  const surplus = await findSurplusBooks(database, ownerId, book.settings.slug);
  for (const { slug, title } of surplus) {
    if (await hasOriginal(slug)) continue;
    throw new Error(
      `Only ${MAX_ONLINE_BOOKS} books stay online, so "${title ?? slug}" would be removed, but its original is not on this computer.`,
    );
  }
  const bookId = await saveBook(database, ownerId, book);
  const runId = await startRun(database, ownerId, bookId);
  const ids = { owner_id: ownerId, book_id: bookId, run_id: runId };

  try {
    const rows = [];
    let pageCount = 0;
    for await (const asset of assetsOf(book)) {
      rows.push(await upload(database, ids, asset));
      if (asset.kind === 'page_preview') pageCount++;
    }
    log(`Uploaded ${rows.length} files`);
    // Added together at the end, so the web app never shows half a book.
    succeed(await database.from('book_assets').insert(rows));
    await saveNewCalls(database, ids, book);

    // Before the run is closed, so that no other upload of this book can start in between.
    await removeEarlierFiles(database, ids).catch(() =>
      log('Some files of an earlier upload are still there. The next upload removes them.'));

    const passed = [...book.checks.interior, ...book.checks.cover].every((check) => check.passed);
    await finishRun(database, runId, { status: 'succeeded' });
    succeed(await database.from('books').update({ status: passed ? 'ready' : 'failed', page_count: pageCount }).eq('id', bookId));
    await removeBooks(database, ownerId, surplus, log);
    return { bookId, passed };
  } catch (error) {
    // Keeps the first error, even if the database cannot be reached either.
    const message = error instanceof Error ? error.message : String(error);
    await finishRun(database, runId, { status: 'failed', error: message }).catch(() => {});
    await database.from('books').update({ status: 'failed' }).eq('id', bookId);
    throw error;
  }
}

/** The oldest books that must go to make room for this one. */
async function findSurplusBooks(database: SupabaseClient, ownerId: string, slug: string): Promise<OnlineBook[]> {
  const others: OnlineBook[] = succeed(
    await database.from('books').select('id, slug, title, created_at').eq('owner_id', ownerId).neq('slug', slug),
  );
  const oldestFirst = others.toSorted((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  return oldestFirst.slice(0, Math.max(0, others.length - (MAX_ONLINE_BOOKS - 1)));
}

/** The files go first: without the book's row, nothing would point to files that are left over. */
async function removeBooks(
  database: SupabaseClient, ownerId: string, books: readonly OnlineBook[], log: (line: string) => void,
): Promise<void> {
  for (const { id, slug, title } of books) {
    const name = `"${title ?? slug}"`;
    try {
      await removeRunFiles(database, `${ownerId}/${id}`);
      succeed(await database.from('books').delete().eq('id', id).select('id'));
      log(`Removed ${name} from the web app to make room. Its original is still in the "${slug}" folder.`);
    } catch {
      log(`${name} could not be removed. The next upload tries again.`);
    }
  }
}

async function saveBook(database: SupabaseClient, ownerId: string, { settings, plan }: FinishedBook): Promise<string> {
  const row = {
    owner_id: ownerId,
    slug: settings.slug,
    type: settings.kind.replace('-', '_'),
    title: plan.title,
    subtitle: plan.subtitle,
    trim_size: settings.trim,
    paper: settings.paper,
    status: 'building',
    ai_disclosure: { text: true, images: hasDrawings(settings), translations: false },
  };
  const { id } = succeed(await database.from('books').upsert(row, { onConflict: 'owner_id,slug' }).select('id').single());
  return id;
}

async function startRun(database: SupabaseClient, ownerId: string, bookId: string): Promise<string> {
  const now = Date.now();
  succeed(
    await database
      .from('book_runs')
      .update({ status: 'failed', error: 'Stopped before it finished.', finished_at: new Date(now).toISOString() })
      .eq('book_id', bookId)
      .eq('status', 'running')
      .lt('started_at', new Date(now - ABANDONED_AFTER_MS).toISOString()),
  );
  const run = { book_id: bookId, owner_id: ownerId, current_step: 'upload' };
  const result = await database.from('book_runs').insert(run).select('id').single();
  if (result.error?.code === '23505') throw new Error('This book is already being uploaded. Try again when that is done.');
  return succeed(result).id;
}

/** Keeps storage small: the web app only shows the newest files, and older ones can be built again. */
async function removeEarlierFiles(database: SupabaseClient, { owner_id, book_id, run_id }: Ids): Promise<void> {
  succeed(await database.from('book_assets').delete().eq('book_id', book_id).neq('run_id', run_id).select('id'));
  await removeRunFiles(database, `${owner_id}/${book_id}`, run_id);
}

async function removeRunFiles(database: SupabaseClient, bookPath: string, runToKeep?: string): Promise<void> {
  // The list comes from the storage itself, because an upload that failed left files without rows.
  const bucket = database.storage.from(BUCKET);
  const runs = succeed(await bucket.list(bookPath, { limit: 1000 })).filter(({ name }) => name !== runToKeep);
  for (const { name } of runs) {
    const files = succeed(await bucket.list(`${bookPath}/${name}`, { limit: 1000 }));
    succeed(await bucket.remove(files.map((file) => `${bookPath}/${name}/${file.name}`)));
  }
}

async function finishRun(
  database: SupabaseClient,
  runId: string,
  outcome: { status: 'succeeded' } | { status: 'failed'; error: string },
): Promise<void> {
  const row = { ...outcome, current_step: null, finished_at: new Date().toISOString() };
  succeed(await database.from('book_runs').update(row).eq('id', runId));
}

async function* assetsOf({ interior, cover, report, checks }: FinishedBook): AsyncGenerator<Asset> {
  yield { kind: 'interior_pdf', file: 'interior.pdf', type: 'application/pdf', bytes: interior, check_result: checks.interior };
  yield { kind: 'cover_pdf', file: 'cover.pdf', type: 'application/pdf', bytes: cover, check_result: checks.cover };
  yield { kind: 'preflight_report', file: 'report.md', type: 'text/markdown', bytes: report };
  for await (const { webp, width, height } of drawPreviews(cover, COVER_WIDTH)) {
    yield { kind: 'cover_preview', file: 'cover.webp', type: 'image/webp', bytes: webp, width_px: width, height_px: height };
  }
  for await (const { pageNumber, webp, width, height } of drawPreviews(interior, PAGE_WIDTH)) {
    const file = `page-${String(pageNumber).padStart(3, '0')}.webp`;
    yield { kind: 'page_preview', file, type: 'image/webp', bytes: webp, page_number: pageNumber, width_px: width, height_px: height };
  }
}

async function upload(database: SupabaseClient, ids: Ids, { file, type, bytes, ...details }: Asset) {
  const path = `${ids.owner_id}/${ids.book_id}/${ids.run_id}/${file}`;
  succeed(await database.storage.from(BUCKET).upload(path, bytes, { contentType: type }));
  return {
    ...ids,
    // Every row needs the same columns when they are inserted together.
    page_number: null,
    width_px: null,
    height_px: null,
    check_result: null,
    ...details,
    storage_path: path,
    mime_type: type,
    byte_size: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  };
}

/** The folder keeps every call ever made, so calls from an earlier upload are skipped. */
async function saveNewCalls(database: SupabaseClient, ids: Ids, { calls }: FinishedBook): Promise<void> {
  const saved = succeed(await database.from('model_calls').select('created_at').eq('book_id', ids.book_id));
  const savedTimes = new Set(saved.map(({ created_at }) => Date.parse(created_at)));
  const rows = calls
    .filter(({ at }) => !savedTimes.has(Date.parse(at)))
    .map((call) => ({
      ...ids,
      role: call.role,
      model: call.model,
      prompt_version: call.promptVersion,
      input_tokens: call.inputTokens,
      output_tokens: call.outputTokens,
      cost_usd: call.costUsd,
      created_at: call.at,
    }));
  if (rows.length > 0) succeed(await database.from('model_calls').insert(rows));
}

function succeed<T>({ data, error }: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (error) throw new Error(error.message);
  return data as NonNullable<T>;
}
