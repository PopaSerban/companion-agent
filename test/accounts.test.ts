import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, test } from 'node:test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { findAccount, setCredits } from '../src/admin/accounts.ts';
import { FakeSupabase, listen } from './support.ts';

const fake = new FakeSupabase();
let server: Server;
let supabase: SupabaseClient;

before(async () => {
  const database = await listen(fake.listener);
  server = database.server;
  supabase = createClient(database.url, 'service', { auth: { persistSession: false } });
});
after(() => server.close());

test('a new balance goes through the credit history in both directions', async () => {
  const account = await findAccount(supabase, 'ana@example.com'); // Has 2 credits.
  fake.requests = [];
  await setCredits(supabase, account, 10);
  await setCredits(supabase, account, 0);
  await setCredits(supabase, account, 2);
  assert.deepEqual(
    fake.requests.map(({ path, body }) => [path, body.p_amount]),
    [['/rest/v1/rpc/grant_credits', 8], ['/rest/v1/rpc/spend_credits', 2]],
  );
});

test('an account is only found through the address its login has confirmed', async () => {
  await assert.rejects(findAccount(supabase, 'ben@example.com'), /has not confirmed/);
});
