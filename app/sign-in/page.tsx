import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { ActionForm, type Outcome } from '@/components/action-form';
import { FormField } from '@/components/form-field';
import { field, isEmail } from '@/lib/forms';
import { send } from '@/lib/mail';
import { homes } from '@/lib/people';
import { currentPerson, makeLink } from '@/lib/sign-in';
import { siteName } from '@/lib/site';

export const metadata: Metadata = { title: `Sign in – ${siteName}` };

async function askForLink(_: Outcome, form: FormData): Promise<Outcome> {
  'use server';
  const email = field(form, 'email');
  if (!isEmail(email)) return { problem: 'That doesn’t look like an email address.' };
  // Done after we answer, so that neither the words nor the wait tells a stranger
  // whether this address has an account.
  after(async () => {
    const made = await makeLink(email);
    if (made) await send({
      to: made.to,
      subject: `Your link to sign in to ${siteName}`,
      text: `Open this link to sign in to ${siteName}:\n\n${made.link}\n\nIt works once, within an hour. If you didn’t ask for it, ignore this email.`,
    });
  });
  return { done: `If ${email} has an account, we have sent a link to it. The link works once, within an hour. You can ask for five an hour.` };
}

export default async function SignIn() {
  const me = await currentPerson();
  if (me) redirect(homes[me.kind]);
  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <p className="font-medium">{siteName}</p>
      <h1 className="mt-10 text-4xl font-semibold tracking-tight">Sign in</h1>
      <p className="mt-4 text-lg">We’ll email you a link. There is no password.</p>
      <ActionForm action={askForLink} button="Email me a link">
        <FormField name="email" label="Email address" type="email" autoComplete="email" required />
      </ActionForm>
    </main>
  );
}
