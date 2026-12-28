import type { Metadata } from 'next';
import Link from 'next/link';
import { SignedInPage } from '@/components/signed-in-page';
import { buttonVariants } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';
import { versions } from '@/lib/versions';
import { forWhom, stateNames } from './state-names';

export const metadata: Metadata = { title: `Tests – ${siteName}` };

export default async function Tests() {
  const me = await signedIn('admin', 'company');
  const list = await versions(me);
  const mine = me.kind === 'company';
  return (
    <SignedInPage me={me} title="Tests">
      {list.length ? (
        <Table className="mt-6">
          <TableHeader>
            <TableRow>
              <TableHead>Test</TableHead>{!mine && <TableHead>Kind</TableHead>}<TableHead>State</TableHead>
              <TableHead className="text-right">Candidates</TableHead>
              {!mine && <TableHead className="text-right">Names left</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.map((v) => (
              <TableRow key={v.id}>
                <TableCell className="whitespace-normal">
                  <Link href={`/tests/${v.id}`} className="text-primary underline underline-offset-4">{v.title}</Link>
                </TableCell>
                {!mine && <TableCell className="whitespace-normal">{forWhom(v)}</TableCell>}
                <TableCell>{mine && v.state === 'live' ? 'Approved' : stateNames[v.state]}</TableCell>
                <TableCell className="text-right">{v.candidates}</TableCell>
                {!mine && <TableCell className="text-right">{v.namesLeft}</TableCell>}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : <p className="mt-4">{mine ? 'You haven’t written any tests yet.' : 'No tests yet.'}</p>}
      <Link href="/tests/new" className={buttonVariants({ size: 'lg', className: 'mt-8' })}>Write a test</Link>
      {mine && <p className="mt-6">Or <Link href="/company/templates" className="text-primary underline underline-offset-4">start from a template</Link>.</p>}
    </SignedInPage>
  );
}
