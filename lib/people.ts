// Every page and every form for signed-in people starts with signedIn().
import { notFound, redirect } from 'next/navigation';
import { currentPerson, type Person } from './sign-in.ts';

// Where each kind of person lands after signing in.
export const homes = { candidate: '/candidate', company: '/company', admin: '/admin' } as const;

// Someone signed out is asked to sign in. For the wrong kind of person the page
// doesn't exist, so they learn nothing about it.
export async function signedIn(kind: Person['kind']): Promise<Person> {
  const me = await currentPerson();
  if (!me) redirect('/sign-in');
  if (me.kind !== kind) notFound();
  return me;
}
