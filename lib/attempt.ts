// A candidate sitting a test. Everything runs with the database's access rules, and
// the database decides from its own clock what the candidate may see and change
// (db/006-sitting-a-test.sql). The contract is a Word file under attempt/<id>/.
import { AiProblem, houseAi, suggest } from './ai.ts';
import { noAnswer, type Ask, type Edit, type Way } from './ai-chat.ts';
import { candidateColumns, copyFor, type CandidateCopy } from './candidate-copy.ts';
import { writeContract } from './contract.ts';
import { asPerson } from './db.ts';
import { get, put } from './files.ts';
import { ownModel } from './own-ai.ts';
import { currentParagraphs, followUp, giveBack, hideTyping, measure, minuteOf, putIn, type Logged, type LoggedEdit } from './redline.ts';
import type { Person } from './sign-in.ts';

export type Stage = 'invited' | 'ready' | 'running' | 'twist' | 'done';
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
export async function contractOf(me: Person, id: string): Promise<{ file: Uint8Array<ArrayBuffer>; msLeft: number; saves: number } | null> {
  const found = await read(me, id);
  if (!found?.copy.contract) return null;
  return { file: (found.redline && await get(found.redline)) || await writeContract(found.copy.contract), msLeft: found.msLeft, saves: found.saves };
}

const yes = (me: Person, sql: string, values: unknown[]): Promise<boolean> =>
  asPerson(me.signInId, async (db) => (await db.query(`select ${sql} as yes`, values)).rows[0].yes);
export const acceptRules = (me: Person, id: string, needs: string) => yes(me, 'app.accept_rules($1, $2)', [id, needs]);
export const chooseRoute = (me: Person, id: string, route: Route) => yes(me, 'app.choose_route($1, $2)', [id, route]);
// The first time that they open each file, while the clock is running. The database keeps only that.
export const openFile = (me: Person, id: string, file: string) => yes(me, 'app.open_file($1, $2)', [id, file]);
export const begin = (me: Person, id: string) => yes(me, 'app.begin_test($1)', [id]);

// Which page is saving, its count of saves so far, and how many there had been when it opened.
export type From = { page: string; base: number; turn: number };
export type Saved = { result: 'saved' | 'old' | 'elsewhere' | 'late'; msLeft: number; handedIn: boolean; ask?: Ask; lost?: string[] }; // With an AI's edits put in, or taken out again.
// The last save of a part: someone pressed "Hand in", or their page's clock reached zero.
export type Last = 'pressed' | 'at zero' | null;
export type Work = { reply: string; contract: Uint8Array | null; revisions: unknown[]; comments: unknown[]; ask: number | null; without: number[]; undone: string; last: Last };

type Db = Parameters<Parameters<typeof asPerson>[1]>[0];

// A computer's own clock can be wrong, so at zero the database is asked whether the time
// really is up. If it isn't, that is an ordinary save.
const isOver = async (db: Db, id: string, last: Last) => last === 'pressed' || (last === 'at zero'
  && (await db.query('select ms_left <= 2000 as over from app.open_attempt($1)', [id])).rows[0]?.over === true);

const toTheMinute = (list: unknown[]) => JSON.stringify(list, (key, value) => (key === 'date' && typeof value === 'string' ? minuteOf(value) : value));

// What the candidate has asked an AI so far, while the main part is running.
type Row = { id: string; waiting: boolean; detail: { way: Way; instruction: string; files: string[]; state: string; problem?: string; edits: LoggedEdit[] } };
const readAsks = async (db: Db, id: string): Promise<Row[]> => (await db.query<Row>('select id, detail, waiting from app.my_asks($1)', [id])).rows;
const showAsk = ({ id, waiting, detail: { way, instruction, files, state, problem, edits } }: Row): Ask => ({
  id: Number(id), way, instruction, files, waiting, problem: state === 'waiting' && !waiting ? 'The AI’s answer never reached this page.' : problem ?? '',
  edits: edits.map(({ target_text, new_text, outcome, stamp, taken }) => ({ target_text, new_text, refused: outcome === 'refused', ...(taken?.length && { stamp, took: taken.map(({ words }) => words) }) })),
  putIn: edits.some((edit) => edit.outcome),
});
export const asksOf = (me: Person, id: string): Promise<{ asks: Ask[]; used: number }> => asPerson(me.signInId, async (db) => {
  const rows = await readAsks(db, id);
  return { asks: rows.map(showAsk), used: rows.filter(({ detail }) => detail.way === 'house AI' && detail.state === 'answered').length };
});

export type Answered = { ask: number | null; edits: Edit[]; problem: string; used: number }; // No `ask` once there are none left.
type Asking = { instruction: string; files: string[] }; // The files that the AI may see, by name.
const startAsk = (me: Person, id: string, way: Way, { instruction, files }: Asking, { model, standing } = { model: '', standing: '' }) => asPerson(me.signInId, async (db) =>
  (await db.query<{ ask: string | null; model: string; standing: string; used: number }>(
    'select ask, fixed_model as model, fixed_standing as standing, used from app.start_ask($1, $2, $3, $4, $5, $6)', [id, way, instruction, files, model, standing])).rows[0]);
const endAsk = (me: Person, id: string, ask: number, way: Way, edits: Edit[], problem: string): Promise<number> => asPerson(me.signInId, async (db) =>
  (await db.query('select app.end_ask($1, $2, $3, $4, $5) as used', [id, ask, way, JSON.stringify(edits), problem])).rows[0].used);

// In letters. A test's contract is one page, and we pay for all that is sent.
const longestContract = 50_000;
// Asks our AI to change the contract as last saved. The edits don't go in until the page
// saves again, because the candidate can type meanwhile. Null if the main part isn't running.
export async function askHouse(me: Person, id: string, asking: Asking): Promise<Answered | null> {
  const found = await read(me, id);
  if (found?.state !== 'running' || !found.copy.contract) return null;
  const files = found.copy.files.filter(({ name }) => asking.files.includes(name));
  const contract = await currentParagraphs((found.redline && await get(found.redline)) || await writeContract(found.copy.contract));
  if (contract.join('\n').length > longestContract) {
    return { ask: null, edits: [], used: (await asksOf(me, id)).used, problem: 'The contract is too long for our AI now. Take out some of what has been added, or carry on by hand.' };
  }
  const started = await startAsk(me, id, 'house AI', { ...asking, files: files.map(({ name }) => name) }, houseAi());
  if (!started) return null;
  if (!started.ask) return { ask: null, edits: [], problem: 'You have used all your instructions to our AI. You can carry on by hand.', used: started.used };
  const ask = Number(started.ask);
  let [edits, problem]: [Edit[], string] = [[], ''];
  try {
    edits = await suggest(started, { contract, email: found.copy.email, files, instruction: asking.instruction });
  } catch (e) {
    problem = e instanceof AiProblem ? e.message : noAnswer('something went wrong');
  }
  return { ask, edits, problem, used: await endAsk(me, id, ask, 'house AI', edits, problem) };
}

// Records an instruction to a candidate's own AI, before their browser sends it there, and then
// what came back. We never see their key. The second can be sent again if it had no answer.
export async function startOwn(me: Person, id: string, { model, ...asking }: Asking & { model: string }): Promise<Answered | null> {
  // Only a page from before we changed the list, or a forged request, names any other model.
  if (!ownModel(model)) return { ask: null, edits: [], used: (await asksOf(me, id)).used, problem: 'That model isn’t on our list. Reload the page and choose another.' };
  const started = await startAsk(me, id, 'own key', asking, { model, standing: '' });
  return started ? { ask: started.ask ? Number(started.ask) : null, edits: [], used: started.used,
    problem: started.ask ? '' : 'You have asked the AI a hundred times, which is the most that we record. You can carry on by hand.' } : null;
}
export const endOwn = async (me: Person, id: string, ask: number, edits: Edit[], problem: string): Promise<Answered> =>
  ({ ask, edits, problem, used: await endAsk(me, id, ask, 'own key', edits, problem) });

export async function saveWork(me: Person, id: string, from: From, { reply, contract: sent, revisions, comments, ask, without, undone, last }: Work): Promise<Saved | null> {
  const rows = sent ? await asPerson(me.signInId, (db) => readAsks(db, id)) : [];
  // Reading a contract takes work, so nobody can ask for it outside their own test.
  const now = sent && await attempt(me, id);
  if (sent && now?.state !== 'running') return { result: 'late', msLeft: 0, handedIn: false };
  let contract = sent && await hideTyping(sent);
  if (sent && !contract) return null; // Not from the editor, or far too big.
  let asks: Logged[] = rows.filter(({ detail }) => detail.state === 'answered').map((row) => ({ id: Number(row.id), edits: row.detail.edits }));
  // Edits that the last save put in, but its answer was lost, so the page never had them. Once a
  // save has come with them, what became of them can't be taken off the record.
  asks = asks.map((one) => (without.includes(one.id) && one.edits.every(({ fresh }) => fresh) ? { ...one, edits: one.edits.map(({ target_text, new_text }) => ({ target_text, new_text })) } : one));
  // The same goes for putting them in again. Only a save whose answer was lost needs that.
  const putting = contract && asks.some((one) => one.id === ask && one.edits.every(({ fresh, outcome }) => fresh || !outcome));
  // The page has thrown out an edit that had taken out earlier additions. They go back in.
  const back = asks.flatMap(({ edits }) => edits).find(({ stamp, taken }) => undone && stamp === undone && taken?.length)?.taken;
  let lost: string[] | undefined;
  if (contract && now && back) ({ file: contract, lost } = await giveBack(contract, back, now.author));
  if (contract && now) {
    if (putting) ({ file: contract, asks } = await putIn(contract, asks, ask!, now.author) as { file: Uint8Array<ArrayBuffer>; asks: Logged[] });
    else asks = await followUp(contract, asks);
  }
  const name = contract && `attempt/${id}/contract.docx`;
  const { added, deleted, parts } = contract ? await measure(contract) : { added: null, deleted: null, parts: [] };
  return asPerson(me.signInId, async (db) => {
    const handingIn = await isOver(db, id, last);
    const { rows: [saved] } = await db.query<Omit<Saved, 'handedIn'>>(
      'select result, ms_left as "msLeft" from app.save_work($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)',
      [id, from.page, from.base, from.turn, reply, name, toTheMinute(revisions), toTheMinute(comments), added, deleted, parts, JSON.stringify(asks), handingIn]);
    // Before the record is final, so that the two can't disagree if the file isn't kept.
    if (contract && saved.result === 'saved') await put(name!, contract);
    const done = putting && saved.result === 'saved' ? rows.find((row) => Number(row.id) === ask)! : null;
    return { ...saved, handedIn: handingIn && saved.result === 'saved', ...(lost && { lost }),
      ...(done && { ask: showAsk({ ...done, detail: { ...done.detail, edits: asks.find((one) => one.id === ask)!.edits } }) }) };
  });
}

export const saveTwist = (me: Person, id: string, from: From, { words, last }: { words: string; last: Last }): Promise<Saved> =>
  asPerson(me.signInId, async (db) => {
    const sending = await isOver(db, id, last);
    const { rows: [saved] } = await db.query<Omit<Saved, 'handedIn'>>('select result, ms_left as "msLeft" from app.save_twist($1, $2, $3, $4, $5, $6)',
    [id, from.page, from.base, from.turn, words, sending]);
    return { ...saved, handedIn: sending && saved.result === 'saved' };
  });

