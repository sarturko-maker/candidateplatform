# Decisions

Choices that the spec and build notes left open.

## Chunk 1

1. **Working name.** The site calls itself "Contract test" until it has a final name. Change it in `lib/site.ts`.
2. **Home page.** One line on what the site does, and a "How it works" button that opens a page with four steps.
3. **Font.** Geist, from its own package. It is served from our own address.
4. **Company people.** Someone on a company's team belongs to one company. Candidates and the admin belong to none.
5. **Reading only.** For now a signed-in person can read their own company and team, and change nothing. Chunk 3 adds what they may change.
6. **Two local databases.** `site` is for trying things out and `site_test` is for the checks.
7. **Wiping is local only.** The reset refuses to touch a database on another computer.
8. **Lost connections.** `lib/db.ts` has three lines more than the build notes give, so that losing an idle database connection is logged and doesn't stop the site.
9. **Commit address.** Commits use GitHub's private "noreply" address, because the repository is public.

## Chunk 2

1. **Editor version.** We stay on BetterOffice 0.7.1. The fix for its save fault isn't in any release yet.
2. **A page for trying the editor.** It is at `/editor`, and no page links to it. Each contract gets its own long random address. There is no sign-in, so anyone who has that address can open it. Chunk 5 replaces it.
3. **Clause numbers are typed out.** Word's automatic numbers would change when a clause is deleted, and then "see clause 7" would point to the wrong one.
4. **Contract style.** A4, Arial 10 point.
5. **Candidate's number.** Changes are signed with the number alone, such as "1042". Anything longer is cut short on the editor's cards.
6. **File links.** A link to a file works for five minutes and goes through our own site, never straight to the store.
7. **Largest file.** A saved contract can be up to 1 MB, the limit that the build notes set for uploads.
8. **Compression.** The site no longer compresses what it sends. On the laptop it slowed the editor by over a second, and Vercel does it anyway.
9. **Licences.** The editor's licence files, and those of the fonts and other parts inside it, are at `/licences/betteroffice/` on the site.
10. **Failed tests** leave a picture rather than a full recording, which made the tests several times slower.

## Chunk 3

1. **Sign-in links** work once, for one hour. A sign-in lasts a week on that browser, or until the person signs out.
2. **What strangers learn.** The sign-in page says the same thing whether or not an address has an account.
3. **One address, one account.** Nobody can be on two companies' teams, or on a team and a candidate, with the same email address. A company that tries to add an address already in use is told only that we can't add it.
4. **Teams.** Everyone on a team can do the same things. They can add and remove colleagues but not remove themselves. The admin can add or remove anyone on a team.
5. **No email to new team members.** The page asks the company to tell them. Signing in needs nothing more.
6. **Who adds companies.** Until chunk 4c only the admin could, with a billing contact and the first person on the team.
7. **Orders** are typed in by the admin: date, number of roles, amount, reference, and whether it is paid. They don't stop a company from adding more roles than it ordered, but the admin sees both numbers.
8. **Roles.** A role needs a job title, a test and a closing date of today or later. Results are deleted 12 months after closing unless the company picks an earlier date.
9. **Choosing a test.** A company sees a test's title and nothing else about it.
10. **While marking.** The database's own rules keep back whatever a marker shouldn't see yet, so a mistake on a page can't show it.
11. **Files.** A link to a file also checks who is opening it, so it is no use to another company.
12. **The wrong page.** Someone who opens a page that isn't theirs is told that we can't find it.
13. **A new setting, `SITE_URL`,** holds the site's own address for links in emails.
14. **Browsers.** Firefox and Safari's engine must pass before anything is merged. The longest editor test may take three minutes, because Safari's engine is slow on GitHub's computers.
15. **This computer only.** On the laptop the site answers only the laptop itself, not other devices on the same network. `/outbox` opens only when the site and its database are both on the same computer.

## Chunk 4

1. **Draft, live, retired.** A new test is a draft, which companies can't see. Only a draft can be changed, so that everyone who sits a test gets the same one.
2. **Going live.** The page lists what is still missing. The button appears once nothing is.
3. **Changing one's mind.** A live or retired test can go back to a draft until a company chooses it for a role. After that its wording stays as it is. A retired test can be made live again.
4. **Retiring** stops companies choosing a test for a new role. Roles that already use it keep it.
5. **Who the candidate acts for** is a line of its own on each test, because the candidate sees it before the clock starts and the files only afterwards.
6. **Files.** Each test has the same three: client profile, policy and playbook. They are plain text.
7. **Clauses** are typed in one box, one on each line. The site numbers them.
8. **The other side's name** is written as `{other side}` in the text, and the admin types a list of names. The names can be changed at any time. Each is used once.
9. **Scores.** The guide to the reply and the guide to the twist have one line for each score, so each test sets its own scale.
10. **Preview.** It shows the last save, in the same two stages as a candidate gets it, and says if the contract runs past one page. It uses up no names.
11. **Forms wait for the page.** Their boxes and buttons work only once the page has finished starting up, so that no early typing is lost. They need JavaScript, as the editor does.
12. **The made-up test** in the sample data is for trying the site. It isn't built the way a real one is.

## Chunk 4, second part: an easier form

1. **A draft always saves,** whatever is in it. Only going live needs everything to be there and right.
2. **Notes and examples.** What needs another look is shown beside its box, with how to put it right. Most boxes also have an example to unfold. The examples are made up and public.
3. **The to-do list is made of links.** Each one opens the page with the box it is about.
4. **Clauses without headings** are fine. Up to five words and a full stop at the start of a clause count as its heading, which the contract shows in bold.
5. **No title yet.** A test without one is called "Untitled test" and can't go live until it has one.
6. **Names.** The site saves every name that it can, and says which ones it left out and why.
7. **Reading PDFs.** `unpdf`, version 3.1.0, chosen by the owner after it read ten sample contracts without missing a word. Chunk 4b adds it.

## Chunk 4b: AI drafts a test

1. **Three steps.** Say what you want, agree a short plan, then get the whole draft, which opens in the preview. Going back a step loses nothing.
2. **No questions from the AI.** It chooses whatever it wasn't told and lists its choices with the plan, where they can be changed in words.
3. **"What should change?"** sits beside the preview of a draft. The AI changes that and whatever depends on it, and the page says which parts changed.
4. **By hand** is folded away at the foot of "Write a test". "Edit by hand" in the preview opens the ordinary boxes.
5. **Documents** can be PDF or Word (.docx), up to 10 files and 4 MB together, and 100 pages for a PDF. Pasting the words in works too. Scans, old .doc files and files with a password are turned away, with what to do instead.
6. **Nothing copied.** The site compares each draft with the documents. If 12 words in a row, a company's name or an email address is the same, the AI has to say it another way. If it still copies, the draft is thrown away.
7. **One more go.** If a draft has a slip that the site can spot, the AI gets one chance to put it right. A draft that still has one is saved, and its page says what to do.
8. **Nobody's work is overwritten.** If someone changes a test while the AI is working on it, the AI's answer isn't saved.
9. **What the AI was least sure of** is kept with the draft and shown on the test's page until it goes live.
10. **Time.** The site waits two minutes for one answer from the AI.
11. **Prepared answers.** With `AI=prepared` the page says that the AI is switched off and gives the same made-up test every time.
12. **`npm run skill`** loads the AI's private instructions into the database. `npm run reset` does it too.
13. **`npm run check:live`** tries the real AI once and says what is wrong with its answers. It costs a little, so nothing runs it by itself.

## Chunk 4c: a company's first steps

1. **One box to start.** The home page asks for a work email. Someone who has an account already gets a link to sign in, and the page says the same either way.
2. **Any address will do.** The site doesn't turn away personal ones, because the admin sees each address before approving.
3. **Nothing is kept early.** The account is made only once the link is used and a name and company are given. An unused address is deleted after a day.
4. **Approval** opens the templates and lets a company add colleagues. The owner agreed to both on 28 December 2026. Everything else in the trial works straight away.
5. **The trial** is five people, and the admin can change the number for any company. It counts everyone ever invited.
6. **Looking through a test.** Templates and demos open in four tabs of plain text, not in the editor, so they are quick and work on a phone. They show a made-up name for the other side.
7. **A demo** needs no names, because nobody sits it.
8. **Only a draft** can change between a template and a demo.
9. **"Contact us"** opens an email. The address is also written out, for anyone without an email program.
10. **Colours.** Black, white and grey. Buttons and boxes are a little taller than before.

## Chunk 4d: companies write tests

1. **One set of pages.** The admin and companies write tests on the same pages, at `/tests`. The admin sees every test there, and a company sees only its own.
2. **Approving.** A company presses "Approve this test", which does what "Make it live" does for the admin. Until then nobody can use it. It can go back to a draft until one of the company's roles uses it.
3. **AI first.** On a company's test, the preview with its "What should change?" box comes first, and "Edit by hand" last. The names for the other side are folded away.
4. **Changing a template.** The company says what should be different and gets a list of what the AI will change. Typing anything else means asking for the list again. The copy is made only once the AI has written it, so a failure leaves nothing behind.
5. **A template's guide** is on the template's own page, once one of the company's roles uses it. It stays there after we retire the template.
6. **Names on a copy.** The site leaves out any name that the template or another copy has, and says so when someone types one in.
7. **What counts as an AI request.** Each press that reaches the AI is one: a plan, a change to the plan, a whole test, a list of changes, a copy or a change. It counts whether or not it works. If the site sends a draft back once to be put right, that isn't another one. The day ends at midnight in London.
8. **The limit is for the whole company,** not for each person on its team. The admin has none.
9. **A test for one company.** The admin picks the company under "Who can open it", while the test is a draft. It then stays with that company, so that its words can't reach another one.
10. **Choosing a test for a role.** The list has the company's own tests first, then the templates.
11. **The AI's private instructions.** An answer that repeats 12 words in a row from them is thrown away, whoever asked.
12. **A daily AI limit for the whole site,** on top of each company's own. The owner agreed to it on 28 December 2026. It is built in chunk 9a, before the site goes live.

## Chunk 5: sitting a test by hand

1. **The twist's five minutes** start when the main part is handed in, or at its deadline if that comes first. Closing the page doesn't stop either clock.
2. **Extra time** is none, 25%, 50% or 100%, and lengthens both parts. The company answers a request once, so that a clock never changes afterwards. The test stays shut until then.
3. **The last day** ends at midnight in London. Someone who has begun by then can finish.
4. **Two windows.** The one that saved last carries on. The other is told, and can't write over newer work.
5. **Changing one's mind.** Before the clock starts, a new choice of how to work replaces the last one. After that it is recorded as a switch.
6. **Counting words.** A word is anything between spaces with a letter or a number in it. Changes that touch each other count as one change.
7. **A saved contract** can be up to 1 MB, and up to 10 MB once unpacked. Anything else is refused.
8. **What a company can read** while someone is sitting a test: who was invited, how far they are and what they asked for. Not their times, or how they chose to work.
9. **The page for trying the editor** has gone. The practice page replaces it.
10. **By hand only, for now.** The two ways of working with AI are shown and say "not ready yet". Chunk 6 opens them.
11. **The Begin button** appears once the editor has loaded, and only in a window at least 1,024 pixels wide.
12. **Saving.** Five seconds after a change, and at once when the page is hidden. If the site can't be reached, the page says so and tries again every two seconds.
13. **"Hand in" asks once more** before it hands in, for both parts. At zero the page hands in by itself.
14. **Too many words** in a reply is pointed out, and can still be handed in.
15. **If the editor stops working,** the page offers to open the last save again. The clock keeps running.
16. **A request for another format** is answered with the same button as extra time. The company agrees the rest with the candidate by email.
17. **Practice** is on one made-up contract, the same for everyone, and only before the clock starts.
18. **Five browser tests at a time** on the laptop, not three. All the checks take about two minutes.
19. **Times of changes** are kept to the minute. The editor dates every letter typed, and we tell candidates that we don't record each key they press.
20. **A request nobody answered** by the last day can't be answered after it, because the test wouldn't open.
21. **At zero** the page asks the database whether the time is really up, so a computer with a wrong clock doesn't end a test early.
22. **A contract too big to save** doesn't hold up the reply, and the page asks for the last thing pasted in to be undone before handing in.
23. **Redlines only.** Candidates change the wording and can't add comments. Changes show in the contract itself, with no cards beside it. The owner decided this on 29 December 2026, to keep the test simple. A fuller test may bring comments back.
24. **Size of the contract.** It starts as large as fits, up to 125%. The + and − go from 50% to 200%, and the magnifying glass switches between the last size picked and the one that fits.
25. **"Undo this change"** puts back the original words where the cursor is. Ctrl+Z takes back the latest change.
26. **No marking on the site.** AI will explain to a company, in words, how a candidate approached the work. It gives no score. The company gets the whole answer too, with the candidate's name, and decides elsewhere. The owner decided this on 29 December 2026, and the pages say so. Chunk 7 builds it.
27. **Job descriptions.** A company will add one with each role, to help us learn what jobs people hire for. Chunk 8 builds it.

## Chunk 6: working with AI

1. **Each instruction stands alone.** The AI gets the contract as it now is, the email, the files that the candidate ticks and the instruction. It doesn't remember earlier ones, and the chat says so.
2. **The AI only edits.** It gives a list of changes and no advice. If it has none, the chat says that it can only change the wording.
3. **What became of each edit** is worked out on our server from the saved contract, each time the contract is saved. `BUILD-NOTES.md` has the browser do it when the candidate hands in, but then a page closed at the deadline would count nothing.
4. **Kept, changed or thrown out.** As in `BUILD-NOTES.md`, only the edit's own words count, and not a change beside or between them. An edit is kept if they are as the AI left them, thrown out if none are left, and otherwise changed. An edit that only takes out something added earlier leaves no mark, so it counts as kept.
5. **"Undo this change"** takes back a whole edit by the AI, even when it is several changes in the text. If the AI had replaced words that the candidate or an earlier edit had added, those words come back too. If there is no clear place for them, the page says which words to type again.
6. **A switch between ways of working** is recorded when someone asks another AI, not when they look at the chat.
7. **The chat** is open for those who chose an AI and folded away for those who work by hand. Its button is at the foot of the strip on the left, for everyone.
8. **Edits wait if the site can't be reached.** The chat then shows a "Put them in" button. Edits that never reached the candidate's page don't count as thrown out.
9. **The contract is locked while the AI thinks,** until its edits are in. The candidate can still read it and write the reply. Otherwise the AI and the candidate could each change a part of one clause, and it would say something that neither of them meant. The owner decided this on 30 December 2026, and `SPEC.md` and `BUILD-NOTES.md` now say so. "Stop waiting" opens the contract again, because an answer can take a minute, or two with a candidate's own key, and the clock is running. Edits that arrive after that, or after the connection dropped or the page was opened again, wait for "Put them in". Ctrl+Z doesn't reach back past the moment when edits went in.
10. **The same AI for everyone.** The first real instruction on a test fixes the model and our wording for that test. Prepared answers fix nothing.
11. **Own keys** work with Anthropic only. "Test the key" asks for the list of models, which is free. The candidate picks one, and we record its name. The key has to belong to one workspace, because Anthropic wants more details with a key for a whole organisation. The page says so if Anthropic refuses the key.
12. **The key's box** isn't a password box, because the browser would offer to keep what is typed there. It shows dots all the same. The key is gone after a reload or once the candidate presses "Hand in".
13. **Beginning without a key** is allowed, with a warning that the clock will be running.
14. **Waiting for an answer.** Our AI has 60 seconds and a candidate's own has 120. If the connection drops or the page is opened again while our AI is thinking, the page goes on looking for the answer, so the instruction isn't wasted.
15. **A hundred instructions** is the most that we record for one candidate, whichever AI they use.
16. **Connections.** Every page of the site can reach only our own address and Anthropic's, and loads no script from anywhere else.
17. **An instruction to a candidate's own AI** is recorded before it is sent. If the page closes before the answer, the record shows an instruction with no answer.
18. **Going back to working by hand** isn't recorded, because nothing marks the moment. The record shows when each AI was last asked.
19. **A very long contract** isn't sent to our AI. The limit is 50,000 letters, about ten times a one-page contract, because we pay for what is sent. The page tells the candidate, and it uses up no instruction.
20. **Width of the chat.** It starts at 300 pixels, and the line beside it can be dragged or moved with the arrow keys, up to half of what it shares with the contract. The contract shrinks to fit. A size picked with + or − stays, unless the page would no longer fit. The width isn't remembered after a reload. This uses shadcn/ui's resizable part, which brings the package `react-resizable-panels` 4.28.2.

## Chunk 6b: candidates' own keys

1. **Choosing the company.** The candidate first says which company the key is from, and the box and its button appear then. Picking another company empties the box. This replaces point 11 of chunk 6, where only Anthropic's keys worked.
2. **A key for the wrong company** isn't sent anywhere, as far as its first letters show. Anthropic's start with `sk-ant-`, OpenRouter's with `sk-or-` and OpenAI's with `sk-`. Fireworks doesn't say how its keys start, so that box turns away only what we know belongs to another company. Some others, such as DeepSeek, use `sk-` too. We can't tell those from OpenAI's, so one goes to OpenAI if the candidate says that it is from there. Admin keys are turned away too.
3. **Testing a key** asks the company something free. Anthropic and OpenAI answer with the models that the key can use, and only those on our list are offered. OpenRouter says whether the key has anything left to spend. Neither it nor Fireworks says for certain which models a key can use, so all of ours are offered, and one that the key can't use gives a clear message when it is asked.
4. **The list of models** is in one file, `lib/own-ai.ts`. The pages, the rule on connections and our server all read it. Our server refuses to record any other model.
5. **What passing means.** `scripts/try-models.ts` asks each model for three things on a made-up contract: one change, a check against a policy that also tries to give the AI orders, and a question that needs no change. A model passes if it changes the right clauses and nothing else.
6. **OpenRouter** passes a question on to whoever runs the model. We ask it to use only those that say they don't collect what they are sent.
7. **OpenAI** is asked not to store the question or the answer.
8. **Connections.** Every page can reach our own address and those of the four companies, and nothing else. This replaces point 16 of chunk 6.
9. **What candidates are told.** The rules page lists the companies and models under "If you use your own AI key", and says that nobody needs one. The brief lists them again for those who chose to use a key.
10. **Changing the model or the key** after pressing "Ask the AI" counts for the next instruction. If the key is forgotten or replaced before the question has gone out, it doesn't go.
11. **Longer answers from our AI.** An answer in the chat can now be 16,000 tokens long, not 8,000, because the thinking before it counts too. The owner agreed on 30 December 2026. The limit of 60 seconds stays.
12. **Only what has been tried is offered.** The other models wait in a list of their own in `lib/own-ai.ts`, called `untried`. Candidates don't see them, our server refuses them, and a page can't connect to a company that has none on the first list. On 30 December 2026 that left Kimi K3.2 Flash on Fireworks. The code for all four companies stays, and is still tested. A model that passes `scripts/try-models.ts` moves from one list to the other, and its company comes back with it.
