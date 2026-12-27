import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { get } from '@/lib/files';
import { siteName } from '@/lib/site';
import { isTrialId, trialAuthor, trialFile } from '@/lib/trial';
import { Trial } from './trial';

export const metadata: Metadata = { title: `Try the editor – ${siteName}` };

export default async function EditorTrial({ params }: PageProps<'/editor/[id]'>) {
  const { id } = await params;
  if (!isTrialId(id) || !(await get(trialFile(id)))) notFound();
  return <Trial id={id} author={trialAuthor} />;
}
