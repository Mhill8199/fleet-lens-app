-- Immutable technician comments on work order line items.
-- Inserts only. Updates, deletes, and truncates are rejected.

create table if not exists public.line_item_comments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  job_id uuid references public.jobs (id) on delete cascade,
  line_item_id text not null,
  author_id text not null,
  author_name text not null,
  body text not null,
  created_at timestamptz not null default now(),
  constraint line_item_comments_body_not_blank check (length(trim(body)) > 0)
);

create index if not exists line_item_comments_user_id_idx
  on public.line_item_comments (user_id);
create index if not exists line_item_comments_job_id_idx
  on public.line_item_comments (job_id);
create index if not exists line_item_comments_line_item_id_idx
  on public.line_item_comments (line_item_id);

alter table public.line_item_comments enable row level security;

create policy "line_item_comments_select_own"
  on public.line_item_comments for select
  using (auth.uid() = user_id);

create policy "line_item_comments_insert_own"
  on public.line_item_comments for insert
  with check (auth.uid() = user_id);

create or replace function public.prevent_comment_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'line_item_comments are immutable';
end;
$$;

drop trigger if exists prevent_comment_mutation on public.line_item_comments;
create trigger prevent_comment_mutation
  before update or delete on public.line_item_comments
  for each row
  execute procedure public.prevent_comment_mutation();

revoke update, delete, truncate on public.line_item_comments from authenticated, anon, public;
grant select, insert on public.line_item_comments to authenticated;
