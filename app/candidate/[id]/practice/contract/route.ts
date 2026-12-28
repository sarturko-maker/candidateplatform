import { notFound } from 'next/navigation';
import { attempt } from '@/lib/attempt';
import { wordType, writeContract } from '@/lib/contract';
import { isId } from '@/lib/forms';
import { signedIn } from '@/lib/people';
import { sampleContract } from '@/lib/sample-contract';
import { beforeClock } from '../../before-clock';

// A made-up contract to practise on, which has nothing to do with the test.
export async function GET(_: Request, { params }: RouteContext<'/candidate/[id]/practice/contract'>) {
  const me = await signedIn('candidate');
  const { id } = await params;
  if (!beforeClock(isId(id) ? await attempt(me, id) : null)) notFound();
  return new Response(await writeContract(sampleContract), { headers: { 'Content-Type': wordType, 'Cache-Control': 'no-store' } });
}
