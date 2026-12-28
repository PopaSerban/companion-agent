-- Only the server may write. Users may read their own rows.
-- Deploy the server that queries with the secret key before applying this.

-- Ran any SQL for anyone, including TRUNCATE, which row level security does not stop.
drop function if exists public.execute_sql(text);

revoke all on public.users, public.generations, public.credit_transactions, public.billing_events
  from anon, authenticated;
grant select on public.users, public.generations, public.credit_transactions, public.billing_events
  to authenticated;

-- These let users change any column of their own row, including credits and role.
drop policy "users_update_own" on public.users;
drop policy "generations_insert_own" on public.generations;
drop policy "generations_update_own" on public.generations;
drop policy "generations_delete_own" on public.generations;

-- New tables and functions start closed instead of open to everyone.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;

-- Checks and subtracts in one statement, so parallel requests cannot spend the same credit twice.
create or replace function public.spend_credits(p_user_id uuid, p_amount numeric, p_reason public.credit_transaction_reason)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_amount <= 0 then
    raise exception 'Amount must be positive';
  end if;

  update public.users
  set credits = credits || jsonb_build_object(
    'total', (credits->>'total')::numeric - p_amount,
    'lifetimeSpent', coalesce((credits->>'lifetimeSpent')::numeric, 0) + p_amount,
    'lastUpdated', now()
  )
  where id = p_user_id and (credits->>'total')::numeric >= p_amount;

  if not found then
    raise exception 'Insufficient credits';
  end if;

  insert into public.credit_transactions (user_id, type, reason, amount)
  values (p_user_id, 'spend', p_reason, -p_amount);
end;
$$;

alter function public.add_credits(uuid, numeric, public.credit_transaction_reason) set search_path = public;
alter function public.increment_user_generations(uuid, integer) set search_path = public;
alter function public.increment_user_generations(uuid, integer) security invoker;

revoke execute on function
  public.spend_credits(uuid, numeric, public.credit_transaction_reason),
  public.add_credits(uuid, numeric, public.credit_transaction_reason),
  public.increment_user_generations(uuid, integer)
  from public, anon, authenticated;
grant execute on function
  public.spend_credits(uuid, numeric, public.credit_transaction_reason),
  public.add_credits(uuid, numeric, public.credit_transaction_reason),
  public.increment_user_generations(uuid, integer)
  to service_role;

-- Foreign keys are not indexed by themselves. generations already has one through its unique key.
create index credit_transactions_user on public.credit_transactions (user_id, "timestamp" desc);
create index billing_events_user on public.billing_events (user_id);
