/** Longer texts are paragraphs, which use the full width. */
const MAX_LINES = 4;

/**
 * Lines of about the same length, so that no single word is left on the last one.
 * Finds the narrowest width that needs no extra line. `wrapAt` gives undefined when a word is too wide.
 */
export function balanceLines(width: number, wrapAt: (width: number) => string[] | undefined): string[] | undefined {
  const lines = wrapAt(width);
  if (!lines || lines.length < 2 || lines.length > MAX_LINES) return lines;
  let tooNarrow = 0;
  let wideEnough = width;
  while (wideEnough - tooNarrow > 0.5) {
    const middle = (tooNarrow + wideEnough) / 2;
    if ((wrapAt(middle)?.length ?? Infinity) <= lines.length) wideEnough = middle;
    else tooNarrow = middle;
  }
  return wrapAt(wideEnough);
}
