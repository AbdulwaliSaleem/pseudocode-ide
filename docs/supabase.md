# Supabase (accounts, classrooms, progress)

- Live project URL: `https://twizeetvlybhwzkohlka.supabase.co`.
- The browser gets the URL and the anon key from `/api/config`, which reads the Vercel env vars `SUPABASE_URL` and
  `SUPABASE_ANON_KEY`. The anon key is meant to be public: all access is controlled by row level security (RLS).

## ⚠️ Rules for changing the database

1. **Never run `supabase/schema.sql` against the live project.** It is the base schema for a new, empty project. The
   live database also has hardening that is not in that file: the policy helper functions (`is_teacher`,
   `teaches_class`, `in_class` and so on) were moved into a private schema and locked down. Running the file again would
   put back the older, weaker versions.
2. Every change is a **new numbered migration** in `supabase/migrations/` (`004_…sql`, then `005_…sql` and so on). Write
   it so it is safe to run twice: use `if not exists`, `create or replace`, and `drop policy if exists` before
   `create policy`.
3. Also append the change to `schema.sql`, so a brand-new project gets everything from one file. Then update this page.
4. Apply it to the live project through the Supabase SQL editor or the Supabase connector, and then check it worked.
   An agent without database access should ask the owner (or a thread that has the connector) to run it.

## Tables

| Table | Columns (main ones) | Who can see or change it (RLS) |
| --- | --- | --- |
| `profiles` | `id` (= `auth.users.id`), `email`, `full_name`, `role` (`student`/`teacher`), `username` (unique, lower-case), `first_name`, `last_name`, `country`, `bio` (≤ 200), `avatar_url` (≤ 500), `created_at` | Read: yourself, your students (teachers), your teachers (students). Update: only your own name and country columns |
| `classes` | `id`, `teacher_id` → profiles, `name`, `join_code` (6 characters, unique), `description` (≤ 300, students see it), `archived` (hidden from students, no new joins), `created_at` | The teacher manages their own; students read the classes they joined. Only teachers can create one |
| `class_members` | `class_id` → classes, `student_id` → profiles, `joined_at` | The student and the class teacher can read and delete. Inserts go only through `join_class()` |
| `assignments` | `id`, `class_id`, `title`, `question`, `starter`, `tests` (jsonb), `mark_scheme` (jsonb), `due_at` | The teacher manages; class members read |
| `submissions` | `assignment_id`, `student_id`, `code`, `passed`, `total`, `results`, `score`, `out_of`, `updated_at`; unique per (assignment, student) | Students write their own (only for classes they are in); teachers read their classes' submissions |
| `user_progress` | `user_id` (primary key → auth.users), `data` jsonb (under 1 MB), `updated_at` | Each user reads and writes only their own row |
| `feedback` | `id`, `user_id` (null when signed out), `message`, `contact`, `app_version`, `platform`, `created_at` | Anyone can insert (as themselves or anonymous). Nobody can read through the API: the owner reads them in the Supabase dashboard |
| `app_events` | `id`, `name` (a feature name like `run`), `platform`, `app_version`, `day` | Anyone can insert; no user or device id is stored. Read only in the dashboard |
| `user_programs` | `user_id` (primary key → auth.users), `data` jsonb `{ v, programs, deleted, files }` from the phone app (under 4 MB), `updated_at` | Each user reads and writes only their own row |

A trigger, `on_auth_user_created`, runs `handle_new_user()`. It makes a `profiles` row from the sign-up metadata:
`first_name`, `last_name`, `full_name`, `username`, `country` and `role`.

## Functions (RPC)

| Function | Who | What |
| --- | --- | --- |
| `join_class(p_code)` | signed in | Joins the class with that code. Errors: "No class has that code", "You teach this class", "This class is closed" (archived, migration 007) |
| `class_people(p_class)` | the class's teacher or students | The teacher, then the students, with public fields only: `id, full_name, username, avatar_url, bio, role` (never email). Used for a student's Classmates list (migration 007) |
| `public_profile(p_user)` | signed in | One person's public fields plus `joined` and `classes` (the names of classes you share). Returns null when you share no class, so you can't look up strangers (migration 007) |
| `new_join_code(p_class)` | the class's teacher | Gives the class a new unused 6-character code and returns it; the old one stops working (migration 007) |
| `email_for_login(p_login, p_password)` | anon | If `p_login` has an `@`, returns it. Otherwise returns the email for that username **only if the password is right**, so usernames can't be used to find email addresses |
| `username_available(p_username)` | anon | True if the username matches `^[a-z0-9_.]{3,20}$` and is free |
| `delete_my_account()` | signed in | Deletes the caller's own `auth.users` row. Everything else (profile, classes they teach, memberships, hand-ins, progress) goes with it through `on delete cascade`. Used by the app and `delete-account.html` |

## Migrations

| File | What |
| --- | --- |
| `schema.sql` | Base tables, RLS and helpers, with 002 appended (for new projects only) |
| `migrations/002_profile_fields.sql` | Registration fields, username sign-in, `username_available` |
| `migrations/003_user_progress.sql` | `user_progress` table for per-account badges |
| `migrations/004_delete_account.sql` | `delete_my_account()` for in-app and web account deletion (Google Play rule). Applied to the live project on 2026-12-05 |
| `migrations/007_class_settings.sql` | Class settings: `classes.description` and `archived`, `new_join_code()`, and `join_class()` refusing archived classes. Section 4: `class_people()` and `public_profile()` so classmates and teachers can see each other's public profile without opening up the `profiles` table (which has emails). Tested on a local Postgres 16 (run twice; outsiders get nothing). Renaming a class and editing a task needed no change (the update policies already allowed it). The app and website select `*` from `classes`, so they still work before this is run; only description, archive and new code fail until then. Applied to the live project on 2026-12-07 by the owner in the SQL Editor (checked: both columns, the length check, the three functions for signed-in users only, and join_class refusing archived classes) |
| `migrations/006_profile_edit.sql` | Edit profile: `profiles.bio` and `avatar_url` (users may update them), `set_my_username()` (checks the format and that the name is free), and the public `avatars` storage bucket (512 KB, JPEG/PNG/WebP) where each user can write only `<their id>/…`. Files are not removed by `delete_my_account()`, so the app and delete-account.html remove the picture first. Applied to the live project on 2026-12-06 by the owner in the SQL Editor (checked: columns, grants, function, bucket and 4 policies) |
| `migrations/008_monetization.sql` | Version 1.1 (branch `monetization-1.1`): `app_config` (switch `monetization_enabled`, OFF by default, and `free_limits`), `entitlements`, `feature_usage` (per UTC day), `ad_credits`, `ad_rewards`, `timed_unlocks`; RPCs `consume_feature`, `my_plan`, `class_results` (signed in) and `grant_ad_reward`, `set_entitlement`, `refund_feature` (service role only); triggers limiting classes, tasks per class per day, students per class and backed-up programs (`data.programs`; the trigger is only added where `user_programs` exists, so schema.sql runs on a fresh project). Limit errors carry DETAIL `plan_limit:<feature>`. Tested twice on a local Postgres 18. **Not applied to the live project** |
| `migrations/005_app_feedback_events_programs.sql` | `feedback` (Report a problem), `app_events` (anonymous usage counts) and `user_programs` (phone app programs backed up to the account). Applied to the live project on 2026-12-06 by the owner in the SQL Editor |

## Auth settings (Supabase dashboard)

- Email confirmation is **on**. The free built-in mailer sends only a few emails per hour, so sign-up emails can be
  slow or missing during testing. A custom SMTP server would fix this.
- Authentication → URL Configuration → Site URL must be `https://pseudocodecompiler.vercel.app`, so the links in
  confirmation and reset emails come back to the site.

## Gotcha: naming the relationship in embeds

`classes` reaches `profiles` in two ways: directly through `teacher_id`, and through `class_members` (many-to-many).
A query like `select("id, name, profiles(full_name)")` therefore fails with *"Could not embed because more than one
relationship was found"* (PGRST201). Always name the foreign key:

```js
sb.from("classes").select("id, name, profiles!classes_teacher_id_fkey(full_name)")
sb.from("class_members").select("student_id, profiles!class_members_student_id_fkey(full_name, email)")
```

The local mock can't catch this. Check new queries against the live REST API with the anon key (RLS returns `[]`, but
schema errors still show up):

```bash
curl -s -G "$SUPABASE_URL/rest/v1/classes" --data-urlencode "select=id,profiles!classes_teacher_id_fkey(full_name)" \
  -H "apikey: $ANON" -H "Authorization: Bearer $ANON"
```

You can read the public URL and anon key from `https://pseudocodecompiler.vercel.app/api/config`.
