import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ActionForm, type Outcome } from '@/components/action-form';
import { FormField } from '@/components/form-field';
import { SignedInPage } from '@/components/signed-in-page';
import { field, isName } from '@/lib/forms';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';
import { untitled } from '@/lib/version-rules';
import { addVersion } from '@/lib/versions';

export const metadata: Metadata = { title: `Write a test – ${siteName}` };

async function add(_: Outcome, form: FormData): Promise<Outcome> {
  'use server';
  const me = await signedIn('admin');
  const title = field(form, 'title') || untitled;
  if (!isName(title)) return { problem: 'Keep the title to 200 characters.' };
  redirect(`/admin/tests/${await addVersion(me, title)}`);
}

export default async function NewTest() {
  const me = await signedIn('admin');
  return (
    <SignedInPage me={me} title="Write a test">
      <ActionForm action={add} button="Start writing">
        <FormField name="title" label="Title (optional)" maxLength={200} autoComplete="off"
          hint="Companies see this when they choose a test. Candidates don’t. You can add or change it later." />
      </ActionForm>
    </SignedInPage>
  );
}
