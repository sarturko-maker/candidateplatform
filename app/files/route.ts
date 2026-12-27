import { mayOpen } from '@/lib/file-access';
import { openLink } from '@/lib/files';
import { currentPerson } from '@/lib/sign-in';

// Opens a file from a link that lib/files.ts made, if this person may see it.
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const allowed = await mayOpen(await currentPerson(), query.get('name') ?? '');
  const file = allowed ? await openLink(query) : null;
  if (!file) return new Response('This link is wrong or has expired.', { status: 404 });
  const name = query.get('name')?.split('/').at(-1);
  return new Response(file, { headers: {
    'Content-Type': 'application/octet-stream',
    'Content-Disposition': `attachment; filename="${name}"`,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  } });
}
