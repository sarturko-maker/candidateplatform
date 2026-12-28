import { notFound } from 'next/navigation';
import { writeContract } from '@/lib/contract';
import { isId } from '@/lib/forms';
import { signedIn } from '@/lib/people';
import { wordType } from '@/lib/trial';
import { preview } from '@/lib/versions';
import { whichName } from '../which-name';

// The contract as a candidate gets it, as a Word file.
export async function GET(request: Request, { params }: RouteContext<'/tests/[id]/preview/contract'>) {
  const me = await signedIn('admin', 'company');
  const { id } = await params;
  const found = isId(id) ? await preview(me, id, whichName(new URL(request.url).searchParams.get('name'))) : null;
  if (!found?.copy.contract?.clauses.length) notFound();
  return new Response(await writeContract(found.copy.contract), { headers: { 'Content-Type': wordType, 'Cache-Control': 'no-store' } });
}
