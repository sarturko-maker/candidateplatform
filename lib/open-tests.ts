// Looking through a whole test before choosing it: demos, for anyone, and
// templates, for an approved company. The database decides who may, and gives
// back only what a candidate would get. Nothing about marking is ever read here.
import { candidateColumns, copyFor, type CandidateCopy } from './candidate-copy.ts';
import { asAnyone, asPerson } from './db.ts';
import type { Person } from './sign-in.ts';

type Db = Parameters<Parameters<typeof asAnyone>[0]>[0];
export type OpenTest = { title: string; about: string; copy: CandidateCopy };

async function open(db: Db, id: string, kind: 'template' | 'demo'): Promise<OpenTest | null> {
  const { rows: [found] } = await db.query<CandidateCopy & { title: string; about: string }>(
    `select title, about, ${candidateColumns} from app.open_test($1) where kind = $2`, [id, kind]);
  // Never a name from the test's own list.
  return found ? { title: found.title, about: found.about, copy: copyFor(found, 'Made-up Example Limited') } : null;
}

export const demos = (): Promise<{ id: string; title: string; about: string }[]> => asAnyone(async (db) =>
  (await db.query(`select id, title, about from app.test_version where kind = 'demo' and state = 'live' order by title`)).rows);
export const openDemo = (id: string) => asAnyone((db) => open(db, id, 'demo'));
export const openTemplate = (me: Person, id: string) => asPerson(me.signInId, (db) => open(db, id, 'template'));
