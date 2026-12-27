# Handover

## 1. Where we are

Chunk 1, Foundations, is finished. Chunk 2, "The editor, proven", comes next.

## 2. What works

- `npm run dev`, then http://localhost:3000 in Chrome: the home page. Its one button, "How it works", opens a page with four steps.
- `npm run reset` wipes the local database and puts in two made-up companies: Larkfield Legal (Priya Example) and Tamsin & Vale (Owen Example). No page shows them yet, because sign-in comes in chunk 3.
- `npm run check` runs four checks: types, who may import what, unit and database tests, and browser and accessibility tests. The same command runs on GitHub, and `main` accepts nothing until it passes.

## 3. How it fits together

- `lib/db.ts`: `asPerson(signInId, work)` runs with the database's access rules, `asSystem(work)` without them. Each call is one transaction.
- `db/001-companies-and-people.sql`: the `app` schema, `app.company` and `app.person`, their read-only rules, and `app.my_company()`, which gives the signed-in person's company. New tables go in new numbered files.
- `db/local-only.sql`: stands in for what Supabase provides. `db/sample-data.sql`: the made-up people. `db/setup-laptop.sql`: run once per laptop, already done on the owner's.
- `scripts/rebuild.ts` wipes and rebuilds a database. It refuses any that isn't on this computer. `npm run reset` and the database tests both use it.
- `scripts/boundaries.ts`: the list of connector files and the packages each may import. Any file may read from disk with the few functions it lists. Only `lib/files.ts` may write.
- `scripts/test-env.ts` points the tests at `TEST_DATABASE_URL`, so they never touch the owner's data.
- `lib/site.ts` holds the site's name. `app/globals.css` holds every colour.
- Tests: `tests/unit`, `tests/database` and `tests/browser`. The browser tests build the site and run it on port 3100, so `npm run dev` can stay open.

## 4. Watch out for

- Use Node 24. In a shell that still has Node 20, run `. ~/.config/nvm/nvm.sh && nvm use 24`. New terminals pick it up by themselves.
- `next dev` writes `AGENTS.md`. Commit it, and ignore its upgrade reminders.
- A person's rule on `app.person` can't look inside `app.person` directly, or Postgres goes round in circles. Use a function like `app.my_company()`.
- A role belongs to the whole Postgres server, not to one database. That is why `db/local-only.sql` checks before creating it.
- shadcn/ui now builds on Base UI, not Radix, so older examples may not fit. For a link that looks like a button, use `buttonVariants` on an `<a>`.
- The build fetches the Geist font from Google, so `npm run check` needs the internet. Visitors' browsers never contact Google.

## 5. Not done

- The browser tests don't rebuild the test database, because no page uses it yet. Add that when one does (chunk 3).
- `npm run jobs` comes in chunk 8.
- Refusing local stand-ins on Vercel: add it with the first stand-in.
- Before the first real key, add the rule to `.claude/settings.json` that stops Claude Code reading `.env.local`.

## 6. Start here

Check the two links in the build notes about the editor's save fault, to see whether a fixed version is out. Then add `lib/files.ts` and the editor page. Check that the editor still looks right beside shadcn/ui.
