import type { Metadata } from 'next';
import { revalidatePath } from 'next/cache';
import { notFound } from 'next/navigation';
import { ActionForm, type Outcome } from '@/components/action-form';
import { FormField } from '@/components/form-field';
import { SignedInPage } from '@/components/signed-in-page';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { addOrder, addToTeam, allowCandidates, customer, markPaid, removeFromTeam } from '@/lib/customers';
import { field, isDay, isEmail, isId, isName, pence, showDay, showMoney } from '@/lib/forms';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';

export const metadata: Metadata = { title: `Customer – ${siteName}` };

async function add(companyId: string, _: Outcome, form: FormData): Promise<Outcome> {
  'use server';
  const me = await signedIn('admin');
  if (!isId(companyId) || !(await customer(me, companyId))) notFound();
  const [orderedOn, reference, count] = [field(form, 'orderedOn'), field(form, 'reference'), field(form, 'roles')];
  const amount = pence(field(form, 'amount'));
  if (!isDay(orderedOn)) return { problem: 'Give the date of the order.' };
  if (!/^[1-9]\d{0,2}$/.test(count)) return { problem: 'Give the number of roles, from 1 to 999.' };
  if (amount === null) return { problem: 'Give the amount in pounds, such as 250 or 250.00.' };
  if (reference.length > 200) return { problem: 'Keep the reference to 200 characters.' };
  await addOrder(me, companyId, { orderedOn, roles: Number(count), pence: amount, reference });
  revalidatePath(`/admin/customers/${companyId}`);
  return { done: 'The order has been added.' };
}

async function allow(companyId: string, _: Outcome, form: FormData): Promise<Outcome> {
  'use server';
  const me = await signedIn('admin');
  if (!isId(companyId)) notFound();
  const count = field(form, 'allowed');
  if (!/^\d{1,4}$/.test(count)) return { problem: 'Give a number from 0 to 9999.' };
  await allowCandidates(me, companyId, Number(count));
  revalidatePath(`/admin/customers/${companyId}`);
  return { done: `They can now invite ${Number(count)} in all.` };
}

async function addPerson(companyId: string, _: Outcome, form: FormData): Promise<Outcome> {
  'use server';
  const me = await signedIn('admin');
  if (!isId(companyId) || !(await customer(me, companyId))) notFound();
  const [name, email] = [field(form, 'name'), field(form, 'email')];
  if (!isName(name)) return { problem: 'Give their name, in up to 200 characters.' };
  if (!isEmail(email)) return { problem: 'That doesn’t look like an email address.' };
  if (!(await addToTeam(me, companyId, { name, email }))) return { problem: 'Someone already signs in with that email address.' };
  revalidatePath(`/admin/customers/${companyId}`);
  return { done: `${name} can now sign in with ${email}.` };
}

async function removePerson(companyId: string, id: string) {
  'use server';
  const me = await signedIn('admin');
  if (isId(companyId) && isId(id)) await removeFromTeam(me, companyId, id);
  revalidatePath(`/admin/customers/${companyId}`);
}

async function paid(companyId: string, orderId: string) {
  'use server';
  const me = await signedIn('admin');
  if (isId(orderId)) await markPaid(me, orderId);
  revalidatePath(`/admin/customers/${companyId}`);
}

export default async function CustomerPage({ params }: PageProps<'/admin/customers/[id]'>) {
  const me = await signedIn('admin');
  const { id } = await params;
  const found = isId(id) ? await customer(me, id) : null;
  if (!found) notFound();
  return (
    <SignedInPage me={me} title={found.name}>
      <p className="mt-4">Billing contact: {found.billingContact || 'none'}</p>
      <p className="mt-1">{found.approved ? 'Approved. They can open your templates.' : 'Not approved yet, so they can’t open your templates. You can approve them on the Customers page.'}</p>

      <h2 className="mt-10 text-xl font-semibold">Trial</h2>
      <p className="mt-3">Invited so far: {found.candidatesInvited}</p>
      <ActionForm action={allow.bind(null, id)} button="Save number" minor keep>
        <FormField name="allowed" label="How many people they can invite in all" inputMode="numeric" defaultValue={found.candidatesAllowed} required />
      </ActionForm>

      <h2 className="mt-10 text-xl font-semibold">Team</h2>
      <ul className="mt-3 space-y-2">
        {found.team.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-3">
            {p.name}, {p.email}
            <form action={removePerson.bind(null, id, p.id)}>
              <Button type="submit" variant="outline" size="sm" aria-label={`Remove ${p.name}`}>Remove</Button>
            </form>
          </li>
        ))}
      </ul>
      <ActionForm action={addPerson.bind(null, id)} button="Add to team" minor>
        <FormField name="name" label="Name" maxLength={200} autoComplete="off" required />
        <FormField name="email" label="Email address" type="email" autoComplete="off" required />
      </ActionForm>

      <h2 className="mt-10 text-xl font-semibold">Roles</h2>
      {found.roles.length ? (
        <ul className="mt-3 space-y-1">
          {found.roles.map((r) => <li key={r.id}>{r.jobTitle}, test open until {showDay(r.closesOn)}</li>)}
        </ul>
      ) : <p className="mt-3">None yet.</p>}

      <h2 className="mt-10 text-xl font-semibold">Orders</h2>
      {found.orders.length ? (
        <Table className="mt-3">
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead><TableHead className="text-right">Roles</TableHead>
              <TableHead className="text-right">Amount</TableHead><TableHead>Reference</TableHead><TableHead>Paid</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {found.orders.map((o) => (
              <TableRow key={o.id}>
                <TableCell>{showDay(o.orderedOn)}</TableCell>
                <TableCell className="text-right">{o.roles}</TableCell>
                <TableCell className="text-right">{showMoney(o.pence)}</TableCell>
                <TableCell className="whitespace-normal wrap-anywhere">{o.reference}</TableCell>
                <TableCell>
                  {o.paidOn ? showDay(o.paidOn) : (
                    <form action={paid.bind(null, id, o.id)}>
                      <Button type="submit" variant="outline" size="sm"
                        aria-label={`Mark as paid: order of ${showDay(o.orderedOn)}`}>Mark as paid</Button>
                    </form>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : <p className="mt-3">None yet.</p>}

      <h2 className="mt-10 text-xl font-semibold">Add an order</h2>
      <ActionForm action={add.bind(null, id)} button="Add order">
        <FormField name="orderedOn" label="Date" type="date" required />
        <FormField name="roles" label="Number of roles" inputMode="numeric" defaultValue="1" required />
        <FormField name="amount" label="Amount in pounds" inputMode="decimal" required />
        <FormField name="reference" label="Invoice number or payment link (optional)" maxLength={200} autoComplete="off" />
      </ActionForm>
    </SignedInPage>
  );
}
