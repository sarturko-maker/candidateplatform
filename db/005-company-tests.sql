-- Companies write tests of their own, and change copies of templates.

-- How a company reads and changes its own tests. It shows nobody else's. In the
-- table itself, someone signed in can read only a test's title and the line under it.
create view app.own_test with (security_barrier) as
  select id, title, state, kind, company_id, copied_from, about, acts_for, email, files, contract, twist,
         model_answer, reply_guide, twist_guide, ai_notes, other_sides, other_sides_used, created_at
  from app.test_version where company_id = (select app.my_company())
  with check option;
-- A new one belongs to the company of whoever adds it.
alter view app.own_test alter column kind set default 'company';
alter view app.own_test alter column company_id set default app.my_company();
grant select, insert (title, other_sides),
  update (title, state, acts_for, email, files, contract, twist, model_answer, reply_guide, twist_guide, ai_notes, other_sides)
  on app.own_test to authenticated;

create policy test_version_own on app.test_version for select to authenticated
  using (company_id = (select app.my_company()));

-- A company sees the guide to its own tests, and to a template once one of its
-- roles uses it. It can change the guide only while the test is a draft.
create policy trap_own on app.trap for select to authenticated
  using (test_version_id in (select id from app.own_test));
create policy trap_own_draft on app.trap for all to authenticated
  using (test_version_id in (select id from app.own_test where state = 'draft'));
create policy trap_in_role on app.trap for select to authenticated
  using (test_version_id in (select test_version_id from app.role));
grant insert (test_version_id, decoy, type, clauses, what_it_does, caught, partly_caught, interview_question),
  update (decoy, type, clauses, what_it_does, caught, partly_caught, interview_question), delete
  on app.trap to authenticated;

-- An approved company can use a live template, and any company its own live tests.
create or replace function app.may_use(version uuid) returns boolean
  language sql stable security definer set search_path = ''
  as $$ select exists (
    select from app.test_version where id = version and state = 'live'
      and ((kind = 'template' and app.is_approved()) or company_id = app.my_company())) $$;

-- Whether one of the company's roles uses this test. For the two functions below.
create function app.is_using(version uuid) returns boolean
  language sql stable security definer set search_path = ''
  as $$ select exists (select from app.role where company_id = app.my_company() and test_version_id = version) $$;
revoke execute on function app.is_using(uuid) from public;

-- As before, and a company can go on opening a template that one of its roles uses.
drop function app.open_test(uuid);
create function app.open_test(version uuid)
  returns table (kind text, state text, title text, about text, acts_for text, email text, files jsonb, contract jsonb, twist text)
  language sql stable security definer set search_path = ''
  as $$ select v.kind, v.state, v.title, v.about, v.acts_for, v.email, v.files, v.contract, v.twist
    from app.test_version v
    where v.id = version
      and ((v.state = 'live' and (v.kind = 'demo' or (v.kind = 'template' and app.is_approved())))
        or (v.kind = 'template' and app.is_using(v.id))) $$;
revoke execute on function app.open_test(uuid) from public;
grant execute on function app.open_test(uuid) to authenticated;

-- The rest of a template's guide, which opens with its traps.
create function app.open_guide(version uuid)
  returns table (model_answer text, reply_guide text[], twist_guide text[])
  language sql stable security definer set search_path = ''
  as $$ select v.model_answer, v.reply_guide, v.twist_guide
    from app.test_version v where v.id = version and v.kind = 'template' and app.is_using(v.id) $$;
revoke execute on function app.open_guide(uuid) from public;
grant execute on function app.open_guide(uuid) to authenticated;

-- Makes a draft of the company's own from a live template, guide included, and
-- gives back its id. Null if this person's company can't use that template.
create function app.copy_template(template uuid) returns uuid
  language plpgsql security definer set search_path = ''
  as $$
  declare made uuid;
  begin
    insert into app.test_version (kind, company_id, copied_from, title, acts_for, email, files, contract, twist, model_answer, reply_guide, twist_guide)
      select 'company', app.my_company(), v.id, v.title, v.acts_for, v.email, v.files, v.contract, v.twist, v.model_answer, v.reply_guide, v.twist_guide
      from app.test_version v where v.id = template and v.kind = 'template' and app.may_use(v.id)
      returning id into made;
    insert into app.trap (test_version_id, decoy, type, clauses, what_it_does, caught, partly_caught, interview_question)
      select made, t.decoy, t.type, t.clauses, t.what_it_does, t.caught, t.partly_caught, t.interview_question
      from app.trap t where t.test_version_id = template and made is not null;
    return made;
  end $$;
revoke execute on function app.copy_template(uuid) from public;
grant execute on function app.copy_template(uuid) to authenticated;

-- A template and its copies never share a name for the other side. A new name
-- that another of them has, or has used, is left off the list.
create function app.leave_out_shared_names() returns trigger
  language plpgsql security definer set search_path = ''
  as $$
  declare first uuid := coalesce(new.copied_from, new.id);
  begin
    if new.other_sides = '{}' or (tg_op = 'UPDATE' and new.other_sides <@ old.other_sides) then return new; end if;
    -- One copy at a time, so that two can't take the same name at once.
    perform from app.test_version where id = new.copied_from for no key update;
    new.other_sides := array(
      select mine.name from unnest(new.other_sides) with ordinality as mine (name, place)
      where not exists (
        select from app.test_version v cross join unnest(v.other_sides || v.other_sides_used) as theirs (name)
        where (v.id = first or v.copied_from = first) and v.id <> new.id
          and lower(regexp_replace(theirs.name, '\s+', ' ', 'g')) = lower(regexp_replace(mine.name, '\s+', ' ', 'g')))
      order by mine.place);
    return new;
  end $$;
revoke execute on function app.leave_out_shared_names() from public;
create trigger leave_out_shared_names before insert or update of other_sides on app.test_version
  for each row execute function app.leave_out_shared_names();
create index test_version_copied_from on app.test_version (copied_from);
create index test_version_company on app.test_version (company_id);

-- How many times each company has asked the AI, each day.
create table app.ai_request (
  company_id uuid not null references app.company (id) on delete cascade,
  day date not null,
  used int not null default 1,
  primary key (company_id, day)
);
alter table app.ai_request enable row level security;

-- Counts one request by the company of whoever asks, and gives back the private
-- instructions for it, or null once the company has used up its 30 for the day.
-- The site sends them on to the AI and never to a page.
create function app.ask_ai() returns text
  language plpgsql security definer set search_path = ''
  as $$
  declare mine uuid := app.my_company();
  begin
    if mine is null then
      raise exception 'Only a company asks the AI this way' using errcode = 'insufficient_privilege';
    end if;
    insert into app.ai_request as r (company_id, day) values (mine, (now() at time zone 'Europe/London')::date)
      on conflict (company_id, day) do update set used = r.used + 1 where r.used < 30;
    if not found then return null; end if;
    return coalesce((select words from app.skill where id = 'write-a-test'), '');
  end $$;
revoke execute on function app.ask_ai() from public;
grant execute on function app.ask_ai() to authenticated;
