-- The rest of the records, and who may see each one. Everything starts closed:
-- a signed-in person can do only what a rule and a grant below both allow. The
-- admin's tools don't use these rules. They go through asAdmin in lib/admin.ts.

alter table app.company add column billing_contact text not null default '';

-- What a company has bought. For the admin only.
create table app.customer_order (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.company (id) on delete cascade,
  ordered_on date not null,
  roles int not null check (roles > 0),
  amount_pence int not null check (amount_pence >= 0),
  reference text not null default '', -- An invoice number or a payment link.
  paid_on date,
  created_at timestamptz not null default now()
);
create index customer_order_company on app.customer_order (company_id);

create table app.test_version (
  id uuid primary key default gen_random_uuid(),
  title text not null check (title <> ''), -- The only part that a company sees.
  state text not null default 'draft' check (state in ('draft', 'live', 'retired')),
  -- What a candidate gets, a stage at a time. lib/candidate-copy.ts reads these.
  acts_for text not null default '',
  email text not null default '',
  files jsonb not null default '[]', -- A list of { name, text }.
  contract jsonb, -- In the shape of Contract in lib/contract.ts.
  twist text not null default '',
  -- Never for a candidate.
  model_answer text not null default '',
  reply_guide text[] not null default '{}',
  twist_guide text[] not null default '{}',
  other_sides text[] not null default '{}', -- Still to be used, next one first.
  other_sides_used text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table app.trap (
  id uuid primary key default gen_random_uuid(),
  test_version_id uuid not null references app.test_version (id) on delete cascade,
  decoy boolean not null default false,
  type text not null default '',
  clauses text not null default '',
  what_it_does text not null default '',
  caught text not null default '',
  partly_caught text not null default '',
  interview_question text not null default ''
);
create index trap_version on app.trap (test_version_id);

-- A job that a company is hiring for.
create table app.role (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.company (id) on delete cascade,
  job_title text not null check (job_title <> ''),
  test_version_id uuid not null references app.test_version (id),
  closes_on date not null,
  delete_on date not null,
  created_at timestamptz not null default now(),
  check (delete_on > closes_on and delete_on <= closes_on + interval '12 months')
);
create index role_company on app.role (company_id);

-- One candidate's go at one role's test.
create table app.attempt (
  id uuid primary key default gen_random_uuid(),
  role_id uuid not null references app.role (id) on delete cascade,
  person_id uuid not null references app.person (id) on delete cascade,
  test_version_id uuid not null references app.test_version (id),
  -- Picked at random, never counted up.
  number int not null,
  other_side text not null default '',
  extra_time_percent int not null default 0 check (extra_time_percent >= 0),
  state text not null default 'invited'
    check (state in ('invited', 'ready', 'running', 'twist', 'done', 'marked', 'deleted')),
  started_at timestamptz,
  main_ends_at timestamptz,
  twist_ends_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  unique (role_id, person_id),
  unique (role_id, number)
);
create index attempt_person on app.attempt (person_id);

-- Every new attempt takes the next name from its version's list. With none left,
-- the attempt isn't added.
create function app.take_other_side() returns trigger
  language plpgsql security definer set search_path = ''
  as $$
  begin
    select other_sides[1] into new.other_side from app.test_version
      where id = new.test_version_id for no key update;
    if new.other_side is null then
      raise exception 'This test version has no names left' using errcode = 'check_violation', constraint = 'other_sides_left';
    end if;
    update app.test_version set other_sides = other_sides[2:], other_sides_used = other_sides_used || new.other_side
      where id = new.test_version_id;
    return new;
  end $$;
revoke execute on function app.take_other_side() from public;
create trigger attempt_other_side before insert on app.attempt
  for each row execute function app.take_other_side();

create table app.answer (
  attempt_id uuid primary key references app.attempt (id) on delete cascade,
  redline text, -- The Word file's name in lib/files.ts.
  revisions jsonb not null default '[]',
  comments jsonb not null default '[]',
  reply text not null default '',
  twist text not null default '',
  words_added int,
  words_deleted int,
  upload text, -- Another file name, if the candidate sent in their own copy.
  saved_at timestamptz not null default now()
);

create table app.work_log (
  id bigint primary key generated always as identity,
  attempt_id uuid not null references app.attempt (id) on delete cascade,
  at timestamptz not null default now(),
  event text not null,
  detail jsonb not null default '{}'
);
create index work_log_attempt on app.work_log (attempt_id);

create table app.mark (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references app.attempt (id) on delete cascade,
  trap_id uuid references app.trap (id),
  result text,
  part text check (part in ('reply', 'twist')),
  score int,
  comment text not null default '',
  marked_by uuid references app.person (id) on delete set null,
  marked_at timestamptz not null default now(),
  check ((trap_id is null) <> (part is null)),
  check ((trap_id is null) = (result is null) and (part is null) = (score is null))
);
create index mark_attempt on app.mark (attempt_id);

create table app.ai_score (
  id uuid primary key default gen_random_uuid(),
  test_version_id uuid not null references app.test_version (id) on delete cascade,
  tool text not null,
  taken_on date not null,
  marks jsonb not null default '{}'
);

-- Who opened or changed what. It holds ids and never names, so that deleting a
-- person leaves nothing here that says who they were.
create table app.log (
  id bigint primary key generated always as identity,
  at timestamptz not null default now(),
  person_id uuid,
  action text not null,
  record text not null,
  record_id text
);

-- One row for each sign-in link, which is how the limit of five an hour is kept.
create table app.sign_in_link (
  id bigint primary key generated always as identity,
  person_id uuid not null references app.person (id) on delete cascade,
  -- Scrambled, so that someone who reads this table can't sign in with it.
  token_hash text unique,
  made_at timestamptz not null default now(),
  used_at timestamptz
);
create index sign_in_link_person on app.sign_in_link (person_id, made_at);

-- The signed-in person's own id, or null.
create function app.my_id() returns uuid
  language sql stable security definer set search_path = ''
  as $$ select id from app.person where sign_in_id = auth.uid() $$;
revoke execute on function app.my_id() from public;
grant execute on function app.my_id() to authenticated;

-- The rule for adding a role can't look inside app.test_version directly. That
-- table's own rule looks at app.role, and Postgres would go round in circles.
create function app.is_live(version uuid) returns boolean
  language sql stable security definer set search_path = ''
  as $$ select exists (select from app.test_version where id = version and state = 'live') $$;
revoke execute on function app.is_live(uuid) from public;
grant execute on function app.is_live(uuid) to authenticated;

alter table app.customer_order enable row level security;
alter table app.test_version enable row level security;
alter table app.trap enable row level security;
alter table app.role enable row level security;
alter table app.attempt enable row level security;
alter table app.answer enable row level security;
alter table app.work_log enable row level security;
alter table app.mark enable row level security;
alter table app.ai_score enable row level security;
alter table app.log enable row level security;
alter table app.sign_in_link enable row level security;

-- A rule that looks in another table sees only what that table's own rules let
-- this person see. So "in (select id from app.role)" means "one of my company's
-- roles", and gives a candidate nothing.
create policy role_own_company on app.role for select to authenticated
  using (company_id = (select app.my_company()));
create policy role_add on app.role for insert to authenticated
  with check (company_id = (select app.my_company()) and app.is_live(test_version_id));

create policy test_version_to_choose on app.test_version for select to authenticated
  using ((select app.my_company()) is not null
    and (state = 'live' or id in (select test_version_id from app.role)));

create policy attempt_own on app.attempt for select to authenticated
  using (state <> 'deleted'
    and (person_id = (select app.my_id()) or role_id in (select id from app.role)));

-- A candidate can see their own attempt, so these four also ask for a company.
create policy answer_handed_in on app.answer for select to authenticated
  using ((select app.my_company()) is not null
    and attempt_id in (select id from app.attempt where state in ('done', 'marked')));
create policy trap_for_markers on app.trap for select to authenticated
  using ((select app.my_company()) is not null
    and test_version_id in (select test_version_id from app.attempt where state in ('done', 'marked')));
create policy work_log_after_marking on app.work_log for select to authenticated
  using ((select app.my_company()) is not null
    and attempt_id in (select id from app.attempt where state = 'marked'));
create policy mark_own_or_finished on app.mark for select to authenticated
  using ((select app.my_company()) is not null
    and attempt_id in (select id from app.attempt
      where state = 'marked' or marked_by = (select app.my_id())));

-- Besides their own team, a company sees the candidates it has invited.
create policy person_invited on app.person for select to authenticated
  using ((select app.my_company()) is not null
    and id in (select person_id from app.attempt));
create policy person_add_to_team on app.person for insert to authenticated
  with check (kind = 'company' and company_id = (select app.my_company()));
create policy person_remove_from_team on app.person for delete to authenticated
  using (company_id = (select app.my_company()) and id <> (select app.my_id()));

grant select on app.role, app.attempt, app.answer, app.trap, app.work_log, app.mark to authenticated;
grant select (id, title, state) on app.test_version to authenticated;
grant insert (company_id, job_title, test_version_id, closes_on, delete_on) on app.role to authenticated;
grant insert (kind, company_id, name, email) on app.person to authenticated;
grant delete on app.person to authenticated;
