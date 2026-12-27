# Handover

## 1. Where we are

Chunk 2, "The editor, proven", is finished. Chunk 3, "People and permissions", comes next.

## 2. What works

- `npm run dev`, then http://localhost:3000 in Chrome: the home page, and "How it works".
- http://localhost:3000/editor: "Write a contract" writes a new made-up contract and opens it in the editor. No page links to it. There you can:
  - type in the contract, and see each change tracked as candidate 1042
  - press "Put in the AI edit", which saves, changes clause 5 and shows the change as a redline
  - throw a change out with the X on its card
  - press "Save", then reload the page and find everything still there
  - press "Download last save" to get the Word file
- `npm run reset` wipes the local database and puts in two made-up companies: Larkfield Legal (Priya Example) and Tamsin & Vale (Owen Example). No page shows them yet, because sign-in comes in chunk 3.
- `npm run check` runs four checks: types, who may import what, unit and database tests, and browser and accessibility tests. The same command runs on GitHub, and `main` accepts nothing until it passes. GitHub also runs the browser tests in Firefox and in WebKit, the engine behind Safari.

## 3. How it fits together

- `lib/db.ts`: `asPerson(signInId, work)` runs with the database's access rules, `asSystem(work)` without them. Each call is one transaction.
- `db/001-companies-and-people.sql`: the `app` schema, `app.company` and `app.person`, their read-only rules, and `app.my_company()`, which gives the signed-in person's company. New tables go in new numbered files.
- `db/local-only.sql`: stands in for what Supabase provides. `db/sample-data.sql`: the made-up people. `db/setup-laptop.sql`: run once per laptop, already done on the owner's.
- `lib/files.ts`: `put`, `get`, `remove` and `link`, on names such as `trial/<id>/contract.docx`. A link opens through `app/files/route.ts` for five minutes. **Whoever has a link can open it**, so check that the person may see the file before making one.
- `lib/stand-ins.ts`: stops the site being built or started on Vercel with a local stand-in. Add `SIGN_IN` and `MAIL` to its list in chunk 3.
- `lib/contract.ts`: `writeContract` makes the Word file, and `paragraphs` gives the same contract as plain text.
- `lib/redline.ts`, server only: `applyAiEdits`, `originalParagraphs` (every change undone) and `currentParagraphs` (every change made).
- `components/contract-editor.tsx`: the editor with our settings. Use it for every screen that shows a contract.
- `app/editor/`, `lib/trial.ts` and `lib/sample-contract.ts`: the page for trying the editor. It has no sign-in. Chunk 5 replaces it.
- `scripts/rebuild.ts` wipes and rebuilds a database. It refuses any that isn't on this computer. `npm run reset` and the database tests both use it.
- `scripts/boundaries.ts`: the list of connector files and the packages each may import. Any file may read from disk with the few functions it lists. Only `lib/files.ts` may write.
- `scripts/test-env.ts` points the tests at `TEST_DATABASE_URL` and `.data/test-files`, so they never touch the owner's data. It also switches the real AI off and empties `AI_KEY`, so they never use the owner's key.
- `lib/site.ts` holds the site's name. `app/globals.css` holds every colour.
- Tests: `tests/unit`, `tests/database` and `tests/browser`. The browser tests build the site and run it on port 3100, so `npm run dev` can stay open.

## 4. Watch out for

- Use Node 24. In a shell that still has Node 20, run `. ~/.config/nvm/nvm.sh && nvm use 24`. New terminals pick it up by themselves.
- `next dev` writes `AGENTS.md`. Commit it, and ignore its upgrade reminders.
- A person's rule on `app.person` can't look inside `app.person` directly, or Postgres goes round in circles. Use a function like `app.my_company()`.
- A role belongs to the whole Postgres server, not to one database. That is why `db/local-only.sql` checks before creating it.
- shadcn/ui now builds on Base UI, not Radix, so older examples may not fit. For a link that looks like a button, use `cn(buttonVariants(...))` on an `<a>`. Without `cn`, the outline style loses its border.
- The Geist font comes from the `geist` package, so neither the build nor a visitor's browser contacts Google. Its licence is at `/licences/geist/`.
- `npx playwright test` uses Chromium. GitHub sets `BROWSER_ENGINE` to run the same tests in `firefox` and `webkit`, which aren't installed on the laptop.
- WebKit is slow with this editor. After fast typing a save waits until the page has caught up, which took a few seconds on the laptop and over 15 on GitHub's slower computers. Nothing was lost. Try it in Safari on a real Mac before chunk 5 settles how often to save.
- The editor stays on 0.7.1. On 27 December 2026 the fix for its save fault was still an open pull request, and 0.8.0, out that day, doesn't have it. Look again before chunk 5.
- The editor starts a new engine for every file it loads. Swapping in the AI's version took about 0.7 seconds in Chrome with a warm cache, and about a second in the tests. `onReady` fires after each swap, and `loadDocumentBuffer` finishes just after it.
- The engine is 25 MB before compression. The laptop's server took 1.3 seconds to compress it every time, so `next.config.ts` turns that off. Vercel does its own.
- Any new code that builds a file path from a variable needs the `turbopackIgnore` note, as in `lib/files.ts`. Without it the build packs the whole project folder, private notes included, into the server's files.
- One AI edit can show as two cards, because Adeu marks only the words that differ.
- In the browser tests, the same words can be on the page and on a card. Look for them inside `.canvas-page-mirror`, and aim near the top of a word. Cards appear a moment after the page says it is ready.
- Playwright's recordings copy the 25 MB engine at each load and slow the tests several times over. They are off. A failed test leaves a picture.

## 5. Not done

- Saving is by button only, and `readRevisions()` isn't stored yet. Both belong with the attempt, in chunk 5.
- If the editor loses its place, the page reloads the last save. No test covers this, because we have no way to cause the fault.
- `npm run reset` leaves `.data/files` alone.
- The browser tests don't rebuild the test database, because no page uses it yet. Add that when one does (chunk 3).
- `npm run jobs` comes in chunk 8.
- `.claude/settings.json` stops Claude Code reading `.env.local`. Its owner may keep a real key there, so never open it another way, such as from a script.

## 6. Start here

Write the permission tests first: every kind of person, and someone signed out, against every table, page and file. Then the tables and their rules, then `lib/mail.ts` with `/outbox`, then `lib/sign-in.ts`.
