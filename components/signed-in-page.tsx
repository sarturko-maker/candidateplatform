// The frame around every page for signed-in people.
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { homes } from '@/lib/people';
import { signOut, type Person } from '@/lib/sign-in';
import { siteName } from '@/lib/site';

const links: Record<Person['kind'], [string, string][]> = {
  candidate: [],
  company: [['/company', 'Roles'], ['/company/team', 'Team']],
  admin: [['/admin', 'Customers'], ['/admin/tests', 'Tests']],
};

async function leave() {
  'use server';
  await signOut();
  redirect('/');
}

export function SignedInPage({ me, title, children }: { me: Person; title: string; children: React.ReactNode }) {
  return (
    <>
      <header className="border-b">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-3">
          <Link href={homes[me.kind]} className="font-medium">{siteName}</Link>
          {links[me.kind].length > 0 && (
            <nav aria-label="Main" className="flex gap-5 text-sm">
              {links[me.kind].map(([href, name]) => (
                <Link key={href} href={href} className="text-primary underline-offset-4 hover:underline">{name}</Link>
              ))}
            </nav>
          )}
          <p className="ml-auto text-sm">{me.name}{me.companyName && `, ${me.companyName}`}</p>
          <form action={leave}>
            <Button type="submit" variant="outline" size="sm">Sign out</Button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-6 py-10">
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        {children}
      </main>
    </>
  );
}
