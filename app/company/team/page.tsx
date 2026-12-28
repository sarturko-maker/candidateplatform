import type { Metadata } from 'next';
import { revalidatePath } from 'next/cache';
import { ActionForm, type Outcome } from '@/components/action-form';
import { FormField } from '@/components/form-field';
import { SignedInPage } from '@/components/signed-in-page';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { addTeammate, removeTeammate, standing, team } from '@/lib/company';
import { field, isEmail, isId, isName } from '@/lib/forms';
import { signedIn } from '@/lib/people';
import { siteAddress, siteName } from '@/lib/site';

export const metadata: Metadata = { title: `Team – ${siteName}` };

async function add(_: Outcome, form: FormData): Promise<Outcome> {
  'use server';
  const me = await signedIn('company');
  if (!(await standing(me)).approved) return { problem: 'You can add colleagues once we’ve approved your company.' };
  const [name, email] = [field(form, 'name'), field(form, 'email')];
  if (!isName(name)) return { problem: 'Give their name, in up to 200 characters.' };
  if (!isEmail(email)) return { problem: 'That doesn’t look like an email address.' };
  if (!(await addTeammate(me, { name, email }))) {
    return { problem: 'We can’t add that address. Check it, or ask us for help.' };
  }
  revalidatePath('/company/team');
  return { done: `${name} can now sign in at ${siteAddress()}/sign-in with ${email}. We haven’t emailed them, so please let them know.` };
}

async function remove(id: string) {
  'use server';
  const me = await signedIn('company');
  if (isId(id)) await removeTeammate(me, id);
  revalidatePath('/company/team');
}

export default async function Team() {
  const me = await signedIn('company');
  const [people, { approved }] = [await team(me), await standing(me)];
  return (
    <SignedInPage me={me} title="Team">
      <p className="mt-4">Everyone here can see and do the same things for {me.companyName}.</p>
      <Table className="mt-6">
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead><TableHead>Email address</TableHead>
            <TableHead><span className="sr-only">Remove</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {people.map(({ id, name, email }) => (
            <TableRow key={id}>
              <TableCell className="whitespace-normal">{name}</TableCell>
              <TableCell className="whitespace-normal">{email}</TableCell>
              <TableCell className="text-right">
                {id === me.id ? 'You' : (
                  <form action={remove.bind(null, id)}>
                    <Button type="submit" variant="outline" size="sm" aria-label={`Remove ${name}`}>Remove</Button>
                  </form>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <h2 className="mt-12 text-xl font-semibold">Add someone</h2>
      {approved ? (
        <ActionForm action={add} button="Add to team">
          <FormField name="name" label="Name" maxLength={200} autoComplete="off" required />
          <FormField name="email" label="Email address" type="email" autoComplete="off" required />
        </ActionForm>
      ) : <p className="mt-3">You can add colleagues once we’ve approved your company. We’ll email you.</p>}
    </SignedInPage>
  );
}
