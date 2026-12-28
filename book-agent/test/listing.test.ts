import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BookSettings } from '../src/book.ts';
import type { AskClaude } from '../src/claude.ts';
import { checkListing } from '../src/listing/check.ts';
import { descriptionHtml, type Listing } from '../src/listing/listing.ts';
import { describeBook, writeListing } from '../src/listing/write.ts';

const settings: BookSettings = {
  kind: 'maze', slug: 'mazes', theme: 'rainy days', audience: 'kids', author: 'Sample Author', puzzles: 30,
  difficulty: 'easy', trim: '8.5x11', paper: 'white', seed: 1,
};
const plan = {
  title: 'Rainy Day Mazes', subtitle: '30 Easy Puzzles for Kids', backCoverText: 'Mazes for a wet afternoon. Solutions included.',
  puzzleThemes: [], drawings: [],
};
const good: Listing = {
  opening: 'Easy mazes for kids who are stuck inside on a wet day.',
  paragraphs: ['Each maze fills one page, so there is room for a pencil & a carefree start. Solutions are at the back.'],
  features: ['30 easy mazes', '8.5 x 11 inch pages', 'One solution for every maze'],
  keywords: [
    'travel activity', 'quiet time games', 'pencil and paper', 'road trip boredom', 'indoor fun', 'gift from grandma',
    'screen-free afternoon',
  ],
};
const book = describeBook(settings, plan);
const failures = (change: Partial<Listing>) =>
  checkListing({ ...good, ...change }, book).filter(({ passed }) => !passed).map(({ name }) => name);

test('accepts a correct listing and writes its description as allowed HTML', () => {
  assert.deepEqual(failures({}), []);
  const html = descriptionHtml(good);
  assert.match(html, /^<p><b>Easy mazes.*pencil &amp; a carefree.*<li>30 easy mazes<\/li>/s);
});

test('names every rule a listing breaks', () => {
  assert.deepEqual(failures({ opening: 'The best mazes you can find, for $5 only.' }), ['Description wording', 'Facts']);
  assert.deepEqual(failures({ features: ['40 easy mazes', 'Large print', 'Solutions'] }), ['Facts']);
  assert.deepEqual(failures({ paragraphs: ['Please leave a review at www.example.com when you have finished it.'] }), ['Description wording']);
  assert.deepEqual(failures({ keywords: good.keywords.slice(1) }), ['Number of keywords']);
  for (const keyword of ['easy maze puzzles', 'indoor funs', 'free games', 'a "quoted" phrase', 'x'.repeat(51)]) {
    assert.deepEqual(failures({ keywords: ['indoor fun', keyword, ...good.keywords.slice(0, 4), 'pencil skills'] }), ['Keywords'], keyword);
  }
});

test('Claude is told which rules its answer breaks', async () => {
  const ask: AskClaude = async ({ schema }) => {
    const answer = schema.safeParse({ ...good, features: ['99 mazes', 'Easy level', 'Solutions'] });
    assert.match(answer.error!.message, /Facts: found 99/);
    return schema.parse(good);
  };
  assert.deepEqual(await writeListing(settings, plan, '', ask), good);
});
