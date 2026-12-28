import type { Metadata } from 'next';
import { revalidatePath } from 'next/cache';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, type Outcome } from '@/components/action-form';
import { FormField, TextField } from '@/components/form-field';
import { SignedInPage } from '@/components/signed-in-page';
import { buttonVariants } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { customers } from '@/lib/customers';
import { field, isId, listed, longest } from '@/lib/forms';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';
import { missing, type Kind } from '@/lib/version-rules';
import { backToDraft, makeLive, retire, saveNames, savePurpose, version } from '@/lib/versions';
import { forWhom, stateMeans } from '../state-names';

export const metadata: Metadata = { title: `Test – ${siteName}` };

async function saveTheNames(id: string, _: Outcome, form: FormData): Promise<Outcome> {
  'use server';
  const me = await signedIn('admin', 'company');
  if (!isId(id)) notFound();
  const typed = field(form, 'names');
  if (typed.length > longest) return { problem: 'That list is too long.' };
  const leftOut = await saveNames(me, id, typed);
  revalidatePath(`/tests/${id}`);
  return leftOut.length ? { problem: `The names are saved, apart from these: ${listed(leftOut)}.` } : { done: 'The names are saved.' };
}

async function purpose(id: string, _: Outcome, form: FormData): Promise<Outcome> {
  'use server';
  const me = await signedIn('admin'); // Never a company, which can only have tests of its own.
  if (!isId(id)) notFound();
  // The box holds a company's id where the test is for that company alone.
  const [chosen, about] = [field(form, 'kind'), field(form, 'about')];
  const kind = isId(chosen) ? 'company' : chosen;
  if (kind !== 'template' && kind !== 'demo' && !(await customers(me)).some((c) => c.id === chosen)) return { problem: 'Choose who can open it.' };
  if (about.length > 300) return { problem: 'Keep that line to 300 characters.' };
  if (!(await savePurpose(me, id, { kind: kind as Kind, companyId: isId(chosen) ? chosen : undefined, about }))) return { problem: 'This test isn’t a draft any more, so it can’t change.' };
  revalidatePath(`/tests/${id}`);
  return { done: 'Saved.' };
}

async function live(id: string): Promise<Outcome> {
  'use server';
  const me = await signedIn('admin', 'company');
  if (!isId(id)) notFound();
  const todo = await makeLive(me, id);
  revalidatePath(`/tests/${id}`);
  return todo.length ? { problem: todo[0].text } : null; // The page says that it is live.
}

async function stop(id: string): Promise<Outcome> {
  'use server';
  const me = await signedIn('admin', 'company');
  if (!isId(id)) notFound();
  await retire(me, id);
  revalidatePath(`/tests/${id}`);
  return null;
}

async function reopen(id: string): Promise<Outcome> {
  'use server';
  const me = await signedIn('admin', 'company');
  if (!isId(id)) notFound();
  if (!(await backToDraft(me, id))) return { problem: `${me.kind === 'company' ? 'One of your roles uses this test' : 'A company has chosen this test for a role'}, so its wording has to stay as it is.` };
  revalidatePath(`/tests/${id}`);
  return null;
}

const guideHas = 'the model answer, the traps and decoys, and how to mark.';
const parts = [
  ['wording', 'Wording', 'What the candidate gets: the email, the files, the contract and the twist.'],
  ['guide', 'Guide', `What only you and the markers see: ${guideHas}`],
  ['preview', 'Preview', 'The test as a candidate sees it.'],
];
// A company looks first and asks the AI for changes. Doing it by hand comes last.
const partsOfMine = (draft: boolean) => [
  ['preview', 'Preview', `The test as a candidate sees it.${draft ? ' Say there what should change, and the AI changes it.' : ''}`],
  ['guide', 'Marking guide', `What only your company sees: ${guideHas}`],
  ['wording', draft ? 'Edit by hand' : 'Wording', 'The email, the files, the contract and the twist.'],
];

export default async function TestPage({ params }: PageProps<'/tests/[id]'>) {
  const me = await signedIn('admin', 'company');
  const { id } = await params;
  const found = isId(id) ? await version(me, id) : null;
  if (!found) notFound();
  const todo = missing(found);
  const [mine, draft, link] = [me.kind === 'company', found.state === 'draft', 'text-primary underline underline-offset-4'];
  const names = (
    <ActionForm action={saveTheNames.bind(null, id)} button="Save names" minor keep>
      <TextField name="names" label={`Names still to be used: ${found.otherSides.length}`} defaultValue={found.otherSides.join('\n')}
        hint="Put each on a line of its own. The site uses the first one next, then takes it off the list." />
    </ActionForm>
  );
  return (
    <SignedInPage me={me} title={found.title}>
      <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-8 gap-y-3">
        <dt className="text-muted-foreground">State</dt><dd>{stateMeans(found, mine)}</dd>
        {!mine && <><dt className="text-muted-foreground">Kind</dt><dd>{forWhom(found)}</dd></>}
        <dt className="text-muted-foreground">Candidates so far</dt><dd>{found.candidates}</dd>
      </dl>

      <ul className="mt-8 space-y-3">
        {(mine ? partsOfMine(draft) : parts).map(([page, name, about]) => (
          <li key={page}>
            <Link href={`/tests/${id}/${page}`} className={link}>{name}</Link>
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
          <h2 className="mt-10 text-xl font-semibold">{found.state === 'live' ? 'Needs putting right' : `Still to do before ${mine ? 'you can approve it' : 'it goes live'}`}</h2>
          <ul className="mt-3 list-disc space-y-1 pl-5">
            {todo.map(({ page, box, text }) => (
              <li key={`${page} ${text}`}>
                <Link href={`/tests/${id}${page && `/${page}`}#${box}-box`} className={link}>{text}</Link>
              </li>
            ))}
          </ul>
        </>
      )}
      {mine && found.state === 'live' && (
        <Link href={`/company/roles/new?test=${id}`} className={buttonVariants({ size: 'lg', className: 'mt-8' })}>Use it for a role</Link>
      )}
      {found.state === 'live'
        ? <ActionForm key="retire" action={stop.bind(null, id)} button="Retire this test" minor keep />
        : !todo.length && <ActionForm key="live" action={live.bind(null, id)} button={mine ? 'Approve this test' : 'Make it live'} keep />}
      {found.state !== 'draft' && !found.inUse && (
        <ActionForm key="draft" action={reopen.bind(null, id)} button="Go back to a draft" minor keep />
      )}

      {me.kind === 'admin' && (
        <>
          <h2 className="mt-10 text-xl font-semibold">Who can open it</h2>
          {found.kind === 'company' ? <p className="mt-3">Only {found.companyName}, and you. A test that belongs to a company stays with it.</p> : (
            <ActionForm action={purpose.bind(null, id)} button="Save who can open it" minor keep locked={!draft}>
              <div className="grid gap-2">
                <Label htmlFor="kind">Template, demo or one company</Label>
                <p id="kind-hint" className="text-sm text-muted-foreground">Companies you’ve approved can open and use a template. Anyone can open a demo, and nobody can use one, so never make a demo of a real test. If you give a test to one company, it stays with that company.</p>
                <NativeSelect id="kind" name="kind" aria-describedby="kind-hint" className="w-full" defaultValue={found.kind}>
                  <NativeSelectOption value="template">Template</NativeSelectOption><NativeSelectOption value="demo">Demo</NativeSelectOption>
                  {(await customers(me)).map((c) => <NativeSelectOption key={c.id} value={c.id}>Only {c.name}</NativeSelectOption>)}
                </NativeSelect>
              </div>
              <FormField name="about" label="One line about it (optional)" maxLength={300} defaultValue={found.about} autoComplete="off"
                hint="Shown under the title, such as “Acts for the customer. For lawyers with two to five years’ experience.”" />
            </ActionForm>
          )}
        </>
      )}

      {mine ? (
        <details className="mt-12 border-t pt-6" open={!found.otherSides.length}>
          <summary className="w-fit cursor-pointer text-primary">Names for the other side</summary>
          {names}
        </details>
      ) : <><h2 className="mt-10 text-xl font-semibold">Names for the other side</h2>{names}</>}
    </SignedInPage>
  );
}
