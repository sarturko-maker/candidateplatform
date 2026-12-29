import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { attempt } from '@/lib/attempt';
import { madeUpNumber } from '@/lib/contract';
import { isId } from '@/lib/forms';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';
import { beforeClock } from '../before-clock';
import { Practice } from './practice';

export const metadata: Metadata = { title: `Practice – ${siteName}` };

export default async function PracticePage({ params }: PageProps<'/candidate/[id]/practice'>) {
  const me = await signedIn('candidate');
  const { id } = await params;
  if (!beforeClock(isId(id) ? await attempt(me, id) : null)) notFound();
  return (
    <div className="flex h-dvh flex-col">
      <header className="flex flex-wrap items-baseline gap-x-6 gap-y-1 border-b px-6 py-3">
        <h1 className="text-lg font-semibold">Practice</h1>
        <p className="text-sm">The clock hasn’t started. Nobody sees what you do here, and it isn’t saved.</p>
        <a href={`/candidate/${id}`} className="ml-auto text-sm text-primary underline underline-offset-4">Back to your test</a>
        <p className="w-full text-sm text-muted-foreground">Try typing over some words and taking some out. To put the original words back, click a change and press “Undo this change”. The magnifying glass above the contract makes it larger, and so does the +.</p>
      </header>
      <main className="min-h-0 flex-1"><Practice address={`/candidate/${id}/practice/contract`} author={madeUpNumber} /></main>
    </div>
  );
}
