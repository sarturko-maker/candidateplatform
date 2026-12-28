import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { GuideView } from '@/components/guide-view';
import { SignedInPage } from '@/components/signed-in-page';
import { TestView } from '@/components/test-view';
import { buttonVariants } from '@/components/ui/button';
import { isId } from '@/lib/forms';
import { openTemplate } from '@/lib/open-tests';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';

export const metadata: Metadata = { title: `Template – ${siteName}` };

export default async function Template({ params }: PageProps<'/company/templates/[id]'>) {
  const me = await signedIn('company');
  const { id } = await params;
  const found = isId(id) ? await openTemplate(me, id) : null;
  if (!found) notFound();
  return (
    <SignedInPage me={me} title={found.title}>
      {found.about && <p className="mt-4 text-lg text-muted-foreground">{found.about}</p>}
      <TestView copy={found.copy} />
      <p className="mt-4 text-muted-foreground">This is what a candidate gets. The twist comes only after they hand in the rest.</p>
      {found.live ? (
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href={`/company/roles/new?test=${id}`} className={buttonVariants({ size: 'lg' })}>Use it as it is</Link>
          <Link href={`/company/templates/${id}/change`} className={buttonVariants({ variant: 'outline', size: 'lg' })}>Change it</Link>
        </div>
      ) : <p className="mt-8">We’ve retired this template. Roles that already use it keep it.</p>}
      {found.guide ? <GuideView {...found.guide} /> : <p className="mt-8 text-muted-foreground">Its marking guide opens once you use it, or make a copy.</p>}
    </SignedInPage>
  );
}
