import { notFound } from 'next/navigation';
import { isId } from '@/lib/forms';
import { signedIn } from '@/lib/people';
import { account } from '@/lib/result';

// Asks the AI for its account of an answer, if there isn't one yet. The page asks for this
// itself, so that the rest of the result never waits for an AI.
export async function POST(_: Request, { params }: RouteContext<'/company/results/[id]/account'>) {
  const me = await signedIn('company');
  const { id } = await params;
  const now = isId(id) ? await account(me, id) : null;
  if (!now) notFound();
  return Response.json(now, { headers: { 'Cache-Control': 'no-store' } });
}
