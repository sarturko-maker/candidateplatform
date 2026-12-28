// Points everything at the checks' own database, so that they never wipe what
// the owner is trying out. Import this before anything that uses lib/db.ts.
import { existsSync } from 'node:fs';

if (existsSync('.env.local')) process.loadEnvFile('.env.local');

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith('_test')) {
  throw new Error('Set TEST_DATABASE_URL in .env.local to a database whose name ends in _test.');
}
process.env.DATABASE_URL = url;

// The same goes for files.
process.env.FILES = 'local';
process.env.FILES_FOLDER = '.data/test-files';

// And for sign-in and email. The browser tests run the site at this address.
process.env.SIGN_IN = 'local';
process.env.MAIL = 'outbox';
process.env.SITE_URL = 'http://localhost:3100';

// Never the real AI, which costs money and gives a different answer each time.
// The key is emptied and not deleted, or Next.js would read it from .env.local again.
process.env.AI = 'prepared';
process.env.AI_KEY = '';
