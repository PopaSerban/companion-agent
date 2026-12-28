import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createDatabase } from '../testing/database.ts';

const ANA = '00000000-0000-4000-8000-00000000000a';
const BEN = '00000000-0000-4000-8000-00000000000b';
const ANAS_BOOK = '00000000-0000-4000-8000-0000000000a1';

const db = await createDatabase();
after(() => db.close());

await db.exec(`
  insert into auth.users values ('${ANA}'), ('${BEN}');
  insert into public.users (id, email, role, credits)
    values ('${ANA}', 'ana@example.com', 'basic', '{"total": 5}'), ('${BEN}', 'ben@example.com', 'basic', '{"total": 0}');
  insert into public.books (id, owner_id, slug, type, trim_size, paper)
    values ('${ANAS_BOOK}', '${ANA}', 'birds', 'word_search', '8.5x11', 'white');
  insert into storage.objects (bucket_id, name) values ('books', '${ANA}/book/run/interior.pdf');
`);

async function as(role: 'anon' | 'authenticated' | 'service_role', sql: string, user = '') {
  await db.exec(`set role ${role}; set request.uid = '${user}'`);
  try {
    return (await db.query<Record<string, unknown>>(sql)).rows;
  } finally {
    await db.exec('reset role; reset request.uid');
  }
}

test('users see only their own rows and files', async () => {
  for (const table of ['public.books', 'storage.objects']) {
    assert.equal((await as('authenticated', `select * from ${table}`, ANA)).length, 1, table);
    assert.equal((await as('authenticated', `select * from ${table}`, BEN)).length, 0, table);
  }
  const users = await as('authenticated', 'select id from public.users', ANA);
  assert.deepEqual(users, [{ id: ANA }]);
});

test('nobody but the server can write', async () => {
  const attempts = [
    `update public.books set status = 'ready'`,
    `update public.users set credits = '{"total": 999}', role = 'admin'`,
    'truncate public.users cascade',
    `select public.add_credits('${ANA}', 100, 'pack_purchase')`,
    `select public.increment_user_generations('${ANA}', 1)`,
  ];
  for (const sql of attempts) {
    await assert.rejects(as('authenticated', sql, ANA), /permission denied/, sql);
    await assert.rejects(as('anon', sql), /permission denied/, sql);
  }
  const { rows } = await db.query(`select 1 from pg_proc where proname = 'execute_sql'`);
  assert.equal(rows.length, 0);
});

test('the server can add and spend credits, but never below zero', async () => {
  await as('service_role', `select public.add_credits('${ANA}', 1, 'pack_purchase')`);
  await as('service_role', `select public.spend_credits('${ANA}', 6, 'image_generation')`);
  await assert.rejects(
    as('service_role', `select public.spend_credits('${ANA}', 1, 'image_generation')`),
    /Insufficient credits/,
  );
  await assert.rejects(as('service_role', `select public.spend_credits('${ANA}', -5, 'image_generation')`), /positive/);
  const [user] = await as('service_role', `select credits from public.users where id = '${ANA}'`);
  const credits = user?.credits as { total: number; lifetimeSpent: number };
  assert.deepEqual([credits.total, credits.lifetimeSpent], [0, 6]);
});

test("a run cannot be attached to another user's book", async () => {
  await assert.rejects(
    db.query(`insert into public.book_runs (book_id, owner_id) values ('${ANAS_BOOK}', '${BEN}')`),
    /foreign key/,
  );
});

test('a book has at most one running build', async () => {
  const start = `insert into public.book_runs (book_id, owner_id) values ('${ANAS_BOOK}', '${ANA}')`;
  await db.query(start);
  await assert.rejects(db.query(start), /book_runs_one_running/);
  await db.query(`update public.book_runs set status = 'failed', finished_at = now()`);
  await db.query(start);
});
