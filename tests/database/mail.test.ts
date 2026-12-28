import { randomUUID } from 'node:crypto';
import { afterEach, expect, test, vi } from 'vitest';
import { outbox, send } from '@/lib/mail';

afterEach(() => { vi.unstubAllEnvs(); });

test('an email is kept for the outbox page', async () => {
  const to = `${randomUUID()}@people.example`;
  await send({ to, subject: 'Hello', text: 'First line\nSecond line' });
  expect((await outbox())!.find((email) => email.to === to))
    .toMatchObject({ to, subject: 'Hello', text: 'First line\nSecond line' });
});

test('there is no outbox on Vercel, or when emails are really sent', async () => {
  vi.stubEnv('VERCEL', '1');
  expect(await outbox()).toBeNull();
  vi.stubEnv('VERCEL', '');
  vi.stubEnv('MAIL', 'resend');
  expect(await outbox()).toBeNull();
});

test('there is no outbox when the database is on another computer, or isn’t set', async () => {
  for (const address of ['postgres://site:site@db.example:5432/site', 'postgres://localhost.example/site', '']) {
    vi.stubEnv('DATABASE_URL', address);
    expect(await outbox(), address).toBeNull();
  }
});
