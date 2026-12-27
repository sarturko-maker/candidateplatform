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

-- What the local stand-ins keep: who is signed in, and emails that were never sent.
create schema local;
create table local.session (
  token_hash text primary key,
  sign_in_id uuid not null,
  made_at timestamptz not null default now()
);
create table local.outbox (
  id bigint primary key generated always as identity,
  at timestamptz not null default now(),
  recipient text not null,
  subject text not null,
  body text not null
);
