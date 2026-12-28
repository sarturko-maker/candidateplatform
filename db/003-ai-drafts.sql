-- What the site needs so that AI can draft a test.

-- What the AI said about its own draft, for whoever checks it. Never for a candidate.
alter table app.test_version add column ai_notes text not null default '';

-- The instructions that the AI works from. They are private, so they come from the
-- laptop with `npm run skill` and never from Git. For the admin's tools only.
create table app.skill (
  id text primary key, -- Such as "write-a-test".
  words text not null check (words <> ''),
  loaded_at timestamptz not null default now()
);
alter table app.skill enable row level security;
