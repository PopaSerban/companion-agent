import { setTimeout as sleep } from 'node:timers/promises';
import { ApiError, createFalClient, type FalClient } from '@fal-ai/client';
import { z } from 'zod';
import { HttpError } from '../http/errors.ts';
import { pixelsWithBleed, type BookSize } from './bookSizes.ts';
import type { Audience } from './prompts.ts';

export type ImageOrder = { endpoint: string; input: Record<string, unknown> };

/** Lets a caller remember an order, and collect it later instead of paying for a new one. */
export type Receipt = { requestId?: string; onOrdered(requestId: string): void };

/** Draws pictures. Tests replace it, because every picture costs money. */
export interface ImageModel {
  draw(order: ImageOrder, signal: AbortSignal, receipt?: Receipt): Promise<Buffer>;
  /** Puts a picture where the model can read it, for one day. Gives back its link. */
  lend(picture: Buffer, type: string): Promise<string>;
}

/** GPT Image wants sizes in steps of 16. */
const nearestStep = (pixels: number) => Math.round(pixels / 16) * 16;

/** Nano Banana knows only named shapes. */
const SHAPES = { '2:3': 2 / 3, '3:4': 3 / 4, '4:5': 4 / 5, '1:1': 1 };
const nearestShape = (ratio: number) =>
  Object.entries(SHAPES).sort(([, a], [, b]) => Math.abs(a - ratio) - Math.abs(b - ratio))[0]![0];

/**
 * Chosen in a test of four models on the same ten scenes. GPT Image drew the clearest bold shapes
 * (about $0.07 a page), Nano Banana the best fine detail (about $0.08 a page). Both can follow a reference picture.
 */
export function coloringPageOrder(audience: Audience, prompt: string, { reference, fills }: { reference?: string | undefined; fills?: BookSize | undefined } = {}): ImageOrder {
  const { width, height } = fills ? pixelsWithBleed(fills) : { width: 3, height: 4 };
  const pictures = reference && { image_urls: [reference] };
  if (audience === 0) {
    return {
      endpoint: `openai/gpt-image-2.6/sunburst/${reference ? 'edit' : 'text-to-image'}`,
      input: { prompt, image_size: { width: nearestStep((2048 * width) / height), height: 2048 }, quality: 'high', ...pictures },
    };
  }
  return { endpoint: `google/nano-banana-3${reference ? '/edit' : ''}`, input: { prompt, aspect_ratio: nearestShape(width / height), resolution: '2K', ...pictures } };
}

const Picture = z.object({ url: z.string().url().startsWith('https://') });
/** Models that always make one picture call it `image`. */
const Result = z.union([
  z.object({ images: z.array(Picture).min(1) }).transform(({ images }) => images[0]!),
  z.object({ image: Picture }).transform(({ image }) => image),
]);
const LONGEST_WAIT_MS = 10 * 60_000;
const COLLECT_TRIES = 3;

function explainRefusal(error: unknown): never {
  if (error instanceof ApiError && error.status === 422) {
    throw new HttpError(422, 'picture_refused', 'The image model refused this. Try other words or another picture. Your credits are back.');
  }
  throw error;
}

export class FalImageModel implements ImageModel {
  private readonly fal: FalClient;

  constructor(credentials: string) {
    this.fal = createFalClient({ credentials });
  }

  async draw({ endpoint, input }: ImageOrder, signal: AbortSignal, receipt?: Receipt): Promise<Buffer> {
    const requestId = receipt?.requestId ?? (await this.fal.queue.submit(endpoint, { input, abortSignal: signal })).request_id;
    receipt?.onOrdered(requestId);
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.collect(endpoint, requestId, signal);
      } catch (error) {
        // The picture is already paid for, so a lost connection asks for the same one again.
        if (!(error instanceof TypeError) || attempt === COLLECT_TRIES || signal.aborted) throw error;
        await sleep(1_000 * attempt, undefined, { signal });
      }
    }
  }

  private async collect(endpoint: string, requestId: string, signal: AbortSignal): Promise<Buffer> {
    const { queue } = this.fal;
    await queue.subscribeToStatus(endpoint, { requestId, pollInterval: 3_000, timeout: LONGEST_WAIT_MS, abortSignal: signal });
    const { data } = await queue.result(endpoint, { requestId, abortSignal: signal }).catch(explainRefusal);

    const response = await fetch(Result.parse(data).url, { signal });
    if (!response.ok) throw new TypeError(`Could not download the picture (${response.status})`);
    return Buffer.from(await response.arrayBuffer());
  }

  lend(picture: Buffer, type: string): Promise<string> {
    return this.fal.storage.upload(new Blob([new Uint8Array(picture)], { type }), { lifecycle: { expiresIn: '1d' } });
  }
}
