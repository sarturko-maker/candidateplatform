import { openLink } from '@/lib/files';

// Opens a file from a link that lib/files.ts made. The local version only.
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const file = await openLink(query);
  if (!file) return new Response('This link is wrong or has expired.', { status: 404 });
  const name = query.get('name')?.split('/').at(-1);
  return new Response(file, { headers: {
    'Content-Type': 'application/octet-stream',
    'Content-Disposition': `attachment; filename="${name}"`,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  } });
}
