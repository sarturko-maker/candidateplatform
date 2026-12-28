// The admin's tools skip the database's access rules, so this checks that the
// person really is the admin. Every admin tool goes through here.
import { asSystem } from './db.ts';
import type { Person } from './sign-in.ts';

type Work<T> = Parameters<typeof asSystem<T>>[0];

export async function asAdmin<T>(me: Person, work: Work<T>): Promise<T> {
  if (me.kind !== 'admin') throw new Error('Only the admin can do this');
  return asSystem(work);
}
