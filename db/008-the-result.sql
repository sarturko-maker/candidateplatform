-- The result: the whole answer, how the candidate worked, and the AI's account of it.
-- Nobody marks on the site, so the table and the stage for marks go.

drop policy mark_own_or_finished on app.mark;
drop table app.mark;

update app.attempt set state = 'done' where state = 'marked';
alter table app.attempt drop constraint attempt_state_check;
alter table app.attempt add constraint attempt_state_check
  check (state in ('invited', 'ready', 'running', 'twist', 'done', 'deleted'));

-- A company sees all of an answer as soon as it is in, and nothing before then.
drop policy answer_handed_in on app.answer;
create policy answer_handed_in on app.answer for select to authenticated
  using ((select app.my_company()) is not null and attempt_id in (select id from app.attempt where state = 'done'));
drop policy trap_for_markers on app.trap;
create policy trap_handed_in on app.trap for select to authenticated
  using ((select app.my_company()) is not null and test_version_id in (select test_version_id from app.attempt where state = 'done'));
drop policy work_log_after_marking on app.work_log;
create policy work_log_handed_in on app.work_log for select to authenticated
  using ((select app.my_company()) is not null and attempt_id in (select id from app.attempt where state = 'done'));

-- Up to three lines about how someone worked that matter most for this job. They come
-- first on every result. Chosen when the role is added, so before anyone is invited.
alter table app.role add column matters text[] not null default '{}'
  check (cardinality(matters) <= 3 and matters <@ array['route', 'suggestions', 'first change', 'clauses', 'time left']);
grant insert (matters) on app.role to authenticated;

-- What the AI wrote about how a candidate worked. It goes when the answer goes.
create table app.account (
  attempt_id uuid primary key references app.attempt (id) on delete cascade,
  asked_at timestamptz not null default now(),
  words jsonb, -- In the shape of Account in lib/account.ts. Null until the AI has answered.
  problem text not null default '', -- Why there is none, in our words.
  model text not null default ''
);
alter table app.account enable row level security;
create policy account_handed_in on app.account for select to authenticated
  using ((select app.my_company()) is not null and attempt_id in (select id from app.attempt where state = 'done'));
grant select on app.account to authenticated;

-- The first time that a candidate opens each file, once the clock has started.
create function app.open_file(which uuid, file text) returns boolean
  language plpgsql security definer set search_path = ''
  as $$
  declare a app.attempt := app.my_attempt(which);
  begin
    if a.id is null or a.state not in ('running', 'twist')
      or not exists (select from app.test_version v cross join jsonb_array_elements(v.files) f where v.id = a.test_version_id and f->>'name' = file) then return false; end if;
    insert into app.work_log (attempt_id, event, detail) select a.id, 'file', jsonb_build_object('file', file)
      where not exists (select from app.work_log w where w.attempt_id = a.id and w.event = 'file' and w.detail->>'file' = file);
    return true;
  end $$;

-- An answer whose page was closed is in once its time is up. This brings the company's
-- candidates up to date, so that it doesn't wait for the candidate to come back.
create function app.settle_answers() returns void
  language plpgsql security definer set search_path = ''
  as $$
  declare a app.attempt;
  begin
    for a in select t.* from app.attempt t join app.role r on r.id = t.role_id
      where r.company_id = app.my_company() and ((t.state = 'running' and now() > t.main_ends_at + interval '5 seconds')
        or (t.state = 'twist' and now() > t.twist_ends_at + interval '5 seconds'))
      order by t.id for update of t
    loop perform app.settle(a); end loop;
  end $$;

-- One answer, for the company it belongs to, once it is in. `log` has how many minutes into
-- the test each thing happened. `tried` says whether AI has been tried on the test.
create function app.open_result(which uuid)
  returns table (role_id uuid, job_title text, matters text[], name text, person_email text, handed_in timestamptz,
    main_minutes float8, version_id uuid, kind text, tried boolean, other_side text,
    acts_for text, email text, files jsonb, contract jsonb, twist text, model_answer text, reply_guide text[], twist_guide text[],
    redline text, revisions jsonb, reply text, twist_answer text, words_added int, words_deleted int, log jsonb,
    account jsonb, account_problem text, account_waiting boolean)
  language sql stable security definer set search_path = ''
  as $$ select r.id, r.job_title, r.matters, p.name, p.email, a.finished_at,
      extract(epoch from a.main_ends_at - a.started_at)::float8 / 60, v.id, v.kind,
      exists (select from app.ai_score s where s.test_version_id = v.id), a.other_side,
      v.acts_for, v.email, v.files, v.contract, v.twist, v.model_answer, v.reply_guide, v.twist_guide,
      s.redline, s.revisions, s.reply, s.twist, coalesce(s.words_added, 0), coalesce(s.words_deleted, 0),
      coalesce((select jsonb_agg(jsonb_build_object('at', w.at, 'minutes', extract(epoch from w.at - a.started_at) / 60, 'event', w.event, 'detail', w.detail) order by w.id)
        from app.work_log w where w.attempt_id = a.id), '[]'),
      c.words, coalesce(c.problem, ''), coalesce(c.words is null and c.problem = '' and c.asked_at > now() - interval '5 minutes', false)
    from app.attempt a join app.role r on r.id = a.role_id join app.person p on p.id = a.person_id
      join app.test_version v on v.id = a.test_version_id join app.answer s on s.attempt_id = a.id
      left join app.account c on c.attempt_id = a.id
    where a.id = which and a.state = 'done' and r.company_id = app.my_company() $$;

-- Counts one request to the AI by a company. False once its 30 for the day are used up.
create function app.count_ai_request(mine uuid) returns boolean
  language plpgsql security definer set search_path = ''
  as $$ begin
    insert into app.ai_request as r (company_id, day) values (mine, (now() at time zone 'Europe/London')::date)
      on conflict (company_id, day) do update set used = r.used + 1 where r.used < 30;
    return found;
  end $$;

-- As in 005, for writing a test.
create or replace function app.ask_ai() returns text
  language plpgsql security definer set search_path = ''
  as $$
  declare mine uuid := app.my_company();
  begin
    if mine is null then
      raise exception 'Only a company asks the AI this way' using errcode = 'insufficient_privilege';
    end if;
    if not app.count_ai_request(mine) then return null; end if;
    return coalesce((select words from app.skill where id = 'write-a-test'), '');
  end $$;

-- Before the AI is asked for its account. It is asked once at a time, however many people open
-- the result, and again only after a failure or five minutes without an answer. No row if this
-- company has no such answer. `ask` means go ahead, with the private instructions, which the
-- site sends on to the AI and never to a page.
create function app.start_account(which uuid) returns table (go text, skill text)
  language plpgsql security definer set search_path = ''
  as $$
  declare mine uuid := app.my_company(); c app.account;
  begin
    perform from app.attempt a join app.role r on r.id = a.role_id
      where a.id = which and a.state = 'done' and r.company_id = mine for update of a;
    if not found then return; end if;
    select * into c from app.account where attempt_id = which;
    if c.words is not null then return query select 'ready', ''; return; end if;
    if c.problem = '' and c.asked_at > now() - interval '5 minutes' then return query select 'waiting', ''; return; end if;
    if not app.count_ai_request(mine) then return query select 'used up', ''; return; end if;
    insert into app.account (attempt_id) values (which) on conflict (attempt_id) do update set asked_at = now(), problem = '';
    return query select 'ask', coalesce((select s.words from app.skill s where s.id = 'explain-an-answer'), '');
  end $$;

-- What came back, or why nothing did. An account that is there already stays.
create function app.end_account(which uuid, account jsonb, problem text, model text) returns boolean
  language plpgsql security definer set search_path = ''
  as $$ begin
    update app.account c set words = account, problem = end_account.problem, model = end_account.model
      where c.attempt_id = which and c.words is null
        and exists (select from app.attempt a join app.role r on r.id = a.role_id where a.id = which and a.state = 'done' and r.company_id = app.my_company());
    return found;
  end $$;

revoke execute on function app.open_file(uuid, text), app.settle_answers(), app.open_result(uuid), app.count_ai_request(uuid),
  app.start_account(uuid), app.end_account(uuid, jsonb, text, text) from public;
grant execute on function app.open_file(uuid, text), app.settle_answers(), app.open_result(uuid),
  app.start_account(uuid), app.end_account(uuid, jsonb, text, text) to authenticated;
