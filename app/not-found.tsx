import Link from 'next/link';
import { siteName } from '@/lib/site';

export default function NotFound() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <p className="font-medium">{siteName}</p>
      <h1 className="mt-10 text-4xl font-semibold tracking-tight">We can’t find that page</h1>
      <p className="mt-4 text-lg">
        The address may be wrong, or the page may belong to someone else.
      </p>
      <Link href="/sign-in" className="mt-8 inline-block text-primary underline underline-offset-4">
        Go to your own pages
      </Link>
    </main>
  );
}
