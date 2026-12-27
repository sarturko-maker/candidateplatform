import { expect, test } from 'vitest';
import { refuseStandIns } from '../../lib/stand-ins.ts';

test('the site won’t start on Vercel with a local stand-in', () => {
  expect(() => refuseStandIns({ VERCEL: '1' })).toThrow('FILES');
  expect(() => refuseStandIns({ VERCEL: '1', FILES: 'local' })).toThrow('FILES');
  expect(() => refuseStandIns({ VERCEL: '1', FILES: 'supabase' })).not.toThrow();
  expect(() => refuseStandIns({ FILES: 'local' })).not.toThrow();
});
