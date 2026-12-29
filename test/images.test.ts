import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import express from 'express';
import sharp from 'sharp';
import { requireUser } from '../src/auth/requireUser.ts';
import { errorHandler } from '../src/http/errors.ts';
import { createLogger, logRequests } from '../src/http/logging.ts';
import { ColoringPages, coloringPagesHandler, type Batch } from '../src/images/coloringPages.ts';
import { findProblems } from '../src/images/drawingCheck.ts';
import { FalImageModel } from '../src/images/imageModel.ts';
import { toPrintPage } from '../src/images/printPage.ts';
import { imageRoutes } from '../src/images/routes.ts';
import type { APlusRequest } from '../src/images/aPlusContent.ts';
import { CoverForm, toPrintCover } from '../src/images/covers.ts';
import { aPlusRecipe, backgroundRecipe, coverRecipe, editRecipe } from '../src/images/recipes.ts';
import { singlePictureHandler, type PictureRecipe } from '../src/images/singlePicture.ts';
import { preparePicture } from '../src/images/uploads.ts';
import { SupabaseJobStore, type Job } from '../src/jobs/jobStore.ts';
import { Queue } from '../src/jobs/queue.ts';
import { jobRoutes } from '../src/jobs/routes.ts';
import { FakeImages, FakeSupabase, FakeText, MemoryStorage, drawingOf, listen, noReport } from './support.ts';

const supabase = new FakeSupabase();
const logger = createLogger('silent');
const servers: Server[] = [];
let api: string;
let store: SupabaseJobStore;
let balance = 100;

before(async () => {
  const database = await listen(supabase.listener);
  const client = createClient(database.url, 'service', { auth: { persistSession: false } });
  store = new SupabaseJobStore(client);
  const app = express();
  const queue = new Queue(client, async () => balance);
  app.use(logRequests(logger), express.json(), requireUser(client), jobRoutes(queue), imageRoutes(queue, new FakeImages()), errorHandler);
  const server = await listen(app);
  servers.push(database.server, server.server);
  api = server.url;
});
beforeEach(() => { supabase.requests = []; });
after(() => servers.forEach((server) => server.close()));

const request = ColoringPages.parse({ description: 'pets', folder: 'My Pets!', count: 3, category: 0 });
const job: Job = { id: 'job', owner_id: 'ana', kind: 'coloring_pages', request, credits_reserved: 3, attempts: 1 };
const { signal } = new AbortController();

async function order(headers: Record<string, string> = {}, body: object = { description: 'pets', count: 3, category: 0 }) {
  const response = await fetch(`${api}/api/images/generate-batch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${supabase.tokens.ana}`, ...headers },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: (await response.json()) as any };
}
const starting = (answer: [number, unknown]) => { supabase.answers['/rest/v1/rpc/start_job'] = answer; };

test('a batch costs only the pages that worked, and lands in the folder of its owner', async () => {
  const storage = new MemoryStorage();
  const batches: Batch[] = [];
  const remember = async (batch: Batch) => { batches.push(batch); throw new Error('history is down'); };
  const images = new FakeImages();
  const { result, creditsUsed } = await coloringPagesHandler(new FakeText({ scenes: ['a cat', 'a broken dog', 'a bird'] }), images, storage, remember, logger)(job, signal, noReport);

  assert.equal(creditsUsed, 2);
  assert.equal((result as { failed: number }).failed, 1);
  assert.deepEqual([...storage.files.values()].map(({ filePath }) => filePath).sort(), ['/u_ana/batch/my_pets/page_1.png', '/u_ana/batch/my_pets/page_3.png']);
  assert.deepEqual(batches[0]?.scenes, ['a cat', 'a bird']);
  assert.match(images.orders[0]!.endpoint, /gpt-image/, 'bold shapes for young children');
  assert.equal(images.orders.length, 4, 'the page that failed was tried twice');
});

test('a server that takes a batch over pays only for what was never ordered', async () => {
  const text = new FakeText({ scenes: [] });
  const images = new FakeImages();
  const reports: any[] = [];
  const result = {
    folder: 'my_pets', total: 4, failed: 1, files: [{ page: 2, fileId: 'old', url: 'https://images.example.com/2.png' }],
    resume: { scenes: ['a cat', 'a dog', 'a bird', 'a fish'], failed: [4], orders: { 1: 'paid' } },
  };
  const handler = coloringPagesHandler(text, images, new MemoryStorage(), async () => {}, logger);
  const outcome = await handler({ ...job, result }, signal, (progress) => reports.push(structuredClone(progress)));

  assert.equal(text.inputs.length, 0, 'the scenes stay the same');
  assert.deepEqual([images.collected, images.orders.length], [['paid'], 1]);
  assert.deepEqual((outcome.result as any).files.map(({ page }: any) => page), [1, 2, 3]);
  assert.deepEqual([outcome.creditsUsed, (outcome.result as any).failed], [3, 1]);
  assert.ok(reports.some(({ resume }) => resume.orders[3] === 'order-1'), 'a new order is saved before its picture is there');
  assert.deepEqual(reports.at(-1).resume.orders, {});
});

test('a flawed drawing is made again once, then kept with a note', async () => {
  const images = new FakeImages();
  const handler = coloringPagesHandler(new FakeText({ scenes: ['gray fog', 'a cat', 'a dog'] }), images, new MemoryStorage(), async () => {}, logger);
  const { result, creditsUsed } = await handler(job, signal, noReport);
  assert.deepEqual((result as any).files.map(({ problems }: any) => problems), [['it has gray shading'], undefined, undefined]);
  assert.deepEqual([images.orders.length, creditsUsed], [4, 3]);
});

test('a set follows its themes in order and takes its look from the first good page', async () => {
  const text = new FakeText({ scenes: [{ number: 3, scene: 'a knight' }, { number: 1, scene: 'gray fog' }, { number: 9, scene: 'a stranger' }] }, { scenes: [] });
  const images = new FakeImages();
  const themes = [{ title: 'Weather', words: ['fog'] }, { title: 'Dragons', words: ['egg', 'wing'] }, { title: 'Castle', words: ['knight'] }, { title: 'Garden' }];
  const request = ColoringPages.parse({ description: 'fairy tales', count: 60, category: 0, style: 'storybook', themes });
  assert.equal(request.count, 4, 'one credit for each theme');
  const { result } = await coloringPagesHandler(text, images, new MemoryStorage(), async () => {}, logger)({ ...job, request }, signal, noReport);

  assert.match(text.inputs[0]!, /2\. Dragons: egg, wing/);
  assert.doesNotMatch(text.inputs[1]!, /Castle/, 'asks again only for what is missing');
  assert.deepEqual((result as any).files.map(({ page }: any) => page), [1, 2, 3, 4]);

  // The first page is flawed twice, so the second one becomes the reference.
  const [weather, , dragons, ...others] = images.orders;
  assert.match(String(dragons!.input.prompt), /storybook[^]*A scene about Dragons\./);
  assert.ok([weather, dragons].every((order) => !order!.input.image_urls));
  assert.equal(others.length, 2);
  for (const { endpoint, input } of others) {
    assert.match(endpoint, /edit$/);
    assert.deepEqual(input.image_urls, ['https://fal.example.com/image/png']);
  }
});

test('a drawing can fill a page of the book up to the cut edge', async () => {
  const images = new FakeImages();
  const storage = new MemoryStorage();
  const handler = (category: number) => coloringPagesHandler(new FakeText({ scenes: ['a forest', 'a castle', 'a lake'] }), images, storage, async () => {}, logger)(
    { ...job, request: { ...request, category, fills: '6x9' } }, signal, noReport,
  );
  await handler(0);
  const { width, height, density } = await sharp([...storage.data.values()][0]).metadata();
  assert.deepEqual([width, height, density], [1838, 2775, 300], '6.125 x 9.25 inches');
  assert.deepEqual(images.orders[0]!.input.image_size, { width: 1360, height: 2048 });
  assert.match(String(images.orders[0]!.input.prompt), /up to all four edges/);
  await handler(2);
  assert.equal(images.orders.at(-1)!.input.aspect_ratio, '2:3');
  assert.deepEqual(await findProblems(await drawingOf('#000', { width: 2, height: 60, left: 0, top: 50 }), { mayTouchEdges: true }), []);
});

test('themes that are too long for the database are refused', () => {
  const themes = Array.from({ length: 100 }, () => ({ title: 'x', words: Array(60).fill('a long word for a puzzle') }));
  assert.match(ColoringPages.safeParse({ ...request, themes }).error!.message, /Send fewer/);
});

test('the check finds what makes a drawing hard to color', async () => {
  assert.deepEqual(await findProblems(await drawingOf('#000')), []);
  assert.deepEqual(await findProblems(await drawingOf('#000', { width: 100, height: 100, left: 50, top: 50 })), ['it has large black areas']);
  assert.deepEqual(await findProblems(await drawingOf('#000', { width: 2, height: 60, left: 0, top: 50 })), ['it runs off its edge']);
  await assert.rejects(findProblems(await drawingOf('#fff')), /empty/);
});

test('a paid picture is collected again after a lost connection, not ordered again', async (t) => {
  const calls: string[] = [];
  let downloads = 0;
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request) => {
    const url = String(input instanceof Request ? input.url : input);
    calls.push(url);
    if (url.includes('/status')) return Response.json({ status: 'COMPLETED' });
    if (url.includes('/requests/')) return Response.json({ images: [{ url: 'https://files.example.com/1.png' }] });
    if (!url.includes('files.example.com')) return Response.json({ request_id: 'new' });
    if (++downloads === 1) throw new TypeError('fetch failed');
    return new Response('picture');
  });
  const model = new FalImageModel('key');
  const order = { endpoint: 'google/nano-banana-3', input: {} };
  const ordered: string[] = [];
  const onOrdered = (id: string) => ordered.push(id);
  const submits = () => calls.filter((url) => !url.includes('/requests/') && !url.includes('files.example.com')).length;

  assert.equal(String(await model.draw(order, signal, { onOrdered })), 'picture');
  assert.deepEqual([downloads, submits(), ordered], [2, 1, ['new']]);
  await model.draw(order, signal, { requestId: 'old', onOrdered });
  assert.equal(submits(), 1);
  assert.ok(calls.some((url) => url.includes('/requests/old')));
});

test('a batch without any page fails, so all credits come back', async () => {
  const text = new FakeText({ scenes: ['broken 1', 'broken 2', 'broken 3'] });
  await assert.rejects(coloringPagesHandler(text, new FakeImages(), new MemoryStorage(), async () => {}, logger)(job, signal, noReport), /could not draw/);
});

test('the largest batch fits in the database, so its credits are never given back by mistake', async () => {
  const folder = 'f'.repeat(60);
  assert.equal(ColoringPages.safeParse({ ...request, folder: `${folder}f` }).success, false);

  const uuid = '00000000-0000-4000-8000-000000000001';
  const storage = new MemoryStorage();
  storage.upload = async (path, name) => ({ fileId: 'i'.repeat(24), url: `https://ik.imagekit.io/account${path}/${name}_123456789`, thumbnailUrl: 't'.repeat(300) });
  const text = new FakeText({ scenes: Array.from({ length: 100 }, (_, page) => `scene ${page} ${'x'.repeat(200)}`) });
  const images = new FakeImages();
  let saved = {};
  const handler = coloringPagesHandler(text, images, storage, async () => {}, logger);
  const { result } = await handler({ ...job, owner_id: uuid, request: { ...request, folder, count: 100, category: 2 } }, signal, (progress) => { saved = progress; });
  assert.ok(JSON.stringify(result).length < 32_000);
  assert.ok(JSON.stringify(saved).length < 60_000 && 'resume' in saved);
  assert.match(images.orders[0]!.endpoint, /nano-banana/, 'fine detail for adults');
});

test('a page is ready to print: full size, black lines, transparent paper', async () => {
  const paper = { create: { width: 1024, height: 1536, channels: 3 as const, background: '#fff' } };
  const line = await sharp({ create: { width: 200, height: 200, channels: 3, background: '#000' } }).png().toBuffer();
  const page = sharp(await toPrintPage(await sharp(paper).composite([{ input: line, left: 0, top: 0 }]).png().toBuffer()));
  const { width, height, density } = await page.metadata();
  assert.deepEqual([width, height, density], [2550, 3300, 300]);

  const { data } = await page.raw().toBuffer({ resolveWithObject: true });
  const alphaAt = (x: number, y: number) => data[(y * 2550 + x) * 4 + 3];
  assert.equal(alphaAt(300, 200), 255, 'line');
  assert.equal(alphaAt(100, 200), 0, 'margin');
  assert.equal(alphaAt(1275, 1650), 0, 'paper');
});

test('the web app gets its pictures when the job is done', async () => {
  const files = [{ fileId: 'f', url: 'https://images.example.com/1.png' }];
  starting([200, { id: 'job', status: 'succeeded', result: { folder: 'pets', failed: 1, files }, error: null }]);
  const { status, body } = await order({ 'Idempotency-Key': 'click-1' });
  assert.equal(status, 200);
  assert.equal(body.images[0].imagekit.upscaled.url, files[0]!.url);
  assert.deepEqual([body.generated, body.failed, body.total], [1, 1, 2]);

  const sent = supabase.requests.find(({ path }) => path === '/rest/v1/rpc/start_job')?.body;
  assert.deepEqual([sent.p_owner_id, sent.p_idempotency_key, sent.p_credits], ['ana', 'click-1', 3]);
});

test('a client can take the job and come back later', async () => {
  starting([200, { id: 'job', status: 'queued', result: null, error: null, request: { secret: true } }]);
  const { status, body } = await order({ Prefer: 'respond-async' });
  assert.equal(status, 202);
  assert.deepEqual(body, { id: 'job', status: 'queued', result: null, error: null });

  const id = '00000000-0000-4000-8000-000000000009';
  await fetch(`${api}/api/jobs/${id}`, { headers: { Authorization: `Bearer ${supabase.tokens.ana}` } });
  assert.match(supabase.requests.at(-1)!.query, /owner_id=eq\.ana/, 'only the jobs of the user');
});

test('a running batch shows its finished pages, but not what the server keeps for itself', async () => {
  const result = { folder: 'pets', total: 3, failed: 0, files: [{ page: 2, fileId: 'f', url: 'u' }], resume: { scenes: ['a cat'] } };
  supabase.answers['/rest/v1/jobs'] = [200, [{ id: 'job', status: 'running', result, error: null }]];
  const response = await fetch(`${api}/api/jobs/00000000-0000-4000-8000-000000000009`, { headers: { Authorization: `Bearer ${supabase.tokens.ana}` } });
  delete supabase.answers['/rest/v1/jobs'];
  const { resume: _, ...visible } = result;
  assert.deepEqual(((await response.json()) as any).result, visible);
});

test('progress is saved only while the job belongs to this server', async () => {
  await store.saveProgress({ ...job, attempts: 2 }, { failed: 0 });
  const { method, query, body } = supabase.requests.at(-1)!;
  assert.deepEqual([method, query, body], ['PATCH', 'id=eq.job&attempts=eq.2&status=eq.running', { result: { failed: 0 } }]);
});

test('problems are told plainly', async () => {
  starting([400, { message: 'Insufficient credits', code: 'P0001' }]);
  assert.equal((await order()).status, 402);

  starting([200, { id: 'job', status: 'failed', result: null, error: 'We could not draw any page.' }]);
  const failed = await order();
  assert.deepEqual([failed.status, failed.body.error], [422, 'We could not draw any page.']);
  assert.equal((await order({}, { description: 'pets', count: 101, category: 0 })).status, 400);
});

const pixel = () => sharp({ create: { width: 1, height: 1, channels: 3, background: '#fff' } }).png().toBuffer();

async function edit(fields: Record<string, string>, type = 'image/png', picture?: Uint8Array<ArrayBuffer>) {
  const body = new FormData();
  for (const [name, value] of Object.entries({ prompt: 'make it night', ...fields })) body.append(name, value);
  body.append('images', new Blob([picture ?? new Uint8Array(await pixel())], { type }), 'cat.png');
  const response = await fetch(`${api}/api/edit-image-pro`, { method: 'POST', body, headers: { Authorization: `Bearer ${supabase.tokens.ana}` } });
  return { status: response.status, body: (await response.json()) as any };
}

test('an edit costs more in 4K, and a switched off web search stays off', async () => {
  const file = { fileId: 'f', url: 'https://images.example.com/edited.jpg', thumbnailUrl: 'https://images.example.com/small.jpg' };
  starting([200, { id: 'job', status: 'succeeded', result: { fileName: 'edited.jpg', file }, error: null }]);
  const { status, body } = await edit({ resolution: '4K', enableWebSearch: 'false' });
  assert.equal(status, 200);
  assert.equal(body.imageKit[0].url, file.url);

  const sent = supabase.requests.find(({ path }) => path === '/rest/v1/rpc/start_job')?.body;
  assert.equal(sent.p_credits, 5);
  assert.equal(sent.p_request.enableWebSearch, false);
  assert.deepEqual(sent.p_request.imageUrls, ['https://fal.example.com/image/png']);
});

test('nothing is uploaded without credits or for a file that is no picture', async () => {
  assert.equal((await edit({}, 'text/html')).status, 400);
  assert.equal((await edit({}, 'image/png', new Uint8Array([1, 2, 3]))).status, 400);
  balance = 2;
  const { status } = await edit({});
  balance = 100;
  assert.equal(status, 402);
  assert.ok(!supabase.requests.some(({ path }) => path.endsWith('start_job')));
});

async function make<Request>(recipe: PictureRecipe<Request>, request: Request, reserved: number) {
  const storage = new MemoryStorage();
  const images = new FakeImages();
  const handler = singlePictureHandler(recipe, images, storage, async () => {}, logger);
  const { creditsUsed } = await handler({ ...job, request: request as object, credits_reserved: reserved }, signal, noReport);
  return { creditsUsed, order: images.orders[0]!, path: [...storage.files.values()][0]!.filePath };
}

test('an edited picture lands in the gallery of its owner', async () => {
  const imageUrls = ['https://fal.example.com/a'];
  const edited = await make(editRecipe, { prompt: 'make it night', resolution: '1K', outputFormat: 'webp', enableWebSearch: false, imageUrls }, 3);
  assert.deepEqual([edited.creditsUsed, edited.path], [3, '/u_ana/edited.webp']);
  assert.deepEqual(edited.order.input.image_urls, imageUrls);
});

test('removing a background costs one credit, and WebP is sent as PNG', async () => {
  const file = { fileId: 'f', url: 'https://images.example.com/cut.png', thumbnailUrl: 'https://images.example.com/small.png' };
  starting([200, { id: 'job', status: 'succeeded', result: { fileName: 'no_background.png', file }, error: null }]);
  const send = async (picture?: Buffer) => {
    const body = new FormData();
    if (picture) body.append('picture', new Blob([new Uint8Array(picture)], { type: 'image/webp' }), 'cat.webp');
    const response = await fetch(`${api}/api/remove-background`, { method: 'POST', body, headers: { Authorization: `Bearer ${supabase.tokens.ana}` } });
    return { status: response.status, body: (await response.json()) as any };
  };
  const answer = await send(await sharp(await pixel()).webp().toBuffer());
  assert.deepEqual([answer.status, answer.body.picture.url], [200, file.url]);
  const sent = supabase.requests.find(({ path }) => path === '/rest/v1/rpc/start_job')?.body;
  assert.deepEqual([sent.p_kind, sent.p_credits, sent.p_request.imageUrl], ['background_removal', 1, 'https://fal.example.com/image/png']);
  assert.equal((await send()).status, 400);

  const cut = await make(backgroundRecipe, { imageUrl: 'https://fal.example.com/a' }, 1);
  assert.deepEqual([cut.creditsUsed, cut.path, cut.order.endpoint], [1, '/u_ana/no_background.png', 'pixelcut/background-removal']);
});

const coverFields = { title: 'Cozy "Cats"', author: 'Ana Pop', niche: 'cats', coverDescription: '', coverDimension: '8.5x11', frontObjects: '["a cat, asleep","a lamp"]', backObjects: '[]', folderName: 'My Cats' };

test('a cover form becomes one order with the words and things of the book', async () => {
  const form = CoverForm.parse(coverFields);
  const cover = await make(coverRecipe, { ...form, imageUrls: [] }, 5);
  assert.deepEqual([cover.creditsUsed, cover.path], [5, '/u_ana/my_cats/cover_8.5x11.jpg']);
  assert.equal(cover.order.endpoint, 'google/nano-banana-3');
  assert.match(String(cover.order.input.prompt), /shows a cat, asleep, a lamp\./);
  assert.doesNotMatch(String(cover.order.input.prompt), /undefined|false|Design:/);

  const styled = await make(coverRecipe, { ...form, imageUrls: ['https://fal.example.com/a'] }, 5);
  assert.equal(styled.order.endpoint, 'google/nano-banana-3/edit');
  assert.equal(CoverForm.safeParse({ ...coverFields, frontObjects: '[broken' }).success, false);
});

test('a transparent page gets white paper before the model sees it', async () => {
  const buffer = await sharp({ create: { width: 4, height: 4, channels: 4, background: '#0000' } }).png().toBuffer();
  const { data } = await preparePicture({ buffer, mimetype: 'image/png' } as Express.Multer.File);
  assert.deepEqual([...(await sharp(data).raw().toBuffer()).subarray(0, 3)], [255, 255, 255]);
});

test('a small file that unpacks to a huge picture is refused', async () => {
  const buffer = await sharp({ create: { width: 8000, height: 6000, channels: 4, background: '#0000' } }).png().toBuffer();
  await assert.rejects(preparePicture({ buffer, mimetype: 'image/png' } as Express.Multer.File), { code: 'picture_too_large' });
});

test('a cover has the exact print size with bleed', async () => {
  const picture = await sharp({ create: { width: 480, height: 320, channels: 3, background: '#357' } }).png().toBuffer();
  const { width, height, density, format } = await sharp(await toPrintCover(picture, '6x9')).metadata();
  assert.deepEqual([width, height, density, format], [3691, 2775, 300, 'jpeg']);
});

test('the web app gets the links of covers and A+ content', async () => {
  const file = { fileId: 'f', url: 'https://images.example.com/x.jpg', thumbnailUrl: '' };
  starting([200, { id: 'job', status: 'succeeded', result: { fileName: 'x.jpg', file }, error: null }]);
  const headers = { Authorization: `Bearer ${supabase.tokens.ana}` };

  const body = new FormData();
  for (const [name, value] of Object.entries(coverFields)) body.append(name, value);
  const cover = await fetch(`${api}/api/generate-fal-book-cover`, { method: 'POST', body, headers });
  assert.deepEqual(((await cover.json()) as any).imageKitUrls, [file.url]);

  const aPlus = await fetch(`${api}/api/generate-a-plus-content`, {
    method: 'POST',
    body: JSON.stringify({ productDescription: 'a cat book', niche: 'cat lovers', folderName: '' }),
    headers: { ...headers, 'Content-Type': 'application/json' },
  });
  assert.equal(((await aPlus.json()) as any).imageKit.url, file.url);
  assert.equal((await make(aPlusRecipe, { productDescription: 'a cat book', niche: 'cat lovers' } as APlusRequest, 1)).path, '/u_ana/a_plus_content.png');
});
