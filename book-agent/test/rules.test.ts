import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coverSize, minInsideMargin, printedPageCount, spineWidth } from '../src/kdp/rules.ts';

test("matches KDP's example cover: 8.5 x 11, 120 pages, white paper", () => {
  assert.equal(spineWidth(120, 'white').toFixed(3), '0.270');
  const { width, height } = coverSize('8.5x11', 120, 'white');
  assert.equal(width.toFixed(3), '17.520');
  assert.equal(height, 11.25);
});

test('the inside margin grows at the page-count boundaries', () => {
  assert.equal(minInsideMargin(150), 0.375);
  assert.equal(minInsideMargin(151), 0.5);
  assert.throws(() => minInsideMargin(829));
});

test('an odd page count is rounded up', () => {
  assert.equal(printedPageCount(121), 122);
});
