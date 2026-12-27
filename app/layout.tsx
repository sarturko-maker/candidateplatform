import type { Metadata } from 'next';
import { GeistSans } from 'geist/font/sans';
import { siteName } from '@/lib/site';
import './globals.css';

export const metadata: Metadata = {
  title: siteName,
  description: 'See how contracts lawyers work before the interview.',
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={GeistSans.variable}>
      <body>{children}</body>
    </html>
  );
}
