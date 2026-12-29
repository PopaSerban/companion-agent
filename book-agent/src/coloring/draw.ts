import type { Drawing } from '../book.ts';
import type { BookFolder, ImageOrder } from '../run/book-folder.ts';
import { imageRequest, RefusedDrawing, type ImageModel } from './image-model.ts';
import { findDrawingProblems } from './line-art.ts';
import { imagePrompt, type DrawingStyle } from './prompt.ts';

/** Pays for pictures, up to a limit for the whole book. */
export type Spending = { maxCostUsd: number; model: ImageModel };
type Scene = { number: number; scene: string };
type Orders = { folder: BookFolder; model: ImageModel; orders: ImageOrder[]; log: (line: string) => void };

/** How many drawings may be made one by one to find a reference for the others. */
const REFERENCE_TRIES = 3;

/**
 * Orders the drawings that are missing and waits for them. Finished ones are files, so they are never paid twice.
 * In a book with one look, the first good drawing is the reference for the others.
 */
export async function drawMissing(
  style: DrawingStyle, drawings: readonly Drawing[], folder: BookFolder, spending: Spending | undefined,
  log: (line: string) => void,
): Promise<void> {
  const existing = await folder.listDrawings();
  const missing = drawings.flatMap(({ scene }, index) => (existing.has(index + 1) ? [] : [{ number: index + 1, scene }]));
  if (missing.length === 0) return;

  const orders = await folder.readImageOrders();
  const unordered = missing.filter(({ number }) => !orders.some((order) => order.state === 'ordered' && order.number === number));
  const spent = sum(orders);
  const needed = spent + sum(unordered.map(({ scene }) => imageRequest(style, imagePrompt(style, scene))));
  if (!spending || needed > spending.maxCostUsd + 0.001) {
    throw new Error(
      `${missing.length} drawings are missing. The book may cost up to $${needed.toFixed(2)} in total on fal.ai, ` +
        `of which $${spent.toFixed(2)} was already ordered. Build again with --image-cost ${needed.toFixed(2)}, ` +
        `or put your own drawings in ${folder.path}/drawings, named 01.png, 02.png and so on.`,
    );
  }

  const context = { folder, model: spending.model, orders, log };
  let reference = style.look && (await findReference(folder));
  for (let attempt = 1; style.look && !reference && unordered.length > 0 && attempt <= REFERENCE_TRIES; attempt++) {
    await order(context, style, [unordered.shift()!]);
    await collect(context);
    reference = await findReference(folder);
  }
  await order(context, style, unordered, reference && (await spending.model.lend(reference)));
  await collect(context);
}

/** The first drawing without a flaw. */
async function findReference(folder: BookFolder): Promise<Uint8Array | undefined> {
  const numbers = [...(await folder.listDrawings()).keys()].sort((a, b) => a - b);
  for (const number of numbers) {
    const drawing = await folder.readDrawing(number);
    if ((await findDrawingProblems(drawing)).length === 0) return drawing;
  }
  return undefined;
}

async function order({ folder, model, orders }: Orders, style: DrawingStyle, scenes: readonly Scene[], reference?: string): Promise<void> {
  for (const { number, scene } of scenes) {
    const request = imageRequest(style, imagePrompt(style, scene, reference !== undefined), reference);
    const { endpoint, maxCostUsd } = request;
    // Counted before it is sent, so a crash can never hide a cost.
    const entry: ImageOrder = { number, endpoint, maxCostUsd, at: new Date().toISOString(), state: 'unconfirmed' };
    orders.push(entry);
    await folder.saveImageOrders(orders);
    const requestId = await model.submit(request);
    Object.assign(entry, { requestId, state: 'ordered' });
    await folder.saveImageOrders(orders);
  }
}

async function collect({ folder, model, orders, log }: Orders): Promise<void> {
  let saved = 0;
  const open = orders.filter(({ state }) => state === 'ordered');
  const results = await Promise.allSettled(open.map(async (entry) => {
    const drawing = await model.collect(entry.endpoint, entry.requestId!).catch((error: unknown) => {
      // Asking for the same picture again would fail again, so the next build orders a new one.
      if (error instanceof RefusedDrawing) entry.state = 'refused';
      throw error;
    });
    await folder.saveDrawing(entry.number, drawing);
    entry.state = 'saved';
    log(`Drawing ${++saved} of ${open.length} is ready`);
  }));
  await folder.saveImageOrders(orders);
  const failures = results.flatMap((result) => (result.status === 'rejected' ? [String(result.reason)] : []));
  if (failures.length > 0) throw new Error(`${failures.length} drawings failed. Build again to retry.\n${failures.join('\n')}`);
}

function sum(costs: readonly { maxCostUsd: number }[]): number {
  return costs.reduce((total, { maxCostUsd }) => total + maxCostUsd, 0);
}
