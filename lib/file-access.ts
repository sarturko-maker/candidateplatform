// Who may open a private file. A link alone is not enough: app/files/route.ts
// asks here each time, so a link passed to someone else doesn't open.
import { asPerson } from './db.ts';
import { isId } from './forms.ts';
import type { Person } from './sign-in.ts';

export async function mayOpen(me: Person | null, name: string): Promise<boolean> {
  const [folder, id] = name.split('/');
  if (!isId(id ?? '')) return false;
  // The page for trying the editor has no sign-in. Chunk 5 replaces it.
  if (folder === 'trial') return true;
  // A candidate's files go with their answer, so the answer's own rule decides.
  if (folder === 'attempt' && me) {
    const { rowCount } = await asPerson(me.signInId, (db) =>
      db.query('select from app.answer where attempt_id = $1', [id]));
    return rowCount === 1;
  }
  return false;
}
