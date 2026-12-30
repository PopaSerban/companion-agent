import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Difficulty } from '../src/puzzles/difficulty.ts';
import { SHAPES, shapeCells, wordsThatFit } from '../src/puzzles/shapes.ts';
import { createWordSearch, findOccurrences } from '../src/puzzles/word-search.ts';
import { BLOCKED_IN_GRID } from '../src/words/blocked.ts';
import { selectWords, wordRules } from '../src/words/check.ts';
import { readsEitherWay, toLetters } from '../src/words/letters.ts';

const words = [
  'Robin', 'Blackbird', 'Goldfinch', 'Wren', 'Nuthatch', 'Chaffinch', 'Starling', 'Siskin',
  'Dunnock', 'Bullfinch', 'Swallow', 'Magpie', 'Jackdaw', 'Woodpecker', 'Blue tit', 'Greenfinch',
];

for (const difficulty of ['easy', 'medium', 'hard'] satisfies Difficulty[]) {
  test(`${difficulty}: every word is in the grid once, where the answer key says`, () => {
    for (let seed = 1; seed <= 25; seed++) {
      const { rows, placements } = createWordSearch({ words, size: 15, difficulty, seed });
      assert.equal(rows.length, 15);
      assert.ok(rows.every((row) => /^[A-Z]{15}$/.test(row)));

      placements.forEach(({ word, start, end }, index) => {
        assert.equal(word, words[index]);
        const occurrences = findOccurrences(rows, toLetters(word));
        assert.equal(occurrences.length, 1, `${word} with seed ${seed}`);
        const cells = occurrences[0]!;
        assert.deepEqual([cells.at(0), cells.at(-1)], [start, end]);
      });

      const wordLetters = words.map(toLetters);
      const accidental = BLOCKED_IN_GRID.filter(
        (blocked) => findOccurrences(rows, blocked).length > 0 && !wordLetters.some((word) => readsEitherWay(word, blocked)),
      );
      assert.deepEqual(accidental, []);
    }
  });
}

test('the same seed gives the same puzzle', () => {
  const options = { words, size: 15, difficulty: 'medium' as const, seed: 7 };
  assert.deepEqual(createWordSearch(options), createWordSearch(options));
});

test('fails clearly when the words cannot fit', () => {
  assert.throws(
    () => createWordSearch({ words, size: 8, difficulty: 'easy', seed: 1 }),
    /Use a larger grid or fewer words/,
  );
});

test('in a shape, every letter is inside and every word is there once', () => {
  for (const shape of SHAPES) {
    const inside = shapeCells(shape, 18);
    const rules = wordRules({ gridSize: 18, shape });
    const fitting = selectWords(words, rules, { inPuzzle: [], inBook: new Set() }).accepted.slice(0, wordsThatFit(shape, 18));
    for (let seed = 1; seed <= 5; seed++) {
      const { rows, placements } = createWordSearch({ words: fitting, size: 18, difficulty: 'medium', seed, shape });
      assert.deepEqual(rows.map((row) => [...row].map((letter) => letter !== ' ')), inside);
      assert.equal(placements.length, fitting.length);
      for (const word of fitting) assert.equal(findOccurrences(rows, toLetters(word)).length, 1, `${word} in a ${shape}`);
    }
  }
});

test('a heart of 13 by 13 letters has room for nine words', () => {
  assert.ok(wordsThatFit('heart', 13) >= 9);
});

test('a balanced puzzle has as many words across as down and diagonally', () => {
  const long = ['DRAWBRIDGE', 'CHANDELIER', 'PORTCULLIS', 'COURTYARD', 'TAPESTRY', 'DUNGEON', 'TURRET', 'THRONE', 'MOAT'];
  for (let seed = 1; seed <= 10; seed++) {
    const { placements } = createWordSearch({ words: long, size: 13, difficulty: 'medium', seed, shape: 'heart', isBalanced: true });
    const across = placements.filter(({ start, end }) => start.row === end.row).length;
    const down = placements.filter(({ start, end }) => start.column === end.column).length;
    assert.ok(Math.max(across, down, 9 - across - down) <= 4, `seed ${seed}: ${across} across, ${down} down`);
  }
});

test('a book from before keeps its puzzles', () => {
  const { rows } = createWordSearch({ words: ['CASTLE', 'DRAGON', 'KNIGHT'], size: 10, difficulty: 'medium', seed: 7 });
  assert.equal(rows.join(''), 'CENDZQCIMGMAPAOKAEKSLLSNRTOKVCTTETKDWTRDGFYKLXTADRSGEWNELNHACRTJVIJNTGXGHVHBGLROJAVTNXGHMNYLNEAFYTTT');
});
