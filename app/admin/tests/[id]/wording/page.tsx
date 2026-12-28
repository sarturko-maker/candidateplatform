import type { Metadata } from 'next';
import { revalidatePath } from 'next/cache';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, type Outcome } from '@/components/action-form';
import { FormField, TextField } from '@/components/form-field';
import { SignedInPage } from '@/components/signed-in-page';
import { strayBracket } from '@/lib/candidate-copy';
import { field, isId, isName, longest } from '@/lib/forms';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';
import { fileNames, readClauses, writeClauses } from '@/lib/version-rules';
import { saveWording, version } from '@/lib/versions';

export const metadata: Metadata = { title: `Wording – ${siteName}` };

const fileField = (i: number) => `file-${i + 1}`;
const boxes: [string, string][] = [
  ['actsFor', 'who the candidate acts for'], ['email', 'the email'],
  ...fileNames.map((name, i): [string, string] => [fileField(i), `the ${name.toLowerCase()}`]),
  ['contractTitle', 'the contract’s title'], ['parties', 'the contract’s parties'], ['clauses', 'the clauses'], ['twist', 'the twist'],
];

async function save(id: string, _: Outcome, form: FormData): Promise<Outcome> {
  'use server';
  const me = await signedIn('admin');
  if (!isId(id)) notFound();
  const title = field(form, 'title');
  if (!isName(title)) return { problem: 'Give the test a title of up to 200 characters.' };
  const typed = Object.fromEntries(boxes.map(([name]) => [name, field(form, name)]));
  for (const [name, what] of boxes) {
    if (typed[name].length > longest) return { problem: `Make ${what} shorter.` };
    if (strayBracket(typed[name])) return { problem: `Check the curly brackets in ${what}. The only thing they can hold is {other side}.` };
  }
  const read = readClauses(typed.clauses);
  if ('problem' in read) return read;
  const saved = await saveWording(me, id, {
    title, actsFor: typed.actsFor, email: typed.email, twist: typed.twist,
    files: fileNames.map((name, i) => ({ name, text: typed[fileField(i)] })),
    contract: { title: typed.contractTitle, parties: typed.parties, clauses: read.clauses },
  });
  if (!saved) return { problem: 'This test isn’t a draft any more, so its wording can’t change.' };
  revalidatePath(`/admin/tests/${id}`, 'layout');
  return { done: 'Saved.' };
}

export default async function Wording({ params }: PageProps<'/admin/tests/[id]/wording'>) {
  const me = await signedIn('admin');
  const { id } = await params;
  const found = isId(id) ? await version(me, id) : null;
  if (!found) notFound();
  const file = (name: string) => found.files.find((f) => f.name === name)?.text;
  return (
    <SignedInPage me={me} title="Wording">
      <p className="mt-4">
        <Link href={`/admin/tests/${id}`} className="text-primary underline underline-offset-4">Back to {found.title}</Link>
      </p>
      <p className="mt-4 max-w-2xl">
        {found.state === 'draft'
          ? 'Candidates get everything on this page except the title. Wherever the other side’s name belongs, write {other side}.'
          : 'This test isn’t a draft, so its wording can’t change.'}
      </p>
      <ActionForm action={save.bind(null, id)} button="Save" wide keep locked={found.state !== 'draft'}>
        <FormField name="title" label="Title" maxLength={200} autoComplete="off" required defaultValue={found.title}
          hint="Companies see this when they choose a test. Candidates don’t." />
        <FormField name="actsFor" label="Who the candidate acts for" autoComplete="off" defaultValue={found.actsFor}
          hint="Shown before the clock starts, so keep it to who they are and which side they are on." />
        <TextField name="email" label="Email from the sales manager" defaultValue={found.email} />
        {fileNames.map((name, i) => <TextField key={name} name={fileField(i)} label={name} defaultValue={file(name)} />)}
        <FormField name="contractTitle" label="Contract title" autoComplete="off" defaultValue={found.contract?.title} />
        <TextField name="parties" label="Parties" defaultValue={found.contract?.parties} hint="The paragraph above the first clause." />
        <TextField name="clauses" label="Clauses" defaultValue={writeClauses(found.contract?.clauses ?? [])}
          hint="Put each clause on a line of its own: its heading, a full stop, then its text. The site numbers them in order each time you save. If a number changes, check every mention of that clause in the contract and the guide." />
        <TextField name="twist" label="Twist" defaultValue={found.twist} hint="Arrives once the contract and the reply are in." />
      </ActionForm>
    </SignedInPage>
  );
}
