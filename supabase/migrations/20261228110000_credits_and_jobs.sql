-- Credits that cannot be added twice or spent by work that failed, and the jobs that spend them.
-- Adds one column, one table and three functions. Changes no existing row.

-- What a change to the balance belongs to, such as a Stripe invoice or a job.
alter table public.credit_transactions add column source text;
create unique index credit_transactions_source on public.credit_transactions (source);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.users (id) on delete cascade,
  kind text not null,
  -- Chosen by the client. Sending the same key again returns the first job instead of a second one.
  idempotency_key text not null check (length(idempotency_key) between 1 and 200),
  status text not null default 'queued' check (status in ('queued', 'running', 'succeeded', 'failed')),
  request jsonb not null,
  result jsonb,
  error text,
  credits_reserved numeric not null check (credits_reserved >= 0),
  credits_used numeric check (credits_used between 0 and credits_reserved),
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (owner_id, idempotency_key),
  check ((status in ('succeeded', 'failed')) = (finished_at is not null and credits_used is not null))
);

create index jobs_owner_newest on public.jobs (owner_id, created_at desc, id desc);
-- Finds unfinished work without reading the finished jobs, which soon are almost all of them.
create index jobs_unfinished on public.jobs (created_at) where status in ('queued', 'running');

alter table public.jobs enable row level security;
revoke all on public.jobs from anon, authenticated;
grant select on public.jobs to authenticated;
grant select, insert, update, delete on public.jobs to service_role;
create policy "Owners read their jobs" on public.jobs
  for select to authenticated using ((select auth.uid()) = owner_id);

-- Adds credits once per source and tells whether it did. Stripe may deliver an event many times.
create function public.grant_credits(
  p_user_id uuid, p_amount numeric, p_reason public.credit_transaction_reason, p_source text
) returns boolean
language plpgsql
set search_path = ''
as $$
begin
  if p_amount is null or p_amount <= 0 or p_source is null then
    raise exception 'A grant needs a positive amount and a source';
  end if;

  insert into public.credit_transactions (user_id, type, reason, amount, source)
  values (p_user_id, 'add', p_reason, p_amount, p_source)
  on conflict (source) do nothing;
  if not found then
    return false;
  end if;

  update public.users
  set credits = coalesce(credits, '{}') || jsonb_build_object(
    'total', coalesce((credits->>'total')::numeric, 0) + p_amount,
    'lastUpdated', now()
  )
  where id = p_user_id;
  return true;
end;
$$;

-- Saves the job and takes its credits together. Without enough credits, neither happens.
create function public.start_job(
  p_owner_id uuid, p_kind text, p_idempotency_key text, p_request jsonb, p_credits numeric
) returns public.jobs
language plpgsql
set search_path = ''
as $$
declare
  job public.jobs;
begin
  insert into public.jobs (owner_id, kind, idempotency_key, request, credits_reserved)
  values (p_owner_id, p_kind, p_idempotency_key, p_request, p_credits)
  on conflict (owner_id, idempotency_key) do nothing
  returning * into job;

  if not found then
    select * into strict job from public.jobs
    where owner_id = p_owner_id and idempotency_key = p_idempotency_key;
    return job;
  end if;

  if p_credits > 0 then
    -- One statement checks and subtracts, so parallel requests cannot spend the same credit.
    update public.users
    set credits = credits || jsonb_build_object(
      'total', (credits->>'total')::numeric - p_credits,
      'lifetimeSpent', coalesce((credits->>'lifetimeSpent')::numeric, 0) + p_credits,
      'lastUpdated', now()
    )
    where id = p_owner_id and (credits->>'total')::numeric >= p_credits;
    if not found then
      raise exception 'Insufficient credits';
    end if;

    insert into public.credit_transactions (user_id, type, reason, amount, source)
    values (p_owner_id, 'spend', 'image_generation', -p_credits, 'job:' || job.id);
  end if;
  return job;
end;
$$;

-- Ends a job once and gives back the credits it did not use.
create function public.finish_job(
  p_job_id uuid, p_succeeded boolean, p_credits_used numeric, p_result jsonb, p_error text
) returns boolean
language plpgsql
set search_path = ''
as $$
declare
  job public.jobs;
  unused numeric;
begin
  update public.jobs
  set status = case when p_succeeded then 'succeeded' else 'failed' end,
      credits_used = p_credits_used, result = p_result, error = p_error, finished_at = now()
  where id = p_job_id and status in ('queued', 'running')
  returning * into job;
  if not found then
    return false;
  end if;

  unused := job.credits_reserved - job.credits_used;
  if unused > 0 then
    perform public.grant_credits(job.owner_id, unused, 'image_generation', 'job:' || job.id || ':unused');
    update public.users
    set credits = credits || jsonb_build_object('lifetimeSpent', (credits->>'lifetimeSpent')::numeric - unused)
    where id = job.owner_id;
  end if;
  return true;
end;
$$;

revoke execute on function
  public.grant_credits(uuid, numeric, public.credit_transaction_reason, text),
  public.start_job(uuid, text, text, jsonb, numeric),
  public.finish_job(uuid, boolean, numeric, jsonb, text)
  from public, anon, authenticated;
grant execute on function
  public.grant_credits(uuid, numeric, public.credit_transaction_reason, text),
  public.start_job(uuid, text, text, jsonb, numeric),
  public.finish_job(uuid, boolean, numeric, jsonb, text)
  to service_role;
