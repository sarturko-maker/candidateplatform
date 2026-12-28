import type { Metadata } from 'next';
import Link from 'next/link';
import { SignedInPage } from '@/components/signed-in-page';
import { buttonVariants } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';
import { versions } from '@/lib/versions';
import { kindNames, stateNames } from './state-names';

export const metadata: Metadata = { title: `Tests – ${siteName}` };

export default async function Tests() {
  const me = await signedIn('admin');
  const list = await versions(me);
  return (
    <SignedInPage me={me} title="Tests">
      {list.length ? (
        <Table className="mt-6">
          <TableHeader>
            <TableRow>
              <TableHead>Test</TableHead><TableHead>Kind</TableHead><TableHead>State</TableHead>
              <TableHead className="text-right">Candidates</TableHead>
              <TableHead className="text-right">Names left</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.map((v) => (
              <TableRow key={v.id}>
                <TableCell className="whitespace-normal">
                  <Link href={`/admin/tests/${v.id}`} className="text-primary underline underline-offset-4">{v.title}</Link>
                </TableCell>
                <TableCell>{kindNames[v.kind]}</TableCell>
                <TableCell>{stateNames[v.state]}</TableCell>
                <TableCell className="text-right">{v.candidates}</TableCell>
                <TableCell className="text-right">{v.namesLeft}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : <p className="mt-4">No tests yet.</p>}
      <Link href="/admin/tests/new" className={buttonVariants({ size: 'lg', className: 'mt-8' })}>Write a test</Link>
    </SignedInPage>
  );
}
