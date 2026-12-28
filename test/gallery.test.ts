import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import express from 'express';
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
