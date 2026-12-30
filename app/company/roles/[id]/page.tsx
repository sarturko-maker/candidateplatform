import type { Metadata } from 'next';
import { revalidatePath } from 'next/cache';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, type Outcome } from '@/components/action-form';
import { SignedInPage } from '@/components/signed-in-page';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { answerRequest, answers, extraTimes, requests, role } from '@/lib/company';
import { field, isId, showDay } from '@/lib/forms';
import { matterNames } from '@/lib/how-they-worked';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';

export const metadata: Metadata = { title: `Role – ${siteName}` };

const extraTime = (more: number) => (more ? `${more}% extra time` : 'No extra time');

async function answer(roleId: string, attemptId: string, _: Outcome, form: FormData): Promise<Outcome> {
  'use server';
  const me = await signedIn('company');
  const more = extraTimes.find((time) => String(time) === field(form, 'extraTime'));
  if (more === undefined) return { problem: 'Choose how much extra time to give.' };
  if (!isId(attemptId) || !(await answerRequest(me, attemptId, more))) return { problem: 'This has been answered already, or the last day has passed. Reload the page.' };
  revalidatePath(`/company/roles/${roleId}`);
  return null;
}

export default async function RolePage({ params }: PageProps<'/company/roles/[id]'>) {
  const me = await signedIn('company');
  const { id } = await params;
  const found = isId(id) ? await role(me, id) : undefined;
  if (!found) notFound();
  const [asked, handedIn] = [await requests(me, id), await answers(me, id)];
  return (
    <SignedInPage me={me} title={found.jobTitle}>
      <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-8 gap-y-3">
        <dt className="text-muted-foreground">Test</dt><dd>
          <Link href={found.ownTest ? `/tests/${found.testId}` : `/company/templates/${found.testId}`} className="text-primary underline underline-offset-4">{found.test}</Link>
          <span className="block text-sm text-muted-foreground">Open it to see the marking guide.</span>
        </dd>
        <dt className="text-muted-foreground">They can take the test until</dt><dd>{showDay(found.closesOn)}</dd>
        <dt className="text-muted-foreground">Results deleted on</dt><dd>{showDay(found.deleteOn)}</dd>
        {found.matters.length > 0 && <><dt className="text-muted-foreground">Shown first on each result</dt><dd>{matterNames(found.matters)}</dd></>}
      </dl>
      <section aria-labelledby="answers" className="mt-12">
        <h2 id="answers" className="text-xl font-semibold">Answers</h2>
        {handedIn.length ? (
          <ul className="mt-4 border-t">
            {handedIn.map(({ id: attemptId, name, email }) => (
              <li key={attemptId} className="border-b">
                <Link href={`/company/results/${attemptId}`} className="flex flex-wrap gap-x-6 gap-y-1 px-1 py-4 hover:bg-muted">
                  <span className="font-medium underline underline-offset-4">{name}</span><span className="text-foreground/75">{email}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-muted-foreground">Nobody has handed in yet. Each answer appears here as soon as it is in.</p>}
      </section>
      {asked.length > 0 && (
        <section aria-labelledby="requests" className="mt-12">
          <h2 id="requests" className="text-xl font-semibold">What candidates asked for</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Their test stays shut until you answer. The test takes 30 minutes, and extra time makes both parts of it longer. If someone needs something else, agree it with them by email first. You can answer once.
          </p>
          <ul className="mt-4 border-t">
            {asked.map((request) => (
              <li key={request.id} className="border-b py-6">
                <h3 className="font-medium">{request.name} <span className="font-normal text-muted-foreground">{request.email}</span></h3>
                <p className="mt-2 max-w-2xl whitespace-pre-wrap wrap-break-word">{request.needs}</p>
                {request.answered
                  ? <p className="mt-3 text-sm font-medium">Answered: {extraTime(request.extraTime).toLowerCase()}</p>
                  : found.closed ? <p className="mt-3 text-sm font-medium">Not answered before the last day, so their test can’t open.</p> : (
                    <ActionForm action={answer.bind(null, id, request.id)} button={`Let ${request.name} start`}>
                      <div className="grid gap-2">
                        <Label htmlFor={`time-${request.id}`}>Extra time</Label>
                        <NativeSelect id={`time-${request.id}`} name="extraTime" className="w-full">
                          {extraTimes.map((more) => <NativeSelectOption key={more} value={more}>{extraTime(more)}</NativeSelectOption>)}
                        </NativeSelect>
                      </div>
                    </ActionForm>
                  )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </SignedInPage>
  );
}
