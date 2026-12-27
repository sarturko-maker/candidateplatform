import { redirect } from 'next/navigation';
import { link } from '@/lib/files';
import { isTrialId, trialFile } from '@/lib/trial';

// Makes a fresh link each time, because a link works for only five minutes.
export async function GET(_: Request, { params }: RouteContext<'/editor/[id]/download'>) {
  const { id } = await params;
  if (!isTrialId(id)) return new Response('No such contract.', { status: 404 });
  redirect(await link(trialFile(id)));
}
