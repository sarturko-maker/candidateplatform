-- Companies, the people in them, and the rule that keeps companies apart.
create schema app;

create table app.company (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name <> ''),
  created_at timestamptz not null default now()
);

create table app.person (
  id uuid primary key default gen_random_uuid(),
  -- Given out by the sign-in service. Empty until the person first signs in.
  sign_in_id uuid unique,
  kind text not null check (kind in ('candidate', 'company', 'admin')),
  -- The company whose team this person is in. Only company people have one.
  company_id uuid references app.company (id) on delete cascade,
  name text not null check (name <> ''),
  email text not null,
  created_at timestamptz not null default now(),
  check ((kind = 'company') = (company_id is not null))
);
create unique index person_email on app.person (lower(email));
create index person_company on app.person (company_id);

-- The signed-in person's company, or null. It runs as its owner, because a rule
-- on app.person can't itself look inside app.person.
create function app.my_company() returns uuid
  language sql stable security definer set search_path = ''
  as $$ select company_id from app.person where sign_in_id = auth.uid() $$;
revoke execute on function app.my_company() from public;

alter table app.company enable row level security;
alter table app.person enable row level security;

-- Reading only. Nobody can change anything through these rules yet.
create policy company_own on app.company for select to authenticated
  using (id = (select app.my_company()));
create policy person_self_and_team on app.person for select to authenticated
  using (sign_in_id = (select auth.uid()) or company_id = (select app.my_company()));

grant usage on schema app to authenticated;
grant execute on function app.my_company() to authenticated;
grant select on app.company to authenticated;
-- Not when they joined or signed in, which could show that a candidate already
-- used the site for somebody else.
grant select (id, kind, company_id, name, email) on app.person to authenticated;
