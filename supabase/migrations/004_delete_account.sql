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
