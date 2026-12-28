import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import express from 'express';
import sharp from 'sharp';
import { downloadModel } from '../src/cutout/download.ts';
import { cutoutRoutes } from '../src/cutout/routes.ts';
import { toInput, toMask } from '../src/cutout/pixels.ts';
import { LocalSubjectFinder } from '../src/cutout/subjectFinder.ts';
import { errorHandler } from '../src/http/errors.ts';
import { createLogger, logRequests } from '../src/http/logging.ts';
import { listen } from './support.ts';

const SIDE = 1024;
const waiting: (() => void)[] = [];
let running = 0;
let mostRunning = 0;
let hold = false;
const finder = {
  async findMask(picture: Buffer) {
    mostRunning = Math.max(mostRunning, ++running);
    if (hold) await new Promise<void>((resolve) => waiting.push(resolve));
    running--;
    return picture;
  },
};

const closers: (() => unknown)[] = [];
let api: string;
let folder: string;
before(async () => {
  const app = express().use(logRequests(createLogger('silent')), cutoutRoutes(finder), errorHandler);
  const { server, url } = await listen(app);
  closers.push(() => server.close());
  api = url;
  folder = await mkdtemp(join(tmpdir(), 'cutout-'));
  closers.push(() => rm(folder, { recursive: true }));
});
after(() => Promise.all(closers.map((close) => close())));

const plain = (width: number, height: number, background: string) => sharp({ create: { width, height, channels: 4, background } }).png().toBuffer();

function ask(picture?: Buffer, signal?: AbortSignal) {
  const body = new FormData();
  if (picture) body.append('picture', new Blob([new Uint8Array(picture)], { type: 'image/png' }), 'page.png');
  return fetch(`${api}/api/images/subject-mask`, { method: 'POST', body, signal });
}

async function until(done: () => boolean) {
  while (!done()) await new Promise((resolve) => setTimeout(resolve, 5));
}

test('the route answers with the mask and refuses what is not a picture', async () => {
  const picture = await plain(3, 2, 'red');
  const answer = await ask(picture);
  assert.equal(answer.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await answer.arrayBuffer()), picture);
  assert.equal((await ask()).status, 400);
  assert.equal((await ask(Buffer.from('<svg/>'))).status, 400);
});

test('one picture at a time, and a short line', async () => {
  hold = true;
  const picture = await plain(3, 2, 'red');
  const answers = Array.from({ length: 7 }, () => ask(picture).then(({ status }) => status));
  // One runs and five wait, so the seventh is refused.
  assert.equal(await Promise.race(answers), 503);
  hold = false;
  await until(() => waiting.length > 0);
  waiting.splice(0).forEach((go) => go());
  assert.deepEqual((await Promise.all(answers)).sort(), [200, 200, 200, 200, 200, 200, 503]);
  assert.equal(mostRunning, 1);
});

test('the model runs in a process of its own, without our keys', async () => {
  const program = async (code: string) => {
    const path = join(folder, `${createHash('md5').update(code).digest('hex')}.mjs`);
    await writeFile(path, code);
    return new LocalSubjectFinder(path, path);
  };
  const never = new AbortController().signal;
  const picture = Buffer.alloc(500_000, 7);

  assert.deepEqual(await (await program('process.stdin.pipe(process.stdout)')).findMask(picture, never), picture);
  process.env.FAL_KEY ??= 'none';
  const keys = await (await program('process.stdout.write(String(process.env.FAL_KEY))')).findMask(picture, never);
  assert.equal(String(keys), 'undefined');
  await assert.rejects((await program('throw new Error("no memory")')).findMask(picture, never), /no memory/);

  const endless = await program('setInterval(() => {}, 1000)');
  await assert.rejects(endless.findMask(picture, AbortSignal.timeout(300)), { name: 'AbortError' });
  await assert.rejects(new LocalSubjectFinder(folder, join(folder, 'missing')).findMask(picture, never), { code: 'background_removal_off' });
});

test('the model gets normalized colors, with white behind transparent parts', async () => {
  const near = (value: number | undefined, wanted: number) => assert.ok(Math.abs(value! - wanted) < 0.01, `${value} is not ${wanted}`);
  const red = await toInput(await plain(30, 20, 'red'));
  assert.deepEqual([red.values.length, red.width, red.height], [3 * SIDE * SIDE, 30, 20]);
  near(red.values[0], (1 - 0.485) / 0.229);
  near(red.values[SIDE * SIDE], -0.456 / 0.224);
  const empty = await toInput(await plain(30, 20, 'transparent'));
  near(empty.values[2 * SIDE * SIDE], (1 - 0.406) / 0.225);
});

test('a picture that the camera turned gets an upright mask', async () => {
  const turned = await sharp(await plain(30, 20, 'red')).jpeg().withMetadata({ orientation: 6 }).toBuffer();
  const { width, height } = await toInput(turned);
  assert.deepEqual([width, height], [20, 30]);
});

test('the mask is as large as the picture and keeps left and right', async () => {
  const scores = Float32Array.from({ length: SIDE * SIDE }, (_, index) => (index % SIDE < SIDE / 2 ? 20 : -20));
  const mask = await toMask(scores, 300, 200);
  const { width, height, channels } = await sharp(mask).metadata();
  assert.deepEqual([width, height, channels], [300, 200, 1]);
  const data = await sharp(mask).extractChannel(0).raw().toBuffer();
  assert.deepEqual([data[0], data[299]], [255, 0]);
});

test('only a model with the right checksum is put in place', async () => {
  const file = Buffer.from('model');
  let downloads = 0;
  const { server, url } = await listen((_req, res) => { downloads++; res.end(file); });
  closers.push(() => server.close());
  const sha256 = createHash('sha256').update(file).digest('hex');
  const path = join(folder, 'models/model.onnx');

  await assert.rejects(downloadModel({ url, sha256: 'other', path }), /checksum/);
  assert.equal(existsSync(path), false);
  assert.deepEqual(await readdir(join(folder, 'models')), []);

  assert.equal(await downloadModel({ url, sha256, path }), 'downloaded');
  assert.equal(await downloadModel({ url, sha256, path }), 'ready');
  assert.equal(downloads, 2);
  await writeFile(path, 'damaged');
  await downloadModel({ url, sha256, path });
  assert.deepEqual(await readFile(path), file);
});
