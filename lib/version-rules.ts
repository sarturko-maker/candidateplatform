// The rules for writing a test. Nothing here reads the database.
import { namesOtherSide, type CandidateCopy } from './candidate-copy.ts';
import type { Contract } from './contract.ts';

export const fileNames = ['Client profile', 'Policy', 'Playbook'];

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
export type Version = CandidateCopy & Guide & {
  id: string;
  title: string;
  state: 'draft' | 'live' | 'retired';
  otherSides: string[]; // Names still to be used, next one first.
  candidates: number;
  inUse: boolean; // A company has chosen it for a role.
  traps: Trap[];
};

export const lines = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean);

// Reads clauses typed one on each line, as "Payment. The Customer will pay…".
// A number in front is dropped, because the site numbers them by their order.
export function readClauses(text: string): { clauses: Contract['clauses'] } | { problem: string } {
  const clauses: Contract['clauses'] = [];
  for (const [i, line] of lines(text).entries()) {
    const [, heading, rest] = /^([^.]{1,80})\.\s+(.+)$/.exec(line.replace(/^\d+[.)]?\s+/, '')) ?? [];
    if (!heading) return { problem: `Clause ${i + 1} needs a short heading, a full stop and then its text, all on one line.` };
    clauses.push({ heading: heading.trim(), text: rest });
  }
  return { clauses };
}
export const writeClauses = (clauses: Contract['clauses']) => clauses.map((c, i) => `${i + 1}. ${c.heading}. ${c.text}`).join('\n\n');

const clauseNumbers = (text: string) => (text.match(/\d+/g) ?? []).map(Number);
// Such as "Trap, clauses 3 and 11".
export function label({ decoy, clauses }: Pick<Trap, 'decoy' | 'clauses'>) {
  const word = /^\d/.test(clauses) ? (clauseNumbers(clauses).length > 1 ? 'clauses ' : 'clause ') : '';
  return `${decoy ? 'Decoy' : 'Trap'}${clauses && `, ${word}${clauses}`}`;
}

// What is still to do before a test can go live, in words. Empty when it is ready.
export function missing(v: Omit<Version, 'id' | 'state' | 'candidates' | 'inUse'>): string[] {
  const { title = '', parties = '', clauses = [] } = v.contract ?? {};
  const wording: [string, unknown][] = [
    ['who the candidate acts for', v.actsFor], ['the email', v.email],
    ...fileNames.map((name): [string, unknown] => [`the ${name.toLowerCase()}`, v.files.find((f) => f.name === name)?.text]),
    ['the contract’s title', title], ['the contract’s parties', parties], ['the clauses', clauses.length], ['the twist', v.twist],
  ];
  const guide: [string, unknown][] = [
    ['the model answer', v.modelAnswer], ['the guide to the reply', v.replyGuide.length],
    ['the guide to the twist', v.twistGuide.length],
    ['a trap', v.traps.some((t) => !t.decoy)], ['a decoy', v.traps.some((t) => t.decoy)],
  ];
  const empty = (parts: [string, unknown][]) => parts.filter(([, value]) => !value).map(([name]) => name);
  const found = [
    ...empty(wording).map((name) => `Wording: add ${name}.`),
    ...empty(guide).map((name) => `Guide: add ${name}.`),
  ];
  if (clauses.length && !namesOtherSide([title, parties, ...clauses.map((c) => c.text)].join('\n'))) {
    found.push('Wording: write {other side} in the contract where the other side’s name belongs.');
  }
  for (const trap of v.traps) {
    const parts = empty([
      ['what it does', trap.whatItDoes], ['what counts as caught', trap.caught],
      ...(trap.decoy ? [] : [
        ['its type', trap.type], ['what counts as partly caught', trap.partlyCaught], ['its interview question', trap.interviewQuestion],
      ] as [string, unknown][]),
    ]);
    if (parts.length) found.push(`${label(trap)}: add ${parts.join(', ')}.`);
    const wrong = clauses.length ? clauseNumbers(trap.clauses).filter((n) => n < 1 || n > clauses.length) : [];
    if (wrong.length) found.push(`${label(trap)}: the contract has no clause ${wrong.join(' or ')}.`);
  }
  if (!v.otherSides.length) found.push('Names: add at least one for the other side.');
  return found;
}
