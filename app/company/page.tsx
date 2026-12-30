import { LayoutTemplate, PencilLine } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ContactUs } from '@/components/contact-us';
import { SignedInPage } from '@/components/signed-in-page';
import { roles, standing } from '@/lib/company';
import { showDay } from '@/lib/forms';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';

export const metadata: Metadata = { title: `Home – ${siteName}` };

const tile = 'block rounded-3xl border border-transparent bg-muted p-8 hover:border-input';

export default async function CompanyHome() {
  const me = await signedIn('company');
  const [list, { allowed, left }] = [await roles(me), await standing(me)];
  return (
    <SignedInPage me={me} title={`Hello, ${me.name.split(' ')[0]}`} big>
      <p className="mt-4 text-center text-lg text-muted-foreground">How would you like to start?</p>
      <div className="mt-12 grid gap-5 sm:grid-cols-2">
        <Link href="/tests/new" className={tile}>
          <PencilLine aria-hidden strokeWidth={1.5} className="size-11" />
          <h2 className="mt-8 text-2xl font-semibold tracking-tight">Create your own test</h2>
          <p className="mt-2 text-foreground/75">Say what you need, or drop in your playbook. AI writes it and you approve it.</p>
        </Link>
        <Link href="/company/templates" className={tile}>
          <LayoutTemplate aria-hidden strokeWidth={1.5} className="size-11" />
          <h2 className="mt-8 text-2xl font-semibold tracking-tight">Use a template</h2>
          <p className="mt-2 text-foreground/75">Start from a test that a lawyer has written.</p>
        </Link>
      </div>

      {list.length > 0 && (
        <>
          <h2 className="mt-14 text-xl font-semibold">Your roles</h2>
          <ul className="mt-4 border-t">
            {list.map((role) => (
              <li key={role.id} className="border-b">
                <Link href={`/company/roles/${role.id}`} className="flex flex-wrap gap-x-6 gap-y-1 px-1 py-4 hover:bg-muted">
                  <span className="mr-auto font-medium">{role.jobTitle}</span>
                  {role.waiting > 0 && <span className="font-medium">{role.waiting === 1 ? 'One candidate is' : `${role.waiting} candidates are`} waiting for your answer</span>}
                  {role.answers > 0 && <span className="font-medium">{role.answers === 1 ? 'One answer is' : `${role.answers} answers are`} in</span>}
                  <span className="text-foreground/75">Test open until {showDay(role.closesOn)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="mt-14 text-center">
        {left ? `Your free trial has ${left} of ${allowed} candidates left.` : `You have used all ${allowed} candidates in your free trial. Contact us to invite more.`}
      </p>
      <ContactUs />
    </SignedInPage>
  );
}
