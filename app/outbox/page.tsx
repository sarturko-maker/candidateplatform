import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { outbox } from '@/lib/mail';
import { siteName } from '@/lib/site';

export const metadata: Metadata = { title: `Outbox – ${siteName}` };

export default async function Outbox() {
  await connection(); // Read it now, and not when the site was built.
  const emails = await outbox();
  if (!emails) notFound();
  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <p className="font-medium">{siteName}</p>
      <h1 className="mt-10 text-4xl font-semibold tracking-tight">Outbox</h1>
      <p className="mt-4 text-lg">
        These emails were never sent. This page is only on the laptop, and shows what people would have received.
      </p>
      {!emails.length && <p className="mt-8">Nothing yet.</p>}
      {emails.map(({ id, to, subject, text, at }) => (
        <article key={id} aria-label={`${subject}, to ${to}`} className="mt-8 rounded-lg border p-5">
          <h2 className="font-medium">{subject}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            To {to}, {at.toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/London' })}
          </p>
          <p className="mt-4 whitespace-pre-wrap wrap-break-word">
            {text.split(/(https?:\/\/\S+)/).map((part, i) => (i % 2
              ? <a key={i} href={part} className="text-primary underline underline-offset-4">{part}</a>
              : part))}
          </p>
        </article>
      ))}
    </main>
  );
}
