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
