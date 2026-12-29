import { ApiError, createFalClient } from '@fal-ai/client';
import { z } from 'zod';
import { interiorPageSize, TRIM_SIZES } from '../kdp/rules.ts';
import type { DrawingStyle } from './prompt.ts';

export type ImageRequest = { endpoint: string; input: Record<string, unknown>; maxCostUsd: number };

/** Two steps, so a paid picture can still be collected after a crash. */
export type ImageModel = {
  submit(request: ImageRequest): Promise<string>;
  collect(endpoint: string, requestId: string): Promise<Uint8Array>;
  /** Puts a picture where the model can read it, for one day. Gives back its link. */
  lend(png: Uint8Array): Promise<string>;
};

/** The model will not make this picture, for example because its rules forbid the scene. */
export class RefusedDrawing extends Error {}

const resultSchema = z.object({ images: z.array(z.object({ url: z.url({ protocol: /^https$/ }) })).min(1) });

/** Pictures from fal.ai. */
export function createFalImageModel(credentials: string): ImageModel {
  const { queue, storage } = createFalClient({ credentials });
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
    lend: (png) => storage.upload(new Blob([new Uint8Array(png)], { type: 'image/png' }), { lifecycle: { expiresIn: '1d' } }),
  };
}

/** Nano Banana knows only named shapes. */
const SHAPES = { '2:3': 2 / 3, '3:4': 3 / 4, '4:5': 4 / 5, '1:1': 1 };

/** GPT Image wants sizes in steps of 16. */
const nearestStep = (pixels: number) => Math.round(pixels / 16) * 16;

/**
 * Chosen by comparing four models on the same ten scenes. GPT Image drew the clearest bold shapes,
 * Nano Banana the best fine detail. The costs are upper estimates for these sizes, not list prices.
 * Both can follow a reference picture.
 */
export function imageRequest({ detail, trim, bleed }: Omit<DrawingStyle, 'audience'>, prompt: string, reference?: string): ImageRequest {
  const ratio = pictureRatio(trim, bleed);
  const pictures = reference && { image_urls: [reference] };
  if (detail === 'simple') {
    const size = ratio === 1 ? { width: 1536, height: 1536 } : { width: nearestStep(2048 * ratio), height: 2048 };
    return {
      endpoint: `openai/gpt-image-2.6/sunburst/${reference ? 'edit' : 'text-to-image'}`,
      input: { prompt, image_size: size, quality: 'high', ...pictures },
      maxCostUsd: 0.2,
    };
  }
  const [shape] = Object.entries(SHAPES).sort(([, a], [, b]) => Math.abs(a - ratio) - Math.abs(b - ratio))[0]!;
  return {
    endpoint: `google/nano-banana-3${reference ? '/edit' : ''}`,
    input: { prompt, aspect_ratio: shape, resolution: '2K', ...pictures },
    maxCostUsd: 0.1,
  };
}

/** Width through height. With bleed, a drawing should lose as little as possible at the edges. */
function pictureRatio(trim: DrawingStyle['trim'], bleed = false): number {
  if (bleed) {
    const page = interiorPageSize(trim, true);
    return page.width / page.height;
  }
  const { width, height } = TRIM_SIZES[trim];
  return width === height ? 1 : 3 / 4;
}
