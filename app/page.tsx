import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { siteName } from '@/lib/site';

export default function Home() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <div className="flex items-baseline justify-between">
        <p className="font-medium">{siteName}</p>
        <Link href="/sign-in" className="text-primary underline underline-offset-4">Sign in</Link>
      </div>
      <h1 className="mt-10 text-4xl font-semibold tracking-tight">
        See how a contracts lawyer works before the interview
      </h1>
      <p className="mt-4 text-lg">
        Candidates redline a one-page contract against the clock. A person marks the answer.
      </p>
      <Link href="/how-it-works" className={buttonVariants({ size: 'lg', className: 'mt-8' })}>
        How it works
      </Link>
    </main>
  );
}
