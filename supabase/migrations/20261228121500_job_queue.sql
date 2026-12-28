-- Lets servers take jobs from the jobs table, so it is also the queue.
-- Adds two columns, a size limit and three functions. Changes no existing row.

alter table public.jobs
  add column attempts integer not null default 0,
  -- A running job belongs to one server until this time. A dead server stops moving it forward.
  add column lease_until timestamptz,
  -- Links and short details only. Pictures belong in ImageKit.
  add constraint jobs_stay_small check (
    octet_length(request::text) <= 65536 and octet_length(coalesce(result::text, '')) <= 65536
  );

-- Takes the oldest waiting job, or one whose server died. Returns no row when there is nothing to do.
create function public.claim_job(p_kinds text[], p_lease_seconds integer) returns setof public.jobs
language plpgsql
set search_path = ''
as $$
declare
  lost uuid;
begin
  -- One server at a time, for a few milliseconds. Otherwise they would not see each other's
  -- choice, and one user could get far more than the two jobs below.
  perform pg_advisory_xact_lock(hashtext('public.claim_job'));

  -- Work that has stopped two servers probably stops the next one too. End it and give the credits back.
  for lost in
    select id from public.jobs
    where status = 'running' and lease_until < now() and attempts >= 2
    for update skip locked
  loop
    perform public.finish_job(lost, false, 0, null, 'This did not work after two tries. Your credits are back.');
  end loop;

  return query
  update public.jobs
  set status = 'running', attempts = attempts + 1, lease_until = now() + make_interval(secs => p_lease_seconds)
  where id = (
    select waiting.id from public.jobs waiting
    where waiting.kind = any (p_kinds)
      and (waiting.status = 'queued' or (waiting.status = 'running' and waiting.lease_until < now()))
      -- Two at a time for each user, so one person cannot keep everybody else waiting.
      and 2 > (
        select count(*) from public.jobs busy
        where busy.owner_id = waiting.owner_id and busy.status = 'running' and busy.lease_until >= now()
      )
    order by waiting.created_at
    limit 1
    -- A job that is being ended right now is locked. Skip it instead of waiting.
    for update skip locked
  )
  returning *;
end;
$$;

-- The attempt tells a server that was only slow that another one has taken over.
create function public.renew_job(p_job_id uuid, p_attempt integer, p_lease_seconds integer) returns boolean
language plpgsql
set search_path = ''
as $$
begin
  update public.jobs
  set lease_until = now() + make_interval(secs => p_lease_seconds)
  where id = p_job_id and attempts = p_attempt and status = 'running';
  return found;
end;
$$;

-- Ends a job for the server that owns it. One that has lost the job cannot change its result or credits.
create function public.end_job(
  p_job_id uuid, p_attempt integer, p_succeeded boolean, p_credits_used numeric, p_result jsonb, p_error text
) returns boolean
language plpgsql
set search_path = ''
as $$
begin
  perform from public.jobs where id = p_job_id and attempts = p_attempt and status = 'running' for update;
  return found and public.finish_job(p_job_id, p_succeeded, p_credits_used, p_result, p_error);
end;
$$;

revoke execute on function
  public.claim_job(text[], integer), public.renew_job(uuid, integer, integer),
  public.end_job(uuid, integer, boolean, numeric, jsonb, text)
  from public, anon, authenticated;
grant execute on function
  public.claim_job(text[], integer), public.renew_job(uuid, integer, integer),
  public.end_job(uuid, integer, boolean, numeric, jsonb, text)
  to service_role;
