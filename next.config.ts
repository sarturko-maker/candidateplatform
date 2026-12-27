import type { NextConfig } from 'next';
import { refuseStandIns } from './lib/stand-ins';

// Read before every build and every start, so either one stops here.
refuseStandIns(process.env);

const config: NextConfig = {
  // Vercel compresses files itself. On a laptop, compressing the editor's 25 MB
  // engine each time it loads only adds a second or more.
  compress: false,
};

export default config;
