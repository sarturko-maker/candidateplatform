// Looking through a whole test before choosing it: demos, for anyone, and
// templates, for an approved company. The database decides who may, and gives
// back only what a candidate would get. A template's guide opens separately, once
// one of the company's roles uses it.
import { candidateColumns, copyFor, type CandidateCopy } from './candidate-copy.ts';
import { asAnyone, asPerson } from './db.ts';
import type { Person } from './sign-in.ts';
import type { Guide, Trap } from './version-rules.ts';

type Db = Parameters<Parameters<typeof asAnyone>[0]>[0];
export type OpenTest = { title: string; about: string; live: boolean; copy: CandidateCopy };
export type OpenGuide = Guide & { traps: Trap[] };

async function open(db: Db, id: string, kind: 'template' | 'demo'): Promise<OpenTest | null> {
  const { rows: [found] } = await db.query<CandidateCopy & { title: string; about: string; live: boolean }>(
    `select title, about, state = 'live' as live, ${candidateColumns} from app.open_test($1) where kind = $2`, [id, kind]);
  // Never a name from the test's own list.
  return found ? { title: found.title, about: found.about, live: found.live, copy: copyFor(found, 'Made-up Example Limited') } : null;
}

export const demos = (): Promise<{ id: string; title: string; about: string }[]> => asAnyone(async (db) =>
  (await db.query(`select id, title, about from app.test_version where kind = 'demo' and state = 'live' order by title`)).rows);
export const openDemo = (id: string) => asAnyone((db) => open(db, id, 'demo'));
export const openTemplate = (me: Person, id: string) => asPerson(me.signInId, async (db) => {
  const found = await open(db, id, 'template');
  return found && { ...found, guide: await guideTo(db, id) };
});

// Null until one of the company's roles uses the template.
async function guideTo(db: Db, id: string): Promise<OpenGuide | null> {
  const { rows: [found] } = await db.query<Guide>(
    `select model_answer as "modelAnswer", reply_guide as "replyGuide", twist_guide as "twistGuide" from app.open_guide($1)`, [id]);
  return found ? { ...found, traps: await trapsOf(db, id) } : null;
}

// The traps and decoys that this person may see, in the order of their clauses.
export const trapsOf = async (db: Db, id: string): Promise<Trap[]> => (await db.query<Trap>(
  `select id, decoy, type, clauses, what_it_does as "whatItDoes", caught, partly_caught as "partlyCaught",
          interview_question as "interviewQuestion"
   from app.trap where test_version_id = $1
   order by decoy, substring(clauses from '\\d{1,4}')::int nulls last, clauses, id`, [id])).rows;
