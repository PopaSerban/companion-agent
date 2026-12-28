/** The form a word takes in a grid: "Crème brûlée" becomes "CREMEBRULEE". */
export function toLetters(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase();
}

/** Whether the inner word can be read in the outer one, forwards or backwards. */
export function readsEitherWay(outer: string, inner: string): boolean {
  return outer.includes(inner) || outer.includes([...inner].reverse().join(''));
}
