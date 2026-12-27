import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActionForm, type Outcome } from '@/components/action-form';
import { field } from '@/lib/forms';
import { homes } from '@/lib/people';
import { currentPerson, useLink } from '@/lib/sign-in';
import { siteName } from '@/lib/site';

export const metadata: Metadata = { title: `Sign in – ${siteName}` };

async function signIn(_: Outcome, form: FormData): Promise<Outcome> {
  'use server';
  if (!(await useLink(field(form, 'token')))) {
    return { problem: 'This link has already been used or is more than an hour old. Ask for a new one.' };
  }
  redirect(homes[(await currentPerson())!.kind]);
}

// Company mail filters open links before people do. So opening the link only
// shows a button, and pressing the button uses it.
export default async function OpenLink({ searchParams }: PageProps<'/sign-in/link'>) {
  const { token } = await searchParams;
  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <p className="font-medium">{siteName}</p>
      <h1 className="mt-10 text-4xl font-semibold tracking-tight">Sign in</h1>
      <p className="mt-4 text-lg">Press the button to sign in on this computer.</p>
      <ActionForm action={signIn} button="Sign in">
        <input type="hidden" name="token" value={typeof token === 'string' ? token : ''} />
      </ActionForm>
      <Link href="/sign-in" className="mt-8 inline-block text-primary underline underline-offset-4">
        Ask for a new link
      </Link>
    </main>
  );
}
