import { checkAnyInterior, type Check, type InteriorFormat } from './check.ts';
import { readImages } from './read-images.ts';
import { readPdf } from './read-pdf.ts';

/**
 * Checks the inside of any paperback against the KDP rules. It knows nothing about the title or the contents.
 * A picture that is cropped by the PDF counts with its full size, so crop the picture itself.
 */
export async function checkInteriorPdf(pdf: Uint8Array, format: InteriorFormat): Promise<Check[]> {
  return checkAnyInterior(await readPdf(pdf), await readImages(pdf), format);
}
