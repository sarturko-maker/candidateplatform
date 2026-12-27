-- For the laptop and the checks only. Never run this on Supabase, which already
-- has this role and this function.
do $$ begin
  -- A role belongs to the whole Postgres server, so the second database finds it there.
  if not exists (select from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
end $$;
grant authenticated to current_user;

create schema auth;
create function auth.uid() returns uuid language sql stable as
  $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb
             ->> 'sub')::uuid $$;
grant usage on schema auth to authenticated;
