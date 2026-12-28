import type { Metadata } from 'next';
import { revalidatePath } from 'next/cache';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, type Outcome } from '@/components/action-form';
import { FormField, TextField } from '@/components/form-field';
import { SignedInPage } from '@/components/signed-in-page';
import { examples } from '@/lib/examples';
import { field, isId, isName, listed, longest } from '@/lib/forms';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';
import { fileBox, fileNames, missing, notesFor, readClauses, untitled, wordingParts, writeClauses } from '@/lib/version-rules';
import { saveWording, version } from '@/lib/versions';

export const metadata: Metadata = { title: `Wording – ${siteName}` };

const boxes = ['actsFor', 'email', ...fileNames.map(fileBox), 'contractTitle', 'parties', 'clauses', 'twist'];

// Saves whatever is there. What still needs putting right is shown beside its box.
async function save(id: string, _: Outcome, form: FormData): Promise<Outcome> {
  'use server';
  const me = await signedIn('admin', 'company');
  if (!isId(id)) notFound();
  const title = field(form, 'title') || untitled;
  const typed = Object.fromEntries(boxes.map((name) => [name, field(form, name)]));
  // The boxes themselves stop at these lengths.
  if (!isName(title) || Object.values(typed).some((text) => text.length > longest)) return { problem: 'That is too long to save.' };
  const wording = {
    title, actsFor: typed.actsFor, email: typed.email, twist: typed.twist,
    files: fileNames.map((name) => ({ name, text: typed[fileBox(name)] })),
    contract: { title: typed.contractTitle, parties: typed.parties, clauses: readClauses(typed.clauses) },
  };
  if (!(await saveWording(me, id, wording))) return { problem: 'This test isn’t a draft any more, so its wording can’t change.' };
  revalidatePath(`/tests/${id}`, 'layout');
  const notes = notesFor(missing((await version(me, id))!), 'wording');
  const look = wordingParts(wording).filter(([box]) => notes[box]).map(([, name]) => name);
  return { done: look.length ? `Saved. See the note beside ${listed(look)}.` : 'Saved.' };
}

export default async function Wording({ params }: PageProps<'/tests/[id]/wording'>) {
  const me = await signedIn('admin', 'company');
  const { id } = await params;
  const found = isId(id) ? await version(me, id) : null;
  if (!found) notFound();
  const draft = found.state === 'draft';
  const notes = notesFor(missing(found), 'wording');
  const box = (name: string) => ({ name, note: notes[name], example: draft ? examples[name] : undefined });
  const file = (name: string) => found.files.find((f) => f.name === name)?.text;
  return (
    <SignedInPage me={me} title="Wording">
      <p className="mt-4">
        <Link href={`/tests/${id}`} className="text-primary underline underline-offset-4">Back to {found.title}</Link>
      </p>
      <p className="mt-4 max-w-2xl">
        {draft
          ? 'Candidates get everything on this page except the title. Fill in the boxes in any order, and save whenever you like, finished or not. Wherever the other side’s name belongs, write {other side}.'
          : 'This test isn’t a draft, so its wording can’t change.'}
      </p>
      <ActionForm action={save.bind(null, id)} button="Save" wide keep locked={!draft}>
        <FormField name="title" label="Title" maxLength={200} autoComplete="off" defaultValue={found.title === untitled ? '' : found.title}
          hint={me.kind === 'company' ? 'For finding it again. Candidates don’t see it.' : 'Companies see this when they choose a test. Candidates don’t.'} />
        <FormField {...box('actsFor')} label="Who the candidate acts for" maxLength={longest} autoComplete="off" defaultValue={found.actsFor}
          hint="Shown before the clock starts, so keep it to who they are and which side they are on." />
        <TextField {...box('email')} label="Email from the sales manager" defaultValue={found.email} />
        {fileNames.map((name) => <TextField key={name} {...box(fileBox(name))} label={name} defaultValue={file(name)} />)}
        <FormField {...box('contractTitle')} label="Contract title" maxLength={longest} autoComplete="off" defaultValue={found.contract?.title} />
        <TextField {...box('parties')} label="Parties" defaultValue={found.contract?.parties} hint="The paragraph above the first clause." />
        <TextField {...box('clauses')} label="Clauses" defaultValue={writeClauses(found.contract?.clauses ?? [])}
          hint="Put each clause on a line of its own. The site numbers them. A clause can start with a heading of up to five words and a full stop, which the contract shows in bold. If a number changes, check every mention of that clause in the contract and the guide." />
        <TextField {...box('twist')} label="Twist" defaultValue={found.twist} hint="Arrives once the contract and the reply are in." />
      </ActionForm>
    </SignedInPage>
  );
}
