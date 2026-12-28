import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SignedInPage } from '@/components/signed-in-page';
import { role } from '@/lib/company';
import { isId, showDay } from '@/lib/forms';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';

export const metadata: Metadata = { title: `Role – ${siteName}` };

export default async function RolePage({ params }: PageProps<'/company/roles/[id]'>) {
  const me = await signedIn('company');
  const { id } = await params;
  const found = isId(id) ? await role(me, id) : undefined;
  if (!found) notFound();
  return (
    <SignedInPage me={me} title={found.jobTitle}>
      <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-8 gap-y-3">
        <dt className="text-muted-foreground">Test</dt><dd>
          <Link href={found.ownTest ? `/tests/${found.testId}` : `/company/templates/${found.testId}`} className="text-primary underline underline-offset-4">{found.test}</Link>
          <span className="block text-sm text-muted-foreground">Open it to see the marking guide.</span>
        </dd>
        <dt className="text-muted-foreground">They can take the test until</dt><dd>{showDay(found.closesOn)}</dd>
        <dt className="text-muted-foreground">Results deleted on</dt><dd>{showDay(found.deleteOn)}</dd>
      </dl>
    </SignedInPage>
  );
}
