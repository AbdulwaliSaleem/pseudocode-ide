-- PseudoIDE accounts and classrooms.
-- Note: the live project also has extra hardening applied by the setup (policy helpers in a private schema). Do not re-run this file against it.
-- Paste this whole file into Supabase → SQL Editor → New query, and press Run.
-- It is safe to run again: it only creates what is missing.

-- ------------------------------------------------------------------ tables
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text not null default '',
  role text not null default 'student' check (role in ('student', 'teacher')),
  created_at timestamptz not null default now()
);

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  join_code text not null unique default upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6)),
  created_at timestamptz not null default now()
);

create table if not exists public.class_members (
  class_id uuid not null references public.classes (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (class_id, student_id)
);

create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  question text not null default '',
  starter text not null default '',
  tests jsonb not null default '[]',
  mark_scheme jsonb not null default '[]',
  due_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  code text not null default '',
  passed int not null default 0,
  total int not null default 0,
  results jsonb not null default '[]',
  score numeric,
  out_of numeric,
  updated_at timestamptz not null default now(),
  unique (assignment_id, student_id)
);

create index if not exists class_members_student_idx on public.class_members (student_id);
create index if not exists assignments_class_idx on public.assignments (class_id);
create index if not exists submissions_assignment_idx on public.submissions (assignment_id);

-- ------------------------------------------------------------------ new users get a profile
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id, new.email,
    coalesce(left(new.raw_user_meta_data ->> 'full_name', 80), ''),
    case when new.raw_user_meta_data ->> 'role' = 'teacher' then 'teacher' else 'student' end
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------------------------------------------------------ helpers (avoid policy loops)
create or replace function public.is_teacher() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'teacher')
$$;
create or replace function public.teaches_class(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from classes where id = cid and teacher_id = auth.uid())
$$;
create or replace function public.in_class(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from class_members where class_id = cid and student_id = auth.uid())
$$;
create or replace function public.teaches_student(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from class_members m join classes c on c.id = m.class_id
                 where m.student_id = sid and c.teacher_id = auth.uid())
$$;
create or replace function public.is_my_teacher(tid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from classes c join class_members m on m.class_id = c.id
                 where c.teacher_id = tid and m.student_id = auth.uid())
$$;
create or replace function public.assignment_class(aid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select class_id from assignments where id = aid
$$;

-- Students join with the class code; they can't see a class before joining.
create or replace function public.join_class(p_code text) returns json
language plpgsql security definer set search_path = public as $$
declare c classes;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into c from classes where join_code = upper(trim(p_code));
  if c.id is null then raise exception 'No class has that code'; end if;
  if c.teacher_id = auth.uid() then raise exception 'You teach this class'; end if;
  insert into class_members (class_id, student_id) values (c.id, auth.uid()) on conflict do nothing;
  return json_build_object('id', c.id, 'name', c.name);
end $$;

-- ------------------------------------------------------------------ row level security
alter table public.profiles enable row level security;
alter table public.classes enable row level security;
alter table public.class_members enable row level security;
alter table public.assignments enable row level security;
alter table public.submissions enable row level security;

-- profiles: see yourself, your students (teachers) and your teachers (students). Only your name can change.
drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select to authenticated
  using (id = auth.uid() or public.teaches_student(id) or public.is_my_teacher(id));
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

-- classes: teachers manage their own; students see classes they joined.
drop policy if exists "classes read" on public.classes;
create policy "classes read" on public.classes for select to authenticated
  using (teacher_id = auth.uid() or public.in_class(id));
drop policy if exists "classes insert" on public.classes;
create policy "classes insert" on public.classes for insert to authenticated
  with check (teacher_id = auth.uid() and public.is_teacher());
drop policy if exists "classes update" on public.classes;
create policy "classes update" on public.classes for update to authenticated
  using (teacher_id = auth.uid()) with check (teacher_id = auth.uid());
drop policy if exists "classes delete" on public.classes;
create policy "classes delete" on public.classes for delete to authenticated
  using (teacher_id = auth.uid());

-- class members: joining goes through join_class(); students can leave, teachers can remove.
drop policy if exists "members read" on public.class_members;
create policy "members read" on public.class_members for select to authenticated
  using (student_id = auth.uid() or public.teaches_class(class_id));
drop policy if exists "members delete" on public.class_members;
create policy "members delete" on public.class_members for delete to authenticated
  using (student_id = auth.uid() or public.teaches_class(class_id));

-- assignments: the class teacher manages them; class members can read them.
drop policy if exists "assignments read" on public.assignments;
create policy "assignments read" on public.assignments for select to authenticated
  using (public.teaches_class(class_id) or public.in_class(class_id));
drop policy if exists "assignments write" on public.assignments;
create policy "assignments write" on public.assignments for all to authenticated
  using (public.teaches_class(class_id)) with check (public.teaches_class(class_id));

-- submissions: students write their own (for classes they're in); teachers read their classes'.
drop policy if exists "submissions read" on public.submissions;
create policy "submissions read" on public.submissions for select to authenticated
  using (student_id = auth.uid() or public.teaches_class(public.assignment_class(assignment_id)));
drop policy if exists "submissions insert" on public.submissions;
create policy "submissions insert" on public.submissions for insert to authenticated
  with check (student_id = auth.uid() and public.in_class(public.assignment_class(assignment_id)));
drop policy if exists "submissions update" on public.submissions;
create policy "submissions update" on public.submissions for update to authenticated
  using (student_id = auth.uid()) with check (student_id = auth.uid() and public.in_class(public.assignment_class(assignment_id)));

-- ------------------------------------------------------------------ registration fields (migration 002)
alter table public.profiles
  add column if not exists username text,
  add column if not exists first_name text not null default '',
  add column if not exists last_name text not null default '',
  add column if not exists country text not null default '';

create unique index if not exists profiles_username_key on public.profiles (lower(username));

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  u text := lower(trim(coalesce(m ->> 'username', '')));
  fn text := left(trim(coalesce(m ->> 'first_name', '')), 40);
  ln text := left(trim(coalesce(m ->> 'last_name', '')), 40);
begin
  if u !~ '^[a-z0-9_.]{3,20}$' or exists (select 1 from profiles where lower(username) = u) then u := null; end if;
  insert into public.profiles (id, email, full_name, role, username, first_name, last_name, country)
  values (
    new.id, new.email,
    coalesce(nullif(left(m ->> 'full_name', 80), ''), trim(fn || ' ' || ln), ''),
    case when m ->> 'role' = 'teacher' then 'teacher' else 'student' end,
    u, fn, ln, left(coalesce(m ->> 'country', ''), 60)
  )
  on conflict (id) do nothing;
  return new;
end $$;

-- Sign in with a username: returns the email to sign in with, but only when the password
-- is right (so usernames can't be used to look up email addresses). Null otherwise.
drop function if exists public.email_for_login(text);
create or replace function public.email_for_login(p_login text, p_password text) returns text
language plpgsql stable security definer set search_path = public, extensions as $$
declare e text;
begin
  if position('@' in p_login) > 0 then return trim(p_login); end if;
  select u.email into e from profiles p join auth.users u on u.id = p.id
   where lower(p.username) = lower(trim(p_login))
     and u.encrypted_password = crypt(p_password, u.encrypted_password);
  return e;
end $$;

create or replace function public.username_available(p_username text) returns boolean
language sql stable security definer set search_path = public as $$
  select lower(trim(p_username)) ~ '^[a-z0-9_.]{3,20}$'
     and not exists (select 1 from profiles where lower(username) = lower(trim(p_username)))
$$;

grant execute on function public.email_for_login(text, text) to anon, authenticated;
grant execute on function public.username_available(text) to anon, authenticated;
grant update (full_name, first_name, last_name, country) on public.profiles to authenticated;

-- 004: let people delete their own account (Google Play and Apple require in-app account deletion).
-- Safe to run twice.
--
-- delete_my_account() deletes the caller's auth.users row. Everything else goes with it through the existing
-- ON DELETE CASCADE foreign keys: profiles → classes they teach (and those classes' members, tasks and hand-ins),
-- class memberships, submissions and user_progress.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'You need to be signed in to delete your account';
  end if;
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- 007: class settings and public profiles. Same as migrations/007_class_settings.sql.

-- 1. New class columns. Teachers update them through the existing "classes update" policy (own classes only).
alter table public.classes add column if not exists description text;
alter table public.classes add column if not exists archived boolean not null default false;
alter table public.classes drop constraint if exists classes_description_len;
alter table public.classes add constraint classes_description_len check (description is null or char_length(description) <= 300);

-- 2. A new join code for a class (when the old one was shared too widely). Only the class's teacher can do it.
create or replace function public.new_join_code(p_class uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare code text;
begin
  if not exists (select 1 from public.classes where id = p_class and teacher_id = auth.uid()) then
    raise exception 'Only the teacher of this class can change its code.';
  end if;
  loop
    code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from public.classes where join_code = code);
  end loop;
  update public.classes set join_code = code where id = p_class;
  return code;
end $$;
revoke all on function public.new_join_code(uuid) from public, anon;
grant execute on function public.new_join_code(uuid) to authenticated;

-- 3. Joining: an archived class takes no new students (same function as before plus that check).
create or replace function public.join_class(p_code text) returns json
language plpgsql security definer set search_path = public as $$
declare c classes;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into c from classes where join_code = upper(trim(p_code));
  if c.id is null then raise exception 'No class has that code'; end if;
  if c.teacher_id = auth.uid() then raise exception 'You teach this class'; end if;
  if c.archived then raise exception 'This class is closed. Ask your teacher.'; end if;
  insert into class_members (class_id, student_id) values (c.id, auth.uid()) on conflict do nothing;
  return json_build_object('id', c.id, 'name', c.name);
end $$;

-- 4. Seeing other people's profiles (added the same day, before 007 was run). Profiles stay locked down (only you,
--    your teachers and your students can read the table, and that includes email). These two functions return only
--    the public fields (name, username, picture, bio, role) of people you share a class with. Never the email.

-- The people in a class (teacher first, then students), for its teacher or anyone in it.
create or replace function public.class_people(p_class uuid)
returns table (id uuid, full_name text, username text, avatar_url text, bio text, role text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.classes c where c.id = p_class and c.teacher_id = auth.uid())
     and not exists (select 1 from public.class_members m where m.class_id = p_class and m.student_id = auth.uid()) then
    raise exception 'You are not in this class.';
  end if;
  return query
    select p.id, p.full_name, p.username, p.avatar_url, p.bio, p.role
    from public.classes c join public.profiles p on p.id = c.teacher_id where c.id = p_class
    union all
    select p.id, p.full_name, p.username, p.avatar_url, p.bio, p.role
    from (select m.student_id, m.joined_at from public.class_members m where m.class_id = p_class order by m.joined_at) s
    join public.profiles p on p.id = s.student_id;
end $$;
revoke all on function public.class_people(uuid) from public, anon;
grant execute on function public.class_people(uuid) to authenticated;

-- One person's public profile and the names of the classes you share. Null when you share no class.
create or replace function public.public_profile(p_user uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
declare shared text[]; r json;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select coalesce(array_agg(distinct c.name), '{}') into shared
  from public.classes c
  where (c.teacher_id = auth.uid() or exists (select 1 from public.class_members m where m.class_id = c.id and m.student_id = auth.uid()))
    and (c.teacher_id = p_user or exists (select 1 from public.class_members m where m.class_id = c.id and m.student_id = p_user));
  if p_user <> auth.uid() and cardinality(shared) = 0 then return null; end if;
  select json_build_object('id', p.id, 'full_name', p.full_name, 'username', p.username, 'avatar_url', p.avatar_url,
    'bio', p.bio, 'role', p.role, 'joined', p.created_at, 'classes', to_json(shared)) into r
  from public.profiles p where p.id = p_user;
  return r;
end $$;
revoke all on function public.public_profile(uuid) from public, anon;
grant execute on function public.public_profile(uuid) to authenticated;

-- 008 (2026-12-09): Free plan limits, rewarded-ad credits and PseudoIDE Pro (version 1.1).
--
-- EVERYTHING HERE IS SWITCHED OFF until the owner runs:
--   update public.app_config set value = 'true' where key = 'monetization_enabled';
-- While it is off, every check below lets everything through and nothing is counted, so running this migration
-- changes nothing for current users (website or the 1.0.0 phone app).
--
-- Day boundary: all "per day" limits reset at 00:00 UTC (private.utc_day()). Documented in docs/monetization.md.
-- Safe to run more than once. Run it in the Supabase SQL Editor. Never re-run schema.sql on the live database.
--
-- Who can change what:
--   * Users can only READ their own plan rows (RLS). They can't give themselves Pro, credits or unlocks.
--   * Ad credits are added only by grant_ad_reward(), which only the service role can run. It is called by
--     api/ad-reward.js after it has checked Google's signature on the AdMob server-side verification callback.
--   * Pro is set only by set_entitlement() (service role), called by api/billing-webhook.js (RevenueCat), or by
--     the owner in the SQL Editor for school licences.
--   * Daily uses are counted by consume_feature() (signed-in users, called by api/buddy.js with the user's token),
--     and the class / task / student / program limits are checked by triggers, so a modified app can't skip them.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ------------------------------------------------------------------ 1. the switch and the limits
create table if not exists public.app_config (
  key text primary key check (key ~ '^[a-z_]{1,60}$'),
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.app_config enable row level security;
drop policy if exists "config read" on public.app_config;
create policy "config read" on public.app_config for select to anon, authenticated using (true);
revoke insert, update, delete on public.app_config from anon, authenticated;

insert into public.app_config (key, value) values
  ('monetization_enabled', 'false'),
  -- Free plan. Daily ones reset at 00:00 UTC. "classes" and "class_students" are totals, "programs" is the number
  -- of programs backed up to the account. max_ad_credits caps how many unused ad credits one feature can hold.
  ('free_limits', '{"ai_help": 3, "ai_task": 0, "exam": 1, "mark_exam": 1, "task_create": 1, "classes": 1, "class_students": 30, "programs": 10, "max_ad_credits": 5}')
on conflict (key) do nothing;

-- ------------------------------------------------------------------ 2. tables (read your own rows only)
-- Pro. One row per user. expires_at null = never expires (e.g. a school licence set by hand).
create table if not exists public.entitlements (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text not null default 'pro' check (plan in ('pro')),
  source text not null check (source in ('google_play', 'app_store', 'paddle', 'web', 'revenuecat', 'school', 'manual')),
  expires_at timestamptz,
  provider_ref text check (provider_ref is null or char_length(provider_ref) <= 200),
  updated_at timestamptz not null default now()
);

-- Daily uses of the metered features (ai_help, ai_task, exam, mark_exam), per UTC day.
create table if not exists public.feature_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  feature text not null check (feature ~ '^[a-z_]{1,30}$'),
  day date not null,
  used int not null default 0 check (used >= 0),
  primary key (user_id, feature, day)
);

-- Unused credits from watched ads. One watched ad = one credit = one more use of that feature.
create table if not exists public.ad_credits (
  user_id uuid not null references auth.users (id) on delete cascade,
  feature text not null check (feature ~ '^[a-z_]{1,30}$'),
  credits int not null default 0 check (credits >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, feature)
);

-- Every rewarded ad the server has accepted (its AdMob transaction id), so a callback can't be replayed.
create table if not exists public.ad_rewards (
  transaction_id text primary key check (char_length(transaction_id) between 1 and 200),
  user_id uuid not null references auth.users (id) on delete cascade,
  feature text not null,
  ad_unit text,
  created_at timestamptz not null default now()
);
create index if not exists ad_rewards_user_idx on public.ad_rewards (user_id, created_at);

-- Themes (and buddy skins) unlocked for 24 hours by an ad.
create table if not exists public.timed_unlocks (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('theme', 'skin')),
  item text not null check (item ~ '^[a-z0-9_-]{1,40}$'),
  expires_at timestamptz not null,
  primary key (user_id, kind, item)
);

alter table public.entitlements enable row level security;
alter table public.feature_usage enable row level security;
alter table public.ad_credits enable row level security;
alter table public.ad_rewards enable row level security;
alter table public.timed_unlocks enable row level security;

drop policy if exists "entitlements read own" on public.entitlements;
create policy "entitlements read own" on public.entitlements for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "usage read own" on public.feature_usage;
create policy "usage read own" on public.feature_usage for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "credits read own" on public.ad_credits;
create policy "credits read own" on public.ad_credits for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "unlocks read own" on public.timed_unlocks;
create policy "unlocks read own" on public.timed_unlocks for select to authenticated using (user_id = (select auth.uid()));
-- ad_rewards: no policies, so only the service role (and the dashboard) can see it.
revoke insert, update, delete on public.entitlements, public.feature_usage, public.ad_credits, public.ad_rewards, public.timed_unlocks from anon, authenticated;

-- ------------------------------------------------------------------ 3. private helpers
create or replace function private.monetization_on() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select value = 'true'::jsonb from public.app_config where key = 'monetization_enabled'), false)
$$;

create or replace function private.free_limit(p_key text) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select (value ->> p_key)::int from public.app_config where key = 'free_limits'), 0)
$$;

create or replace function private.utc_day() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'utc')::date $$;

create or replace function private.is_pro(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.entitlements e
                 where e.user_id = p_user and e.plan = 'pro' and (e.expires_at is null or e.expires_at > now()))
$$;

-- Uses one ad credit if there is one. True when a credit was used.
create or replace function private.take_credit(p_user uuid, p_feature text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.ad_credits set credits = credits - 1, updated_at = now()
   where user_id = p_user and feature = p_feature and credits > 0;
  return found;
end $$;

create or replace function private.credits_of(p_user uuid, p_feature text) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select credits from public.ad_credits where user_id = p_user and feature = p_feature), 0)
$$;

-- Raised when a free limit is hit. MESSAGE is friendly text (older apps show it as it is). DETAIL is a code the
-- new website and app read to show the "watch an ad or get Pro" sheet: plan_limit:<feature>.
create or replace function private.limit_hit(p_feature text, p_text text) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'P0001', message = p_text, detail = 'plan_limit:' || p_feature;
end $$;

revoke all on all functions in schema private from public, anon, authenticated;

-- ------------------------------------------------------------------ 4. functions the apps call
-- Use one go of a daily feature: Pro → free quota → an ad credit. Atomic (the counter row is locked by the update).
-- Returns { allowed, source: off|pro|free|credit, remaining (free uses left today), credits, limit, feature }.
create or replace function public.consume_feature(p_feature text) returns json
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); lim int; n int; today date := private.utc_day();
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if p_feature not in ('ai_help', 'ai_task', 'exam', 'mark_exam') then raise exception 'Unknown feature %', p_feature; end if;
  if not private.monetization_on() then return json_build_object('allowed', true, 'source', 'off', 'feature', p_feature); end if;
  if private.is_pro(uid) then return json_build_object('allowed', true, 'source', 'pro', 'feature', p_feature); end if;
  lim := private.free_limit(p_feature);
  insert into public.feature_usage (user_id, feature, day, used) values (uid, p_feature, today, 0) on conflict do nothing;
  update public.feature_usage set used = used + 1
   where user_id = uid and feature = p_feature and day = today and used < lim
   returning used into n;
  if n is not null then
    return json_build_object('allowed', true, 'source', 'free', 'feature', p_feature, 'limit', lim,
      'remaining', lim - n, 'credits', private.credits_of(uid, p_feature));
  end if;
  if private.take_credit(uid, p_feature) then
    return json_build_object('allowed', true, 'source', 'credit', 'feature', p_feature, 'limit', lim,
      'remaining', 0, 'credits', private.credits_of(uid, p_feature));
  end if;
  return json_build_object('allowed', false, 'source', 'none', 'feature', p_feature, 'limit', lim, 'remaining', 0, 'credits', 0);
end $$;

-- Everything the apps need to show the plan: the switch, Pro, today's uses, credits, unlocks and the limits.
create or replace function public.my_plan() returns json
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); e public.entitlements; today date := private.utc_day();
begin
  if uid is null then
    return json_build_object('enabled', private.monetization_on(), 'pro', false,
      'limits', (select value from public.app_config where key = 'free_limits'));
  end if;
  select * into e from public.entitlements where user_id = uid;
  return json_build_object(
    'enabled', private.monetization_on(),
    'pro', private.is_pro(uid),
    'pro_until', e.expires_at,
    'pro_source', e.source,
    'day', today,
    'limits', (select value from public.app_config where key = 'free_limits'),
    'used', coalesce((select json_object_agg(feature, used) from public.feature_usage where user_id = uid and day = today), '{}'::json),
    'credits', coalesce((select json_object_agg(feature, credits) from public.ad_credits where user_id = uid and credits > 0), '{}'::json),
    'unlocks', coalesce((select json_agg(json_build_object('kind', kind, 'item', item, 'expires_at', expires_at))
                          from public.timed_unlocks where user_id = uid and expires_at > now()), '[]'::json),
    'classes', (select count(*) from public.classes where teacher_id = uid)
  );
end $$;

-- A class's results for exporting (CSV / printable report). Pro only while the switch is on.
create or replace function public.class_results(p_class uuid)
returns table (student text, username text, task text, passed int, total int, score numeric, out_of numeric, handed_in timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.classes c where c.id = p_class and c.teacher_id = auth.uid()) then
    raise exception 'Only the teacher of this class can export its results.';
  end if;
  if private.monetization_on() and not private.is_pro(auth.uid()) then
    perform private.limit_hit('export', 'Exporting grades is part of PseudoIDE Pro.');
  end if;
  return query
    select p.full_name, p.username, a.title, s.passed, s.total, s.score, s.out_of, s.updated_at
    from public.assignments a
    join public.submissions s on s.assignment_id = a.id
    join public.profiles p on p.id = s.student_id
    where a.class_id = p_class
    order by a.created_at, p.full_name;
end $$;

-- Server only (service role): give back a use when the AI failed after consume_feature() counted it.
create or replace function public.refund_feature(p_user uuid, p_feature text, p_source text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_source = 'free' then
    update public.feature_usage set used = greatest(used - 1, 0)
     where user_id = p_user and feature = p_feature and day = private.utc_day();
  elsif p_source = 'credit' then
    insert into public.ad_credits (user_id, feature, credits) values (p_user, p_feature, 1)
    on conflict (user_id, feature) do update set credits = public.ad_credits.credits + 1, updated_at = now();
  end if;
end $$;

-- Server only (service role): one verified rewarded ad. Feature is a metered feature, class_create, task_create,
-- or theme:<id> / skin:<id> (a 24-hour unlock). Replays of the same transaction id do nothing.
create or replace function public.grant_ad_reward(p_user uuid, p_feature text, p_txn text, p_ad_unit text) returns json
language plpgsql security definer set search_path = '' as $$
declare v_kind text; v_item text; cap int := greatest(private.free_limit('max_ad_credits'), 1); c int;
begin
  if p_feature is null or not (p_feature in ('ai_help', 'ai_task', 'exam', 'mark_exam', 'class_create', 'task_create')
                               or p_feature ~ '^(theme|skin):[a-z0-9_-]{1,40}$') then
    raise exception 'Unknown reward %', p_feature;
  end if;
  if not exists (select 1 from auth.users where id = p_user) then raise exception 'Unknown user'; end if;
  insert into public.ad_rewards (transaction_id, user_id, feature, ad_unit) values (p_txn, p_user, p_feature, left(p_ad_unit, 100))
  on conflict (transaction_id) do nothing;
  if not found then return json_build_object('ok', true, 'duplicate', true); end if;
  if p_feature like '%:%' then
    v_kind := split_part(p_feature, ':', 1); v_item := split_part(p_feature, ':', 2);
    insert into public.timed_unlocks (user_id, kind, item, expires_at) values (p_user, v_kind, v_item, now() + interval '24 hours')
    on conflict (user_id, kind, item) do update set expires_at = now() + interval '24 hours';
    return json_build_object('ok', true, 'unlocked', p_feature);
  end if;
  insert into public.ad_credits (user_id, feature, credits) values (p_user, p_feature, 1)
  on conflict (user_id, feature) do update set credits = least(public.ad_credits.credits + 1, cap), updated_at = now()
  returning credits into c;
  return json_build_object('ok', true, 'credits', c);
end $$;

-- Server only (service role): Pro from a purchase webhook (or by hand for a school). p_expires null = no end.
-- A different source never cuts short a longer Pro (a store expiry doesn't end a school licence).
create or replace function public.set_entitlement(p_user uuid, p_source text, p_expires timestamptz, p_ref text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.entitlements (user_id, plan, source, expires_at, provider_ref, updated_at)
  values (p_user, 'pro', p_source, p_expires, left(p_ref, 200), now())
  on conflict (user_id) do update
     set source = excluded.source, expires_at = excluded.expires_at, provider_ref = excluded.provider_ref, updated_at = now()
   where public.entitlements.source = excluded.source
      or (public.entitlements.expires_at is not null and public.entitlements.expires_at <= now())
      or excluded.expires_at is null
      or (public.entitlements.expires_at is not null and excluded.expires_at > public.entitlements.expires_at);
end $$;

revoke all on function public.consume_feature(text) from public, anon;
revoke all on function public.my_plan() from public;
revoke all on function public.class_results(uuid) from public, anon;
revoke all on function public.refund_feature(uuid, text, text) from public, anon, authenticated;
revoke all on function public.grant_ad_reward(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.set_entitlement(uuid, text, timestamptz, text) from public, anon, authenticated;
grant execute on function public.consume_feature(text) to authenticated;
grant execute on function public.my_plan() to anon, authenticated;
grant execute on function public.class_results(uuid) to authenticated;
grant execute on function public.refund_feature(uuid, text, text) to service_role;
grant execute on function public.grant_ad_reward(uuid, text, text, text) to service_role;
grant execute on function public.set_entitlement(uuid, text, timestamptz, text) to service_role;

-- ------------------------------------------------------------------ 5. limits checked by triggers
-- Teachers: 1 class on the free plan (archived ones count too). Each extra class uses a class_create ad credit.
create or replace function private.check_class_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not private.monetization_on() or private.is_pro(new.teacher_id) then return new; end if;
  if (select count(*) from public.classes where teacher_id = new.teacher_id) >= private.free_limit('classes') then
    if not private.take_credit(new.teacher_id, 'class_create') then
      perform private.limit_hit('class_create', 'The free plan has ' || private.free_limit('classes') || ' class. Watch a short ad for one more, or get PseudoIDE Pro.');
    end if;
  end if;
  return new;
end $$;
drop trigger if exists classes_plan_limit on public.classes;
create trigger classes_plan_limit before insert on public.classes for each row execute function private.check_class_limit();

-- Teachers: 1 new task per class per UTC day (new, copied or AI-written). Each extra uses a task_create credit.
create or replace function private.check_task_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  if not private.monetization_on() then return new; end if;
  select teacher_id into t from public.classes where id = new.class_id;
  if t is null or private.is_pro(t) then return new; end if;
  if (select count(*) from public.assignments
       where class_id = new.class_id and created_at >= private.utc_day()::timestamp at time zone 'utc') >= private.free_limit('task_create') then
    if not private.take_credit(t, 'task_create') then
      perform private.limit_hit('task_create', 'The free plan sets ' || private.free_limit('task_create') || ' task a day for each class. Watch a short ad for one more, or get PseudoIDE Pro.');
    end if;
  end if;
  return new;
end $$;
drop trigger if exists assignments_plan_limit on public.assignments;
create trigger assignments_plan_limit before insert on public.assignments for each row execute function private.check_task_limit();

-- Classes of a free-plan teacher take up to 30 students. Students already in a class are never removed.
create or replace function private.check_class_size() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  if not private.monetization_on() then return new; end if;
  select teacher_id into t from public.classes where id = new.class_id;
  if t is null or private.is_pro(t) then return new; end if;
  if exists (select 1 from public.class_members where class_id = new.class_id and student_id = new.student_id) then return new; end if;
  if (select count(*) from public.class_members where class_id = new.class_id) >= private.free_limit('class_students') then
    perform private.limit_hit('class_students', 'This class is full (' || private.free_limit('class_students') || ' students on the free plan). Ask your teacher.');
  end if;
  return new;
end $$;
drop trigger if exists class_members_plan_limit on public.class_members;
create trigger class_members_plan_limit before insert on public.class_members for each row execute function private.check_class_size();

-- Programs backed up to the account: 10 on the free plan. A backup that already had more may stay or shrink,
-- it just can't grow past the limit.
create or replace function private.check_program_count() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int; before_n int := 0; lim int; cur jsonb; prev jsonb;
begin
  -- The phone app stores { v, programs: [...], deleted, files }; a bare array is also counted.
  cur := case when jsonb_typeof(new.data) = 'array' then new.data else new.data -> 'programs' end;
  if not private.monetization_on() or private.is_pro(new.user_id) or jsonb_typeof(cur) is distinct from 'array' then return new; end if;
  lim := private.free_limit('programs');
  n := jsonb_array_length(cur);
  if tg_op = 'UPDATE' then
    prev := case when jsonb_typeof(old.data) = 'array' then old.data else old.data -> 'programs' end;
    if jsonb_typeof(prev) = 'array' then before_n := jsonb_array_length(prev); end if;
  end if;
  if n > lim and n > before_n then
    perform private.limit_hit('programs', 'The free plan keeps ' || lim || ' programs. Delete one, or get PseudoIDE Pro for unlimited programs.');
  end if;
  return new;
end $$;
-- user_programs comes from migration 005 (not in schema.sql), so only add the trigger where the table exists.
do $$ begin
  if to_regclass('public.user_programs') is not null then
    drop trigger if exists user_programs_plan_limit on public.user_programs;
    create trigger user_programs_plan_limit before insert or update on public.user_programs for each row execute function private.check_program_count();
  end if;
end $$;

revoke all on all functions in schema private from public, anon, authenticated;
