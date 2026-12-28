import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PublicPage } from '@/components/public-page';
import { TestView } from '@/components/test-view';
import { isId } from '@/lib/forms';
import { openDemo } from '@/lib/open-tests';
import { siteName } from '@/lib/site';

export const metadata: Metadata = { title: `Demo – ${siteName}` };

export default async function Demo({ params }: PageProps<'/demos/[id]'>) {
  const { id } = await params;
  const found = isId(id) ? await openDemo(id) : null;
  if (!found) notFound();
  return (
    <PublicPage wide>
      <h1 className="text-4xl font-semibold tracking-tight">{found.title}</h1>
      <p className="mt-4 text-lg">{found.about} A candidate gets the twist only after handing in the rest.</p>
      <TestView copy={found.copy} />
      <Link href="/demos" className="mt-8 inline-block text-primary underline underline-offset-4">All demos</Link>
    </PublicPage>
  );
}
