-- Fleet Lens starter schema: user-scoped jobs, BYOL manual chunks, and diagnostic logs.
-- OEM credentials and full manual bodies stay off this schema (see docs/BYOL_ARCHITECTURE.md).

create extension if not exists vector;

create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  vehicle_ymm text not null default '',
  engine_model text not null default '',
  esn_vin text not null default '',
  fault_code text not null default '',
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.manual_chunks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  job_id uuid references public.jobs (id) on delete set null,
  source_label text not null default '',
  citation text not null default '',
  excerpt text not null default '',
  embedding vector(1536),
  created_at timestamptz not null default now()
);

create table if not exists public.diagnostic_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  job_id uuid not null references public.jobs (id) on delete cascade,
  speaker text not null check (speaker in ('tech', 'ai')),
  body text not null,
  hud_step text,
  hud_spec text,
  hud_next text,
  created_at timestamptz not null default now()
);

create index if not exists jobs_user_id_idx on public.jobs (user_id);
create index if not exists manual_chunks_user_id_idx on public.manual_chunks (user_id);
create index if not exists manual_chunks_job_id_idx on public.manual_chunks (job_id);
create index if not exists diagnostic_logs_user_id_idx on public.diagnostic_logs (user_id);
create index if not exists diagnostic_logs_job_id_idx on public.diagnostic_logs (job_id);

alter table public.jobs enable row level security;
alter table public.manual_chunks enable row level security;
alter table public.diagnostic_logs enable row level security;

create policy "jobs_select_own"
  on public.jobs for select
  using (auth.uid() = user_id);

create policy "jobs_insert_own"
  on public.jobs for insert
  with check (auth.uid() = user_id);

create policy "jobs_update_own"
  on public.jobs for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "jobs_delete_own"
  on public.jobs for delete
  using (auth.uid() = user_id);

create policy "manual_chunks_select_own"
  on public.manual_chunks for select
  using (auth.uid() = user_id);

create policy "manual_chunks_insert_own"
  on public.manual_chunks for insert
  with check (auth.uid() = user_id);

create policy "manual_chunks_update_own"
  on public.manual_chunks for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "manual_chunks_delete_own"
  on public.manual_chunks for delete
  using (auth.uid() = user_id);

create policy "diagnostic_logs_select_own"
  on public.diagnostic_logs for select
  using (auth.uid() = user_id);

create policy "diagnostic_logs_insert_own"
  on public.diagnostic_logs for insert
  with check (auth.uid() = user_id);

create policy "diagnostic_logs_update_own"
  on public.diagnostic_logs for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "diagnostic_logs_delete_own"
  on public.diagnostic_logs for delete
  using (auth.uid() = user_id);

grant select, insert, update, delete on public.jobs to authenticated;
grant select, insert, update, delete on public.manual_chunks to authenticated;
grant select, insert, update, delete on public.diagnostic_logs to authenticated;
