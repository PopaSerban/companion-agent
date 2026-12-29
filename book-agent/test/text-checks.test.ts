import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkSpelling, findKnownNames, findMisspellings } from '../src/text-checks.ts';

test('finds a typo in capitals and accepts American, British and known words', async () => {
  assert.deepEqual((await findMisspellings('50+ DRAWIGS and PUZZLES')).map(({ word }) => word), ['DRAWIGS']);
  assert.deepEqual(await findMisspellings("Color or colour? It’s a large-print book for Popescu's 3D fans.", ['Maria Popescu']), []);
  const check = await checkSpelling(['50+ DRAWIGS', undefined], []);
  assert.equal(check.passed, false);
  assert.match(check.detail, /"DRAWIGS", perhaps "DRAWINGS"/);
});

test('names well-known characters and brands once, and leaves ordinary words alone', () => {
  assert.deepEqual(findKnownNames(['ELSA', 'castle', 'Spider Man', 'Elsa', 'Frozen', 'tigger']), ['Elsa', 'Spider-Man']);
});
