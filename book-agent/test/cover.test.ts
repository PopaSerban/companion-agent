import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { readPdf } from '../src/preflight/read-pdf.ts';
import { COVER_PALETTES, coverGuides, makeCover, type CoverText, type PrintSettings } from '../src/index.ts';

const settings: PrintSettings = {
  kind: 'maze', author: 'Sample Author', puzzles: 60, difficulty: 'easy', trim: '8.5x8.5', paper: 'white', seed: 1,
};
const failed = async (text: CoverText, design = {}) =>
  (await makeCover(settings, text, 90, design)).checks.filter(({ passed }) => !passed).map(({ name }) => name);
const picture = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: 'orange' } }).jpeg().toBuffer();

test('every palette fits both a title alone and the longest texts', async () => {
  const longest = { title: 'Mazes '.repeat(13).trim(), subtitle: 'Wonderful '.repeat(11).trim(), backCoverText: 'Many words '.repeat(54).trim() };
  for (const { name } of COVER_PALETTES) {
    assert.deepEqual(await failed({ title: 'Mazes' }, { palette: name }), []);
    assert.deepEqual(await failed(longest, { palette: name }), []);
  }
});

test('accepts a sharp JPEG, reports a small one and refuses other files', async () => {
  assert.deepEqual(await failed({ title: 'Mazes' }, { picture: await picture(2600, 2700) }), []);
  assert.deepEqual(await failed({ title: 'Mazes' }, { picture: await picture(1000, 1000) }), ['Cover picture']);
  const png = await sharp(await picture(10, 10)).png().toBuffer();
  await assert.rejects(failed({ title: 'Mazes' }, { picture: png }), /must be a JPEG/);
});

test('the guides cover the sheet, and a thin spine has no text area', () => {
  const { front, back, spine, trim, safe } = coverGuides('6x9', 100, 'cream');
  assert.equal(spine.x, back.x + back.width);
  assert.ok(Math.abs(front.x + front.width - (trim.x + trim.width)) < 1e-9);
  assert.ok(safe.spine);
  assert.equal(coverGuides('6x9', 24, 'white').safe.spine, null);
});

test('keeps line breaks in the back cover text and counts a single maze', async () => {
  const text = { title: 'Mazes', backCoverText: 'First line\n\nSecond line' };
  const { pdf, checks } = await makeCover({ ...settings, puzzles: 1 }, text, 24);
  const printed = (await readPdf(pdf)).pages[0]!.texts.map((item) => item.text);
  assert.ok(['First line', 'Second line', '1 maze'].every((line) => printed.includes(line)));
  assert.ok(checks.every(({ passed }) => passed));
});
