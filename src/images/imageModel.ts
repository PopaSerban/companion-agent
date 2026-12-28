import { ApiError, createFalClient, type FalClient } from '@fal-ai/client';
import { z } from 'zod';
import { HttpError } from '../http/errors.ts';
import type { Audience } from './prompts.ts';

export type ImageOrder = { endpoint: string; input: Record<string, unknown> };

/** Draws pictures. Tests replace it, because every picture costs money. */
export interface ImageModel {
  draw(order: ImageOrder, signal: AbortSignal): Promise<Buffer>;
  /** Puts a picture where the model can read it, for one day. Gives back its link. */
  lend(picture: Buffer, type: string): Promise<string>;
}

/**
 * Chosen in a test of four models on the same ten scenes. GPT Image drew the clearest bold shapes
 * (about $0.07 a page), Nano Banana the best fine detail (about $0.08 a page).
 */
export function coloringPageOrder(audience: Audience, prompt: string): ImageOrder {
  if (audience === 0) {
    return {
      endpoint: 'openai/gpt-image-2.6/sunburst/text-to-image',
      input: { prompt, image_size: { width: 1536, height: 2048 }, quality: 'high' },
    };
  }
  return { endpoint: 'google/nano-banana-3', input: { prompt, aspect_ratio: '3:4', resolution: '2K' } };
}

const Picture = z.object({ url: z.string().url().startsWith('https://') });
/** Models that always make one picture call it `image`. */
const Result = z.union([
  z.object({ images: z.array(Picture).min(1) }).transform(({ images }) => images[0]!),
  z.object({ image: Picture }).transform(({ image }) => image),
]);
const LONGEST_WAIT_MS = 10 * 60_000;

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

  async draw({ endpoint, input }: ImageOrder, signal: AbortSignal): Promise<Buffer> {
    const { queue } = this.fal;
    const { request_id: requestId } = await queue.submit(endpoint, { input, abortSignal: signal });
    await queue.subscribeToStatus(endpoint, { requestId, pollInterval: 3_000, timeout: LONGEST_WAIT_MS, abortSignal: signal });
    const { data } = await queue.result(endpoint, { requestId, abortSignal: signal }).catch(explainRefusal);

    const response = await fetch(Result.parse(data).url, { signal });
    if (!response.ok) throw new Error(`Could not download the picture (${response.status})`);
    return Buffer.from(await response.arrayBuffer());
  }

  lend(picture: Buffer, type: string): Promise<string> {
    return this.fal.storage.upload(new Blob([new Uint8Array(picture)], { type }), { lifecycle: { expiresIn: '1d' } });
  }
}
