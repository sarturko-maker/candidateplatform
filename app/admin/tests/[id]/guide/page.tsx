import type { Metadata } from 'next';
import { revalidatePath } from 'next/cache';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, type Outcome } from '@/components/action-form';
import { TextField } from '@/components/form-field';
import { SignedInPage } from '@/components/signed-in-page';
import { buttonVariants } from '@/components/ui/button';
import { examples } from '@/lib/examples';
import { field, isId, longest } from '@/lib/forms';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';
import { label, lines } from '@/lib/version-rules';
import { saveGuide, version } from '@/lib/versions';

export const metadata: Metadata = { title: `Guide – ${siteName}` };

async function save(id: string, _: Outcome, form: FormData): Promise<Outcome> {
  'use server';
  const me = await signedIn('admin');
  if (!isId(id)) notFound();
  const [modelAnswer, reply, twist] = ['modelAnswer', 'replyGuide', 'twistGuide'].map((name) => field(form, name));
  if ([modelAnswer, reply, twist].some((text) => text.length > longest)) return { problem: 'Make the longest box shorter.' };
  const saved = await saveGuide(me, id, { modelAnswer, replyGuide: lines(reply), twistGuide: lines(twist) });
  if (!saved) return { problem: 'This test isn’t a draft any more, so its guide can’t change.' };
  revalidatePath(`/admin/tests/${id}`, 'layout');
  return { done: 'Saved.' };
}

export default async function GuidePage({ params }: PageProps<'/admin/tests/[id]/guide'>) {
  const me = await signedIn('admin');
  const { id } = await params;
  const found = isId(id) ? await version(me, id) : null;
  if (!found) notFound();
  const locked = found.state !== 'draft';
  const example = (name: string) => (locked ? undefined : examples[name]);
  const scores = 'Put each score on a line of its own, lowest first. The first line is a score of 1.';
  return (
    <SignedInPage me={me} title="Guide">
      <p className="mt-4">
        <Link href={`/admin/tests/${id}`} className="text-primary underline underline-offset-4">Back to {found.title}</Link>
      </p>
      <p className="mt-4 max-w-2xl">
        {locked ? 'This test isn’t a draft, so its guide can’t change.' : 'Candidates never get anything on this page.'}
      </p>

      <h2 className="mt-10 text-xl font-semibold">Traps and decoys</h2>
      {found.traps.length ? (
        <ul className="mt-3 space-y-3">
          {found.traps.map((trap) => (
            <li key={trap.id}>
              <Link href={`/admin/tests/${id}/guide/${trap.id}`} className="text-primary underline underline-offset-4">{label(trap)}</Link>
              <p className="line-clamp-2 text-sm text-muted-foreground">{trap.whatItDoes}</p>
            </li>
          ))}
        </ul>
      ) : <p className="mt-3">None yet.</p>}
      {!locked && (
        <Link href={`/admin/tests/${id}/guide/new`} className={buttonVariants({ variant: 'outline', size: 'lg', className: 'mt-5' })}>
          Add a trap or decoy
        </Link>
      )}

      <h2 className="mt-10 text-xl font-semibold">Answers</h2>
      <ActionForm action={save.bind(null, id)} button="Save" wide keep locked={locked}>
        <TextField name="modelAnswer" example={example('modelAnswer')} label="Model answer" defaultValue={found.modelAnswer} />
        <TextField name="replyGuide" example={example('replyGuide')} label="How to mark the reply to sales" hint={scores} defaultValue={found.replyGuide.join('\n')} />
        <TextField name="twistGuide" example={example('twistGuide')} label="How to mark the twist" hint={scores} defaultValue={found.twistGuide.join('\n')} />
      </ActionForm>
    </SignedInPage>
  );
}
