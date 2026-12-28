import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicPage } from '@/components/public-page';
import { siteName } from '@/lib/site';

export const metadata: Metadata = { title: `How it works – ${siteName}` };

const steps = [
  'You create an account with your work email, and choose or write a test.',
  'You invite a candidate by email.',
  'They redline a one-page contract and reply to a sales manager, in 30 minutes.',
  'Someone on your team marks the answer, using our guide.',
  'You get a one-page result to use at the interview.',
];

export default function HowItWorks() {
  return (
    <PublicPage>
      <h1 className="text-4xl font-semibold tracking-tight">How it works</h1>
      <ol className="mt-6 list-decimal space-y-3 pl-5 text-lg">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <Link href="/" className="mt-8 inline-block text-primary underline underline-offset-4">
        Back to the home page
      </Link>
    </PublicPage>
  );
}
