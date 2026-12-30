import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActionForm, type Outcome } from '@/components/action-form';
import { FormField } from '@/components/form-field';
import { SignedInPage } from '@/components/signed-in-page';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from '@/components/ui/native-select';
import { addRole, testsToChoose } from '@/lib/company';
import { field, isDay, isId, isName } from '@/lib/forms';
import { lineKeys, lineNames, mostLines } from '@/lib/how-they-worked';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';

export const metadata: Metadata = { title: `Add a role – ${siteName}` };

async function add(_: Outcome, form: FormData): Promise<Outcome> {
  'use server';
  const me = await signedIn('company');
  const [jobTitle, testId, closesOn, deleteOn] = ['jobTitle', 'test', 'closesOn', 'deleteOn'].map((n) => field(form, n));
  if (!isName(jobTitle)) return { problem: 'Give the job a title of up to 200 characters.' };
  if (!isId(testId)) return { problem: 'Choose a test.' };
  if (!isDay(closesOn)) return { problem: 'Give the last day to take the test.' };
  if (deleteOn && !isDay(deleteOn)) return { problem: 'That deletion date isn’t a real date.' };
  const matters = lineKeys.filter((key) => form.getAll('matters').includes(key));
  if (matters.length > mostLines) return { problem: `Choose up to ${mostLines} lines to show first.` };
  const added = await addRole(me, { jobTitle, testId, closesOn, deleteOn, matters });
  if ('problem' in added) return added;
  redirect(`/company/roles/${added.id}`);
}

export default async function NewRole({ searchParams }: PageProps<'/company/roles/new'>) {
  const me = await signedIn('company');
  const tests = await testsToChoose(me);
  const { test } = await searchParams;
  const chosen = tests.find(({ id }) => id === test)?.id;
  return (
    <SignedInPage me={me} title="Add a role">
      {tests.length ? (
        <ActionForm action={add} button="Add role">
          <FormField name="jobTitle" label="Job title" maxLength={200} required />
          <div className="grid gap-2">
            <Label htmlFor="test">Test</Label>
            <NativeSelect id="test" name="test" className="w-full" defaultValue={chosen} required>
              {([['company', 'Your own tests'], ['template', 'Templates']] as const).map(([kind, name]) => tests.some((t) => t.kind === kind) && (
                <NativeSelectOptGroup key={kind} label={name}>
                  {tests.filter((t) => t.kind === kind).map(({ id, title }) => <NativeSelectOption key={id} value={id}>{title}</NativeSelectOption>)}
                </NativeSelectOptGroup>
              ))}
            </NativeSelect>
          </div>
          <FormField name="closesOn" label="They can take the test until" type="date" required
            hint="This is for the test only. The job can close on another day." />
          <FormField name="deleteOn" label="Delete results on (optional)" type="date"
            hint="If you leave this empty, we delete them 12 months after the last day to take the test. You can choose an earlier date, but not a later one." />
          <fieldset className="grid gap-2" aria-describedby="matters-hint">
            <legend className="text-sm font-medium">What to show first about how they worked (optional)</legend>
            <p id="matters-hint" className="text-sm text-muted-foreground">Each result has five lines on this. Pick up to {mostLines} that matter for this job. You can’t change them later, and we never score or rank anyone by them.</p>
            {lineKeys.map((key) => (
              <label key={key} className="flex items-center gap-2.5"><input type="checkbox" name="matters" value={key} className="size-4 accent-foreground" />{lineNames[key]}</label>
            ))}
          </fieldset>
        </ActionForm>
      ) : <p className="mt-4">You need a test first. <Link href="/tests/new" className="underline underline-offset-4">Write your own</Link>, or <Link href="/company/templates" className="underline underline-offset-4">use a template</Link>.</p>}
    </SignedInPage>
  );
}
