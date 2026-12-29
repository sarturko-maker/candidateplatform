import type { Metadata } from 'next';
import { SignedInPage } from '@/components/signed-in-page';
import { myTests, type Tile } from '@/lib/attempt';
import { showDay } from '@/lib/forms';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';

export const metadata: Metadata = { title: `Your tests – ${siteName}` };

function stands({ state, closed, waiting, company }: Tile) {
  if (state === 'running' || state === 'twist') return 'Started, and the clock is running';
  if (state === 'done' || state === 'marked') return 'Done';
  if (closed) return 'Closed';
  return waiting ? `Waiting for ${company} to answer you` : 'Not started';
}

export default async function CandidateHome() {
  const me = await signedIn('candidate');
  const tests = await myTests(me);
  return (
    <SignedInPage me={me} title="Your tests">
      <p className="mt-4 text-lg text-muted-foreground">Employers ask you to work on a short contract here, so that they can see how you do it.</p>
      {tests.length ? (
        <ul className="mt-10 grid gap-5 sm:grid-cols-2">
          {tests.map((test) => (
            <li key={test.id}>
              {/* Not a <Link>. A test opens as a page of its own, so that the browser asks before the
                  Back button leaves work that isn't saved yet. The same goes for every link inside it. */}
              <a href={`/candidate/${test.id}`} className="block h-full rounded-3xl border border-transparent bg-muted p-7 hover:border-input">
                <h2 className="text-xl font-semibold tracking-tight">{test.jobTitle}</h2>
                <p className="mt-1">{test.company}</p>
                <p className="mt-6 text-sm">{Math.ceil(test.minutes)} minutes, in one go</p>
                <p className="mt-1 text-sm">Take it by {showDay(test.closesOn)}</p>
                <p className="mt-6 text-sm font-medium">{stands(test)}</p>
              </a>
            </li>
          ))}
        </ul>
      ) : <p className="mt-10">You have no tests at the moment. When an employer invites you, the test will be here.</p>}
    </SignedInPage>
  );
}
