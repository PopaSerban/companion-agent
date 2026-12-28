import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import { dirname } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { checksumOf, type MODEL } from './model.ts';

type ModelFile = Pick<typeof MODEL, 'url' | 'sha256' | 'path'>;

/** Gets the model once. A file with another checksum is never put in place. */
export async function downloadModel({ url, sha256, path }: ModelFile): Promise<'ready' | 'downloaded'> {
  if (existsSync(path) && (await checksumOf(path)) === sha256) return 'ready';
  await mkdir(dirname(path), { recursive: true });
  const unfinished = `${path}.part`;
  try {
    const response = await fetch(url);
    if (!response.ok || !response.body) throw new Error(`The download failed (${response.status}).`);
    await pipeline(response.body, createWriteStream(unfinished));
    if ((await checksumOf(unfinished)) !== sha256) throw new Error('The downloaded file has another checksum than expected.');
    await rename(unfinished, path);
  } finally {
    await rm(unfinished, { force: true });
  }
  return 'downloaded';
}
