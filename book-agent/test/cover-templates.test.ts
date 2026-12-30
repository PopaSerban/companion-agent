import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { bookSettingsSchema } from '../src/book.ts';
import { COVER_COLORS, COVER_MOTIFS, COVER_TEMPLATES, layOutCover, type CoverContent, type CoverSize } from '../src/covers.ts';
import { coverPuzzle, makeCover } from '../src/make-files.ts';
import { TRIM_SIZES, type TrimName } from '../src/kdp/rules.ts';

const text = {
  title: 'The Great Big Book of Castle Word Search Puzzles', subtitle: 'Fifty calm puzzles and drawings to color for children who love castles',
  backCoverText: 'Many hidden words '.repeat(20).trim(),
};
const words = ['CASTLE', 'DRAGON', 'KNIGHT', 'CROWN', 'TOWER', 'QUEEN', 'GARDEN', 'MIRROR', 'SLIPPER'];
const page = await sharp({ create: { width: 1200, height: 1800, channels: 3, background: 'white' } }).jpeg().toBuffer();
const measure = (part: string, _: string, size: number) => part.length * size * 0.6;
const content: CoverContent = {
  trim: '6x9', paper: 'white', pages: 120, fonts: { title: 'a', text: 'b' }, title: 'Castles', subtitle: 'For quiet days', author: 'Ann Lee',
  backText: 'Fifty puzzles.', badges: [{ count: '50', label: 'Puzzles' }], insidePages: [{ name: 'page', width: 6, height: 9 }],
};

test('every template keeps the KDP rules at every size, with long texts', async () => {
  const trims = Object.keys(TRIM_SIZES) as TrimName[];
  for (const [index, trim] of trims.entries()) {
    for (const { name: template } of COVER_TEMPLATES) {
      const settings = bookSettingsSchema.parse({
        kind: 'word-search', slug: 'castles', theme: 'castles', audience: 'kids', author: 'Ann Lee', puzzles: 50, wordsPerPuzzle: 9, gridSize: 13,
        shape: 'heart', difficulty: 'easy', trim, paper: 'white', seed: 3, facingDrawings: { detail: 'medium' },
        cover: { template, motif: COVER_MOTIFS[index]!.name, colors: COVER_COLORS[index]!.name },
      });
      assert.ok(settings.kind === 'word-search');
      const art = { puzzle: coverPuzzle(settings, [{ title: 'Castle', words }]), insidePages: [page] };
      const { checks } = await makeCover(settings, text, 120, art);
      assert.deepEqual(checks.filter(({ passed }) => !passed), [], `${trim} ${template}`);
    }
  }
});

test('a cover works with any part missing, also at 5 x 8', () => {
  const trims: CoverSize[] = ['5x8', '8.5x11'];
  for (const trim of trims) for (const { name } of COVER_TEMPLATES) {
    assert.deepEqual(layOutCover(name, { ...content, trim }, measure).leftOut, []);
    const { trim: _, title: __, subtitle: ___, author: ____, backText: _____, badges: ______, insidePages: _______, ...bare } = content;
    assert.deepEqual(layOutCover(name, { ...bare, trim }, measure).leftOut, []);
  }
});

test('a title in the picture is only set on the spine', () => {
  const picture = { name: 'front', width: 1600, height: 2400 };
  const { marks } = layOutCover('banner', { ...content, picture, titleInPicture: true }, measure);
  const sides = marks.flatMap((mark) => (mark.kind === 'text' && mark.text.includes('Castles') ? [mark.on] : []));
  assert.deepEqual(sides, ['spine']);
});

test('says which part did not fit', () => {
  assert.deepEqual(layOutCover('card', { ...content, title: 'x'.repeat(80) }, measure).leftOut, ['title']);
});

test('a heart fills most of the front, and no title ends with a single short word', () => {
  const puzzle = { rows: Array(13).fill('A'.repeat(13)), shape: 'heart' as const, found: [] };
  const badges = [{ count: '10', label: 'Puzzles' }, { count: '10', label: 'Drawings' }, { count: '90', label: 'Words' }];
  const { marks } = layOutCover('banner', { ...content, title: 'Fairy Tale Forest Word Search for Kids', puzzle, badges }, measure);
  const front = marks.flatMap((mark) => (mark.kind === 'text' && mark.on === 'front' ? [mark] : []));
  const letters = front.filter(({ text }) => text === 'A').map(({ x }) => x);
  assert.ok(Math.max(...letters) - Math.min(...letters) > 6 * 72 * 0.7);
  assert.ok(!front.some(({ text }) => text === 'Kids'));
});
