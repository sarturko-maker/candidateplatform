import { expect, test } from 'vitest';
import { refuseStandIns } from '../../lib/stand-ins.ts';

const live = { VERCEL: '1', FILES: 'supabase', SIGN_IN: 'supabase', MAIL: 'resend', AI: 'live', SITE_URL: 'https://site.example' };

test('the site starts on Vercel only when every service is the real one', () => {
  expect(() => refuseStandIns(live)).not.toThrow();
  for (const [name, standIn] of [['FILES', 'local'], ['SIGN_IN', 'local'], ['MAIL', 'outbox'], ['AI', 'prepared'], ['SITE_URL', 'http://localhost:3000']]) {
    expect(() => refuseStandIns({ ...live, [name]: standIn })).toThrow(name);
    expect(() => refuseStandIns({ ...live, [name]: undefined })).toThrow(name);
  }
});

test('the laptop needs none of them', () => {
  expect(() => refuseStandIns({})).not.toThrow();
});
