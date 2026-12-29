import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { BOOK_SIZES, pixelsWithBleed } from '../src/images/bookSizes.ts';
import { CoverFrontForm, coverFrontOrder, coverFrontRecipe, type CoverFrontRequest } from '../src/images/coverFronts.ts';

const fields = { title: 'Cozy "Cats"', description: 'a cat asleep by a lamp', size: '6x9', style: 'watercolor' };
const front = (changes: Record<string, unknown> = {}): CoverFrontRequest => ({ ...CoverFrontForm.parse({ ...fields, ...changes }), imageUrls: [] });
const promptOf = (request: CoverFrontRequest) => String(coverFrontOrder(request).input.prompt);

test('every size stays inside what the model accepts, close to the shape of the front', () => {
  for (const size of BOOK_SIZES) {
    const { width, height } = coverFrontOrder(front({ size })).input.image_size as { width: number; height: number };
    const print = pixelsWithBleed(size);
    assert.ok(width % 16 === 0 && height % 16 === 0 && width * height <= 8_294_400 && Math.max(width, height) <= 3840, size);
    assert.ok(Math.abs(width / height - print.width / print.height) < 0.01, size);
    assert.ok(width / print.width > 0.96, size);
  }
});

test('the title is drawn, or left to the web app', () => {
  assert.match(promptOf(front()), /only words in the picture, spelled exactly like this: "Cozy "Cats""/);
  assert.match(promptOf(front({ drawTitle: 'false' })), /without words/);
  assert.doesNotMatch(promptOf(front()), /undefined|false/);
});

test('pictures to follow go to the edit version of the model', () => {
  const { endpoint, input } = coverFrontOrder({ ...front(), imageUrls: ['https://fal.example.com/a'] });
  assert.deepEqual([endpoint, input.image_urls], ['openai/gpt-image-2.6/sunburst/edit', ['https://fal.example.com/a']]);
});

test('a front is saved at the exact print size with bleed', async () => {
  const picture = await sharp({ create: { width: 320, height: 480, channels: 3, background: '#357' } }).png().toBuffer();
  const { width, height, density, format } = await sharp(await coverFrontRecipe.finish!(picture, front())).metadata();
  assert.deepEqual([width, height, density, format], [1838, 2775, 300, 'jpeg']);
});
