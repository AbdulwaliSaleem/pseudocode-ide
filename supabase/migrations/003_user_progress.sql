-- Badges and progress are saved per account, so every new account starts from zero
-- and progress follows the user to other devices. Safe to run more than once.

create table if not exists public.user_progress (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null default '{}' check (pg_column_size(data) < 1048576),
  updated_at timestamptz not null default now()
);

alter table public.user_progress enable row level security;

drop policy if exists "progress read own" on public.user_progress;
create policy "progress read own" on public.user_progress for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "progress insert own" on public.user_progress;
create policy "progress insert own" on public.user_progress for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "progress update own" on public.user_progress;
create policy "progress update own" on public.user_progress for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
