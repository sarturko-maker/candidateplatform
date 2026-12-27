import type { Metadata } from 'next';
import Link from 'next/link';
import { SignedInPage } from '@/components/signed-in-page';
import { buttonVariants } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { roles } from '@/lib/company';
import { showDay } from '@/lib/forms';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';

export const metadata: Metadata = { title: `Roles – ${siteName}` };

export default async function Roles() {
  const me = await signedIn('company');
  const list = await roles(me);
  return (
    <SignedInPage me={me} title="Roles">
      {list.length ? (
        <Table className="mt-6">
          <TableHeader>
            <TableRow><TableHead>Job title</TableHead><TableHead>Test</TableHead><TableHead>Closes</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {list.map((role) => (
              <TableRow key={role.id}>
                <TableCell className="whitespace-normal">
                  <Link href={`/company/roles/${role.id}`} className="text-primary underline underline-offset-4">{role.jobTitle}</Link>
                </TableCell>
                <TableCell className="whitespace-normal">{role.test}</TableCell>
                <TableCell>{showDay(role.closesOn)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : <p className="mt-4">You haven’t added a role yet.</p>}
      <Link href="/company/roles/new" className={buttonVariants({ size: 'lg', className: 'mt-8' })}>Add a role</Link>
    </SignedInPage>
  );
}
