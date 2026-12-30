import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { balanceIn } from '../src/account/balance.ts';
import { History } from '../src/account/history.ts';
import { loadConfig } from '../src/config.ts';
import { createApp } from '../src/app.ts';
import { createLogger } from '../src/http/logging.ts';
import { FakeImages, FakeShop, FakeSupabase, FakeText, MemoryStorage, listen, tokenFor } from './support.ts';

const supabase = new FakeSupabase();
const servers: Server[] = [];
let api: string;

before(async () => {
  const database = await listen(supabase.listener);
  Object.assign(process.env, {
    SUPABASE_URL: database.url,
    SUPABASE_ANON_KEY: 'anon',
    SUPABASE_SERVICE_ROLE_KEY: 'service',
    OPENAI_API_KEY: 'none',
    FAL_KEY: 'none',
    STRIPE_SECRET_KEY: '',
    IMAGEKIT_PUBLIC_KEY: 'none',
    IMAGEKIT_PRIVATE_KEY: 'none',
    IMAGEKIT_URL_ENDPOINT: 'https://images.example.com',
  });
  const server = await listen(createApp(loadConfig(process.env), createLogger('silent'), { files: new MemoryStorage(), text: new FakeText(), images: new FakeImages(), shop: new FakeShop() }));
  servers.push(database.server, server.server);
  api = server.url;
});
beforeEach(() => { supabase.requests = []; });
after(() => servers.forEach((server) => server.close()));

function send(method: string, path: string, body?: object, token?: string) {
  const headers = { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) };
  return fetch(api + path, { method, headers, body: body && JSON.stringify(body) });
}
const login = (name: string) => send('POST', '/api/auth/login', { email: `${name}@example.com`, password: 'secret' });
const lastRequest = () => supabase.requests.at(-1);

test('only a valid token of a signed-in user gets in', async () => {
  const [header, , signature] = supabase.tokens.ana.split('.');
  const forged = [header, tokenFor('ben').split('.')[1], signature].join('.');
  const refused = {
    missing: undefined,
    garbage: 'garbage',
    forged,
    expired: tokenFor('ana', { exp: 1 }),
    'the public key': tokenFor('ana', { role: 'anon' }),
  };
  for (const [name, token] of Object.entries(refused)) {
    assert.equal((await send('GET', '/api/user/me', undefined, token)).status, 401, name);
  }
  assert.equal((await send('GET', '/api/user/me', undefined, supabase.tokens.ana)).status, 200);
});

test('a session that has ended cannot change anything', async () => {
  const rename = () => send('PATCH', '/api/user/me', { name: 'Ana' }, supabase.tokens.ana);
  supabase.loggedOut.add(supabase.tokens.ana);
  assert.equal((await rename()).status, 401);
  supabase.loggedOut.clear();

  supabase.authIsDown = true;
  assert.equal((await rename()).status, 503, 'an outage is not a logout');
  supabase.authIsDown = false;
  assert.equal((await rename()).status, 200);
});

test('reading does not call Supabase to check the token', async () => {
  await send('GET', '/api/user/me', undefined, supabase.tokens.ana);
  supabase.requests = [];
  await send('GET', '/api/user/me', undefined, supabase.tokens.ana);
  assert.deepEqual(supabase.requests.map(({ path }) => path), ['/rest/v1/users']);
});

test('errors have one shape and give nothing internal away', async () => {
  const missing = await send('GET', '/nothing-here', undefined, supabase.tokens.ana);
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), { error: 'Not found', code: 'not_found', requestId: missing.headers.get('X-Request-Id') });

  const badJson = await fetch(`${api}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' });
  assert.equal(badJson.status, 400);
  assert.equal('stack' in ((await badJson.json()) as object), false);
});

test('the reset page follows the web app, and a missing setting is named without its value', () => {
  assert.equal(loadConfig({ ...process.env, FRONTEND_URL: 'https://app.example.com/' }).resetPage, 'https://app.example.com/reset-password');
  assert.throws(() => loadConfig({ SUPABASE_URL: 'my-secret' }), (error: Error) => {
    assert.match(error.message, /SUPABASE_SERVICE_ROLE_KEY/);
    assert.doesNotMatch(error.message, /my-secret/);
    return true;
  });
});

test('without Stripe settings only billing is off, and half of them stop the start', async () => {
  assert.equal((await send('POST', '/billing/portal', {}, supabase.tokens.ana)).status, 503);
  assert.throws(() => loadConfig({ ...process.env, STRIPE_SECRET_KEY: 'sk_test' }), /STRIPE_WEBHOOK_SECRET/);
});

test('a word list starts one job for one credit', async () => {
  const result = { words: ['oak'], warning: 'We found 1' };
  supabase.answers['/rest/v1/rpc/start_job'] = [200, { id: 'job', status: 'succeeded', result, error: null }];
  // The same body as the React app sends.
  const body = { description: 'forest', puzzles: 10, wordsPerPuzzle: 15, nsfw: false, language: 'romanian' };
  const response = await send('POST', '/api/generate-word-search-puzzles', body, supabase.tokens.ana);
  assert.deepEqual(await response.json(), { requestId: 'job', ...result });
  const { p_credits, p_request } = supabase.requests.find(({ path }) => path === '/rest/v1/rpc/start_job')!.body;
  assert.deepEqual([p_credits, p_request], [1, { description: 'forest', puzzles: 10, wordsPerPuzzle: 15, language: 'romanian' }]);
});

test('themed word lists are off without a Claude key', async () => {
  const response = await send('POST', '/api/word-lists', { theme: 'forest' }, supabase.tokens.ana);
  assert.deepEqual([response.status, ((await response.json()) as { code: string }).code], [503, 'word_levels_off']);
});

test('a login does not affect the requests of other users', async () => {
  await login('ana');
  await login('ben');
  supabase.requests = [];
  const response = await send('GET', '/api/user/me', undefined, supabase.tokens.ana);
  assert.equal(((await response.json()) as { email: string }).email, 'ana@example.com');
  assert.equal(lastRequest()?.token, 'service');
  assert.match(lastRequest()?.query ?? '', /id=eq\.ana/);
});

test('a niche report starts one job, and a niche is needed', async () => {
  supabase.answers['/rest/v1/rpc/start_limited_job'] = [200, { id: 'job-1', status: 'succeeded', result: { niche: 'mazes', verdict: 'go' }, error: null }];
  const response = await send('POST', '/api/research/niche', { niche: ' mazes ' }, supabase.tokens.ana);
  assert.deepEqual(await response.json(), { requestId: 'job-1', niche: 'mazes', verdict: 'go' });
  assert.deepEqual(lastRequest()?.body.p_request, { niche: 'mazes' });
  assert.equal((await send('POST', '/api/research/niche', {}, supabase.tokens.ana)).status, 400);

  supabase.answers['/rest/v1/rpc/start_limited_job'] = [400, { message: 'Too many open jobs' }];
  assert.equal((await send('POST', '/api/research/niche', { niche: 'mazes' }, supabase.tokens.ana)).status, 429);
  assert.equal((await send('POST', '/api/research/ideas', {}, supabase.tokens.ana)).status, 200);
});

test('a password reset needs a token and changes only its owner', async () => {
  const confirm = (token?: string) => send('POST', '/api/auth/recover/confirm', { newPassword: 'a-new-password', token });
  assert.equal((await confirm()).status, 401);
  assert.equal((await confirm('wrong')).status, 401);
  assert.equal((await confirm(supabase.tokens.ana)).status, 200);
  assert.equal(lastRequest()?.method, 'PUT');
  assert.equal(lastRequest()?.token, supabase.tokens.ana);
});

test('users can change their name but not their credits or role', async () => {
  const response = await send('PATCH', '/api/user/me', { name: 'Ana', credits: { total: 999 }, role: 'admin' }, supabase.tokens.ana);
  assert.equal(response.status, 200);
  assert.deepEqual(supabase.requests.find(({ method }) => method === 'PATCH')?.body, { name: 'Ana' });
});

test('signup always creates a basic user', async () => {
  const user = { email: 'ana@example.com', password: 'secret', name: 'Ana', surname: 'Pop', dateOfBirth: '1990-01-01', role: 'admin' };
  assert.equal((await send('POST', '/api/auth/signup', user)).status, 201);
  assert.equal(supabase.requests.find(({ path }) => path === '/rest/v1/users')?.body.role, 'basic');
});

test('the profile query leaves out the fields for the server alone', async () => {
  await send('GET', '/api/user/me', undefined, supabase.tokens.ana);
  assert.doesNotMatch(lastRequest()?.query ?? '', /password_hash|stripe_customer_id|\*/);
});

test('the dashboard starts a new week without losing the total', async () => {
  const usual = supabase.row;
  try {
    const generation_stats = { current_week_count: 6, previous_week_count: 4, total_generations: 50, last_updated_at: '2020-01-01T00:00:00Z' };
    supabase.row = { name: 'Ana', surname: 'Pop', role: 'basic', credits: { total: 2 }, generation_stats };
    const response = await send('GET', '/api/dashboard', undefined, supabase.tokens.ana);
    assert.deepEqual(await response.json(), { name: 'Ana', surname: 'Pop', ai_generations: 50, generations_weekly_change: 0, credits_remaining: 2, account_tier: 'basic' });
    assert.equal(lastRequest()?.method, 'PATCH');
    assert.equal(lastRequest()?.body.generation_stats.total_generations, 50);
  } finally {
    supabase.row = usual;
  }
});

test('logout ends only the session of the token', async () => {
  await login('ben');
  assert.equal((await send('POST', '/api/auth/logout', {}, supabase.tokens.ana)).status, 200);
  assert.equal(lastRequest()?.path, '/auth/v1/logout');
  assert.equal(lastRequest()?.token, supabase.tokens.ana);
});

test('only the balance of an admin fills up by itself', async () => {
  const balance = balanceIn(createClient(process.env.SUPABASE_URL!, 'service', { auth: { persistSession: false } }));
  const grants = () => supabase.requests.filter(({ path }) => path === '/rest/v1/rpc/grant_credits').map(({ body }) => body.p_amount);
  const usual = supabase.row;
  try {
    supabase.row = { role: 'admin', credits: { total: 105 } };
    assert.equal(await balance('ana', 5), 105);
    assert.deepEqual(grants(), [], 'still enough');
    assert.equal(await balance('ana', 60), 560);
    assert.deepEqual(grants(), [455]);

    supabase.row = { role: 'pro', credits: { total: 1 } };
    assert.equal(await balance('ana', 60), 1);
    assert.equal(grants().length, 1);
  } finally {
    supabase.row = usual;
  }
});

test('a second batch in a folder keeps the pages of the first', async () => {
  const history = new History(createClient(process.env.SUPABASE_URL!, 'service', { auth: { persistSession: false } }));
  supabase.answers['/rest/v1/generations'] = [200, [{ descriptions: ['a fox'], image_urls: ['1.png'] }]];
  await history.rememberBatch({ userId: 'ana', folder: 'animals', scenes: ['a fox', 'an owl'], files: [{ url: '2.png' }] } as any);
  const { descriptions, image_urls, folder_path } = lastRequest()!.body;
  assert.deepEqual([descriptions, image_urls, folder_path], [['a fox', 'an owl'], ['1.png', '2.png'], 'batch/animals']);
  assert.match(decodeURIComponent(lastRequest()!.query), /on_conflict=user_id,folder_path/);
});

test('saving pictures has a limit for each user, and the gallery still opens', async () => {
  for (let count = 0; count < 60; count++) assert.equal((await send('POST', '/api/images', {}, supabase.tokens.ana)).status, 400);
  assert.equal((await send('POST', '/api/images', {}, supabase.tokens.ana)).status, 429);
  assert.equal((await send('POST', '/api/images', {}, supabase.tokens.ben)).status, 400);
  assert.equal((await send('GET', '/api/images', undefined, supabase.tokens.ana)).status, 200);
});
