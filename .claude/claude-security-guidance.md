# Security guidance for this project

This file is public. Don't add how tests are designed or marked, or how the site protects a test.

- Every page, file link, save and timed job checks on the server that this person may do this. A form action can be called without opening its page, so it checks for itself. Start with `signedIn()` in `lib/people.ts`, or `asAdmin()` in `lib/admin.ts`.
- Nothing about traps, decoys, the marking guide or the model answer may reach a candidate's browser. That includes props passed to client components, page source and error messages.
- What a candidate gets of a test comes only from `lib/candidate-copy.ts`. Read a test with its list of columns, and send what `copyFor` gives back.
- Use `asPerson` for everything a signed-in person does. `asSystem` skips the database's access rules, so keep it to sign-in, email, timed jobs and the admin's tools.
- Only the connector files listed in `scripts/boundaries.ts` may import an outside service's package or write to disk.
- Take every deadline from the database's clock. Keep nothing in server memory between requests and start no background timers.
- A candidate's own API key stays in one variable in their browser. It never goes to our server, storage, a web address, a log or an error report.
- Until marking is finished, nothing the marker sees may show how the candidate worked or which edits were the AI's.
- `db/local-only.sql` is for the laptop only. Once a numbered SQL file has run on Supabase, add a new one instead of editing it.
- Send a sign-in link only to the address in the database, and build it from `SITE_URL`, never from the request.
