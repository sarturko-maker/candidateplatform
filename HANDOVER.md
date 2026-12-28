# Handover

## 1. Where we are

**Chunk 5, "Sitting a test by hand", is half built,** on the branch `chunk-5-sitting-a-test`. The rules in the database, the reading of a saved contract and the shared layout are there. None of the candidate's screens is. The branch is only on the owner's laptop: it hasn't been pushed and has no pull request. Section 6 says what is left. **Carry on with chunk 5 and don't merge anything.**

Chunks 1 to 4d are merged into `main`, and the owner has accepted them.

**`npm run check` fails on this branch for now.** Types, the import check and all 232 unit and database tests pass. Of the browser tests, 81 pass and 9 fail, all because they look for `/editor`, the trial page that this chunk removed: seven in `editor.test.ts`, and two in `access.test.ts` through the list in `pages.ts`. Any other failure is new.

**The owner's local database is older than the code.** It hasn't been reset since before chunk 4d, and this branch adds `db/006-sitting-a-test.sql`. Until it is reset, a template's page and every page that lists a company's roles stop with "column does not exist". `npm run reset` puts it right, but it wipes the tests he has written. He was asked on 28 December 2026 whether he wants to keep any, and hasn't answered. **Ask him again before running it.** The tests use a database of their own, so they don't need it.

**One thing is left in chunk 4b: trying the real AI.** That waits for the owner to set `AI=live` in his `.env.local`. Section 6 says how.

`SPEC.md` and `BUILD-NOTES.md` have the owner's decisions of 28 December 2026 about companies, the free trial, templates and demos. He wants to try the site once the candidate's side is built too, and then write a few tests.

## 2. What works

There is nothing new to try yet from chunk 5. The rest works as before, once the database matches the code (section 1).

- `npm run dev`, then http://localhost:3000 in Chrome. Type any made-up address, open http://localhost:3000/outbox and follow the link. Give a name and a company, and you are on that company's home page.
- That home page has two choices. "Use a template" says that templates wait for approval, and shows the demos. "Create your own test" opens the AI way in. Below are the roles, what is left of the trial, and "Contact us".
- The admin's "Customers" page lists companies waiting, with "Approve". That emails the company's team, opens the templates, and lets the company add colleagues. A company's own page there sets how many people it can invite.
- A company writes a test: "Create your own test", "Make a plan", "Write the test". It opens in the preview, where "What should change?" changes it. "Finish and approve" goes to the test's own page, and "Approve this test" lets it be used for a role. This works before the admin has approved the company. "Tests" at the top lists the company's own.
- An approved company looks through a template in four tabs. "Use it as it is" goes on to adding a role with it, and its marking guide then opens on the template's page. "Change it" asks what should be different, lists what the AI will change and makes the company's own copy.
- After 30 AI requests in a day a company is told to go on by hand or wait until tomorrow.
- The admin can give a draft to one company, under "Who can open it" on the test's page.
- "Demos" at the top of every public page needs no sign-in. A test's own page, for the admin, says whether it is a template or a demo.
- `npm run reset` wipes the local database and builds it again. It is needed after any chunk that changes `db/`, and section 1 says why it is needed now, and what to ask first. It puts in made-up people:
  - alex@site.example is the admin
  - priya@larkfield.example is at Larkfield Legal
  - owen@tamsinvale.example is at Tamsin & Vale
  - nia@wexcombe.example is at Wexcombe Legal, which is waiting for approval
  - kit@candidate.example is a candidate
- To sign in, go to http://localhost:3000/sign-in and type one of those addresses. Then open http://localhost:3000/outbox, which shows the email, and follow its link. Use an incognito window to be a second person at the same time.
- The admin's "Tests" page lists every test. "Write a test" asks what you want and takes documents. "Make a plan" shows a short plan, which can be changed in words. "Write the test" drafts it all and opens the preview, with a "What should change?" box on the left. With `AI=prepared` the answers are always the same, and the page says so. "Write it by hand instead" is at the foot of the page. Each test has a page for its wording, one for its guide, and a preview. Its own page lists what is still to do before it can go live, and each line is a link to the box it is about.
- A draft saves whatever is in it. Type "test" in every box and press "Save": it saves, and a note beside "Parties" says what to put right, with an example. "See an example" above a box unfolds one.
- The sample data has one whole made-up test, "Plant care agreement". It is live and two roles use it, so it is locked. Open its preview to see what a candidate gets.
- The admin can also add a company, which is approved from the start, with the first person on its team, adds or removes people on any team, records orders and marks them as paid.
- A company adds a role with a test and the last day to take it, and adds or removes colleagues.
- A candidate sees a page that says where invitations will appear. The rest of chunk 5 fills it.
- `npm run check` runs four checks: types, who may import what, unit and database tests, and browser and accessibility tests. The same command runs on GitHub, and `main` accepts nothing until it passes. GitHub also runs the browser tests in Firefox and in WebKit, the engine behind Safari.

## 3. How it fits together

New in chunk 5:

- `db/006-sitting-a-test.sql`: everything a candidate may do to an attempt, as functions that work out the stage from the database's clock first. `open_attempt` gives only what the stage allows. `accept_rules`, `choose_route`, `begin_test`, `save_work` and `save_twist` change it. `answer_request` is the company's answer about extra time. `settle` moves an attempt on once a part is over: when it is handed in, or 5 seconds after its deadline.
- In the same file, the columns that a company can read directly in `app.attempt` and `app.answer` are cut down, so that the marker can't see how someone worked. Later chunks open more by functions of their own, never by opening the columns.
- The chosen way of working is only in `app.work_log`, never on the attempt.
- Each open page has an id of its own (`page`), numbers its saves (`turn`) and says how many saves there had been when it opened (`base`). A save is answered `saved`, `old` (a newer one got there first), `elsewhere` (another window has saved since) or `late`.
- `lib/attempt.ts`: the same for the pages. `myTests`, `attempt`, `contractOf`, `acceptRules`, `chooseRoute`, `begin`, `saveWork` and `saveTwist`. `saveWork` keeps the Word file at `attempt/<id>/contract.docx`, inside the same transaction. Until something changes there is no file, and `contractOf` writes the contract afresh.
- `lib/redline.ts`: `readContract` accepts only a Word file of a sensible size, and `measure` counts the words added and deleted and lists the clauses that changed. `lib/words.ts` counts words and holds the two limits. It is safe for the browser.
- `lib/company.ts`: `requests`, `answerRequest`, `extraTimes`, and `waiting` on each role. No page uses them yet.
- `components/workspace.tsx`: the layout for the workspace and the preview, with files on the left and the contract as the widest part. Below 1270 pixels the files fold down to icons. The contract stays in place behind the other tabs, or the editor would lose its place. No page uses it yet.
- `components/lazy-contract-editor.tsx`: the editor, loaded only in a browser, and `openContract(address)`, which also reads the time left from the header `x-time-left`. No page uses it yet.
- `components/contract-editor.tsx` now takes `onChange` and `locked`, and keeps its size fitting when the window changes. Its API has `readReview()`, which gives tracked changes and comments in one read.
- `components/ui/alert-dialog.tsx`: from shadcn/ui, for the "Hand in" question.
- `tests/database/clock.test.ts`: 29 tests that hold the database's clock still inside one transaction and move the deadline round it.
- In `tests/world.ts`, attempts now have times that fit their stage.

From earlier chunks:

- `lib/db.ts`: `asPerson(signInId, work)` runs with the database's access rules, `asSystem(work)` without them. Each call is one transaction.
- `lib/db.ts` also has `asAnyone(work)`, for pages that need no sign-in. The access rules treat everyone there as a stranger.
- `db/004-first-steps.sql`: approval, the trial's two numbers, the kind of each test, and `app.sign_up`. `app.is_approved()` and `app.may_use(test)` are used by the rules. A test's kind is `template`, `demo` or `company`. The last has a `company_id`.
- `db/005-company-tests.sql`: the view `app.own_test`, which is the only way for a company to read and change its own tests. Also `app.copy_template`, `app.open_guide`, the rule that a template and its copies share no names, and `app.ask_ai()`, which counts a company's request and gives the AI's instructions for it.
- `lib/open-tests.ts`: `demos`, `openDemo` and `openTemplate`. They read through `app.open_test(id)`, which decides who may look and gives back only what a candidate would get. `components/test-view.tsx` shows it.
- `lib/sign-in.ts` has `makeStartLink`, `startLinkWorks` and `createAccount` for a new company. Nothing but the address is kept until the link is used. In chunk 10 Supabase has to create the sign-in inside `createAccount`.
- `lib/company.ts`: `standing(me)` says whether a company is approved and what is left of its trial. `lib/customers.ts`: `waiting`, `approve` and `allowCandidates`.
- `components/public-page.tsx` is the frame of every page without a sign-in, `brand.tsx` the logo and name, and `contact-us.tsx` the button. Its address is the setting `CONTACT_EMAIL`.
- `lib/sign-in.ts`: `makeLink`, `useLink`, `currentPerson` and `signOut`. `makeLink` gives back the link and the address to send it to. Never send it to the address that was typed. `lib/mail.ts`: `send`, and `outbox` for the page.
- `lib/people.ts`: `signedIn('company')` gives the person, or sends them to sign in, or says "not found". **Every page and every form action for signed-in people must start with it.** A form action can be called without opening its page.
- `lib/admin.ts`: `asAdmin(me, work)` is the only way for the admin's tools to skip the access rules. `npm run check` fails if a page, or any other file it doesn't list, uses `asSystem`.
- `lib/candidate-copy.ts`: **the only way from a test to a candidate's screen.** Read the test with `candidateColumns` and send what `copyFor(row, name)` gives back. `fillIn` puts the other side's name into any other text, such as the guide on the marking screen.
- `lib/version-rules.ts`: the shape of a test, reading typed clauses, and `missing`, which lists what is still to do: the page, the box, the words, and a note if something there is wrong. `notesFor` picks out the notes for one page. Nothing else decides what is wrong, and an AI's draft is checked with `missing` too. `changedParts` says what differs between two versions. `lib/examples.ts`: the examples beside the boxes. `lib/versions.ts`: the admin's tools. Every change to a test goes through `change`, which refuses anything but a draft. For the admin these work on `app.test_version`, and for a company on `app.own_test`, through `asPerson`. `instructions(me)` gives the private instructions and counts a company's request, so call it once for each press, after checking what was typed. `templateToCopy` and `addCopy` make a copy of a template.
- `app/tests/`: the pages for writing a test, for the admin and for companies. Each starts with `signedIn('admin', 'company')`. The preview is under `[id]/preview`.
- `app/company/templates/[id]/change/` and `components/change-template.tsx`: changing a template. `components/guide-view.tsx` shows a template's guide to a company that uses it.
- `lib/ai.ts`: `plan`, `draft`, `revise`, `listChanges` and `copy`, prepared or live. It never logs what was sent or what came back, and never passes on an error that it didn't write. `AiProblem` holds words for the person. `limits` is there for the tests. `lib/prepared-answers.ts` has the made-up answers.
- `lib/draft-shape.ts`: the shape of a plan and a draft, sent to the AI and used to check its answer. `tidy` puts a draft into the form that the pages save.
- `lib/copied.ts`: finds words that an AI's answer took from a document or from its own instructions. `ask` in `lib/ai.ts` checks every answer for the second.
- `lib/documents.ts`: reads PDF and Word files in memory. `Unreadable` holds words for the person.
- `lib/drafting.ts`: `readAsked` reads the form, `newDraft` and `changedDraft` get a checked draft, and `copied` finds words taken from a document. It doesn't know who is asking.
- `components/draft-with-ai.tsx`: the three steps. The page gives it two actions, `makePlan` and `write`, which are in `app/tests/new/page.tsx`, and the box in the preview is `ask-for-change.tsx`.
- `lib/versions.ts` has `addDraft`, `replaceDraft` and `instructions` for all this. `db/003-ai-drafts.sql` adds `ai_notes` to a test, and `app.skill` for the private instructions. `scripts/load-skill.ts` fills it.
- `tests/pretend-ai.ts` stands in for the AI service and can misbehave. `tests/made-up-files.ts` makes PDF and Word files. `everythingKept` in `tests/world.ts` gives every row of every table as text.
- `.claude/skills/write-a-test/`: the outline of the skill for drafting a test. It is private and Git ignores it, like `SPEC.md`. **Never commit it or quote it in a public file.** `SKILL.md` has the steps, and `shape.md` has the shape of a finished test, which matches `Version` in `lib/version-rules.ts`. The site works from the copy in the database, so run `npm run skill` after changing it. In Claude Code, `/write-a-test` runs it too.
- The database gives each new row in `app.attempt` the next name from its test's `other_sides`, moves that name to `other_sides_used`, and ignores any name given by hand. With none left, the insert fails with the constraint name `other_sides_left`. The number of candidates on a test is the number of names used.
- `lib/company.ts` and `lib/customers.ts`: what a company and the admin can do. `lib/forms.ts`: checking what was typed, and showing dates and money.
- `lib/file-access.ts`: who may open a file. It is asked every time, so a link passed to someone else doesn't open. A candidate's files go under `attempt/<attempt id>/`, and whoever may see the answer may open them.
- `components/`: `SignedInPage` is the frame of every signed-in page, `ActionForm` a form that shows what went wrong, `FormField` one labelled box and `TextField` a large one, both with an optional hint, example and note. `ActionForm` takes `keep` for changing something that is already there, and `locked` for showing it only.
- `db/002-every-other-record.sql`: all the other tables and their rules. Anything without both a rule and a grant is closed.
- `db/001-companies-and-people.sql`: the `app` schema, `app.company` and `app.person`, their read-only rules, and `app.my_company()`, which gives the signed-in person's company. New tables go in new numbered files.
- `db/local-only.sql`: stands in for what Supabase provides. `db/sample-data.sql`: the made-up people. `db/setup-laptop.sql`: run once per laptop, already done on the owner's.
- `lib/files.ts`: `put`, `get`, `remove` and `link`, on names such as `attempt/<id>/contract.docx`. A link opens through `app/files/route.ts` for five minutes.
- `lib/stand-ins.ts`: `databaseIsHere()` says whether the database is on this computer. It also stops the site being built or started on Vercel with a local stand-in. It asks for `SITE_URL` there too.
- `lib/contract.ts`: `writeContract` makes the Word file, and `paragraphs` gives the same contract as plain text.
- `lib/redline.ts`, server only: `applyAiEdits`, `originalParagraphs` (every change undone) and `currentParagraphs` (every change made).
- `components/contract-editor.tsx`: the editor with our settings. Use it for every screen that shows a contract.
- `lib/sample-contract.ts`: a made-up contract, for the practice page, and an AI edit to it that chunk 6 can use. The page for trying the editor has gone, with `lib/trial.ts`. `wordType` and `madeUpNumber` are now in `lib/contract.ts`.
- `scripts/rebuild.ts` wipes and rebuilds a database. It refuses any that isn't on this computer. `npm run reset` and the database tests both use it.
- `scripts/boundaries.ts`: the list of connector files and the packages each may import. Any file may read from disk with the few functions it lists. Only `lib/files.ts` may write.
- `scripts/test-env.ts` points the tests at `TEST_DATABASE_URL` and `.data/test-files`, so they never touch the owner's data. It also switches the real AI off and empties `AI_KEY`, so they never use the owner's key.
- `lib/site.ts` holds the site's name. `app/globals.css` holds every colour.
- `tests/world.ts`: two made-up companies with a team, a role, three tests of its own, and a candidate at every stage, a new company that isn't approved, a demo, and two tests that nobody uses. In a made-up test, words that start with `hidden-` must never reach a candidate, and words that start with `secret-` only at the right stage. Words that start with `shown-` are for companies, and `open-` for anyone. `sessionFor(person)` gives a cookie, so that a test can skip the email.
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
- Two tables whose rules look inside each other send Postgres round in circles as well. `app.may_use()` is there for that reason.
- A company can read only the `id`, `title`, `state`, `kind` and `about` of a test. `select *` on `app.test_version` is refused for everyone signed in.
- The leak tests skip `/_next/static`, because those files are the same for everyone and are built without the database. Never write anything about a real test into the code.
- On a page that a candidate sees, a `<Link>` to a private page could load it ahead of time. The preview's links have `prefetch={false}` for that reason.
- React puts a large box back to its first text when a page starts up, so words typed before that are lost. `ActionForm` keeps its boxes locked until then. In chunk 5, do the same for the reply and the twist if they aren't in an `ActionForm`.
- A form that disappears once it has worked takes its message with it. Show the new state on the page instead, as the test's own page does.
- Nothing has run on Supabase, so the numbered files can still be edited until chunk 10. Run `npm run reset` afterwards.
- In a browser test, `getByLabel('Date')` also finds a label with "candidates" in it.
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
- The editor stays on 0.7.1. On 28 December 2026 the fix for its save fault was still an open pull request, and the latest release, 0.8.0, doesn't have it. Look again before chunk 6.
- If the editor loses its place, `save()` or `readReview()` throws an error whose `code` is `editor-not-ready`. Reload the last save then.
- In a Postgres function, an argument with the same name as a table hides the table. `has_closed` takes `which_role` for that reason.
- A test version has a limited number of made-up names. A database test that adds many candidates has to give it a fresh one each time, as `invite` does in `clock.test.ts`.
- `npx shadcn add` offers to overwrite `button.tsx`. Say no, because ours is changed.
- The editor starts a new engine for every file it loads. Swapping in the AI's version took about 0.7 seconds in Chrome with a warm cache, and about a second in the tests. `onReady` fires after each swap, and `loadDocumentBuffer` finishes just after it.
- The engine is 25 MB before compression. The laptop's server took 1.3 seconds to compress it every time, so `next.config.ts` turns that off. Vercel does its own.
- Any new code that builds a file path from a variable needs the `turbopackIgnore` note, as in `lib/files.ts`. Without it the build packs the whole project folder, private notes included, into the server's files.
- One AI edit can show as two cards, because Adeu marks only the words that differ.
- In the browser tests, the same words can be on the page and on a card. Look for them inside `.canvas-page-mirror`, and aim near the top of a word. Cards appear a moment after the page says it is ready.
- Playwright's recordings copy the 25 MB engine at each load and slow the tests several times over. They are off. A failed test leaves a picture.
- A view skips the access rules of the table under it. `app.own_test` is safe only because of the line in it that asks for the company, so a change there needs the tests in `tests/database/company-tests.test.ts`.
- The filter in `tests/browser/access.test.ts` tries every form for writing a test as a company too. A new form there is picked up by its address, and the count of forms has to go up.

## 5. Not done

Besides the rest of chunk 5, which is in section 6:

- An answer whose page was closed is settled only when someone opens the attempt. Chunk 7 and the timed job in chunk 8 must call `app.settle`.
- No emails about extra time (chunk 8).
- The admin can't reopen an attempt.
- Chunk 8 has to delete the files under `attempt/<id>/` along with the rest.
- The browser test of an AI edit arriving in the editor went with the trial page. Bring it back in chunk 6.
- The privacy policy has to be linked on the rules page before the first real candidate.
- The trial's numbers are counted and shown, and nothing refuses an invitation yet. Chunk 8 must, in the database.
- The result has to say when AI hasn't been tried on a company's own test (chunk 7). `kind` and `copied_from` tell which tests those are.
- Copying a template with the real AI hasn't been tried either. `npm run check:live` doesn't cover it.
- Nothing deletes old rows from `app.ai_request`. There is one for each company and day.
- `CONTACT_EMAIL` is a made-up address until the owner creates a real one. The site won't start on Vercel without it.
- A new company isn't asked to accept any terms yet. That is in chunk 12.
- Go over the check on the AI's instructions again in chunk 9a. It compares words, so nothing that has to stay secret belongs in them.
- Chunk 9a adds a daily limit on AI requests for the whole site, as well as for each company. The owner agreed to it on 28 December 2026. Look at the limits on new accounts again at the same time.
- Nothing counts visitors. `TODO.md` has a suggestion for the owner to decide on.
- The admin can't undo an approval or delete a company.
- No test covers the editor losing its place, because we have no way to cause the fault.
- `npm run reset` leaves `.data/files` alone.
- Both kinds of test wipe the same test database when they start, so don't run them at the same moment.
- The contents of `app.test_version` are closed to everyone signed in. `app.open_attempt` gives them to candidates a stage at a time. Never open the columns to everyone.
- The preview has a simple layout of its own. `components/workspace.tsx` is ready for it (section 6).
- Nobody has checked whether another company uses a logo too close to the caret.
- When Claude stood in for the AI, three things in the instructions were unclear: what to do when the agreed plan has a wrong clause number, how closely a test may follow the figures in a company's document, and what the model answer should contain. The first is our wording in `lib/ai.ts`. The other two belong in the private skill, so ask the owner.
- The real AI hasn't been tried. Asking for a fixed shape switches the model's reasoning off, which may make the traps weaker. `BUILD-NOTES.md` says what to try then.
- Nothing limits how often someone can ask the AI. For the admin, that is. A company has 30 requests a day.
- A Word file that would unpack to more than 25 MB is refused before it is read. A PDF made to be slow or huge when opened isn't guarded against, beyond its size and number of pages. That is for chunk 9a.
- A change by the AI can't be undone, except by asking again or editing by hand.
- The privacy policy isn't there to link to yet. It has to be before a real company adds a document.
- A test can't be deleted or copied. The spec doesn't ask for either.
- Leaving the wording page without pressing "Save" loses what was typed since the last save.
- Going live checks that a test is complete, and nothing more. Anything else the owner wants done first is up to him until chunk 7 adds AI scores.
- A role can still use a retired test. Chunk 8 has to decide whether it may invite anyone new.
- Tables for marks and AI scores exist but nothing fills them yet. Their columns are a first go, for chunks 7 and 8 to change.
- `app.attempt.number` must be picked at random when chunk 8 invites people, so that it says nothing about who was invited first.
- A role can't be changed or deleted yet (chunk 8). An order or a customer can't be changed either.
- If someone is removed from a team while they are marking, their unfinished marks are left with no owner. Settle this at the start of chunk 7.
- `/outbox` keeps names and email addresses. Deletion in chunk 8 has to clear them too.
- `npm run jobs` comes in chunk 8.
- `.claude/settings.json` stops Claude Code reading `.env.local`. Its owner may keep a real key there, so never open it another way, such as from a script.

## 6. Start here

**Finish chunk 5, "Sitting a test by hand",** on the branch `chunk-5-sitting-a-test`. Read "What the candidate sees" in `SPEC.md`, and "Look and feel", "Clock", "Work log", "Editor" and "Editor checks" in `BUILD-NOTES.md`. The choices made so far are in `DECISIONS.md`. Then, in this order:

1. **Move the preview onto `components/workspace.tsx`,** with the contract's tab first. Keep the words and links that its tests look for.
2. **The candidate's pages.** Every page, route and form action starts with `signedIn('candidate')` and checks the id with `isId`.
   - `app/candidate/page.tsx`: one line on what the site is for, and a tile for each invitation, with the job, company, time needed, last day and where it stands.
   - `app/candidate/[id]/page.tsx`: the screen for the stage the test is at: rules, waiting for the company, choosing how to work, the brief, the workspace, the twist, finished, or closed. Until Begin, the top says that the clock hasn't started.
   - Rules: how long it takes, that some clauses need changing and some don't, what is recorded and what isn't, who sees it, that a person marks it and no AI does, that the clock doesn't stop and that there is one go. One optional box asks about extra time or another format, without asking why. Show the owner this wording when the chunk is done.
   - Choosing: all three ways are shown, with the two AI ones switched off until chunk 6. Use the spec's own sentences.
   - Brief: load the editor out of sight with the practice contract, and show Begin only after `onReady`. On a window narrower than 1024 pixels, ask for a laptop and show no Begin.
   - `practice/page.tsx` with `practice/contract/route.ts`: the sample contract, only before the clock starts, and nothing is saved.
   - `contract/route.ts` sends the last save, with `no-store` and `x-time-left`. `save/route.ts` takes one, checks the sizes and answers with the result and the time left.
3. **Saving, in the browser.** Save 5 seconds after a change, one at a time, and when the tab is hidden. Try again when the connection drops, and warn anyone who leaves with unsaved work. Set the clock right from each answer. At zero, lock the page and hand in, even if the editor isn't ready. Say so when another window has taken over. Lock the page while handing in, and reload it afterwards.
4. **The workspace and the twist.** The clock and "Hand in" are always in the same place. The email is the first tab open. The reply sits under the files, with a word count. A reply over the limit is pointed out, but can still be handed in. Words, not only colour, say when less than five minutes and less than one minute are left. In the twist the contract is locked, and the files and the reply open as tabs.
5. **The company's side.** On a role's page, list the requests, with a choice of extra time and a button to let the candidate start. The company's home page says when a role has one waiting.
6. **Sample data:** invitations for kit@candidate.example, enough for the owner to sit the test twice, and one request for a company to answer.
7. **Tests.**
   - Replace `tests/browser/editor.test.ts`, which tests the page that has gone, and take `/editor` out of `tests/browser/pages.ts`. Add the new addresses and forms there and in `access.test.ts`.
   - `permissions.test.ts`: the closed columns, and which functions a signed-in person may run.
   - `leaks.test.ts`: what arrives at each stage, as `clock.test.ts` lists it.
   - In the browser: a whole test by hand, a dropped connection, a closed page, Begin in two windows, time running out, the lock after hand-in, a second window, comments, practice and accessibility. Also every one of the "Editor checks" that doesn't involve AI. `measure` has only been tried on edits made by Adeu, so try it on typing in the real editor. WebKit is slow on GitHub, so allow time.
8. **Finish the chunk** as `CLAUDE.md` says, including the comparison with the spec by a subagent. Before the first push, read `git log -p origin/main..HEAD` for anything that mustn't be public.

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
