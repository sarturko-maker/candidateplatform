// The frame around every page that needs no sign-in.
import Link from 'next/link';
import { Brand } from '@/components/brand';
import { cn } from '@/lib/utils';

export function PublicPage({ wide, children }: { wide?: boolean; children: React.ReactNode }) {
  return (
    <>
      <header className="border-b">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-3.5">
          <Link href="/" className="mr-auto"><Brand /></Link>
          <nav aria-label="Main" className="flex gap-5 text-sm">
            {[['/how-it-works', 'How it works'], ['/demos', 'Demos'], ['/sign-in', 'Sign in']].map(([href, name]) => (
              <Link key={href} href={href} className="underline-offset-4 hover:underline">{name}</Link>
            ))}
          </nav>
        </div>
      </header>
      <main className={cn('mx-auto px-6 py-16', wide ? 'max-w-4xl' : 'max-w-2xl')}>{children}</main>
    </>
  );
}
