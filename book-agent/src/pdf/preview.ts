import { createCanvas, type Canvas } from '@napi-rs/canvas';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

export type Preview = { pageNumber: number; webp: Uint8Array; width: number; height: number };

/** On line drawings and letters, WebP is three to six times smaller than PNG and looks the same at this quality. */
const QUALITY = 75;

export async function* drawPreviews(pdf: Uint8Array, width: number): AsyncGenerator<Preview> {
  for await (const { pageNumber, canvas } of drawPages(pdf, width)) {
    yield { pageNumber, webp: await canvas.encode('webp', QUALITY), width: canvas.width, height: canvas.height };
  }
}

/** For the cover, sharp enough for print at the size they have there. */
export async function drawJpegs(pdf: Uint8Array, width: number, pageNumbers: readonly number[]): Promise<Uint8Array[]> {
  const files: Uint8Array[] = [];
  for await (const { canvas } of drawPages(pdf, width, pageNumbers)) files.push(await canvas.encode('jpeg', 90));
  return files;
}

/** Draws one page at a time, so a long book never sits in memory as images. */
async function* drawPages(pdf: Uint8Array, width: number, only?: readonly number[]): AsyncGenerator<{ pageNumber: number; canvas: Canvas }> {
  // The reader takes ownership of its buffer and refuses Node's Buffer, so it gets a copy.
  const task = getDocument({ data: new Uint8Array(pdf), verbosity: 0 });
  try {
    const document = await task.promise;
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      if (only && !only.includes(pageNumber)) continue;
      const page = await document.getPage(pageNumber);
      const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
      const height = Math.round(viewport.height);
      const canvas = createCanvas(width, height);
      // The canvas package has its own types, but draws like a browser canvas.
      await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport }).promise;
      yield { pageNumber, canvas };
      page.cleanup();
    }
  } finally {
    await task.destroy();
  }
}
