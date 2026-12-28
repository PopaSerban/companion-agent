import type { PDFPage } from '@cantoo/pdf-lib';
import type { HangmanSettings } from '../../book.ts';
import { DIFFICULTY_TEXT } from '../../puzzles/difficulty.ts';
import { GAP, type WordTask } from '../../puzzles/word-task.ts';
import { toLetters } from '../../words/letters.ts';
import { BLACK, drawCentered, GRAY, type Box, type Fonts } from '../canvas.ts';
import { ALPHABET_COLUMNS, hangmanLayout, LETTER_SIZE_IN_LIST } from '../sizes.ts';
import type { PuzzlePages } from './pages.ts';
import { drawAnswers, drawLetters, type TitledList } from './word-list.ts';

const ALPHABET = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];

/** Every game has a gallows to draw on, the hidden word and an alphabet to cross out. */
export function hangmanPages(settings: HangmanSettings, puzzles: readonly TitledList[]): PuzzlePages {
  return {
    headings: puzzles.map(({ title }, index) => `${index + 1}. ${title}`),
    howToPlay: [
      'A game for two. One player looks up the word at the back of the book. The other one guesses it, letter by letter.',
      'A right letter goes into every place where it belongs. Cross out each guess in the alphabet. An accent does not count.',
      'Each wrong guess adds a part to the drawing: the head, the body, two arms and two legs. After six wrong guesses the game is lost.',
      DIFFICULTY_TEXT.hangman[settings.difficulty],
    ],
    drawPuzzle(page, area, fonts, index) {
      const games = puzzles[index]!.puzzle;
      const { cell, isStacked, gallows } = hangmanLayout(settings, area);
      const height = area.height / settings.wordsPerPuzzle;
      games.forEach((task, position) => {
        const box = { x: area.x, y: area.y + area.height - height * (position + 1), width: area.width, height };
        const top = box.y + box.height - (height - (isStacked ? gallows + cell * 7 : gallows)) / 2;
        const drawing = { x: isStacked ? box.x + (box.width - gallows) / 2 : box.x, y: top - gallows, width: gallows, height: gallows };
        const text = isStacked
          ? { x: box.x, y: drawing.y - cell * 7, width: box.width, height: cell * 7 }
          : { x: box.x + gallows * 1.1, y: drawing.y, width: box.width - gallows * 1.1, height: gallows };
        drawGallows(page, drawing);
        if (games.length > 1) page.drawText(`${position + 1}.`, { x: drawing.x, y: top - cell * 0.6, font: fonts.regular, size: cell * LETTER_SIZE_IN_LIST, color: BLACK });
        drawGame(page, task, text, cell, fonts);
      });
    },
    drawSolution: (page, square, fonts, index) => drawAnswers(page, square, fonts, puzzles[index]!.puzzle),
  };
}

function drawGame(page: PDFPage, { printed }: WordTask, box: Box, cell: number, { regular, bold }: Fonts): void {
  const letters = [...printed];
  const wordCell = Math.min(cell, box.width / letters.length);
  const wordWidth = wordCell * letters.length;
  drawLetters(page, printed, { x: box.x + (box.width - wordWidth) / 2, y: box.y + box.height * 0.68 }, wordCell, bold);

  const size = cell * LETTER_SIZE_IN_LIST;
  const step = Math.min(box.width / ALPHABET_COLUMNS, cell * 1.6);
  const left = box.x + (box.width - step * ALPHABET_COLUMNS) / 2;
  const shown = new Set(letters.filter((letter) => letter !== GAP).map(toLetters));
  ALPHABET.forEach((letter, index) => {
    const x = left + step * ((index % ALPHABET_COLUMNS) + 0.5);
    const y = box.y + box.height * 0.32 - Math.floor(index / ALPHABET_COLUMNS) * cell * 1.6;
    drawCentered(page, letter, x, y, { font: regular, size, color: shown.has(letter) ? GRAY : BLACK });
    if (!shown.has(letter)) return;
    const half = size * 0.45;
    page.drawLine({ start: { x: x - half, y: y - size * 0.05 }, end: { x: x + half, y: y + size * 0.75 }, thickness: 1.5, color: BLACK });
  });
}

/** Base, post, beam, brace and rope. The room below the rope is for the reader's drawing. */
function drawGallows(page: PDFPage, { x, y, width, height }: Box): void {
  const line = (x1: number, y1: number, x2: number, y2: number) => page.drawLine({
    start: { x: x + width * x1, y: y + height * y1 }, end: { x: x + width * x2, y: y + height * y2 },
    thickness: Math.max(1.5, width * 0.018), color: BLACK,
  });
  line(0.05, 0.03, 0.75, 0.03);
  line(0.25, 0.03, 0.25, 0.95);
  line(0.24, 0.95, 0.7, 0.95);
  line(0.25, 0.75, 0.43, 0.95);
  line(0.7, 0.95, 0.7, 0.83);
}
