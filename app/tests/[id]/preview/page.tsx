import { createHash } from 'node:crypto';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { madeUpNumber } from '@/lib/contract';
import { isId } from '@/lib/forms';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';
import { preview } from '@/lib/versions';
import { AskForChange } from './ask-for-change';
import { ContractPreview } from './contract-preview';
import { PreviewFrame } from './preview-frame';
import { whichName } from './which-name';

export const maxDuration = 300; // Seconds. A change by the AI can take a few minutes.
export const metadata: Metadata = { title: `Preview – ${siteName}` };

// The first part of the test: the email, the files and the contract. The twist
// has a page of its own, because a candidate gets it later.
export default async function Preview({ params, searchParams }: PageProps<'/tests/[id]/preview'>) {
  const me = await signedIn('admin', 'company');
  const { id } = await params;
  const which = whichName((await searchParams).name);
  const found = isId(id) ? await preview(me, id, which) : null;
  if (!found) notFound();
  const { copy, names, draft } = found;
  // Opens the contract again once its words have changed.
  const words = createHash('sha256').update(JSON.stringify(copy.contract)).digest('hex').slice(0, 12);
  const page = `/tests/${id}/preview`;
  const links: [string, string][] = [[`${page}/twist?name=${which}`, 'The twist']];
  if (names > 1) links.unshift([`${page}?name=${(which % names) + 1}`, 'Another name for the other side']);
  const papers = [{ name: 'Email from the sales manager', text: copy.email }, ...copy.files];
  return (
    <PreviewFrame id={id} draft={draft} mine={me.kind === 'company'} links={links}>
      <main className="flex min-h-0 flex-1">
        <div className="flex w-72 shrink-0 flex-col border-r">
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            <p className="text-sm">You act for: {copy.actsFor || 'nobody yet'}</p>
            {papers.map(({ name, text }, i) => (
              <details key={name} open={i === 0} className="mt-4">
                <summary className="cursor-pointer font-medium">{name}</summary>
                <p className="mt-2 text-sm whitespace-pre-wrap wrap-break-word">{text || 'Empty'}</p>
              </details>
            ))}
          </div>
          {draft && <div className="border-t px-5 pb-4"><AskForChange id={id} /></div>}
        </div>
        <div className="min-w-0 flex-1">
          {copy.contract?.clauses.length
            ? <ContractPreview key={`${which} ${words}`} address={`${page}/contract?name=${which}`} author={madeUpNumber} />
            : <p className="p-6">The contract has no clauses yet.</p>}
        </div>
      </main>
    </PreviewFrame>
  );
}
