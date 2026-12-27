# Decisions

Choices that the spec and build notes left open.

## Chunk 1

1. **Working name.** The site calls itself "Contract test" until it has a final name. Change it in `lib/site.ts`.
2. **Home page.** One line on what the site does, and a "How it works" button that opens a page with four steps.
3. **Font.** Geist, which comes with shadcn/ui. It is served from our own address.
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
