-- Phone app (2026-12-06): "Report a problem", anonymous usage counts, and programs backed up to the account.
-- Safe to run more than once. Nothing here can be read back by app users except their own programs.

-- 1. Report a problem: anyone can send one; only the owner reads them (Supabase dashboard / service role).
create table if not exists public.feedback (
  id bigint generated always as identity primary key,
  user_id uuid default auth.uid() references auth.users (id) on delete cascade,
  message text not null check (char_length(message) between 1 and 4000),
  contact text check (contact is null or char_length(contact) <= 200),
  app_version text check (app_version is null or char_length(app_version) <= 40),
  platform text check (platform is null or char_length(platform) <= 80),
  created_at timestamptz not null default now()
);
alter table public.feedback enable row level security;
drop policy if exists "feedback insert" on public.feedback;
create policy "feedback insert" on public.feedback for insert to anon, authenticated
  with check (user_id is null or user_id = (select auth.uid()));

-- 2. Anonymous usage counts (which features get used). No user id, no device id; only a feature name and the day.
create table if not exists public.app_events (
  id bigint generated always as identity primary key,
  name text not null check (name ~ '^[a-z_]{1,40}$'),
  platform text check (platform is null or platform in ('android', 'ios', 'web')),
  app_version text check (app_version is null or char_length(app_version) <= 20),
  day date not null default current_date
);
alter table public.app_events enable row level security;
drop policy if exists "events insert" on public.app_events;
create policy "events insert" on public.app_events for insert to anon, authenticated with check (true);

-- 3. Programs backed up to the account (the phone app's saved programs, as one JSON list per user).
create table if not exists public.user_programs (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null default '[]' check (pg_column_size(data) < 4194304),
  updated_at timestamptz not null default now()
);
alter table public.user_programs enable row level security;
drop policy if exists "programs read own" on public.user_programs;
create policy "programs read own" on public.user_programs for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "programs insert own" on public.user_programs;
create policy "programs insert own" on public.user_programs for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "programs update own" on public.user_programs;
create policy "programs update own" on public.user_programs for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
