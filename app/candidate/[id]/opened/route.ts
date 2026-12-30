import { notFound } from 'next/navigation';
import { openFile } from '@/lib/attempt';
import { isId, readBody } from '@/lib/forms';
import { signedIn } from '@/lib/people';

// The candidate has opened a file. The database keeps the first time for each one, while the
// clock is running, and ignores any other name, the email's included.
export async function POST(request: Request, { params }: RouteContext<'/candidate/[id]/opened'>) {
  const me = await signedIn('candidate');
  const { id } = await params;
  if (!isId(id)) notFound();
  const file = await readBody(request, 1000).then(async (body) => JSON.parse(await body!.text())?.file).catch(() => null);
  if (typeof file !== 'string') return new Response('That can’t be recorded.', { status: 400 });
  return new Response(null, { status: (await openFile(me, id, file)) ? 204 : 200 });
}
