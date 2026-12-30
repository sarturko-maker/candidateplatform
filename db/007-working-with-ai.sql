-- A candidate asks an AI to change the contract. Each instruction is an event in the
-- work log, with the edits that came back and what became of each one.

-- The AI that everyone who sits this test gets. The first instruction to the real AI
-- fixes both, so that a new model or new wording from us doesn't change it halfway.
alter table app.test_version
  add column ai_model text not null default '',
  add column ai_standing text not null default ''; -- What the AI is told each time.

-- How many of the ten instructions to our AI are used. One that failed doesn't count,
-- and neither does one whose answer never came back.
create function app.asks_used(which uuid) returns int
  language sql stable security definer set search_path = ''
  as $$ select count(*)::int from app.work_log where attempt_id = which and event = 'instruction' and detail->>'way' = 'house AI'
    and (detail->>'state' = 'answered' or (detail->>'state' = 'waiting' and at > now() - interval '2 minutes')) $$;

-- Before the AI is asked. No row if the main part isn't running, and no `ask` if there are
-- none left. Using another way of working than the last one recorded is a switch.
create function app.start_ask(which uuid, way text, instruction text, files text[], model text, standing text)
  returns table (ask bigint, fixed_model text, fixed_standing text, used int)
  language plpgsql security definer set search_path = ''
  as $$
  declare a app.attempt := app.my_attempt(which); m text := model; s text := standing; n int; made bigint;
  begin
    if a.state is distinct from 'running' or way not in ('house AI', 'own key') then return; end if;
    n := app.asks_used(a.id);
    -- Nobody needs a hundred with their own key. It only stops the record growing without end.
    if (way = 'house AI' and n >= 10) or (select count(*) from app.work_log w where w.attempt_id = a.id and w.event = 'instruction') >= 100 then
      return query select null::bigint, '', '', n; return;
    end if;
    if way = 'house AI' and m <> '' then
      update app.test_version t set ai_model = m, ai_standing = s where t.id = a.test_version_id and t.ai_model = '';
      select t.ai_model, t.ai_standing into m, s from app.test_version t where t.id = a.test_version_id;
    end if;
    if way is distinct from (select w.detail->>'route' from app.work_log w where w.attempt_id = a.id and w.event = 'route' order by w.id desc limit 1) then
      insert into app.work_log (attempt_id, event, detail) values (a.id, 'route', jsonb_build_object('route', way));
    end if;
    insert into app.work_log (attempt_id, event, detail) values (a.id, 'instruction', jsonb_build_object(
      'way', way, 'instruction', instruction, 'files', to_jsonb(files), 'model', m, 'state', 'waiting', 'edits', '[]'::jsonb)) returning id into made;
    return query select made, m, s, app.asks_used(a.id);
  end $$;

-- What came back: a list of edits, or why there is none. Gives back how many are used. The
-- way has to match, or a browser could say that our AI failed and get the instruction back.
create function app.end_ask(which uuid, ask bigint, way text, edits jsonb, problem text) returns int
  language plpgsql security definer set search_path = ''
  as $$
  declare a app.attempt := app.my_attempt(which);
  begin
    update app.work_log w set detail = w.detail || jsonb_build_object('state', case when problem = '' then 'answered' else 'failed' end,
        'problem', problem, 'edits', end_ask.edits)
      where w.id = ask and w.attempt_id = a.id and a.state = 'running' and w.event = 'instruction' and w.detail->>'state' = 'waiting' and w.detail->>'way' = end_ask.way;
    return app.asks_used(a.id);
  end $$;

-- `waiting` while our AI may still answer. What a candidate's own AI says is lost with the page.
create function app.my_asks(which uuid) returns table (id bigint, detail jsonb, waiting boolean)
  language plpgsql security definer set search_path = ''
  as $$
  declare a app.attempt := app.my_attempt(which);
  begin
    return query select w.id, w.detail, w.detail->>'state' = 'waiting' and w.detail->>'way' = 'house AI' and w.at > now() - interval '2 minutes'
      from app.work_log w where w.attempt_id = a.id and w.event = 'instruction' and a.state = 'running' order by w.id;
  end $$;

-- As in 006, and `asks` brings the record of each edit up to date with the contract that is
-- saved here. So the last save, which is the answer, also says what became of them.
drop function app.save_work(uuid, uuid, int, int, text, text, jsonb, jsonb, int, int, text[], boolean);
create function app.save_work(which uuid, page uuid, base int, turn int, reply text, redline text, revisions jsonb, comments jsonb,
    added int, deleted int, parts text[], asks jsonb, handing_in boolean)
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
        update app.work_log w set detail = w.detail || jsonb_build_object('edits', x.edits)
          from jsonb_to_recordset(asks) as x (id bigint, edits jsonb)
          where w.id = x.id and w.attempt_id = a.id and w.event = 'instruction' and w.detail->>'state' = 'answered';
      end if;
      if handing_in then perform app.hand_in(a); end if;
    end if;
    return query select said, greatest(0, extract(epoch from a.main_ends_at - now()) * 1000)::float8;
  end $$;

revoke execute on function app.asks_used(uuid), app.start_ask(uuid, text, text, text[], text, text), app.end_ask(uuid, bigint, text, jsonb, text), app.my_asks(uuid),
  app.save_work(uuid, uuid, int, int, text, text, jsonb, jsonb, int, int, text[], jsonb, boolean) from public;
grant execute on function app.start_ask(uuid, text, text, text[], text, text), app.end_ask(uuid, bigint, text, jsonb, text), app.my_asks(uuid),
  app.save_work(uuid, uuid, int, int, text, text, jsonb, jsonb, int, int, text[], jsonb, boolean) to authenticated;
