import { existsSync } from 'node:fs';
import { InferenceSession, Tensor } from 'onnxruntime-node';
import sharp from 'sharp';
import { HttpError } from '../http/errors.ts';
import { MODEL } from './model.ts';

/** Finds what a picture is about. Tests replace it. */
export interface SubjectFinder {
  /** A gray PNG as large as the picture: white is the subject, black the background. */
  findMask(picture: Buffer): Promise<Buffer>;
}

/** The model always looks at a square of this size. */
const SIDE = 1024;
const PIXELS = SIDE * SIDE;
/** Mean and spread of red, green and blue in the pictures that the model learned from. */
const MEAN = [0.485, 0.456, 0.406];
const SPREAD = [0.229, 0.224, 0.225];

/** The picture as the model wants it: all red values, then all green, then all blue. */
export async function toInput(picture: Buffer): Promise<{ values: Float32Array; width: number; height: number }> {
  // Turned upright first, the way a browser shows it.
  const upright = await sharp(picture).rotate().flatten({ background: 'white' }).toColorspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = upright.info;
  const small = await sharp(upright.data, { raw: { width, height, channels } })
    .resize(SIDE, SIDE, { fit: 'fill' })
    .toColorspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });
  const values = new Float32Array(3 * PIXELS);
  for (let channel = 0; channel < 3; channel++) {
    // A gray picture may have one channel only.
    const from = Math.min(channel, small.info.channels - 1);
    for (let pixel = 0; pixel < PIXELS; pixel++) {
      const value = small.data[pixel * small.info.channels + from]! / 255;
      values[channel * PIXELS + pixel] = (value - MEAN[channel]!) / SPREAD[channel]!;
    }
  }
  return { values, width, height };
}

/** The model answers with any number; the sigmoid turns it into 0 (background) to 1 (subject). */
export function toMask(scores: Float32Array, width: number, height: number): Promise<Buffer> {
  const gray = Uint8Array.from(scores, (score) => Math.round(255 / (1 + Math.exp(-score))));
  return sharp(gray, { raw: { width: SIDE, height: SIDE, channels: 1 } })
    .resize(width, height, { fit: 'fill' })
    .toColorspace('b-w')
    .png()
    .toBuffer();
}

/** Runs the model on this computer. No picture leaves it. */
export class LocalSubjectFinder implements SubjectFinder {
  private session?: Promise<InferenceSession>;

  async findMask(picture: Buffer): Promise<Buffer> {
    const session = await this.load();
    const { values, width, height } = await toInput(picture);
    const [input, output] = [session.inputNames[0]!, session.outputNames[0]!];
    const answer = await session.run({ [input]: new Tensor('float32', values, [1, 3, SIDE, SIDE]) }, [output]);
    return toMask(answer[output]!.data as Float32Array, width, height);
  }

  /** Loaded at the first use, because it takes time and memory that many servers never need. */
  private load(): Promise<InferenceSession> {
    if (!existsSync(MODEL.path)) {
      throw new HttpError(503, 'background_removal_off', 'Background removal is not set up on this server yet.');
    }
    this.session ??= InferenceSession.create(MODEL.path).catch((error: unknown) => {
      this.session = undefined;
      throw error;
    });
    return this.session;
  }
}
