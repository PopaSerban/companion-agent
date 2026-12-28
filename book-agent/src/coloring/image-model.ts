import { ApiError, createFalClient } from '@fal-ai/client';
import { z } from 'zod';
import type { ColoringSettings } from '../book.ts';
import { TRIM_SIZES } from '../kdp/rules.ts';

export type ImageRequest = { endpoint: string; input: Record<string, unknown>; maxCostUsd: number };

/** Two steps, so a paid picture can still be collected after a crash. */
export type ImageModel = {
  submit(request: ImageRequest): Promise<string>;
  collect(endpoint: string, requestId: string): Promise<Uint8Array>;
};

/** The model will not make this picture, for example because its rules forbid the scene. */
export class RefusedDrawing extends Error {}

const resultSchema = z.object({ images: z.array(z.object({ url: z.url({ protocol: /^https$/ }) })).min(1) });

/** Pictures from fal.ai. */
export function createFalImageModel(credentials: string): ImageModel {
  const { queue } = createFalClient({ credentials });
  return {
    async submit({ endpoint, input }) {
      return (await queue.submit(endpoint, { input })).request_id;
    },
    async collect(endpoint, requestId) {
      await queue.subscribeToStatus(endpoint, { requestId, logs: false, pollInterval: 3000 });
      const result = await queue.result(endpoint, { requestId }).catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 422) throw new RefusedDrawing(error.message, { cause: error });
        throw error;
      });
      const { images } = resultSchema.parse(result.data);
      const response = await fetch(images[0]!.url);
      if (!response.ok) throw new Error(`The finished drawing could not be downloaded (${response.status}).`);
      return new Uint8Array(await response.arrayBuffer());
    },
  };
}

/**
 * Chosen by comparing four models on the same ten scenes. GPT Image drew the clearest bold shapes,
 * Nano Banana the best fine detail. The costs are upper estimates for these sizes, not list prices.
 */
export function imageRequest({ detail, trim }: Pick<ColoringSettings, 'detail' | 'trim'>, prompt: string): ImageRequest {
  const { width, height } = TRIM_SIZES[trim];
  const isSquare = width === height;
  if (detail === 'simple') {
    const size = { width: 1536, height: isSquare ? 1536 : 2048 };
    return {
      endpoint: 'openai/gpt-image-2.6/sunburst/text-to-image',
      input: { prompt, image_size: size, quality: 'high' },
      maxCostUsd: 0.2,
    };
  }
  return {
    endpoint: 'google/nano-banana-3',
    input: { prompt, aspect_ratio: isSquare ? '1:1' : '3:4', resolution: '2K' },
    maxCostUsd: 0.1,
  };
}
