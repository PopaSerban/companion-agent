import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import express, { type RequestHandler } from 'express';
import sharp from 'sharp';
import { downloadModel } from '../src/cutout/download.ts';
import { Line } from '../src/cutout/line.ts';
import { cutoutRoutes } from '../src/cutout/routes.ts';
import { toInput, toMask } from '../src/cutout/pixels.ts';
import { BROKEN_PICTURE, LocalSubjectFinder } from '../src/cutout/subjectFinder.ts';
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

const never = new AbortController().signal;
const signIn: RequestHandler = (req, _res, next) => {
  req.user = { id: String(req.headers.user) };
  next();
};
const closers: (() => unknown)[] = [];
let api: string;
let folder: string;
before(async () => {
  const app = express().use(logRequests(createLogger('silent')), signIn, cutoutRoutes(finder), errorHandler);
  const { server, url } = await listen(app);
  closers.push(() => server.close());
  api = url;
  folder = await mkdtemp(join(tmpdir(), 'cutout-'));
  closers.push(() => rm(folder, { recursive: true }));
});
after(() => Promise.all(closers.map((close) => close())));

const plain = (width: number, height: number, background: string) => sharp({ create: { width, height, channels: 4, background } }).png().toBuffer();

function ask(picture?: Buffer, user = 'ana', signal?: AbortSignal) {
  const body = new FormData();
  if (picture) body.append('picture', new Blob([new Uint8Array(picture)], { type: 'image/png' }), 'page.png');
  return fetch(`${api}/api/images/subject-mask`, { method: 'POST', body, signal, headers: { user } });
}

async function until(done: () => boolean | Promise<boolean>) {
  while (!(await done())) await new Promise((resolve) => setTimeout(resolve, 5));
}

test('the route answers with the mask and refuses what is not a picture', async () => {
  const picture = await plain(3, 2, 'red');
  const answer = await ask(picture);
  assert.equal(answer.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await answer.arrayBuffer()), picture);
  assert.equal((await ask()).status, 400);
  assert.equal((await ask(Buffer.from('<svg/>'))).status, 400);
});

test('one picture at a time, one for each user, and a short line', async () => {
  hold = true;
  mostRunning = 0;
  const picture = await plain(3, 2, 'red');
  const leaving = new AbortController();
  const answers = ['a', 'b', 'c', 'd', 'e'].map((user) => ask(picture, user));
  const left = ask(picture, 'f', leaving.signal).catch(() => null);
  await until(() => waiting.length > 0);
  await until(async () => (await ask(picture, 'g')).status === 503);
  assert.equal((await ask(picture, 'a')).status, 429);

  // Whoever leaves makes room at once, although the first picture still runs.
  leaving.abort();
  await left;
  let late: Response | undefined;
  await until(async () => {
    const answer = ask(picture, 'g');
    late = (await Promise.race([answer, new Promise<undefined>((resolve) => setTimeout(resolve, 100))])) as Response | undefined;
    if (late?.status !== 503) answers.push(answer);
    return late?.status !== 503;
  });
  hold = false;
  waiting.splice(0).forEach((go) => go());
  assert.deepEqual((await Promise.all(answers)).map(({ status }) => status), [200, 200, 200, 200, 200, 200]);
  assert.equal(mostRunning, 1);
  assert.equal((await ask(picture, 'a')).status, 200);
});

test('whoever leaves the line is let go at once, and the others keep their order', async () => {
  const line = new Line();
  const done: string[] = [];
  let finish = () => {};
  const task = (name: string) => async () => void done.push(name);
  const first = line.run(() => new Promise<void>((resolve) => { finish = resolve; }), never);
  const leaving = new AbortController();
  const second = line.run(task('b'), never);
  const left = line.run(task('left'), leaving.signal);
  const third = line.run(task('c'), never);
  leaving.abort();
  await assert.rejects(left, { name: 'AbortError' });
  finish();
  await Promise.all([first, second, third]);
  assert.deepEqual(done, ['b', 'c']);
  await assert.rejects(line.run(() => Promise.reject(new Error('failed')), never), /failed/);
  await line.run(task('d'), never);
  assert.equal(done.at(-1), 'd');
});

/** A stand-in for the model's process. */
async function program(code: string, longestMs?: number) {
  const path = join(folder, `${createHash('md5').update(code).digest('hex')}.mjs`);
  await writeFile(path, code);
  return new LocalSubjectFinder(path, path, longestMs);
}
const HANGS = 'console.error("busy"); setInterval(() => {}, 1000);';

test('the model runs in a process of its own, without our keys', async () => {
  const picture = Buffer.alloc(500_000, 7);
  assert.deepEqual(await (await program('process.stdin.pipe(process.stdout)')).findMask(picture, never), picture);
  process.env.FAL_KEY ??= 'none';
  const listeners = process.listenerCount('exit');
  const keys = await (await program('process.stdout.write(String(process.env.FAL_KEY))')).findMask(picture, never);
  assert.equal(String(keys), 'undefined');
  assert.equal(process.listenerCount('exit'), listeners);
});

test('a process that fails, hangs or is killed gets a clear answer, and the log says why', async () => {
  const picture = Buffer.alloc(500_000, 7);
  const failure = (finder: LocalSubjectFinder) => finder.findMask(picture, never).then(() => assert.fail(), (error) => error);
  const failed = await failure(await program('throw new Error("no memory")'));
  assert.deepEqual([failed.status, failed.code], [503, 'background_removal_failed']);
  assert.match(failed.cause.message, /ended with 1: .*no memory/s);
  const killed = await failure(await program('process.kill(process.pid, "SIGKILL")'));
  assert.deepEqual([killed.status, /ended with SIGKILL/.test(killed.cause.message)], [503, true]);
  const slow = await failure(await program(HANGS, 1000));
  assert.deepEqual([slow.status, /no answer after 1000 ms\nbusy/.test(slow.cause.message)], [503, true]);
  assert.equal((await failure(await program(`process.exit(${BROKEN_PICTURE})`))).status, 400);
  assert.equal((await failure(new LocalSubjectFinder(folder, join(folder, 'missing')))).code, 'background_removal_off');
  await assert.rejects((await program(HANGS)).findMask(picture, AbortSignal.timeout(300)), { name: 'TimeoutError' });
});

test('the model does not outlive the server', async () => {
  const pidFile = join(folder, 'pid');
  const hanging = join(folder, 'hanging.mjs');
  await writeFile(hanging, `import { writeFileSync } from 'node:fs'; writeFileSync(${JSON.stringify(pidFile)}, String(process.pid)); ${HANGS}`);
  const server = join(folder, 'server.mjs');
  const finderPath = new URL('../src/cutout/subjectFinder.ts', import.meta.url).href;
  await writeFile(server, `
    import { existsSync } from 'node:fs';
    import { BROKEN_PICTURE, LocalSubjectFinder } from ${JSON.stringify(finderPath)};
    new LocalSubjectFinder(${JSON.stringify(hanging)}, ${JSON.stringify(hanging)}).findMask(Buffer.from('x'), new AbortController().signal).catch(() => {});
    setInterval(() => existsSync(${JSON.stringify(pidFile)}) && setTimeout(() => process.exit(0), 100), 20);
  `);
  await once(spawn(process.execPath, [server]), 'close');
  const pid = Number(await readFile(pidFile, 'utf8'));
  const isRunning = () => {
    try {
      return process.kill(pid, 0);
    } catch {
      return false;
    }
  };
  await until(() => !isRunning());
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
