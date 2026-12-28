import { expect, test } from 'vitest';
import { problems } from '../../scripts/boundaries.ts';

test.each([
  [`import { Pool } from 'pg';`],
  [`import type { PoolClient } from "pg";`],
  [`export { Pool } from 'pg';`],
  [`const pg = await import('pg');`],
  [`const pg = require('pg');`],
  [`import { createClient } from '@supabase/supabase-js';`],
  [`import { Resend } from 'resend';`],
  [`import Anthropic from '@anthropic-ai/sdk';`],
  [`import { writeFile } from 'node:fs/promises';`],
  [`import {\n  readFile,\n  writeFile,\n} from 'fs/promises';`],
  [`import fs from 'fs';`],
  [`import * as fs from 'node:fs';`],
  [`import 'fs';`],
])('a page may not contain %s', (code) => {
  expect(problems('app/page.tsx', code)).toHaveLength(1);
});

test.each([
  ['lib/db.ts', `import { Pool } from 'pg';`],
  ['lib/files.ts', `import { writeFile } from 'node:fs/promises';`],
  ['lib/mail.ts', `import { Resend } from 'resend';`],
  ['app/page.tsx', `import Link from 'next/link';\nimport { asPerson } from '@/lib/db';`],
  ['scripts/a.ts', `import { readFileSync, readdirSync as list } from 'node:fs';`],
])('%s may contain %s', (file, code) => {
  expect(problems(file, code)).toEqual([]);
});

test('one connector may not use another connector’s package', () => {
  expect(problems('lib/mail.ts', `import { Pool } from 'pg';`)).toHaveLength(1);
});

test('only sign-in, email, timed jobs and the admin’s tools may skip the access rules', () => {
  const code = `import { asSystem } from '@/lib/db';`;
  for (const file of ['app/company/page.tsx', 'app/admin/page.tsx', 'lib/company.ts', 'components/a.tsx']) {
    expect(problems(file, code), file).toHaveLength(1);
  }
  for (const file of ['lib/sign-in.ts', 'lib/mail.ts', 'lib/admin.ts', 'app/api/jobs/route.ts', 'tests/world.ts']) {
    expect(problems(file, code), file).toEqual([]);
  }
});
