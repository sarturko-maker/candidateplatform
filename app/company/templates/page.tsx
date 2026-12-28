import type { Metadata } from 'next';
import Link from 'next/link';
import { ContactUs } from '@/components/contact-us';
import { SignedInPage } from '@/components/signed-in-page';
import { TestList } from '@/components/test-list';
import { standing, testsToChoose } from '@/lib/company';
import { demos } from '@/lib/open-tests';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';

export const metadata: Metadata = { title: `Templates – ${siteName}` };

export default async function Templates() {
  const me = await signedIn('company');
  const { approved } = await standing(me);
  const [templates, examples] = [(await testsToChoose(me)).filter((t) => t.kind === 'template'), approved ? [] : await demos()];
  return (
    <SignedInPage me={me} title="Templates">
      {approved ? (
        <>
          <p className="mt-4 text-lg text-muted-foreground">Each one takes a candidate 30 minutes.</p>
          {templates.length ? <TestList under="/company/templates" tests={templates} /> : <p className="mt-8">There are no templates yet.</p>}
        </>
      ) : (
        <>
          <p className="mt-4 max-w-2xl text-lg">These are real tests, so we check each company before we open them. We’ll email you when yours is approved. Until then you can <Link href="/tests/new" className="underline underline-offset-4">write your own test</Link>, or look at a demo.</p>
          {examples.length > 0 && <><h2 className="mt-10 text-xl font-semibold">Demos</h2><TestList under="/demos" tests={examples} /></>}
        </>
      )}
      <ContactUs />
    </SignedInPage>
  );
}
