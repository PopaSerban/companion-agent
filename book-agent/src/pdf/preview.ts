import { createCanvas } from '@napi-rs/canvas';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

export type Preview = { pageNumber: number; png: Uint8Array; width: number; height: number };

/** Draws one page at a time, so a long book never sits in memory as images. */
export async function* drawPreviews(pdf: Uint8Array, width: number): AsyncGenerator<Preview> {
  // The reader takes ownership of its buffer and refuses Node's Buffer, so it gets a copy.
  const task = getDocument({ data: new Uint8Array(pdf), verbosity: 0 });
  try {
    const document = await task.promise;
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      const page = await document.getPage(pageNumber);
      const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
      const height = Math.round(viewport.height);
      const canvas = createCanvas(width, height);
      // The canvas package has its own types, but draws like a browser canvas.
      await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport }).promise;
      yield { pageNumber, png: await canvas.encode('png'), width, height };
      page.cleanup();
    }
  } finally {
    await task.destroy();
  }
}
