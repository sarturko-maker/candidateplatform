-- A company's first steps: creating its own account, its free trial, and which
-- tests it may look through before it chooses one.

alter table app.company
  -- Empty until the admin approves the company, which opens the templates and the team.
  add column approved_at timestamptz,
  -- The free trial. The second number counts everyone the company has ever
  -- invited, so that deleting a role doesn't start the trial again.
  add column candidates_allowed int not null default 5 check (candidates_allowed between 0 and 10000),
  add column candidates_invited int not null default 0;

create function app.count_invited() returns trigger
  language plpgsql security definer set search_path = ''
  as $$ begin
    update app.company set candidates_invited = candidates_invited + 1
      where id = (select company_id from app.role where id = new.role_id);
    return null;
  end $$;
revoke execute on function app.count_invited() from public;
create trigger count_invited after insert on app.attempt
  for each row execute function app.count_invited();

-- Whoever the test is for. Approved companies can open and use a template.
-- Anyone at all can open a demo, and nobody can use one for a role.
alter table app.test_version
  add column kind text not null default 'template' check (kind in ('template', 'demo', 'company')),
  add column company_id uuid references app.company (id) on delete cascade,
  add column copied_from uuid references app.test_version (id) on delete set null,
  add column about text not null default '', -- A line for companies, shown under the title.
  add check ((kind = 'company') = (company_id is not null));

-- An address that asked for an account and hasn't used its link yet.
create table app.sign_up (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  -- Scrambled, so that someone who reads this table can't use the link.
  token_hash text not null unique,
  made_at timestamptz not null default now()
);
create index sign_up_email on app.sign_up (lower(email), made_at);
alter table app.sign_up enable row level security;

create function app.is_approved() returns boolean
  language sql stable security definer set search_path = ''
  as $$ select exists (select from app.company where id = app.my_company() and approved_at is not null) $$;
revoke execute on function app.is_approved() from public;
grant execute on function app.is_approved() to authenticated;

-- Takes the place of app.is_live, which let any company use any live test.
create function app.may_use(version uuid) returns boolean
  language sql stable security definer set search_path = ''
  as $$ select app.is_approved() and exists (
    select from app.test_version where id = version and state = 'live' and kind = 'template') $$;
revoke execute on function app.may_use(uuid) from public;
grant execute on function app.may_use(uuid) to authenticated;
alter policy role_add on app.role
  with check (company_id = (select app.my_company()) and app.may_use(test_version_id));
drop function app.is_live(uuid);
-- Anyone can create a company, so only an approved one can add people to its team.
alter policy person_add_to_team on app.person
  with check (kind = 'company' and company_id = (select app.my_company()) and (select app.is_approved()));

drop policy test_version_to_choose on app.test_version;
create policy test_version_template on app.test_version for select to authenticated
  using (kind = 'template' and state = 'live' and (select app.is_approved()));
create policy test_version_in_role on app.test_version for select to authenticated
  using ((select app.my_company()) is not null and id in (select test_version_id from app.role));
create policy test_version_demo on app.test_version for select to authenticated
  using (kind = 'demo' and state = 'live');
grant select (kind, about) on app.test_version to authenticated;

-- What a candidate would get of a test, for someone who may look through it
-- first. The columns themselves stay closed to everyone. Nothing about marking
-- is in here.
create function app.open_test(version uuid)
  returns table (kind text, title text, about text, acts_for text, email text, files jsonb, contract jsonb, twist text)
  language sql stable security definer set search_path = ''
  as $$ select v.kind, v.title, v.about, v.acts_for, v.email, v.files, v.contract, v.twist
    from app.test_version v
    where v.id = version and v.state = 'live'
      and (v.kind = 'demo' or (v.kind = 'template' and app.is_approved())) $$;
revoke execute on function app.open_test(uuid) from public;
grant execute on function app.open_test(uuid) to authenticated;
