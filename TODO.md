# To do

What the owner has asked for that isn't built yet, in order. Tick a line when it is done. `HANDOVER.md` says where to start, and its section 5 has the smaller technical points.

## Open now

As of 30 December 2026.

For the owner:

- [ ] **Try the models with real keys,** to bring back Anthropic, OpenAI and OpenRouter: `node scripts/try-models.ts`, once for each company. Until then candidates are offered only Kimi K3.2 Flash on Fireworks. He has OpenRouter and Fireworks, expects Anthropic credit, and will sort out OpenAI. He types them in himself.
- [ ] **Agree the list of models and the words** on the rules page and the brief.
- [ ] **Compare Mistral Large 4,** if he still wants to. It is on the list for OpenRouter, so it needs no key from Mistral.
- [ ] **Try the real AI for writing a test,** and then say how to refine the skill.
- [ ] **Supply the privacy policy,** before a real company or candidate uses the site.
- [ ] **Create the email address** for "Contact us".
- [ ] **Decide whether to count visitors.** See "Later".
- [ ] **Check two settings at Fireworks:** the one that blocks storage and the one that keeps work in the US. Turn the second on only after chunk 6b, because it would refuse any model there that has no US-only version.
- [ ] **Check that malware alerts are on** in GitHub, under Settings, then Advanced Security. Dependabot's alerts are on. Its automatic upgrades are off, because the owner wants to be asked first.

For Claude:

- [x] **DeepSeek and Kimi K3.2 Flash side by side,** on one made-up contract with the same instructions. Done on 30 December 2026. Both can do the work, and `HANDOVER.md` section 6 has what was found. Mistral Large 4 can be tried through OpenRouter.
- [ ] **Chunk 6b, candidates' own keys.** Built on 30 December 2026 for Anthropic, OpenAI, OpenRouter and Fireworks. Only Kimi K3.2 Flash on Fireworks is offered until the others have been tried with real keys.
- [ ] **Smeared letters** in the contract at some sizes. `HANDOVER.md` has what is known.
- [ ] **Going back to working by hand** isn't recorded. Chunk 7 has to settle how the result shows it.
- [ ] **Refuse the sixth candidate** in a company's trial (chunk 8).
- [ ] **Check the logo** against other companies' before launch.

## Next: writing a test, led by AI

Settled by the owner on 28 December 2026.

- [x] **Agree the new wording** of `SPEC.md` and `BUILD-NOTES.md`. Agreed and changed on 28 December 2026.
- [x] **AI is the main way in.** Someone describes the test, drops in documents, or both. The AI shows a short plan, then drafts the whole test.
- [x] **Companies write their own tests.** They sign in and do it themselves. The admin can also write one for a company.
- [x] **The form is easier.** A draft always saves. A clause needs no heading. Help appears beside the box it is about, with an example.
- [x] **The form is an option,** beside the AI way in on "Write a test".
- [x] **PDFs are a must**, along with Word files and pasted text. Word files can be read with Adeu, which the site already has. For PDFs, add `unpdf` 3.1.0, which the owner agreed to. On 28 December 2026 three readers were tried on the ten sample contracts in the LQ.AI repository: `unpdf` 3.1.0, PyMuPDF 2.3 and PDFium. All three got every word. `unpdf` has an MIT licence and runs in the site as it is. PyMuPDF has an AGPL licence, and the versions of it and PDFium that were tried need Python. Columns come out in the right order, and tables row by row.
- [x] **Keep no company documents.** Read them, draft from them, and throw them away: not in the database, the file store, a log or an error report. The AI writes made-up documents of its own, and a real one never goes into a test. Test this the way the leak tests work, with marker words in the documents.
- [ ] **Refine the skill** with the owner. He will say how.

To check with the owner on the way:

- [x] A company's own test is seen only by that company and the admin. This was suggested to him, and he hasn't objected.
- [x] What a company is told beside the upload box. Settled, and in `BUILD-NOTES.md`. The owner still has to supply the privacy policy that it points to.
- [x] A scanned PDF is a picture with no words to read. It is turned away with a clear message.
- [ ] Link the privacy policy beside the upload box, once the owner has supplied it.

## A company's first steps

What the owner asked for on 28 December 2026. Agreed, and built in chunks 4c and 4d. `SPEC.md` and `BUILD-NOTES.md` have the details.

- [x] **A company creates its own account.** Today only the admin can add one.
- [x] **A simple home page** after signing in, with two choices: create a test, or use a template. shadcn/ui throughout.
- [x] **Templates,** which the owner designs himself. A company says what should be different and AI changes its own copy.
- [x] **Demo templates** for everyone else. They are different tests from the ones that companies use.
- [x] **No payment at first.** Nothing waits for one.
- [x] **As few forms as possible.** AI makes the changes. Editing by hand stays, behind a quiet link.
- [x] **Black, white and grey only.** This replaces the dark blue in the build notes.
- [ ] **The logo:** the caret, the mark people make by hand to add words. The owner chose it on 28 December 2026. Check first that nobody else uses something too close.
- [x] **Show a template before anyone can use it.** `SPEC.md` lets only the admin and the company that wrote a test see it, so that has to change. Only companies can open templates. The admin approves each company first.
- [x] **Say "They can take the test until…", not "closing date".** The test's last day and the day the job closes can differ.
- [ ] **Several people on one company's account.** The Team page already adds and removes colleagues. The owner is happy for the rest of this to come later.

- [ ] **A trial of five candidates.** Counted and shown. Chunk 8 has to refuse the sixth.
- [ ] **"Contact us"** is there, and waits for the owner to create its email address.

## Later

- [ ] **Count visitors once the site is live.** The owner asked on 28 December 2026 how he would see who visits without signing up. Nothing does it today. Suggested: Vercel's own counter, and daily totals of our own on the admin's page, from the home page to the first invitation. Never on the pages where candidates take a test. For him to decide.
- [x] Chunk 5, sitting a test by hand. Built on 28 December 2026, and waiting for the owner to try it.
- [x] Chunk 6, the AI chat beside the contract. Built on 30 December 2026, with a chat that can be made wider and a contract that is locked while the AI thinks. Accepted on 30 December 2026.
- [ ] Let a company choose to have its documents saved, if companies ask for it.
