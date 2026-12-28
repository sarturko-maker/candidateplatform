import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { ActionForm, type Outcome } from '@/components/action-form';
import { PublicPage } from '@/components/public-page';
import { Input } from '@/components/ui/input';
import { field, isName } from '@/lib/forms';
import { send } from '@/lib/mail';
import { createAccount, startLinkWorks } from '@/lib/sign-in';
import { siteAddress, siteName } from '@/lib/site';

export const metadata: Metadata = { title: `Create your account – ${siteName}` };

const oneLine = (text: string) => text.replace(/\s+/g, ' '); // These go in an email to the admin.

async function create(_: Outcome, form: FormData): Promise<Outcome> {
  'use server';
  const [name, company] = [oneLine(field(form, 'name')), oneLine(field(form, 'company'))];
  if (!isName(name)) return { problem: 'Give your name, in up to 200 characters.' };
  if (!isName(company)) return { problem: 'Say where you work, in up to 200 characters.' };
  const made = await createAccount(field(form, 'token'), { name, company });
  if ('problem' in made) {
    return { problem: made.problem === 'old link'
      ? 'This link has already been used or is more than an hour old. Ask for a new one.'
      : 'Your address already has an account. Use “Sign in” at the top of the page.' };
  }
  after(async () => {
    for (const to of made.admins) await send({
      to,
      subject: `New company: ${company}`,
      text: `${name} (${made.email}) has created an account for ${company}. It can start its trial now. It can’t open your templates until you approve it:\n\n${siteAddress()}/admin`,
    });
  });
  redirect('/company');
}

// Opening the link uses nothing up, because company mail filters open links
// before people do.
export default async function StartLink({ searchParams }: PageProps<'/start/link'>) {
  const { token } = await searchParams;
  const works = typeof token === 'string' && (await startLinkWorks(token));
  const gap = 'inline-block h-auto w-auto max-w-full rounded-none border-0 border-b-2 border-primary px-1 py-0 align-baseline text-2xl! disabled:border-primary';
  return (
    <PublicPage>
      {works ? (
        <>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">Nice to meet you</h1>
          <ActionForm action={create} button="Continue" wide keep>
            <input type="hidden" name="token" value={token} />
            <p className="mt-4 text-2xl leading-loose">
              I’m <Input name="name" aria-label="Your name" autoComplete="name" size={16} maxLength={200} required className={gap} />{' '}
              and I work at <Input name="company" aria-label="Your company" autoComplete="organization" size={18} maxLength={200} required className={gap} />.
            </p>
          </ActionForm>
        </>
      ) : (
        <>
          <h1 className="text-4xl font-semibold tracking-tight">This link doesn’t work any more</h1>
          <p className="mt-4 text-lg">It has already been used or is more than an hour old.</p>
          <Link href="/" className="mt-8 inline-block text-primary underline underline-offset-4">Ask for a new link</Link>
        </>
      )}
    </PublicPage>
  );
}
