import type { NextConfig } from 'next';
import { companyList } from './lib/own-ai';
import { refuseStandIns } from './lib/stand-ins';

// Read before every build and every start, so either one stops here.
refuseStandIns(process.env);

// The browser may talk to our own site and to the AI companies that candidates can bring a key
// from, and to nothing else. No page loads a script from outside. It covers every page, because
// moving from one to another keeps the rules of the first. Next.js puts small scripts in its
// pages, and the editor's engine is WebAssembly. Development needs a little more.
const developing = process.env.NODE_ENV === 'development';
const policy = [
  "default-src 'self'", `connect-src 'self' ${companyList.map(({ address }) => new URL(address).origin).join(' ')}${developing ? ' ws:' : ''}`,
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${developing ? " 'unsafe-eval'" : ''}`, "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data: blob:",
  "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
].join('; ');

const config: NextConfig = {
  headers: async () => [{ source: '/:path*', headers: [{ key: 'Content-Security-Policy', value: policy }] }],
  // Vercel compresses files itself. On a laptop, compressing the editor's 25 MB
  // engine each time it loads only adds a second or more.
  compress: false,
  // Otherwise `npm run dev` writes what is sent to each form action in the
  // terminal, and that can hold words from someone's documents.
  logging: { serverFunctions: false },
  // While developing, Next.js puts a badge over the "AI chat" button. Errors still show.
  devIndicators: false,
  // Documents are sent with a form. A little over what lib/forms.ts allows.
  experimental: { serverActions: { bodySizeLimit: '4.5mb' } },
};

export default config;
