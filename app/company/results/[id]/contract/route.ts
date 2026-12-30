import { notFound } from 'next/navigation';
import { wordType } from '@/lib/contract';
import { isId } from '@/lib/forms';
import { signedIn } from '@/lib/people';
import { wordFile } from '@/lib/result';

// The contract as the candidate handed it in, with their tracked changes, to open in Word.
export async function GET(_: Request, { params }: RouteContext<'/company/results/[id]/contract'>) {
  const me = await signedIn('company');
  const { id } = await params;
  const file = isId(id) ? await wordFile(me, id) : null;
  if (!file) notFound();
  return new Response(file, { headers: { 'Content-Type': wordType, 'Content-Disposition': 'attachment; filename="contract.docx"', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}
