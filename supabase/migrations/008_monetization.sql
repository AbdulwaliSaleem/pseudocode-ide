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
