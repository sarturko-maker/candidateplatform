import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChangeTemplate } from '@/components/change-template';
import { SignedInPage } from '@/components/signed-in-page';
import { aiIsPrepared, AiProblem, listChanges } from '@/lib/ai';
import { changedCopy, inWords } from '@/lib/drafting';
import { isId, longest } from '@/lib/forms';
import { openTemplate } from '@/lib/open-tests';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';
import { addCopy, instructions, templateToCopy } from '@/lib/versions';

export const maxDuration = 300; // Seconds. A whole copy can take a few minutes.
export const metadata: Metadata = { title: `Change a template – ${siteName}` };

const isText = (value: unknown): value is string => typeof value === 'string' && !!value.trim() && value.length <= longest;
const unclear = { problem: 'Say what should be different, in fewer words.' };

// Works from what a candidate would get, because the guide isn't open to the company yet.
async function list(id: string, change: string): Promise<{ changes: string[] } | { problem: string }> {
  'use server';
  const me = await signedIn('company');
  const template = isId(id) ? await openTemplate(me, id) : null;
  if (!template?.live) notFound();
  if (!isText(change)) return unclear;
  try {
    const changes = await listChanges(await instructions(me), { title: template.title, copy: template.copy }, change.trim());
    return changes.length ? { changes } : { problem: 'The AI found nothing to change. Say it another way.' };
  } catch (e) {
    return inWords(e);
  }
}

async function make(id: string, change: string, agreed: string[]): Promise<{ to: string } | { problem: string }> {
  'use server';
  const me = await signedIn('company');
  const template = isId(id) ? await templateToCopy(me, id) : null;
  if (!template) notFound();
  if (!isText(change) || !Array.isArray(agreed) || !agreed.every(isText) || !isText(agreed.join('\n'))) return unclear;
  try {
    const made = await addCopy(me, id, await changedCopy(await instructions(me), template, change.trim(), agreed));
    if (!made) throw new AiProblem('This template isn’t available any more, so there is no copy.');
    return { to: `/tests/${made}/preview` };
  } catch (e) {
    return inWords(e);
  }
}

export default async function Change({ params }: PageProps<'/company/templates/[id]/change'>) {
  const me = await signedIn('company');
  const { id } = await params;
  const template = isId(id) ? await openTemplate(me, id) : null;
  if (!template?.live) notFound();
  return (
    <SignedInPage me={me} title="Change it">
      <p className="mt-4"><Link href={`/company/templates/${id}`} className="text-primary underline underline-offset-4">Back to {template.title}</Link></p>
      <p className="mt-4 max-w-2xl">Say what should be different, and the AI makes a copy for your company. Only your company can open it, and nobody can use it until you approve it.</p>
      {aiIsPrepared() && (
        <p className="mt-4 max-w-2xl border-l-2 pl-3 text-sm">The AI is switched off here, so you get the same prepared changes whatever you ask for.</p>
      )}
      <ChangeTemplate list={list.bind(null, id)} make={make.bind(null, id)} />
    </SignedInPage>
  );
}
