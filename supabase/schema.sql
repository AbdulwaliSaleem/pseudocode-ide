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
