// The frame around every page for signed-in people.
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Brand } from '@/components/brand';
import { Button } from '@/components/ui/button';
import { homes } from '@/lib/people';
import { signOut, type Person } from '@/lib/sign-in';
import { cn } from '@/lib/utils';

const links: Record<Person['kind'], [string, string][]> = {
  candidate: [],
  company: [['/company', 'Home'], ['/tests', 'Tests'], ['/company/templates', 'Templates'], ['/company/team', 'Team']],
  admin: [['/admin', 'Customers'], ['/tests', 'Tests']],
};

async function leave() {
  'use server';
  await signOut();
  redirect('/');
}

// `big` is for a home page, where the title is a greeting. `note` goes above the title.
export function SignedInPage({ me, title, big, note, children }: { me: Person; title: string; big?: boolean; note?: React.ReactNode; children: React.ReactNode }) {
  return (
    <>
      <header className="border-b print:hidden">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-3">
          <Link href={homes[me.kind]}><Brand /></Link>
          {links[me.kind].length > 0 && (
            <nav aria-label="Main" className="flex gap-5 text-sm">
              {links[me.kind].map(([href, name]) => (
                <Link key={href} href={href} className="underline-offset-4 hover:underline">{name}</Link>
              ))}
            </nav>
          )}
          <p className="ml-auto text-sm">{me.name}{me.companyName && `, ${me.companyName}`}</p>
          <form action={leave}>
            <Button type="submit" variant="outline" size="sm">Sign out</Button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-6 py-10 print:max-w-none print:p-0">
        {note}
        <h1 className={cn('font-semibold tracking-tight', big ? 'mt-8 text-center text-4xl sm:text-5xl' : 'text-3xl')}>{title}</h1>
        {children}
      </main>
    </>
  );
}
