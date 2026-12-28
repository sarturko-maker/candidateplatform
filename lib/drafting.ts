// From what someone asks for to a draft that has been checked. It doesn't know
// who is asking, or where the draft goes. That is for the page to say.
import { AiProblem, copy, draft, revise, type Asked } from './ai.ts';
import { readDocuments, Unreadable } from './documents.ts';
import type { Draft, Plan } from './draft-shape.ts';
import { field, longest, mostWords } from './forms.ts';
import { missing, wordingParts } from './version-rules.ts';

// Reads the form for writing a test with AI. Nothing in it is kept.
export async function readAsked(form: FormData): Promise<Asked> {
  const [description, pasted] = [field(form, 'description'), field(form, 'pasted')];
  const files = form.getAll('documents').filter((file): file is File => file instanceof File && file.size > 0);
  if (!description && !pasted && !files.length) throw new Unreadable('Say what test you want, add a document, or do both.');
  if (description.length > longest) throw new Unreadable('That description is too long.');
  const documents = [...(await readDocuments(files)), ...(pasted ? [pasted] : [])];
  if (documents.join('').length > mostWords) throw new Unreadable('Those documents are too long for the AI to read at once. Add only the parts that matter most.');
  return { description, documents };
}

// Drafts the whole test, and sends it back once if something needs putting right.
export async function newDraft(skill: string, asked: Asked, plan: Plan): Promise<Draft> {
  const first = await draft(skill, asked, plan);
  const stolen = copied(asked.documents, wordsIn(first));
  const slips = slipsIn(first);
  let second = first;
  if (stolen.length || slips.length) {
    const change = [
      ...(stolen.length ? ['These words come from the person’s own documents. Say each one another way, with made-up names:', ...stolen.map((words) => `- ${words}`)] : []),
      ...(slips.length ? ['Put these right:', ...slips.map((slip) => `- ${slip}`)] : []),
    ].join('\n');
    try {
      second = await revise(skill, first, change);
    } catch (e) {
      if (!(e instanceof AiProblem)) throw e;
    }
  }
  // Candidates read a test, so nothing of someone's own may be in it.
  if (copied(asked.documents, wordsIn(second)).length) {
    throw new AiProblem('The AI kept using words or names from your documents, so we threw the draft away. Try again, or add fewer documents and say more yourself.');
  }
  return { ...second, otherSides: second.otherSides.filter((name) => !copied(asked.documents, [name]).length) };
}

// The same test with one thing changed, and whatever has to change with it.
export const changedDraft = async (skill: string, before: Draft, change: string): Promise<Draft> =>
  putRight(skill, before, await revise(skill, before, change));

// A company's own copy of a template, with the changes that it agreed.
export async function changedCopy(skill: string, template: Draft, change: string, agreed: string[]): Promise<Draft> {
  const made = await putRight(skill, template, await copy(skill, template, change, agreed));
  return made.title === template.title ? { ...made, title: `${template.title.slice(0, 180)}, changed` } : made;
}

// Sends a changed test back once if the change left a slip in it.
async function putRight(skill: string, before: Draft, after: Draft): Promise<Draft> {
  const slips = slipsIn(after).filter((slip) => !slipsIn(before).includes(slip));
  if (!slips.length) return after;
  try {
    return await revise(skill, after, ['Put these right:', ...slips.map((slip) => `- ${slip}`)].join('\n'));
  } catch (e) {
    if (!(e instanceof AiProblem)) throw e;
    return after; // It can be finished by hand.
  }
}

// What went wrong, in words. Anything unexpected is told apart, and says nothing of what was sent.
export function inWords(e: unknown): { problem: string } {
  if (e instanceof AiProblem || e instanceof Unreadable) return { problem: e.message };
  console.error('Writing a test with AI failed:', e instanceof Error ? e.name : 'unknown');
  return { problem: 'Something went wrong on our side. Nothing you typed is lost. Try again in a moment.' };
}

// What the site itself would ask someone to put right, and words that a
// candidate must never see.
function slipsIn(test: Draft): string[] {
  const seen = wordingParts(test).flatMap(([, name, value]) => {
    const word = /\b(traps?|decoys?)\b/i.exec(value)?.[0];
    return word ? [`Candidates read ${name}, so take the word “${word}” out of it.`] : [];
  });
  const todo = missing({ ...test, traps: test.traps.map((trap, i) => ({ ...trap, id: String(i) })) });
  return [...todo.filter((t) => t.box !== 'names').map((t) => [t.text, t.note].filter(Boolean).join(' ')), ...seen];
}

const wordsIn = ({ otherSides: _, ...test }: Draft): string[] =>
  Object.values(test).flatMap(function all(value: unknown): string[] {
    return typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(all) : [];
  });

const run = 12; // This many words in a row, the same as in a document, count as copied.
const split = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const companies = /\b((?:[A-Z][\w&’'-]*\s+(?:(?:and|of|&)\s+)?){1,5})(?:Limited|LIMITED|Ltd|LTD|plc|PLC|LLP|LLC|Inc|INC|GmbH)\b/g;
const emails = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

// The words in `texts` that were taken from a document: long runs, the names of
// companies, and email addresses. The same position in other words is fine.
export function copied(documents: string[], texts: string[]): string[] {
  const runs = new Set<string>();
  const names = new Set<string>();
  for (const document of documents) {
    const words = split(document);
    for (let i = 0; i + run <= words.length; i++) runs.add(words.slice(i, i + run).join(' '));
    for (const [, name] of document.matchAll(companies)) names.add(split(name).join(' ').replace(/^the /, ''));
    for (const [address] of document.matchAll(emails)) names.add(address.toLowerCase());
  }
  names.delete('');
  const found = new Set<string>();
  for (const text of texts) {
    const words = split(text);
    for (let i = 0; i + run <= words.length; i++) {
      let end = i + run;
      if (!runs.has(words.slice(i, end).join(' '))) continue;
      while (end < words.length && runs.has(words.slice(end + 1 - run, end + 1).join(' '))) end++;
      found.add(words.slice(i, end).join(' '));
      i = end - 1;
    }
    const [plain, asTyped] = [` ${words.join(' ')} `, text.toLowerCase()];
    for (const name of names) if (name.includes('@') ? asTyped.includes(name) : plain.includes(` ${name} `)) found.add(name);
  }
  return [...found];
}
