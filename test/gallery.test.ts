import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import express from 'express';
import sharp from 'sharp';
import { requireUser } from '../src/auth/requireUser.ts';
import { galleryRoutes } from '../src/gallery/routes.ts';
import { errorHandler } from '../src/http/errors.ts';
import { createLogger, logRequests } from '../src/http/logging.ts';
import { FakeSupabase, MemoryStorage, listen } from './support.ts';

const supabase = new FakeSupabase();
const storage = new MemoryStorage();
const servers: Server[] = [];
let api: string;

before(async () => {
  const database = await listen(supabase.listener);
  const client = createClient(database.url, 'service', { auth: { persistSession: false } });
  const app = express();
  app.use(logRequests(createLogger('silent')), express.json(), requireUser(client), galleryRoutes(storage, client), errorHandler);
  const server = await listen(app);
  servers.push(database.server, server.server);
  api = server.url;
});
beforeEach(() => {
  storage.files.clear();
  storage.folders.clear();
  storage.add('cat', '/u_ana/cats/cat.png', ['drawing']);
  storage.add('dog', '/u_ben/dogs/dog.png', ['drawing']);
});
after(() => servers.forEach((server) => server.close()));

async function asAna(method: string, path: string, body?: object): Promise<{ status: number; body: any }> {
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${supabase.tokens.ana}` };
  const response = await fetch(api + path, { method, headers, body: body && JSON.stringify(body) });
  return { status: response.status, body: await response.json() };
}

test('nobody can move, tag or see the files of someone else', async () => {
  const before = structuredClone(storage.files.get('dog'));
  assert.equal((await asAna('POST', '/api/images/move', { fileId: 'dog', destinationPath: 'cats' })).status, 404);
  assert.equal((await asAna('POST', '/api/images/tags', { fileId: 'dog', tags: ['mine'] })).status, 404);
  assert.equal((await asAna('DELETE', '/api/images/tags', { fileId: 'dog', tags: ['drawing'] })).status, 404);
  assert.deepEqual(storage.files.get('dog'), before);

  assert.deepEqual((await asAna('GET', '/api/images?path=u_ben/dogs')).body, []);
  assert.equal((await asAna('GET', '/api/images?path=../u_ben/dogs')).status, 400);
  assert.deepEqual(Object.keys((await asAna('GET', '/api/images')).body), ['/u_ana/cats']);
});

test('a file cannot be moved into the folder of someone else', async () => {
  await asAna('POST', '/api/images/move', { fileId: 'cat', destinationPath: '/u_ben/dogs' });
  assert.equal(storage.files.get('cat')?.filePath, '/u_ana/u_ben/dogs/cat.png');
});

test('paths work with and without the user folder in front', async () => {
  const byName = await asAna('GET', '/api/images?path=cats');
  const byFullPath = await asAna('GET', '/api/images?path=u_ana/cats');
  assert.equal(byName.body.length, 1);
  assert.deepEqual(byName.body, byFullPath.body);
});

test('a subfolder is made inside its project and shows up in the tree', async () => {
  const project = await asAna('POST', '/api/projects', { projectName: 'My Cats!' });
  assert.equal(project.body.path, '/u_ana/my_cats');
  await asAna('POST', '/api/projects/subfolder', { projectPath: 'u_ana/my_cats', subfolderName: 'Covers' });
  assert.deepEqual((await asAna('GET', '/api/projects')).body.tree, { my_cats: { covers: {} } });
  assert.deepEqual((await asAna('POST', '/api/storage/subfolders', { folder: 'my_cats' })).body.subfolders, ['covers']);
});

test('a path cannot change the search or the objects of the server', async () => {
  const search = await asAna('POST', '/api/storage/subfolders', { folder: 'x" OR path : "/u_ben' });
  assert.equal(search.status, 400);

  for (const projectName of ['constructor', 'prototype']) await asAna('POST', '/api/projects', { projectName });
  await asAna('POST', '/api/projects/subfolder', { projectPath: '__proto__', subfolderName: 'polluted' });
  const { body } = await asAna('GET', '/api/projects');
  assert.deepEqual(Object.keys(body.tree).sort(), ['__proto__', 'constructor', 'prototype']);
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
});

test('the whole user folder cannot be deleted', async () => {
  assert.equal((await asAna('POST', '/api/storage/delete-folder', { path: 'u_ana' })).status, 400);
  assert.equal((await asAna('POST', '/api/storage/delete-folder', { path: '/' })).status, 400);
});

const drawing = () => sharp({ create: { width: 2, height: 2, channels: 4, background: '#f000' } }).withMetadata({ density: 300 }).png().toBuffer();

async function save(fields: Record<string, string>, picture?: Buffer, type = 'image/png') {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.append(name, value);
  if (picture) body.append('picture', new Blob([new Uint8Array(picture)], { type }), 'page.png');
  const response = await fetch(`${api}/api/images`, { method: 'POST', body, headers: { Authorization: `Bearer ${supabase.tokens.ana}` } });
  return { status: response.status, body: (await response.json()) as any };
}

test('a picture is saved unchanged in a folder of its owner', async () => {
  const picture = await drawing();
  const { status, body } = await save({ name: 'My Page!.jpg', folder: '/u_ana/cats' }, picture);
  assert.equal(status, 201);
  assert.equal(body.url, 'https://images.example.com/u_ana/cats/my_page.png');
  assert.deepEqual(storage.data.get('/u_ana/cats/my_page.png'), picture);

  await save({ name: 'top' }, picture);
  assert.ok(storage.data.has('/u_ana/top.png'));
  await save({ name: 'theirs', folder: '/u_ben/dogs' }, picture);
  assert.ok(storage.data.has('/u_ana/u_ben/dogs/theirs.png'));
});

test('only real pictures of a fair size are saved', async () => {
  storage.data.clear();
  const picture = await drawing();
  assert.equal((await save({ name: 'a' })).body.code, 'no_picture');
  assert.equal((await save({ name: 'a' }, Buffer.from('<svg/>'))).body.code, 'wrong_file_type');
  assert.equal((await save({ name: 'a' }, picture, 'text/html')).body.code, 'wrong_file_type');
  assert.equal((await save({ name: 'a', folder: '../u_ben' }, picture)).body.code, 'invalid_path');
  assert.equal((await save({}, picture)).body.code, 'validation_error');
  const tooBig = await save({ name: 'a' }, Buffer.alloc(21 * 1024 * 1024));
  assert.deepEqual([tooBig.status, tooBig.body.code], [400, 'bad_upload']);
  assert.equal(storage.data.size, 0);
});
