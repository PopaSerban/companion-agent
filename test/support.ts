import { generateKeyPairSync, sign } from 'node:crypto';
import { once } from 'node:events';
import http, { type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import sharp from 'sharp';
import type { FileStorage, StoredFile } from '../src/gallery/fileStorage.ts';
import type { ImageModel, ImageOrder, Receipt } from '../src/images/imageModel.ts';
import type { BookFacts, SearchPage } from '../src/research/amazonPages.ts';
import type { BookShop } from '../src/research/bookShop.ts';
import type { Question, TextModel } from '../src/text/textModel.ts';

const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const KEY_ID = 'test-key';
const ROW_ID = '00000000-0000-4000-8000-000000000001';
const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

/** Signs a token the way Supabase does. */
export function tokenFor(name: string, changes: object = {}): string {
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const claims = { sub: name, email: `${name}@example.com`, role: 'authenticated', exp: expires, ...changes };
  const unsigned = `${base64url({ alg: 'ES256', kid: KEY_ID, typ: 'JWT' })}.${base64url(claims)}`;
  const signature = sign('sha256', Buffer.from(unsigned), { key: privateKey, dsaEncoding: 'ieee-p1363' });
  return `${unsigned}.${signature.toString('base64url')}`;
}

export type RecordedRequest = { method: string; path: string; query: string; token: string; body: any };

/** A stand-in for Supabase that records each request. It knows the two users Ana and Ben. */
export class FakeSupabase {
  requests: RecordedRequest[] = [];
  /** Tokens whose session has ended although they have not expired. */
  loggedOut = new Set<string>();
  authIsDown = false;
  /** The row that every table answers with. */
  row: object | null = { id: ROW_ID, role: 'basic', credits: { total: 2 } };
  databaseIsDown = false;
  /** Status and body for single paths, instead of the row above. */
  answers: Record<string, [number, unknown]> = {};
  readonly tokens = { ana: tokenFor('ana'), ben: tokenFor('ben') };

  readonly listener: RequestListener = async (req, res) => {
    let text = '';
    for await (const chunk of req) text += chunk;
    const [path = '', query = ''] = (req.url ?? '').split('?');
    const token = (req.headers.authorization ?? '').replace('Bearer ', '');
    const body = text ? JSON.parse(text) : {};
    this.requests.push({ method: req.method ?? '', path, query, token, body });

    const [status, answer] = this.answer(path, token, body);
    res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(answer));
  };

  private answer(path: string, token: string, body: any): [number, unknown] {
    if (path === '/auth/v1/.well-known/jwks.json') {
      return [200, { keys: [{ ...publicKey.export({ format: 'jwk' }), kid: KEY_ID, alg: 'ES256', use: 'sig', key_ops: ['verify'] }] }];
    }
    if (path === '/auth/v1/token') {
      const name = body.email.split('@')[0] as 'ana' | 'ben';
      return [200, { access_token: this.tokens[name], refresh_token: 'r', token_type: 'bearer', expires_in: 3600, user: { id: name, email: body.email } }];
    }
    if (path === '/auth/v1/signup') return [200, { id: 'ana', email: 'ana@example.com' }];
    if (path === '/auth/v1/user') {
      if (this.authIsDown) return [503, {}];
      if (this.loggedOut.has(token)) return [403, { error_code: 'session_not_found', msg: 'Session not found' }];
      const name = Object.entries(this.tokens).find(([, known]) => known === token)?.[0];
      return name ? [200, { id: name }] : [403, { msg: 'bad token' }];
    }
    if (path.startsWith('/auth/v1/admin/users/')) return [200, { id: ROW_ID, email: 'ana@example.com', email_confirmed_at: '2026-01-01' }];
    if (this.answers[path]) return this.answers[path];
    if (this.databaseIsDown) return [500, { message: 'database is down' }];
    return [200, this.row ? [this.row] : []];
  }
}

export async function listen(listener: RequestListener): Promise<{ server: Server; url: string }> {
  const server = http.createServer(listener).listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

/** A file store that behaves like ImageKit, without the network. */
export class MemoryStorage implements FileStorage {
  files = new Map<string, StoredFile>();
  folders = new Set<string>();
  /** What was uploaded, by path. */
  data = new Map<string, Buffer>();

  add(fileId: string, filePath: string, tags: string[] = []) {
    const name = filePath.slice(filePath.lastIndexOf('/') + 1);
    this.files.set(fileId, { fileId, name, filePath, tags, url: `https://images.example.com${filePath}`, thumbnail: '', createdAt: '' });
  }

  async listFiles(folder: string) {
    return [...this.files.values()].filter(({ filePath, name }) => filePath === `${folder}/${name}`);
  }
  async listAllFiles(folder: string) {
    return [...this.files.values()].filter(({ filePath }) => filePath.startsWith(`${folder}/`));
  }
  async listAllFolders(folder: string) {
    return [...this.folders].filter((path) => path.startsWith(`${folder}/`));
  }
  async createFolder(parent: string, name: string) {
    this.folders.add(`${parent}/${name}`);
  }
  async deleteFolder(path: string) {
    this.folders.delete(path);
  }
  async findFile(fileId: string) {
    return this.files.get(fileId) ?? null;
  }
  async moveFile(path: string, toFolder: string) {
    const file = [...this.files.values()].find(({ filePath }) => filePath === path);
    if (file) file.filePath = `${toFolder}/${file.name}`;
  }
  async setTags(fileId: string, tags: string[]) {
    const file = { ...this.files.get(fileId)!, tags };
    this.files.set(fileId, file);
    return file;
  }
  async deleteFile(fileId: string) {
    this.files.delete(fileId);
  }
  async upload(folder: string, name: string, data: Buffer, tags: string[]) {
    this.data.set(`${folder}/${name}`, data);
    this.add(name, `${folder}/${name}`, tags);
    return { fileId: name, url: this.files.get(name)!.url, thumbnailUrl: '' };
  }
}

/** Gives the prepared answers one after the other, then repeats the last one. */
export class FakeText implements TextModel {
  inputs: string[] = [];
  private readonly answers: object[];

  constructor(...answers: object[]) {
    this.answers = answers;
  }

  async ask<T>({ input, answer }: Question<T>) {
    this.inputs.push(input);
    return answer.parse(this.answers[Math.min(this.inputs.length, this.answers.length) - 1]);
  }
}

/** For handlers whose progress does not matter. */
export const noReport = () => {};

/** A white page with one shape on it. */
export const drawingOf = (color: string, { width, height, left, top } = { width: 40, height: 4, left: 80, top: 100 }) =>
  sharp({ create: { width: 200, height: 260, channels: 3, background: '#fff' } })
    .composite([{ input: { create: { width, height, channels: 3, background: color } }, left, top }])
    .png()
    .toBuffer();

/** Draws one line for free. A prompt with "broken" in it fails, and one with "gray" gets gray shading. */
export class FakeImages implements ImageModel {
  orders: ImageOrder[] = [];
  /** Orders of an earlier server that were collected. */
  collected: string[] = [];

  async lend(_picture: Buffer, type: string) {
    return `https://fal.example.com/${type}`;
  }
  async draw(order: ImageOrder, _signal: AbortSignal, receipt?: Receipt) {
    if (receipt?.requestId) {
      this.collected.push(receipt.requestId);
    } else {
      const number = this.orders.push(order);
      receipt?.onOrdered(`order-${number}`);
    }
    const prompt = String(order.input.prompt);
    if (prompt.includes('broken')) throw new Error('no picture');
    return prompt.includes('gray') ? drawingOf('#666', { width: 150, height: 150, left: 25, top: 50 }) : drawingOf('#111');
  }
}

/** Ten books that sell for each niche. Every book of a niche has the given number of reviews. */
export class FakeShop implements BookShop {
  booksRead: string[] = [];
  private readonly reviews: Record<string, number>;

  constructor(reviews: Record<string, number> = {}) {
    this.reviews = reviews;
  }

  mustBeOpen() {}
  async search(niche: string): Promise<SearchPage> {
    const book = (index: number) => ({
      asin: `${niche} ${index}`, title: niche, link: '', image: null, format: 'Paperback', price: 8.99, stars: 4.5, reviews: this.reviews[niche] ?? 0,
    });
    return { results: '1,000', books: Array.from({ length: 12 }, (_, index) => book(index)) };
  }
  async book(asin: string): Promise<BookFacts> {
    this.booksRead.push(asin);
    return { rank: 5000, store: 'Books', publisher: null, published: null, pages: 100 };
  }
}
