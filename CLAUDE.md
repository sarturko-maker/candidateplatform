<!-- For the owner: keep this short. Add a line when Claude gets the same thing wrong twice, and delete lines that no longer earn their place. Claude doesn't see this comment. -->

# Contract test site

Employers use this site to see how contracts lawyers work. A candidate redlines a one-page contract against a clock. AI then explains how they approached the work, and the employer reads the whole answer and decides. Nobody marks on the site.

- `SPEC.md` says what to build and why.
- `BUILD-NOTES.md` says how: the chunks of work in order, the connector files, tested code, GitHub and the tests.
- `HANDOVER.md` is what one session leaves for the next. `DECISIONS.md` lists choices that the spec and build notes left open. Create both in chunk 1.

## How we work

- The owner is a lawyer, not a programmer. He judges the work by using the site, not by reading code. Explain things in plain English and give him exact commands to paste.
- "Go" means: he accepts the last chunk, so merge its pull request if there is one. Then do the next chunk in `BUILD-NOTES.md`, and only that chunk.
- Start every session by reading `HANDOVER.md`, running `npm run check`, and reading the parts of `SPEC.md` and `BUILD-NOTES.md` that the chunk needs. For chunk 1, read both in full.
- Where the spec is silent, take the simplest option, write it in `DECISIONS.md` and carry on. Stop and ask first if the choice would cost money, can't be undone, or changes what candidates or companies are told.
- Build nothing that the spec leaves out. If the spec looks wrong or can't work as written, say so. Don't work round it quietly, and don't edit `SPEC.md` or `BUILD-NOTES.md` unless the owner agrees.
- Until the owner agrees to start chunk 10, don't install, sign up for or call Supabase, Resend or Vercel.

To finish a chunk:

1. Get `npm run check` to pass, with the tests that `BUILD-NOTES.md` lists for this chunk, and confirm its "Done when" by using the site in a browser.
2. After chunks 3, 5, 6 and 7, have a subagent compare the changed files with `SPEC.md` and `BUILD-NOTES.md`. Ask it to report only gaps that affect correctness and to skip style. Fix what it finds.
3. Rewrite `HANDOVER.md` under the headings in `BUILD-NOTES.md`. Write it for someone who has seen nothing of this session.
4. Push the branch, open the pull request and wait for GitHub's checks to pass. The chunk isn't finished until they do.
5. Stop. Tell the owner what to open, what to click and what he should see. Show the output of the checks and list any new decisions. Remind him to type `/clear` before the next "go".

If the conversation is compacted partway through a chunk, reread `HANDOVER.md` and the chunk's row before carrying on.

## Commands

Chunk 1 creates the `npm run` commands, except `npm run jobs`, which comes in chunk 8.

- `npm run dev` starts the site at http://localhost:3000
- `npm run check` runs every check, the same ones as on GitHub
- `npx vitest run <file>` runs one test file
- `npx playwright test <file>` runs one browser test file
- `npm run reset` wipes the local database and refills it with made-up data
- `npm run jobs` runs the timed jobs once

## The repository is public

- Never commit `SPEC.md`, `BUILD-NOTES.md`, a key, a real person, company or contract, or any test that will be sold. Both files are in `.gitignore`. Keep them there.
- `HANDOVER.md`, `DECISIONS.md`, pull requests and commit messages are public too. Don't say in them how many traps a test has, how answers are marked or how a leaked copy is traced.

## Easy to get wrong

- Nothing about traps, decoys, the marking guide or the model answer may reach a candidate's browser. That includes props passed to client components, page source and error messages.
- Use `asPerson` for everything a signed-in person does. `asSystem` skips the database's access rules, so keep it to sign-in, timed jobs and the admin's tools.
- Only the connector files listed in `BUILD-NOTES.md` may import an outside service's package or write to disk.
- Take every deadline from the database's clock. Keep nothing in server memory between requests and start no background timers. Code that breaks this rule works on the laptop and fails on Vercel.
- A candidate's own API key stays in one variable in their browser. It never goes to our server, storage, a web address, a log or an error report.
- Sign the AI's edits with the candidate's number, or the editor brings back words that the candidate crossed out. What the AI tells an employer about a candidate has no score, no count of problems found and no yes or no.
- `db/local-only.sql` is for the laptop only. Once a numbered SQL file has run on Supabase, don't edit it. Add a new one.

## Packages

- Next.js, BetterOffice and Adeu are probably newer than your training data. Before using a part of them that is new to this project, look it up in `node_modules/next/dist/docs/`, or in the README and types inside `node_modules/@betteroffice/docx-react` and `node_modules/@adeu/core`.
- Search those folders for the name you need. Don't read whole type files: BetterOffice's come to about 300,000 tokens.
- Install the exact versions listed in `BUILD-NOTES.md`. Ask before upgrading one, or adding one that isn't listed. Type packages (`@types/...`) and the small packages that shadcn/ui parts bring with them are fine.
- `next dev` writes `AGENTS.md` and puts it back if it is deleted. Commit it, but ignore its upgrade reminders.

## Words and look

- Follow "Look and feel" in `BUILD-NOTES.md` for every screen. Use a shadcn/ui part before making one.
- Write in plain British English.
- Before and during the test, candidates never see the words "trap" or "decoy". They are told only that some clauses need changing and some don't.
- The site has no final name yet. Keep the name in one place in the code.
