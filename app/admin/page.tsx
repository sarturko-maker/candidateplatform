import type { Metadata } from 'next';
import { revalidatePath } from 'next/cache';
import Link from 'next/link';
import { after } from 'next/server';
import { SignedInPage } from '@/components/signed-in-page';
import { buttonVariants } from '@/components/ui/button';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { approve, customers, waiting } from '@/lib/customers';
import { isId, showDay, showMoney } from '@/lib/forms';
import { send } from '@/lib/mail';
import { signedIn } from '@/lib/people';
import { siteAddress, siteName } from '@/lib/site';

export const metadata: Metadata = { title: `Customers – ${siteName}` };

async function open(id: string) {
  'use server';
  const me = await signedIn('admin');
  const team = isId(id) ? await approve(me, id) : [];
  after(async () => {
    for (const to of team) await send({
      to,
      subject: `You can now open our templates on ${siteName}`,
      text: `We’ve approved your company, so you can now open our templates:\n\n${siteAddress()}/company/templates`,
    });
  });
  revalidatePath('/admin');
}

export default async function Customers() {
  const me = await signedIn('admin');
  const [list, arrivals] = [await customers(me), await waiting(me)];
  return (
    <SignedInPage me={me} title="Customers">
      {arrivals.length > 0 && (
        <section aria-labelledby="waiting" className="mt-6 rounded-xl border p-6">
          <h2 id="waiting" className="text-xl font-semibold">Waiting for your approval</h2>
          <p className="mt-1 text-muted-foreground">They can use their trial already. Approving a company opens your templates to it, lets it add colleagues, and emails its team.</p>
          <ul className="mt-4 grid gap-4">
            {arrivals.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-6 gap-y-2">
                <p className="mr-auto"><span className="font-medium">{c.name}</span><br />{c.person}, {c.email}, since {showDay(c.since)}</p>
                <form action={open.bind(null, c.id)}><Button type="submit" variant="outline" aria-label={`Approve ${c.name}`}>Approve</Button></form>
              </li>
            ))}
          </ul>
        </section>
      )}
      {list.length ? (
        <Table className="mt-6">
          <TableHeader>
            <TableRow>
              <TableHead>Company</TableHead><TableHead>Templates</TableHead>
              <TableHead className="text-right">Candidates invited</TableHead>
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
                <TableCell>{c.approved ? 'Open' : 'Closed'}</TableCell>
                <TableCell className="text-right">{c.candidatesInvited} of {c.candidatesAllowed}</TableCell>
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
