import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ActionForm, type Outcome } from '@/components/action-form';
import { DraftWithAi } from '@/components/draft-with-ai';
import { FormField } from '@/components/form-field';
import { SignedInPage } from '@/components/signed-in-page';
import { aiIsPrepared, plan } from '@/lib/ai';
import { fit, planShape, type Plan } from '@/lib/draft-shape';
import { inWords, newDraft, readAsked } from '@/lib/drafting';
import { examples } from '@/lib/examples';
import { field, isName, longest } from '@/lib/forms';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';
import { untitled } from '@/lib/version-rules';
import { addDraft, addVersion, instructions } from '@/lib/versions';

export const maxDuration = 300; // Seconds. A whole draft can take a few minutes.
export const metadata: Metadata = { title: `Write a test – ${siteName}` };

// The plan that the browser sent back, or null if it isn't one.
function sentPlan(form: FormData): Plan | null {
  try {
    return fit(planShape, JSON.parse(field(form, 'plan'))) as Plan;
  } catch {
    return null;
  }
}
async function makePlan(form: FormData): Promise<{ plan: Plan } | { problem: string }> {
  'use server';
  const me = await signedIn('admin', 'company');
  try {
    const asked = await readAsked(form);
    const [change, last] = [field(form, 'change'), sentPlan(form)];
    if (change.length > longest) return { problem: 'That change is too long.' };
    return { plan: await plan(await instructions(me), asked, change && last ? { plan: last, change } : undefined) };
  } catch (e) {
    return inWords(e);
  }
}

async function write(form: FormData): Promise<{ to: string } | { problem: string }> {
  'use server';
  const me = await signedIn('admin', 'company');
  const agreed = sentPlan(form);
  if (!agreed) return { problem: 'The plan didn’t arrive in one piece. Go back and make it again.' };
  try {
    const asked = await readAsked(form);
    return { to: `/tests/${await addDraft(me, await newDraft(await instructions(me), asked, agreed))}/preview` };
  } catch (e) {
    return inWords(e);
  }
}

async function add(_: Outcome, form: FormData): Promise<Outcome> {
  'use server';
  const me = await signedIn('admin', 'company');
  const title = field(form, 'title') || untitled;
  if (!isName(title)) return { problem: 'Keep the title to 200 characters.' };
  redirect(`/tests/${await addVersion(me, title)}`);
}

export default async function NewTest() {
  const me = await signedIn('admin', 'company');
  return (
    <SignedInPage me={me} title="Write a test">
      <p className="mt-4 max-w-2xl">Tell the AI what you want. It shows you a short plan, and once you agree it, it drafts the whole test for you to check.</p>
      {aiIsPrepared() && (
        <p className="mt-4 max-w-2xl border-l-2 pl-3 text-sm">The AI is switched off here, so you get the same prepared plan and test whatever you ask for.</p>
      )}
      <DraftWithAi makePlan={makePlan} write={write} example={examples.description} />
      <details className="mt-12 border-t pt-6">
        <summary className="w-fit cursor-pointer text-primary">Write it by hand instead</summary>
        <ActionForm action={add} button="Start writing" minor>
          <FormField name="title" label="Title (optional)" maxLength={200} autoComplete="off"
            hint={`${me.kind === 'company' ? 'Candidates don’t see it.' : 'Companies see this when they choose a test. Candidates don’t.'} You can add or change it later.`} />
        </ActionForm>
      </details>
    </SignedInPage>
  );
}
