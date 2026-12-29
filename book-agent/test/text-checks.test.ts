import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findKnownNames, findMisspellings } from '../src/text-checks.ts';

test('finds a typo in capitals and accepts American, British and known words', async () => {
  assert.deepEqual((await findMisspellings('More than 50 DRAWIGS and PUZZLES')).map(({ word }) => word), ['DRAWIGS']);
  assert.deepEqual(await findMisspellings("Color or colour? It’s a large-print book for Popescu's 3D fans.", ['Maria Popescu']), []);
  assert.deepEqual(await findMisspellings('Pauza de Cuvinte. Integrame și rebusuri pentru adulți'), []);
});

test('names well-known characters and brands once, and leaves ordinary words alone', () => {
  assert.deepEqual(findKnownNames(['ELSA', 'castle', 'Spider Man', 'Elsa', 'Frozen', 'tigger']), ['Elsa', 'Spider-Man']);
});
