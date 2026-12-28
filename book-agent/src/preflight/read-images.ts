import { getDocument, OPS } from '#pdf-reader';
import { POINTS_PER_INCH, type Size } from '../kdp/rules.ts';

/** A picture on a page, in inches from the bottom left corner. */
export type PlacedImage = { pageNumber: number; left: number; right: number; bottom: number; top: number; dpi: number };

type Matrix = [number, number, number, number, number, number];
const UNCHANGED: Matrix = [1, 0, 0, 1, 0, 0];

/** Finds where every picture is and how sharp it prints, by following the drawing steps of each page. */
export async function readImages(bytes: Uint8Array): Promise<PlacedImage[]> {
  // The reader takes ownership of its buffer, so it gets a copy.
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  const document = await task.promise;
  const images: PlacedImage[] = [];
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
    const page = await document.getPage(pageNumber);
    const { fnArray, argsArray } = await page.getOperatorList();
    let matrix = UNCHANGED;
    const saved: Matrix[] = [];
    fnArray.forEach((step, index) => {
      const values = argsArray[index] as unknown[];
      if (step === OPS.save) saved.push(matrix);
      else if (step === OPS.restore) matrix = saved.pop() ?? UNCHANGED;
      else if (step === OPS.transform) matrix = multiply(matrix, Array.from(values as number[]) as Matrix);
      else if (step === OPS.paintFormXObjectBegin) {
        saved.push(matrix);
        if (values[0]) matrix = multiply(matrix, Array.from(values[0] as number[]) as Matrix);
      } else if (step === OPS.paintFormXObjectEnd) matrix = saved.pop() ?? UNCHANGED;
      else if (step === OPS.paintImageXObject) {
        const [, width, height] = values as [string, number, number];
        images.push(placeImage(pageNumber, matrix, { width, height }));
      } else if (step === OPS.paintInlineImageXObject) images.push(placeImage(pageNumber, matrix, values[0] as Size));
      else if (step === OPS.paintImageXObjectRepeat) {
        // The reader joins copies of one picture into a single step.
        const [name, scaleX, scaleY, positions] = values as [string, number, number, ArrayLike<number>];
        const size = (name.startsWith('g_') ? page.commonObjs : page.objs).get(name) as Size;
        for (let at = 0; at < positions.length; at += 2) {
          const place: Matrix = [scaleX, 0, 0, scaleY, positions[at]!, positions[at + 1]!];
          images.push(placeImage(pageNumber, multiply(matrix, place), size));
        }
      }
    });
    page.cleanup();
  }
  await task.destroy();
  return images;
}

function placeImage(pageNumber: number, [a, b, c, d, x, y]: Matrix, { width, height }: Size): PlacedImage {
  const [xs, ys] = [[x, x + a, x + c, x + a + c], [y, y + b, y + d, y + b + d]];
  return {
    pageNumber,
    left: Math.min(...xs) / POINTS_PER_INCH,
    right: Math.max(...xs) / POINTS_PER_INCH,
    bottom: Math.min(...ys) / POINTS_PER_INCH,
    top: Math.max(...ys) / POINTS_PER_INCH,
    dpi: Math.min(width / Math.hypot(a, b), height / Math.hypot(c, d)) * POINTS_PER_INCH,
  };
}

function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}
