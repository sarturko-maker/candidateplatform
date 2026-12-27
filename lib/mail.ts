// Sends email. This is the local version, which sends nothing. It keeps each
// email in the database for the page at /outbox. Resend comes in chunk 11.
import { asSystem } from './db.ts';

if ((process.env.MAIL || 'outbox') !== 'outbox') {
  throw new Error('MAIL can only be "outbox" until Resend is connected.');
}

export type Email = { to: string; subject: string; text: string };

export async function send({ to, subject, text }: Email) {
  await asSystem((db) => db.query(
    'insert into local.outbox (recipient, subject, body) values ($1, $2, $3)', [to, subject, text]));
}

// The latest emails, newest first. Null anywhere but on the laptop, because
// whoever can read them can sign in as anyone.
export async function outbox(): Promise<(Email & { id: string; at: Date })[] | null> {
  if (process.env.VERCEL || (process.env.MAIL || 'outbox') !== 'outbox') return null;
  const { rows } = await asSystem((db) => db.query(
    'select id, at, recipient as "to", subject, body as text from local.outbox order by id desc limit 50'));
  return rows;
}
