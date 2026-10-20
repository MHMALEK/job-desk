create table public.postings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  portal text not null,
  external_id text not null default '',
  company text not null default '',
  role text not null default '',
  location text not null default '',
  job_url text not null,
  posted_on text not null default '',
  body text not null default '',
  job_key text not null,
  status text not null default 'new' check (status in ('new', 'saved', 'skipped')),
  created_at timestamptz not null default now()
);

create unique index postings_user_key_idx on public.postings (user_id, job_key);
create index postings_user_created_idx on public.postings (user_id, created_at desc);

alter table public.postings enable row level security;

create policy "own postings" on public.postings
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
