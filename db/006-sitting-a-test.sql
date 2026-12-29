-- A candidate sits a test. They can read and change their own attempt only through
-- the functions here. Each one works out the stage from the database's clock first,
-- so it doesn't matter whether a page was open when the time ran out.

alter table app.attempt
  add column rules_accepted_at timestamptz,
  -- Extra time or another format, in the candidate's own words. Until the company
  -- answers, the attempt stays "invited".
  add column needs text not null default '',
  -- Which page saved last, so that a second window can't write over newer work.
  add column saves int not null default 0,
  add column last_page uuid,
  add column last_turn int not null default 0;

-- A company reads who was invited and how far they are. The rest opens in later
-- chunks, by functions of its own.
revoke select on app.attempt, app.answer from authenticated;
grant select (id, role_id, person_id, test_version_id, state, extra_time_percent, needs) on app.attempt to authenticated;
grant select (attempt_id, redline, comments, reply, twist, words_added, words_deleted, upload) on app.answer to authenticated;

-- How long each part lasts. Extra time lengthens both.
create function app.time_for(part text, extra int) returns interval
  language sql immutable set search_path = ''
  as $$ select case part when 'main' then interval '25 minutes' when 'twist' then interval '5 minutes' end * (100 + extra) / 100 $$;

-- The last day to take the test runs until midnight in London.
create function app.has_closed(which_role uuid) returns boolean
  language sql stable security definer set search_path = ''
  as $$ select closes_on < (now() at time zone 'Europe/London')::date from app.role where id = which_role $$;

-- Ends the main part and starts the twist, which counts from the deadline at the latest.
create function app.hand_in(a app.attempt) returns app.attempt
  language plpgsql security definer set search_path = ''
  as $$
  declare ended timestamptz := least(now(), a.main_ends_at);
  begin
    a.state := 'twist';
    a.twist_ends_at := ended + app.time_for('twist', a.extra_time_percent);
    update app.attempt set state = a.state, twist_ends_at = a.twist_ends_at where id = a.id;
    insert into app.work_log (attempt_id, at, event, detail)
      values (a.id, ended, 'hand-in', jsonb_build_object('pressed', now() < a.main_ends_at));
    return a;
  end $$;

create function app.finish(a app.attempt) returns app.attempt
  language plpgsql security definer set search_path = ''
  as $$ begin
    a.state := 'done';
    a.finished_at := least(now(), a.twist_ends_at);
    update app.attempt set state = a.state, finished_at = a.finished_at where id = a.id;
    return a;
  end $$;

-- Brings an attempt up to date. A part is over once it is handed in, or five
-- seconds after its deadline, which leaves time for the last save to arrive.
create function app.settle(a app.attempt) returns app.attempt
  language plpgsql security definer set search_path = ''
  as $$ begin
    if a.state = 'running' and now() > a.main_ends_at + interval '5 seconds' then a := app.hand_in(a); end if;
    if a.state = 'twist' and now() > a.twist_ends_at + interval '5 seconds' then a := app.finish(a); end if;
    return a;
  end $$;

-- The signed-in person's own attempt, up to date, and held until the change is in,
-- so that two requests at once are taken in turn. Empty if it isn't theirs.
create function app.my_attempt(which uuid) returns app.attempt
  language plpgsql security definer set search_path = ''
  as $$
  declare a app.attempt;
  begin
    select * into a from app.attempt where id = which and person_id = app.my_id() and state <> 'deleted' for update;
    return app.settle(a);
  end $$;

-- What a candidate's home page lists.
create function app.my_tests()
  returns table (id uuid, job_title text, company text, closes_on date, closed boolean, waiting boolean, state text, minutes float8)
  language sql security definer set search_path = ''
  as $$ select a.id, r.job_title, c.name, r.closes_on, a.state in ('invited', 'ready') and app.has_closed(r.id),
      a.state = 'invited' and a.needs <> '', a.state,
      extract(epoch from app.time_for('main', a.extra_time_percent) + app.time_for('twist', a.extra_time_percent)) / 60
    from app.attempt mine cross join lateral app.my_attempt(mine.id) a
      join app.role r on r.id = a.role_id join app.company c on c.id = r.company_id
    where mine.person_id = app.my_id() and mine.state <> 'deleted'
    order by a.state in ('done', 'marked'), r.closes_on, r.job_title $$;

-- One attempt, with only as much of the test as its stage allows: who they act for
-- before the clock starts, the rest once it has, and the twist once they hand in.
create function app.open_attempt(which uuid)
  returns table (state text, job_title text, company text, closes_on date, closed boolean, waiting boolean,
    main_minutes float8, twist_minutes float8, route text, number int, name text,
    acts_for text, email text, files jsonb, contract jsonb, twist text,
    redline text, reply text, twist_answer text, saves int, ms_left float8)
  language plpgsql security definer set search_path = ''
  as $$
  declare
    a app.attempt := app.my_attempt(which);
    shut boolean := a.state in ('invited', 'ready') and app.has_closed(a.role_id);
    begun boolean := a.state in ('running', 'twist');
  begin
    return query select a.state, r.job_title, c.name, r.closes_on, shut, a.state = 'invited' and a.needs <> '',
        extract(epoch from app.time_for('main', a.extra_time_percent))::float8 / 60,
        extract(epoch from app.time_for('twist', a.extra_time_percent))::float8 / 60,
        (select w.detail->>'route' from app.work_log w where w.attempt_id = a.id and w.event = 'route' order by w.id desc limit 1),
        a.number, a.other_side,
        case when begun or (a.state = 'ready' and not shut) then v.acts_for else '' end,
        case when begun then v.email else '' end,
        case when begun then v.files else '[]' end,
        case when begun then v.contract end,
        case when a.state = 'twist' then v.twist else '' end,
        case when begun then s.redline end,
        case when begun then coalesce(s.reply, '') else '' end,
        case when a.state = 'twist' then coalesce(s.twist, '') else '' end,
        a.saves,
        greatest(0, extract(epoch from (case a.state when 'running' then a.main_ends_at when 'twist' then a.twist_ends_at end) - now()) * 1000)::float8
      from app.role r join app.company c on c.id = r.company_id
        join app.test_version v on v.id = a.test_version_id left join app.answer s on s.attempt_id = a.id
      where r.id = a.role_id;
  end $$;

-- The rules are accepted once. With something in `needs`, the test waits for the company.
create function app.accept_rules(which uuid, needs text) returns boolean
  language plpgsql security definer set search_path = ''
  as $$
  declare a app.attempt := app.my_attempt(which);
  begin
    if a.state is distinct from 'invited' or a.rules_accepted_at is not null or app.has_closed(a.role_id) then return false; end if;
    update app.attempt t set rules_accepted_at = now(), needs = accept_rules.needs,
      state = case when accept_rules.needs = '' then 'ready' else 'invited' end where t.id = a.id;
    return true;
  end $$;

-- The company's answer opens the test. It counts once, so nobody's clock changes later,
-- and only until the last day, because the test wouldn't open after it.
create function app.answer_request(which uuid, extra int) returns boolean
  language plpgsql security definer set search_path = ''
  as $$ begin
    update app.attempt set extra_time_percent = extra, state = 'ready'
      where id = which and state = 'invited' and needs <> '' and extra between 0 and 100
        and not app.has_closed(role_id) and role_id in (select id from app.role where company_id = app.my_company());
    return found;
  end $$;

-- Before the clock starts, a new choice replaces the last one. After that it is a switch.
create function app.choose_route(which uuid, route text) returns boolean
  language plpgsql security definer set search_path = ''
  as $$
  declare a app.attempt := app.my_attempt(which);
  begin
    if a.id is null or a.state not in ('ready', 'running') or route not in ('by hand', 'house AI', 'own key')
      or (a.state = 'ready' and app.has_closed(a.role_id)) then return false; end if;
    if a.state = 'ready' then delete from app.work_log where attempt_id = a.id and event = 'route'; end if;
    insert into app.work_log (attempt_id, event, detail) values (a.id, 'route', jsonb_build_object('route', choose_route.route));
    return true;
  end $$;

-- Starts the clock. Pressed twice, or in two windows, the first one counts.
create function app.begin_test(which uuid) returns boolean
  language plpgsql security definer set search_path = ''
  as $$
  declare a app.attempt := app.my_attempt(which);
  begin
    if a.state = 'running' then return true; end if;
    if a.state is distinct from 'ready' or app.has_closed(a.role_id)
      or not exists (select from app.work_log where attempt_id = a.id and event = 'route') then return false; end if;
    update app.attempt set state = 'running', started_at = now(), main_ends_at = now() + app.time_for('main', a.extra_time_percent) where id = a.id;
    insert into app.answer (attempt_id) values (a.id) on conflict do nothing;
    return true;
  end $$;

-- Whether to take a save. Each open page has an id and numbers its saves, and says
-- how many saves there had been when it opened. A save that was overtaken by a newer
-- one is old, and one from a page that another page has since overtaken is "elsewhere".
create function app.take_save(a app.attempt, page uuid, base int, turn int) returns text
  language plpgsql security definer set search_path = ''
  as $$ begin
    if a.last_page = page then
      if turn <= a.last_turn then return 'old'; end if;
    elsif a.saves <> base then return 'elsewhere';
    end if;
    update app.attempt set saves = saves + 1, last_page = page, last_turn = turn where id = a.id;
    return 'saved';
  end $$;

-- Saves the contract, if it has changed, and the reply. `parts` lists the clauses that
-- have a change in them now. Only the first change in each goes in the work log.
create function app.save_work(which uuid, page uuid, base int, turn int, reply text, redline text, revisions jsonb, comments jsonb,
    added int, deleted int, parts text[], handing_in boolean)
  returns table (result text, ms_left float8)
  language plpgsql security definer set search_path = ''
  as $$
  declare a app.attempt := app.my_attempt(which); said text;
  begin
    if a.state is distinct from 'running' then return query select 'late', 0::float8; return; end if;
    said := app.take_save(a, page, base, turn);
    if said = 'saved' then
      update app.answer s set reply = save_work.reply, saved_at = now() where s.attempt_id = a.id;
      if save_work.redline is not null then
        update app.answer s set redline = save_work.redline, revisions = save_work.revisions, comments = save_work.comments,
          words_added = added, words_deleted = deleted where s.attempt_id = a.id;
        insert into app.work_log (attempt_id, event) select a.id, 'first change' where cardinality(parts) > 0
          and not exists (select from app.work_log w where w.attempt_id = a.id and w.event = 'first change');
        insert into app.work_log (attempt_id, event, detail)
          select a.id, 'clause', jsonb_build_object('clause', p.part) from unnest(parts) with ordinality as p (part, place)
          where not exists (select from app.work_log w where w.attempt_id = a.id and w.event = 'clause' and w.detail->>'clause' = p.part)
          order by p.place;
      end if;
      if handing_in then perform app.hand_in(a); end if;
    end if;
    return query select said, greatest(0, extract(epoch from a.main_ends_at - now()) * 1000)::float8;
  end $$;

create function app.save_twist(which uuid, page uuid, base int, turn int, words text, sending boolean)
  returns table (result text, ms_left float8)
  language plpgsql security definer set search_path = ''
  as $$
  declare a app.attempt := app.my_attempt(which); said text;
  begin
    if a.state is distinct from 'twist' then return query select 'late', 0::float8; return; end if;
    said := app.take_save(a, page, base, turn);
    if said = 'saved' then
      update app.answer s set twist = words, saved_at = now() where s.attempt_id = a.id;
      if sending then perform app.finish(a); end if;
    end if;
    return query select said, greatest(0, extract(epoch from a.twist_ends_at - now()) * 1000)::float8;
  end $$;

revoke execute on function app.time_for(text, int), app.has_closed(uuid), app.hand_in(app.attempt), app.finish(app.attempt),
  app.settle(app.attempt), app.my_attempt(uuid), app.take_save(app.attempt, uuid, int, int), app.my_tests(), app.open_attempt(uuid),
  app.accept_rules(uuid, text), app.answer_request(uuid, int), app.choose_route(uuid, text), app.begin_test(uuid),
  app.save_work(uuid, uuid, int, int, text, text, jsonb, jsonb, int, int, text[], boolean), app.save_twist(uuid, uuid, int, int, text, boolean) from public;
grant execute on function app.my_tests(), app.open_attempt(uuid),
  app.accept_rules(uuid, text), app.answer_request(uuid, int), app.choose_route(uuid, text), app.begin_test(uuid),
  app.save_work(uuid, uuid, int, int, text, text, jsonb, jsonb, int, int, text[], boolean), app.save_twist(uuid, uuid, int, int, text, boolean) to authenticated;
