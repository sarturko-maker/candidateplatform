import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isId } from '@/lib/forms';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';
import { preview } from '@/lib/versions';
import { AskForChange } from '../ask-for-change';
import { PreviewFrame } from '../preview-frame';
import { whichName } from '../which-name';

export const maxDuration = 300;
export const metadata: Metadata = { title: `Preview of the twist – ${siteName}` };

export default async function TwistPreview({ params, searchParams }: PageProps<'/tests/[id]/preview/twist'>) {
  const me = await signedIn('admin', 'company');
  const { id } = await params;
  const which = whichName((await searchParams).name);
  const found = isId(id) ? await preview(me, id, which) : null;
  if (!found) notFound();
  return (
    <PreviewFrame id={id} draft={found.draft} mine={me.kind === 'company'} links={[[`/tests/${id}/preview?name=${which}`, 'Email, files and contract']]}>
      <main className="mx-auto w-full max-w-2xl px-6 py-10">
        <h2 className="text-xl font-semibold">The twist</h2>
        <p className="mt-3 whitespace-pre-wrap wrap-break-word">{found.copy.twist || 'Nothing written yet.'}</p>
        {found.draft && <div className="mt-10 max-w-md border-t"><AskForChange id={id} /></div>}
      </main>
    </PreviewFrame>
  );
}
