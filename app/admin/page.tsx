import type { Metadata } from 'next';
import Link from 'next/link';
import { SignedInPage } from '@/components/signed-in-page';
import { buttonVariants } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { customers } from '@/lib/customers';
import { showMoney } from '@/lib/forms';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';

export const metadata: Metadata = { title: `Customers – ${siteName}` };

export default async function Customers() {
  const me = await signedIn('admin');
  const list = await customers(me);
  return (
    <SignedInPage me={me} title="Customers">
      {list.length ? (
        <Table className="mt-6">
          <TableHeader>
            <TableRow>
              <TableHead>Company</TableHead><TableHead>Billing contact</TableHead>
              <TableHead className="text-right">Roles ordered</TableHead>
              <TableHead className="text-right">Roles added</TableHead>
              <TableHead className="text-right">Unpaid</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="whitespace-normal">
                  <Link href={`/admin/customers/${c.id}`} className="text-primary underline underline-offset-4">{c.name}</Link>
                </TableCell>
                <TableCell className="whitespace-normal">{c.billingContact}</TableCell>
                <TableCell className="text-right">{c.rolesOrdered}</TableCell>
                <TableCell className="text-right">{c.rolesMade}</TableCell>
                <TableCell className="text-right">{showMoney(c.unpaidPence)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : <p className="mt-4">No customers yet.</p>}
      <Link href="/admin/customers/new" className={buttonVariants({ size: 'lg', className: 'mt-8' })}>Add a customer</Link>
    </SignedInPage>
  );
}
