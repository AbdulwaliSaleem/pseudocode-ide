-- 007 (2026-12-07): Class settings for teachers (a description students see, archiving a finished class, a new join
-- code) and seeing the public profile of people you share a class with (section 4).
-- Renaming a class and editing a task need no change (teachers could already update their own rows).
-- Safe to run more than once. Run it in the Supabase SQL Editor (never re-run schema.sql on the live database).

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
