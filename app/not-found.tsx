import Link from 'next/link';
import { PublicPage } from '@/components/public-page';

export default function NotFound() {
  return (
    <PublicPage>
      <h1 className="text-4xl font-semibold tracking-tight">We can’t find that page</h1>
      <p className="mt-4 text-lg">
        The address may be wrong, or the page may belong to someone else.
      </p>
      <Link href="/sign-in" className="mt-8 inline-block text-primary underline underline-offset-4">
        Go to your own pages
      </Link>
    </PublicPage>
  );
}
