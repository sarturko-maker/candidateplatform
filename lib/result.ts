// The result: a whole answer, how the candidate worked, and the AI's account of it, for the
// company that invited them. The database opens it once the answer is in
// (db/008-the-result.sql). Nothing here may reach a candidate.
import { withoutName, type Account } from './account.ts';
import { AiProblem, aiIsPrepared, describe, type Worked } from './ai.ts';
import { candidateColumns, copyFor, fillIn, type CandidateCopy } from './candidate-copy.ts';
import { paragraphs, writeContract } from './contract.ts';
import { asPerson } from './db.ts';
import { get } from './files.ts';
import { asksIn, clausesIn, filesIn, howTheyWorked, inOrder, type Asked, type Happening, type Line, type LineKey } from './how-they-worked.ts';
import { trapsOf, type OpenGuide } from './open-tests.ts';
import { currentParagraphs, withChanges, type Shown } from './redline.ts';
import type { Person } from './sign-in.ts';

type Row = Omit<CandidateCopy, 'contract'> & Pick<OpenGuide, 'modelAnswer' | 'replyGuide' | 'twistGuide'> & {
  roleId: string; jobTitle: string; matters: LineKey[]; name: string; personEmail: string; handedIn: Date; mainMinutes: number; versionId: string; ownTest: boolean; tried: boolean;
  otherSide: string; contract: NonNullable<CandidateCopy['contract']>; redline: string | null; revisions: { date?: string }[]; reply: string; twistAnswer: string;
  added: number; deleted: number; log: Happening[]; account: Account | null; problem: string; waiting: boolean;
};
type Found = Row & { copy: CandidateCopy; guide: OpenGuide; file: Uint8Array<ArrayBuffer> };

// Null if there is no such answer, it isn't in yet, or it belongs to another company.
async function read(me: Person, id: string): Promise<Found | null> {
  const found = await asPerson(me.signInId, async (db) => {
    await db.query('select app.settle_answers()');
    const { rows: [row] } = await db.query<Row>(
      `select role_id as "roleId", job_title as "jobTitle", matters, name, person_email as "personEmail",
              handed_in as "handedIn", main_minutes as "mainMinutes", version_id as "versionId", kind = 'company' as "ownTest", tried, other_side as "otherSide",
              ${candidateColumns}, model_answer as "modelAnswer", reply_guide as "replyGuide", twist_guide as "twistGuide",
              redline, revisions, reply, twist_answer as "twistAnswer", words_added as added, words_deleted as deleted, log,
              account, account_problem as problem, account_waiting as waiting from app.open_result($1)`, [id]);
    return row && { row, traps: await trapsOf(db, row.versionId) };
  });
  if (!found) return null;
  const { row, traps } = found;
  const fill = (words: string) => fillIn(words, row.otherSide);
  const copy = copyFor(row, row.otherSide);
  const guide = { modelAnswer: fill(row.modelAnswer), replyGuide: row.replyGuide.map(fill), twistGuide: row.twistGuide.map(fill),
    traps: traps.map((trap) => ({ ...trap, whatItDoes: fill(trap.whatItDoes), caught: fill(trap.caught), partlyCaught: fill(trap.partlyCaught), interviewQuestion: fill(trap.interviewQuestion) })) };
  return { ...row, copy, guide, file: (row.redline && await get(row.redline)) || await writeContract(copy.contract!) };
}

export type AccountNow = { state: 'ready'; account: Account; prepared: boolean } | { state: 'waiting' } | { state: 'none' } | { state: 'problem'; problem: string };
export type Result = {
  roleId: string; jobTitle: string; name: string; handedIn: Date; lines: Line[]; matters: number; added: number; deleted: number;
  contract: Shown[][]; reply: string; twist: string; twistAnswer: string; asks: Asked[]; guide: OpenGuide;
  untried: boolean; // The company's own test, which nobody has tried AI on.
  account: AccountNow;
};
const ready = (account: Account): AccountNow => ({ state: 'ready', account, prepared: aiIsPrepared() });

export async function result(me: Person, id: string): Promise<Result | null> {
  const found = await read(me, id);
  if (!found) return null;
  const { roleId, jobTitle, name, handedIn, matters, added, deleted, reply, twistAnswer, copy, guide, log, account, problem, waiting } = found;
  return {
    roleId, jobTitle, name, handedIn, added, deleted, reply, twistAnswer, guide, twist: copy.twist,
    lines: inOrder(howTheyWorked(found), matters), matters: matters.length,
    contract: await withChanges(found.file), asks: asksIn(log), untried: found.ownTest && !found.tried,
    account: account ? ready(account) : problem ? { state: 'problem', problem } : { state: waiting ? 'waiting' : 'none' },
  };
}

// The contract with its tracked changes, as a Word file.
export const wordFile = async (me: Person, id: string) => (await read(me, id))?.file ?? null;

const marked = (paragraph: Shown[]) => paragraph.map(({ words, change }) => (change === 'added' ? `{++${words}++}` : change === 'gone' ? `{--${words}--}` : words)).join('');
const toTenths = (minutes: number) => Math.round(minutes * 10) / 10;

// Picks out each part by name. The candidate's name, address and number stay behind.
async function toDescribe(found: Found): Promise<Worked> {
  const { name, personEmail: email, copy, guide, file, log } = found;
  const clean = (words: string) => withoutName(words, { name, email });
  const worked = howTheyWorked(found);
  return {
    test: { actsFor: copy.actsFor, email: copy.email, files: copy.files, contract: paragraphs(copy.contract!), twist: copy.twist },
    guide: { points: guide.traps.map(({ decoy, clauses, whatItDoes, caught, partlyCaught }) => ({ shouldChange: !decoy, clauses, whatItDoes, dealtWith: caught, partlyDealtWith: partlyCaught })),
      modelAnswer: guide.modelAnswer, reply: guide.replyGuide, twist: guide.twistGuide },
    answer: { contractWithChanges: (await withChanges(file)).map(marked).map(clean), contract: (await currentParagraphs(file)).map(clean), reply: clean(found.reply), twist: clean(found.twistAnswer) },
    record: {
      waysOfWorking: worked.route, firstChange: worked['first change'], clausesInOrder: clausesIn(log), timeLeft: worked['time left'], wordsAdded: found.added, wordsTakenOut: found.deleted,
      filesOpened: filesIn(log).map(({ file, minutes }) => ({ file, minutes: toTenths(minutes) })),
      instructions: asksIn(log).map(({ minutes, instruction, files, edits }) => ({ minutes: toTenths(minutes), instruction: clean(instruction), filesGiven: files,
        edits: edits.map(({ target_text, new_text, outcome }) => ({ from: clean(target_text), to: clean(new_text), whatBecameOfIt: outcome ?? 'never went in' })) })),
    },
  };
}

// The account, from the AI if there isn't one yet. Each request is one of the company's 30 for
// the day. Null if this company has no such answer.
export async function account(me: Person, id: string): Promise<AccountNow | null> {
  const start = async () => (await asPerson(me.signInId, (db) => db.query<{ go: string; skill: string }>('select go, skill from app.start_account($1)', [id]))).rows[0];
  const started = await start();
  if (!started) return null;
  if (started.go === 'waiting') return { state: 'waiting' };
  if (started.go === 'used up') return { state: 'problem', problem: 'Your company has asked the AI 30 times today, so it can’t write this until tomorrow.' };
  if (started.go === 'ask') {
    let [words, problem]: [Account | null, string] = [null, ''];
    try {
      words = await describe(started.skill, await toDescribe((await read(me, id))!));
    } catch (e) {
      problem = `The AI’s account isn’t here: ${e instanceof AiProblem ? e.why : 'something went wrong'}.`;
    }
    await asPerson(me.signInId, (db) => db.query('select app.end_account($1, $2, $3, $4)', [id, words && JSON.stringify(words), problem, aiIsPrepared() ? '' : process.env.AI_MODEL ?? '']));
    if (problem) return { state: 'problem', problem };
  }
  const found = await read(me, id);
  return found?.account ? ready(found.account) : null;
}
