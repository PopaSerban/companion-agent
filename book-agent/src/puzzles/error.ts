/** A problem with one puzzle, so that a form can point at it. */
export class PuzzleError extends Error {
  override name = 'PuzzleError';
  /** Counted from 0, in the order the puzzles were given. */
  readonly puzzleIndex: number;

  constructor(puzzleIndex: number, message: string) {
    super(message);
    this.puzzleIndex = puzzleIndex;
  }
}

/** Runs the work for one puzzle and says which puzzle it was if that fails. */
export function forPuzzle<T>(puzzleIndex: number, work: () => T): T {
  try {
    return work();
  } catch (error) {
    throw new PuzzleError(puzzleIndex, error instanceof Error ? error.message : String(error));
  }
}
