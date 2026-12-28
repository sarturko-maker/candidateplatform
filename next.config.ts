import type { NextConfig } from 'next';
import { refuseStandIns } from './lib/stand-ins';

// Read before every build and every start, so either one stops here.
refuseStandIns(process.env);

const config: NextConfig = {
  // Vercel compresses files itself. On a laptop, compressing the editor's 25 MB
  // engine each time it loads only adds a second or more.
  compress: false,
  // Otherwise `npm run dev` writes what is sent to each form action in the
  // terminal, and that can hold words from someone's documents.
  logging: { serverFunctions: false },
  // Documents are sent with a form. A little over what lib/forms.ts allows.
  experimental: { serverActions: { bodySizeLimit: '4.5mb' } },
};

export default config;
