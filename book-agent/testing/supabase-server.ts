import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { PGlite } from '@electric-sql/pglite';

const OPERATORS: Record<string, string> = { eq: '=', neq: '<>', lt: '<' };

/** Answers the few Supabase requests that publishing makes, from a real Postgres. */
export async function startSupabase(database: PGlite, files: Map<string, Buffer>): Promise<{ url: string; server: Server }> {
  const server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    const url = new URL(request.url!, 'http://localhost');
    const reply = (status: number, value: unknown) =>
      response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(value));

    if (url.pathname === '/storage/v1/object/list/books') {
      const folder = `${JSON.parse(body.toString()).prefix}/`;
      const inside = [...files.keys()].filter((path) => path.startsWith(folder));
      return reply(200, [...new Set(inside.map((path) => path.slice(folder.length).split('/')[0]))].map((name) => ({ name })));
    }
    if (request.method === 'DELETE' && url.pathname === '/storage/v1/object/books') {
      const { prefixes } = JSON.parse(body.toString()) as { prefixes: string[] };
      return reply(200, prefixes.filter((path) => files.delete(path)).map((name) => ({ name })));
    }
    const upload = url.pathname.match(/^\/storage\/v1\/object\/books\/(.+)$/);
    if (upload) {
      files.set(upload[1]!, body);
      return reply(200, { Id: '1', Key: upload[1] });
    }
    try {
      const table = `public.${url.pathname.split('/').at(-1)}`;
      const rows = await runQuery(database, request.method!, table, url.searchParams, body.toString());
      const wantsOne = request.headers.accept?.includes('vnd.pgrst.object');
      return reply(200, wantsOne ? rows[0] : rows);
    } catch (error) {
      const { code, message } = error as { code: string; message: string };
      return reply(409, { code, message });
    }
  });
  await once(server.listen(0), 'listening');
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, server };
}

async function runQuery(database: PGlite, method: string, table: string, query: URLSearchParams, body: string): Promise<unknown[]> {
  const filters = [...query].filter(([, value]) => /^(eq|neq|lt)\./.test(value));
  const conditions = filters.map(([column, value], index) => `${column} ${OPERATORS[value.split('.')[0]!]} $${index + 1}`);
  const values = filters.map(([, value]) => value.slice(value.indexOf('.') + 1));
  const where = conditions.length > 0 ? `where ${conditions.join(' and ')}` : '';
  if (method === 'GET') return (await database.query(`select * from ${table} ${where}`, values)).rows;

  if (method === 'DELETE') return (await database.query(`delete from ${table} ${where} returning *`, values)).rows;

  const parsed = JSON.parse(body);
  const rows = Array.isArray(parsed) ? parsed : [parsed];
  const columns = Object.keys(rows[0]);
  const source = `json_populate_recordset(null::${table}, $${values.length + 1}::json)`;
  const list = columns.join(', ');
  const conflict = query.get('on_conflict');
  const updates = columns.map((column) => `${column} = excluded.${column}`).join(', ');
  const sql =
    method === 'PATCH'
      ? `update ${table} set (${list}) = (select ${list} from ${source}) ${where} returning *`
      : `insert into ${table} (${list}) select ${list} from ${source}
         ${conflict ? `on conflict (${conflict}) do update set ${updates}` : ''} returning *`;
  return (await database.query(sql, [...values, JSON.stringify(rows)])).rows;
}
