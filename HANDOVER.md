# Handover

## 1. Where we are

Chunk 4b, "AI drafts a test", is built and works with prepared answers. **One thing is left in it: trying the real AI.** That waits for the owner to set `AI=live` in his `.env.local`. Claude has stood in for the AI once, and the whole run worked.

Meanwhile the owner is settling what a company sees first, with a clickable mock-up. None of that is built, and `SPEC.md` and `BUILD-NOTES.md` don't have it yet. It changes chunk 4c, so agree the new wording with him before starting 4c. Chunk 5 comes after that.

What the owner has decided:

- AI is the main way in, both for him as the admin and for companies in their own sign-in. The form is the other choice.
- The preview is right as it is: email and files on the left, contract on the right.
- The AI works from a private skill, which he will refine himself.

What he decided on 28 December 2026 about a company's first steps:

- A company creates its own account, starting with only a work email. Today only the admin can add one.
- After signing in, a simple home page with two choices: create your own test, or use a template.
- As few forms as possible. The person says what they want and AI does it, for a new test and for changes to a template. Editing by hand stays, behind a quiet link.
- He writes the templates. Only companies can open them. There will also be some demo templates, and those are different tests from the ones that companies use.
- A company sees the whole template before it can press "Use it as it is". Changing one makes the company's own copy.
- There is no payment at first. Build nothing that waits for one.
- Say "They can take the test until…", never "closing date". The job itself can close on another day.
- Black, white and grey only, with no blue. shadcn/ui throughout.
- The logo is the caret, the mark people make by hand to add words. Its drawing is in the mock-up.
- Several people on one company's account. The Team page already does most of this, and the rest can wait.

## 2. What works

- `npm run dev`, then http://localhost:3000 in Chrome: the home page, and "How it works".
- http://localhost:3000/editor: "Write a contract" writes a new made-up contract and opens it in the editor. No page links to it. There you can:
  - type in the contract, and see each change tracked as candidate 1042
  - press "Put in the AI edit", which saves, changes clause 5 and shows the change as a redline
  - throw a change out with the X on its card
  - press "Save", then reload the page and find everything still there
  - press "Download last save" to get the Word file
- Run `npm run reset` once before trying chunk 4b, because the database has changed. It wipes the local database and puts in made-up people:
  - alex@site.example is the admin
  - priya@larkfield.example is at Larkfield Legal
  - owen@tamsinvale.example is at Tamsin & Vale
  - kit@candidate.example is a candidate
- To sign in, go to http://localhost:3000/sign-in and type one of those addresses. Then open http://localhost:3000/outbox, which shows the email, and follow its link. Use an incognito window to be a second person at the same time.
- The admin's "Tests" page lists every test. "Write a test" asks what you want and takes documents. "Make a plan" shows a short plan, which can be changed in words. "Write the test" drafts it all and opens the preview, with a "What should change?" box on the left. With `AI=prepared` the answers are always the same, and the page says so. "Write it by hand instead" is at the foot of the page. Each test has a page for its wording, one for its guide, and a preview. Its own page lists what is still to do before it can go live, and each line is a link to the box it is about.
- A draft saves whatever is in it. Type "test" in every box and press "Save": it saves, and a note beside "Parties" says what to put right, with an example. "See an example" above a box unfolds one.
- The sample data has one whole made-up test, "Plant care agreement". It is live and two roles use it, so it is locked. Open its preview to see what a candidate gets.
- The admin sees customers, adds one with the first person on its team, adds or removes people on any team, records orders and marks them as paid.
- A company sees its roles and team, adds a role with a test and dates, and adds or removes colleagues.
- A candidate sees a page that says where invitations will appear. Chunk 5 fills it.
- `npm run check` runs four checks: types, who may import what, unit and database tests, and browser and accessibility tests. The same command runs on GitHub, and `main` accepts nothing until it passes. GitHub also runs the browser tests in Firefox and in WebKit, the engine behind Safari.

## 3. How it fits together

- `lib/db.ts`: `asPerson(signInId, work)` runs with the database's access rules, `asSystem(work)` without them. Each call is one transaction.
- `lib/sign-in.ts`: `makeLink`, `useLink`, `currentPerson` and `signOut`. `makeLink` gives back the link and the address to send it to. Never send it to the address that was typed. `lib/mail.ts`: `send`, and `outbox` for the page.
- `lib/people.ts`: `signedIn('company')` gives the person, or sends them to sign in, or says "not found". **Every page and every form action for signed-in people must start with it.** A form action can be called without opening its page.
- `lib/admin.ts`: `asAdmin(me, work)` is the only way for the admin's tools to skip the access rules. `npm run check` fails if a page, or any other file it doesn't list, uses `asSystem`.
- `lib/candidate-copy.ts`: **the only way from a test to a candidate's screen.** Read the test with `candidateColumns` and send what `copyFor(row, name)` gives back. `fillIn` puts the other side's name into any other text, such as the guide on the marking screen.
- `lib/version-rules.ts`: the shape of a test, reading typed clauses, and `missing`, which lists what is still to do: the page, the box, the words, and a note if something there is wrong. `notesFor` picks out the notes for one page. Nothing else decides what is wrong, and an AI's draft is checked with `missing` too. `changedParts` says what differs between two versions. `lib/examples.ts`: the examples beside the boxes. `lib/versions.ts`: the admin's tools. Every change to a test goes through `change`, which refuses anything but a draft.
- `app/admin/tests/`: the pages. The preview is under `[id]/preview`.
- `lib/ai.ts`: `plan`, `draft` and `revise`, prepared or live. It never logs what was sent or what came back, and never passes on an error that it didn't write. `AiProblem` holds words for the person. `limits` is there for the tests. `lib/prepared-answers.ts` has the made-up answers.
- `lib/draft-shape.ts`: the shape of a plan and a draft, sent to the AI and used to check its answer. `tidy` puts a draft into the form that the pages save.
- `lib/documents.ts`: reads PDF and Word files in memory. `Unreadable` holds words for the person.
- `lib/drafting.ts`: `readAsked` reads the form, `newDraft` and `changedDraft` get a checked draft, and `copied` finds words taken from a document. It doesn't know who is asking.
- `components/draft-with-ai.tsx`: the three steps. The page gives it two actions, `makePlan` and `write`, so a company's page can use it as it is. The actions are in `app/admin/tests/new/page.tsx`, and the box in the preview is `ask-for-change.tsx`.
- `lib/versions.ts` has `addDraft`, `replaceDraft` and `skill` for all this. `db/003-ai-drafts.sql` adds `ai_notes` to a test, and `app.skill` for the private instructions. `scripts/load-skill.ts` fills it.
- `tests/pretend-ai.ts` stands in for the AI service and can misbehave. `tests/made-up-files.ts` makes PDF and Word files. `everythingKept` in `tests/world.ts` gives every row of every table as text.
- `.claude/skills/write-a-test/`: the outline of the skill for drafting a test. It is private and Git ignores it, like `SPEC.md`. **Never commit it or quote it in a public file.** `SKILL.md` has the steps, and `shape.md` has the shape of a finished test, which matches `Version` in `lib/version-rules.ts`. The site works from the copy in the database, so run `npm run skill` after changing it. In Claude Code, `/write-a-test` runs it too.
- The database gives each new row in `app.attempt` the next name from its test's `other_sides`, moves that name to `other_sides_used`, and ignores any name given by hand. With none left, the insert fails with the constraint name `other_sides_left`. The number of candidates on a test is the number of names used.
- `lib/company.ts` and `lib/customers.ts`: what a company and the admin can do. `lib/forms.ts`: checking what was typed, and showing dates and money.
- `lib/file-access.ts`: who may open a file. It is asked every time, so a link passed to someone else doesn't open. A candidate's files go under `attempt/<attempt id>/`, and whoever may see the answer may open them.
- `components/`: `SignedInPage` is the frame of every signed-in page, `ActionForm` a form that shows what went wrong, `FormField` one labelled box and `TextField` a large one, both with an optional hint, example and note. `ActionForm` takes `keep` for changing something that is already there, and `locked` for showing it only.
- `db/002-every-other-record.sql`: all the other tables and their rules. Anything without both a rule and a grant is closed.
- `db/001-companies-and-people.sql`: the `app` schema, `app.company` and `app.person`, their read-only rules, and `app.my_company()`, which gives the signed-in person's company. New tables go in new numbered files.
- `db/local-only.sql`: stands in for what Supabase provides. `db/sample-data.sql`: the made-up people. `db/setup-laptop.sql`: run once per laptop, already done on the owner's.
- `lib/files.ts`: `put`, `get`, `remove` and `link`, on names such as `trial/<id>/contract.docx`. A link opens through `app/files/route.ts` for five minutes.
- `lib/stand-ins.ts`: `databaseIsHere()` says whether the database is on this computer. It also stops the site being built or started on Vercel with a local stand-in. It asks for `SITE_URL` there too.
- `lib/contract.ts`: `writeContract` makes the Word file, and `paragraphs` gives the same contract as plain text.
- `lib/redline.ts`, server only: `applyAiEdits`, `originalParagraphs` (every change undone) and `currentParagraphs` (every change made).
- `components/contract-editor.tsx`: the editor with our settings. Use it for every screen that shows a contract.
- `app/editor/`, `lib/trial.ts` and `lib/sample-contract.ts`: the page for trying the editor. It has no sign-in. Chunk 5 replaces it.
- `scripts/rebuild.ts` wipes and rebuilds a database. It refuses any that isn't on this computer. `npm run reset` and the database tests both use it.
- `scripts/boundaries.ts`: the list of connector files and the packages each may import. Any file may read from disk with the few functions it lists. Only `lib/files.ts` may write.
- `scripts/test-env.ts` points the tests at `TEST_DATABASE_URL` and `.data/test-files`, so they never touch the owner's data. It also switches the real AI off and empties `AI_KEY`, so they never use the owner's key.
- `lib/site.ts` holds the site's name. `app/globals.css` holds every colour.
- `tests/world.ts`: two made-up companies with a team, a role, and a candidate at every stage, and two tests that nobody uses. In a made-up test, words that start with `hidden-` must never reach a candidate, and words that start with `secret-` only at the right stage. `sessionFor(person)` gives a cookie, so that a test can skip the email.
- `.claude/claude-security-guidance.md`: the safety rules, for the security-guidance plugin that the owner has been asked to install.
- `tests/database/permissions.test.ts` covers every table and `tests/browser/access.test.ts` every address. **Both fail when a new one isn't listed.** Addresses are listed in `tests/browser/pages.ts`. `access.test.ts` also sends each form again as the wrong person. Add every new form to its list.
- `tests/browser/leaks.test.ts` opens every listed address as a candidate at each stage and searches what arrives, Word files included. A new column in `app.test_version` or `app.trap` fails `tests/database/versions.test.ts` until it has a marker word or is listed as harmless.
- Tests: `tests/unit`, `tests/database` and `tests/browser`. The browser tests build the site and run it on port 3100, so `npm run dev` can stay open.

## 4. Watch out for

- Merge with `gh pr merge <number> --merge --author-email "$(git config user.email)"`. If GitHub answers "Invalid email address", check that "Keep my email addresses private" is still on at https://github.com/settings/emails. Only the owner can change it. Don't merge without that option.
- In development, Next.js writes whatever is sent to a form action in the terminal. `next.config.ts` switches that off, because a document could be in it. Leave it off.
- An error from a JSON, PDF or Word reader can quote what it was reading. Never log one or show it.
- The browser tests keep the site's log in `.data/test-site.log`, and search it. If the site doesn't start in a test, look there.
- The AI's address in `BUILD-NOTES.md` works only with the models on its own list. Ours was still on it on 28 December 2026.
- A contract's clause can have an empty heading. `clauseLine` in `lib/version-rules.ts` writes a clause as text, with or without one.
- Use Node 24. In a shell that still has Node 20, run `. ~/.config/nvm/nvm.sh && nvm use 24`. New terminals pick it up by themselves.
- `next dev` writes `AGENTS.md`. Commit it, and ignore its upgrade reminders.
- A person's rule on `app.person` can't look inside `app.person` directly, or Postgres goes round in circles. Use a function like `app.my_company()`.
- Two tables whose rules look inside each other send Postgres round in circles as well. `app.is_live()` is there for that reason.
- A company can read only the `id`, `title` and `state` of a test. `select *` on `app.test_version` is refused for everyone signed in.
- The leak tests skip `/_next/static`, because those files are the same for everyone and are built without the database. Never write anything about a real test into the code.
- On a page that a candidate sees, a `<Link>` to a private page could load it ahead of time. The preview's links have `prefetch={false}` for that reason.
- React puts a large box back to its first text when a page starts up, so words typed before that are lost. `ActionForm` keeps its boxes locked until then. In chunk 5, do the same for the reply and the twist if they aren't in an `ActionForm`.
- A form that disappears once it has worked takes its message with it. Show the new state on the page instead, as the test's own page does.
- Nothing has run on Supabase, so files 001 and 002 can still be edited until chunk 10. Run `npm run reset` afterwards.
- Emails use `SITE_URL`, never the address of the request, or a forged request could send someone a link to another site.
- `npm run dev` answers only this computer. Another device on the network, or the address `penguin.linux.test`, won't reach it. Use http://localhost:3000.
- `/outbox` closes itself unless the database is on this computer. In chunk 10 the database moves to Supabase before Resend is connected, so settle then where the owner reads emails in between.
- The link email goes out after the page has answered, so that the wait doesn't show who has an account. In a test, look in the outbox more than once.
- A company can read only the `id`, `kind`, `company_id`, `name` and `email` of a person. `select *` on `app.person` is refused too.
- In WebKit, a date box that a script has emptied counts as half-filled, and the browser won't send the form. In tests, type another date instead.
- `BUILD-NOTES.md` changed twice during chunk 3. It now has a Security section and a chunk 9a. Check its date before relying on what you remember.
- React empties a form after it is sent, even when something was wrong. `ActionForm` stops that.
- A button's hidden label must start with the words on the button, or the accessibility check fails.
- After stopping `next start`, check that its port is free. Stopping `npx` can leave the server itself running with an old build.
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
- Both kinds of test wipe the same test database when they start, so don't run them at the same moment.
- The contents of `app.test_version` are closed to everyone signed in. Chunk 5 opens them to candidates a stage at a time. They must come from the database by a route that checks the stage, never by opening the columns to everyone.
- The preview has a simple layout of its own. When chunk 5 builds the real workspace, make the preview use it.
- `SPEC.md` still says that only the admin and the company that wrote a test can see it, that a role has a closing date, and what a role costs. `BUILD-NOTES.md` still has the dark blue. The site still has the blue and says "closing date". All of this waits for the owner to agree new wording.
- Nobody has settled what makes a new account a company that may open the templates. If signing up is enough, a candidate could do it and read a test before taking it. The suggestion is that the admin approves each new company, and that everyone else sees only the demos. **Ask the owner.**
- Nobody has checked whether another company uses a logo too close to the caret.
- When Claude stood in for the AI, three things in the instructions were unclear: what to do when the agreed plan has a wrong clause number, how closely a test may follow the figures in a company's document, and what the model answer should contain. The first is our wording in `lib/ai.ts`. The other two belong in the private skill, so ask the owner.
- The real AI hasn't been tried. Asking for a fixed shape switches the model's reasoning off, which may make the traps weaker. `BUILD-NOTES.md` says what to try then.
- Nothing limits how often someone can ask the AI. Only the admin can today. Settle it before companies can, in chunk 4c.
- A Word file that would unpack to more than 25 MB is refused before it is read. A PDF made to be slow or huge when opened isn't guarded against, beyond its size and number of pages. That is for chunk 9a.
- A change by the AI can't be undone, except by asking again or editing by hand.
- The privacy policy isn't there to link to yet. It has to be before a real company adds a document.
- A test can't be deleted or copied. The spec doesn't ask for either.
- Leaving the wording page without pressing "Save" loses what was typed since the last save.
- Going live checks that a test is complete, and nothing more. Anything else the owner wants done first is up to him until chunk 7 adds AI scores.
- A role can still use a retired test. Chunk 8 has to decide whether it may invite anyone new.
- Tables for attempts, answers, marks, AI scores and the log exist but nothing fills them yet. Their columns are a first go, for chunks 5 to 8 to change.
- `app.attempt.number` must be picked at random when chunk 8 invites people, so that it says nothing about who was invited first.
- A role can't be changed or deleted yet (chunk 8). An order or a customer can't be changed either.
- If someone is removed from a team while they are marking, their unfinished marks are left with no owner. Settle this at the start of chunk 7.
- `/outbox` keeps names and email addresses. Deletion in chunk 8 has to clear them too.
- `npm run jobs` comes in chunk 8.
- `.claude/settings.json` stops Claude Code reading `.env.local`. Its owner may keep a real key there, so never open it another way, such as from a script.

## 6. Start here

Two things are open, both on the branch `chunk-4b-ai-drafts-a-test` (pull request 7). Ask the owner which he wants first.

**A company's first steps.** Look at the mock-up in the owner's Claude account, "Company first steps mock-up". It is private, so don't put its link in a public file. Ask him the question about new accounts in section 5. Then draft the changes to `SPEC.md` and `BUILD-NOTES.md`, chunk 4c included, and show him the wording. Edit neither file, and build nothing, until he agrees. `TODO.md` has the list.

**Finishing chunk 4b.**

1. **The owner sets `AI=live`** in `.env.local`, with `AI_URL` and `AI_MODEL` from `BUILD-NOTES.md`. Never open that file. The site says which setting is missing.
2. **Run `npm run check:live`.** It asks for a plan, a test and a change, from a document that tries to give the AI orders, and prints what is wrong and how much was used. What the AI wrote is in `.data/files/live-check/latest.json`. Never quote it in a public file. Keep these runs few, and tell the owner what they cost.
3. **Judge the draft** against the skill. If it is weak, try it with reasoning on.
4. **Let the owner try it** with a document of his own choosing, and hear what he wants changed.

To try the site before then, Claude can stand in for the AI. It costs nothing on the owner's AI account:

1. `.data/stand-in/relay.mjs` is on the owner's laptop only, since Git ignores `.data`. Make an empty folder and run `node .data/stand-in/relay.mjs <folder>`. It listens on port 3199 of this computer, writes each question from the site to `question-1.md` and so on, and waits for `answer-1.json`.
2. Have a subagent watch the folder and answer as the AI would: one JSON object in the shape that the question gives, saved under another name and then moved into place. The site waits 120 seconds at most. Last time the plan took 14 seconds, the whole test 58 and a change 7.
3. For the check, put `AI=live AI_URL=http://127.0.0.1:3199/chat AI_MODEL=claude-stand-in AI_KEY=stand-in` in front of `node scripts/check-live.ts`. This has worked.
4. For the browser, stop the site and put the same settings in front of `npm run dev`. This hasn't been tried yet. Use only made-up documents, because Claude reads them.
5. Stop the relay afterwards.

This tests the site, the skill and the checks. It says nothing about how good, quick or cheap the real AI is.

Then chunk 4c, on a new branch, once the new wording is agreed. As written today, it gives companies a "Tests" page with the same screens. Write its tests first: one company against another's test, in every table, page and form. Each test belongs to one company or to everyone, and only that company and the admin can open it. The tools in `lib/versions.ts` go through `asAdmin` today, and a company's must go through `asPerson` with rules in the database. A company must be able to use the skill without being able to read it.

Chunk 5 comes after that. Before it, check whether the editor's save fault is fixed in a release, as `BUILD-NOTES.md` asks. Then write the clock tests first: one second either side of each deadline, Begin pressed twice, a dropped connection and a closed page. The chat with the AI beside the contract is chunk 6.
