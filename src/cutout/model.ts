import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';

/**
 * BiRefNet lite by Zheng Peng and others, MIT license: https://github.com/ZhengPeng7/BiRefNet
 * The version and the checksum are fixed, so the file can never change without us noticing.
 */
const VERSION = 'de15b22ba131738a16dff04aab8bdf8dc32e3ac1';
export const MODEL = {
  url: `https://huggingface.co/onnx-community/BiRefNet_lite-ONNX/resolve/${VERSION}/onnx/model_fp16.onnx`,
  sha256: 'd39b897ceb16ae654c1731f3dba0cf9b368d9cae74b5a57459b455cc8bfec402',
  megabytes: 115,
  path: join(import.meta.dirname, '../../models/birefnet-lite-fp16.onnx'),
};

export async function checksumOf(path: string): Promise<string> {
  const hash = createHash('sha256');
  await pipeline(createReadStream(path), hash);
  return hash.digest('hex');
}
