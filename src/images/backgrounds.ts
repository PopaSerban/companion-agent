import sharp from 'sharp';
import type { ImageOrder } from './imageModel.ts';

export type BackgroundRequest = { imageUrl: string };

export const BACKGROUND_CREDITS = 1;

/**
 * Compared with Bria on the same photo: both keep every pixel of the subject, and Pixelcut had the
 * crisper fur, was faster and costs less ($0.016 a picture).
 */
export const backgroundOrder = ({ imageUrl }: BackgroundRequest): ImageOrder => ({
  endpoint: 'pixelcut/background-removal',
  input: { image_url: imageUrl, output_format: 'rgba', sync_mode: false },
});

/** Pixelcut reads only JPEG and PNG. */
export async function withoutWebp({ data, type }: { data: Buffer; type: string }): Promise<{ data: Buffer; type: string }> {
  return type === 'image/webp' ? { data: await sharp(data).png().toBuffer(), type: 'image/png' } : { data, type };
}
