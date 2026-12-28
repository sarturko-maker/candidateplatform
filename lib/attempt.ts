// A candidate sitting a test. Everything runs with the database's access rules, and
// the database decides from its own clock what the candidate may see and change
// (db/006-sitting-a-test.sql). The contract is a Word file under attempt/<id>/.
import { candidateColumns, copyFor, type CandidateCopy } from './candidate-copy.ts';
import { writeContract } from './contract.ts';
import { asPerson } from './db.ts';
import { get, put } from './files.ts';
import { measure } from './redline.ts';
import type { Person } from './sign-in.ts';

export type Stage = 'invited' | 'ready' | 'running' | 'twist' | 'done' | 'marked';
export type Route = 'by hand' | 'house AI' | 'own key';
export type Tile = { id: string; jobTitle: string; company: string; closesOn: string; closed: boolean; waiting: boolean; state: Stage; minutes: number };
export type Attempt = Omit<Tile, 'minutes'> & {
  mainMinutes: number; twistMinutes: number;
  route: Route | null;
  author: string; // The candidate's number, which signs their changes. Never their name.
  copy: CandidateCopy; // Empty wherever the stage doesn't allow it yet.
  reply: string; twistAnswer: string;
  saves: number;
  msLeft: number; // By the database's clock.
};

export const myTests = (me: Person): Promise<Tile[]> => asPerson(me.signInId, async (db) => (await db.query(
  `select id, job_title as "jobTitle", company, closes_on::text as "closesOn", closed, waiting, state, minutes from app.my_tests()`)).rows);

// Null if it isn't this person's.
export async function attempt(me: Person, id: string): Promise<Attempt | null> {
  const found = await read(me, id);
  if (!found) return null;
  const { name: _, redline: __, ...rest } = found;
  return rest;
}
const read = (me: Person, id: string) => asPerson(me.signInId, async (db) => {
  const { rows: [row] } = await db.query<Omit<Attempt, 'id' | 'copy'> & CandidateCopy & { name: string; redline: string | null }>(
    `select state, job_title as "jobTitle", company, closes_on::text as "closesOn", closed, waiting, main_minutes as "mainMinutes",
            twist_minutes as "twistMinutes", route, number::text as author, name, reply, twist_answer as "twistAnswer", saves, ms_left as "msLeft",
            redline, ${candidateColumns} from app.open_attempt($1)`, [id]);
  if (!row) return null;
  const { actsFor, email, files, contract, twist, ...rest } = row;
  return { ...rest, id, copy: copyFor({ actsFor, email, files, contract, twist }, row.name) };
});

// The contract as last saved, or as it was at the start if nothing in it has changed.
export async function contractOf(me: Person, id: string): Promise<Uint8Array<ArrayBuffer> | null> {
  const found = await read(me, id);
  if (!found?.copy.contract) return null;
  return (found.redline && await get(found.redline)) || writeContract(found.copy.contract);
}

const yes = (me: Person, sql: string, values: unknown[]): Promise<boolean> =>
  asPerson(me.signInId, async (db) => (await db.query(`select ${sql} as yes`, values)).rows[0].yes);
export const acceptRules = (me: Person, id: string, needs: string) => yes(me, 'app.accept_rules($1, $2)', [id, needs]);
export const chooseRoute = (me: Person, id: string, route: Route) => yes(me, 'app.choose_route($1, $2)', [id, route]);
export const begin = (me: Person, id: string) => yes(me, 'app.begin_test($1)', [id]);

// Which page is saving, its count of saves so far, and how many there had been when it opened.
export type From = { page: string; base: number; turn: number };
export type Saved = { result: 'saved' | 'old' | 'elsewhere' | 'late'; msLeft: number };
export type Work = { reply: string; contract: Uint8Array | null; revisions: unknown[]; comments: unknown[]; handingIn: boolean };

export async function saveWork(me: Person, id: string, from: From, { reply, contract, revisions, comments, handingIn }: Work): Promise<Saved> {
  const name = contract && `attempt/${id}/contract.docx`;
  const { added, deleted, parts } = contract ? await measure(contract) : { added: null, deleted: null, parts: [] };
  return asPerson(me.signInId, async (db) => {
    const { rows: [saved] } = await db.query<Saved>(
      'select result, ms_left as "msLeft" from app.save_work($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)',
      [id, from.page, from.base, from.turn, reply, name, JSON.stringify(revisions), JSON.stringify(comments), added, deleted, parts, handingIn]);
    // Before the record is final, so that the two can't disagree if the file isn't kept.
    if (contract && saved.result === 'saved') await put(name!, contract);
    return saved;
  });
}

export const saveTwist = (me: Person, id: string, from: From, { words, sending }: { words: string; sending: boolean }): Promise<Saved> =>
  asPerson(me.signInId, async (db) => (await db.query('select result, ms_left as "msLeft" from app.save_twist($1, $2, $3, $4, $5, $6)',
    [id, from.page, from.base, from.turn, words, sending])).rows[0]);

