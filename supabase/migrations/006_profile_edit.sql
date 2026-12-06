-- 006 (2026-12-06): Edit profile in the phone app: a profile picture, a short bio, and changing your username.
-- Safe to run more than once. Run it in the Supabase SQL Editor (never re-run schema.sql on the live database).

-- 1. New profile columns. People can change their own bio and picture (column grants, like the name columns).
alter table public.profiles add column if not exists bio text;
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles drop constraint if exists profiles_bio_len;
alter table public.profiles add constraint profiles_bio_len check (bio is null or char_length(bio) <= 200);
alter table public.profiles drop constraint if exists profiles_avatar_url_len;
alter table public.profiles add constraint profiles_avatar_url_len check (avatar_url is null or char_length(avatar_url) <= 500);
grant update (bio, avatar_url) on public.profiles to authenticated;

-- 2. Changing your username goes through this function, so it is always checked: 3 to 20 lower-case letters,
--    numbers, dots or underscores, and not taken (the unique index on lower(username) also guards it).
create or replace function public.set_my_username(p_username text) returns text
language plpgsql security definer set search_path = '' as $$
declare u text := lower(trim(p_username));
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if u !~ '^[a-z0-9_.]{3,20}$' then raise exception 'Usernames are 3 to 20 letters, numbers, dots or underscores.'; end if;
  if exists (select 1 from public.profiles where lower(username) = u and id <> auth.uid()) then
    raise exception 'That username is taken. Try another one.';
  end if;
  update public.profiles set username = u where id = auth.uid();
  return u;
end $$;
revoke all on function public.set_my_username(text) from public, anon;
grant execute on function public.set_my_username(text) to authenticated;

-- 3. Profile pictures: a public bucket; each person can only write inside their own folder (<user id>/...).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 524288, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 524288, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "avatars read own" on storage.objects;
create policy "avatars read own" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "avatars insert own" on storage.objects;
create policy "avatars insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "avatars update own" on storage.objects;
create policy "avatars update own" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "avatars delete own" on storage.objects;
create policy "avatars delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
