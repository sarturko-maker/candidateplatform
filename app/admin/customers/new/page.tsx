import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ActionForm, type Outcome } from '@/components/action-form';
import { FormField } from '@/components/form-field';
import { SignedInPage } from '@/components/signed-in-page';
import { addCustomer } from '@/lib/customers';
import { field, isEmail, isName } from '@/lib/forms';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';

export const metadata: Metadata = { title: `Add a customer – ${siteName}` };

async function add(_: Outcome, form: FormData): Promise<Outcome> {
  'use server';
  const me = await signedIn('admin');
  const [company, billingContact, name, email] = ['company', 'billingContact', 'name', 'email'].map((n) => field(form, n));
  if (![company, billingContact, name].every(isName)) return { problem: 'Fill in every box, in up to 200 characters each.' };
  if (!isEmail(email)) return { problem: 'That doesn’t look like an email address.' };
  const id = await addCustomer(me, { company, billingContact, name, email });
  if (!id) return { problem: 'Someone already signs in with that email address.' };
  redirect(`/admin/customers/${id}`);
}

export default async function NewCustomer() {
  const me = await signedIn('admin');
  return (
    <SignedInPage me={me} title="Add a customer">
      <ActionForm action={add} button="Add customer">
        <FormField name="company" label="Company name" maxLength={200} autoComplete="off" required />
        <FormField name="billingContact" label="Billing contact" maxLength={200} autoComplete="off" required
          hint="A name, an email address or both. The company can see this." />
        <FormField name="name" label="First person on their team" maxLength={200} autoComplete="off" required
          hint="They can sign in straight away and add their colleagues." />
        <FormField name="email" label="That person’s email address" type="email" autoComplete="off" required />
      </ActionForm>
    </SignedInPage>
  );
}
