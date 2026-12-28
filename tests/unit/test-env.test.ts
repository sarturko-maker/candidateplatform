import nextEnv from '@next/env';
import { expect, test, vi } from 'vitest';
import config from '@/next.config';

test('the checks never use the real AI or the owner’s key', async () => {
  // As if .env.local had switched the real AI on.
  process.env.AI = 'live';
  process.env.AI_KEY = 'made-up-key';
  vi.resetModules();
  await import('../../scripts/test-env.ts');
  expect(process.env.AI).toBe('prepared');
  expect(process.env.AI_KEY === '').toBe(true); // Never prints the key if this fails.

  // When the site starts, Next.js reads .env.local again. It must not bring the key back.
  const contents = 'AI=live\nAI_KEY=made-up-key\n';
  nextEnv.processEnv([{ path: '.env.local', contents, env: {} }], '.', console, true);
  expect(process.env.AI).toBe('prepared');
  expect(process.env.AI_KEY === '').toBe(true);
});

test('`npm run dev` doesn’t write what is sent to a form in the terminal', () => {
  expect(config.logging).toMatchObject({ serverFunctions: false });
});
