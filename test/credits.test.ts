import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import type { PGlite } from '@electric-sql/pglite';
import { createDatabase } from '../book-agent/testing/database.ts';

const ANA = '00000000-0000-0000-0000-00000000000a';
const BEN = '00000000-0000-0000-0000-00000000000b';
let database: PGlite;

before(async () => { database = await createDatabase(); });
beforeEach(async () => {
  await database.exec(`
    truncate public.users cascade;
    insert into public.users (id, email, credits) values
      ('${ANA}', 'ana@example.com', '{"total": 10}'), ('${BEN}', 'ben@example.com', '{"total": 0}');
  `);
});
after(() => database.close());

const one = async <T>(sql: string, values: unknown[] = []) => (await database.query<T>(sql, values)).rows[0]!;
const balance = async (user = ANA) =>
  (await one<{ total: number }>(`select (credits->>'total')::int as total from public.users where id = $1`, [user])).total;
const ledger = async () => (await one<{ sum: number }>(`select coalesce(sum(amount), 0)::int as sum from public.credit_transactions`)).sum;
const start = (key: string, credits: number, user = ANA) =>
  one<{ id: string; status: string }>(`select * from public.start_job($1, 'image', $2, '{}', $3)`, [user, key, credits]);
const finish = async (id: string, succeeded: boolean, used: number) =>
  (await one<{ done: boolean }>(`select public.finish_job($1, $2, $3, null, null) as done`, [id, succeeded, used])).done;
const grant = async (source: string) =>
  (await one<{ added: boolean }>(`select public.grant_credits($1, 40, 'pack_purchase', $2) as added`, [ANA, source])).added;

test('a payment that is delivered twice adds credits once', async () => {
  assert.equal(await grant('stripe:cs_1'), true);
  assert.equal(await grant('stripe:cs_1'), false);
  assert.equal(await balance(), 50);
});

test('the same key starts one job and takes its credits once', async () => {
  const first = await start('click-1', 4);
  const again = await start('click-1', 4);
  assert.equal(again.id, first.id);
  assert.equal(await balance(), 6);
  await database.query(`select public.grant_credits($1, 5, 'pack_purchase', 'for-ben')`, [BEN]);
  assert.notEqual((await start('click-1', 1, BEN)).id, first.id, 'keys belong to one user');
});

test('without enough credits there is no job and no charge', async () => {
  await assert.rejects(start('too-much', 11), /Insufficient credits/);
  await assert.rejects(start('nothing-left', 1, BEN), /Insufficient credits/);
  assert.equal(await balance(), 10);
  assert.equal((await one<{ count: number }>('select count(*)::int as count from public.jobs')).count, 0);
});

test('unused credits come back once, and the ledger matches the balance', async () => {
  const batch = await start('batch', 10);
  assert.equal(await finish(batch.id, true, 7), true);
  assert.equal(await finish(batch.id, false, 0), false, 'a finished job stays finished');
  assert.equal(await balance(), 3);

  const failed = await start('failed', 3);
  await finish(failed.id, false, 0);
  assert.equal(await balance(), 3);
  assert.equal(10 + (await ledger()), 3);
});

test('users read only their own jobs and cannot call the credit functions', async () => {
  await start('private', 1);
  const asBen = <T>(sql: string) =>
    database.transaction(async (transaction) => {
      await transaction.exec(`set local role authenticated; set local request.uid = '${BEN}'`);
      return (await transaction.query<T>(sql)).rows;
    });
  assert.deepEqual(await asBen('select * from public.jobs'), []);
  await assert.rejects(asBen(`select public.grant_credits('${BEN}', 99, 'pack_purchase', 'me')`), /permission denied/);
  await assert.rejects(asBen(`update public.jobs set credits_used = 0`), /permission denied/);
});

const claim = async () =>
  (await database.query<{ id: string; attempts: number; result: unknown }>(`select * from public.claim_job('{image}', 60)`)).rows[0];
const loseServer = (id: string) => database.query(`update public.jobs set lease_until = now() - interval '1 second' where id = $1`, [id]);

test('each job goes to one server, and nobody can fill the whole queue', async () => {
  await database.exec(`update public.users set credits = '{"total": 10}'`);
  const jobs = [];
  for (const key of ['a', 'b', 'c']) jobs.push((await start(key, 1)).id);
  const forBen = await start('a', 1, BEN);

  const claimed = [await claim(), await claim(), await claim(), await claim()].map((job) => job?.id);
  assert.deepEqual(claimed, [jobs[0], jobs[1], forBen.id, undefined], 'the third job of Ana waits');
  await finish(jobs[0]!, true, 1);
  assert.equal((await claim())?.id, jobs[2]);
});

test('a job survives one dead server, and gives its credits back after two', async () => {
  const { id } = await start('unlucky', 4);
  assert.equal((await claim())?.attempts, 1);
  await database.query(`update public.jobs set result = '{"files": [1]}' where id = $1`, [id]);
  await loseServer(id);
  const taken = await claim();
  assert.deepEqual([taken?.attempts, taken?.result], [2, { files: [1] }], 'the next server sees the progress');

  const renew = async (attempt: number) => (await one<{ kept: boolean }>(`select public.renew_job($1, $2, 60) as kept`, [id, attempt])).kept;
  assert.equal(await renew(1), false, 'the first server has lost it');
  assert.equal(await renew(2), true);
  const end = await one<{ ended: boolean }>(`select public.end_job($1, 1, false, 0, null, 'late') as ended`, [id]);
  assert.equal(end.ended, false, 'and cannot end it or return its credits');
  assert.equal(await balance(), 6);

  await loseServer(id);
  assert.equal(await claim(), undefined);
  assert.equal((await one<{ status: string }>('select status from public.jobs')).status, 'failed');
  assert.equal(await balance(), 10);
});

test('a job cannot store a picture', async () => {
  const picture = JSON.stringify({ image: 'x'.repeat(70_000) });
  await assert.rejects(database.query(`select public.start_job($1, 'image', 'big', $2, 1)`, [ANA, picture]), /jobs_stay_small/);
  assert.equal(await balance(), 10);
});

test('open jobs of some kinds have a limit for each user', async () => {
  const report = (key: string, user = ANA) => one<{ id: string }>(
    `select * from public.start_limited_job($1, 'report', $2, '{}', 0, '{report,suggestion}', 3)`, [user, key],
  );
  await start('picture', 1);
  const first = await report('1');
  await report('2');
  await report('3');
  await assert.rejects(report('4'), /Too many open jobs/);
  assert.equal((await report('1')).id, first.id, 'a repeated request gets its job');
  await report('4', BEN);
  await finish(first.id, true, 0);
  await report('4');
});

test('a picture counts for the week it is made in', async () => {
  const count = async (stats: object | null, amount = 2) => {
    await database.query('update public.users set generation_stats = $1 where id = $2', [stats, ANA]);
    await database.query('select public.increment_user_generations($1, $2)', [ANA, amount]);
    const { generation_stats: now } = await one<{ generation_stats: Record<string, number> }>('select generation_stats from public.users where id = $1', [ANA]);
    return [now.current_week_count, now.previous_week_count, now.total_generations];
  };
  // Weeks start on Sunday at midnight UTC, as on the dashboard.
  const today = new Date();
  const sunday = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - today.getUTCDay());
  const saved = (time: number) => ({ current_week_count: 5, previous_week_count: 1, total_generations: 9, last_updated_at: new Date(time).toISOString() });
  assert.deepEqual(await count(saved(sunday)), [7, 1, 11], 'this week');
  assert.deepEqual(await count(saved(sunday - 1)), [2, 5, 11], 'last week');
  assert.deepEqual(await count(saved(sunday - 8 * 24 * 3600 * 1000)), [2, 0, 11], 'long ago');
  assert.deepEqual(await count(null), [2, 0, 2], 'the first picture');
});
