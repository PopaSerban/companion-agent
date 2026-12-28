import assert from 'node:assert/strict';
import { test } from 'node:test';
import { selectWords } from '../src/words/check.ts';

const rules = { minLetters: 4, maxLetters: 12 };

test('keeps ordinary words that merely contain a rude one', () => {
  const words = ['Classic', 'Cockatoo', 'Document', 'Titmouse'];
  assert.deepEqual(selectWords(words, rules, { inPuzzle: [], inBook: new Set() }).accepted, words);
});

test('says why each word was rejected', () => {
  const { accepted, rejected } = selectWords(
    ['Bowl', 'Owlet', 'Bow', 'BOWL', 'Watering can', 'Wheelbarrow race', 'Robin', 'Route 66', 'Lwob'],
    rules,
    { inPuzzle: [], inBook: new Set(['ROBIN']) },
  );
  assert.deepEqual(accepted, ['Bowl', 'Owlet', 'Watering can']);
  assert.deepEqual(rejected.map(({ reason }) => reason), [
    'too short, 4 letters at least',
    'already in this puzzle',
    'too long, 12 letters at most',
    'already used in this book',
    'has characters that cannot go in a grid',
    'overlaps with "Bowl"',
  ]);
});
