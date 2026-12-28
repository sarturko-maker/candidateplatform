// The rules for writing a test. Nothing here reads the database.
import { namesOtherSide, otherSide, strayBracket, type CandidateCopy } from './candidate-copy.ts';
import type { Contract } from './contract.ts';

export const fileNames = ['Client profile', 'Policy', 'Playbook'];
export const untitled = 'Untitled test'; // Until someone gives it a title.

export type Trap = {
  id: string;
  decoy: boolean;
  type: string;
  clauses: string; // Clause numbers in the admin's own words, such as "3 and 11".
  whatItDoes: string;
  caught: string;
  partlyCaught: string;
  interviewQuestion: string;
};
export type Guide = { modelAnswer: string; replyGuide: string[]; twistGuide: string[] };
// A template is for approved companies, a demo is for anyone to read, and the
// last kind belongs to one company.
export type Kind = 'template' | 'demo' | 'company';
export type Version = CandidateCopy & Guide & {
  id: string;
  title: string;
  state: 'draft' | 'live' | 'retired';
  kind: Kind;
  companyName: string | null; // The company it belongs to, if it is one company's own.
  about: string; // A line for companies, shown under the title.
  otherSides: string[]; // Names still to be used, next one first.
  candidates: number;
  inUse: boolean; // A company has chosen it for a role.
  traps: Trap[];
  notes: string; // What the AI said about its own draft, for whoever checks it.
};

export const lines = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean);

// Reads clauses typed one on each line. "Payment. The Customer will pay…" has a
// heading, which is a few words and a full stop. A clause without one is fine too.
// A number in front is dropped, because the site numbers them by their order.
export function readClauses(text: string): Contract['clauses'] {
  const clauses: Contract['clauses'] = [];
  for (const line of lines(text)) {
    // "30 days’ notice…" starts with a number that belongs to the clause.
    const words = line.replace(/^\d+[.)](\s+|$)/, '');
    const clause = words === line && line.startsWith(`${clauses.length + 1} `) ? line.replace(/^\d+\s+/, '') : words;
    const [, heading = '', rest] = /^([^.]{1,60})\.\s+(.+)$/.exec(clause) ?? [];
    if (/\p{L}/u.test(heading) && heading.trim().split(/\s+/).length <= 5) clauses.push({ heading: heading.trim(), text: rest });
    else if (clause) clauses.push({ heading: '', text: clause });
  }
  return clauses;
}
// The part of a clause that is in bold, and then the whole of it.
export const clauseStart = ({ heading }: Contract['clauses'][number], i: number) => `${i + 1}.${heading && ` ${heading}.`}`;
export const clauseLine = (clause: Contract['clauses'][number], i: number) => `${clauseStart(clause, i)} ${clause.text}`;
export const writeClauses = (clauses: Contract['clauses']) => clauses.map(clauseLine).join('\n\n');

const clauseNumbers = (text: string) => (text.match(/\d+/g) ?? []).map(Number);
// Such as "Trap, clauses 3 and 11".
export function label({ decoy, clauses }: Pick<Trap, 'decoy' | 'clauses'>) {
  const word = /^\d/.test(clauses) ? (clauseNumbers(clauses).length > 1 ? 'clauses ' : 'clause ') : '';
  return `${decoy ? 'Decoy' : 'Trap'}${clauses && `, ${word}${clauses}`}`;
}

// Sorts names for the other side into the ones that can be used and the ones that
// can't, with the reason.
export function readNames(typed: string[], used: string[] = []) {
  const plain = (name: string) => name.toLowerCase().replace(/\s+/g, ' ');
  const gone = new Set(used.map(plain));
  const names = new Map<string, string>();
  const leftOut: string[] = [];
  for (const name of typed) {
    const why = name.length > 100 ? 'is longer than 100 characters' : /[{}]/.test(name) ? 'has curly brackets in it'
      : gone.has(plain(name)) ? 'has already been used' : names.has(plain(name)) ? 'is on the list twice' : '';
    if (why) leftOut.push(`“${name.length > 60 ? `${name.slice(0, 60)}…` : name}” ${why}`);
    else if (name) names.set(plain(name), name);
  }
  return { names: [...names.values()], leftOut };
}

// One thing to do before a test can go live, and the box to do it in.
export type Todo = {
  page: string; // Under the test's own address: "wording", "guide", "guide/<id>", or "" for the test itself.
  box: string;
  text: string;
  note?: string; // Something is there but needs another look. Shown beside its box, with how to put it right.
};
type Part = [box: string, name: string, value: unknown];

// The boxes on the wording page, in order, with what is in each.
export const fileBox = (name: string) => name.toLowerCase().replace(' ', '-');
export const wordingParts = (v: CandidateCopy): [box: string, name: string, value: string][] => [
  ['actsFor', 'who the candidate acts for', v.actsFor], ['email', 'the email', v.email],
  ...fileNames.map((name): [string, string, string] => [fileBox(name), `the ${name.toLowerCase()}`, v.files.find((f) => f.name === name)?.text ?? '']),
  ['contractTitle', 'the contract’s title', v.contract?.title ?? ''], ['parties', 'the contract’s parties', v.contract?.parties ?? ''],
  ['clauses', 'the clauses', writeClauses(v.contract?.clauses ?? [])], ['twist', 'the twist', v.twist],
];

// What is still to do before a test can go live. Empty when it is ready. A draft
// can always be saved, whatever is on this list.
export function missing(v: Omit<Version, 'id' | 'state' | 'kind' | 'companyName' | 'about' | 'candidates' | 'inUse' | 'notes'> & { kind?: Kind }): Todo[] {
  const clauses = v.contract?.clauses ?? [];
  const wording = wordingParts(v);
  const guide: Part[] = [
    ['modelAnswer', 'the model answer', v.modelAnswer], ['replyGuide', 'the guide to the reply', v.replyGuide.length],
    ['twistGuide', 'the guide to the twist', v.twistGuide.length],
  ];
  const empty = (parts: Part[]) => parts.filter(([, , value]) => !value);
  const found: Todo[] = [
    ...(v.title === untitled ? [{ page: 'wording', box: 'title', text: 'Wording: give the test a title.' }] : []),
    ...empty(wording).map(([box, name]) => ({ page: 'wording', box, text: `Wording: add ${name}.` })),
  ];
  for (const [box, name, value] of wording) {
    const slip = strayBracket(value);
    if (slip) {
      found.push({ page: 'wording', box, text: `Wording: check the curly brackets in ${name}.`,
        note: `Curly brackets can hold only the words “other side”, and here it says “${slip}”. Type ${otherSide}, or take the brackets out.` });
    }
  }
  if (clauses.length && !wording.some(([box, , value]) => ['contractTitle', 'parties', 'clauses'].includes(box) && namesOtherSide(value))) {
    found.push({ page: 'wording', box: 'parties', text: `Wording: write ${otherSide} in the contract where the other side’s name belongs.`,
      note: `The contract doesn’t name the other side yet. Type ${otherSide} where its name belongs, such as “This agreement is between ${otherSide} and Harbour Example Limited.”` });
  }
  found.push(...empty(guide).map(([box, name]) => ({ page: 'guide', box, text: `Guide: add ${name}.` })));
  for (const [kind, there] of [['a trap', v.traps.some((t) => !t.decoy)], ['a decoy', v.traps.some((t) => t.decoy)]] as const) {
    if (!there) found.push({ page: 'guide/new', box: 'kind', text: `Guide: add ${kind}.` });
  }
  for (const trap of v.traps) {
    const page = `guide/${trap.id}`;
    const parts = empty([
      ['whatItDoes', 'what it does', trap.whatItDoes], ['caught', 'what counts as caught', trap.caught],
      ...(trap.decoy ? [] : [
        ['type', 'its type', trap.type], ['partlyCaught', 'what counts as partly caught', trap.partlyCaught],
        ['interviewQuestion', 'its interview question', trap.interviewQuestion],
      ] as Part[]),
    ]);
    if (parts.length) found.push({ page, box: parts[0][0], text: `${label(trap)}: add ${parts.map(([, name]) => name).join(', ')}.` });
    const wrong = clauses.length ? clauseNumbers(trap.clauses).filter((n) => n < 1 || n > clauses.length) : [];
    if (wrong.length) {
      const none = `the contract has no clause ${wrong.join(' or ')}.`;
      found.push({ page, box: 'clauses', text: `${label(trap)}: ${none}`,
        note: `T${none.slice(1)} Its last clause is number ${clauses.length}. Type the numbers as they are now, such as “${Math.min(2, clauses.length)}”.` });
    }
  }
  // Nobody sits a demo, so it needs no names.
  if (!v.otherSides.length && v.kind !== 'demo') found.push({ page: '', box: 'names', text: 'Names: add at least one for the other side.' });
  return found;
}

// The notes to show beside the boxes on one page.
export const notesFor = (todo: Todo[], page: string): Record<string, string> =>
  Object.fromEntries(todo.filter((t) => t.page === page && t.note).map((t) => [t.box, t.note!]));

// The parts that differ between two versions of a test, such as "the email".
export function changedParts(before: Omit<Version, 'id' | 'state' | 'kind' | 'companyName' | 'about' | 'candidates' | 'inUse'>, after: typeof before): string[] {
  const old = new Map(wordingParts(before).map(([box, , value]) => [box, value]));
  const guide = ({ modelAnswer, replyGuide, twistGuide, traps }: typeof before) =>
    JSON.stringify([modelAnswer, replyGuide, twistGuide, traps.map(({ id: _, ...trap }) => Object.entries(trap).sort())]);
  return [
    ...(before.title === after.title ? [] : ['the title']),
    ...wordingParts(after).filter(([box, , value]) => old.get(box) !== value).map(([, name]) => name),
    ...(guide(before) === guide(after) ? [] : ['the guide']),
  ];
}
