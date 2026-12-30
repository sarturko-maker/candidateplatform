import { notFound } from 'next/navigation';
import { contractOf } from '@/lib/attempt';
import { wordType } from '@/lib/contract';
import { isId } from '@/lib/forms';
import { signedIn } from '@/lib/people';
import { currentParagraphs } from '@/lib/redline';

// The contract as last saved, once the clock has started, how much time is left and how many saves there have been.
// With ?as=words it is the wording as it now stands, a line for each paragraph, for a candidate's own AI.
export async function GET(request: Request, { params }: RouteContext<'/candidate/[id]/contract'>) {
  const me = await signedIn('candidate');
  const { id } = await params;
  const found = isId(id) ? await contractOf(me, id) : null;
  if (!found) notFound();
  if (new URL(request.url).searchParams.get('as') === 'words') return Response.json(await currentParagraphs(found.file), { headers: { 'Cache-Control': 'no-store' } });
  return new Response(found.file, { headers: { 'Content-Type': wordType, 'Cache-Control': 'no-store', 'x-time-left': String(found.msLeft), 'x-saves': String(found.saves) } });
}
