-- 007 (2026-12-07): Class settings for teachers: a description students see, archiving a finished class, and a new
-- join code. Renaming a class and editing a task need no change (teachers could already update their own rows).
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
