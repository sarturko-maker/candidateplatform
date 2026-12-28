import type { Metadata } from 'next';
import { revalidatePath } from 'next/cache';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, type Outcome } from '@/components/action-form';
import { FormField, TextField } from '@/components/form-field';
import { SignedInPage } from '@/components/signed-in-page';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { field, isId, listed, longest } from '@/lib/forms';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';
import { missing } from '@/lib/version-rules';
import { backToDraft, makeLive, retire, saveNames, savePurpose, version } from '@/lib/versions';
import { demoIsLive, kindNames, stateMeans, stateNames } from '../state-names';

export const metadata: Metadata = { title: `Test – ${siteName}` };

async function names(id: string, _: Outcome, form: FormData): Promise<Outcome> {
  'use server';
  const me = await signedIn('admin');
  if (!isId(id)) notFound();
  const typed = field(form, 'names');
  if (typed.length > longest) return { problem: 'That list is too long.' };
  const leftOut = await saveNames(me, id, typed);
  revalidatePath(`/admin/tests/${id}`);
  return leftOut.length ? { problem: `The names are saved, apart from these: ${listed(leftOut)}.` } : { done: 'The names are saved.' };
}

async function purpose(id: string, _: Outcome, form: FormData): Promise<Outcome> {
  'use server';
  const me = await signedIn('admin');
  if (!isId(id)) notFound();
  const [kind, about] = [field(form, 'kind'), field(form, 'about')];
  if (kind !== 'template' && kind !== 'demo') return { problem: 'Choose a template or a demo.' };
  if (about.length > 300) return { problem: 'Keep that line to 300 characters.' };
  if (!(await savePurpose(me, id, { kind, about }))) return { problem: 'This test isn’t a draft any more, so it can’t change.' };
  revalidatePath(`/admin/tests/${id}`);
  return { done: 'Saved.' };
}

async function live(id: string): Promise<Outcome> {
  'use server';
  const me = await signedIn('admin');
  if (!isId(id)) notFound();
  const todo = await makeLive(me, id);
  revalidatePath(`/admin/tests/${id}`);
  return todo.length ? { problem: todo[0].text } : null; // The page says that it is live.
}

async function stop(id: string): Promise<Outcome> {
  'use server';
  const me = await signedIn('admin');
  if (!isId(id)) notFound();
  await retire(me, id);
  revalidatePath(`/admin/tests/${id}`);
  return null;
}

async function reopen(id: string): Promise<Outcome> {
  'use server';
  const me = await signedIn('admin');
  if (!isId(id)) notFound();
  if (!(await backToDraft(me, id))) return { problem: 'A company has chosen this test for a role, so its wording has to stay as it is.' };
  revalidatePath(`/admin/tests/${id}`);
  return null;
}

const parts = [
  ['wording', 'Wording', 'What the candidate gets: the email, the files, the contract and the twist.'],
  ['guide', 'Guide', 'What only you and the markers see: the model answer, the traps and decoys, and how to mark.'],
  ['preview', 'Preview', 'The test as a candidate sees it.'],
];

export default async function TestPage({ params }: PageProps<'/admin/tests/[id]'>) {
  const me = await signedIn('admin');
  const { id } = await params;
  const found = isId(id) ? await version(me, id) : null;
  if (!found) notFound();
  const todo = missing(found);
  return (
    <SignedInPage me={me} title={found.title}>
      <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-8 gap-y-3">
        <dt className="text-muted-foreground">State</dt><dd>{stateNames[found.state]}. {found.kind === 'demo' && found.state === 'live' ? demoIsLive : stateMeans[found.state]}</dd>
        <dt className="text-muted-foreground">Kind</dt><dd>{kindNames[found.kind]}</dd>
        <dt className="text-muted-foreground">Candidates so far</dt><dd>{found.candidates}</dd>
      </dl>

      <ul className="mt-8 space-y-3">
        {parts.map(([page, name, about]) => (
          <li key={page}>
            <Link href={`/admin/tests/${id}/${page}`} className="text-primary underline underline-offset-4">{name}</Link>
            <p className="text-sm text-muted-foreground">{about}</p>
          </li>
        ))}
      </ul>

      {found.notes && found.state === 'draft' && (
        <>
          <h2 className="mt-10 text-xl font-semibold">What the AI said about its draft</h2>
          <p className="mt-3 max-w-2xl whitespace-pre-wrap wrap-break-word">{found.notes}</p>
        </>
      )}

      {todo.length > 0 && (
        <>
          <h2 className="mt-10 text-xl font-semibold">{found.state === 'live' ? 'Needs putting right' : 'Still to do before it goes live'}</h2>
          <ul className="mt-3 list-disc space-y-1 pl-5">
            {todo.map(({ page, box, text }) => (
              <li key={`${page} ${text}`}>
                <Link href={`/admin/tests/${id}${page && `/${page}`}#${box}-box`} className="text-primary underline underline-offset-4">{text}</Link>
              </li>
            ))}
          </ul>
        </>
      )}
      {found.state === 'live'
        ? <ActionForm key="retire" action={stop.bind(null, id)} button="Retire this test" minor keep />
        : !todo.length && <ActionForm key="live" action={live.bind(null, id)} button="Make it live" keep />}
      {found.state !== 'draft' && !found.inUse && (
        <ActionForm key="draft" action={reopen.bind(null, id)} button="Go back to a draft" minor keep />
      )}

      <h2 className="mt-10 text-xl font-semibold">Who can open it</h2>
      <ActionForm action={purpose.bind(null, id)} button="Save who can open it" minor keep locked={found.state !== 'draft'}>
        <div className="grid gap-2">
          <Label htmlFor="kind">Template or demo</Label>
          <p id="kind-hint" className="text-sm text-muted-foreground">Companies you’ve approved can open and use a template. Anyone can open a demo, and nobody can use one, so never make a demo of a real test.</p>
          <NativeSelect id="kind" name="kind" aria-describedby="kind-hint" className="w-full" defaultValue={found.kind}>
            <NativeSelectOption value="template">Template</NativeSelectOption><NativeSelectOption value="demo">Demo</NativeSelectOption>
          </NativeSelect>
        </div>
        <FormField name="about" label="One line about it (optional)" maxLength={300} defaultValue={found.about} autoComplete="off"
          hint="Shown under the title, such as “Acts for the customer. For lawyers with two to five years’ experience.”" />
      </ActionForm>

      <h2 className="mt-10 text-xl font-semibold">Names for the other side</h2>
      <ActionForm action={names.bind(null, id)} button="Save names" minor keep>
        <TextField name="names" label={`Names still to be used: ${found.otherSides.length}`} defaultValue={found.otherSides.join('\n')}
          hint="Put each on a line of its own. The site uses the first one next, then takes it off the list." />
      </ActionForm>
    </SignedInPage>
  );
}
