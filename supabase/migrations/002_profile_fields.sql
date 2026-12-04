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
