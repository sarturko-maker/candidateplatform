import type { Metadata } from 'next';
import { Geist } from 'next/font/google';
import { siteName } from '@/lib/site';
import './globals.css';

// Fetched when the site is built and served from our own address.
const geist = Geist({ subsets: ['latin'], variable: '--font-sans' });

export const metadata: Metadata = {
  title: siteName,
  description: 'See how contracts lawyers work before the interview.',
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={geist.variable}>
      <body>{children}</body>
    </html>
  );
}
