import type { Metadata } from 'next';
import { revalidatePath } from 'next/cache';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ActionForm, type Outcome } from '@/components/action-form';
import { FormField, TextField } from '@/components/form-field';
import { SignedInPage } from '@/components/signed-in-page';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { examples } from '@/lib/examples';
import { field, isId, longest } from '@/lib/forms';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';
import { label, missing, notesFor } from '@/lib/version-rules';
import { removeTrap, saveTrap, version } from '@/lib/versions';

export const metadata: Metadata = { title: `Trap or decoy – ${siteName}` };

const locked = 'This test isn’t a draft any more, so its guide can’t change.';

// In the address, "new" stands for one that isn't there yet.
async function save(id: string, item: string, _: Outcome, form: FormData): Promise<Outcome> {
  'use server';
  const me = await signedIn('admin');
  if (!isId(id) || !(item === 'new' || isId(item))) notFound();
  const [kind, type, clauses, whatItDoes, caught, partlyCaught, interviewQuestion] =
    ['kind', 'type', 'clauses', 'whatItDoes', 'caught', 'partlyCaught', 'interviewQuestion'].map((name) => field(form, name));
  if (kind !== 'trap' && kind !== 'decoy') return { problem: 'Say whether it is a trap or a decoy.' };
  if ([type, clauses].some((text) => text.length > 200)) return { problem: 'Keep the type and the clauses to 200 characters each.' };
  if ([whatItDoes, caught, partlyCaught, interviewQuestion].some((text) => text.length > longest)) return { problem: 'Make the longest box shorter.' };
  const saved = await saveTrap(me, id, item === 'new' ? null : item,
    { decoy: kind === 'decoy', type, clauses, whatItDoes, caught, partlyCaught, interviewQuestion });
  if (!saved) return { problem: locked };
  revalidatePath(`/admin/tests/${id}`, 'layout');
  redirect(`/admin/tests/${id}/guide`);
}

async function remove(id: string, item: string): Promise<Outcome> {
  'use server';
  const me = await signedIn('admin');
  if (!isId(id) || !isId(item)) notFound();
  if (!(await removeTrap(me, id, item))) return { problem: locked };
  revalidatePath(`/admin/tests/${id}`, 'layout');
  redirect(`/admin/tests/${id}/guide`);
}

export default async function TrapPage({ params }: PageProps<'/admin/tests/[id]/guide/[item]'>) {
  const me = await signedIn('admin');
  const { id, item } = await params;
  const found = isId(id) ? await version(me, id) : null;
  const trap = found?.traps.find((t) => t.id === item);
  if (!found || !(trap || (item === 'new' && found.state === 'draft'))) notFound();
  const draft = found.state === 'draft';
  const notes = notesFor(missing(found), `guide/${item}`);
  const example = (name: string) => (draft ? examples[name] : undefined);
  return (
    <SignedInPage me={me} title={trap ? label(trap) : 'Add a trap or decoy'}>
      <p className="mt-4">
        <Link href={`/admin/tests/${id}/guide`} className="text-primary underline underline-offset-4">Back to the guide</Link>
      </p>
      {!draft && <p className="mt-4">{locked}</p>}
      <ActionForm action={save.bind(null, id, item)} button="Save" wide keep locked={!draft}>
        <div className="grid gap-2" id="kind-box">
          <Label htmlFor="kind">Trap or decoy</Label>
          <NativeSelect id="kind" name="kind" defaultValue={trap?.decoy ? 'decoy' : 'trap'}>
            <NativeSelectOption value="trap">Trap</NativeSelectOption>
            <NativeSelectOption value="decoy">Decoy</NativeSelectOption>
          </NativeSelect>
        </div>
        <FormField name="type" label="Type" maxLength={200} defaultValue={trap?.type} hint="Not needed for a decoy." />
        <FormField name="clauses" note={notes.clauses} label="Clauses" maxLength={200} autoComplete="off" defaultValue={trap?.clauses}
          hint="Their numbers, such as 3 and 11. Leave this empty if it isn’t about a clause that is there." />
        <TextField name="whatItDoes" example={example('whatItDoes')} label="What it does" defaultValue={trap?.whatItDoes} />
        <TextField name="caught" example={example('caught')} label="Caught" defaultValue={trap?.caught} hint="For a decoy, say what counts as leaving it alone." />
        <TextField name="partlyCaught" example={example('partlyCaught')} label="Partly caught" defaultValue={trap?.partlyCaught} hint="Not needed for a decoy." />
        <TextField name="interviewQuestion" example={example('interviewQuestion')} label="Interview question" defaultValue={trap?.interviewQuestion} hint="Not needed for a decoy." />
      </ActionForm>
      {trap && draft && <ActionForm action={remove.bind(null, id, item)} button="Remove it" minor />}
    </SignedInPage>
  );
}
