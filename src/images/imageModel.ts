import { createFalClient } from '@fal-ai/client';
import { z } from 'zod';
import type { Audience } from './prompts.ts';

export type ImageOrder = { endpoint: string; input: Record<string, unknown> };

/** Draws pictures. Tests replace it, because every picture costs money. */
export interface ImageModel {
  draw(order: ImageOrder, signal: AbortSignal): Promise<Buffer>;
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

const Result = z.object({ images: z.array(z.object({ url: z.string().url().startsWith('https://') })).min(1) });
const LONGEST_WAIT_MS = 10 * 60_000;

export class FalImageModel implements ImageModel {
  private readonly queue: ReturnType<typeof createFalClient>['queue'];

  constructor(credentials: string) {
    this.queue = createFalClient({ credentials }).queue;
  }

  async draw({ endpoint, input }: ImageOrder, signal: AbortSignal): Promise<Buffer> {
    const { request_id: requestId } = await this.queue.submit(endpoint, { input, abortSignal: signal });
    await this.queue.subscribeToStatus(endpoint, { requestId, pollInterval: 3_000, timeout: LONGEST_WAIT_MS, abortSignal: signal });
    const { data } = await this.queue.result(endpoint, { requestId, abortSignal: signal });

    const response = await fetch(Result.parse(data).images[0]!.url, { signal });
    if (!response.ok) throw new Error(`Could not download the picture (${response.status})`);
    return Buffer.from(await response.arrayBuffer());
  }
}
