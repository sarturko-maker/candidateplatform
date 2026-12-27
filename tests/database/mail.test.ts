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
