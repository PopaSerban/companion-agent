import type { ColoringBook, Drawing } from '../book.ts';
import type { BookFolder, ImageOrder } from '../run/book-folder.ts';
import { imageRequest, RefusedDrawing, type ImageModel } from './image-model.ts';
import { imagePrompt } from './prompt.ts';

/** Pays for pictures, up to a limit for the whole book. */
export type Spending = { maxCostUsd: number; model: ImageModel };

/** Orders the drawings that are missing and waits for them. Finished ones are files, so they are never paid twice. */
export async function drawMissing(
  settings: ColoringBook, drawings: readonly Drawing[], folder: BookFolder, spending: Spending | undefined,
  log: (line: string) => void,
): Promise<void> {
  const existing = await folder.listDrawings();
  const missing = drawings.flatMap(({ scene }, index) => (existing.has(index + 1) ? [] : [{ number: index + 1, scene }]));
  if (missing.length === 0) return;

  const orders = await folder.readImageOrders();
  const waiting = orders.filter(({ state }) => state === 'ordered');
  const unordered = missing.filter(({ number }) => !waiting.some((order) => order.number === number));
  const requests = unordered.map(({ number, scene }) => ({ number, ...imageRequest(settings, imagePrompt(settings, scene)) }));
  const spent = sum(orders);
  const needed = spent + sum(requests);
  if (!spending || needed > spending.maxCostUsd + 0.001) {
    throw new Error(
      `${missing.length} drawings are missing. The book may cost up to $${needed.toFixed(2)} in total on fal.ai, ` +
        `of which $${spent.toFixed(2)} was already ordered. Build again with --max-cost ${needed.toFixed(2)}, ` +
        `or put your own drawings in ${folder.path}/drawings, named 01.png, 02.png and so on.`,
    );
  }

  for (const { number, endpoint, input, maxCostUsd } of requests) {
    // Counted before it is sent, so a crash can never hide a cost.
    const order: ImageOrder = { number, endpoint, maxCostUsd, at: new Date().toISOString(), state: 'unconfirmed' };
    orders.push(order);
    await folder.saveImageOrders(orders);
    const requestId = await spending.model.submit({ endpoint, input, maxCostUsd });
    Object.assign(order, { requestId, state: 'ordered' });
    await folder.saveImageOrders(orders);
  }

  let saved = 0;
  const open = orders.filter(({ state }) => state === 'ordered');
  const results = await Promise.allSettled(open.map(async (order) => {
    const drawing = await spending.model.collect(order.endpoint, order.requestId!).catch((error: unknown) => {
      // Asking for the same picture again would fail again, so the next build orders a new one.
      if (error instanceof RefusedDrawing) order.state = 'refused';
      throw error;
    });
    await folder.saveDrawing(order.number, drawing);
    order.state = 'saved';
    log(`Drawing ${++saved} of ${open.length} is ready`);
  }));
  await folder.saveImageOrders(orders);
  const failures = results.flatMap((result) => (result.status === 'rejected' ? [String(result.reason)] : []));
  if (failures.length > 0) throw new Error(`${failures.length} drawings failed. Build again to retry.\n${failures.join('\n')}`);
}

function sum(costs: readonly { maxCostUsd: number }[]): number {
  return costs.reduce((total, { maxCostUsd }) => total + maxCostUsd, 0);
}
