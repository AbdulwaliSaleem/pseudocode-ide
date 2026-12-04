-- Adds the registration fields from the login page: first and last name, username and country,
-- and lets people sign in with their username as well as their email.
-- Safe to run more than once. (Also included at the end of supabase/schema.sql.)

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

-- Sign in with a username: returns the email to sign in with (null if there is no such user).
create or replace function public.email_for_login(p_login text) returns text
language sql stable security definer set search_path = public as $$
  select case when position('@' in p_login) > 0 then trim(p_login)
              else (select email from profiles where lower(username) = lower(trim(p_login)) limit 1) end
$$;

create or replace function public.username_available(p_username text) returns boolean
language sql stable security definer set search_path = public as $$
  select lower(trim(p_username)) ~ '^[a-z0-9_.]{3,20}$'
     and not exists (select 1 from profiles where lower(username) = lower(trim(p_username)))
$$;

grant execute on function public.email_for_login(text) to anon, authenticated;
grant execute on function public.username_available(text) to anon, authenticated;
grant update (full_name, first_name, last_name, country) on public.profiles to authenticated;
