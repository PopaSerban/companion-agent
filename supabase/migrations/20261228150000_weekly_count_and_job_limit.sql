-- Counts in the right week and without losing a count when two jobs end together.
-- Weeks start on Sunday at midnight UTC, as in src/account/weeklyStats.ts.
create or replace function public.increment_user_generations(p_user_id uuid, p_amount integer default 1) returns void
language plpgsql
set search_path = ''
as $$
declare
  this_week constant timestamptz :=
    (date_trunc('week', (now() at time zone 'utc') + interval '1 day') - interval '1 day') at time zone 'utc';
  stats jsonb;
  last_update timestamptz;
  this_count integer;
  previous_count integer;
begin
  select coalesce(generation_stats, '{}') into stats from public.users where id = p_user_id for update;
  if not found then
    return;
  end if;

  last_update := coalesce((stats->>'last_updated_at')::timestamptz, '-infinity');
  this_count := coalesce((stats->>'current_week_count')::integer, 0);
  previous_count := coalesce((stats->>'previous_week_count')::integer, 0);
  if last_update < this_week then
    previous_count := case when last_update >= this_week - interval '7 days' then this_count else 0 end;
    this_count := 0;
  end if;

  update public.users
  set generation_stats = stats || jsonb_build_object(
    'current_week_count', this_count + p_amount,
    'previous_week_count', previous_count,
    'total_generations', coalesce((stats->>'total_generations')::integer, 0) + p_amount,
    'last_updated_at', now()
  )
  where id = p_user_id;
end;
$$;

-- Like start_job, but a user may have only so many open jobs of some kinds.
create function public.start_limited_job(
  p_owner_id uuid, p_kind text, p_idempotency_key text, p_request jsonb, p_credits numeric,
  p_limited_kinds text[], p_most_open integer
) returns public.jobs
language plpgsql
set search_path = ''
as $$
begin
  -- Requests of one user take turns here, so each one sees the jobs of the others.
  perform from public.users where id = p_owner_id for update;

  -- A repeated request gets its first job back, also when the limit is reached.
  if not exists (select from public.jobs where owner_id = p_owner_id and idempotency_key = p_idempotency_key)
    and p_most_open <= (
      select count(*) from public.jobs
      where owner_id = p_owner_id and kind = any (p_limited_kinds) and status in ('queued', 'running')
    )
  then
    raise exception 'Too many open jobs';
  end if;
  return public.start_job(p_owner_id, p_kind, p_idempotency_key, p_request, p_credits);
end;
$$;

revoke execute on function public.start_limited_job(uuid, text, text, jsonb, numeric, text[], integer)
  from public, anon, authenticated;
grant execute on function public.start_limited_job(uuid, text, text, jsonb, numeric, text[], integer) to service_role;
