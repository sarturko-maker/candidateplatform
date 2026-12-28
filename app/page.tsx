import { after } from 'next/server';
import { PublicPage } from '@/components/public-page';
import { field, isEmail } from '@/lib/forms';
import { send } from '@/lib/mail';
import { makeStartLink } from '@/lib/sign-in';
import { siteName } from '@/lib/site';
import { StartForm, type Asked } from './start-form';

async function start(_: Asked, form: FormData): Promise<Asked> {
  'use server';
  const email = field(form, 'email');
  if (!isEmail(email)) return { problem: 'That doesn’t look like an email address.' };
  // Done after we answer, so that neither the words nor the wait tells a stranger
  // whether this address has an account.
  after(async () => {
    const made = await makeStartLink(email);
    if (made) await send({
      to: made.to,
      subject: made.isNew ? `Create your account on ${siteName}` : `Your link to sign in to ${siteName}`,
      text: `Open this link to ${made.isNew ? 'create your account on' : 'sign in to'} ${siteName}:\n\n${made.link}\n\nIt works once, within an hour. If you didn’t ask for it, ignore this email.`,
    });
  });
  return { sentTo: email };
}

export default function Home() {
  return <PublicPage><StartForm action={start} /></PublicPage>;
}
