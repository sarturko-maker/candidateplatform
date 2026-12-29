import { notFound } from 'next/navigation';
import { contractOf } from '@/lib/attempt';
import { wordType } from '@/lib/contract';
import { isId } from '@/lib/forms';
import { signedIn } from '@/lib/people';

// The contract as last saved, once the clock has started, how much time is left and how many saves there have been.
export async function GET(_: Request, { params }: RouteContext<'/candidate/[id]/contract'>) {
  const me = await signedIn('candidate');
  const { id } = await params;
  const found = isId(id) ? await contractOf(me, id) : null;
  if (!found) notFound();
  return new Response(found.file, { headers: { 'Content-Type': wordType, 'Cache-Control': 'no-store', 'x-time-left': String(found.msLeft), 'x-saves': String(found.saves) } });
}
