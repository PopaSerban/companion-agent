-- Books made by the book agent, their builds, files and model usage.
--
-- Access: signed-in users read their own rows. Only the agent writes, with the
-- secret key, so a user cannot forge a passed check or a finished build.

create table public.books (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  type text not null check (type in ('word_search')),
  title text,
  subtitle text,
  trim_size text not null,
  paper text not null check (paper in ('white', 'cream')),
  page_count integer check (page_count > 0),
  status text not null default 'draft' check (status in ('draft', 'building', 'ready', 'failed')),
  -- What to answer KDP: {"text": bool, "images": bool, "translations": bool}
  ai_disclosure jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, slug),
  -- Lets child rows prove that their owner is the book's owner.
  unique (id, owner_id)
);

-- Serves the book list, which pages by keyset, newest first.
create index books_owner_newest on public.books (owner_id, created_at desc, id desc);

create table public.book_runs (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null,
  owner_id uuid not null,
  status text not null default 'running' check (status in ('running', 'succeeded', 'failed')),
  current_step text,
  error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  foreign key (book_id, owner_id) references public.books (id, owner_id) on delete cascade,
  unique (id, book_id),
  check ((status = 'running') = (finished_at is null))
);

create index book_runs_book on public.book_runs (book_id, started_at desc);
create index book_runs_owner on public.book_runs (owner_id);
-- A double click or a second worker cannot build the same book twice at once.
create unique index book_runs_one_running on public.book_runs (book_id) where status = 'running';

create table public.book_assets (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null,
  run_id uuid not null,
  owner_id uuid not null,
  kind text not null check (kind in ('interior_pdf', 'cover_pdf', 'cover_preview', 'page_preview', 'preflight_report')),
  page_number integer check (page_number > 0),
  storage_path text not null unique,
  mime_type text not null,
  byte_size bigint not null check (byte_size > 0),
  width_px integer,
  height_px integer,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  -- KDP checks of a PDF: [{"name", "passed", "detail", "pages"?, "fix"?}]
  check_result jsonb,
  created_at timestamptz not null default now(),
  foreign key (book_id, owner_id) references public.books (id, owner_id) on delete cascade,
  foreign key (run_id, book_id) references public.book_runs (id, book_id) on delete cascade,
  check ((kind = 'page_preview') = (page_number is not null))
);

create index book_assets_book on public.book_assets (book_id, kind, page_number);
create index book_assets_run on public.book_assets (run_id);
create index book_assets_owner on public.book_assets (owner_id);

-- Usage only. Prompts and answers are never stored.
create table public.model_calls (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null,
  run_id uuid not null,
  owner_id uuid not null,
  role text not null,
  model text not null,
  prompt_version text not null,
  input_tokens integer not null check (input_tokens >= 0),
  output_tokens integer not null check (output_tokens >= 0),
  cost_usd numeric(10, 6) not null check (cost_usd >= 0),
  created_at timestamptz not null default now(),
  foreign key (book_id, owner_id) references public.books (id, owner_id) on delete cascade,
  foreign key (run_id, book_id) references public.book_runs (id, book_id) on delete cascade
);

create index model_calls_book on public.model_calls (book_id);
create index model_calls_run on public.model_calls (run_id);
create index model_calls_owner_time on public.model_calls (owner_id, created_at desc);

create function public.set_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
revoke execute on function public.set_updated_at() from public, anon, authenticated;

create trigger books_set_updated_at before update on public.books
for each row execute function public.set_updated_at();

alter table public.books enable row level security;
alter table public.book_runs enable row level security;
alter table public.book_assets enable row level security;
alter table public.model_calls enable row level security;

-- Projects may grant new tables to every role by default, so start from nothing.
revoke all on public.books, public.book_runs, public.book_assets, public.model_calls from anon, authenticated;
grant select on public.books, public.book_runs, public.book_assets, public.model_calls to authenticated;
grant select, insert, update, delete
  on public.books, public.book_runs, public.book_assets, public.model_calls to service_role;

-- The select around auth.uid() lets Postgres evaluate it once per query, not once per row.
create policy "Owners read their books" on public.books
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "Owners read their runs" on public.book_runs
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "Owners read their assets" on public.book_assets
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "Owners read their usage" on public.model_calls
  for select to authenticated using ((select auth.uid()) = owner_id);

-- Private files under {owner_id}/{book_id}/{run_id}/{file}.
insert into storage.buckets (id, name, public) values ('books', 'books', false);

create policy "Owners read their book files" on storage.objects
  for select to authenticated
  using (bucket_id = 'books' and (storage.foldername(name))[1] = (select auth.uid())::text);
