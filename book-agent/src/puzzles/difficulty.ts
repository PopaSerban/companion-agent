export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export type PuzzleKind = 'word-search' | 'crossword' | 'sudoku' | 'maze' | 'cryptogram' | 'connect-dots'
  | 'number-search' | 'word-scramble' | 'missing-vowels' | 'hangman';

/** What each difficulty means. The how-to page and the web app show the same words. */
export const DIFFICULTY_TEXT: Record<PuzzleKind, Record<Difficulty, string>> = {
  'word-search': {
    easy: 'Words run across and down.',
    medium: 'Words run across, down and diagonally.',
    hard: 'Words run in every direction, including backwards.',
  },
  'number-search': {
    easy: 'Numbers run across and down.',
    medium: 'Numbers run across, down and diagonally.',
    hard: 'Numbers run in every direction, including backwards.',
  },
  'word-scramble': {
    easy: 'The first letter of every answer is given.',
    medium: 'The first letter of some answers is given.',
    hard: 'No letters are given.',
  },
  'missing-vowels': {
    easy: 'Every missing vowel has its own gap.',
    medium: 'There are no gaps, but a number tells you how many vowels are missing.',
    hard: 'There are no gaps, so you find out yourself where the vowels go.',
  },
  hangman: {
    easy: 'The first and the last letter are filled in, wherever they occur.',
    medium: 'The first letter is filled in, wherever it occurs.',
    hard: 'No letters are filled in.',
  },
  crossword: {
    easy: 'The first letter of every answer is given.',
    medium: 'The first letter of some answers is given.',
    hard: 'No letters are given.',
  },
  cryptogram: {
    easy: 'Four letters are filled in to get you started.',
    medium: 'Two letters are filled in to get you started.',
    hard: 'No letters are filled in.',
  },
  sudoku: {
    easy: 'Many digits are given. Each next digit is easy to spot.',
    medium: 'Fewer digits are given. Rule out digits to find the next one.',
    hard: 'Few digits are given. Write down candidates and look for pairs.',
  },
  'connect-dots': {
    easy: 'Up to 40 dots in each picture.',
    medium: 'Up to 65 dots in each picture.',
    hard: 'Up to 99 dots in each picture, with smaller numbers.',
  },
  maze: {
    easy: 'Small mazes with wide paths.',
    medium: 'Medium mazes with more dead ends.',
    hard: 'Large mazes with narrow paths and many dead ends.',
  },
};
