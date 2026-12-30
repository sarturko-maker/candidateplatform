# Handover

## 1. Where we are

**Chunk 7, "The result", is half built.** It is on the branch `chunk-7-the-result`, with no pull request yet. Carry on with it there. Section 6 says what is there and what is left. The owner hasn't seen it, so there is nothing for him to accept: if he types "go" now, it means finish chunk 7, not start chunk 8.

Sections 2 to 5 describe the site as it was at the end of chunk 6b. Rewrite them when chunk 7 is done.

Chunks 1 to 6b are merged into `main`, and the owner has accepted them.

**Which models candidates can use.** When the owner said "go" to chunk 6b on 30 December 2026, no model had been tried with a real key through `scripts/try-models.ts`. So every one except Kimi K3.2 Flash on Fireworks is off the list, and Anthropic, OpenAI and OpenRouter with them. Kimi had edited a contract through the site's code that day. The code and the tests for all four companies are still there. **To bring a model back,** the owner tries it with a real key, and it moves from `untried` to `models` in `lib/own-ai.ts`.

**His local database is up to date with `main`,** with `db/007-working-with-ai.sql` in it. It doesn't have `db/008-the-result.sql`, so the company's pages and the candidate's test won't work properly on his site from the chunk 7 branch. On `main` they do. Don't add 008 to his database until chunk 7 is done, because the file may still change and can't be run twice. Ask before `npm run reset`, because it wipes the tests he has written.

**The owner set `AI=live` on 30 December 2026** and tried the real AI in the chat. Two instructions worked, in 3 and 23 seconds. Trying it for writing tests (chunk 4b) is still to do. Section 6 says how.

`SPEC.md` and `BUILD-NOTES.md` have the owner's decisions of 28, 29 and 30 December 2026.

## 2. What works

New in chunk 6b: with "With your own AI key", the brief and the chat ask which company the key is from. Only companies with a model that has been tried are offered, and the rules page and the brief list them. For now that is Fireworks, with Kimi K3.2 Flash. `node scripts/try-models.ts` tries a company's models on a made-up contract. It asks for the key, never shows or keeps it, and costs the key's owner a little.

New in chunk 6: choose "With our AI" or "With your own AI key" for a test. The chat is between the files and the contract. Ask for a change, and it goes into the contract as tracked changes. With `AI=prepared` the answers are always three edits to the ends of clauses, and the chat says so. Someone who works by hand can open the chat with the button at the foot of the left strip.

To sit a test: sign in as kit@candidate.example, who has two tests to sit, or as priya@larkfield.example, whose role has a request for more time from Rowan. The rest works as before.

- `npm run dev`, then http://localhost:3000 in Chrome. Type any made-up address, open http://localhost:3000/outbox and follow the link. Give a name and a company, and you are on that company's home page.
- That home page has two choices. "Use a template" says that templates wait for approval, and shows the demos. "Create your own test" opens the AI way in. Below are the roles, what is left of the trial, and "Contact us".
- The admin's "Customers" page lists companies waiting, with "Approve". That emails the company's team, opens the templates, and lets the company add colleagues. A company's own page there sets how many people it can invite.
- A company writes a test: "Create your own test", "Make a plan", "Write the test". It opens in the preview, where "What should change?" changes it. "Finish and approve" goes to the test's own page, and "Approve this test" lets it be used for a role. This works before the admin has approved the company. "Tests" at the top lists the company's own.
- An approved company looks through a template in four tabs. "Use it as it is" goes on to adding a role with it, and its marking guide then opens on the template's page. "Change it" asks what should be different, lists what the AI will change and makes the company's own copy.
- After 30 AI requests in a day a company is told to go on by hand or wait until tomorrow.
- The admin can give a draft to one company, under "Who can open it" on the test's page.
- "Demos" at the top of every public page needs no sign-in. A test's own page, for the admin, says whether it is a template or a demo.
- `npm run reset` wipes the local database and builds it again. It is needed after any chunk that changes `db/`, and it wipes the owner's own tests, so ask him first. It puts in made-up people:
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
- A candidate sees a tile for each invitation. A test goes through the rules, the choice of how to work, the brief, Begin, the workspace, the twist and a thank-you page. All three ways of working are open.
- `npm run check` runs four checks: types, who may import what, unit and database tests, and browser and accessibility tests. The same command runs on GitHub, and `main` accepts nothing until it passes. GitHub also runs the browser tests in Firefox and in WebKit, the engine behind Safari.

## 3. How it fits together

New in chunk 6b:

- `lib/own-ai.ts`: the four companies, the address of each, how its keys start and its models. The pages, `next.config.ts` and `startOwn` in `lib/attempt.ts` all read it, so a model or a company is added in one place. It is public.
- `app/candidate/[id]/own-key.ts`: `held` is the key together with its company, so one can't be sent to another. `ways` says how to talk to each company: what to send, how to read the answer, and what is free to ask. `takeKey` fixes the key and the model at the moment when the candidate asks, so that the record names the model that answered. `why` puts every error into our own words. It compares the company's own codes with ours and never shows them.
- `tests/unit/own-key.test.ts` has every way that each company can say no, and is quick. `tests/browser/working-with-ai.test.ts` sits a test with a key from each company and looks for the key everywhere afterwards. Both use `tests/own-keys.ts`.
- `scripts/try-models.ts` runs the same code in a terminal.

From chunk 6:

- `lib/ai-chat.ts`: what an AI is told in the chat, the shape of its answer and how it is read. Our server and the candidate's browser both use it, so everything in it is public.
- `suggest` and `houseAi` in `lib/ai.ts`: our AI. `AiProblem` has the reason alone in `why`.
- `db/007-working-with-ai.sql`: `start_ask` counts the ten instructions, fixes the model for the test and records a switch. `end_ask` stores the answer. Its `way` has to match, so that a browser can't report our AI as failed and get an instruction back. `my_asks` gives them back while the main part runs. `save_work` has a new argument, `asks`.
- Each instruction is one `instruction` event in `app.work_log`. Its `detail` holds the way, the words, the files, the model, the state (`waiting`, `answered` or `failed`) and the edits. An edit that went in has a `stamp`, `was` (what it left in the contract) and an `outcome`: `kept`, `changed`, `thrown out`, `no change` or `refused`. One with no outcome never went in. **Chunk 7 counts from these.** Leave out `no change` and `refused`.
- `putIn` and `followUp` in `lib/redline.ts` put edits in and work out the outcomes from the Word file, by each edit's time.
- The editor drops words that were added and then taken out, as soon as it opens a file. So an edit's `taken` holds any that it took out, with their date and the words on either side. When the candidate undoes that edit, the page saves with `undone`, the edit's time. `giveBack` puts the words back in that save, and the page opens the result.
- If the answer to a save that put edits in is lost, the page's later saves name that instruction in `without`. Its edits then count as never having gone in. That works only while they are `fresh`, which means that no later save has come with them. Otherwise a forged request could take "thrown out" off the record.
- The order of events: the page saves, the AI answers, and the next save carries `ask`, the id of the answer. `saveWork` puts its edits into the contract in that save, and the page opens the result. If the answer to that save is lost, sending it again is safe, because the edits go into whatever contract the page sends.
- `app/candidate/[id]/ask/route.ts`: asks our AI, or records an instruction to a candidate's own AI and then its answer. A `GET` lists them all, for a page that lost the connection while it waited.
- `own-key.ts` holds a candidate's key in one variable and is the only file that sends it anywhere. `key-box.tsx` is where it is typed, on the brief and in the chat. `chat.tsx` is the panel.
- `save` in `use-test-clock.ts` makes one save now, in turn with the others.
- `next.config.ts` sends the rule on where pages may connect. It takes the AI companies from `lib/own-ai.ts`. **Any other outside service has to be added there** if the browser talks to it.
- `tests/browser/sit.ts` has what the browser tests of sitting a test share.

From chunk 5:

- `db/006-sitting-a-test.sql`: everything a candidate may do to an attempt, as functions that work out the stage from the database's clock first. `open_attempt` gives only what the stage allows. `accept_rules`, `choose_route`, `begin_test`, `save_work` and `save_twist` change it. `answer_request` is the company's answer about extra time. `settle` moves an attempt on once a part is over: when it is handed in, or 5 seconds after its deadline.
- In the same file, the columns that a company can read directly in `app.attempt` and `app.answer` are cut down, because marking was going to hide how someone worked. Chunk 7 opens what the result needs. Later chunks open more by functions of their own, never by opening the columns.
- The chosen way of working is only in `app.work_log`, never on the attempt.
- Each open page has an id of its own (`page`), numbers its saves (`turn`) and says how many saves there had been when it opened (`base`). A save is answered `saved`, `old` (a newer one got there first), `elsewhere` (another window has saved since) or `late`.
- `lib/attempt.ts`: the same for the pages. `myTests`, `attempt`, `contractOf`, `acceptRules`, `chooseRoute`, `begin`, `saveWork` and `saveTwist`. `saveWork` keeps the Word file at `attempt/<id>/contract.docx`, inside the same transaction. Until something changes there is no file, and `contractOf` writes the contract afresh.
- `lib/redline.ts`: `readContract` accepts only a Word file of a sensible size, and `measure` counts the words added and deleted and lists the clauses that changed. `lib/words.ts` counts words and holds the two limits. It is safe for the browser.
- `lib/company.ts`: `requests`, `answerRequest`, `extraTimes`, and `waiting` on each role. The role's page and the company's home page use them.
- `components/workspace.tsx`: the layout for the workspace and the preview, with files on the left and the contract as the widest part. Below 1270 pixels, or 1570 with the chat open, the files fold down to icons. The line between the chat and the contract can be moved (`components/ui/resizable.tsx`), and `LineMoves` tells the editor when it was, so that the page shrinks to fit. The contract stays in place behind the other tabs, or the editor would lose its place. The preview and both parts of a test use it.
- `components/lazy-contract-editor.tsx`: the editor, loaded only in a browser, and `openContract(address)`, which also reads the time left from the header `x-time-left`.
- `components/contract-editor.tsx` now takes `onChange` and `locked`, and keeps its size fitting when the window changes. Its API has `readReview()`, which gives tracked changes and comments in one read. The bar above the contract is in the same file: "Undo this change", which runs the editor's own command `reviewReject` where the cursor is, and the size. `commentsSidebarOpen={false}` keeps the cards away, and `contract-editor.css` hides "Add comment". Saving still takes a list of comments, which is always empty now.
- `components/ui/alert-dialog.tsx`: from shadcn/ui, for the "Hand in" question.
- `tests/database/clock.test.ts`: 29 tests that hold the database's clock still inside one transaction and move the deadline round it.
- In `tests/world.ts`, attempts now have times that fit their stage.

- `app/candidate/[id]/page.tsx` shows the screen for the stage the test is at. `begin.tsx` loads the editor out of sight and only then shows Begin. `sitting.tsx` is the main part and `twist.tsx` the second.
- `app/candidate/[id]/use-test-clock.ts`: the deadline and the saves of one open page, for both parts. `test-frame.tsx` is the bar with the clock and "Hand in". `contract-panel.tsx` opens the last save in the editor and reads it for the next one. If the editor loses its place, it offers to open the last save again.
- `app/candidate/[id]/save/route.ts` takes a save, and `contract/route.ts` gives the last one. `practice/` works only before the clock starts.
- `hideTyping` in `lib/redline.ts` runs on every save, because the editor dates each letter to the millisecond.
- Links into and inside a test are plain `<a>`, not `<Link>`, so that the browser asks before the Back button leaves unsaved work.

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

- Fireworks refuses a web page that sends a header it doesn't expect, and the browser then says only that there is no connection. So Anthropic's two headers go to Anthropic alone.
- OpenRouter can put an error inside an answer with status 200. `askWith` in `own-key.ts` looks for one.
- The browser tests already use all of the laptop's processor and leave about 2 GB of memory free. Running more than five at once would make them less reliable.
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
- `npx playwright test` uses Chromium. GitHub sets `BROWSER_ENGINE` to run the same tests in `firefox` and `webkit`. Playwright's WebKit is on the laptop too since chunk 6, with the libraries it needs copied into its own folder under `~/.cache/ms-playwright`. To find out why something fails only there, run `BROWSER_ENGINE=webkit PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 npx playwright test <file>`.
- WebKit is slow with this editor. After fast typing a save waits until the page has caught up, which took a few seconds on the laptop and over 15 on GitHub's slower computers. Nothing was lost. Try it in Safari on a real Mac before chunk 5 settles how often to save.
- The editor stays on 0.7.1. On 28 December 2026 the fix for its save fault was still an open pull request, and the latest release, 0.8.0, doesn't have it. It was the same on 29 December. Look again before chunk 7.
- If the editor loses its place, `save()` or `readReview()` throws an error whose `code` is `editor-not-ready`. Reload the last save then.
- In a Postgres function, an argument with the same name as a table hides the table. `has_closed` takes `which_role` for that reason.
- A test version has a limited number of made-up names. A database test that adds many candidates has to give it a fresh one each time, as `invite` does in `clock.test.ts`.
- `npx shadcn add` offers to overwrite `button.tsx`. Say no, because ours is changed.
- The editor starts a new engine for every file it loads. Swapping in the AI's version took about 0.7 seconds in Chrome with a warm cache, and about a second in the tests. `onReady` fires after each swap, and `loadDocumentBuffer` finishes just after it.
- The engine is 25 MB before compression. The laptop's server took 1.3 seconds to compress it every time, so `next.config.ts` turns that off. Vercel does its own.
- Any new code that builds a file path from a variable needs the `turbopackIgnore` note, as in `lib/files.ts`. Without it the build packs the whole project folder, private notes included, into the server's files.
- The contract is locked while the AI thinks (`thinking` in `sitting.tsx`, `hold` and `letGo` in `chat.tsx`), with the editor's own mode for reading. Edits that come once it is open again are `late` and never go in by themselves.
- The cursor is gone once the AI's edits are in, because the editor has opened another file and can't be told where to put it.
- When the files fold away while the chat is open, the line beside the chat is 55 pixels out for an instant, and `react-resizable-panels` puts it right before the page is drawn. Nobody sees it, but a browser test that measures the line straight after the click gets the wrong place. This made the test of the chat's width fail now and then on GitHub until 30 December 2026. Measure again on each try, as that test now does.
- The line beside the chat is made invisible while the chat is folded away, and not taken off the page, or it loses the numbers that a screen reader needs.
- Never ask the editor for the contract while it opens another file. It shuts down, and the candidate sees "The editor stopped working". `swapping` in `sitting.tsx` stops the saves from doing that. It showed up only in WebKit on GitHub, but it could happen in any slow browser.
- The editor's `applyEdits` refuses to insert text beside a word that is struck out (`tracked-revision-conflict`). That is why our server puts words back.
- Adeu marks only the words that differ, so one edit by the AI can be several changes. They share a time in whole seconds. What is typed has a time ending in `.001Z`. Never round one into the other.
- Loading another file into the editor brings a new set of commands. Anything that listens to `editor.commands` has to start again, as `UndoChange` does.
- At 75%, 110% and, in some window widths, 125% some letters look smeared, on screens of ordinary sharpness. It seems to depend on where the page falls, not only on its size. On sharper ones they don't. It is inside the editor, and was there before chunk 6. Any size in steps of 5% can come up now, because the page fits the room beside the chat.
- The words that the browser tests look for can wrap differently from what is drawn, so a click can land a line too low. Pick a word early in its line.
- The two kinds of test share one database, and the laptop's account can't make another, so they take turns. While working, run only the files that a change touches.
- In the browser tests, look for words inside `.canvas-page-mirror`. That text is a few pixels to the left of what is drawn, more so at larger sizes, so aim at the middle of a word (`clickWord`) and near its top. People see no such gap: the cursor was measured against the drawn letters from 100% to 200%.
- Playwright's recordings copy the 25 MB engine at each load and slow the tests several times over. They are off. A failed test leaves a picture.
- A view skips the access rules of the table under it. `app.own_test` is safe only because of the line in it that asks for the company, so a change there needs the tests in `tests/database/company-tests.test.ts`.
- The filter in `tests/browser/access.test.ts` tries every form for writing a test as a company too. A new form there is picked up by its address, and the count of forms has to go up.

- The browser tests have five workers on the laptop and two on GitHub. A click on something that isn't there fails after 20 seconds.

## 5. Not done

- `SPEC.md` gives "House AI, then by hand" as an example of a route. Nothing records going back to working by hand. Chunk 7 has to work it out, for instance from changes made after the last instruction, or ask the owner.
- An answer whose page was closed is settled only when someone opens the attempt. Chunk 7 and the timed job in chunk 8 must call `app.settle`.
- No emails about extra time (chunk 8).
- The admin can't reopen an attempt.
- Chunk 8 has to delete the files under `attempt/<id>/` along with the rest.
- `npm run check:live` doesn't cover the chat. The owner has tried the real AI there by hand. One of its answers used 4,393 tokens for two small edits. An answer can be 16,000 tokens since chunk 6b, but at the speed measured on 30 December 2026 the 60 seconds run out at about 12,000.
- The admin can't change the model that a test was first sat with. If Fireworks withdraws it, that needs a tool or a line of SQL.
- The rule in `next.config.ts` lets every page connect to the four AI companies, not only the test. Chunk 9a should look at a stricter rule for scripts too, because it now allows the small ones inside pages.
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
- Nobody has checked whether another company uses a logo too close to the caret.
- When Claude stood in for the AI, three things in the instructions were unclear: what to do when the agreed plan has a wrong clause number, how closely a test may follow the figures in a company's document, and what the model answer should contain. The first is our wording in `lib/ai.ts`. The other two belong in the private skill, so ask the owner.
- The real AI hasn't been tried for writing tests. Asking for a fixed shape switches the model's reasoning off, which may make the traps weaker. `BUILD-NOTES.md` says what to try then.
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
- `/outbox` keeps names and email addresses. Deletion in chunk 8 has to clear them too.
- `npm run jobs` comes in chunk 8.
- `.claude/settings.json` stops Claude Code reading `.env.local`. Its owner may keep a real key there, so never open it another way, such as from a script.

## 6. Start here

The owner agreed on 29 December 2026 to bring `SPEC.md`, `BUILD-NOTES.md` and the private instructions for writing tests into line with redlines only. That is done, so follow them as they stand.

On the same day he decided that nobody marks on the site. AI explains how a candidate approached the work, the company gets the whole answer with the candidate's name, and decides elsewhere. The pages say so already. Chunk 7 builds it, and takes out the tables and the `marked` stage.

**First, finish chunk 7.** Read "The AI's account" in `BUILD-NOTES.md` and "The result" in `SPEC.md`, then compare the branch with `main`.

What is there:

- `db/008-the-result.sql` takes out the marks, opens an answer to the company as soon as it is in, and adds `app.account` and the functions for the result.
- `lib/how-they-worked.ts` has the lines about how someone worked. `lib/account.ts` has the shape of the AI's account and the rules that each one is checked against. `lib/result.ts` puts a result together. `describe` in `lib/ai.ts` asks the AI.
- `app/company/results/[id]/` is the page, the Word download and the request for the account. `app/candidate/[id]/opened/` records the first opening of each file.
- A role now has up to three lines that come first on every result, picked when it is added.
- The private instructions are in `.claude/skills/explain-an-answer/`, on the owner's laptop only. They are a first outline, so ask him to read them. Never commit or quote them.

What has been checked, on 30 December 2026: types, who may import what, and all 323 unit and database tests pass. **No browser test has been run on this branch, nobody has opened the result in a browser, nobody has checked that it prints on one page, and the real AI hasn't been asked for an account.**

What is left:

1. Database tests: the result and the account with `AI=prepared`; an answer that gives the AI orders; an account that breaks a rule, turned away and asked for again; the 30 requests a day; two people opening a result at once; a closed page settled; each file recorded once; the candidate's name and number not sent.
2. Browser tests: the company sees the result as soon as the candidate hands in; the picked lines come first; accessibility; one page as a PDF with the longest account allowed. `unpdf` is installed and can count the pages.
3. Add the account to `tests/unit/instructions.test.ts`, and check that the tests for leaks cover it.
4. `prepared` in `AccountNow` (`lib/result.ts`) isn't shown anywhere. Use it or take it out.
5. Line 12 of `.claude/claude-security-guidance.md` still speaks of marking.
6. Look again at whether a release of the editor has the fix for its save fault (section 4).
7. Four faults that an automated security review found on 30 December 2026. Each was confirmed with a made-up contract or in the code. All need a request made by hand, not our page, but a candidate can make one. Fix each with a test:
   - **The Word download passes on whatever is in the saved file.** A link to an outside template survives `readContract` and `hideTyping`, and Word may fetch it on the company's computer. Build the download from a new file by `writeContract`, and copy in only the words and the tracked changes.
   - **Wording changed without tracking isn't shown.** With "30 days" changed to "90 days" in the file itself, the result shows no change at all, and the AI isn't told either. Compare `originalParagraphs` with the contract that was given out, and show the rest as changes too. The "Word route" in `BUILD-NOTES.md` has the method.
   - **One bad entry in the list of changes breaks the result.** `[null]` passes the save route, and `howTheyWorked` then throws, so the company can't open the page. Refuse it on saving, and make the reader put up with it.
   - **Nothing limits what `toDescribe` sends to the AI.** `askHouse` has `longestContract`, and the account needs the same, with a limit for the instructions and edits too. Check it before the request is counted.
8. Then the steps for finishing a chunk in `CLAUDE.md`, with the subagent's comparison, `DECISIONS.md` and `TODO.md`.
9. At the end the owner stops the site, adds 008 to his database and loads the instructions: `psql postgres://site:site@localhost:5432/site -1 -f db/008-the-result.sql`, then `npm run skill`.

Choices made so far, which still have to go into `DECISIONS.md` and be told to the owner:

- One state, `done`, serves for both `done` and `answered` in `BUILD-NOTES.md`, since both start at the same moment.
- The result shows the contract as ordinary web text with additions and deletions, not in the editor, so that it works on a phone. The Word file can be downloaded.
- The AI is asked for the account when a company first opens the result, once at a time. The account is kept. Each request counts towards the company's 30 a day, and an account that breaks a rule is asked for once more.
- The AI also gets the email and the files, because it has to say whether the answer uses them. The candidate's name and address are taken out, and the number isn't sent.
- "Then by hand" is worked out from typing dated after the last instruction.
- Choosing an own key and not using it is never shown. Choosing the site's AI and never asking it reads "By hand, after choosing the site's AI".
- The lines to show first are picked when the role is added.
- Files opened during the twist are recorded too.
- `app.ai_score` stays, because `SPEC.md` still has it.

The owner has been told that an account should cost about half a US cent, or 1 to 2 cents if the AI thinks for long or is asked twice. That is an estimate, so measure it with the first real one.

**When the owner has keys for the other companies,** he can bring their models back.

1. He runs `node scripts/try-models.ts` once for each company that he has a key for. It prints "passed" or "FAILED" for each model, and the clauses as they would then read. He is a lawyer, so ask what he thinks of the wording too.
2. Move the models that passed from `untried` to `models` in `lib/own-ai.ts`. The tests read the list.
3. He makes one edit in a real test with a key from each company. That is the only proof that a real browser can do it. On 30 December 2026 all four said that a web page may call them, but nobody has made a real call from the page yet.
4. He agrees the list and the words on the rules page and the brief.

On that day he had keys for OpenRouter and Fireworks, expected credit from Anthropic, and still had to sort out OpenAI. If one stays without a key, ask whether to leave that company out for now. Mistral Large 4 is on the list for OpenRouter, so he can compare it without a key from Mistral.

**The real AI in the chat** works, on the owner's own settings, so each instruction on his site costs a little.

**DeepSeek and Kimi side by side.** Done on 30 December 2026, with one made-up contract, four instructions and three attempts at each. The page with the redlines is private to the owner. The scripts and answers are in `.data/compare` on his laptop: `run.ts` asks, `show.py` joins the rounds and `build.py` makes the page.

- Both did the work. No answer failed, and the site could place every edit. Both fixed the same clauses each time and left the rest alone.
- DeepSeek took 1 to 29 seconds and its wording varied more. Kimi K3.2 Flash took 1 to 9 seconds. Once it struck out words that a clause needed. An instruction costs about 0.2 US cents with DeepSeek and 0.1 with Kimi.
- DeepSeek thinks at length before it answers, although `BUILD-NOTES.md` says that asking for a fixed shape switches that off. It used up to 6,188 tokens for edits that came to about 350. `suggest` allowed 8,000 then and allows 16,000 now, which the owner agreed to. `BUILD-NOTES.md` still says the other thing about thinking, and only he can agree to change it.
- **Mistral Large 4 hasn't been compared.** It isn't on Fireworks. `scripts/try-models.ts` tries it with an OpenRouter key.
- Kimi K3.2 Flash has no US-only version, so the comparison used `https://api.fireworks.ai/inference/v1/chat/completions`. It can't become the house AI unless Fireworks offers it in the US or the owner changes that rule. Kimi K3.1 Pro does have a US version, `accounts/fireworks/routers/kimi-k3p1-pro-us`.
- To run it again, put `node --env-file=.env.local` in front of the script. It never prints the key.

**Finishing chunk 4b.**

1. **`AI=live` is set** in the owner's `.env.local`, since 30 December 2026. Never open that file. The site says which setting is missing.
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
