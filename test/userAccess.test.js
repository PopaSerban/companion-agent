const assert = require('node:assert/strict');
const { once } = require('node:events');
const http = require('node:http');
const { after, before, beforeEach, test } = require('node:test');
const express = require('express');

// A stand-in for Supabase. It records each request and knows two users by their token.
const USERS = { 'token-ana': { id: 'ana', email: 'ana@example.com' }, 'token-ben': { id: 'ben', email: 'ben@example.com' } };
let requests = [];
const supabase = http.createServer(async (req, res) => {
  let text = '';
  for await (const chunk of req) text += chunk;
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  const body = text ? JSON.parse(text) : {};
  requests.push({ method: req.method, path: req.url.split('?')[0], query: req.url.split('?')[1], token, body });

  const reply = (status, json) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(json));
  if (req.url.startsWith('/auth/v1/token')) {
    const name = body.email.split('@')[0];
    return reply(200, { access_token: `token-${name}`, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, user: USERS[`token-${name}`] });
  }
  if (req.url.startsWith('/auth/v1/signup')) return reply(200, USERS['token-ana']);
  if (req.url.startsWith('/auth/v1/user')) return USERS[token] ? reply(200, USERS[token]) : reply(403, { msg: 'bad token' });
  return reply(200, [{ id: 'row', role: 'basic', credits: { total: 2 } }]);
});

const app = express();
let server;
let api;

before(async () => {
  await once(supabase.listen(0), 'listening');
  Object.assign(process.env, {
    SUPABASE_URL: `http://127.0.0.1:${supabase.address().port}`,
    SUPABASE_ANON_KEY: 'anon',
    SUPABASE_SERVICE_ROLE_KEY: 'service',
  });
  app.use(express.json());
  app.use('/api/auth', require('../routes/auth/authRoute'), require('../routes/auth/recoverRoute'), require('../routes/auth/logoutRoute'));
  app.use(require('../middleware/auth'));
  app.use('/api/user', require('../routes/user/userProfileRoute'));
  server = app.listen(0);
  await once(server, 'listening');
  api = `http://127.0.0.1:${server.address().port}`;
});
beforeEach(() => { requests = []; });
after(() => { server.close(); supabase.close(); });

function send(method, path, body, token) {
  const headers = { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) };
  return fetch(api + path, { method, headers, body: JSON.stringify(body) });
}
const login = (name) => send('POST', '/api/auth/login', { email: `${name}@example.com`, password: 'secret' });

test('a login does not affect the requests of other users', async () => {
  await login('ana');
  await login('ben');
  requests = [];
  const response = await send('GET', '/api/user/me', undefined, 'token-ana');
  assert.equal((await response.json()).email, 'ana@example.com');
  const query = requests.find(({ path }) => path === '/rest/v1/users');
  assert.equal(query.token, 'service');
  assert.match(query.query, /id=eq\.ana/);
});

test('a password reset needs a token and changes only its owner', async () => {
  await login('ben');
  const newPassword = 'a-new-password';
  assert.equal((await send('POST', '/api/auth/recover/confirm', { newPassword })).status, 401);
  assert.equal((await send('POST', '/api/auth/recover/confirm', { newPassword, token: 'wrong' })).status, 401);
  assert.equal((await send('POST', '/api/auth/recover/confirm', { newPassword, token: 'token-ana' })).status, 200);
  assert.equal(requests.filter(({ method }) => method === 'PUT').at(-1).token, 'token-ana');
});

test('users can change their name but not their credits or role', async () => {
  const response = await send('PATCH', '/api/user/me', { name: 'Ana', credits: { total: 999 }, role: 'admin' }, 'token-ana');
  assert.equal(response.status, 200);
  assert.deepEqual(requests.find(({ method }) => method === 'PATCH').body, { name: 'Ana' });
});

test('signup always creates a basic user', async () => {
  const user = { email: 'ana@example.com', password: 'secret', name: 'Ana', surname: 'Pop', dateOfBirth: '1990-01-01', role: 'admin' };
  assert.equal((await send('POST', '/api/auth/signup', user)).status, 201);
  assert.equal(requests.find(({ path }) => path === '/rest/v1/users').body[0].role, 'basic');
});

test('logout ends only the session of the token', async () => {
  await login('ben');
  assert.equal((await send('POST', '/api/auth/logout', {}, 'token-ana')).status, 200);
  assert.equal(requests.at(-1).path, '/auth/v1/logout');
  assert.equal(requests.at(-1).token, 'token-ana');
});

test('the credit check compares the balance', async () => {
  const { checkCredits, InsufficientCreditsError } = require('../services/supabase/creditsService');
  assert.equal(await checkCredits({ userId: 'ana', amount: 2 }), 2);
  await assert.rejects(checkCredits({ userId: 'ana', amount: 3 }), InsufficientCreditsError);
});
